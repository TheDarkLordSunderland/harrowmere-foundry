/** Shared constants for the Harrowmere system. */
export const HM = {
  id: "harrowmere",

  abilities: {
    str: { label: "Strength", abbr: "Str", hint: "Fight in melee, lift, climb, swim", physical: true },
    dex: { label: "Dexterity", abbr: "Dex", hint: "Shoot, throw, sneak, ride", physical: true },
    con: { label: "Constitution", abbr: "Con", hint: "Endure poison, drink and hunger; hang on when dying", physical: true },
    int: { label: "Intelligence", abbr: "Int", hint: "Build, repair, forge, read, law, scripture", physical: false },
    wis: { label: "Wisdom", abbr: "Wis", hint: "Heal, herbs, beasts, track, spot danger, read people", physical: false },
    cha: { label: "Charisma", abbr: "Cha", hint: "Lead, persuade, lie, haggle, intimidate", physical: false }
  },

  /** Damage ladder. Index 0 is unhurt. */
  steps: ["Okay", "Snafued", "Wounded", "Maimed", "Down", "Killed"],
  stepHints: [
    "Unhurt.",
    "Stunned: no attack next round.",
    "-2 to physical actions until treated.",
    "Limb ruined: -4 to anything it does. Lasting.",
    "Dying: a Wisdom (healing) roll saves them before the scene ends. Constitution to hang on.",
    "Dead. Their kin take over."
  ],
  stepLetters: { S: 1, W: 2, M: 3, D: 4, K: 5 },
  stepStatus: [null, "snafued", "wounded", "maimed", "down", "dead"],
  /** Automatic penalty to physical rolls at each step. */
  stepPenalty: [0, 0, -2, -4, -4, 0],

  breaksAt: { 1: "Snafued", 2: "Wounded", 3: "Maimed", 4: "Down", 5: "Killed", 6: "Never" },
  ignoreOptions: { 0: "Nothing", 1: "Snafued", 2: "Snafued and Wounded" },

  specialtyKinds: {
    common: "Common (ability + 4)",
    narrow: "Narrow (ability + 6)",
    open: "Open slot (ability + 6)",
    weakness: "Weakness (rated 1)",
    flat: "Fixed rating"
  },

  giftKinds: {
    inborn: "Inborn gift",
    stranger: "Stranger gift",
    oldblood: "Old blood",
    cunning: "Cunning-craft",
    path: "Path power",
    other: "Other"
  },

  traitKinds: {
    boon: "Boon",
    burden: "Burden",
    knack: "Knack",
    scar: "Scar",
    heirloom: "Heirloom",
    path: "Path step",
    rite: "Ritual",
    work: "Defence work",
    contraption: "Contraption",
    other: "Other"
  },

  powder: {
    none: "No powder",
    matchlock: "Powder: misfires on 19-20",
    wheellock: "Wheellock: misfires on 20",
    cartridge: "Cartridges: misfire on 20"
  },
  misfireOn: { matchlock: 19, wheellock: 20, cartridge: 20 },

  ranks: { "": "Conscript", blooded: "Blooded", veteran: "Veteran", captain: "Captain of the Gate" },
  paths: { "": "None yet", lantern: "Lantern Psalter", ferrum: "Liber Ferrum", mortis: "Liber Mortis", chaotica: "Liber Chaotica" },

  phases: ["Day 1", "Night 1", "Day 2", "Night 2", "Day 3", "Night 3", "Day 4", "Night 4", "Day 5", "Night 5"],
  placeStates: ["Intact", "Damaged", "Wrecked"],

  statusEffects: [
    { id: "snafued", name: "Snafued", img: "icons/svg/daze.svg" },
    { id: "wounded", name: "Wounded", img: "icons/svg/blood.svg" },
    { id: "maimed", name: "Maimed", img: "icons/svg/bones.svg" },
    { id: "down", name: "Down (dying)", img: "icons/svg/unconscious.svg" },
    { id: "dead", name: "Killed", img: "icons/svg/skull.svg" },
    { id: "frightened", name: "Frightened", img: "icons/svg/terror.svg" },
    { id: "held", name: "Held", img: "icons/svg/net.svg" },
    { id: "burning", name: "Burning", img: "icons/svg/fire.svg" },
    { id: "reloading", name: "Reloading", img: "icons/svg/clockwork.svg" },
    { id: "hidden", name: "Hidden", img: "icons/svg/invisible.svg" },
    { id: "charmed", name: "Charmed", img: "icons/svg/sun.svg" },
    { id: "broken", name: "Broken and running", img: "icons/svg/falling.svg" }
  ]
};

/** Parse a damage code like "W3K" into {min, boost, max}. Returns null if it isn't one. */
export function parseDamage(code) {
  const m = String(code ?? "").trim().toUpperCase().match(/^([SWMDK])(\d+)([SWMDK])$/);
  if (!m) return null;
  return { min: HM.stepLetters[m[1]], boost: Math.max(1, Number(m[2])), max: HM.stepLetters[m[3]] };
}

/** Work out the damage step a hit deals: the minimum, +1 per full Boost of margin, capped at the maximum. */
export function damageStep(code, margin, extra = 0) {
  const d = parseDamage(code);
  if (!d) return null;
  const raw = d.min + Math.floor(Math.max(0, margin) / d.boost) + extra;
  return Math.max(d.min, Math.min(d.max, raw));
}

/**
 * Resolve a hit against a target.
 * @returns {{before:number, after:number, landed:number, reduced:number, note:string, killsTaken?:number}}
 */
export function resolveHit({ step, ap = false, armour = 0, protection = 0, current = 0, ignore = 0,
  lives = 1, killsTaken = 0, extraArmour = 0, flesh = 0 }) {
  const reduced = (ap ? Math.floor(armour / 2) : armour) + protection + extraArmour + flesh;
  const landed = step - reduced;
  const out = { before: current, after: current, landed, reduced, note: "", killsTaken };
  if (landed < 1) { out.note = "No harm: the armour takes it."; return out; }
  if (landed <= ignore) { out.note = `Shrugs off ${HM.steps[landed]}.`; return out; }
  let after = landed > current ? landed : Math.min(5, current + 1);
  if (after === 5 && lives > 1 && killsTaken < lives - 1) {
    out.killsTaken = killsTaken + 1;
    after = 4;
    out.note = "Killed once, but not dead yet: it must be Killed again.";
  }
  if (landed <= current && !out.note) out.note = `No worse than ${HM.steps[current]}: one step worse.`;
  out.after = after;
  return out;
}
