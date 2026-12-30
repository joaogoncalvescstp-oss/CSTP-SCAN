"""Train the point classes network from the rows tools/class_rows.js wrote. Needs numpy and torch.

    python3 tools/train_classes.py 1 rows1 first.json            # first look
    python3 tools/train_classes.py 2 rows2 data/classes.json first.json   # second look, on rows made with first.json

Scenes whose name matches HOLD are never trained on; the figures printed are for those alone.

Labelled scans used: YEG3D (Edmonton, CC BY 4.0, doi 10.5281/zenodo.20561546), Santiago urban dataset (CC BY 4.0, doi 10.5281/zenodo.24084470),
USGS 3DEP lidar of Saint Paul 2011 and 2022 and of Nashville 2022 (public domain). The 2022 Saint Paul scan got its building and tree classes from the 2011 one,
where both have a point in the same place. Overhead wires are simulated."""
import sys, glob, os, re, json, base64, numpy as np, torch
torch.manual_seed(1); torch.set_num_threads(4)
look, rows, out = int(sys.argv[1]), sys.argv[2], sys.argv[3]
HOLD = re.compile(r'Zone[67]-|HMLS_Segment_H|_como|_midway|nash4')
NC, NF = 7, 62 + (21 if look == 2 else 0)
def read(fs):
    A = [np.fromfile(f, 'f4').reshape(-1, NF + 2) for f in fs]
    A = np.concatenate(A); return torch.tensor(A[:, :NF]), torch.tensor(A[:, NF]).long(), torch.tensor(A[:, NF + 1])
fs = sorted(glob.glob(rows + '/*.f32')); tr = [f for f in fs if not HOLD.search(f)]; te = [f for f in fs if HOLD.search(f)]
X, y, w = read(tr); assert torch.isfinite(X).all()
mu, sd = X.mean(0), X.std(0).clamp(min=.02); W = w.clamp(max=20).sqrt()
net = torch.nn.Sequential(torch.nn.Linear(NF, 64), torch.nn.ReLU(), torch.nn.Linear(64, 48), torch.nn.ReLU(), torch.nn.Linear(48, NC))
cw = 1 / torch.bincount(y, W, NC).clamp(min=1).sqrt(); cw = cw / cw.mean()
Xn = (X - mu) / sd; n = len(y); B = 4096; E = 14; opt = torch.optim.AdamW(net.parameters(), 3e-3, weight_decay=1e-3); sch = torch.optim.lr_scheduler.OneCycleLR(opt, 6e-3, total_steps=E * (n // B)); 
print(len(tr), 'pieces to learn from,', n, 'rows;', len(te), 'held out', flush=True)
for e in range(E):
    p = torch.randperm(n); t = 0
    for i in range(n // B):
        k = p[i * B:(i + 1) * B]; q = W[k] * cw[y[k]]; l = (torch.nn.functional.cross_entropy(net(Xn[k]), y[k], reduction='none', label_smoothing=.03) * q).sum() / q.sum()
        opt.zero_grad(); l.backward(); opt.step(); sch.step(); t += l.item()
    print(e, round(t / (n // B), 4), flush=True)
def score(fs, name):
    X, y, w = read(fs); p = net((X - mu) / sd).argmax(1); C = np.zeros((NC, NC)); np.add.at(C, (y.numpy(), p.numpy()), w.numpy())
    iou = np.diag(C) / np.maximum(1, C.sum(0) + C.sum(1) - np.diag(C)); print(name, 'right %.1f%%' % (100 * np.trace(C) / C.sum()), 'IoU', ' '.join('%.2f' % v if s else '-' for v, s in zip(iou, C.sum(1))))
with torch.no_grad():
    print('                 ground plants building vehicle pole fence wire')
    for k, n_ in (('/y_', 'street, Edmonton'), ('/s_', 'street, Santiago'), ('/o_', 'aerial 2011'), ('/n_', 'aerial 2022'), ('/t_', 'aerial Nashville')):
        q = [f for f in te if k in f]
        if q: score(q, n_)
# the scaling goes into the first layer, and the weights are kept as 16 bit whole numbers
L = [m for m in net if hasattr(m, 'weight')]; data = []; layers = []
for i, m in enumerate(L):
    w, b = m.weight.detach().numpy().copy(), m.bias.detach().numpy().copy()
    if i == 0: b = b - (w * (mu / sd).numpy()).sum(1); w = w / sd.numpy()
    s, t = float(np.abs(w).max() / 32767), float(np.abs(b).max() / 32767); data += [np.round(w / s).astype('<i2').ravel(), np.round(b / t).astype('<i2')]; layers.append({'n': w.shape[0], 'm': w.shape[1], 's': s, 't': t})
raw = np.concatenate(data).tobytes(); nets = [layers]
if look == 2: a = json.load(open(sys.argv[4])); nets = a['nets'] + nets; raw = base64.b64decode(a['data']) + raw
json.dump({'nets': nets, 'data': base64.b64encode(raw).decode()}, open(out, 'w')); print(out, os.path.getsize(out) // 1024, 'KB')
