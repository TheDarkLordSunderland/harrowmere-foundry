import { HM } from "./config.mjs";

/*
 * Muskets, pistols and blunderbusses take conscripts 2 rounds to reload, and 1 round once Blooded.
 * Cannon, crossbows and Ostrel cartridge guns always take the rounds written on the weapon.
 * The rank is read live, so a villager's guns speed up by themselves at their first dawn.
 */

const VERSION = 2;
const PLAIN = "2 rounds to reload";
const RULED = "2 rounds to reload (1 if Blooded)";

/** Rounds this weapon takes to reload in this actor's hands, or null if it doesn't reload. */
export function reloadRounds(actor, item) {
  const s = item.system;
  const listed = Number(String(s.reload ?? "").match(/\d+/)?.[0]) || null;
  if (s.powder !== "matchlock" && s.powder !== "wheellock") return listed;
  const rounds = listed ?? 2;
  return actor?.type === "villager" && actor.system.rank ? Math.min(rounds, 1) : rounds;
}

export const reloadLabel = rounds => rounds ? `${rounds} round${rounds === 1 ? "" : "s"} to reload` : "";

/* -------------------------------------------- */
/*  Copies made before the rule changed         */
/* -------------------------------------------- */

/** Old sentence, new sentence. Only the exact old wording is touched, so your own notes are safe. */
const SENTENCES = [
  ["Your guns reload one round faster, to a minimum of one.", "Once per fight, reload a gun instantly."],
  ["<h2>Reloading under fire</h2><p>You can't attack while you reload. Take damage while reloading? Roll Dexterity or start again.",
    "<h2>Reloading</h2><p>Muskets, pistols and blunderbusses take <b>2 rounds</b> for conscripts and raw bands, <b>1 round</b> once Blooded, drilled or in the militia. You can't attack while you reload. Hurt while reloading? Roll Dexterity or start again."],
  ["After your first night. Once per fight, ignore Frightened.",
    "After your first night. Muskets, pistols and blunderbusses now take you 1 round to reload, not 2. Once per fight, ignore Frightened."],
  ["<b>Reload</b> takes the listed rounds. Taking",
    "<b>Reload</b> muskets, pistols and blunderbusses in 2 rounds (conscripts, raw bands) or 1 (Blooded and up, drilled or veteran bands, militia). Other guns take the listed rounds. Taking"],
  ["The band and Greta need 2 rounds to reload.",
    "The band is drilled, so it needs 1 round to reload. Greta isn't Blooded yet, so she would need 2 once her gun goes off."],
  ["musket M3K (2 rounds to reload)", "musket M3K (1 round to reload)"],
  ["act on their leader's turn. Killed: Courage -2.", "act on their leader's turn. Guns take 2 rounds to reload. Killed: Courage -2."],
  ["After a day of drill.<", "After a day of drill. Guns take 1 round to reload.<"],
  ["After surviving a night's fighting.<", "After surviving a night's fighting. Guns take 1 round to reload.<"]
];

/** New entries, each placed just before a line that is already in the journal. */
const ADDITIONS = [
  ["<h2>Smoke</h2><p>After a volley", "<h2>The town's powder</h2><p>Each musket band that fires costs the town <b>1 Stores</b> per scene, however often it shoots. So does the falconet. That's on top of the 1 Stores it costs to arm a band with muskets. At <b>0 Stores</b>, every gun gets one shot per scene.</p>"],
  ["<li><b>Volley:</b> 4+ guns", "<li><b>Stores:</b> -1 per scene for each musket band that fires, and for the falconet. At 0, every gun gets one shot per scene.</li>\n"]
];

/** Foundry may store an apostrophe as itself or as an entity, so try each spelling. */
const APOSTROPHES = ["'", "&#x27;", "&#39;"];

export function rewordReload(text) {
  let out = String(text ?? "");
  for (const [from, to] of SENTENCES) {
    for (const ap of APOSTROPHES) out = out.replaceAll(from.replaceAll("'", ap), to.replaceAll("'", ap));
  }
  for (const [before, entry] of ADDITIONS) {
    const key = entry.slice(0, entry.indexOf("</") + 2);
    const there = APOSTROPHES.some(ap => out.includes(key.replaceAll("'", ap)));
    if (!there) out = out.replace(before, () => entry + before);
  }
  return out;
}

export function rewordWeapon(text) {
  return String(text ?? "")
    .replaceAll("Two shots before reloading;", `Two shots, then ${RULED};`)
    .replace(/2 rounds to reload(?! \(1 if Blooded\))/g, RULED);
}

export function registerReloadWording() {
  game.settings.register(HM.id, "reloadWording", { scope: "world", config: false, type: Number, default: 0 });
}

function itemUpdates(items, actor = null) {
  const updates = [];
  for (const item of items) {
    const old = item.system.description;
    if (!old) continue;
    let text = old;
    if (item.type === "weapon" && ["matchlock", "wheellock"].includes(item.system.powder)) text = rewordWeapon(old);
    else if (item.type === "weapon" && actor?.name === "Militia, town watch" && old === `(${PLAIN})`) text = "(1 round to reload)";
    else if (item.type === "trait") text = rewordReload(old);
    if (text !== old) updates.push({ _id: item.id, "system.description": text });
  }
  return updates;
}

/** Bring the journals, villagers and loose items already in a world up to date, once. */
export async function updateReloadWording() {
  if (!game.user.isGM || (game.users.activeGM ?? game.user) !== game.user || game.settings.get(HM.id, "reloadWording") >= VERSION) return;
  try {
    for (const journal of game.journal) {
      const updates = [];
      for (const page of journal.pages) {
        const old = page.text?.content;
        if (old && rewordReload(old) !== old) updates.push({ _id: page.id, "text.content": rewordReload(old) });
      }
      if (updates.length) await journal.updateEmbeddedDocuments("JournalEntryPage", updates);
    }
    const loose = itemUpdates(game.items);
    if (loose.length) await Item.updateDocuments(loose);
    for (const actor of game.actors) {
      const owned = itemUpdates(actor.items, actor);
      if (owned.length) await actor.updateEmbeddedDocuments("Item", owned);
      const notes = actor.type === "npc" ? actor.system.notes : "";
      if (notes && rewordReload(notes) !== notes) await actor.update({ "system.notes": rewordReload(notes) });
    }
    await game.settings.set(HM.id, "reloadWording", VERSION);
  } catch (err) {
    console.warn("Harrowmere | could not finish updating the reload rule; will try again next time", err);
  }
}
