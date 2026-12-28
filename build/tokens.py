"""Render round token art from game-icons.net (CC BY 3.0) for every Harrowmere actor."""
import glob, io, json, os, re, sys
import cairosvg
from PIL import Image, ImageDraw, ImageFilter

GI = '/tmp/gi'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/user/harrowmere-foundry/assets/tokens'
os.makedirs(OUT, exist_ok=True)

COL = {
    'pc': '#b8892b', 'town': '#2e5a87', 'grenn': '#4f7a28', 'hornkin': '#7a4a1d', 'gnawkin': '#6b5d2e',
    'dead': '#5a2a6b', 'cult': '#8a1f6b', 'other': '#a3151b', 'thorn': '#26264a', 'holy': '#c49a1c',
    'army': '#2e4a8a', 'ostrel': '#2f6f6f', 'league': '#5f6a22', 'iron': '#555b63', 'brandt': '#8a3a1a', 'beast': '#6e5a46'
}
# actor name -> (icon, colour)
M = {
 'Brother Anselm Kell': ('monk-face', 'pc'), 'Greta Hollin': ('anvil-impact', 'pc'), 'Lady Ottilie von Harrow': ('fencer', 'pc'),
 'Mira Thistle': ('witch-face', 'pc'), 'Tam Fennick': ('bowman', 'pc'), 'Wendel Marsh': ('pikeman', 'pc'),
 'Villager': ('farmer', 'town'), 'Militia, town watch': ('musket', 'town'), 'Watch sergeant': ('sergeant', 'town'),
 'Townsfolk band, raw': ('pitchfork', 'town'), 'Townsfolk band, drilled': ('halberd', 'town'), 'Townsfolk band, veteran': ('guards', 'town'),
 'Refugee crowd': ('family-house', 'town'),
 'Snivs, mob': ('goblin-head', 'grenn'), 'Snivs, sneak party': ('molotov', 'grenn'), 'Snivs sneak party': ('molotov', 'grenn'),
 'Biter pack': ('hound', 'grenn'), 'Grenn mob': ('orc-head', 'grenn'), 'Grenn gun-mob': ('musket', 'grenn'), 'Gun-mob': ('musket', 'grenn'),
 'Boar-riders, mob': ('boar', 'grenn'), 'Boar-riders': ('boar', 'grenn'), 'Ladder gang': ('ladder', 'grenn'), 'Ram crew': ('ram', 'grenn'),
 'Grenn nob': ('brutal-helm', 'grenn'), 'Nob': ('brutal-helm', 'grenn'), 'Warboss Gutrakk': ('warlord-helmet', 'grenn'),
 'Hedge-shaman Mogrub': ('totem-head', 'grenn'), 'Mogrub, hedge-shaman': ('totem-head', 'grenn'),
 'Bonebreaker, Gutrakk\'s war-boar': ('boar-tusks', 'grenn'), 'Bonebreaker, the war-boar': ('boar-tusks', 'grenn'),
 'Ironjaw nobs': ('horned-helm', 'grenn'), 'Ironjaw nob (up to 2)': ('horned-helm', 'grenn'),
 'Boom-crew and the Big Boomer': ('cannon', 'grenn'), 'The Big Boomer': ('cannon', 'grenn'), 'Rock-flinger': ('catapult', 'grenn'),
 'Scrap tower': ('siege-tower', 'grenn'), 'Stink-pots': ('poison-gas', 'grenn'),
 'Hornkin mob': ('goat', 'hornkin'), 'Hornkin skirmishers': ('thrown-spear', 'hornkin'), 'Horned hounds, pack': ('direwolf', 'hornkin'),
 'Bloodhorn champion': ('minotaur', 'hornkin'), 'Bloodhorn': ('minotaur', 'hornkin'), 'Wood-bull': ('charging-bull', 'hornkin'),
 'Bray-bull': ('bull', 'hornkin'), 'Carrion-hags, flock': ('harpy', 'hornkin'), 'The Gorge-Beast': ('shark-jaws', 'hornkin'),
 'The Bray-Seer Ulmoth': ('ram', 'hornkin'),
 'Gnawkin swarm': ('rat', 'gnawkin'), 'Diggers': ('mining', 'gnawkin'), 'Glass-gunners, pair': ('rifle', 'gnawkin'),
 'Gas-throwers': ('gas-mask', 'gnawkin'), 'Gnawkin overseer': ('whip', 'gnawkin'), 'The brood-mother': ('mole', 'gnawkin'), 'Skritch Nine-Tails, tunnel-master': ('mouse', 'gnawkin'), 'Brute-rats, pair': ('ogre', 'gnawkin'),
 'The Grinder': ('drill', 'gnawkin'), 'The Grey Whisperer': ('hooded-figure', 'gnawkin'),
 'Risen dead, mob': ('shambling-zombie', 'dead'), 'Grave-bats, swarm': ('evil-bat', 'dead'), 'Charmed thrall': ('puppet', 'dead'),
 'Her get': ('vampire-dracula', 'dead'), 'Countess Ysolde Varn': ('vampire-cape', 'dead'), 'The Pale Cavalier': ('black-knight-helm', 'dead'),
 'Bat-kin': ('bat-wing', 'dead'), 'Barrow knights, four': ('skeleton', 'dead'), 'The Weeping Bride': ('floating-ghost', 'dead'),
 'Raised fallen, band': ('shambling-zombie', 'pc'), 'The Grey Host, mob': ('tombstone', 'pc'), 'The Watchers, band': ('floating-ghost', 'holy'),
 'Ninefold cultist': ('cultist', 'cult'), 'Cultist': ('cultist', 'cult'), 'Brother Adalbert, Mouth of the Nine': ('hooded-assassin', 'cult'),
 'The Silver Tongue': ('double-face-mask', 'cult'), 'The Vessel': ('tentacles-skull', 'cult'), 'Brotherhood bandits, mob': ('bandit', 'cult'),
 'The Marked': ('tentacle-strike', 'cult'),
 'Lesser thing': ('imp', 'other'), 'A greater thing': ('spiked-tentacle', 'other'), 'The Hungry Host, swarm': ('floating-tentacles', 'other'),
 'The Unmaker': ('death-skull', 'other'),
 'Thorn raider': ('ninja-mask', 'thorn'), 'Thorn hunter, pair': ('fishing-net', 'thorn'), 'The Thorn Prince Vhael': ('crown-of-thorns', 'thorn'),
 'Maelis the Flesh-Wright': ('skull-with-syringe', 'thorn'), 'Blade-dancers, three': ('running-ninja', 'thorn'),
 'The flesh-wrought hound': ('spiked-dragon-head', 'thorn'), 'The black skiff': ('drakkar-dragon', 'thorn'),
 'Witch-Captain Sebald Rook': ('cloak-dagger', 'holy'), 'Inquisitor Hesper Vane': ('sun-priest', 'holy'), "Witchfinder's men, four": ('crossbow', 'holy'),
 "Witchfinder's men, band of 4": ('crossbow', 'holy'), 'Lantern knights, four': ('visored-helm', 'holy'), 'The leashed witch, Greet': ('imprisoned', 'holy'),
 'The Silent Sisters': ('hood', 'holy'),
 'Marshal Edda von Krell': ('swordwoman', 'army'), 'Royal pike and shot, band of 8': ('pikeman', 'army'), 'Cuirassiers, troop of 4': ('mounted-knight', 'army'),
 'Siege battery': ('cannon', 'army'), 'Provost Ansgar Mohl': ('executioner-hood', 'army'), 'The Ironsides': ('knight-banner', 'army'),
 'Captain Lothar Brask': ('pirate-captain', 'ostrel'), 'Ostrel pike and shot, band': ('pikeman', 'ostrel'), 'Ostrel pike and shot, band of 8': ('pikeman', 'ostrel'),
 'Ostrel dragoons, four': ('cloaked-figure-on-horseback', 'ostrel'), 'Ostrel riders with lever rifles': ('winchester-rifle', 'ostrel'),
 'Ostrel spy': ('cloak', 'ostrel'), 'Sabine Kael, Brask\'s lieutenant': ('cowboy-holster', 'ostrel'), "The Margrave's Daughter": ('pirate-cannon', 'ostrel'),
 'Rebel band': ('barbarian', 'league'), 'Rebel band of 8': ('barbarian', 'league'), 'Mags Thorley, rebel captain': ('archer', 'league'),
 'Old Hob the poacher': ('robin-hood-hat', 'league'), 'The peasant host': ('pitchfork', 'league'),
 'The Sleepers, three': ('metal-golem-head', 'iron'), 'Brother-Captain Hadrek Vost': ('heavy-helm', 'iron'), 'Iron servitor': ('robot-golem', 'iron'),
 'Liesl Brandt, 17': ('baby-face', 'brandt'), 'Captain Bastian Garrow': ('halberd', 'brandt'), 'The Brandt-child, newborn': ('beast-eye', 'brandt'),
 'The Child of Ash (if it escapes)': ('burning-skull', 'brandt'), 'The black flames': ('flame', 'brandt'), 'The true father': ('domino-mask', 'brandt'),
 'Wolves, pack': ('wolf-head', 'beast'),
}

PROF = {'Smith': 'anvil-impact', 'Priest or acolyte': 'monk-face', 'Old soldier': 'pikeman', 'Herbwife or barber': 'herbs-bundle',
 'Poacher or hunter': 'bowman', "Noble's child": 'fencer', 'Miller or farmer': 'wheat', 'Innkeeper or alewife': 'beer-stein',
 'Carpenter': 'hand-saw', 'Pedlar or merchant': 'swap-bag', 'Shepherd or herder': 'sheep', 'Gravedigger': 'tombstone',
 'Sellsword': 'musket', 'Hedge-witch': 'witch-face', 'Disgraced knight': 'broken-shield', 'Duellist': 'fencer',
 'Wandering friar': 'pilgrim-hat', 'Monster hunter': 'crossbow', 'Travelling surgeon': 'scalpel', 'Ostrel rider': 'cowboy-holster',
 'Ostrel deserter': 'pistol-gun', 'Travelling tinker': 'gears', 'A new villager': 'farmer'}
for k, v in PROF.items(): M['prof: ' + k] = (v, 'pc')

INDEX = {}
for p in glob.glob(f'{GI}/*/*.svg'):
    INDEX.setdefault(os.path.basename(p)[:-4], p)

def slug(name): return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')

def icon_png(path, size, color='#1b1714'):
    s = open(path).read()
    s = re.sub(r'<path d="M0 0h512v512H0z"\s*/>', '', s)
    s = s.replace('fill="#fff"', f'fill="{color}"')
    return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=s.encode(), output_width=size, output_height=size))).convert('RGBA')

def token(icon, col, out, size=400):
    ring = COL[col]
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([4, 4, size - 4, size - 4], fill=ring)
    d.ellipse([26, 26, size - 26, size - 26], fill='#1b1714')
    d.ellipse([32, 32, size - 32, size - 32], fill='#f3ecdc')
    ic = icon_png(INDEX[icon], int(size * .62))
    img.alpha_composite(ic, ((size - ic.width) // 2, (size - ic.height) // 2))
    img.save(out, 'WEBP', quality=90)

used = {}
missing = []
for name, (icon, col) in M.items():
    if icon not in INDEX: missing.append((name, icon)); continue
    fn = f'{slug(name)}.webp'
    token(icon, col, os.path.join(OUT, fn))
    author = INDEX[icon].split('/')[-2]
    used.setdefault((icon, author), []).append(name)
print('missing', missing)
json.dump({n: f'{slug(n)}.webp' for n, (i, c) in M.items() if i in INDEX}, open(os.path.join(OUT, 'map.json'), 'w'), indent=1)
json.dump([{'icon': i, 'author': a, 'used_for': v} for (i, a), v in sorted(used.items())], open(os.path.join(OUT, 'credits.json'), 'w'), indent=1)
print(len(M), 'tokens')
