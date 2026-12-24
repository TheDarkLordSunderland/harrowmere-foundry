"""Add the daylight expedition journals, enemies, tokens and mine map to the system.

Run on its own: it only writes its own files. Usage: expeditions.py <folder holding expeditions.py and mine_map.py>
"""
import hashlib, importlib.util, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
sys.argv = sys.argv[:1]
sys.path.insert(0, SRC)
spec = importlib.util.spec_from_file_location('exp_pages', os.path.join(SRC, 'expeditions.py'))
pages = importlib.util.module_from_spec(spec); spec.loader.exec_module(pages)
ART = 'systems/harrowmere/assets/'
STATS = {'_stats': {'systemId': 'harrowmere', 'systemVersion': '1.0.0', 'coreVersion': '14.371'}}

def fid(*parts):
    n = int(hashlib.sha1('|'.join(map(str, parts)).encode()).hexdigest(), 16); s = ''
    a = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    for _ in range(16): n, r = divmod(n, 62); s += a[r]
    return s

def write(pack, doc):
    safe = re.sub(r'[^A-Za-z0-9]+', '_', doc['name'])[:50]
    json.dump(doc, open(f"{ROOT}/packs-src/{pack}/{safe}_{doc['_id']}.json", 'w'), indent=1, ensure_ascii=False)

def journal(pack, name, body, sort):
    jid = fid(pack, 'journal', name); out = []
    for i, (title, content, image) in enumerate(body):
        pid = fid(jid, i, title)
        d = {'_id': pid, 'name': title, 'type': 'image' if image else 'text', 'sort': (i + 1) * 100, 'title': {'show': not image, 'level': 1},
             'flags': {}, 'ownership': {'default': -1}, '_key': f'!journal.pages!{jid}.{pid}', **STATS}
        if image: d['src'] = content; d['image'] = {'caption': title}
        else: d['text'] = {'content': content, 'format': 1}
        out.append(d)
    write(pack, {'_id': jid, 'name': name, 'pages': out, 'folder': None, 'sort': sort, 'flags': {}, 'ownership': {'default': 0}, '_key': f'!journal!{jid}', **STATS})

def strip(h):  # the paper tracks live on the siege board in Foundry
    h = re.sub(r'<div class="boxes">.*?</div>', '', h, flags=re.S)
    return h.replace('For the table: put this in front of the players', 'For the players')

table = [(t, strip(b), False) for k, t, b in pages.SECTIONS if k == 'table' and '<svg' not in b]
gm = [(t, ART + 'old-delve-gm.webp', True) if '<svg' in b else (t, b, False) for k, t, b in pages.SECTIONS if k == 'gm']
journal('rules', 'Harrowmere: beyond the barricade', table + [("The Old Delve: the town's plan", ART + 'old-delve.webp', True)], 20)
journal('gm-guide', 'GM: daylight expeditions', gm, 40)

swarm = next(json.load(open(f'{ROOT}/packs-src/bestiary/{f}')) for f in os.listdir(f'{ROOT}/packs-src/bestiary') if f.startswith('Gnawkin_swarm'))
def actor(name, attack, damage, armour, breaks, notes, img, sort):
    d = json.loads(json.dumps(swarm)); aid = fid('bestiary', 'npc', name)
    d.update({'_id': aid, 'name': name, 'img': ART + 'tokens/' + img, '_key': f'!actors!{aid}', 'sort': sort})
    d['system'].update({'attack': attack, 'damage': damage.split()[-1], 'armour': armour, 'breaksAt': breaks, 'mob': False, 'notes': f'<p><b>Damage:</b> {damage}</p><p>{notes}</p>'})
    d['prototypeToken']['name'] = name; d['prototypeToken']['texture']['src'] = d['img']
    return write('bestiary', d) or d
actor('Gnawkin overseer', 10, 'Hooked whip W4M', 1, 2, "Swarms near him don't break. Carries a tunnel map: take it for -1 on the Gnawkin clock. He would rather bargain than die.", 'gnawkin-overseer.webp', 500)
actor('The brood-mother', 14, 'Teeth and claws M3K', 2, 5, "Big as a plough-horse, and blind. She attacks whoever made the most noise this round: guns first, then shouting, then steel. Anyone who stands still and silent can't be her target. While she lives, no swarm near her breaks.", 'the-brood-mother.webp', 510)

dragoons = next(json.load(open(f'{ROOT}/packs-src/bestiary/{f}')) for f in os.listdir(f'{ROOT}/packs-src/bestiary') if f.startswith('Ostrel_dragoons'))
aid = fid('bestiary', 'npc', 'Ostrel bandits, four')
dragoons.update({'_id': aid, 'name': 'Ostrel bandits, four', '_key': f'!actors!{aid}', 'sort': dragoons['sort'] + 1})
for i, it in enumerate(dragoons['items']): it['_id'] = fid(aid, 'item', i); it['_key'] = f"!actors.items!{aid}.{it['_id']}"
dragoons['img'] = ART + 'tokens/engravings/ostrel-riders-with-lever-rifles.webp'
dragoons['prototypeToken']['name'] = dragoons['name']; dragoons['prototypeToken']['texture']['src'] = dragoons['img']
dragoons['system'].update({'attack': 11, 'damage': 'W3K', 'ap': True, 'armour': 1, 'breaksAt': 2, 'mob': True,
    'notes': '<p><b>Damage:</b> Six-guns W3K</p><p>Deserters with a stolen wagon. Cartridges: misfire only on a 20, and work in the rain. If charmed by the Countess, they don\'t break.</p>'})
write('bestiary', dragoons)
