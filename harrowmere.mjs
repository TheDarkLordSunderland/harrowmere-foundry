/**
 * Hold the Line at Harrowmere: a Foundry VTT game system.
 * Roll a d20 equal to or under the number. Pull together.
 */
import { HM } from "./module/config.mjs";
import * as models from "./module/data.mjs";
import { HarrowmereActor } from "./module/documents.mjs";
import { VillagerSheet, NpcSheet, HarrowmereItemSheet } from "./module/sheets.mjs";
import { rollCheck, applyHit, registerChatListeners, registerSocket } from "./module/rolls.mjs";
import { Siege, SiegeBoard, registerSiegeSettings, keepOldDefaultSiege } from "./module/siege.mjs";
import { spawnWave, areaHit, rollItemMacro, registerHotbar, seatWarboss, deployMuster } from "./module/tools.mjs";
import { registerMoneyWording, updateMoneyWording } from "./module/money.mjs";
import { registerReloadWording, updateReloadWording } from "./module/reload.mjs";
import { registerTagHooks, tagExistingWorld, blessSelected } from "./module/tags.mjs";
import { registerExpeditionSettings, importExpeditionJournals, updateExpeditionPages, startExpedition, openMineMap } from "./module/expeditions.mjs";
import { registerArtSettings, migrateArtIfNeeded, applyTokenArt } from "./module/art.mjs";
import { Muster, Warband, registerWarbandSettings } from "./module/warband.mjs";
import { TownDay, Town, registerTownSettings } from "./module/town.mjs";
import { DefencePalette, Defences, registerDefenceHooks } from "./module/defences.mjs";
import { attuneSelected, attune, registerPathSocket } from "./module/paths.mjs";
import { registerRulesWording, updateRulesWording } from "./module/rules-wording.mjs";
import { registerMarkHooks, registerMarkSocket, registerPathWording, updatePathWording } from "./module/marks.mjs";
import { TableCompanion, registerTableHooks, GM_TABLE_SCENE } from "./module/table.mjs";
import { registerNameSettings, showAllTokenNames } from "./module/names.mjs";
import { newVillager, placeGmMacros, offerGmMacros, setupGmHotbar } from "./module/gm-macros.mjs";
import { Ballad, BalladSheet, registerBalladHooks } from "./module/ballad.mjs";
import { campaignButton, CampaignGuide, beginAdventure, resetAdventure, registerCampaignSettings, registerCampaignSocket } from "./module/campaign.mjs";
import { lootTheFallen, giveForbidden, registerLootSocket } from "./module/loot.mjs";
import { Ledger, registerLedgerSettings, registerLedgerHooks, ledgerNote } from "./module/ledger.mjs";

const MAP = "systems/harrowmere/assets/harrowmere-map.webp";
const MAP_GM = "systems/harrowmere/assets/harrowmere-map-gm.webp";
const BATTLE_MAP = "systems/harrowmere/assets/harrowmere-battle.webp";
export const BATTLE_SCENE = "Harrowmere battle map";

Hooks.once("init", () => {
  console.log("Harrowmere | Holding the line");
  CONFIG.HM = HM;

  CONFIG.Actor.documentClass = HarrowmereActor;
  CONFIG.Actor.dataModels = { villager: models.VillagerData, npc: models.NpcData };
  CONFIG.Item.dataModels = {
    weapon: models.WeaponData, armour: models.ArmourData, specialty: models.SpecialtyData,
    gift: models.GiftData, gear: models.GearData, trait: models.TraitData
  };
  CONFIG.Actor.trackableAttributes = {
    villager: { bar: ["wounds", "power"], value: ["grit", "standing", "suspicion", "marks"] },
    npc: { bar: ["wounds"], value: ["attack"] }
  };
  CONFIG.statusEffects = HM.statusEffects;
  CONFIG.Combat.initiative = { formula: "@init", decimals: 1 };

  const DSC = foundry.applications.apps.DocumentSheetConfig;
  DSC.registerSheet(Actor, HM.id, VillagerSheet, { types: ["villager"], makeDefault: true, label: "Harrowmere villager" });
  DSC.registerSheet(Actor, HM.id, NpcSheet, { types: ["npc"], makeDefault: true, label: "Harrowmere enemy or NPC" });
  DSC.registerSheet(Item, HM.id, HarrowmereItemSheet, { makeDefault: true, label: "Harrowmere item" });

  Handlebars.registerHelper("hmEq", (a, b) => a === b);
  Handlebars.registerHelper("hmNe", (a, b) => a !== b);

  registerSiegeSettings();
  registerLedgerSettings();
  registerWarbandSettings();
  registerMoneyWording();
  registerReloadWording();
  registerPathWording();
  registerRulesWording();
  registerTagHooks();
  registerExpeditionSettings();
  registerArtSettings();
  registerDefenceHooks();
  registerTownSettings();
  registerCampaignSettings();
  registerBalladHooks();
  registerTableHooks();
  registerNameSettings();
  game.settings.register(HM.id, "gmTableScene", { scope: "world", config: false, type: Boolean, default: false });
  game.settings.register(HM.id, "battleMap", { scope: "world", config: false, type: Boolean, default: false });
  registerChatListeners();
  registerLedgerHooks();
  registerMarkHooks();
  registerHotbar();
  game.settings.register(HM.id, "setupDone", { scope: "world", config: false, type: Boolean, default: false });

  game.keybindings.register(HM.id, "siegeBoard", {
    name: "Open the siege board",
    editable: [{ key: "KeyB", modifiers: ["Shift"] }],
    onDown: () => { SiegeBoard.open(); return true; }
  });
  game.keybindings.register(HM.id, "areaHit", {
    name: "Hit every selected token at once",
    editable: [{ key: "KeyH", modifiers: ["Shift"] }],
    onDown: () => { areaHit(); return true; }
  });

  game.harrowmere = { HM, rollCheck, applyHit, siege: Siege, SiegeBoard, openSiegeBoard: () => SiegeBoard.open(), setupWorld,
    spawnWave, deployMuster, areaHit, rollItemMacro, seatWarboss, ledgerNote, openLedger: () => Ledger.open(), applyTokenArt,
    startExpedition, openMineMap, warband: Warband, openMuster: () => Muster.open(), attuneSelected, attune, openDefences: () => DefencePalette.open(), defences: Defences, town: Town, openTown: id => TownDay.open(id), lootTheFallen, giveForbidden, blessSelected, campaign: campaignButton, openCampaign: () => CampaignGuide.open(), beginAdventure, resetAdventure, ballad: Ballad, openBallad: () => BalladSheet.open(), newVillager, placeGmMacros, offerGmMacros, openTable: () => TableCompanion.open() };

  foundry.applications.handlebars.loadTemplates([
    "systems/harrowmere/templates/ladder.hbs",
    "systems/harrowmere/templates/clock.hbs",
    "systems/harrowmere/templates/ledger.hbs"
  ]);
});

Hooks.once("ready", async () => {
  registerSocket();
  registerPathSocket();
  registerLootSocket();
  registerCampaignSocket();
  registerMarkSocket();
  await keepOldDefaultSiege();
  migrateArtIfNeeded();
  // Worlds set up before the battle map existed get it once, next to their old scene.
  if (game.user.isGM && game.users.activeGM?.id === game.user.id && game.settings.get(HM.id, "setupDone") && !game.settings.get(HM.id, "battleMap")) {
    await createBattleScene({ quiet: false });
    await game.settings.set(HM.id, "battleMap", true);
  }
  // Worlds set up before the GM table map existed get it once.
  if (game.user.isGM && game.users.activeGM?.id === game.user.id && game.settings.get(HM.id, "setupDone") && !game.settings.get(HM.id, "gmTableScene")) {
    await createGmTableScene({ quiet: false });
    await game.settings.set(HM.id, "gmTableScene", true);
  }
  if (game.user.isGM && !game.settings.get(HM.id, "setupDone")) {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Welcome to Harrowmere" },
      content: `<p>Set up this world for <b>Hold the Line at Harrowmere</b>?</p>
        <p>This imports the player rules and the GM guide as journals, and creates the map scene.
        The villagers, enemies, gifts and armoury stay in the compendiums, ready to drag out.</p>
        <p>You can do it later from the siege board (the rook icon in the token controls, or Shift+B).</p>`,
      rejectClose: false
    });
    await game.settings.set(HM.id, "setupDone", true);
    if (ok) await setupWorld();
  }
  await updateMoneyWording();
  await updateReloadWording();
  await updatePathWording();
  await updateRulesWording();
  await setupGmHotbar();
  await showAllTokenNames();
  await tagExistingWorld();
  await importExpeditionJournals();
  await updateExpeditionPages();
});

/* Siege board buttons: token controls and the Actors sidebar. */
Hooks.on("getSceneControlButtons", controls => {
  const tool = {
    name: "hmSiege", title: "Siege board", icon: "fa-solid fa-chess-rook", button: true, visible: true, order: 99,
    onChange: () => SiegeBoard.open(), onClick: () => SiegeBoard.open()
  };
  const townTool = {
    name: "hmTown", title: "Harrowmere by day: the market and the day's plans", icon: "fa-solid fa-sun", button: true,
    visible: true, order: 102, onChange: () => TownDay.open(), onClick: () => TownDay.open()
  };
  const defTool = {
    name: "hmDefences", title: "Build defences (wooden blocks, carts, stakes)", icon: "fa-solid fa-hammer", button: true,
    visible: true, order: 101, onChange: () => DefencePalette.open(), onClick: () => DefencePalette.open()
  };
  const attuneTool = {
    name: "hmAttune", title: "Attune the selected villager to a path", icon: "fa-solid fa-book-skull", button: true,
    visible: game.user.isGM, order: 100, onChange: () => attuneSelected(), onClick: () => attuneSelected()
  };
  const balladTool = {
    name: "hmBallad", title: "The Ballad of Harrowmere: the song sheet", icon: "fa-solid fa-music", button: true,
    visible: true, order: 105, onChange: () => BalladSheet.open(), onClick: () => BalladSheet.open()
  };
  const tableTool = {
    name: "hmTable", title: "Table companion: would this hit hurt it, and what does it carry?", icon: "fa-solid fa-magnifying-glass", button: true,
    visible: game.user.isGM, order: 106, onChange: () => TableCompanion.open(), onClick: () => TableCompanion.open()
  };
  const campTool = {
    name: "hmCampaign", title: "The campaign: begin the adventure, follow it scene by scene, or reset it", icon: "fa-solid fa-book-open", button: true,
    visible: game.user.isGM, order: 99, onChange: () => campaignButton(), onClick: () => campaignButton()
  };
  const lootTool = {
    name: "hmLoot", title: "Loot the fallen (selected enemies, or everyone Down or worse)", icon: "fa-solid fa-sack-dollar", button: true,
    visible: game.user.isGM, order: 103, onChange: () => lootTheFallen(), onClick: () => lootTheFallen()
  };
  const forbidTool = {
    name: "hmForbidden", title: "Give a villager a forbidden thing, in secret", icon: "fa-solid fa-hand-holding", button: true,
    visible: game.user.isGM, order: 104, onChange: () => giveForbidden(), onClick: () => giveForbidden()
  };
  try {
    if (Array.isArray(controls)) controls.find(c => c.name === "token")?.tools.push(tool, attuneTool, defTool, townTool, lootTool, forbidTool, campTool, balladTool, tableTool);
    else {
      const t = controls.tokens ?? controls.token;
      if (t?.tools) { t.tools.hmSiege = tool; t.tools.hmAttune = attuneTool; t.tools.hmDefences = defTool; t.tools.hmTown = townTool; t.tools.hmLoot = lootTool; t.tools.hmForbidden = forbidTool; t.tools.hmCampaign = campTool; t.tools.hmBallad = balladTool; t.tools.hmTable = tableTool; }
    }
  } catch (err) { console.warn("Harrowmere | could not add the siege board button", err); }
});

Hooks.on("renderActorDirectory", (app, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector(".hm-open-siege")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "hm-open-siege";
  btn.innerHTML = `<i class="fa-solid fa-chess-rook"></i> Siege board`;
  btn.addEventListener("click", () => SiegeBoard.open());
  const where = root.querySelector(".header-actions") ?? root.querySelector(".directory-header") ?? root;
  where.append(btn);
  if (Warband.canCommand() && game.settings.get(HM.id, "warbossUser")) {
    const m = document.createElement("button");
    m.type = "button";
    m.className = "hm-open-siege hm-open-muster";
    m.innerHTML = `<i class="fa-solid fa-skull"></i> Gutrakk's muster`;
    m.addEventListener("click", () => Muster.open());
    where.append(m);
  }
});

/* -------------------------------------------- */
/*  World setup                                 */
/* -------------------------------------------- */

async function setupWorld() {
  if (!game.user.isGM) return;
  const n = ui.notifications.info("Setting up Harrowmere…");
  for (const [pack, folder] of [["harrowmere.rules", "Harrowmere: player rules"], ["harrowmere.gm-guide", "Harrowmere: GM guide"]]) {
    const p = game.packs.get(pack);
    if (!p) continue;
    if (game.folders.find(f => f.type === "JournalEntry" && f.name === folder)) continue;
    try { await p.importAll({ folderName: folder, keepId: true }); }
    catch (err) {
      console.warn("Harrowmere | import with ids failed, retrying", err);
      try { await p.importAll({ folderName: folder }); } catch (e) { console.error(e); }
    }
  }
  // Players can read the player rules.
  const rules = game.folders.find(f => f.type === "JournalEntry" && f.name === "Harrowmere: player rules");
  if (rules) {
    const updates = rules.contents.map(j => ({ _id: j.id, "ownership.default": CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }));
    if (updates.length) await JournalEntry.updateDocuments(updates);
  }
  await createMapScene();
  await createBattleScene();
  await game.settings.set(HM.id, "battleMap", true);
  await createGmTableScene();
  await game.settings.set(HM.id, "gmTableScene", true);
  ui.notifications.info("Harrowmere is ready. Open the siege board from the rook icon, or press Shift+B.");
}

/**
 * The street-level battle map: the town at 5 ft squares (40 px). Its picture covers the overview plan from
 * (170, 110) to (770, 680) in that plan's 1000 x 760 units, which the wave spawner reads from the "frame" flag.
 */
async function createBattleScene({ quiet = true } = {}) {
  if (game.scenes.getName(BATTLE_SCENE)) return;
  const frame = { x0: 170, y0: 110, k: 6400 / 600,
    spots: { N: [466, 146], S: [418, 538], R: [708, 432], Q: [470, 350], C: [400, 262], F: [600, 160] } };
  const scene = await createScene({ name: BATTLE_SCENE, width: 6400, height: 6080, padding: 0.02, backgroundColor: "#8c9a57",
    grid: { type: 1, size: 40, distance: 5, units: "ft" }, flags: { harrowmere: { frame } } }, BATTLE_MAP);
  if (scene && !quiet) ui.notifications.info(`Added the scene "${BATTLE_SCENE}": the town at 5 ft squares. Your old Harrowmere scene is untouched.`);
}

/** The GM's own copy of the town plan, with the secrets on it, for in-person games. Players can't open it. */
async function createGmTableScene({ quiet = true } = {}) {
  if (game.scenes.getName(GM_TABLE_SCENE)) return;
  const scene = await createScene({ name: GM_TABLE_SCENE, navName: "GM table", width: 3000, height: 2280, padding: 0.05, backgroundColor: "#f4efe4",
    grid: { type: 0 }, navigation: true, ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE }, flags: { harrowmere: { gmTable: true } } }, MAP_GM);
  if (scene && !quiet) ui.notifications.info(`Added the scene "${GM_TABLE_SCENE}" for in-person games: only you can see it. Viewing it opens the table companion.`);
}

/** Make a scene with a background picture, whichever way this Foundry version stores it. */
async function createScene(base, src) {
  let scene = null;
  const attempts = [];
  if ((game.release?.generation ?? 13) >= 14) attempts.push({ ...base, levels: [{ name: base.name, background: { src } }] });
  attempts.push({ ...base, background: { src } });
  for (const data of attempts) {
    try { scene = await Scene.create(data); if (scene) break; }
    catch (err) { console.warn("Harrowmere | scene create attempt failed", err); }
  }
  if (!scene) { ui.notifications.warn(`Couldn't create the scene ${base.name}. Make one by hand with the background ${src}`); return null; }
  const got = scene.background?.src ?? scene.levels?.contents?.[0]?.background?.src ?? scene.initialLevel?.background?.src;
  if (!got) {
    try {
      const lvl = scene.initialLevel ?? scene.levels?.contents?.[0];
      if (lvl) await lvl.update({ "background.src": src }); else await scene.update({ "background.src": src });
    } catch (err) { console.warn(err); }
  }
  try { await scene.update({ tokenVision: false }); } catch (e) { /* newer versions keep vision elsewhere */ }
  try { const t = await scene.createThumbnail(); if (t?.thumb) await scene.update({ thumb: t.thumb }); } catch (e) { /* not important */ }
  return scene;
}

async function createMapScene() {
  if (game.scenes.getName("Harrowmere")) return;
  const base = { name: "Harrowmere", width: 3000, height: 2280, padding: 0.05, backgroundColor: "#f4efe4", grid: { type: 0 } };
  let scene = null;
  const attempts = [];
  if ((game.release?.generation ?? 13) >= 14) attempts.push({ ...base, levels: [{ name: "Harrowmere", background: { src: MAP } }] });
  attempts.push({ ...base, background: { src: MAP } });
  for (const data of attempts) {
    try { scene = await Scene.create(data); if (scene) break; }
    catch (err) { console.warn("Harrowmere | scene create attempt failed", err); }
  }
  if (!scene) return ui.notifications.warn(`Couldn't create the map scene. Make one by hand with the background ${MAP}`);
  // Make sure the picture stuck, whichever way this version stores it.
  const src = scene.background?.src ?? scene.levels?.contents?.[0]?.background?.src ?? scene.initialLevel?.background?.src;
  if (!src) {
    try {
      const lvl = scene.initialLevel ?? scene.levels?.contents?.[0];
      if (lvl) await lvl.update({ "background.src": MAP });
      else await scene.update({ "background.src": MAP });
    } catch (err) {
      console.warn(err);
      ui.notifications.warn(`Set the Harrowmere scene's background to ${MAP} in its settings.`);
    }
  }
  try { await scene.update({ tokenVision: false }); } catch (e) { /* newer versions keep vision elsewhere */ }
  try { const t = await scene.createThumbnail(); if (t?.thumb) await scene.update({ thumb: t.thumb }); } catch (e) { /* not important */ }
}
