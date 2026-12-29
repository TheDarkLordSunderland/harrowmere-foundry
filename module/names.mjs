import { HM } from "./config.mjs";

/** Once per world: every token shows its name at all times (John, 29 Dec). Defence pieces keep theirs on hover. */
export function registerNameSettings() {
  game.settings.register(HM.id, "tokenNames", { scope: "world", config: false, type: Number, default: 0 });
}

export async function showAllTokenNames() {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  if (game.settings.get(HM.id, "tokenNames") >= 1) return;
  const ALWAYS = CONST.TOKEN_DISPLAY_MODES.ALWAYS;
  const isDefence = d => !!d.getFlag?.(HM.id, "defence") || !!d.flags?.[HM.id]?.defence;
  const au = game.actors.filter(a => !isDefence(a) && a.prototypeToken.displayName !== ALWAYS).map(a => ({ _id: a.id, "prototypeToken.displayName": ALWAYS }));
  if (au.length) await Actor.updateDocuments(au);
  let n = 0;
  for (const scene of game.scenes) {
    const tu = scene.tokens.filter(t => !isDefence(t) && !(t.actor && isDefence(t.actor)) && t.displayName !== ALWAYS).map(t => ({ _id: t.id, displayName: ALWAYS }));
    if (tu.length) { await scene.updateEmbeddedDocuments("Token", tu); n += tu.length; }
  }
  await game.settings.set(HM.id, "tokenNames", 1);
  if (au.length || n) ui.notifications.info(`Harrowmere: names now always show on ${au.length} actors' tokens and ${n} placed tokens.`);
}
