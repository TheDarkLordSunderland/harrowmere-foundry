"""Build the compendium source JSON for the Harrowmere Foundry system."""
import hashlib, html as H, json, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(__file__))
import load_sources as L

OUT = '/home/user/hmf/harrowmere/packs-src'
HM = '/mnt/project-files/harrowmere/'
shutil.rmtree(OUT, ignore_errors=True)
U = H.unescape
e = H.escape

def fid(*parts):
    h = hashlib.sha1('|'.join(map(str, parts)).encode()).hexdigest()
    alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    n = int(h, 16); s = ''
    for _ in range(16): n, r = divmod(n, 62); s += alphabet[r]
    return s

def write(pack, doc):
    d = os.path.join(OUT, pack); os.makedirs(d, exist_ok=True)
    safe = re.sub(r'[^A-Za-z0-9]+', '_', doc['name'])[:50]
    with open(os.path.join(d, f"{safe}_{doc['_id']}.json"), 'w') as f: json.dump(doc, f, indent=1, ensure_ascii=False)

STATS = {'_stats': {'systemId': 'harrowmere', 'systemVersion': '1.0.0', 'coreVersion': '14.371'}}
STEP = {'snafued': 1, 'wounded': 2, 'maimed': 3, 'down': 4, 'killed': 5, 'never': 6}
CODE = re.compile(r'\b([SWMDK]\d[SWMDK])\b')
AP_WORDS = re.compile(r'musket|pistol|crossbow|gun|rifle|carbine|six-gun|armour-piercing|cannon|bombard', re.I)
MOB_WORDS = re.compile(r'\b(mob|pack|swarm|band|crew|gang|party|pair|four|three|flock|troop|host|crowd|crowds|dead|knights|sisters|riders|bandits|dragoons|men|hags|sleepers|battery|kin|nobs|cuirassiers)\b', re.I)

def item(pack_actor_id, kind, name, system, img, sort=0, key_prefix=None):
    iid = fid(pack_actor_id, kind, name)
    d = {'_id': iid, 'name': name, 'type': kind, 'img': img, 'system': system, 'effects': [], 'flags': {}, 'sort': sort, 'ownership': {'default': 0}, **STATS}
    d['_key'] = f'!actors.items!{pack_actor_id}.{iid}' if key_prefix == 'actor' else f'!items!{iid}'
    return d

IMG = {'weapon': 'icons/svg/sword.svg', 'armour': 'icons/svg/shield.svg', 'specialty': 'icons/svg/book.svg',
       'gift': 'icons/svg/aura.svg', 'gear': 'icons/svg/item-bag.svg', 'trait': 'icons/svg/upgrade.svg'}

def proto(name, friendly=False, linked=False):
    return {'name': name, 'actorLink': linked, 'disposition': 1 if friendly else -1, 'displayBars': 20, 'displayName': 30,
            'bar1': {'attribute': 'wounds'}, 'bar2': {'attribute': None}, 'texture': {'src': 'icons/svg/mystery-man.svg'}}

def actor(pack, name, kind, system, items_fn=None, folder=None, sort=0, img='icons/svg/mystery-man.svg', friendly=False):
    aid = fid(pack, name, folder)
    d = {'_id': aid, 'name': name, 'type': kind, 'img': img, 'system': system, 'items': [], 'effects': [], 'folder': folder,
         'sort': sort, 'flags': {}, 'ownership': {'default': 0}, 'prototypeToken': proto(name, friendly, kind == 'villager'), **STATS,
         '_key': f'!actors!{aid}'}
    if items_fn: d['items'] = items_fn(aid)
    write(pack, d)
    return d

def folder(pack, name, kind, parent=None, sort=0, color=None):
    fid_ = fid(pack, 'folder', name, parent)
    d = {'_id': fid_, 'name': name, 'type': kind, 'folder': parent, 'sorting': 'm', 'sort': sort, 'color': color, 'flags': {},
         'description': '', '_key': f'!folders!{fid_}', **STATS}
    write(pack, d)
    return fid_

def num(s, default=0):
    m = re.search(r'\d+', str(s))
    return int(m.group()) if m else default

# ------------------------------------------------------------------
# NPC parsing
# ------------------------------------------------------------------
def weapons_from(text, aid, base_attack):
    """Find damage codes in text like 'Halberd W3K or musket M3K (2 rounds to reload)'."""
    out = []
    parts = re.split(r',\s*(?=[A-Z][^,]*\b[SWMDK]\d[SWMDK]\b)|\bor\b|;', text)
    for p in parts:
        m = CODE.search(p)
        if not m: continue
        label = p[:m.start()].strip(' ,.:+') or 'Attack'
        label = re.sub(r'^\s*(and|plus)\s+', '', label)
        label = label.split(':')[-1].strip() or 'Attack'
        label = label[0].upper() + label[1:] if label else 'Attack'
        rest = p[m.end():].strip(' ,.')
        out.append((label, m.group(1), bool(AP_WORDS.search(p)), rest))
    return out

def npc_system(attack, damage_text, armour_text, breaks_text, notes, faction='', mob=None, name='', stats_text=''):
    blob = ' '.join([str(damage_text), str(notes), stats_text])
    atk_nums = [int(x) for x in re.findall(r'\d+', str(attack))]
    a = atk_nums[-1] if atk_nums else 0
    codes = CODE.findall(str(damage_text)) or CODE.findall(stats_text)
    arm_t = str(armour_text)
    prot = 0
    pm = re.search(r'prot(?:ection|\.)\s*(\d+)', arm_t + ' ' + stats_text, re.I)
    if pm: prot = int(pm.group(1))
    armour = 0
    am = re.search(r'(?<!prot\. )(?<!protection )\b(\d+)', arm_t) if not re.match(r'\s*prot', arm_t, re.I) else None
    if am: armour = int(am.group(1))
    sm = re.search(r'Armour\s+(\d+)', stats_text)
    if sm: armour = int(sm.group(1))
    bt = str(breaks_text).lower()
    bm = re.search(r'break[s]? at (\w+)', blob, re.I)
    breaks = STEP.get(bt.strip(), None) or (STEP.get(bm.group(1).lower()) if bm else None) or 4
    if re.search(r'never break|breaks: never|don\'t break', blob, re.I) and breaks == 4: breaks = 6
    ignore = 2 if re.search(r'ignores? Snafued and Wounded', blob, re.I) else 1 if re.search(r'ignores? Snafued', blob, re.I) else 0
    lives = 2 if re.search(r'Killed twice', blob, re.I) else 1
    st = {}
    for key, word in [('str', 'Strength'), ('dex', 'Dexterity'), ('con', 'Constitution'), ('int', 'Intelligence'), ('wis', 'Wisdom'), ('cha', 'Charisma'), ('power', 'Power'), ('stealth', 'Stealth')]:
        m = re.search(word + r'\s+(\d+)', blob)
        st[key] = int(m.group(1)) if m else 0
    if mob is None: mob = bool(MOB_WORDS.search(name))
    return {
        'faction': faction, 'attack': a, 'damage': codes[0] if codes else '', 'ap': bool(codes and AP_WORDS.search(str(damage_text).split(codes[0])[0][-40:] + codes[0])) or bool(re.search(r'armour-piercing', blob, re.I)),
        'armour': armour, 'protection': prot, 'breaksAt': breaks, 'ignore': ignore, 'lives': lives, 'killsTaken': 0,
        'mob': mob, 'heldBack': False, 'cost': 0, 'wounds': {'value': 0, 'max': 5}, 'stats': st, 'notes': ''
    }

def npc_items(aid, damage_text, attack_text):
    its = []
    ws = weapons_from(str(damage_text), aid, 0)
    shoot = re.match(r'\s*(\d+)\s*shoot', str(attack_text))
    if len(ws) > 1 or shoot:
        for i, (label, code, ap, rest) in enumerate(ws):
            att = int(shoot.group(1)) if shoot and AP_WORDS.search(label + ' ' + rest) else 0
            its.append(item(aid, 'weapon', f'{label} {code}', {'damage': code, 'skill': '', 'ability': 'str', 'ap': ap, 'powder': 'none',
                            'attack': att, 'reload': '', 'price': '', 'description': e(rest)}, IMG['weapon'], i, 'actor'))
    return its

def notes_html(*paras):
    return ''.join(f'<p>{p}</p>' for p in paras if p)

# ------------------------------------------------------------------
# Bestiary (GM roster)
# ------------------------------------------------------------------
roster = L.load('roster.py')['R']
fsort = 0
for gi, (group, rows) in enumerate(roster):
    fo = folder('bestiary', group, 'Actor', sort=gi * 1000)
    for ri, (name, atk, dmg, arm, brk, notes) in enumerate(rows):
        sysd = npc_system(atk, dmg, arm, brk, notes, faction=group, name=name)
        if name.startswith('Townsfolk band'): sysd['damage'] = 'W3K'
        sysd['notes'] = notes_html(f'<b>Damage:</b> {e(dmg)}', e(notes))
        if group == 'Your own people':
            sysd['stats'].update({k: 8 for k in ('str', 'dex', 'con', 'int', 'wis', 'cha')}) if name.startswith(('Villager', 'Militia', 'Watch')) else None
        actor('bestiary', name, 'npc', sysd, lambda aid, d=dmg, a=atk: npc_items(aid, d, a), folder=fo, sort=ri * 10,
              friendly=(group == 'Your own people'))

# ------------------------------------------------------------------
# Factions
# ------------------------------------------------------------------
fac = L.load('factions.py')
F = [x for x in fac['F'] if isinstance(x, dict)] + [fac['BRANDT']]
for fi, f in enumerate(F):
    fname = f['n']
    top = folder('factions', fname, 'Actor', sort=fi * 1000)
    held = None
    want = f"<p><i>{e(f['tag'])}.</i> <b>Wants:</b> {e(f['want'])}</p>"
    clock = f.get('clock')
    clock_html = f"<p><b>Clock: {e(clock[0])}</b> ({clock[1]}). Fills: {e(clock[2])}. Hinder: {e(clock[3])}.</p>" if clock else ''
    tricks = ''.join(f'<li>{e(t)}</li>' for t in f.get('tricks', []))
    tricks_html = f'<p><b>Tricks</b></p><ul>{tricks}</ul>' if tricks else ''
    for li, (name, stats, notes) in enumerate(f.get('leaders', [])):
        stats_u = U(stats)
        if 'Attack' not in stats_u:
            sysd = npc_system(0, '', '', '', notes, faction=fname, mob=False, name=name, stats_text=stats_u)
        else:
            sysd = npc_system(re.search(r'Attack (\d+)', stats_u).group(1), stats_u, '', '', U(notes), faction=fname, mob=bool(re.search(r'three|, \d+\b', name)) and 'Sleepers' in name, name=name, stats_text=stats_u)
        sysd['notes'] = notes_html(e(stats_u), U(notes) if '<' in notes else e(U(notes))) + want + clock_html + tricks_html + (f"<p><b>Running them:</b> {f['run']}</p>" if f.get('run') else '')
        if name.startswith('The Sleepers'): sysd['protection'] = 0
        actor('factions', name, 'npc', sysd, lambda aid, s=stats_u: npc_items(aid, s, ''), folder=top, sort=li * 10)
    for ui_, (name, atk, dmg, arm, special) in enumerate(f.get('forces', [])):
        sysd = npc_system(atk, dmg, arm, '', special, faction=fname, name=name)
        sysd['notes'] = notes_html(f'<b>Damage:</b> {e(dmg)}', U(special) if '<' in special else e(U(special)))
        actor('factions', name, 'npc', sysd, lambda aid, d=dmg, a=atk: npc_items(aid, d, a), folder=top, sort=100 + ui_ * 10)
    secrets = f.get('secret', [])
    if secrets:
        held = folder('factions', f'{fname}: held back for later nights', 'Actor', parent=top, sort=900, color='#7a1015')
        for si, (name, atk, dmg, arm, special) in enumerate(secrets):
            if atk in ('—', '') and not CODE.search(dmg):
                continue  # lore, not a creature: it lives in the faction sheets journal
            sysd = npc_system(atk if atk not in ('—', '') else 0, dmg, arm, '', U(special), faction=fname, name=name)
            sysd['heldBack'] = True
            sysd['notes'] = notes_html(f'<b>Damage:</b> {e(dmg)}', U(special)) + (f"<p><b>Secret:</b> {f['secret_note']}</p>" if si == 0 and f.get('secret_note') else '')
            actor('factions', name, 'npc', sysd, lambda aid, d=dmg, a=atk: npc_items(aid, d, a), folder=held, sort=si * 10)

# ------------------------------------------------------------------
# Gutrakk's warband
# ------------------------------------------------------------------
nine = L.load('nine.py')
wb = folder('warband', "Gutrakk's warband", 'Actor')
g_sys = npc_system(15, 'Great cleaver D2K', '4', 'never', 'Ignores Snafued and Wounded. Must be Killed twice.', faction='The Grenn', mob=False, name='Gutrakk')
g_sys['stats']['cha'] = 12
orders = ''.join(f'<li><b>{e(t)}</b> {e(b)}</li>' for t, b in nine['orders'])
g_sys['notes'] = ('<p>The biggest, loudest Grenn in the Bowl. You want the church bell. You respect anyone who stands and fights you, and despise anyone who runs.</p>'
                  '<p><b>Each round of a Grenn fight</b>, pick one order and read it out in your best war-voice:</p><ul>' + orders + '</ul>'
                  '<p><b>Roar:</b> gain one each time a villager goes Down. Spend one to rally a broken mob, or to shrug off one hit.</p>'
                  '<p><b>When you lose:</b> if Gutrakk dies, every Grenn mob on the table breaks and runs, and the villager who killed you gets a line in the Ballad.</p>'
                  '<p><b>Plunder:</b> 15 for the first Grenn night you play, 25 in the finale (plus Bonebreaker for free). A unit that broke but wasn\'t Killed comes back free next night.</p>')
actor('warband', 'Warboss Gutrakk', 'npc', g_sys, folder=wb, sort=0)
bb = npc_system(14, 'Gore and trample D2K', '4', 'never', 'Gutrakk rides it in the finale. Charges through a band and out the other side.', faction='The Grenn', mob=False, name='Bonebreaker')
bb['notes'] = '<p>Gutrakk\'s war-boar, free in the finale. Charges through a band and out the other side.</p>'
actor('warband', 'Bonebreaker, the war-boar', 'npc', bb, folder=wb, sort=5)
for ui_, (name, cost, atk, dmg, arm, brk, what) in enumerate(nine['U']):
    sysd = npc_system(atk, dmg, arm, brk, what, faction='The Grenn', name=name)
    sysd['cost'] = int(cost)
    sysd['notes'] = notes_html(f'<b>Costs {cost} plunder.</b> {e(what)}', f'<b>Damage:</b> {e(dmg)}')
    actor('warband', name, 'npc', sysd, lambda aid, d=dmg, a=atk: npc_items(aid, d, a), folder=wb, sort=10 + ui_ * 10)
cf = folder('warband', "Mogrub's contraptions", 'Actor', sort=500)
for ci, (name, cost, what) in enumerate(nine['C']):
    codes = CODE.findall(what)
    sysd = npc_system(9, what, '2', 'never', what, faction='The Grenn', mob=True, name=name)
    sysd['cost'] = int(cost)
    sysd['notes'] = notes_html(f'<b>Costs {cost} plunder.</b> Mogrub builds one each Day phase. If the villagers wreck it in a raid, you get half back.', e(what))
    actor('warband', name, 'npc', sysd, folder=cf, sort=ci * 10)

# ------------------------------------------------------------------
# Items: armoury, gifts, traits
# ------------------------------------------------------------------
g = L.load('gen.py')
DEX = {'Firearms', 'Bows', 'Slings', 'Throwing', 'Fencing', 'Lasso'}

def weapon_sys(name, spec, code, price, notes):
    powder = 'none'
    if spec == 'Firearms':
        powder = 'cartridge' if 'Ostrel' in name else 'wheellock' if re.search(r'wheellock', name + notes, re.I) else 'matchlock'
    return {'damage': '' if code == 'special' else code, 'skill': spec, 'ability': 'dex' if spec in DEX else 'str',
            'ap': bool(re.search(r'armour-piercing', notes, re.I)), 'powder': powder, 'attack': 0,
            'reload': (re.search(r'(\d+ rounds? to reload)', notes) or [None, ''])[1] if re.search(r'rounds? to reload', notes) else '',
            'price': price, 'description': f'<p>Specialty: {e(spec)}.</p>' + (f'<p>{e(notes)}</p>' if notes else '')}

af = {k: folder('armoury', k, 'Item', sort=i * 100) for i, k in enumerate(['Weapons', 'Armour', 'Items', 'Beasts and hirelings', 'Services', 'Ostrel kit'])}
for i, (n, sp, d, p, no) in enumerate(g['W']):
    d_ = item('arm', 'weapon', n, weapon_sys(n, sp, d, p, no), IMG['weapon'], i * 10); d_['folder'] = af['Weapons'] if 'Ostrel' not in n and n != 'Lasso' else af['Ostrel kit']; write('armoury', d_)
for i, (n, r, p, no) in enumerate(g['A']):
    d_ = item('arm', 'armour', n, {'rating': num(r), 'protection': 0, 'equipped': True, 'price': p, 'description': f'<p>{e(no)}</p><p>Guns and crossbows halve armour, rounding down.</p>'}, IMG['armour'], i * 10)
    d_['folder'] = af['Armour']; write('armoury', d_)
d_ = item('arm', 'armour', 'Blessed medal or relic', {'rating': 0, 'protection': 2, 'equipped': True, 'price': '2s', 'description': '<p>Protection 2 against witchery, curses and things from the Other Side. +2 to resist the mind.</p>'}, IMG['armour'], 99)
d_['folder'] = af['Armour']; write('armoury', d_)
for key, fo in [('I', 'Items'), ('B', 'Beasts and hirelings'), ('S', 'Services'), ('OI', 'Ostrel kit')]:
    for i, (n, p, ef) in enumerate(g[key]):
        d_ = item('arm', 'gear', n, {'quantity': 1, 'price': p, 'description': f'<p>{e(ef)}</p>'}, IMG['gear'], i * 10)
        d_['folder'] = af[fo]; write('armoury', d_)

gf = {k: folder('gifts', k, 'Item', sort=i * 100) for i, k in enumerate(['Inborn gifts (d20)', 'Stranger gifts (d20)', 'Old blood gifts (d12)', 'Cunning-craft', 'Path powers'])}
for key, kind, fo in [('inborn', 'inborn', 'Inborn gifts (d20)'), ('stranger', 'stranger', 'Stranger gifts (d20)'), ('oldb', 'oldblood', 'Old blood gifts (d12)')]:
    for i, (n, name, what, tell) in enumerate(g[key]):
        d_ = item('gift', 'gift', U(name), {'kind': kind, 'tell': U(tell), 'drain': 1, 'tiers': False, 'roll': 'power',
                  'description': f'<p><b>{e(n)}.</b> {e(U(what))}</p><p><i>Tell: {e(U(tell))}</i></p>' + ('<p>Old blood: you may bleed for it instead of draining Power (+1 Suspicion each time).</p>' if kind == 'oldblood' else '')}, IMG['gift'], i * 10)
        d_['folder'] = gf[fo]; write('gifts', d_)
for i, (name, gen_, strong, allin) in enumerate(g['cun']):
    d_ = item('gift', 'gift', U(name), {'kind': 'cunning', 'tell': '', 'drain': 1, 'tiers': True, 'roll': 'power',
              'description': f'<p><b>Gently</b> (drain 1): {e(U(gen_))}</p><p><b>Strongly</b> (drain 3): {e(U(strong))}</p><p><b>All-in</b> (drain 5): {e(U(allin))}</p><p>18-20: backlash.</p>'}, IMG['gift'], i * 10)
    d_['folder'] = gf['Cunning-craft']; write('gifts', d_)
for pi, (pname, kind, lead, price, steps) in enumerate(g['PATHS']):
    for si, (st, pw, rite) in enumerate(steps, 1):
        d_ = item('gift', 'gift', f'{pname} {si}: {st}', {'kind': 'path', 'tell': '', 'drain': 0, 'tiers': False, 'roll': 'wis' if 'Wisdom' in lead else 'power',
                  'description': f'<p><b>Power.</b> {e(pw)}</p><p><b>Rite.</b> {e(rite)}</p><p><i>{e(lead)}</i></p><p>{price}</p>'}, IMG['gift'], pi * 100 + si)
        d_['folder'] = gf['Path powers']; write('gifts', d_)

tf = {k: folder('traits', k, 'Item', sort=i * 100) for i, k in enumerate(['Boons', 'Burdens', 'Knacks', 'Scars', 'Heirlooms and keepsakes', 'Rituals', 'Defence works'])}
def trait(name, kind, desc, fo, i, cost=''):
    d_ = item('trait', 'trait', name, {'kind': kind, 'cost': cost, 'description': desc}, IMG['trait'], i * 10)
    d_['folder'] = tf[fo]; write('traits', d_)
for i, (n, w) in enumerate(g['boons']): trait(U(n), 'boon', f'<p>{e(U(w))}</p>', 'Boons', i)
for i, (n, w) in enumerate(g['burdens']): trait(U(n), 'burden', f'<p>{e(U(w))}</p><p><i>Play it well: +3 Grit a session.</i></p>', 'Burdens', i)
for i, (t, b) in enumerate(g['KN']): trait(t, 'knack', f'<p>{e(b)}</p><p><i>One at dawn after surviving a night, or a path step instead.</i></p>', 'Knacks', i)
for i, (t, b) in enumerate(g['SC']): trait(t, 'scar', f'<p>{e(b)}</p>', 'Scars', i)
for i, h in enumerate(g['HE']):
    m = re.match(r'<b>(.*?)</b>\s*(.*)', h, re.S)
    trait(U(m.group(1)).rstrip('.') if m else f'Heirloom {i+1}', 'heirloom', f'<p><b>{i+1}.</b> {m.group(2) if m else h}</p>', 'Heirlooms and keepsakes', i)
for i, (n, k, ing, ef) in enumerate(g['RI']): trait(n, 'rite', f'<p><i>{e(k)}</i></p><p><b>Needs:</b> {e(ing)}</p><p>{e(ef)}</p>', 'Rituals', i, k)
for i, (n, roll, cost, ef) in enumerate(g['WK']): trait(n, 'work', f'<p>{e(ef)}</p><p><b>Roll:</b> {e(roll)}. <b>Cost:</b> {e(cost)}. One band for a day phase.</p>', 'Defence works', i, cost)
for i, (n, need, ef) in enumerate(g['PW']): trait(n, 'work', f'<p>{e(ef)}</p><p><b>Needs:</b> {e(need)}, and a band for a phase.</p>', 'Defence works', 50 + i, need)

# ------------------------------------------------------------------
# Pregenerated villagers
# ------------------------------------------------------------------
AB = ['str', 'dex', 'con', 'int', 'wis', 'cha']
ABN = {'strength': 'str', 'dexterity': 'dex', 'constitution': 'con', 'intelligence': 'int', 'wisdom': 'wis', 'charisma': 'cha'}
SKILL = [(r'musket|pistol|six-gun|rifle|carbine|blunderbuss', 'Firearms', 'dex'), (r'bow', 'Bows', 'dex'), (r'rapier', 'Fencing', 'dex'),
         (r'halberd|pike|spear|pitchfork', 'Polearms', 'str'), (r'sling', 'Slings', 'dex'), (r'knife|sword|cleaver|hatchet', 'Blades', 'str'),
         (r'hammer|cudgel|club|staff', 'Brawling', 'str')]
for pi, (key, p) in enumerate(L.pregens().items()):
    if key == 'blank': continue
    ab = dict(zip(AB, p['ab']))
    def its(aid, p=p, ab=ab):
        out = []
        for name, rating in p.get('spec', []) + p.get('weak', []):
            m = re.match(r'(.*?)\s*\((\w+)(?:,\s*narrow)?\)', name)
            nm, abn = (m.group(1), ABN.get(m.group(2).lower(), 'str')) if m else (name, 'str')
            base = ab[abn]
            kind = 'weakness' if rating == 1 else 'narrow' if rating == base + 6 else 'common' if rating == base + 4 else 'flat'
            out.append(item(aid, 'specialty', nm, {'ability': abn, 'kind': kind, 'flat': rating, 'description': ''}, IMG['specialty'], len(out), 'actor'))
        for wn, code, note in p.get('weap', []):
            sk, abl = next(((s, a) for rx, s, a in SKILL if re.search(rx, wn, re.I)), ('', 'str'))
            powder = 'none'
            if sk == 'Firearms': powder = 'wheellock' if 'heellock' in wn else 'matchlock'
            out.append(item(aid, 'weapon', wn, {'damage': code, 'skill': sk, 'ability': abl, 'ap': 'AP' in note or sk == 'Firearms',
                            'powder': powder, 'attack': 0, 'reload': '', 'price': '', 'description': f'<p>{e(note)}</p>' if note else ''}, IMG['weapon'], len(out), 'actor'))
        arm = p.get('armour', 'None')
        if arm and arm != 'None':
            an = arm.split(',')[0]
            out.append(item(aid, 'armour', an, {'rating': num(re.search(r'Impact (\d+)', arm).group(1) if 'Impact' in arm else 0), 'protection': 0, 'equipped': True,
                            'price': '', 'description': f'<p>{e(arm)}</p>'}, IMG['armour'], len(out), 'actor'))
        gift = p.get('gift', '')
        if gift:
            gname, _, gdesc = gift.partition(':')
            cunning = gift.startswith('Cunning-craft')
            out.append(item(aid, 'gift', 'Cunning-craft' if cunning else gname.strip(), {'kind': 'cunning' if cunning else 'inborn', 'tell': '', 'drain': 1, 'tiers': cunning,
                            'roll': 'power', 'description': f'<p>{e(gift)}</p>'}, IMG['gift'], len(out), 'actor'))
        return out
    susp = num(re.search(r'\((\d+) Suspicion\)', p.get('origin', '')).group(1)) if 'Suspicion' in p.get('origin', '') else 0
    sysd = {'origin': re.sub(r'\s*\(.*', '', p['origin']), 'profession': p['prof'],
            'abilities': {k: {'value': v} for k, v in ab.items()}, 'power': {'value': p['pow'], 'max': p['pow']},
            'standing': p['sta'], 'suspicion': susp, 'marks': 0, 'grit': 15, 'wounds': {'value': 0, 'max': 5},
            'armourBase': 0, 'protectionBase': 0, 'rank': '', 'nights': 0, 'deeds': 0, 'path': '', 'devotion': 0, 'silver': '',
            'boon': p.get('boon', ''), 'burden': p.get('burden', ''), 'quirk': p.get('quirk', ''), 'hope': p.get('hope', ''),
            'kin': p.get('kin', ''), 'secret': p.get('secret', ''), 'scars': '', 'gear': p.get('gear', ''), 'biography': ''}
    actor('villagers', p['name'], 'villager', sysd, its, sort=pi * 10, friendly=True)

# ------------------------------------------------------------------
# Journals
# ------------------------------------------------------------------
def body_of(path):
    s = open(path).read()
    s = re.sub(r'<(style|script|head)[^>]*>.*?</\1>', '', s, flags=re.S)
    s = re.sub(r'<button[^>]*>.*?</button>', '', s, flags=re.S)
    m = re.search(r'<body[^>]*>(.*)</body>', s, re.S)
    return m.group(1) if m else s

def sections(path):
    b = body_of(path)
    secs = re.findall(r'<section[^>]*>(.*?)</section>', b, re.S)
    out = []
    for s in secs:
        h = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
        title = re.sub(r'<[^>]+>', '', U(h.group(1))).strip() if h else 'Page'
        out.append((title, s))
    return out

def journal(pack, name, pages, folder_=None, sort=0):
    jid = fid(pack, 'journal', name)
    ps = []
    used = set()
    for i, pg in enumerate(pages):
        title, content = pg[0], pg[1]
        kind = pg[2] if len(pg) > 2 else 'text'
        pname = title
        k = 2
        while pname in used: pname = f'{title} ({k})'; k += 1
        used.add(pname)
        pid = fid(jid, i, pname)
        d = {'_id': pid, 'name': pname, 'type': kind, 'sort': (i + 1) * 100, 'title': {'show': kind == 'text', 'level': 1}, 'flags': {},
             'ownership': {'default': -1}, '_key': f'!journal.pages!{jid}.{pid}', **STATS}
        if kind == 'text': d['text'] = {'content': content, 'format': 1}
        else: d['src'] = content; d['image'] = {'caption': title}
        ps.append(d)
    doc = {'_id': jid, 'name': name, 'pages': ps, 'folder': folder_, 'sort': sort, 'flags': {}, 'ownership': {'default': 0}, '_key': f'!journal!{jid}', **STATS}
    write(pack, doc)

# Player rules from the play cards
cards = g['cards']
LABEL = g['LABEL']
groups = {}
for sec, kind, title, body, foot in cards:
    groups.setdefault(sec, []).append((kind, title, body, foot))
PLAYER_SECS = ['Rules', 'Conditions and cover', 'Manoeuvres and powder', 'Rituals', 'Paths', 'Service and veterancy', 'Defence works', 'Devotion and the darkening']
card_pages = []
for sec in PLAYER_SECS:
    html_ = ''.join(f'<h2>{e(t)}</h2><p>{b}</p>' + (f'<p><i>{e(f)}</i></p>' if f else '') for k, t, b, f in groups.get(sec, []))
    card_pages.append((sec, html_))

intro = ('<p><b>Hold the Line at Harrowmere.</b> Roll a d20 <b>equal to or under</b> the number. Pull together.</p>'
         '<h2>Using it in Foundry</h2><ul>'
         '<li><b>Your sheet:</b> click any ability, specialty, weapon or gift name to roll. A box asks for modifiers: your own Grit (taken off your sheet), friends\' Grit, and any Dread the GM spends. Pulling together is added for you.</li>'
         '<li><b>Damage:</b> when an attack hits, the chat card shows the damage step. <b>Target</b> the enemy (T key) before rolling, or select the token afterwards, then press <b>Apply</b>. Armour, guns halving armour, "hits don\'t add up" and breaking are all worked out for you. <b>Apply with options</b> lets a friend spend 5 Grit for a flesh wound.</li>'
         '<li><b>Wounds:</b> click the ladder on your sheet to move yourself up or down. Token icons follow.</li>'
         '<li><b>Gifts:</b> roll against Power. Pick how hard you push; the drain comes off your Power.</li>'
         '<li><b>The siege board:</b> the rook icon in the token controls, or the Siege board button in the Actors tab, or Shift+B. Everyone can see Walls, Stores, Courage, the town, the schemes in play and the Ballad.</li>'
         '<li><b>Making a villager:</b> create an Actor of type Villager, then drag gifts, boons, burdens and armoury items onto the sheet from the compendiums.</li></ul>')
player_pages = [('Start here', intro), ('The map of Harrowmere', 'systems/harrowmere/assets/harrowmere-map.webp', 'image')] + card_pages
for t, c in sections(HM + 'quick-start.html'): player_pages.append((t, c))
for t, c in sections(HM + 'character-creation.html'): player_pages.append((t, c))
journal('rules', 'Harrowmere: rules for players', player_pages)
journal('rules', 'Harrowmere: make your villager', [(t, c) for t, c in sections(HM + 'gifts-and-boons.html')], sort=10)

gm_pages = [('GM map with secrets', 'systems/harrowmere/assets/harrowmere-map-gm.webp', 'image')]
gm_pages += sections(HM + 'combat-cheatsheet.html')
journal('gm-guide', 'GM: combat cheat sheet and map', gm_pages, sort=0)
journal('gm-guide', 'GM: roster and fight tracker', sections(HM + 'gm-roster.html'), sort=10)
journal('gm-guide', 'GM: faction sheets (secret)', sections(HM + 'faction-sheets.html'), sort=20)
journal('gm-guide', 'GM: running it for nine, and the warboss', sections(HM + 'running-for-nine.html'), sort=30)

# ------------------------------------------------------------------
# Macros
# ------------------------------------------------------------------
def macro(name, cmd, img, sort):
    mid = fid('macro', name)
    write('macros', {'_id': mid, 'name': name, 'type': 'script', 'command': cmd, 'img': img, 'scope': 'global', 'folder': None,
                     'sort': sort, 'flags': {}, 'ownership': {'default': 0}, 'author': None, '_key': f'!macros!{mid}', **STATS})
macro('Siege board', 'game.harrowmere.openSiegeBoard();', 'icons/svg/castle.svg', 0)
macro('Roll d20 under a number', '''const n = await foundry.applications.api.DialogV2.prompt({window:{title:"Roll under"}, content:'<input type="number" name="n" value="10" autofocus>', ok:{callback:(e,b)=>Number(b.form.elements.n.value)}, rejectClose:false});
if (n) game.harrowmere.rollCheck({ actor: canvas.tokens.controlled[0]?.actor ?? game.user.character, label: `Roll under ${n}`, target: n });''', 'icons/svg/d20-grey.svg', 10)
macro('Set up the world (journals and map)', 'game.harrowmere.setupWorld();', 'icons/svg/book.svg', 20)

for p in sorted(os.listdir(OUT)):
    print(p, len(os.listdir(os.path.join(OUT, p))))
