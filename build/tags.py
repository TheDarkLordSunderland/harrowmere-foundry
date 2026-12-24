"""Adds the blessed and cursed weapon data to packs-src: scavenged weapons, enemy tags and the rules text.
Run from the repository root, then run compile.mjs. Safe to run twice."""
import glob, hashlib, html, json, re

STATS = {'systemId': 'harrowmere', 'systemVersion': '1.19.0', 'coreVersion': '14.371'}
ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'


def fid(key):
    n = int(hashlib.sha256(key.encode()).hexdigest(), 16)
    return ''.join(ABC[(n // 62 ** i) % 62] for i in range(16))


def save(path, d):
    with open(path, 'w') as fh:
        fh.write(json.dumps(d, indent=1, ensure_ascii=False))


# name, specialty, damage, cursed or blessed, armour-piercing, notes, where it's found
SCAVENGED = [
    ('Witchglass dagger', 'Blades', 'W4K', 'cursed', False, 'Easy to hide. It hums when Gnawkin are near, and they can hear it too.', 'Gnawkin'),
    ("Overseer's hook-whip", 'Brawling', 'W4M', 'cursed', False, 'Reaches over the front rank. Margin 5+: drag whoever you hit to your feet.', 'Gnawkin'),
    ('Witchglass pistol', 'Firearms', 'W3K', 'cursed', True, 'Armour-piercing. Three shots, and nobody here can make more. On a 20 it also bursts: W4M to the shooter.', 'Gnawkin'),
    ('Grave-cold sword', 'Blades', 'W3K', 'cursed', False, 'Frost on the blade, even by the fire.', "The Countess's dead"),
    ('Fang-knife', 'Blades', 'W4M', 'cursed', False, 'Easy to hide. Can be thrown.', "The Countess's dead"),
    ('Court rapier', 'Fencing', 'W3K', 'cursed', False, '+2 against a single opponent in a duel. Worn by her get, and older than the kingdom.', "The Countess's dead"),
    ("Barrow warden's sword", 'Blades', 'W3K', 'blessed', False, 'Buried with a Lantern knight who never rose. It has never rusted, and its blessing never fades.', "The Countess's dead"),
    ('Black sword', 'Blades', 'M2K', 'cursed', False, '-2 unless Strength 9+. There is only one: take it from the Pale Cavalier.', 'The Pale Cavalier'),
]
DEX = {'Firearms', 'Fencing'}


def scavenged():
    folder = fid('scavenged-folder')
    save(f'packs-src/armoury/Scavenged_weapons_{folder}.json', {
        '_id': folder, 'name': 'Scavenged weapons', 'type': 'Item', 'folder': None, 'sorting': 'm', 'sort': 600,
        'color': None, 'flags': {}, 'description': '', '_key': f'!folders!{folder}', '_stats': STATS})
    for i, (name, spec, code, tag, ap, notes, where) in enumerate(SCAVENGED):
        _id = fid('scavenged-' + name)
        esc = lambda t: html.escape(t, quote=False)
        slug = re.sub(r'[^A-Za-z0-9]+', '_', name).strip('_')
        save(f'packs-src/armoury/{slug}_{_id}.json', {
            '_id': _id, 'name': name, 'type': 'weapon', 'img': 'icons/svg/sword.svg',
            'system': {'damage': code, 'skill': spec, 'ability': 'dex' if spec in DEX else 'str', 'ap': ap,
                       'blessed': tag == 'blessed', 'blessedDawns': 0, 'cursed': tag == 'cursed', 'powder': 'none',
                       'attack': 0, 'reload': '', 'price': 'loot',
                       'description': f'<p>{tag.capitalize()}. Found on: {esc(where)}. Specialty: {spec}.</p><p>{esc(notes)}</p>'},
            'effects': [], 'flags': {}, 'sort': i * 10, 'ownership': {'default': 0}, '_stats': STATS,
            '_key': f'!items!{_id}', 'folder': folder})


def enemies():
    for path in glob.glob('packs-src/bestiary/*.json') + glob.glob('packs-src/factions/*.json'):
        d = json.load(open(path))
        if d.get('type') != 'npc':
            continue
        if re.match(r"(Witchfinder's men|Lantern knights)", d['name']):
            d['system'].update(blessed=True, cursed=False)
        elif d['name'] == 'Witch-Captain Sebald Rook':
            _id = fid('rook-blessed-sword')
            d['items'] = [i for i in d['items'] if i['_id'] != _id] + [{
                '_id': _id, 'name': 'Blessed sword W3K', 'type': 'weapon', 'img': 'icons/svg/sword.svg',
                'system': {'damage': 'W3K', 'skill': '', 'ability': 'str', 'ap': False, 'blessed': True, 'blessedDawns': 0,
                           'cursed': False, 'powder': 'none', 'attack': 0, 'reload': '', 'price': '', 'description': ''},
                'effects': [], 'flags': {}, 'sort': 0, 'ownership': {'default': 0}, '_stats': STATS,
                '_key': f"!actors.items!{d['_id']}.{_id}"}]
        else:
            continue
        save(path, d)


if __name__ == '__main__':
    scavenged()
    enemies()
