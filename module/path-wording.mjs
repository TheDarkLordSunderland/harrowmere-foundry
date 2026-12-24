/*
 * The path and Mark rules' wording, old and new. It has no Foundry code in it, so the build can use it too:
 * build/reword_paths.mjs runs it over packs-src, and marks.mjs runs it once over worlds made before 1.18.
 * Only the exact old wording is touched, so your own notes are safe.
 */

const PATRON = "Whatever is in the book wants you whole, so it holds you up. You're taken at <b>8 Marks</b> on step 1, <b>9</b> on step 2 and <b>10</b> on step 3, not 7. The change still shows: tells at 3, darkened at 5. Each time a Mark takes you to <b>7 or more</b>, it steadies you and asks a small favour. Refuse, and your gifts and powers go dead until dawn. <b>Burn the book</b> and the limit is 7 again at once: with 7 or more, you're taken on the spot.";
const WRESTLE = "Once each dawn, roll <b>Power</b>, at -1 for each Mark you carry. <b>Success:</b> lose 1 Mark. <b>Margin 5+:</b> your next gift drains no Power, too. <b>Fail:</b> the Mark stays, and the GM takes one small action with your body that day. <b>Miss by 5+, or roll a 20:</b> gain 1 Mark and 1 Devotion. It lets you think you won.";
const STARVE = "<b>Starve it:</b> no gifts, powers or rites for a full day and night, and you lose 1 Mark. <b>Pass it on:</b> once a day, give 1 Mark to a willing friend, or to someone in town who doesn't know. The second costs +1 Suspicion, and they may turn up again, changed. <b>The price of the book:</b> 1 Mark for each step you've taken stays, whatever you do, until you confess and burn the book.";

export const SENTENCES = [
  ["Rebuke: one dead or darkened thing resists on its Power or takes W3K.", "Rebuke: once per scene, one dead or darkened thing in sight resists on its Power or takes W3K."],
  ["Iron Does Not Bend: recite the Litany, and you and your band resist fear at +4 for a scene.", "Iron Does Not Bend: once per scene, recite the Litany, and you and your band resist fear at +4 for the scene."],
  ["Cold Hands: your touch chills the living (W4M, and Snafued).", "Cold Hands: once per scene, a bare-handed attack chills the living (W4M, and Snafued)."],
  ["Drain 1/3/5. Every helper gains a Mark", "Drain 1/3/5 by size. Every helper gains a Mark"],
  ["and the ones who wear ordinary faces start whispering to you", "and voices start whispering to you"],
  ["<b>Great:</b> a whole night and something rare, -4.", "<b>Great:</b> a whole night and something rare, -4 (a path's Great rite takes the day instead, and works that night)."],
  ["Rites use the ritual rules. Every path has a price.", "Rites use the ritual rules, but a path's <b>Great</b> rite takes the day phase and works that night. Every path has a price. <b>You can only walk one path</b>: turn back from it before you start another."],
  ["Lie to a priest or use witchery, and your path powers go dark until you confess again.", "Lie to a priest, or use cunning-craft or a night rite, and your path powers go dark until you confess again. A gift you've confessed is allowed."],
  ["Gain 1 Devotion for each act of devotion the card lists (once per phase).", "Each different act on the path's card earns 1 Devotion a phase, up to <b>2 a phase</b> in all."],
  ["You can turn back: confess, burn the book, and lose all Devotion and your path powers.", "You can turn back: confess and burn the book (Lantern followers renounce their vows instead), and lose all Devotion and your path powers."],
  ["Let a Mark show and not hide it.", "Flaunt a Mark in front of someone it frightens."],
  ["Lose 2 Suspicion. The priest writes it down", "Lose 2 Suspicion and 1 Mark. Once a day for each villager. The priest writes it down"],
  ["+1 Mark at each step. At step 3, the GM gets one free complication", "+1 Mark at each step, but you can carry more of them than others (see The Patron's Hand). At step 3, the GM gets one free complication"],
  ["Confession takes off 1 Mark; a Lantern miracle takes off all.</p>", `Confession takes off 1 Mark, once a day; a Lantern miracle takes off all. <b>Liber Chaotica:</b> its followers last longer, and have other ways to shed Marks, below.</p><h2>The Patron's Hand</h2><p>${PATRON}</p><p><i>Liber Chaotica · Marks</i></p><h2>Wrestle the Voice</h2><p>${WRESTLE}</p><p><i>Liber Chaotica · Marks</i></p><h2>Starve it, or pass it on</h2><p>${STARVE}</p><p><i>Liber Chaotica · Marks</i></p>`]
];

/** Foundry may store an apostrophe as itself or as an entity, so try each spelling. */
const APOSTROPHES = ["'", "&#x27;", "&#39;"];

export function rewordPaths(text) {
  let out = String(text ?? "");
  // Which spelling this text uses, for sentences whose old wording has no apostrophe to go by.
  const ap = APOSTROPHES.slice(1).find(a => out.includes(a) && !out.includes("'")) ?? "'";
  for (const [from, to] of SENTENCES) {
    for (const a of from.includes("'") ? APOSTROPHES : [ap]) out = out.replaceAll(from.replaceAll("'", a), to.replaceAll("'", a));
  }
  return out;
}
