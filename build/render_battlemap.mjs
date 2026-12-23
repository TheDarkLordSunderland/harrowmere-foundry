// Render the battle map SVG to a PNG with the preinstalled Chromium: node build/render_battlemap.mjs in.svg out.png [scale]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import fs from "node:fs";
const [inp, out, scale = "1"] = process.argv.slice(2);
const svg = fs.readFileSync(inp, "utf8");
const w = Number(svg.match(/width="(\d+)"/)[1]), h = Number(svg.match(/height="(\d+)"/)[1]);
const s = Number(scale);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Math.round(w * s), height: Math.round(h * s) } });
await page.setContent(`<html><body style="margin:0">${svg.replace(/width="\d+" height="\d+"/, `width="${Math.round(w*s)}" height="${Math.round(h*s)}"`)}</body></html>`);
await page.screenshot({ path: out, fullPage: false, type: "png" });
await browser.close();
