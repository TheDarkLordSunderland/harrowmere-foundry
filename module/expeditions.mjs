import { HM } from "./config.mjs";
import { Siege } from "./siege.mjs";
import { worldActorFor } from "./tools.mjs";

/*
 * Daylight expeditions: a trip outside the barricade in the day phase to bring back Stores.
 * The trip lives on the siege board data as `expedition`, so every player sees the sun, the noise and the load.
 */

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const DialogV2 = () => foundry.applications.api.DialogV2;
const MINE_MAP = "systems/harrowmere/assets/old-delve.webp";
const SUN = 6, NOISE = 3, STORES_MAX = 10;

/** `trouble` is one entry per squad that goes; `leader` joins when two or more go. */
export const SITES = {
  delve: { name: "The Old Delve", road: 1, loads: 4, kind: "powder", dry: true,
    trouble: ["Gnawkin swarm", "Gnawkin swarm", "Gnawkin swarm"], leader: ["Gnawkin overseer"], three: ["Gas-throwers"],
    noise: ["The brood-mother"], noiseText: "The brood-mother comes up out of the dark." },
  barn: { name: "Reapers' Barn", road: 1, loads: 2, kind: "food",
    trouble: ["Wolves, pack", "Wolves, pack", "Wolves, pack"],
    noise: ["Horned hounds, pack"], noiseText: "A pack of horned hounds has been following the wolves." },
  camp: { name: "The raiders' camp", road: 1, loads: 3, kind: "mixed",
    trouble: ["Snivs, mob", "Grenn mob", "Biter pack"], leader: ["Grenn nob"],
    noise: ["Grenn mob"], noiseText: "A second Grenn mob comes back from the woods, delighted." },
  burners: { name: "The charcoal burners", road: 1, loads: 2, kind: "powder",
    trouble: ["Rebel band", "Rebel band", "Rebel band"], leader: ["Mags Thorley, rebel captain"],
    noise: ["Hornkin skirmishers"], noiseText: "Hornkin skirmishers, drawn by the voices. The rebels will fight beside the villagers." },
  barge: { name: "The Patient Margit", road: 2, loads: 3, kind: "powder",
    trouble: ["Risen dead, mob", "Risen dead, mob", "Risen dead, mob"],
    noise: ["Her get"], noiseText: "One of the Countess's get wakes up in the bilge. It can't leave the hold." },
  wagon: { name: "The strangers' wagon", road: 2, loads: 3, kind: "powder",
    trouble: [], noise: [], noiseText: "", fates: true }
};

/** What became of the Ostrel at the strangers' wagon: a d6, where 6 is two of the others at once. */
export const FATES = {
  1: { name: "Alive, and open for business", sign: "Fresh horse dung. Someone is playing a mouth organ, badly.",
    trouble: ["Ostrel bandits, four", "Ostrel bandits, four", "Ostrel bandits, four"], leader: ["Sabine Kael, Brask's lieutenant"],
    noise: ["Ostrel dragoons, four"], noiseText: "Four Ostrel dragoons, sent to bring the deserters back. They shoot at everyone.", cartridges: 36,
    note: "Fight or barter: six cartridges for 1s, a powder load for 5s, or 1 Stores of food for 24 cartridges or 2 powder loads." },
  2: { name: "Turned", sign: "Nine hats on nine sticks, all facing you.",
    trouble: ["The Marked", "The Marked", "The Marked"],
    noise: ["Lesser thing"], noiseText: "A lesser thing climbs out of the campfire.", cartridges: 24, hexed: true,
    note: "The cartridges are hexed: a gun loaded with them counts as a Cursed weapon (tick Cursed on it). One damage step harder, and on a natural 20 the shooter gains a Mark. One Lantern rite cleans the lot." },
  3: { name: "Robbed from below", sign: "The wagon has sunk to its axles.",
    trouble: ["Gnawkin swarm", "Gnawkin swarm", "Gnawkin swarm"], leader: ["Glass-gunners, pair"],
    noise: ["Gnawkin overseer", "Gnawkin swarm"], noiseText: "An overseer and another swarm come up under the wheels.", cartridges: 36,
    note: "The Gnawkin carry off 6 cartridges each round of the fight. In daylight their Attack is -2." },
  4: { name: "Hers now", sign: "No birds. The canvas has been sewn shut from the inside.",
    trouble: ["Ostrel bandits, four", "Ostrel bandits, four", "Ostrel bandits, four"], always: ["Her get"],
    noise: [], noiseText: "Cloud covers the sun, and her get comes out of the wagon for one round.", cartridges: 36,
    note: "The bandits are charmed and don't break. Her get stays in the covered wagon. Rip the canvas off (Strength) and the sun drops it, and the bandits wake up." },
  5: { name: "Slaughtered", sign: "A boot, standing upright in the road. It isn't empty.",
    trouble: [], noise: ["The flesh-wrought hound"], noiseText: "The flesh-wrought hound, left behind to see who comes.", cartridges: 48,
    note: "Nobody is here to fight. Sabine Kael is alive under the wagon, and there's a lever rifle as well as the six-gun." }
};

/** A site as it stands on this trip. For the wagon, that depends on the fate; a second fate arrives when Noise fills. */
export function siteFor(exp) {
  const site = SITES[exp.site];
  if (!site?.fates) return site;
  const fate = FATES[exp.fate] ?? FATES[1], second = FATES[exp.fate2];
  const merged = { ...site, ...fate, name: site.name };
  if (second) {
    merged.noise = who(second, 1);
    merged.noiseText = `${second.name}: ${who(second, 1).join(" and ") || second.noiseText}. The two sides fight each other as well.`;
    if (!merged.noise.length) merged.noise = second.noise;
  }
  return merged;
}

/** Everyone a place holds for this many squads. */
function who(s, squads) {
  const out = [...s.trouble.slice(0, squads), ...(s.always ?? [])];
  if (squads >= 2 && s.leader) out.push(...s.leader);
  if (squads >= 3 && s.three) out.push(...s.three);
  return out;
}

/** Who is waiting on this trip. Takes the expedition as it is saved on the siege board. */
export function troubleFor(exp) {
  const s = siteFor(exp);
  return s ? who(s, exp.squads) : [];
}

/** Two different fates for a 6, one for anything else. `roll` gives a number from 1 to 6. */
export async function settleFate(first, roll) {
  if (first !== 6) return { fate: first, fate2: null };
  const pick = async not => { let n; do n = await roll(); while (n === 6 || n === not); return n; };
  const fate = await pick();
  return { fate, fate2: await pick(fate) };
}

/** What coming home does: the walk back, the loads into Stores, and what doesn't fit. */
export function homecoming(exp, stores) {
  const site = SITES[exp.site];
  const sun = exp.sun + site.road;
  const kegs = site.kind === "powder" ? Math.min(exp.kegs ?? 0, exp.loads) : 0;
  const toStores = exp.loads - kegs;
  const after = Math.min(STORES_MAX, stores + toStores);
  return { sun, dark: sun > SUN, kegs, after, spare: stores + toStores - after };
}

const say = content => ChatMessage.create({ speaker: { alias: "Harrowmere" }, content: `<div class="hm-roll">${content}</div>` });
const tellGM = content => ChatMessage.create({ speaker: { alias: "Expedition" }, whisper: ChatMessage.getWhisperRecipients("GM"), content: `<div class="hm-roll">${content}</div>` });

/** Data for the panel on the siege board. */
export function expeditionContext(siege) {
  const e = siege.expedition;
  const site = e && SITES[e.site];
  if (!site) return null;
  const cells = (n, v) => Array.from({ length: n }, (_, i) => ({ i: i + 1, on: i < v }));
  return {
    name: site.name, left: site.loads - e.taken, kind: site.kind, loads: e.loads, carry: e.carry, isMine: e.site === "delve",
    sun: cells(SUN, e.sun), dark: e.sun > SUN, noise: cells(NOISE, e.noise), load: cells(e.carry, e.loads),
    road: site.road === 1 ? "near" : "far"
  };
}

/* -------------------------------------------- */

export async function startExpedition() {
  if (!game.user.isGM) return;
  const s = Siege.get();
  if (s.expedition) return ui.notifications.warn("An expedition is already out. Bring it home first.");
  if (s.phase % 2 === 1) ui.notifications.info("It's night on the siege board. Expeditions leave in the day phase.");
  const done = s.sitesDone ?? [];
  const opts = Object.entries(SITES).map(([k, v]) => `<option value="${k}" ${done.includes(k) ? "disabled" : ""}>${esc(v.name)} (${v.road === 1 ? "near" : "far"}, ${v.loads} ${v.kind})${done.includes(k) ? ": already visited" : ""}</option>`).join("");
  const res = await DialogV2().wait({
    window: { title: "Daylight expedition" },
    position: { width: 460 },
    content: `<div class="hm-dialog">
      <div class="form-group"><label>Where to</label><div class="form-fields"><select name="site">${opts}</select></div></div>
      <div class="form-group"><label>What became of the Ostrel</label><div class="form-fields"><select name="fate"><option value="0">Roll a d6 in secret</option>${Object.entries(FATES).map(([k, f]) => `<option value="${k}">${k}: ${esc(f.name)}</option>`).join("")}<option value="6">6: two at once</option></select></div><p class="hint">Only for the strangers' wagon. The answer is whispered to you.</p></div>
      <div class="form-group"><label>Squads going</label><div class="form-fields"><input type="number" name="squads" value="1" min="1" max="3"></div><p class="hint">A squad that goes can't build a defence work, rest or do a ritual today.</p></div>
      <div class="form-group"><label>The ox-cart</label><div class="form-fields"><input type="checkbox" name="cart"></div><p class="hint">Carries 4 loads. Needs a road and can't sneak. A boat does the same job on the river.</p></div>
      <div class="form-group"><label>Mules</label><div class="form-fields"><input type="number" name="mules" value="0" min="0" max="6"></div></div>
      <div class="form-group"><label>A band comes too</label><div class="form-fields"><input type="checkbox" name="band"></div></div></div>`,
    rejectClose: false,
    buttons: [{ action: "go", label: "Open the gate", icon: "fa-solid fa-sun", default: true, callback: (e, b) => {
      const f = b.form.elements, n = k => Math.max(0, Math.floor(Number(f.namedItem(k).value) || 0));
      return { site: f.namedItem("site").value, fate: n("fate"), squads: Math.min(3, Math.max(1, n("squads"))), cart: f.namedItem("cart").checked, mules: n("mules"), band: f.namedItem("band").checked };
    } }, { action: "cancel", label: "Cancel" }]
  });
  if (!res || typeof res !== "object" || !SITES[res.site]) return;
  const site = SITES[res.site];
  const d6 = async () => (await new Roll("1d6").evaluate({ allowInteractive: false })).total;
  const fate = site.fates ? await settleFate(res.fate || await d6(), d6) : {};
  const now = Siege.get();
  now.expedition = {
    site: res.site, ...fate, squads: res.squads, cart: res.cart, sun: site.road, noise: 0, loads: 0, taken: 0, kegs: 0,
    carry: res.squads + res.mules + (res.cart ? 4 : 0) + (res.band ? 1 : 0)
  };
  await Siege.set(now);
  await say(`<header><h3>Beyond the barricade</h3></header><p>${res.squads} squad${res.squads === 1 ? "" : "s"} set${res.squads === 1 ? "s" : ""} out for <b>${esc(site.name)}</b>. They can carry ${now.expedition.carry} load${now.expedition.carry === 1 ? "" : "s"}.</p>
    <p>${res.cart ? "The cart is loud, so there's no sneaking up." : "One scout rolls <b>Dexterity</b>, or <b>Wisdom</b> to track. Success: they arrive unseen. Fail: Noise +1."}</p>`);
  if (site.fates) {
    const f = FATES[fate.fate], f2 = FATES[fate.fate2];
    await tellGM(`<p><b>What became of the Ostrel: ${esc(f.name)}</b>${f2 ? `, and <b>${esc(f2.name)}</b> arrives when Noise reaches 3` : ""}.</p>
      <p><b>The sign, if the scout succeeds:</b> ${esc(f.sign)}${f2 ? ` ${esc(f2.sign)}` : ""}</p><p>${esc(f.note)}</p><p><b>Cartridges:</b> ${f.cartridges}${f.hexed ? ", all hexed" : ""}.</p>`);
  }
}

/** Move the sun, the noise or the load. */
export async function changeExpedition(key, delta) {
  if (!game.user.isGM) return;
  const s = Siege.get(), e = s.expedition;
  if (!e) return;
  const site = siteFor(e);
  if (key === "sun") e.sun = Math.max(0, Math.min(SUN + 1, e.sun + delta));
  else if (key === "loads") {
    if (delta > 0) {
      if (e.loads >= e.carry) return ui.notifications.warn("They can't carry any more.");
      if (e.taken >= site.loads) return ui.notifications.warn("There's nothing left to take here.");
      e.loads += 1; e.taken += 1;
    } else {
      if (e.loads <= 0) return;
      e.loads -= 1; // Dropped or burned: it doesn't go back on the pile.
    }
  } else if (key === "undoLoad") {
    if (e.loads <= 0) return;
    e.loads -= 1; e.taken = Math.max(0, e.taken - 1);
  } else if (key === "noise") {
    e.noise = Math.max(0, e.noise + delta);
    if (e.noise >= NOISE) {
      e.noise = 0;
      await Siege.set(s);
      await say(`<p><b>Something heard you.</b></p>`);
      return tellGM(`<p><b>Noise reached 3.</b> ${esc(site.noiseText)}</p>${site.noise.length ? `<p>Use "Place the trouble" on the siege board to put it on the map.</p>` : ""}`);
    }
  } else return;
  await Siege.set(s);
  if (key === "sun" && delta > 0 && e.sun === SUN + 1) await say("<p><b>The sun is down</b>, and they're still outside.</p>");
}

/** Bring them home: loads into Stores. */
export async function endExpedition() {
  if (!game.user.isGM) return;
  const s = Siege.get(), e = s.expedition;
  if (!e) return;
  const site = SITES[e.site];
  const res = await DialogV2().wait({
    window: { title: "Bring them home" },
    content: `<div class="hm-dialog"><p>The road home takes ${site.road} box${site.road === 1 ? "" : "es"} of sun. They have <b>${e.loads}</b> load${e.loads === 1 ? "" : "s"}. Stores now: <b>${s.stores}</b>.</p>
      ${site.fates ? `<div class="form-group"><label>Ostrel cartridges found</label><div class="form-fields"><input type="number" name="cartridges" value="${FATES[e.fate]?.cartridges ?? 0}" min="0"></div><p class="hint">They don't take up a load. Change this if they bartered for fewer, or the Gnawkin got away with some.</p></div>` : ""}
      ${site.kind === "powder" ? `<div class="form-group"><label>Loads kept as powder kegs</label><div class="form-fields"><input type="number" name="kegs" value="0" min="0" max="${e.loads}"></div><p class="hint">A keg is D2K over a large area. It doesn't add to Stores.</p></div>` : ""}</div>`,
    rejectClose: false,
    buttons: [{ action: "home", label: "Home", icon: "fa-solid fa-house", default: true, callback: (ev, b) => {
      const n = k => Math.max(0, Math.floor(Number(b.form.elements.namedItem(k)?.value) || 0));
      return { kegs: n("kegs"), cartridges: n("cartridges") };
    } },
      { action: "cancel", label: "Not yet" }]
  });
  if (!res || typeof res !== "object") return;
  const now = Siege.get();
  if (!now.expedition) return;
  const before = Number(now.stores) || 0;
  const h = homecoming({ ...now.expedition, kegs: res.kegs }, before);
  now.stores = h.after;
  now.sitesDone = [...new Set([...(now.sitesDone ?? []), now.expedition.site])];
  now.expedition = null;
  await Siege.set(now);
  await say(`<header><h3>Home from ${esc(site.name)}</h3></header><p>Stores ${before} → <b>${h.after}</b>.${h.kegs ? ` Kept back: ${h.kegs} powder keg${h.kegs === 1 ? "" : "s"}.` : ""}</p>
    ${res.cartridges ? `<p>They found <b>${res.cartridges} Ostrel cartridges</b>. Share them out, and add them to your sheets from the Armoury.</p>` : ""}
    ${h.spare ? `<p>${h.spare} load${h.spare === 1 ? "" : "s"} won't fit: spend ${h.spare === 1 ? "it" : "them"} on today's defence works.</p>` : ""}
    ${h.after > before || h.kegs || res.cartridges ? "<p>Everyone who went counts a deed for the town.</p>" : ""}`);
  if (h.dark) await tellGM("<p><b>They're caught by the dark.</b> The squads outside meet the first mob of tonight's first wave on the road, and start the night outside the gate.</p>");
}

/* -------------------------------------------- */
/*  Tokens and the mine map                     */
/* -------------------------------------------- */

/** Spots on the 2000 x 2700 mine map. */
const MINE_SPOTS = { trouble: { x: 1010, y: 1500 }, noise: { x: 1010, y: 1180 }, nest: { x: 1130, y: 540 }, mouth: { x: 1000, y: 2380 } };

export async function placeTrouble() {
  if (!game.user.isGM) return;
  const e = Siege.get().expedition;
  if (!e) return;
  if (!canvas.scene) return ui.notifications.warn("Open a scene first.");
  const site = siteFor(e);
  const list = a => a.map(esc).join(", ") || "nobody";
  const choices = [["trouble", "First fight", troubleFor(e)]];
  if (e.site === "delve") choices.push(["mouth", "Diggers at the mouth", ["Diggers"]], ["nest", "The nest", ["The brood-mother", ...Array(Math.max(0, e.squads - 1)).fill("Gnawkin swarm")]]);
  choices.push(["noise", "Noise reached 3", site.noise]);
  if (!choices.some(c => c[2].length)) return ui.notifications.info("There's nobody here to place.");
  const res = await DialogV2().wait({
    window: { title: `Trouble at ${site.name}` },
    position: { width: 460 },
    content: `<div class="hm-dialog">${choices.map(([k, label, units], i) => `<label class="hm-choice"><input type="radio" name="what" value="${k}" ${i ? "" : "checked"}> <b>${label}:</b> ${list(units)}</label>`).join("")}
      <div class="form-group"><label>Start hidden</label><div class="form-fields"><input type="checkbox" name="hidden" checked></div></div>
      <p class="hint">On the mine map they land in the right chamber. On any other scene they land in the middle of your view.</p></div>`,
    rejectClose: false,
    buttons: [{ action: "go", label: "Place them", icon: "fa-solid fa-skull", default: true, callback: (ev, b) => ({ what: b.form.elements.namedItem("what").value, hidden: b.form.elements.namedItem("hidden").checked }) },
      { action: "cancel", label: "Cancel" }]
  });
  if (!res || typeof res !== "object") return;
  const units = choices.find(c => c[0] === res.what)?.[2] ?? [];
  const d = canvas.dimensions;
  const onMine = canvas.scene.getFlag(HM.id, "oldDelve");
  const spot = onMine ? MINE_SPOTS[res.what] : null;
  const cx = spot ? d.sceneX + spot.x * d.sceneWidth / 2000 : canvas.stage.pivot.x;
  const cy = spot ? d.sceneY + spot.y * d.sceneHeight / 2700 : canvas.stage.pivot.y;
  const tokens = [], missing = [];
  for (const [i, name] of units.entries()) {
    const actor = await worldActorFor(name);
    if (!actor) { missing.push(name); continue; }
    const ang = i * 2.4, rad = i ? 75 * Math.sqrt(i) : 0;
    const td = await actor.getTokenDocument({ x: Math.round(cx + Math.cos(ang) * rad - d.size / 2), y: Math.round(cy + Math.sin(ang) * rad - d.size / 2), hidden: res.hidden });
    tokens.push(td.toObject());
  }
  if (tokens.length) await canvas.scene.createEmbeddedDocuments("Token", tokens);
  if (missing.length) ui.notifications.warn(`Couldn't find: ${missing.join(", ")}`);
}

/** Open the mine map, making the scene the first time. */
export async function openMineMap() {
  if (!game.user.isGM) return;
  let scene = game.scenes.find(s => s.getFlag(HM.id, "oldDelve"));
  if (!scene) {
    const base = { name: "The Old Delve", width: 2000, height: 2700, padding: 0.05, backgroundColor: "#1b1714", grid: { type: 0 }, flags: { [HM.id]: { oldDelve: true } } };
    const attempts = [];
    if ((game.release?.generation ?? 13) >= 14) attempts.push({ ...base, levels: [{ name: "The Old Delve", background: { src: MINE_MAP } }] });
    attempts.push({ ...base, background: { src: MINE_MAP } });
    for (const data of attempts) {
      try { scene = await Scene.create(data); if (scene) break; }
      catch (err) { console.warn("Harrowmere | mine map attempt failed", err); }
    }
    if (!scene) return ui.notifications.warn(`Couldn't create the mine map. Make a scene by hand with the background ${MINE_MAP}`);
    const src = scene.background?.src ?? scene.levels?.contents?.[0]?.background?.src ?? scene.initialLevel?.background?.src;
    if (!src) {
      try {
        const lvl = scene.initialLevel ?? scene.levels?.contents?.[0];
        if (lvl) await lvl.update({ "background.src": MINE_MAP });
        else await scene.update({ "background.src": MINE_MAP });
      } catch (err) {
        console.warn(err);
        ui.notifications.warn(`Set the mine scene's background to ${MINE_MAP} in its settings.`);
      }
    }
    try { await scene.update({ tokenVision: false }); } catch (err) { /* newer versions keep vision elsewhere */ }
  }
  await scene.view();
  ui.notifications.info("Only you are looking at the mine. Right-click the scene and activate it to bring the players in.");
}

/* -------------------------------------------- */
/*  Worlds set up before expeditions existed    */
/* -------------------------------------------- */

export function registerExpeditionSettings() {
  game.settings.register(HM.id, "expeditionJournals", { scope: "world", config: false, type: Boolean, default: false });
  game.settings.register(HM.id, "expeditionPages", { scope: "world", config: false, type: Number, default: 0 });
}

/** Add the two expedition journals to a world that was already set up, once. */
export async function importExpeditionJournals() {
  if (!game.user.isGM || (game.users.activeGM ?? game.user) !== game.user) return;
  if (!game.settings.get(HM.id, "setupDone") || game.settings.get(HM.id, "expeditionJournals")) return;
  try {
    for (const [pack, folderName, name, level] of [
      ["harrowmere.rules", "Harrowmere: player rules", "Harrowmere: beyond the barricade", CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER],
      ["harrowmere.gm-guide", "Harrowmere: GM guide", "GM: daylight expeditions", CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE]
    ]) {
      const folder = game.folders.find(f => f.type === "JournalEntry" && f.name === folderName);
      if (!folder || game.journal.getName(name)) continue;
      const p = game.packs.get(pack);
      const entry = (await p.getIndex()).find(e => e.name === name);
      if (!entry) continue;
      const data = (await p.getDocument(entry._id)).toObject();
      delete data._id;
      data.folder = folder.id;
      data.ownership = { default: level };
      await JournalEntry.create(data);
    }
    await game.settings.set(HM.id, "expeditionJournals", true);
  } catch (err) {
    console.warn("Harrowmere | could not add the expedition journals; will try again next time", err);
  }
}

const PAGES_VERSION = 1;
const RENAMED = { "Five more places": "Four more places", "Five more places, continued": "Four more places, continued" };

/**
 * Bring expedition journals that are already in the world up to date, once per PAGES_VERSION.
 * New pages are added. An old page is replaced only if nobody has edited it since it was imported.
 */
export async function updateExpeditionPages() {
  if (!game.user.isGM || (game.users.activeGM ?? game.user) !== game.user) return;
  if (game.settings.get(HM.id, "expeditionPages") >= PAGES_VERSION) return;
  try {
    for (const [pack, name] of [["harrowmere.rules", "Harrowmere: beyond the barricade"], ["harrowmere.gm-guide", "GM: daylight expeditions"]]) {
      const mine = game.journal.getName(name);
      const p = game.packs.get(pack);
      const entry = mine && (await p.getIndex()).find(e => e.name === name);
      if (!entry) continue;
      const fresh = (await p.getDocument(entry._id)).toObject().pages;
      const updates = [], kept = new Set();
      for (const page of mine.pages) {
        const now = RENAMED[page.name] ?? page.name;
        const source = fresh.find(f => f.name === now);
        if (!source) continue;
        kept.add(now);
        const { createdTime, modifiedTime } = page._stats ?? {};
        const untouched = createdTime && modifiedTime && modifiedTime - createdTime < 5000;
        if (untouched && source.type === "text" && (page.name !== now || page.text.content !== source.text.content)) {
          updates.push({ _id: page.id, name: now, "text.content": source.text.content });
        }
      }
      const added = fresh.filter(f => !kept.has(f.name)).map(f => { const o = { ...f }; delete o._id; return o; });
      if (updates.length) await mine.updateEmbeddedDocuments("JournalEntryPage", updates);
      if (added.length) await mine.createEmbeddedDocuments("JournalEntryPage", added);
    }
    await game.settings.set(HM.id, "expeditionPages", PAGES_VERSION);
  } catch (err) {
    console.warn("Harrowmere | could not update the expedition journals; will try again next time", err);
  }
}
