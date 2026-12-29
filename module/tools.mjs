import { HM, damageStep } from "./config.mjs";
import { HIT_KINDS, asKind } from "./tags.mjs";
import { applyHit, rollWeapon, rollSpecialty, rollGift } from "./rolls.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const DialogV2 = () => foundry.applications.api.DialogV2;
const OWNER = () => CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;

/* -------------------------------------------- */
/*  Where things go on the Harrowmere map        */
/* -------------------------------------------- */

/** Positions on the 3000 x 2280 map image. */
const SPOTS = {
  N: { label: "North Gate (outside)", x: 1560, y: 360 },
  S: { label: "South Gate (outside)", x: 1200, y: 1690 },
  R: { label: "River Gate (outside)", x: 2290, y: 1330 },
  Q: { label: "The Square (inside)", x: 1380, y: 1020 },
  C: { label: "The church", x: 1270, y: 740 },
  F: { label: "The fields to the north", x: 2200, y: 560 }
};

export const WAVES = [
  { night: "Night 1", name: "Dusk: the risen dead", units: [["Risen dead, mob", "N"], ["Risen dead, mob", "S"], ["Risen dead, mob", "R"], ["Grave-bats, swarm", "C"]] },
  { night: "Night 1", name: "Midnight: the Hornkin", units: [["Hornkin mob", "N"], ["Hornkin mob", "S"], ["Horned hounds, pack", "N"], ["Bloodhorn champion", "N"]] },
  { night: "Night 1", name: "Before dawn: Snivs under a nob", units: [["Snivs, mob", "S"], ["Snivs, mob", "R"], ["Snivs, sneak party", "R"], ["Grenn nob", "S"], ["Grenn mob", "S"]] },
  { night: "Night 2", name: "Dusk: Hornkin probe", units: [["Hornkin mob", "N"], ["Hornkin mob", "N"], ["Hornkin skirmishers", "F"]] },
  { night: "Night 2", name: "Midnight: the Grenn", units: [["Grenn mob", "N"], ["Grenn mob", "S"], ["Grenn gun-mob", "N"], ["Boar-riders, mob", "S"], ["Ladder gang", "N"]] },
  { night: "Night 2", name: "Small hours: the Gnawkin", units: [["Gnawkin swarm", "Q"], ["Diggers", "Q"], ["Glass-gunners, pair", "R"]] },
  { night: "Night 3", name: "Dusk: the Countess", units: [["Her get", "R"], ["Her get", "R"], ["Risen dead, mob", "R"], ["Risen dead, mob", "R"], ["Charmed thrall", "Q"], ["Charmed thrall", "Q"]] },
  { night: "Night 3", name: "Midnight: the Thorn Court (mauled: start Wounded)", wounded: true, units: [["Thorn raider", "Q"], ["Thorn raider", "Q"], ["Thorn raider", "Q"], ["Thorn raider", "Q"], ["Thorn hunter, pair", "Q"]] },
  { night: "Night 3", name: "Before dawn: the Sleepers wake", units: [["The Sleepers, three", "C"]] },
  { night: "Night 4", name: "All night: everything at once", units: [["Grenn mob", "N"], ["Grenn mob", "S"], ["Grenn mob", "R"], ["Ram crew", "N"], ["Ladder gang", "S"], ["Hornkin mob", "N"], ["Hornkin mob", "N"], ["Wood-bull", "S"], ["Gnawkin swarm", "R"], ["Gnawkin swarm", "R"], ["Gas-throwers", "R"]] },
  { night: "Night 4", name: "Dawn: Rook arrives", friendly: true, units: [["Witch-Captain Sebald Rook", "S"], ["Lantern knights, four", "S"], ["Witchfinder's men, band of 4", "S"]] }
];

/** Bestiary names that match a unit in Gutrakk's warband. */
const WARBAND_ALIAS = { "Grenn gun-mob": "Gun-mob", "Boar-riders, mob": "Boar-riders", "Grenn nob": "Nob", "Snivs, sneak party": "Snivs sneak party" };

async function findPackActor(name) {
  for (const key of ["harrowmere.bestiary", "harrowmere.warband", "harrowmere.factions"]) {
    const p = game.packs.get(key);
    if (!p) continue;
    const idx = await p.getIndex();
    const e = idx.find(x => x.name === name);
    if (e) return p.getDocument(e._id);
  }
  return null;
}

async function worldFolder(name, type = "Actor", color = null) {
  return game.folders.find(f => f.type === type && f.name === name) ?? Folder.create({ name, type, color });
}

/** Get (or import once) a world actor to drop tokens from. Uses the warband's own actors when the warboss has a seat. */
export async function worldActorFor(name) {
  const seat = game.settings.get(HM.id, "warbossUser");
  if (seat) {
    const wb = game.folders.find(f => f.type === "Actor" && f.name === "Gutrakk's warband");
    const alias = WARBAND_ALIAS[name] ?? name;
    const mine = wb?.contents.find(a => a.name === alias);
    if (mine) return mine;
  }
  const folder = await worldFolder("Tonight's attackers", "Actor", "#7a1015");
  const existing = folder.contents.find(a => a.name === name);
  if (existing) return existing;
  const src = await findPackActor(name);
  if (!src) return null;
  const data = src.toObject();
  delete data._id;
  data.folder = folder.id;
  if (seat && data.system?.faction === "The Grenn") data.ownership = { default: 0, [seat]: OWNER() };
  return Actor.create(data);
}

async function dropTokens(entries, { hidden = true, wounded = false } = {}) {
  const scene = canvas.scene;
  if (!scene) return ui.notifications.warn("Open a scene first.");
  const d = canvas.dimensions;
  // Spots are on the 3000 x 2280 overview map. The battle map says how its picture lines up (scene flag "frame",
  // in units of the 1000 x 760 overview plan) and may move a spot to where it makes sense at street level.
  const frame = scene.getFlag?.("harrowmere", "frame");
  const toScene = (key, s) => {
    if (!frame) return [d.sceneX + s.x * d.sceneWidth / 3000, d.sceneY + s.y * d.sceneHeight / 2280];
    const [ux, uy] = frame.spots?.[key] ?? [s.x / 3, s.y / 3];
    return [d.sceneX + (ux - frame.x0) * frame.k, d.sceneY + (uy - frame.y0) * frame.k];
  };
  const counts = {};
  const tokens = [];
  const missing = [];
  for (const [name, spot, flags] of entries) {
    const actor = await worldActorFor(name);
    if (!actor) { missing.push(name); continue; }
    const key = SPOTS[spot] ? spot : "Q";
    const [px, py] = toScene(key, SPOTS[key]);
    const n = counts[spot] = (counts[spot] ?? 0) + 1;
    const ang = n * 2.4, rad = Math.max(40, d.size * .8) * Math.sqrt(n);
    const x = px + Math.cos(ang) * rad - d.size / 2;
    const y = py + Math.sin(ang) * rad - d.size / 2;
    const td = await actor.getTokenDocument({ x: Math.round(x), y: Math.round(y), hidden });
    const obj = td.toObject();
    if (wounded) obj.delta = { system: { wounds: { value: 2 } } };
    if (flags) obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, flags);
    tokens.push(obj);
  }
  if (tokens.length) await scene.createEmbeddedDocuments("Token", tokens);
  if (missing.length) ui.notifications.warn(`Couldn't find: ${missing.join(", ")}`);
  return tokens.length;
}

/**
 * Put Gutrakk's muster on the current scene: every unit marked "In the fight", at the gate set in the muster.
 * Units that already have a token on this scene are left where they are.
 */
export async function deployMuster({ hidden = true } = {}) {
  if (!game.user.isGM) return;
  const w = game.harrowmere.warband.get();
  const scene = canvas.scene;
  if (!scene) return ui.notifications.warn("Open a scene first.");
  const placed = new Set(scene.tokens.map(t => t.getFlag(HM.id, "musterUnit")).filter(Boolean));
  const units = (w.units ?? []).filter(u => u.status === "fight" && !placed.has(u.id));
  if (!units.length) return ui.notifications.info(placed.size ? "Every unit in the fight is already on this scene." : "No units are marked In the fight in Gutrakk's muster.");
  const n = await dropTokens(units.map(u => [u.name, SPOTS[u.gate] ? u.gate : "N", { [HM.id]: { musterUnit: u.id } }]), { hidden });
  if (n) ui.notifications.info(`Gutrakk's muster: ${n} unit${n === 1 ? "" : "s"} on the map${hidden ? " (hidden: reveal them when the villagers see them coming)" : ""}.`);
  return n;
}

/** Send in one of the planned waves (the campaign guide's buttons). */
export async function sendWave(i, { hidden = true } = {}) {
  if (!game.user.isGM) return;
  const w = WAVES[i];
  if (!w) return;
  const n = await dropTokens(w.units, { hidden, wounded: !!w.wounded });
  if (n) ui.notifications.info(`${w.name}: ${n} token${n === 1 ? "" : "s"} placed${hidden ? " (hidden)" : ""}.`);
  return n;
}

export async function spawnWave() {
  if (!game.user.isGM) return;
  const waveOpts = WAVES.map((w, i) => `<option value="${i}">${w.night}: ${esc(w.name)}</option>`).join("");
  const fighting = (game.harrowmere.warband.get().units ?? []).filter(u => u.status === "fight").length;
  const musterOpt = fighting ? `<option value="muster">Gutrakk's muster: the ${fighting} unit${fighting === 1 ? "" : "s"} marked In the fight, at their gates</option>` : "";
  const spotOpts = Object.entries(SPOTS).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join("");
  const names = new Set();
  for (const key of ["harrowmere.bestiary", "harrowmere.warband", "harrowmere.factions"]) {
    const p = game.packs.get(key);
    if (p) (await p.getIndex()).forEach(e => names.add(e.name));
  }
  const actorOpts = [...names].sort().map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
  const res = await DialogV2().wait({
    window: { title: "Send in a wave" },
    position: { width: 480 },
    content: `<div class="hm-dialog">
      <p>Tokens go onto the current scene at the spot you pick, placed for the Harrowmere map. Each stat block is imported once into the "Tonight's attackers" folder. If your dad has the warboss seat, Grenn units are his to command.</p>
      <div class="form-group"><label>Planned wave</label><div class="form-fields"><select name="wave"><option value="">None: just the units below</option>${musterOpt}${waveOpts}</select></div></div>
      <hr><p><b>Or add units by hand</b></p>
      <div class="form-group"><label>Unit</label><div class="form-fields"><select name="unit"><option value="">None</option>${actorOpts}</select></div></div>
      <div class="form-group"><label>How many</label><div class="form-fields"><input type="number" name="count" value="1" min="1" max="12"></div></div>
      <div class="form-group"><label>Where</label><div class="form-fields"><select name="spot">${spotOpts}</select></div></div>
      <div class="form-group"><label>Start hidden</label><div class="form-fields"><input type="checkbox" name="hidden" checked></div>
        <p class="hint">Reveal them when the players see them coming.</p></div></div>`,
    rejectClose: false,
    buttons: [{ action: "go", label: "Send them in", icon: "fa-solid fa-skull", default: true, callback: (e, b) => {
      const f = b.form.elements;
      return { wave: f.namedItem("wave").value, unit: f.namedItem("unit").value, count: Number(f.namedItem("count").value) || 1,
        spot: f.namedItem("spot").value, hidden: f.namedItem("hidden").checked };
    } }, { action: "cancel", label: "Cancel" }]
  });
  if (!res) return;
  let n = 0;
  if (res.wave === "muster") n += (await deployMuster({ hidden: res.hidden })) ?? 0;
  else if (res.wave !== "") {
    const w = WAVES[Number(res.wave)];
    n += await dropTokens(w.units, { hidden: res.hidden, wounded: !!w.wounded });
  }
  if (res.unit) n += await dropTokens(Array.from({ length: res.count }, () => [res.unit, res.spot]), { hidden: res.hidden });
  if (n) ui.notifications.info(`${n} token${n === 1 ? "" : "s"} placed${res.hidden ? " (hidden)" : ""}.`);
}

/* -------------------------------------------- */
/*  One hit on everything selected              */
/* -------------------------------------------- */

export async function areaHit() {
  const toks = [...new Set([...(canvas.tokens?.controlled ?? []), ...game.user.targets])];
  const actors = toks.map(t => t.actor).filter(Boolean);
  if (!actors.length) return ui.notifications.warn("Select or target every token caught in the blast first.");
  const stepOpts = HM.steps.slice(1).map((s, i) => `<option value="${i + 1}">${s}</option>`).join("");
  const res = await DialogV2().wait({
    window: { title: `Hit ${actors.length} at once` },
    content: `<div class="hm-dialog"><p>${actors.map(a => esc(a.name)).join(", ")}</p>
      <div class="form-group"><label>Damage code</label><div class="form-fields"><input type="text" name="code" value="W2K" placeholder="W2K"></div>
        <p class="hint">A clay grenado is W2K, a firebomb W3M, burning pitch W3K. Leave empty to pick a step below.</p></div>
      <div class="form-group"><label>Margin of the throw</label><div class="form-fields"><input type="number" name="margin" value="0"></div></div>
      <div class="form-group"><label>Or a fixed step</label><div class="form-fields"><select name="step"><option value="">Use the code</option>${stepOpts}</select></div></div>
      <div class="form-group"><label>What it is</label><div class="form-fields"><select name="kind">${Object.entries(HIT_KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div></div>
      <div class="form-group"><label>Armour-piercing</label><div class="form-fields"><input type="checkbox" name="ap"></div></div>
      <div class="form-group"><label>Ignore armour</label><div class="form-fields"><input type="checkbox" name="noarmour"></div>
        <p class="hint">Burning pitch from above, gas without a wet cloth.</p></div></div>`,
    rejectClose: false,
    buttons: [{ action: "go", label: "Apply to all", default: true, callback: (e, b) => {
      const f = b.form.elements;
      return { code: f.namedItem("code").value.trim(), margin: Number(f.namedItem("margin").value) || 0, step: f.namedItem("step").value, kind: f.namedItem("kind").value,
        ap: f.namedItem("ap").checked, noarmour: f.namedItem("noarmour").checked };
    } }, { action: "cancel", label: "Cancel" }]
  });
  if (!res) return;
  const step = res.step ? Number(res.step) : damageStep(res.code, res.margin);
  if (!step) return ui.notifications.warn("That damage code didn't read. Try something like W2K.");
  const hit = { ...asKind({}, res.kind), step, code: res.step ? "" : res.code, margin: res.margin, ap: res.ap, label: `Area hit${res.code && !res.step ? ` (${res.code.toUpperCase()})` : ""}` };
  const opts = res.noarmour ? { ignoreArmour: true } : {};
  const mine = actors.filter(a => a.isOwner), others = actors.filter(a => !a.isOwner);
  if (mine.length) await applyHit(hit, mine, opts);
  if (others.length) game.socket.emit(`system.${HM.id}`, { type: "applyHit", hit, uuids: others.map(a => a.uuid), opts });
}

/* -------------------------------------------- */
/*  Hotbar                                      */
/* -------------------------------------------- */

export async function rollItemMacro(uuid) {
  const item = await fromUuid(uuid);
  if (!item?.parent) return ui.notifications.warn("That item isn't on a character any more.");
  if (!item.parent.isOwner) return ui.notifications.warn(`You don't control ${item.parent.name}.`);
  if (item.type === "weapon") return rollWeapon(item.parent, item);
  if (item.type === "specialty") return rollSpecialty(item.parent, item);
  if (item.type === "gift") return rollGift(item.parent, item);
  return item.sheet.render(true);
}

export function registerHotbar() {
  Hooks.on("hotbarDrop", (bar, data, slot) => {
    if (data?.type !== "Item" || !data.uuid || !data.uuid.includes("Actor.")) return;
    (async () => {
      const item = await fromUuid(data.uuid);
      if (!item || !["weapon", "specialty", "gift"].includes(item.type)) return;
      const command = `game.harrowmere.rollItemMacro("${item.uuid}");`;
      const name = `${item.parent.name}: ${item.name}`;
      let macro = game.macros.find(m => m.command === command && m.isOwner);
      if (!macro) macro = await Macro.create({ name, type: "script", img: item.img, command, flags: { harrowmere: { itemMacro: true } } });
      await game.user.assignHotbarMacro(macro, slot);
    })();
    return false;
  });
}

/* -------------------------------------------- */
/*  The warboss's seat                          */
/* -------------------------------------------- */

export async function seatWarboss() {
  if (!game.user.isGM) return;
  const current = game.settings.get(HM.id, "warbossUser");
  const users = game.users.filter(u => !u.isGM);
  if (!users.length) return ui.notifications.warn("Make a Foundry user for the warboss first (Game Settings, User Management), with the Player role.");
  const opts = [`<option value="">Nobody (take the seat back)</option>`, ...users.map(u => `<option value="${u.id}" ${u.id === current ? "selected" : ""}>${esc(u.name)}</option>`)].join("");
  const res = await DialogV2().wait({
    window: { title: "Gutrakk's seat" },
    content: `<div class="hm-dialog"><p>Give one player the warboss. They get their own copy of Gutrakk, Bonebreaker, every warband unit and Mogrub's contraptions to command, plus the Roar pool, plunder and Take the Bell on the siege board. They can't open your faction sheets or GM guide.</p>
      <div class="form-group"><label>Warboss</label><div class="form-fields"><select name="user">${opts}</select></div></div></div>`,
    rejectClose: false,
    buttons: [{ action: "go", label: "Hand it over", default: true, callback: (e, b) => b.form.elements.namedItem("user").value }, { action: "cancel", label: "Cancel" }]
  });
  if (res === null || res === undefined || res === "cancel") return;
  const userId = res;
  await game.settings.set(HM.id, "warbossUser", userId);
  const folder = await worldFolder("Gutrakk's warband", "Actor", "#3f6a2a");
  if (!folder.contents.length) {
    const p = game.packs.get("harrowmere.warband");
    const docs = p ? await p.getDocuments() : [];
    const data = docs.map(d => { const o = d.toObject(); delete o._id; o.folder = folder.id; return o; });
    if (data.length) await Actor.createDocuments(data);
  }
  const all = game.folders.get(folder.id).contents;
  // Grenn already on the field from the wave spawner too.
  const tonight = game.folders.find(f => f.type === "Actor" && f.name === "Tonight's attackers")?.contents.filter(a => a.system.faction === "The Grenn") ?? [];
  const updates = [...all, ...tonight].map(a => {
    const own = foundry.utils.deepClone(a.ownership);
    for (const k of Object.keys(own)) if (k !== "default" && own[k] === OWNER() && !game.users.get(k)?.isGM) delete own[k];
    if (userId) own[userId] = OWNER();
    return { _id: a.id, ownership: own };
  });
  // Replace ownership wholesale so the old seat-holder loses it.
  for (const u of updates) await game.actors.get(u._id)?.update({ ownership: u.ownership }, { diff: false, recursive: false });
  const who = game.users.get(userId);
  ui.notifications.info(who ? `${who.name} now commands Gutrakk's warband.` : "The warband is back with the GM.");
  game.harrowmere.SiegeBoard.instance?.render();
}

export function isWarboss(user = game.user) {
  const id = game.settings.get(HM.id, "warbossUser");
  return !!id && user.id === id;
}
