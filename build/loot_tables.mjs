// Builds packs-src/loot-tables from LOOT and ODD in module/loot.mjs: one RollTable per faction, for the GM to read and roll.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
globalThis.foundry = { applications: { api: { HandlebarsApplicationMixin: c => c, ApplicationV2: class {}, DialogV2: class {} } }, utils: { escapeHTML: s => s } };
globalThis.game = {}; globalThis.Hooks = { on() {}, once() {} };
const { LOOT, ODD } = await import(`${root}/module/loot.mjs`);

// Stable ids from names, so rebuilding doesn't churn the pack.
const id = s => { const h = crypto.createHash("sha1").update(s).digest(); const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; return Array.from(h.subarray(0, 16), b => a[b % 62]).join(""); };
const armoury = {};
for (const f of fs.readdirSync(`${root}/packs-src/armoury`)) {
  const d = JSON.parse(fs.readFileSync(`${root}/packs-src/armoury/${f}`, "utf8"));
  if (d._key?.startsWith("!items!")) armoury[d.name] = d;
}
const out = `${root}/packs-src/loot-tables`;
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
const stats = { systemId: "harrowmere", systemVersion: "1.25.0", coreVersion: "14.371" };
const IMG = "systems/harrowmere/assets/macros/loot.svg";
const safe = s => s.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
let sort = 0;
function table(name, description, rows) {
  const tid = id("table:" + name);
  const results = rows.map((r, i) => {
    const rid = id(`result:${name}:${i}`);
    const base = { _id: rid, weight: 1, range: [i + 1, i + 1], drawn: false, flags: {}, _key: `!tables.results!${tid}.${rid}` };
    if (r.item) return { ...base, type: "document", name: r.item.name, img: r.item.img, description: r.text ?? "", documentUuid: `Compendium.harrowmere.armoury.Item.${r.item._id}` };
    return { ...base, type: "text", name: r.name, img: r.img ?? IMG, description: r.text ?? "" };
  });
  const doc = { _id: tid, name, img: IMG, description, results, formula: `1d${rows.length}`, replacement: true, displayRoll: true,
    folder: null, sort: (sort += 100), ownership: { default: 0 }, flags: {}, _stats: stats, _key: `!tables!${tid}` };
  fs.writeFileSync(`${out}/${safe(name)}_${tid}.json`, JSON.stringify(doc, null, 1) + "\n");
}
for (const [key, row] of Object.entries(LOOT)) {
  const rows = row.finds.map(f => {
    if (f.pack && armoury[f.name]) return { item: armoury[f.name] };
    const extra = [f.coin ? `[[/r ${f.coin}]] silver coins.` : "", f.weapon ? `A weapon: ${f.weapon.damage}${f.weapon.ap ? ", armour-piercing" : ""}.` : "", f.gm ? "Tell only the finder what it means." : ""].filter(Boolean).join(" ");
    return { name: f.name, text: extra ? `<p>${extra}</p>` : "" };
  });
  const desc = `<p><b>Looting the dead.</b> Everyone who spends the lull searching gets one find from this table. Wisdom margin 5+: a second find, or one from Odd finds.</p>`
    + `<p><b>The catch:</b> ${row.catch}</p>` + (row.gmCatch ? `<p><b>GM only:</b> ${row.gmCatch}</p>` : "")
    + `<p>Loot the fallen (key 7) rolls these for you and puts the finds on the sheets.</p>`;
  table(`Loot: ${row.name}`, desc, rows);
}
table("Loot: Odd finds", "<p>For Wisdom margin 5+ when looting, or a quiet moment searching the town.</p>", ODD.map(n => ({ name: n })));
console.log("tables", Object.keys(LOOT).length + 1);
