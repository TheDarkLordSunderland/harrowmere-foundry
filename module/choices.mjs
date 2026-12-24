import { LOCALS, MORE_LOCALS, OUTSIDERS, BOONS, BURDENS, QUIRKS, fromPack } from "./quickstart.mjs";
import { professionArt } from "./art.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
export const OTHER = "__other";

/** Dropdown lists for the villager sheet. Groups are [label, values[]]. */
export const CHOICES = {
  origin: { label: "Origin", groups: [["", ["Local", "Outsider"]]] },
  profession: { label: "Profession", groups: [["Locals", [...LOCALS, ...MORE_LOCALS].map(p => p.name).sort()], ["Outsiders", OUTSIDERS.map(p => p.name)]] },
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

/* -------------------------------------------- */
/*  Scars: a villager can carry several         */
/* -------------------------------------------- */

/** The scar cards (take one when a Maimed wound heals, or roll d6). */
export const SCARS = ["the ruined hand", "the burnt face", "the limp", "the bad lung", "the missing eye", "the claw marks"];
const scarItem = s => `Scar: ${s}`;

/** Scars are kept as one line, split by semicolons, so anything already typed stays as it was. */
export const splitScars = text => String(text ?? "").split(/;|\n/).map(s => s.trim()).filter(Boolean);

export function scarContext(actor) {
  const have = splitScars(actor.system.scars);
  const opts = `<option value="" selected>Add a scar…</option>`
    + SCARS.filter(s => !have.includes(s)).map(s => `<option value="${esc(s)}">${esc(s[0].toUpperCase() + s.slice(1))}</option>`).join("")
    + `<option value="__roll">Roll d6 for one</option><option value="${OTHER}">Other (type your own)…</option>`;
  return { list: have.map((s, i) => ({ i, s })), opts };
}

export async function addScar(actor, value) {
  const have = splitScars(actor.system.scars);
  if (value === "__roll") {
    const r = await new Roll("1d6").evaluate();
    value = SCARS[r.total - 1];
    await r.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `A Maimed wound heals: scar (d6 ${r.total}), ${value}` });
  } else if (value === OTHER) {
    value = await foundry.applications.api.DialogV2.prompt({
      window: { title: "A scar" },
      content: `<div class="hm-dialog"><div class="form-group"><label>Scar</label><div class="form-fields"><input type="text" name="v" autofocus></div></div></div>`,
      ok: { label: "Save", callback: (e, b) => b.form.elements.namedItem("v").value.trim().replace(/;/g, ",") },
      rejectClose: false
    });
  }
  if (!value || have.includes(value)) return actor.sheet?.render();
  await actor.update({ "system.scars": [...have, value].join("; ") });
  if (SCARS.includes(value) && !actor.items.some(i => i.type === "trait" && i.name === scarItem(value))) {
    const t = await fromPack("traits", scarItem(value));
    if (t) await actor.createEmbeddedDocuments("Item", [t]);
  }
}

export async function removeScar(actor, index) {
  const have = splitScars(actor.system.scars);
  const [gone] = have.splice(index, 1);
  if (gone === undefined) return;
  await actor.update({ "system.scars": have.join("; ") });
  const item = actor.items.find(i => i.type === "trait" && i.name === scarItem(gone));
  if (item) await item.delete();
}

/* -------------------------------------------- */
/*  Nights survived and rank                    */
/* -------------------------------------------- */

/** Rank from nights survived: Blooded after one, Veteran after two. Captain of the Gate is named by the council (3+ nights). */
export function rankFor(nights, current = "") {
  if (current === "captain" && nights >= 3) return "captain";
  if (nights >= 2) return "veteran";
  if (nights >= 1) return "blooded";
  return "";
}
