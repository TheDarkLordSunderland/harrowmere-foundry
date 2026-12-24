// Brings packs-src up to the path wording in module/path-wording.mjs. Safe to run twice. Then run compile.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rewordPaths } from "../module/path-wording.mjs";
const root = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "packs-src");
for (const pack of fs.readdirSync(root)) for (const f of fs.readdirSync(path.join(root, pack))) {
  const file = path.join(root, pack, f), raw = fs.readFileSync(file, "utf8"), doc = JSON.parse(raw);
  let changed = 0;
  for (const p of doc.pages ?? []) if (p.text?.content) { const n = rewordPaths(p.text.content); if (n !== p.text.content) { p.text.content = n; changed++; } }
  if (doc.system?.description) { const n = rewordPaths(doc.system.description); if (n !== doc.system.description) { doc.system.description = n; changed++; } }
  if (changed) { fs.writeFileSync(file, JSON.stringify(doc, null, raw.match(/\n( +)"/)?.[1].length ?? 0) + (raw.endsWith("\n") ? "\n" : "")); console.log(pack, f, changed); }
}
