// Puts the blessed and cursed wording from module/tags.mjs into packs-src. Run from the repository root. Safe to run twice.
import fs from "node:fs";
globalThis.foundry ??= { utils: { escapeHTML: s => s } };
const { rewordTags } = await import(`${process.cwd()}/module/tags.mjs`);
const walk = v => typeof v === "string" ? rewordTags(v) : Array.isArray(v) ? v.map(walk)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
for (const pack of fs.readdirSync("packs-src")) for (const file of fs.readdirSync(`packs-src/${pack}`)) {
  const path = `packs-src/${pack}/${file}`, doc = JSON.parse(fs.readFileSync(path, "utf8"));
  const now = JSON.stringify(walk(doc), null, 1);
  if (now !== JSON.stringify(doc, null, 1)) { fs.writeFileSync(path, now); console.log("reworded", path); }
}
