import { compilePack } from "@foundryvtt/foundryvtt-cli";
import fs from "node:fs";
const root = "/home/user/hmf/harrowmere";
fs.rmSync(`${root}/packs`, { recursive: true, force: true });
for (const p of fs.readdirSync(`${root}/packs-src`)) {
  await compilePack(`${root}/packs-src/${p}`, `${root}/packs/${p}`, { log: false });
  console.log("packed", p);
}
