import { LOCALS, OUTSIDERS, BOONS, BURDENS, QUIRKS, fromPack } from "./quickstart.mjs";
import { professionArt } from "./art.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
export const OTHER = "__other";

/** Dropdown lists for the villager sheet. Groups are [label, values[]]. */
export const CHOICES = {
  origin: { label: "Origin", groups: [["", ["Local", "Outsider"]]] },
  profession: { label: "Profession", groups: [["Locals", LOCALS.map(p => p.name)], ["Outsiders", OUTSIDERS.map(p => p.name)]] },
  boon: { label: "Boon", groups: [["", BOONS]] },
  burden: { label: "Burden", groups: [["", BURDENS]] },
  quirk: { label: "Quirk", groups: [["", QUIRKS]] }
};
const known = key => CHOICES[key].groups.flatMap(g => g[1]);

/**
 * The <option>s for one field. Whatever is already written there stays, even if it isn't on the list,
 * and "Other" lets you type your own.
 */
export function choiceOptions(key, current) {
  current = String(current ?? "");
  const list = known(key);
  let html = `<option value="" ${current ? "" : "selected"}>(none)</option>`;
  if (current && !list.includes(current)) html += `<option value="${esc(current)}" selected>${esc(current)}</option>`;
  for (const [label, values] of CHOICES[key].groups) {
    const opts = values.map(v => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(v)}</option>`).join("");
    html += label ? `<optgroup label="${esc(label)}">${opts}</optgroup>` : opts;
  }
  return html + `<option value="${OTHER}">Other (type your own)…</option>`;
}

async function askText(key, current) {
  return foundry.applications.api.DialogV2.prompt({
    window: { title: CHOICES[key].label },
    content: `<div class="hm-dialog"><div class="form-group"><label>${CHOICES[key].label}</label><div class="form-fields"><input type="text" name="v" value="${esc(current)}" autofocus></div></div></div>`,
    ok: { label: "Save", callback: (e, b) => b.form.elements.namedItem("v").value.trim() },
    rejectClose: false
  });
}

/** Standing changes some boons and burdens bring (the same as Quick start). */
const STANDING = { boon: { "Well Liked": 3 }, burden: { "Wanted": -3 } };

/**
 * Save a pick, and do what dropping the trait or Quick start would do for it:
 * a boon or burden brings its trait card (and the old one from the list goes), a profession brings its portrait
 * if the villager still has a stock picture.
 */
export async function applyChoice(actor, key, value) {
  const old = String(actor.system[key] ?? "");
  if (value === OTHER) {
    value = await askText(key, old);
    if (value === null || value === undefined) return actor.sheet?.render();
  }
  if (value === old) return;
  const upd = { [`system.${key}`]: value };
  if (STANDING[key]) {
    const d = (STANDING[key][value] ?? 0) - (STANDING[key][old] ?? 0);
    if (d) upd["system.standing"] = Math.max(0, Math.min(20, actor.system.standing + d));
  }
  if (key === "profession" && known("profession").includes(value)) {
    const stock = src => !src || /mystery-man|icons\/svg\/|prof-[a-z0-9-]+\.webp$/.test(src);
    if (stock(actor.img)) upd.img = professionArt(value);
    if (stock(actor.prototypeToken.texture.src)) upd["prototypeToken.texture.src"] = professionArt(value);
  }
  await actor.update(upd);
  if (key === "boon" || key === "burden") {
    const oldItem = actor.items.find(i => i.type === "trait" && i.system.kind === key && i.name === old && known(key).includes(old));
    if (oldItem) await oldItem.delete();
    if (value && !actor.items.some(i => i.type === "trait" && i.name === value)) {
      const t = await fromPack("traits", value);
      if (t) await actor.createEmbeddedDocuments("Item", [t]);
    }
  }
}
