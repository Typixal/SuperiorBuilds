"""One-off: list skill differences between two superior_skills jars (read-only).
Usage: python skill_changes.py OLD.jar NEW.jar OUT.json"""
import json, sys, zipfile
P = 'data/superior_skills/ability_authoring/abilities/'

def load(jar):
    z = zipfile.ZipFile(jar)
    return {n[len(P):-5]: json.loads(z.read(n)) for n in z.namelist() if n.startswith(P) and n.endswith('.json')}

def flat(o, path=''):
    if isinstance(o, dict):
        for k, v in o.items(): yield from flat(v, f'{path}.{k}' if path else k)
    elif isinstance(o, list):
        for i, v in enumerate(o): yield from flat(v, f'{path}.{i}')
    else: yield path, o

old, new = load(sys.argv[1]), load(sys.argv[2])
out = []
for k in sorted(old.keys() | new.keys()):
    if old.get(k) == new.get(k): continue
    title = (new.get(k) or old[k]).get('node_title') or ''
    if k not in new: status, ch = 'removed', []
    elif k not in old: status, ch = 'added', []
    else:
        a, b = dict(flat(old[k])), dict(flat(new[k])); status = 'changed'
        ch = [[p, a.get(p), b.get(p)] for p in sorted(a.keys() | b.keys()) if a.get(p) != b.get(p)]
    out.append({'id': k, 'title': title, 'status': status, 'changes': ch})
json.dump(out, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
