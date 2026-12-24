import { HM } from "./config.mjs";
import { parsePrice, parsePurse, formatMoney } from "./town.mjs";

/*
 * Selling salvage (John, 24 Dec). Three places to take what you found:
 * - an honest buyer pays half its worth for ordinary loot, and won't touch cursed, forbidden, Gnawkin or cultist things;
 * - a shady dealer buys anything at full worth, but each sale is +1 Suspicion;
 * - the priest or the witchfinders destroy it for nothing: +1 Standing if it was forbidden or cursed, once a phase.
 */

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const short = p => (p % 12 ? (p >= 12 ? `${Math.floor(p / 12)}s ${p % 12}p` : `${p}p`) : `${p / 12}s`);

export const BUYERS = {
  honest: { name: "An honest buyer", icon: "fa-scale-balanced", hint: "Half its worth for ordinary loot. Won't touch anything cursed, forbidden, Gnawkin or cultist." },
  shady: { name: "A shady dealer", icon: "fa-mask", hint: "Buys anything at its full worth, no questions. Each sale is +1 Suspicion: these people talk." },
  church: { name: "The priest or the witchfinders", icon: "fa-fire", hint: "Hand it over to be burned or broken. No pay. +1 Standing for something forbidden or cursed, once a phase." }
};

const DIRTY_NAMES = /witchglass|bone charm|nine-knotted|nine notches|liber (ferrum|mortis|chaotica)|two-headed bird|unbroken litany|hook-whip|fang-knife|grave-cold|court rapier|black sword/i;

/** Is this something a decent townsperson won't buy, and the Church wants burned? */
export function isDirty(item) {
  const f = item.flags?.harrowmere ?? {};
  return !!(f.forbidden || item.system?.cursed || ["gnawkin", "cult"].includes(f.loot) || DIRTY_NAMES.test(item.name));
}

/** What a thing is worth, in pennies: its price on the list, or a rough worth for loot. */
export function worthOf(item) {
  const f = item.flags?.harrowmere ?? {};
  if (Number.isFinite(f.worth)) return f.worth;
  const pr = parsePrice(item.system?.price);
  if (pr && pr.p > 0 && !pr.per) return pr.p;
  if (/priceless/i.test(item.system?.price ?? "") || /witchglass shard/i.test(item.name)) return 15 * 12;
  if (/liber (ferrum|mortis|chaotica)/i.test(item.name)) return 10 * 12;
  if (item.type === "weapon") {
    const d = String(item.system.damage ?? "").toUpperCase();
    const last = d.slice(-1), first = d.charAt(0);
    return (first === "D" || first === "M" ? 4 : last === "K" ? 3 : 1) * 12 + (item.system.ap ? 12 : 0);
  }
  if (item.type === "armour") return Math.max(1, (item.system.rating ?? 0) + (item.system.protection ?? 0)) * 2 * 12;
  if (item.type === "gear") return f.forbidden ? 2 * 12 : 6;
  return 0;
}

/** What a buyer will pay (pennies), or null if they won't take it. */
export function offer(item, buyer) {
  const w = worthOf(item);
  if (buyer === "church") return 0;
  if (buyer === "honest") return isDirty(item) ? null : Math.floor(w / 2);
  return w;
}

export const sellable = item => ["weapon", "armour", "gear"].includes(item.type);

const phaseNow = () => { try { return game.settings.get(HM.id, "siege").phase ?? 0; } catch (e) { return 0; } };

/** Sell or hand in one of `item` (one from a stack). */
export async function sellItem(actor, item, buyer) {
  if (!actor?.isOwner || !item || item.parent !== actor || !sellable(item)) return;
  const b = BUYERS[buyer];
  if (!b) return;
  const pay = offer(item, buyer);
  if (pay === null) return ui.notifications.warn(`The honest buyer takes one look at ${item.name} and shakes their head. Try the shady dealer, or the Church.`);
  const purse = parsePurse(actor.system.silver);
  if (pay > 0 && purse === null) return ui.notifications.warn(`Can't read ${actor.name}'s money box ("${actor.system.silver}"). Write it as, say, "5 silver coins".`);
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: b.name },
    content: `<p>${buyer === "church" ? `Hand over <b>${esc(item.name)}</b> to be destroyed?` : `Sell <b>${esc(item.name)}</b> for <b>${short(pay)}</b>?`}</p><p class="hint">${esc(b.hint)}</p>`,
    rejectClose: false
  });
  if (!ok) return;

  const lines = [];
  const upd = {};
  if (pay > 0) upd["system.silver"] = formatMoney(purse + pay);
  if (buyer === "shady") { upd["system.suspicion"] = (actor.system.suspicion ?? 0) + 1; lines.push("+1 Suspicion. Somebody always talks."); }
  if (buyer === "church") {
    const dirty = isDirty(item);
    const last = actor.getFlag("harrowmere", "handedIn");
    if (dirty && last !== phaseNow()) {
      upd["system.standing"] = (actor.system.standing ?? 0) + 1;
      upd["flags.harrowmere.handedIn"] = phaseNow();
      lines.push("+1 Standing: the town hears they gave it up.");
    } else if (dirty) lines.push("No more Standing this phase: the town only notices once.");
    else lines.push("Nothing forbidden about it, so nobody's impressed. It's gone all the same.");
  }
  if ((item.system.quantity ?? 1) > 1) await item.update({ "system.quantity": item.system.quantity - 1 });
  else await item.delete();
  if (!foundry.utils.isEmpty(upd)) await actor.update(upd);

  const head = buyer === "church" ? `${esc(actor.name)} gives up ${esc(item.name)}` : `${esc(actor.name)} sells ${esc(item.name)}`;
  const msg = {
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="hm-roll hm-card"><header><h3>${head}</h3><span class="hm-target">${esc(b.name)}${pay ? ` · ${short(pay)}` : ""}</span></header>
      ${lines.map(l => `<p>${l}</p>`).join("")}${pay > 0 ? `<p class="hm-parts">Purse now ${formatMoney(purse + pay)}.</p>` : ""}</div>`
  };
  // A back-alley sale isn't announced to the square.
  if (buyer === "shady") msg.whisper = game.users.filter(u => u.isGM || actor.testUserPermission(u, "OWNER")).map(u => u.id);
  return ChatMessage.create(msg);
}

/** What the sell tab shows for one villager. */
export function salvageContext(actor) {
  if (!actor) return null;
  const items = actor.items.filter(sellable).sort((a, b) => a.name.localeCompare(b.name)).map(i => {
    const h = offer(i, "honest"), s = offer(i, "shady");
    return { id: i.id, uuid: i.uuid, name: i.name, img: i.img, qty: (i.system.quantity ?? 1) > 1 ? i.system.quantity : null, dirty: isDirty(i),
      honest: h === null ? "won't buy" : short(h), shady: short(s), loot: !!i.flags?.harrowmere?.loot || !!i.flags?.harrowmere?.forbidden };
  });
  return { items, buyers: Object.entries(BUYERS).map(([k, v]) => ({ k, ...v })), handedIn: actor.getFlag("harrowmere", "handedIn") === phaseNow() };
}
