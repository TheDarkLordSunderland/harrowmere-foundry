/**
 * Hold the Line at Harrowmere: a Foundry VTT game system.
 * Roll a d20 equal to or under the number. Pull together.
 */
import { HM } from "./module/config.mjs";
import * as models from "./module/data.mjs";
import { HarrowmereActor } from "./module/documents.mjs";
import { VillagerSheet, NpcSheet, HarrowmereItemSheet } from "./module/sheets.mjs";
import { rollCheck, applyHit, registerChatListeners, registerSocket } from "./module/rolls.mjs";
import { Siege, SiegeBoard, registerSiegeSettings } from "./module/siege.mjs";
import { spawnWave, areaHit, rollItemMacro, registerHotbar, seatWarboss } from "./module/tools.mjs";
import { registerMoneyWording, updateMoneyWording } from "./module/money.mjs";
import { registerReloadWording, updateReloadWording } from "./module/reload.mjs";
import { registerExpeditionSettings, importExpeditionJournals, startExpedition, openMineMap } from "./module/expeditions.mjs";
import { registerArtSettings, migrateArtIfNeeded, applyTokenArt } from "./module/art.mjs";
import { Muster, Warband, registerWarbandSettings } from "./module/warband.mjs";
import { attuneSelected, attune, registerPathSocket } from "./module/paths.mjs";
import { Ledger, registerLedgerSettings, registerLedgerHooks, ledgerNote } from "./module/ledger.mjs";

const MAP = "systems/harrowmere/assets/harrowmere-map.webp";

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

  registerSiegeSettings();
  registerLedgerSettings();
  registerWarbandSettings();
  registerMoneyWording();
  registerReloadWording();
  registerExpeditionSettings();
  registerArtSettings();
  registerChatListeners();
  registerLedgerHooks();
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
    spawnWave, areaHit, rollItemMacro, seatWarboss, ledgerNote, openLedger: () => Ledger.open(), applyTokenArt,
    startExpedition, openMineMap, warband: Warband, openMuster: () => Muster.open(), attuneSelected, attune };

  foundry.applications.handlebars.loadTemplates([
    "systems/harrowmere/templates/ladder.hbs",
    "systems/harrowmere/templates/clock.hbs",
    "systems/harrowmere/templates/ledger.hbs"
  ]);
});

Hooks.once("ready", async () => {
  registerSocket();
  registerPathSocket();
  migrateArtIfNeeded();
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
  await importExpeditionJournals();
});

/* Siege board buttons: token controls and the Actors sidebar. */
Hooks.on("getSceneControlButtons", controls => {
  const tool = {
    name: "hmSiege", title: "Siege board", icon: "fa-solid fa-chess-rook", button: true, visible: true, order: 99,
    onChange: () => SiegeBoard.open(), onClick: () => SiegeBoard.open()
  };
  const attuneTool = {
    name: "hmAttune", title: "Attune the selected villager to a path", icon: "fa-solid fa-book-skull", button: true,
    visible: game.user.isGM, order: 100, onChange: () => attuneSelected(), onClick: () => attuneSelected()
  };
  try {
    if (Array.isArray(controls)) controls.find(c => c.name === "token")?.tools.push(tool, attuneTool);
    else {
      const t = controls.tokens ?? controls.token;
      if (t?.tools) { t.tools.hmSiege = tool; t.tools.hmAttune = attuneTool; }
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
  ui.notifications.info("Harrowmere is ready. Open the siege board from the rook icon, or press Shift+B.");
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
