import { HM } from "./config.mjs";
import { quickStart } from "./quickstart.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const FOLDER = "Harrowmere GM tools";
const VERSION = 1;
const IMG = k => `systems/${HM.id}/assets/macros/${k}.svg`;

/** The GM's hotbar, slot 1 to 10 (10 is the 0 key). */
export const GM_MACROS = [
  { slot: 1, key: "campaign", name: "Campaign: begin or carry on", command: "game.harrowmere.campaign();" },
  { slot: 2, key: "siege", name: "Siege board", command: "game.harrowmere.openSiegeBoard();" },
  { slot: 3, key: "town", name: "Harrowmere by day (market and plans)", command: "game.harrowmere.openTown();" },
  { slot: 4, key: "ballad", name: "The Ballad song sheet", command: "game.harrowmere.openBallad();" },
  { slot: 5, key: "wave", name: "Send in a wave", command: "game.harrowmere.spawnWave();" },
  { slot: 6, key: "attune", name: "Attune the selected villager to a path", command: "game.harrowmere.attuneSelected();" },
  { slot: 7, key: "loot", name: "Loot the fallen", command: "game.harrowmere.lootTheFallen();" },
  { slot: 8, key: "forbidden", name: "Give a forbidden thing, in secret", command: "game.harrowmere.giveForbidden();" },
  { slot: 9, key: "ledger", name: "Rook's ledger", command: "game.harrowmere.openLedger();" },
  { slot: 10, key: "villager", name: "New villager", command: "game.harrowmere.newVillager();" }
];

async function macroFolder() {
  return game.folders.find(f => f.type === "Macro" && f.name === FOLDER) ?? Folder.create({ name: FOLDER, type: "Macro", color: "#7a1f12" });
}

/** Make (or bring up to date) the GM tool macros. Returns them by key. */
export async function ensureGmMacros() {
  const folder = await macroFolder();
  const out = {};
  for (const m of GM_MACROS) {
    let macro = game.macros.find(x => x.getFlag(HM.id, "gmTool") === m.key);
    const data = { name: m.name, type: "script", img: IMG(m.key), command: m.command };
    if (!macro) macro = await Macro.create({ ...data, folder: folder.id, flags: { [HM.id]: { gmTool: m.key } } });
    else if (macro.command !== m.command || macro.img !== data.img) await macro.update({ command: m.command, img: data.img });
    out[m.key] = macro;
  }
  return out;
}

const slotTaken = slot => {
  const id = game.user.hotbar?.[slot];
  return id && game.macros.get(id) ? game.macros.get(id) : null;
};

/**
 * Put the GM macros on this GM's hotbar. Never replaces a macro already in a slot unless replace is true.
 * Returns { placed, skipped }.
 */
export async function placeGmMacros({ replace = false, quiet = false } = {}) {
  if (!game.user.isGM) return ui.notifications.warn("The GM tools are for the GM.");
  const macros = await ensureGmMacros();
  const placed = [], skipped = [];
  for (const m of GM_MACROS) {
    const macro = macros[m.key];
    const there = slotTaken(m.slot);
    if (there?.id === macro.id) { placed.push(m); continue; }
    if (there && !replace) { skipped.push({ ...m, there: there.name }); continue; }
    await game.user.assignHotbarMacro(macro, m.slot);
    placed.push(m);
  }
  await game.user.setFlag(HM.id, "gmHotbar", VERSION);
  if (!quiet || skipped.length) {
    const key = s => s === 10 ? "0" : String(s);
    ChatMessage.create({
      speaker: { alias: "Harrowmere" }, whisper: [game.user.id],
      content: `<div class="hm-roll hm-card"><header><h3>Your GM hotbar</h3></header>
        <p>Press the number key, or click the slot.</p>
        <ul>${GM_MACROS.map(m => {
          const s = skipped.find(x => x.key === m.key);
          return `<li><b>${key(m.slot)}</b>: ${esc(m.name)}${s ? ` <i>(not placed: “${esc(s.there)}” is already there)</i>` : ""}</li>`;
        }).join("")}</ul>
        ${skipped.length ? `<p>Your own macros were left where they are. The missing ones are in the Macro Directory, folder “${FOLDER}”, ready to drag onto any slot. Or use <b>GM hotbar</b> on the siege board to replace them.</p>` : ""}</div>`
    });
  }
  return { placed, skipped };
}

/** The siege board button: put them on again, optionally over what's there. */
export async function offerGmMacros() {
  const taken = GM_MACROS.filter(m => { const t = slotTaken(m.slot); return t && t.getFlag(HM.id, "gmTool") !== m.key; });
  let replace = false;
  if (taken.length) {
    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: "GM hotbar" },
      content: `<p>Slots 1 to 0 get the Harrowmere GM tools. These slots already hold something of yours:</p>
        <ul>${taken.map(m => `<li><b>${m.slot === 10 ? 0 : m.slot}</b>: ${esc(slotTaken(m.slot).name)}</li>`).join("")}</ul>
        <p>Your macros are never deleted, only taken off the bar.</p>`,
      buttons: [
        { action: "keep", label: "Fill the empty slots only", default: true },
        { action: "replace", label: "Replace them" }
      ],
      rejectClose: false
    });
    if (!res) return;
    replace = res === "replace";
  }
  return placeGmMacros({ replace });
}

/** Once per GM user, on the first load of this version. */
export async function setupGmHotbar() {
  if (!game.user.isGM) return;
  if ((game.user.getFlag(HM.id, "gmHotbar") ?? 0) >= VERSION) return;
  try { await placeGmMacros(); } catch (err) { console.error("Harrowmere | GM hotbar", err); }
}

/** Slot 0: a new villager for a player, with Quick start. */
export async function newVillager() {
  if (!game.user.isGM) return ui.notifications.warn("Players make villagers from the Actors tab, or ask the GM.");
  const players = game.users.filter(u => !u.isGM);
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: "New villager" },
    position: { width: 420 },
    content: `<div class="hm-dialog">
      <div class="form-group"><label>Name</label><div class="form-fields"><input name="name" type="text" placeholder="Leave blank to roll one"></div></div>
      <div class="form-group"><label>Player</label><div class="form-fields"><select name="user">
        <option value="">Nobody yet (a spare or a recruit)</option>
        ${players.map(u => `<option value="${u.id}">${esc(u.name)}${u.character ? ` (plays ${esc(u.character.name)})` : ""}</option>`).join("")}
      </select></div></div>
      <div class="form-group"><label>Quick start</label><div class="form-fields"><input name="quick" type="checkbox" checked></div>
        <p class="hint">Rolls profession, abilities, boon, burden and gift. Leave it off to fill the sheet by hand.</p></div>
      <div class="form-group"><label>Their main character</label><div class="form-fields"><input name="main" type="checkbox" checked></div>
        <p class="hint">Makes this the player's own character (for kin who take over a dead villager's place, too).</p></div>
    </div>`,
    ok: { label: "Make the villager", callback: (event, button) => ({
      name: button.form.elements.name.value.trim(), user: button.form.elements.user.value,
      quick: button.form.elements.quick.checked, main: button.form.elements.main.checked
    }) },
    rejectClose: false
  });
  if (!res) return;
  const folder = game.folders.find(f => f.type === "Actor" && f.name === "Villagers") ?? await Folder.create({ name: "Villagers", type: "Actor", color: "#2f5560" });
  const ownership = { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE };
  if (res.user) ownership[res.user] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
  const actor = await Actor.create({
    name: res.name || "Villager", type: "villager", folder: folder.id, ownership
  });
  if (!actor) return;
  const user = game.users.get(res.user);
  if (user && res.main) await user.update({ character: actor.id });
  actor.sheet.render(true);
  if (res.quick) await quickStart(actor);
  return actor;
}
