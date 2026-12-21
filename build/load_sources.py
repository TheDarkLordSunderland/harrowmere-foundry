"""Load the adventure's data from the existing generator scripts without letting them write files."""
import builtins, io, os, re, json, subprocess
SRC = '/mnt/project-files/harrowmere/src/'

def _safe_open(path, mode='r', *a, **k):
    if any(m in mode for m in 'wax+'):
        return io.StringIO()
    return builtins.open(path, mode, *a, **k)

def load(script):
    ns = {'open': _safe_open, '__name__': 'hm_loader'}
    code = builtins.open(SRC + script).read()
    exec(compile(code, script, 'exec'), ns)
    return ns

def pregens():
    s = builtins.open('/mnt/project-files/harrowmere/character-sheet.html').read()
    m = re.search(r'const P=(\{.*?\n\}\});', s, re.S) or re.search(r'const P=(\{.*?\}\});', s, re.S)
    js = 'const P=' + m.group(1) + '\nprocess.stdout.write(JSON.stringify(P));'
    out = subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout
    return json.loads(out)
