import { HM } from "./config.mjs";

/*
 * Creatures the villagers' rites call up: Raise the Fallen and the Grey Host (Liber Mortis),
 * Call the Watchers (Lantern Psalter). The GM places them from the rite's chat card; the caster's
 * players control them; they collapse or fade at dawn (the dawn after next on margin 5+).
 */

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const FOLDER = "Raised by rites";

export const SUMMONS = {
  "Raise the Fallen": { actor: "Raised fallen, band", count: 1, verb: "Raise them", end: "collapse" },
  "The Grey Host": { actor: "The Grey Host, mob", count: 2, verb: "Raise the Grey Host", end: "sink back into the churchyard" },
  "Call the Watchers": { actor: "The Watchers, band", count: 1, verb: "Call them to the gate", end: "fade" }
};

/** The GM's button on a successful rite card, or "". */
export function summonButton(rite, actor, margin) {
  const s = SUMMONS[rite?.name];
  if (!s) return "";
  const dawns = margin >= 5 ? 2 : 1;
  return `<div class="hm-buttons"><button type="button" data-hm-action="summon" data-rite="${esc(rite.name)}" data-caster="${actor.uuid}" data-dawns="${dawns}"><i class="fa-solid fa-hand-sparkles"></i> GM: ${esc(s.verb)} (${s.count > 1 ? `${s.count} mobs, ` : ""}beside ${esc(actor.name)}, theirs to command)</button></div>`;
}

async function packActor(name) {
  const pack = game.packs.get(`${HM.id}.bestiary`);
  const entry = pack ? (await pack.getIndex()).find(e => e.name === name) : null;
  return entry ? pack.getDocument(entry._id) : null;
}

/** GM: make the creature, give it to the caster's players, put its tokens next to the caster. */
export async function summon(riteName, casterUuid, dawns = 1) {
  if (!game.user.isGM) return ui.notifications.warn("Only the GM can place what the rite calls up.");
  const s = SUMMONS[riteName];
  if (!s) return;
  const caster = await fromUuid(casterUuid);
  const src = await packActor(s.actor);
  if (!src) return ui.notifications.error(`${s.actor} isn't in the GM roster compendium.`);
  const folder = game.folders.find(f => f.type === "Actor" && f.name === FOLDER) ?? await Folder.create({ name: FOLDER, type: "Actor", color: "#b8892b" });
  const data = src.toObject();
  delete data._id;
  data.folder = folder.id;
  data.name = caster ? `${s.actor.split(",")[0]} (${caster.name})` : s.actor;
  data.ownership = { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE };
  if (caster) for (const u of game.users) if (!u.isGM && caster.testUserPermission(u, "OWNER")) data.ownership[u.id] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
  data.prototypeToken = { ...data.prototypeToken, name: data.name, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY };
  foundry.utils.setProperty(data, `flags.${HM.id}.summoned`, { dawns, rite: riteName, by: caster?.name ?? "" });
  const actor = await Actor.create(data);
  const scene = canvas.scene;
  if (!scene) { ui.notifications.info(`${actor.name} is in the Actors tab, folder "${FOLDER}". Open a scene to place it.`); return actor; }
  const d = canvas.dimensions;
  const near = caster ? (caster.getActiveTokens?.(false, true) ?? []).find(t => t.parent === scene) : null;
  const cx = near ? near.x + d.size / 2 : d.sceneX + d.sceneWidth / 2, cy = near ? near.y + d.size / 2 : d.sceneY + d.sceneHeight / 2;
  const tokens = [];
  for (let i = 0; i < s.count; i++) {
    const ang = (i + 1) * 2.1, rad = d.size * 1.5;
    const td = await actor.getTokenDocument({ x: Math.round(cx + Math.cos(ang) * rad - d.size / 2), y: Math.round(cy + Math.sin(ang) * rad - d.size / 2) });
    tokens.push(td.toObject());
  }
  await scene.createEmbeddedDocuments("Token", tokens);
  ChatMessage.create({
    speaker: { alias: "Harrowmere" }, whisper: game.users.filter(u => u.isGM || actor.testUserPermission(u, "OWNER")).map(u => u.id),
    content: `<div class="hm-roll"><p><b>${esc(actor.name)}</b> ${s.count > 1 ? `(${s.count} mobs) ` : ""}answer${s.count > 1 ? "" : "s"} the rite. ${caster ? `${esc(caster.name)}'s player controls ${s.count > 1 ? "them" : "it"}.` : ""} They ${esc(s.end)} at ${dawns > 1 ? "the dawn after next" : "dawn"}.</p></div>`
  });
  return actor;
}

/** At dawn: count down, and remove what the night lent. Returns lines for the dawn notes. */
export async function dawnSummons() {
  if (!game.user.isGM) return [];
  const notes = [];
  for (const actor of game.actors.filter(a => a.getFlag(HM.id, "summoned"))) {
    const f = actor.getFlag(HM.id, "summoned");
    const left = (f.dawns ?? 1) - 1;
    if (left > 0) { await actor.setFlag(HM.id, "summoned", { ...f, dawns: left }); notes.push(`${actor.name} stand${/Host/.test(actor.name) ? "" : "s"} one more night.`); continue; }
    for (const scene of game.scenes) {
      const ids = scene.tokens.filter(t => t.actorId === actor.id).map(t => t.id);
      if (ids.length) await scene.deleteEmbeddedDocuments("Token", ids);
    }
    const end = SUMMONS[f.rite]?.end ?? "are gone";
    await actor.delete();
    notes.push(`${actor.name}: they ${end} with the dawn.`);
  }
  return notes;
}
