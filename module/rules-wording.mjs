import { HM } from "./config.mjs";

/*
 * The 1.20 rules check: one wording and one set of numbers everywhere.
 * build/reword_rules.mjs runs this over packs-src, and updateRulesWording() runs it once over worlds made before 1.20.
 * Only the exact old wording and the old stock numbers are touched, so your own notes and changes are safe.
 */

const SENTENCES = [
  ["Armour knocks off a step per point (guns and crossbows halve it first).", "Armour knocks off a step per point (guns and crossbows halve it first). Against witchery, only protection counts."],
  ["Below Snafued does nothing. <b>Hits don't add up:</b>", "Below Snafued does nothing. It doesn't stop witchery: only <b>protection</b> does. <b>Hits don't add up:</b>"],
  ["Protection (things from the Other Side) is never halved. Below Snafued means no harm.", "Witchery ignores armour: only <b>protection</b> stops it, and that's never halved. Both count against cursed weapons and claws from the Other Side. Below Snafued: no harm."],
  [" A hit reduced below Snafued does nothing.</p>", " Witchery ignores armour, and only protection stops it. A hit reduced below Snafued does nothing.</p>"],
  ["is not halved by a spear: Snafued. He's stunned for a round, not dying. His player can spend 5 Grit to cut it one more step: no harm at all.", "is not halved by a spear: back two steps to Wounded. He's at -2, not dying. 5 Grit cuts it one more step: only Snafued."],
  ["Iron Skin: Impact armour +2", "Iron Skin: armour +2"],
  ["Wool and leather, Impact 1", "Wool and leather, armour 1"],
  ["Leather apron, Impact 1", "Leather apron, armour 1"],
  ["Buff coat, Impact 2", "Buff coat, armour 2"],
  ["Breastplate and helmet, Impact 3", "Breastplate and helmet, armour 3"],
  ["Grit spent on a roll that already has Dread on it gets +1 free.", "each player who spends Grit on a roll that has Dread on it adds +1 free."],
  ["At Down they run. At Killed they're gone", "At Down they run, though veterans reform next scene. A raw band without its leader runs at Wounded. At Killed they're gone"],
  ["act on their leader's turn. Guns take 2 rounds to reload.", "act on their leader's turn. Leaderless: break at Wounded. Guns take 2 rounds to reload."],
  ["<td>Killed</td><td>After surviving a night's fighting. Guns", "<td>Down</td><td>After surviving a night's fighting. Reforms next scene. Guns"],
  ["<p>After surviving a night's fighting. Guns", "<p>After surviving a night's fighting. Breaks at Down, and reforms next scene. Guns"],
  ["By tool: cleaver W4M, pitchfork or axe W3K", "Cleaver W4K, pitchfork W3K"],
  ["(a matchlock in rain on 15+). Roll d6", "(wheellock and Ostrel guns only on 20; a matchlock in rain on 15+). Roll d6"],
  ["(wheellock: only 20; matchlock in rain: 15+)", "(wheellock and Ostrel guns: only 20; matchlock in rain: 15+)"],
  ["Mounted. Cartridges: never misfire.", "Mounted. Cartridges: misfire only on a 20."],
  ["Hits up to 3 targets in front of you; 2 rounds", "Armour-piercing. Hits up to 3 targets in front of you; 2 rounds"],
  ["Wall cannon. Hits a whole mob;", "Wall cannon. Armour-piercing. Hits a whole mob;"],
  ["A candle in each gatehouse, and tallow from the Stores", "A candle in each gatehouse, and 1 Stores of tallow"],
  ["and your Grit, Marks and Suspicion.</p><h2>Resolving", "and your Grit, Marks and Suspicion. <b>Outsiders:</b> a new stranger answers the call, with your Grit but not your Marks or Suspicion.</p><h2>Resolving"],
  ["Locals start with d6 s, outsiders 5 s.", "Locals start with d6 s (a noble's child 15 s), outsiders 5 s."],
  ["Rapier, pistol, breastplate (armour 3). Standing 12</td>", "Rapier, pistol, breastplate (armour 3). Standing 12, 15 silver coins</td>"],
  ["Hand-axe, tools, a ladder", "Hatchet (W4K), tools, a ladder"],
  ["Spade, lantern", "Spade (W4K), lantern"],
  ["pick two power cards.", "pick two power cards, and start with 1 more Suspicion."],
  ["take an <b>improvement</b> at the next dawn.", "take an <b>improvement</b> or an extra <b>knack</b> at the next dawn."],
  ["Or train a band you lead up one step (raw, drilled, veteran).", "Or train a band you lead up one step (raw, drilled, veteran), or take a <b>knack</b>."],
  ["or a whole mob if you go all out,", "or a whole mob on a margin of 5+,"],
  ["Four hundred years, give or take a synod.", "Six hundred years, give or take a synod."],
  ["Gutrakk's bodyguard of three. Never break while he lives", "Gutrakk's bodyguard, two at most. Never break"],
  ["Armour 4. Takes Killed twice to die.", "Armour 4. Ignores Snafued and Wounded. Takes Killed twice to die."],
  ["every gift roll of 16+ backlashes", "every cunning-craft roll of 16+ backlashes"],
  ["Confession works: -2 Suspicion, but", "Confession works, once a day: -2 Suspicion and -1 Mark, but"],
  ['<span class="big">10 10 8 8 6 6</span>', '<span class="big">10 8 7 6 5 4</span>'],
  ["<b>Damage:</b> Looted muskets M3K</p>", "<b>Damage:</b> Looted muskets M3K, but they shoot at 6. Choppas W2K at 10</p>"]
];

/** Foundry may store an apostrophe as itself or as an entity, so try each spelling, and never do the same one twice. */
export function rewordRules(text) {
  let out = String(text ?? "");
  const spell = s => ["'", "&#x27;", "&#39;"].map(ap => s.replaceAll("'", ap));
  // Which spelling this text uses, for sentences whose old wording has no apostrophe to go by.
  const house = Math.max(0, ["'", "&#x27;", "&#39;"].findIndex(a => out.includes(a)));
  for (const [from, to] of SENTENCES) {
    if (spell(to).some(b => out.includes(b))) continue;
    const at = spell(from).findIndex(a => out.includes(a));
    if (at >= 0) out = out.replaceAll(spell(from)[at], () => spell(to)[from.includes("'") ? at : house]);
  }
  return out;
}

const MUSKETS = { name: "Looted muskets M3K", type: "weapon", img: "icons/svg/sword.svg",
  system: { damage: "M3K", skill: "", ability: "str", ap: true, powder: "none", attack: 6, reload: "", price: "", description: "" } };

/** Weapons that should always have been armour-piercing. Returns an update, or null. */
export function itemNumbers(item) {
  return item.type === "weapon" && /^(blunderbuss|falconet)\b/i.test(item.name) && !item.system.ap ? { "system.ap": true } : null;
}

/** Stock enemies and bands whose numbers disagreed with the roster. Returns { update, muskets }. */
export function actorNumbers(actor) {
  const s = actor.system, update = {};
  if (actor.type !== "npc") return { update, muskets: false };
  const name = actor.name, was = (key, old, now) => { if (s[key] === old) update[`system.${key}`] = now; };
  let muskets = false;
  if (/^(grenn )?gun-mob$/i.test(name) && s.damage === "M3K" && s.attack === 10) {
    Object.assign(update, { "system.damage": "W2K", "system.ap": false });
    muskets = ![...(actor.items ?? [])].some(i => /muskets/i.test(i.name));
  }
  if (/^(grenn )?nob$/i.test(name)) was("ignore", 0, 1);
  if (/^(grenn )?nob$/i.test(name)) was("breaksAt", 4, 5);
  if (/^warboss gutrakk$/i.test(name)) was("ignore", 0, 2);
  if (/^captain bastian garrow$/i.test(name)) was("armour", 0, 2);
  if (/^townsfolk band, veteran$/i.test(name)) was("breaksAt", 5, 4);
  if (/^villager$/i.test(name)) was("damage", "W4M", "W4K");
  return { update, muskets };
}

/** Raise this whenever a sentence is added above, so existing worlds pick it up. 2: quick start has 40 ability points. */
const WORDING = 2;
export function registerRulesWording() {
  game.settings.register(HM.id, "rulesWording", { scope: "world", config: false, type: Number, default: 0 });
}

/** Bring a world made before 1.20 up to date, once. Villagers' own numbers are left alone. */
export async function updateRulesWording() {
  if (!game.user.isGM || (game.users.activeGM ?? game.user) !== game.user || game.settings.get(HM.id, "rulesWording") >= WORDING) return;
  const items = list => [...list].map(i => {
    const text = rewordRules(i.system.description), u = itemNumbers(i) ?? {};
    if (i.system.description && text !== i.system.description) u["system.description"] = text;
    return Object.keys(u).length ? { _id: i.id, ...u } : null;
  }).filter(Boolean);
  const fixActor = async actor => {
    const owned = items(actor.items);
    if (owned.length) await actor.updateEmbeddedDocuments("Item", owned);
    const { update, muskets } = actorNumbers(actor);
    const notes = actor.type === "npc" ? actor.system.notes : "";
    if (notes && rewordRules(notes) !== notes) update["system.notes"] = rewordRules(notes);
    if (Object.keys(update).length) await actor.update(update);
    if (muskets) await actor.createEmbeddedDocuments("Item", [MUSKETS]);
  };
  try {
    for (const journal of game.journal) {
      const pages = [...journal.pages].filter(p => p.text?.content && rewordRules(p.text.content) !== p.text.content)
        .map(p => ({ _id: p.id, "text.content": rewordRules(p.text.content) }));
      if (pages.length) await journal.updateEmbeddedDocuments("JournalEntryPage", pages);
    }
    const loose = items(game.items);
    if (loose.length) await Item.updateDocuments(loose);
    for (const actor of game.actors) await fixActor(actor);
    await game.settings.set(HM.id, "rulesWording", WORDING);
  } catch (err) { console.warn("Harrowmere | could not finish updating the rules; will try again next time", err); }
}
