"""Writes tools/train_randlanet.ipynb from tools/randlanet.py, so the notebook always holds the same trainer.
    python3 tools/make_notebook.py"""
import json, os
here = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(here, 'randlanet.py')).read()
md = lambda *t: {'cell_type': 'markdown', 'metadata': {}, 'source': '\n'.join(t)}
code = lambda *t: {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [], 'source': '\n'.join(t)}
cells = [
 md('# Train the CSTP Scan AI (RandLA-Net)',
    '',
    'This notebook teaches RandLA-Net the classes of **your own scans** and makes one model file (`cstp-randlanet.onnx`) that CSTP Scan loads.',
    '',
    '1. In CSTP Scan, open a scan, open **Classes**, and label points under **Teach the AI** (Label by box). Then **Save training file (LAS)**. Do this on a few scans.',
    '2. Here: **Runtime > Change runtime type > T4 GPU**, then run the cells in order (the play button on each, or **Runtime > Run all**).',
    '3. When the last cell finishes, the browser downloads `cstp-randlanet.onnx`. In CSTP Scan: **Classes > Load a trained model (.onnx)**.',
    '',
    'Only the points labelled by hand are learned from. Keep one scan apart (HOLD below) so the score is on a scan the network has not seen.',
    'The network is written from the paper (Hu et al., CVPR 2020) and starts from nothing: no outside weights, so the model comes only from the city\'s scans.'),
 md('## 1. Tools'),
 code('!pip -q install laspy onnx', 'import torch; print(\'GPU:\', torch.cuda.get_device_name(0) if torch.cuda.is_available() else \'none, so this will be slow: Runtime > Change runtime type > T4 GPU\')'),
 md('## 2. The trainer', 'The same file as `tools/randlanet.py` in the repository.'),
 code('%%writefile randlanet.py', src.rstrip('\n')),
 md('## 3. Your training files', 'Pick the `_training.las` files CSTP Scan saved. They stay in this Colab session and are gone when it closes.'),
 code('from google.colab import files', 'import os', 'os.makedirs(\'scans\', exist_ok=True); os.chdir(\'scans\')', 'up = files.upload()', 'os.chdir(\'..\')', 'print(\'\\n\'.join(sorted(os.listdir(\'scans\'))))'),
 md('## 4. Train', 'STEPS: 3000 is a good start on a T4 GPU (about 10 to 20 minutes). HOLD: the name of one file to keep apart for the score, or leave it empty with one file.'),
 code('import glob, shlex', 'STEPS = 3000', 'BATCH = 8', "HOLD = ''   # for example 'Selby_Ave_training.las'",
      "las = sorted(glob.glob('scans/*.las')); assert las, 'Upload the training files in step 3 first.'",
      "hold = f'--hold {shlex.quote(HOLD)}' if HOLD else ''",
      "!python randlanet.py train cstp-randlanet.onnx {' '.join(shlex.quote(f) for f in las)} --steps {STEPS} --batch {BATCH} {hold}"),
 md('## 5. Download the model', 'Then in CSTP Scan: **Classes > Load a trained model (.onnx)**. The app keeps it and classifies with it until you pick the built-in network again.'),
 code("files.download('cstp-randlanet.onnx')"),
]
nb = {'cells': cells, 'metadata': {'accelerator': 'GPU', 'colab': {'provenance': [], 'gpuType': 'T4'}, 'kernelspec': {'name': 'python3', 'display_name': 'Python 3'}, 'language_info': {'name': 'python'}}, 'nbformat': 4, 'nbformat_minor': 0}
for c in nb['cells']: c['source'] = [l + '\n' for l in c['source'].split('\n')]; c['source'][-1] = c['source'][-1].rstrip('\n')
json.dump(nb, open(os.path.join(here, 'train_randlanet.ipynb'), 'w'), indent=1); print('wrote tools/train_randlanet.ipynb')
