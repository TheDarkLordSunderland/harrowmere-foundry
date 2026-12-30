import { HM } from "./config.mjs";
import { PATHS } from "./paths.mjs";
import { RITES, pathRite, performRite, usePathPower } from "./rites.mjs";
import { rollAbility, rollSpecialty, rollWeapon, rollGift } from "./rolls.mjs";

/*
 * Quick actions: a strip at the top of the villager sheet with the player's most used
 * weapons, specialties, gifts, rites, path powers and rolls. Kept in the actor flag harrowmere.quick.
 */

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const PINNABLE = ["weapon", "specialty", "gift", "gear", "armour"];
const ROLLS = { ...Object.fromEntries(Object.entries(HM.abilities).map(([k, a]) => [k, a.label])), power: "Power", resist: "Resist", standing: "Standing" };
const ICON = { weapon: "fa-khanda", specialty: "fa-star", gift: "fa-eye", gear: "fa-box", armour: "fa-shield", rite: "fa-hand-sparkles", power: "fa-bolt", roll: "fa-dice-d20" };

export const quickList = actor => foundry.utils.deepClone(actor.getFlag(HM.id, "quick") ?? []);
const same = (a, b) => a.kind === b.kind && a.id === b.id && a.key === b.key && a.i === b.i && a.roll === b.roll;

function riteFor(actor, key) {
  const m = /^(\w+)-(\d)$/.exec(key ?? "");
  if (m && PATHS[m[1]]) return pathRite(m[1], Number(m[2]));
  return RITES.find(r => r.key === key) ?? null;
}

/** What each pinned entry shows, dropping ones that no longer exist (a weapon sold, a path turned back). */
export function quickContext(actor) {
  const out = [];
  quickList(actor).forEach((q, n) => {
    let label = null, sub = "";
    if (q.kind === "item") {
      const it = actor.items.get(q.id);
      if (!it) return;
      label = it.name; q.type = it.type;
      if (it.type === "weapon") sub = it.system.damage ?? "";
      if (it.type === "specialty") sub = String(it.system.rating ?? "");
    } else if (q.kind === "rite") {
      const r = riteFor(actor, q.key);
      if (!r) return;
      label = r.name; sub = r.size;
    } else if (q.kind === "power") {
      const step = PATHS[actor.system.path]?.steps[q.i];
      if (!step) return;
      label = step[1].split(":")[0].split(".")[0]; sub = "power";
    } else if (q.kind === "roll") {
      label = ROLLS[q.roll]; if (!label) return;
    }
    out.push({ n, label, sub, icon: ICON[q.type ?? q.kind] ?? "fa-circle" });
  });
  return out;
}

export async function runQuick(actor, n) {
  const q = quickList(actor)[n];
  if (!q) return;
  if (q.kind === "roll") return rollAbility(actor, q.roll);
  if (q.kind === "rite") return performRite(actor, riteFor(actor, q.key));
  if (q.kind === "power") return usePathPower(actor, actor.system.path, q.i);
  const item = actor.items.get(q.id);
  if (!item) return;
  if (item.type === "weapon") return rollWeapon(actor, item);
  if (item.type === "specialty") return rollSpecialty(actor, item);
  if (item.type === "gift") return rollGift(actor, item);
  return item.sheet.render(true);
}

export async function pinQuick(actor, entry) {
  const list = quickList(actor);
  if (list.some(q => same(q, entry))) return ui.notifications.info("That's already in your quick actions.");
  if (list.length >= 12) return ui.notifications.warn("Twelve quick actions at most. Take one off first.");
  list.push(entry);
  return actor.setFlag(HM.id, "quick", list);
}

export async function unpinQuick(actor, n) {
  const list = quickList(actor);
  list.splice(n, 1);
  return actor.setFlag(HM.id, "quick", list);
}

/** Move one along (drag to reorder). */
export async function moveQuick(actor, from, to) {
  const list = quickList(actor);
  if (from === to || !list[from]) return;
  const [q] = list.splice(from, 1);
  list.splice(Math.min(to, list.length), 0, q);
  return actor.setFlag(HM.id, "quick", list);
}

/** The + button: everything this villager can pin. */
export async function chooseQuick(actor) {
  const opts = [];
  const group = (label, list) => { if (list.length) opts.push(`<optgroup label="${esc(label)}">${list.join("")}</optgroup>`); };
  const items = t => actor.items.filter(i => i.type === t).sort((a, b) => a.name.localeCompare(b.name)).map(i => `<option value='${JSON.stringify({ kind: "item", id: i.id })}'>${esc(i.name)}</option>`);
  group("Weapons", items("weapon"));
  group("Specialties", items("specialty"));
  group("Gifts", items("gift"));
  const path = PATHS[actor.system.path];
  if (path) {
    const owned = path.steps.map((s, i) => ({ s, i })).filter(({ s, i }) => actor.items.some(it => it.type === "gift" && it.name === `${path.name} ${i + 1}: ${s[0]}`));
    group(`${path.name}: powers`, owned.map(({ s, i }) => `<option value='${JSON.stringify({ kind: "power", i })}'>${esc(s[1].split(":")[0].split(".")[0])}</option>`));
    group(`${path.name}: rites`, owned.map(({ i }) => { const r = pathRite(actor.system.path, i); return r ? `<option value='${JSON.stringify({ kind: "rite", key: r.key })}'>${esc(r.name)}</option>` : ""; }));
  }
  group("Rites anyone can try", RITES.map(r => `<option value='${JSON.stringify({ kind: "rite", key: r.key })}'>${esc(r.name)} (${esc(r.trad)}, ${esc(r.size)})</option>`));
  group("Rolls", Object.entries(ROLLS).map(([k, v]) => `<option value='${JSON.stringify({ kind: "roll", roll: k })}'>${esc(v)}</option>`));
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: `Quick actions: ${actor.name}` },
    content: `<div class="hm-dialog"><p>Pin something you use a lot. It sits at the top of your sheet, on every tab: one click to roll it.</p>
      <div class="form-group"><label>Pin</label><div class="form-fields"><select name="pick">${opts.join("")}</select></div></div>
      <p class="hint">You can also drag a weapon, specialty or gift row onto the quick actions strip, and drag pins to reorder them.</p></div>`,
    ok: { label: "Pin it", callback: (e, b) => b.form.elements.pick.value },
    rejectClose: false
  });
  if (!res) return;
  return pinQuick(actor, JSON.parse(res));
}

/** Wire the strip: clicks are sheet actions; drops pin items or reorder pins. */
export function bindQuickbar(sheet) {
  const bar = sheet.element.querySelector(".hm-quickbar");
  if (!bar) return;
  const actor = sheet.document;
  bar.querySelectorAll("[data-quick]").forEach(chip => {
    chip.setAttribute("draggable", "true");
    chip.addEventListener("dragstart", ev => { ev.stopPropagation(); ev.dataTransfer.setData("text/plain", JSON.stringify({ hmQuick: Number(chip.dataset.quick) })); });
  });
  sheet.element.querySelectorAll("[data-item-id]").forEach(row => {
    const item = actor.items.get(row.dataset.itemId);
    if (!item || !PINNABLE.includes(item.type)) return;
    row.setAttribute("draggable", "true");
    row.addEventListener("dragstart", ev => ev.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid: item.uuid })));
  });
  bar.addEventListener("dragover", ev => { ev.preventDefault(); bar.classList.add("hm-drop-hover"); });
  bar.addEventListener("dragleave", () => bar.classList.remove("hm-drop-hover"));
  bar.addEventListener("drop", async ev => {
    ev.preventDefault(); ev.stopPropagation(); bar.classList.remove("hm-drop-hover");
    if (!sheet.isEditable) return;
    let data; try { data = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch { return; }
    if (typeof data?.hmQuick === "number") {
      const over = ev.target.closest("[data-quick]");
      return moveQuick(actor, data.hmQuick, over ? Number(over.dataset.quick) : quickList(actor).length - 1);
    }
    if (data?.type !== "Item") return;
    const item = await fromUuid(data.uuid);
    if (item?.parent !== actor) return ui.notifications.warn("Drop it on the sheet first, then pin it.");
    return pinQuick(actor, { kind: "item", id: item.id });
  });
}
