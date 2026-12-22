import { HM } from "./config.mjs";

export const TOKEN_DIR = "systems/harrowmere/assets/tokens/";
const ART_VERSION = 1;

export const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const professionArt = prof => `${TOKEN_DIR}${slug(`prof: ${prof}`)}.webp`;
export const NEW_VILLAGER_ART = `${TOKEN_DIR}prof-a-new-villager.webp`;

const isDefault = src => !src || /mystery-man|icons\/svg\//.test(src);

export function registerArtSettings() {
  game.settings.register(HM.id, "artVersion", { scope: "world", config: false, type: Number, default: 0 });
}

/**
 * Give token art to actors and tokens already in the world that still have the plain default picture.
 * Anything with art you chose yourself is left alone.
 */
export async function applyTokenArt({ quiet = false } = {}) {
  if (!game.user.isGM) return;
  let map;
  try { map = await (await fetch(`${TOKEN_DIR}map.json`)).json(); }
  catch (err) { console.warn("Harrowmere | no token map", err); return; }
  let actors = 0, tokens = 0;
  const ups = [];
  for (const a of game.actors) {
    if (!["npc", "villager"].includes(a.type)) continue;
    let fn = map[a.name];
    let src = fn ? TOKEN_DIR + fn : null;
    if (!src && a.type === "villager") src = a.system.profession && map[`prof: ${a.system.profession}`] ? professionArt(a.system.profession) : NEW_VILLAGER_ART;
    if (!src) continue;
    const u = { _id: a.id };
    if (isDefault(a.img)) u.img = src;
    if (isDefault(a.prototypeToken.texture.src)) u["prototypeToken.texture.src"] = src;
    if (Object.keys(u).length > 1) ups.push(u);
  }
  if (ups.length) { await Actor.updateDocuments(ups); actors = ups.length; }
  for (const scene of game.scenes) {
    const tu = [];
    for (const t of scene.tokens) {
      if (!isDefault(t.texture.src)) continue;
      const a = t.actor;
      const src = a && !isDefault(a.prototypeToken.texture.src) ? a.prototypeToken.texture.src : (map[t.name] ? TOKEN_DIR + map[t.name] : null);
      if (src) tu.push({ _id: t.id, "texture.src": src });
    }
    if (tu.length) { await scene.updateEmbeddedDocuments("Token", tu); tokens += tu.length; }
  }
  await game.settings.set(HM.id, "artVersion", ART_VERSION);
  if (!quiet || actors || tokens) ui.notifications.info(`Harrowmere token art: ${actors} actor${actors === 1 ? "" : "s"} and ${tokens} token${tokens === 1 ? "" : "s"} updated. Art you picked yourself was left alone.`);
}

export async function migrateArtIfNeeded() {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  if (game.settings.get(HM.id, "artVersion") >= ART_VERSION) return;
  await applyTokenArt({ quiet: true });
}
