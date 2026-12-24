// Puts the 1.20 wording and numbers from module/rules-wording.mjs into packs-src. Run from the repository root. Safe to run twice.
import fs from "node:fs";
import crypto from "node:crypto";
const { rewordRules, actorNumbers, itemNumbers } = await import(`${process.cwd()}/module/rules-wording.mjs`);
const walk = v => typeof v === "string" ? rewordRules(v) : Array.isArray(v) ? v.map(walk)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
const set = (doc, u) => { for (const [k, v] of Object.entries(u ?? {})) doc.system[k.slice(7)] = v; };
const muskets = JSON.parse(fs.readFileSync("packs-src/bestiary/Grenn_gun_mob_hVW2cEdPSgYNQpeE.json")).items[0];
for (const pack of fs.readdirSync("packs-src")) for (const file of fs.readdirSync(`packs-src/${pack}`)) {
  const path = `packs-src/${pack}/${file}`, old = fs.readFileSync(path, "utf8"), doc = walk(JSON.parse(old));
  if (doc.system) {
    set(doc, itemNumbers(doc));
    for (const i of doc.items ?? []) set(i, itemNumbers(i));
    const n = actorNumbers(doc);
    set(doc, n.update);
    if (n.muskets) {
      const id = crypto.createHash("sha256").update(doc._id).digest("hex").slice(0, 16);
      doc.items = [...(doc.items ?? []), { ...structuredClone(muskets), _id: id, _key: `!actors.items!${doc._id}.${id}` }];
    }
  }
  const now = JSON.stringify(doc, null, 1);
  if (now !== JSON.stringify(JSON.parse(old), null, 1)) { fs.writeFileSync(path, now); console.log("changed", path); }
}
