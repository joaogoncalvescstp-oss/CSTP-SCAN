"""RandLA-Net for CSTP Scan: train on the city's own labelled scans, export one ONNX model file the app loads.

    python3 randlanet.py train model.onnx scan1.las scan2.las ...   [--steps 3000] [--batch 6] [--hold scan2.las] [--all]

The LAS files are the Training file that CSTP Scan saves (Classes > Teach the AI > Save training file): the class of every
point, and in the user data byte a 1 on the points someone labelled by hand. Only those points are learned from, unless there
are none or --all is given. Coordinates are in US survey feet, as the app writes them.

The network is RandLA-Net (Hu et al., CVPR 2020, "RandLA-Net: Efficient Semantic Segmentation of Large-Scale Point Clouds"),
written here from the paper: random sampling, local spatial encoding and attentive pooling, four layers down and four up.
No weights or code from the authors' release are used, so the model is the city's own: it learns only from the scans given here.

The sampling and the neighbours are worked out outside the network and given to it, so the same steps can run in the app
(src/randla.js) and the model file holds only the network. CFG below is what the app checks before it uses a model.
Needs numpy, scipy, laspy, torch and onnx. On Google Colab (free GPU) all but laspy are there already."""
import sys, os, json, time, argparse, numpy as np
import torch, torch.nn as nn, torch.nn.functional as Fn

CFG = {'v': 1, 'N': 16384, 'K': 16, 'R': [4, 4, 4, 4], 'D': [16, 64, 128, 256], 'grid': 0.2,
       'feat': ['x', 'y', 'z', 'red', 'green', 'blue', 'intensity'],
       'classes': ['ground', 'plants', 'building', 'vehicle', 'pole', 'fence', 'wire'], 'las': [2, 5, 6, 69, 67, 65, 14]}
# LAS classes in a training file, to the network's classes. Others are not learned from
LAS2 = {2: 0, 8: 0, 11: 0, 3: 1, 4: 1, 5: 1, 68: 1, 6: 2, 66: 2, 69: 3, 67: 4, 15: 4, 65: 5, 14: 6, 13: 6, 16: 6}
NC = len(CFG['classes'])

# ---------- the same steps as the app ----------
def grid_sample(xyz, g):
    """one point a cell: the first one in the file, as in the app"""
    k = np.floor(xyz / g).astype(np.int64); k -= k.min(0)
    key = (k[:, 0] * 2097152 + k[:, 1]) * 2097152 + k[:, 2]
    _, first = np.unique(key, return_index=True)
    return np.sort(first)

def features(xyz, rgb, inten, centre):
    f = np.zeros((len(xyz), 7), np.float32); f[:, :3] = xyz - centre
    if rgb is not None: f[:, 3:6] = rgb
    f[:, 6] = inten; return f

def knn(ref, q, k):
    from scipy.spatial import cKDTree
    _, i = cKDTree(ref).query(q, k=k); return i.reshape(len(q), k).astype(np.int32)

def levels(xyz):
    """the points come shuffled; each layer keeps the first quarter of the one before"""
    K, R = CFG['K'], CFG['R']; X, nb, sub, up = [xyz], [], [], []
    for r in R:
        n = len(X[-1]); m = n // r; i = knn(X[-1], X[-1], K); nb.append(i); sub.append(i[:m]); X.append(X[-1][:m]); up.append(knn(X[-1], X[-2], 1))
    return X, nb, sub, up

def inputs(f, X, nb, sub, up):
    d = {'feat': f[None]}
    for l in range(4):
        d[f'xyz{l}'] = X[l][None].astype(np.float32); d[f'neigh{l}'] = nb[l][None]; d[f'sub{l}'] = sub[l][None]; d[f'up{l}'] = up[l][None]
    return d

# ---------- the network ----------
class MLP(nn.Module):
    def __init__(s, a, b, act=True):
        super().__init__(); s.c = nn.Conv2d(a, b, 1); s.n = nn.BatchNorm2d(b); s.act = act
    def forward(s, x):
        x = s.n(s.c(x)); return Fn.leaky_relu(x, .2) if s.act else x

def gather(f, idx):
    """f [B,C,N,1], idx [B,M,K] -> [B,C,M,K]"""
    B, C = f.shape[0], f.shape[1]; M, K = idx.shape[1], idx.shape[2]
    g = torch.stack([torch.index_select(f[b, :, :, 0], 1, idx[b].reshape(-1).long()) for b in range(B)])
    return g.reshape(B, C, M, K)

class AttPool(nn.Module):
    def __init__(s, d, o):
        super().__init__(); s.fc = nn.Conv2d(d, d, 1, bias=False); s.mlp = MLP(d, o)
    def forward(s, x):
        w = torch.softmax(s.fc(x), dim=3); return s.mlp((x * w).sum(3, keepdim=True))

class Block(nn.Module):
    """dilated residual block: two rounds of local spatial encoding and attentive pooling"""
    def __init__(s, a, o):
        super().__init__(); h = o // 2
        s.m1 = MLP(a, h); s.e1 = MLP(10, h); s.p1 = AttPool(2 * h, h); s.e2 = MLP(h, h); s.p2 = AttPool(2 * h, o)
        s.m2 = MLP(o, 2 * o, False); s.sc = MLP(a, 2 * o, False)
    def forward(s, f, xyz, nb):
        B, N, _ = xyz.shape; K = nb.shape[2]
        x = xyz.permute(0, 2, 1).unsqueeze(3); xn = gather(x, nb); xc = x.expand(-1, -1, -1, K); rel = xc - xn
        geo = torch.cat([torch.sqrt((rel ** 2).sum(1, keepdim=True) + 1e-12), rel, xc, xn], 1)
        g = s.e1(geo); y = s.m1(f)
        y = s.p1(torch.cat([gather(y, nb), g], 1))
        g = s.e2(g); y = s.p2(torch.cat([gather(y, nb), g], 1))
        return Fn.leaky_relu(s.m2(y) + s.sc(f), .2)

class RandLA(nn.Module):
    def __init__(s):
        super().__init__(); D = CFG['D']
        s.fc0 = nn.Linear(7, 8); s.bn0 = nn.BatchNorm2d(8)
        ins = [8] + [2 * d for d in D[:-1]]; s.enc = nn.ModuleList([Block(a, o) for a, o in zip(ins, D)])
        s.mid = MLP(2 * D[-1], 2 * D[-1])
        dec_in = [2 * D[-1] + 2 * D[-2], D[-2] * 2 + 2 * D[-3], 2 * D[-3] + 2 * D[-4], 2 * D[-4] + 8]
        dec_out = [2 * D[-2], 2 * D[-3], 2 * D[-4], 32]
        s.dec = nn.ModuleList([MLP(a, o) for a, o in zip(dec_in, dec_out)])
        s.h1 = MLP(32, 64); s.h2 = MLP(64, 32); s.drop = nn.Dropout(.5); s.out = nn.Conv2d(32, NC, 1)
    def forward(s, feat, xyz0, xyz1, xyz2, xyz3, neigh0, neigh1, neigh2, neigh3, sub0, sub1, sub2, sub3, up0, up1, up2, up3):
        X, NB, SB, UP = [xyz0, xyz1, xyz2, xyz3], [neigh0, neigh1, neigh2, neigh3], [sub0, sub1, sub2, sub3], [up0, up1, up2, up3]
        f = Fn.leaky_relu(s.bn0(s.fc0(feat).permute(0, 2, 1).unsqueeze(3)), .2); skip = [f]
        for l in range(4):
            f = s.enc[l](f, X[l], NB[l]); f = gather(f, SB[l]).max(3, keepdim=True)[0]; skip.append(f) if l < 3 else None
        f = s.mid(f)
        for j in range(4):
            l = 3 - j; f = s.dec[j](torch.cat([gather(f, UP[l]), skip[l]], 1))
        f = s.out(s.drop(s.h2(s.h1(f))))
        return f.squeeze(3).permute(0, 2, 1)

NAMES = ['feat'] + [f'xyz{l}' for l in range(4)] + [f'neigh{l}' for l in range(4)] + [f'sub{l}' for l in range(4)] + [f'up{l}' for l in range(4)]

# ---------- the training files ----------
def read(path, everything=False):
    import laspy
    L = laspy.read(path); xyz = np.stack([np.asarray(L.x), np.asarray(L.y), np.asarray(L.z)], 1).astype(np.float64)
    names = set(L.point_format.dimension_names); rgb = None
    if 'red' in names and np.asarray(L.red).max() > 0:
        rgb = np.stack([np.asarray(L.red), np.asarray(L.green), np.asarray(L.blue)], 1).astype(np.float32); rgb /= 65535 if rgb.max() > 255 else 255
    I = np.asarray(L.intensity).astype(np.float32); q = np.percentile(I, 99) if I.max() > 0 else 1; I = np.clip(I / max(q, 1), 0, 1.5)
    cls = np.asarray(L.classification).astype(np.int64); lab = np.array([LAS2.get(int(c), -1) for c in range(256)])[cls]
    hand = np.asarray(L.user_data) == 1 if 'user_data' in names else np.zeros(len(cls), bool)
    if hand.any() and not everything: lab[~hand] = -1
    keep = grid_sample(xyz, CFG['grid']); xyz = xyz[keep]
    return {'name': os.path.basename(path), 'xyz': (xyz - xyz.mean(0)).astype(np.float32), 'rgb': rgb[keep] if rgb is not None else None, 'i': I[keep], 'y': lab[keep], 'hand': int(hand.sum())}

def block(S, rng, weights=None):
    from scipy.spatial import cKDTree
    if 'tree' not in S: S['tree'] = cKDTree(S['xyz'])
    ok = np.flatnonzero(S['y'] >= 0); N = CFG['N']
    c = S['xyz'][rng.choice(ok if len(ok) else np.arange(len(S['xyz'])), p=None if weights is None else weights[S['y'][ok]] / weights[S['y'][ok]].sum())]
    _, idx = S['tree'].query(c, k=min(N, len(S['xyz'])))
    idx = np.asarray(idx).reshape(-1)
    if len(idx) < N: idx = np.concatenate([idx, rng.choice(idx, N - len(idx))])
    rng.shuffle(idx); xyz = S['xyz'][idx]; centre = xyz.mean(0)
    f = features(xyz, S['rgb'][idx] if S['rgb'] is not None and rng.random() > .25 else None, S['i'][idx], centre)
    # turned about the upright, and a little tilted and stretched, so the network does not learn one way of standing
    a = rng.random() * 2 * np.pi; Rz = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]], np.float32)
    f[:, :3] = f[:, :3] @ Rz.T * rng.uniform(.95, 1.05)
    X, nb, sub, up = levels(f[:, :3].copy())
    return f, X, nb, sub, up, S['y'][idx]

def batch(scans, rng, B, weights):
    rows = [block(scans[rng.integers(len(scans))], rng, weights) for _ in range(B)]
    out = {'feat': torch.tensor(np.stack([r[0] for r in rows]))}
    for l in range(4):
        out[f'xyz{l}'] = torch.tensor(np.stack([r[1][l] for r in rows])); out[f'neigh{l}'] = torch.tensor(np.stack([r[2][l] for r in rows]))
        out[f'sub{l}'] = torch.tensor(np.stack([r[3][l] for r in rows])); out[f'up{l}'] = torch.tensor(np.stack([r[4][l] for r in rows]))
    return out, torch.tensor(np.stack([r[5] for r in rows]))

def score(net, scans, rng, dev, n=8):
    net.eval(); C = np.zeros((NC, NC), np.int64)
    with torch.no_grad():
        for _ in range(n):
            x, y = batch(scans, rng, 1, None); p = net(**{k: v.to(dev) for k, v in x.items()}).argmax(2).cpu().numpy().ravel(); y = y.numpy().ravel(); m = y >= 0
            np.add.at(C, (y[m], p[m]), 1)
    net.train(); iou = [C[i, i] / max(1, C[i].sum() + C[:, i].sum() - C[i, i]) for i in range(NC)]
    return float(np.trace(C) / max(1, C.sum())), iou, C

def train(a):
    dev = 'cuda' if torch.cuda.is_available() else 'cpu'; rng = np.random.default_rng(1); torch.manual_seed(1)
    scans = [read(p, a.all) for p in a.files]; hold = [s for s in scans if s['name'] in set(os.path.basename(h) for h in a.hold)]; tr = [s for s in scans if s not in hold] or scans
    cnt = np.bincount(np.concatenate([s['y'][s['y'] >= 0] for s in tr]), minlength=NC).astype(np.float64)
    print('points to learn from, by class:', dict(zip(CFG['classes'], cnt.astype(int))))
    if (cnt > 0).sum() < 2: print('Only one class is labelled, so the model can only ever answer that class. Label ground and the other classes too.', flush=True)
    w = 1 / np.sqrt(np.maximum(cnt, 1) / cnt.sum()); w[cnt == 0] = 0; w /= w[w > 0].mean()
    net = RandLA().to(dev); opt = torch.optim.Adam(net.parameters(), 1e-2); sch = torch.optim.lr_scheduler.ExponentialLR(opt, .95 ** (1 / max(1, a.steps / 100)))
    lossf = nn.CrossEntropyLoss(weight=torch.tensor(w, dtype=torch.float32, device=dev), ignore_index=-1); pick = np.where(cnt > 0, 1 / np.sqrt(np.maximum(cnt, 1)), 0)
    t0 = time.time()
    for s in range(1, a.steps + 1):
        x, y = batch(tr, rng, a.batch, pick); p = net(**{k: v.to(dev) for k, v in x.items()})
        loss = lossf(p.reshape(-1, NC), y.to(dev).reshape(-1)); opt.zero_grad(); loss.backward(); opt.step(); sch.step()
        if s % max(1, a.steps // 20) == 0 or s == a.steps:
            acc, iou, _ = score(net, hold or tr, rng, dev, 4); print(f'step {s}/{a.steps}  loss {loss.item():.3f}  {"held-out" if hold else "training"} accuracy {acc:.3f}  mIoU {np.mean([v for v, c in zip(iou, cnt) if c > 0]):.3f}  {time.time() - t0:.0f} s', flush=True)
    acc, iou, C = score(net, hold or tr, rng, dev, 16)
    info = {**CFG, 'trained': time.strftime('%Y-%m-%d'), 'files': [s['name'] for s in tr], 'held_out': [s['name'] for s in hold], 'accuracy': round(acc, 4),
            'iou': {c: round(v, 4) for c, v, n in zip(CFG['classes'], iou, cnt) if n > 0}, 'points': int(cnt.sum())}
    export(net.cpu().eval(), a.out, info); print('saved', a.out, json.dumps({k: info[k] for k in ('accuracy', 'iou', 'points')}))

def export(net, out, info):
    import onnx
    rng = np.random.default_rng(0); N = CFG['N']; xyz = (rng.random((N, 3)) * 30).astype(np.float32); f = features(xyz, rng.random((N, 3)).astype(np.float32), rng.random(N).astype(np.float32), xyz.mean(0))
    X, nb, sub, up = levels(f[:, :3].copy()); d = inputs(f, X, nb, sub, up); args = tuple(torch.tensor(d[k]) for k in NAMES)
    torch.onnx.export(net, args, out, input_names=NAMES, output_names=['logits'], opset_version=17, dynamo=False)
    m = onnx.load(out); e = m.metadata_props.add(); e.key = 'cstp'; e.value = json.dumps(info); m.producer_name = 'CSTP Scan RandLA-Net'; onnx.save(m, out)

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('out'); ap.add_argument('files', nargs='+')
    ap.add_argument('--steps', type=int, default=3000); ap.add_argument('--batch', type=int, default=6); ap.add_argument('--hold', nargs='*', default=[]); ap.add_argument('--all', action='store_true')
    a = ap.parse_args()
    if a.cmd == 'train': train(a)
