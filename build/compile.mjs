import { compilePack } from "@foundryvtt/foundryvtt-cli";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
fs.rmSync(`${root}/packs`, { recursive: true, force: true });
for (const p of fs.readdirSync(`${root}/packs-src`)) {
  await compilePack(`${root}/packs-src/${p}`, `${root}/packs/${p}`, { log: false });
  console.log("packed", p);
}
