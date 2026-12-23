import { HM } from "./config.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const DIR = "systems/harrowmere/assets/defences/";
const FOLDER = "Defences";

/** Wooden things the villagers can drag into place. Size in 5 ft squares; cover as in the rules. */
export const DEFENCES = [
  { key: "block", name: "Wooden block", w: 1, h: 1, cover: "-2 to shoot someone behind it" },
  { key: "beam-2", name: "Beam (2 squares)", w: 2, h: 1, cover: "-2 to shoot someone behind it" },
  { key: "beam-3", name: "Beam (3 squares)", w: 3, h: 1, cover: "-2 to shoot someone behind it" },
  { key: "crate", name: "Crate", w: 1, h: 1, cover: "-2 to shoot someone behind it" },
  { key: "barrel", name: "Barrel", w: 1, h: 1, cover: "-2 to shoot someone behind it" },
  { key: "plank-wall", name: "Plank wall", w: 3, h: 1, cover: "-2 to shoot someone behind it" },
  { key: "stakes", name: "Row of stakes", w: 3, h: 1, cover: "Climbing over is a full move; horses and boar-riders won't charge it" },
  { key: "cart", name: "Overturned cart", w: 2, h: 1, cover: "-2 to shoot someone behind it (like a cart)" },
  { key: "table", name: "Tipped-over table", w: 2, h: 1, cover: "-2 to shoot someone behind it" }
];
const byKey = k => DEFENCES.find(d => d.key === k);
const isDefenceToken = t => !!(t?.document ?? t)?.getFlag?.("harrowmere", "defence");

/* -------------------------------------------- */
/*  Placing and removing (done by the GM's client) */
/* -------------------------------------------- */

async function defenceActor(def) {
  let folder = game.folders.find(f => f.type === "Actor" && f.name === FOLDER);
  if (!folder) folder = await Folder.create({ name: FOLDER, type: "Actor", color: "#7a5230" });
  const name = `Defence: ${def.name}`;
  let actor = game.actors.find(a => a.name === name && a.folder?.id === folder.id);
  if (actor) return actor;
  const img = `${DIR}${def.key}.webp`;
  return Actor.create({
    name, type: "npc", img, folder: folder.id,
    ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
    system: { faction: "Defences", notes: `<p>${esc(def.cover)}</p>` },
    flags: { harrowmere: { defence: def.key } },
    prototypeToken: {
      name: def.name, width: def.w, height: def.h, texture: { src: img }, actorLink: false, lockRotation: false,
      displayName: CONST.TOKEN_DISPLAY_MODES.HOVER, displayBars: CONST.TOKEN_DISPLAY_MODES.NONE,
      disposition: CONST.TOKEN_DISPOSITIONS.NEUTRAL, flags: { harrowmere: { defence: def.key } }
    }
  });
}

export const Defences = {
  /** Players' requests go to the GM over the socket, so they work whatever the token permissions are. */
  async request(op, args) {
    if (game.user.isGM) return this.apply(op, args, game.user.id);
    if (!game.users.activeGM) return ui.notifications.warn("The GM needs to be online to place defences.");
    game.socket.emit(`system.${HM.id}`, { type: "defence", userId: game.user.id, op, args });
  },
  async apply(op, args, userId) {
    if (!game.user.isGM) return;
    const scene = game.scenes.get(args.sceneId);
    if (!scene) return;
    if (op === "place") {
      const def = byKey(args.key);
      if (!def) return;
      const actor = await defenceActor(def);
      const size = scene.grid?.size ?? canvas.dimensions.size;
      const x = Math.round((args.x - def.w * size / 2) / size) * size;
      const y = Math.round((args.y - def.h * size / 2) / size) * size;
      const td = await actor.getTokenDocument({ x, y, rotation: args.rotation ?? 0 });
      const obj = td.toObject();
      obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, { harrowmere: { defence: def.key, by: userId } });
      return scene.createEmbeddedDocuments("Token", [obj]);
    }
    if (op === "remove") {
      const ids = (args.ids ?? []).filter(id => isDefenceToken(scene.tokens.get(id)));
      if (ids.length) return scene.deleteEmbeddedDocuments("Token", ids);
    }
    if (op === "clear") {
      const ids = scene.tokens.filter(t => isDefenceToken(t)).map(t => t.id);
      if (ids.length) return scene.deleteEmbeddedDocuments("Token", ids);
    }
  }
};

/** Dropping a defence from the palette onto the map. */
export function registerDefenceHooks() {
  Hooks.on("dropCanvasData", (cnv, data) => {
    if (data?.type !== "hmDefence") return;
    Defences.request("place", { key: data.key, x: data.x, y: data.y, rotation: Number(data.rotation) || 0, sceneId: canvas.scene?.id });
    return false;
  });
}

/* -------------------------------------------- */
/*  The palette                                 */
/* -------------------------------------------- */

export class DefencePalette extends HandlebarsApplicationMixin(ApplicationV2) {
  static instance = null;
  static open() {
    if (!this.instance) this.instance = new DefencePalette();
    return this.instance.render({ force: true });
  }
  static DEFAULT_OPTIONS = {
    id: "harrowmere-defences",
    classes: ["harrowmere", "hm-defences"],
    window: { title: "Build defences", icon: "fa-solid fa-hammer", resizable: true },
    position: { width: 360, height: "auto" },
    actions: { place: DefencePalette.#onPlace, rotate: DefencePalette.#onRotate, remove: DefencePalette.#onRemove, clear: DefencePalette.#onClear }
  };
  static PARTS = { body: { template: "systems/harrowmere/templates/defences.hbs" } };

  rotation = 0;

  async _prepareContext() {
    return { defs: DEFENCES.map(d => ({ ...d, img: `${DIR}${d.key}.webp` })), gm: game.user.isGM, rotation: this.rotation };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.element.querySelectorAll("[data-defence]").forEach(el => {
      el.setAttribute("draggable", "true");
      el.addEventListener("dragstart", ev => {
        ev.dataTransfer.setData("text/plain", JSON.stringify({ type: "hmDefence", key: el.dataset.defence, rotation: this.rotation }));
      });
    });
  }

  /** Click instead of drag: put it in the middle of the screen. */
  static #onPlace(event, target) {
    const p = canvas.stage?.pivot;
    if (!canvas.scene || !p) return ui.notifications.warn("Open the map first.");
    return Defences.request("place", { key: target.dataset.defence, x: p.x, y: p.y, rotation: this.rotation, sceneId: canvas.scene.id });
  }
  static #onRotate() { this.rotation = (this.rotation + 90) % 360; this.render(); }
  static #onRemove() {
    const ids = (canvas.tokens?.controlled ?? []).filter(t => isDefenceToken(t)).map(t => t.id);
    if (!ids.length) return ui.notifications.warn("Select the blocks to take away first.");
    return Defences.request("remove", { ids, sceneId: canvas.scene.id });
  }
  static async #onClear() {
    if (!game.user.isGM) return;
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Clear defences" }, content: "<p>Take every placed defence off this scene?</p>", rejectClose: false });
    if (ok) return Defences.request("clear", { sceneId: canvas.scene?.id });
  }
  _onClose(options) { super._onClose?.(options); if (DefencePalette.instance === this) DefencePalette.instance = null; }
}
