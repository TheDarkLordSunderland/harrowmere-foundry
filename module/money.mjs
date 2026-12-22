import { HM } from "./config.mjs";

/*
 * Money used to be called "silver marks", which players mixed up with the Marks of the Other Side.
 * It's now "silver coins". This rewords the copies a world made before the change: the imported
 * journals, and the villagers and items dragged out of the compendiums. Amounts are never changed.
 */

const VERSION = 1;

/** Long text: only touch wording that can't mean a Mark of the Other Side. */
export const rewordText = text => String(text ?? "")
  .replace(/\b(silver) mark(s?)\b/gi, (m, silver, s) => `${silver} coin${s}`)
  .replace(/\bworth 10 marks to the right person\b/g, "worth 10 silver coins to the right person");

/** The villager sheet's money box holds nothing but money, so a bare "4 marks" is safe to change too. */
export const rewordPurse = text => rewordText(text).replace(/\bmark(s?)\b/gi, (m, s) => `silver coin${s}`);

export function registerMoneyWording() {
  game.settings.register(HM.id, "moneyWording", { scope: "world", config: false, type: Number, default: 0 });
}

function itemUpdates(items) {
  const updates = [];
  for (const item of items) {
    const old = item.system.description;
    if (old && rewordText(old) !== old) updates.push({ _id: item.id, "system.description": rewordText(old) });
  }
  return updates;
}

export async function updateMoneyWording() {
  if (!game.user.isGM || (game.users.activeGM ?? game.user) !== game.user || game.settings.get(HM.id, "moneyWording") >= VERSION) return;
  try {
    for (const journal of game.journal) {
      const updates = [];
      for (const page of journal.pages) {
        const old = page.text?.content;
        if (old && rewordText(old) !== old) updates.push({ _id: page.id, "text.content": rewordText(old) });
      }
      if (updates.length) await journal.updateEmbeddedDocuments("JournalEntryPage", updates);
    }
    const loose = itemUpdates(game.items);
    if (loose.length) await Item.updateDocuments(loose);
    for (const actor of game.actors) {
      const owned = itemUpdates(actor.items);
      if (owned.length) await actor.updateEmbeddedDocuments("Item", owned);
      if (actor.type !== "villager") continue;
      const { silver, gear } = actor.system;
      const upd = {};
      if (silver && rewordPurse(silver) !== silver) upd["system.silver"] = rewordPurse(silver);
      if (gear && rewordText(gear) !== gear) upd["system.gear"] = rewordText(gear);
      if (!foundry.utils.isEmpty(upd)) await actor.update(upd);
    }
    await game.settings.set(HM.id, "moneyWording", VERSION);
  } catch (err) {
    console.warn("Harrowmere | could not finish renaming silver marks to silver coins; will try again next time", err);
  }
}
