import { HM } from "./config.mjs";
import { parsePurse, formatMoney } from "./town.mjs";
import { attune } from "./paths.mjs";

/*
 * Looting the dead (GM doc, Armoury tab): after a fight, everyone who spends the lull searching
 * gets one find from the enemy's row. Wisdom margin 5+: a second find, or an odd find.
 * And forbidden things the GM hands one player in secret.
 */

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const DialogV2 = () => foundry.applications.api.DialogV2;
const pick = a => a[Math.floor(Math.random() * a.length)];

/** One find: a thing for the sheet, or coin ("d6" or "2d6" silver coins). `gm` is a catch only the GM is told. */
const f = (name, o = {}) => ({ name, ...o });

export const LOOT = {
  snivs: { name: "Snivs", catch: "Some of that powder is your own.", finds: [
    f("Stolen powder (5 shots)"), f("Knife, dagger", { pack: true }), f("A fistful of stolen rings", { coin: "1d3" }), f("A live rat in a sack"),
    f("Stolen powder (5 shots)"), f("Somebody's good boots, too small for a Snivs")] },
  grenn: { name: "Grenn", catch: "Grenn weapons are huge: -2 unless Strength 9+. Their muskets misfire on 17+.", finds: [
    f("Grenn choppa (W2K)", { weapon: { damage: "W2K", skill: "Blades", ability: "str" } }), f("Looted musket (M3K, misfires on 17+)", { weapon: { damage: "M3K", skill: "Firearms", ability: "dex", ap: true, powder: "matchlock" } }),
    f("Crude Grenn plate (armour 2, -2 to move quietly)"), f("Shiny junk: buttons and a cow-bell"), f("An officer's gorget", { coin: "1" }), f("A string of teeth, some of them human")] },
  grennBoss: { name: "Grenn nob or boss", catch: "Grenn come back for their banners.", gmCatch: "Taking a banner advances the Grenn clock 1.", finds: [
    f("Big choppa (M2K)", { weapon: { damage: "M2K", skill: "Blades", ability: "str" } }), f("A trophy banner", { gm: true }),
    f("A pouch of coin from a dozen burned farms", { coin: "1d6" }), f("A pouch of coin from a dozen burned farms", { coin: "1d6" }), f("Big choppa (M2K)", { weapon: { damage: "M2K", skill: "Blades", ability: "str" } }), f("A trophy banner", { gm: true })] },
  hornkin: { name: "Hornkin", catch: "A bone charm is +1 Suspicion if anyone finds it on you. Some still whisper at night.", finds: [
    f("A Hornkin bone charm"), f("Crude spear (W3K)", { weapon: { damage: "W3K", skill: "Polearms", ability: "str" } }), f("A good hide"),
    f("A stolen child's shoe"), f("A Hornkin bone charm"), f("Crude spear (W3K)", { weapon: { damage: "W3K", skill: "Polearms", ability: "str" } })] },
  cult: { name: "Ninefold cultists", catch: "Spending their silver or wearing the cord is +1 Suspicion. The cord marks you as one of them to other cultists.", finds: [
    f("Good boots"), f("Wheellock pistol", { pack: true }), f("Ordinary clothes that fit you"), f("Cultist silver", { coin: "1d6" }),
    f("A nine-knotted cord"), f("Silver coins with nine notches", { coin: "1d6" })] },
  gnawkin: { name: "Gnawkin", catch: "A tunnel map takes 1 off the Gnawkin clock. Carrying witchglass, or a weapon made with it, makes the Gnawkin hunt you.", finds: [
    f("Strange Gnawkin tools"), f("Poison-blade (W4M, poison)", { weapon: { damage: "W4M", skill: "Blades", ability: "str" } }), f("A grubby map of the tunnels"),
    f("Witchglass dagger", { pack: true }), f("Overseer's hook-whip", { pack: true }), f("Witchglass pistol", { pack: true }), f("Witchglass shard", { pack: true })] },
  dead: { name: "The Countess's dead", catch: "The coins are cursed: whoever spends them gains a Mark at the next new moon, unless a Lantern priest blesses them first. Most of their blades are cursed too.", finds: [
    f("An old ring"), f("A rotted sword (W4M, breaks on a 20)", { weapon: { damage: "W4M", skill: "Blades", ability: "str" } }), f("Coins from a reign no one remembers", { coin: "1d6" }),
    f("Coins from a reign no one remembers", { coin: "1d6" }), f("A burial locket with someone's hair"), f("An old ring"),
    f("Grave-cold sword", { pack: true }), f("Fang-knife", { pack: true }), f("Court rapier", { pack: true }), f("Barrow warden's sword", { pack: true })] },
  ostrel: { name: "Ostrel soldiers", catch: "Wearing Ostrel colours on the barricade is asking to get shot by your own side. Ostrel coin makes a priest notice: +1 Suspicion if spent openly.", finds: [
    f("Matchlock musket", { pack: true }), f("Breastplate and helmet", { pack: true }), f("Ostrel coin", { coin: "2d6" }),
    f("Orders in a sealed letter"), f("Ostrel cartridges", { pack: true }), f("Ostrel coin", { coin: "2d6" })] },
  thorn: { name: "The Thorn Court", catch: "Their things are beautiful and wrong. Townsfolk who see them on you get nervous: -1 Standing while you carry one openly.", finds: [
    f("A splinter-blade (W3K)", { weapon: { damage: "W3K", skill: "Blades", ability: "dex" } }), f("A barbed hook still wet"), f("A glass vial of something that moves"),
    f("A mask of fine bone"), f("A captive's tag with a villager's name on it"), f("A splinter-blade (W3K)", { weapon: { damage: "W3K", skill: "Blades", ability: "dex" } })] },
  bandits: { name: "Bandits and rebels", catch: "Some of it belongs to people in town, and they'll know it.", finds: [
    f("Hunting carbine", { pack: true }), f("A purse", { coin: "1d6" }), f("Buff coat", { pack: true }),
    f("Powder and shot", { pack: true }), f("A wanted poster with a familiar face"), f("Rations", { pack: true })] }
};

/** The d6 odd finds, for margin 5+ or a quiet moment. */
export const ODD = [
  "A letter from home, unsent", "A Lantern medal, on a Hornkin of all things", "A map of the Rim with the Breach marked before it happened",
  "A key to a house in Harrowmere", "A two-headed bird on an old coin", "Something still alive in a sack"
];

/** Which row of the loot table an enemy uses. */
export function lootKind(actor) {
  const n = actor?.name ?? "", fac = actor?.system?.faction ?? "";
  if (/sniv/i.test(n)) return "snivs";
  if (/\b(nob|boss|ironjaw|gutrakk|warboss)\b/i.test(n)) return "grennBoss";
  if (/grenn/i.test(fac) || /grenn|mogrub|boar|ladder gang|ram crew|biter/i.test(n)) return "grenn";
  if (/hornkin/i.test(fac) || /hornkin|bloodhorn|wood-bull/i.test(n)) return "hornkin";
  if (/gnawkin/i.test(fac)) return "gnawkin";
  if (/countess|dead/i.test(fac)) return "dead";
  if (/thorn/i.test(n)) return "thorn";
  if (/ostrel/i.test(n)) return /bandit/i.test(n) ? "bandits" : "ostrel";
  if (/ninefold|cultist|vessel|silver tongue|marked/i.test(n)) return "cult";
  if (/rebel|bandit|brotherhood|thorley/i.test(n)) return "bandits";
  return null;
}

async function rollCoin(code) {
  const r = await new Roll(/d/.test(code) ? code : `${code}`).evaluate();
  return r.total;
}

/** Put one find on a villager's sheet (or in their purse). Returns the line for the chat card. */
async function giveFind(actor, find, kind) {
  if (find.coin) {
    const n = await rollCoin(find.coin);
    const purse = parsePurse(actor.system.silver);
    if (purse !== null) await actor.update({ "system.silver": formatMoney(purse + n * 12) });
    return `${esc(find.name)}: <b>${n} silver coin${n === 1 ? "" : "s"}</b>${purse === null ? " (couldn't read the money box: add it by hand)" : ""}`;
  }
  let data = null;
  if (find.pack) {
    const pack = game.packs.get(`${HM.id}.armoury`);
    const entry = (await pack?.getIndex())?.find(e => e.name === find.name);
    if (entry) { data = (await pack.getDocument(entry._id)).toObject(); delete data._id; delete data.folder; }
  }
  const from = LOOT[kind]?.name;
  if (!data && find.weapon) data = { name: find.name, type: "weapon", img: "icons/svg/sword.svg", system: { ...find.weapon, price: "loot", description: `<p>Taken from ${esc(from)}.</p>` } };
  if (!data) data = { name: find.name, type: "gear", img: "icons/svg/item-bag.svg", system: { quantity: 1, price: "loot", description: `<p>Taken from ${esc(from ?? "the dead")}.${LOOT[kind]?.catch ? ` ${esc(LOOT[kind].catch)}` : ""}</p>` } };
  data.flags = foundry.utils.mergeObject(data.flags ?? {}, { harrowmere: { loot: kind ?? "odd" } });
  const same = data.type === "gear" && actor.items.find(i => i.type === "gear" && i.name === data.name);
  if (same) await same.update({ "system.quantity": (same.system.quantity ?? 1) + 1 });
  else await actor.createEmbeddedDocuments("Item", [data]);
  return esc(find.name);
}

const playerVillagers = () => game.actors.filter(a => a.type === "villager" && game.users.some(u => !u.isGM && a.testUserPermission(u, "OWNER"))).sort((a, b) => a.name.localeCompare(b.name));

/** GM button: search the fallen. Uses the selected enemy tokens, or every enemy on this map at Down or worse that hasn't been searched. */
export async function lootTheFallen() {
  if (!game.user.isGM) return;
  const isFoe = t => t.actor?.type === "npc" && !t.document.getFlag("harrowmere", "defence") && !t.document.getFlag("harrowmere", "looted");
  let bodies = (canvas.tokens?.controlled ?? []).filter(isFoe);
  if (!bodies.length) bodies = (canvas.tokens?.placeables ?? []).filter(t => isFoe(t) && (t.actor.system.wounds?.value ?? 0) >= 4);
  const kinds = bodies.map(t => lootKind(t.actor)).filter(Boolean);
  if (!kinds.length) return ui.notifications.warn("Select the fallen enemies first, or bring some down to Down or Killed. Their faction picks the loot table.");
  const counts = kinds.reduce((m, k) => (m[k] = (m[k] ?? 0) + 1, m), {});
  const onMap = new Set((canvas.tokens?.placeables ?? []).map(t => t.actor?.id));
  const people = playerVillagers();
  if (!people.length) return ui.notifications.warn("No villagers with players to share the loot.");
  const res = await DialogV2().wait({
    window: { title: "Loot the fallen", icon: "fa-solid fa-sack-dollar" },
    position: { width: 440 },
    content: `<div class="hm-dialog"><p><b>The fallen:</b> ${Object.entries(counts).map(([k, n]) => `${esc(LOOT[k].name)} ×${n}`).join(", ")}</p>
      <p class="hint">Everyone who searches gets one find from the table for what they killed. Each rolls Wisdom: margin 5+ gets a second find or an odd one. It goes straight onto their sheet.</p>
      <p><b>Who searches</b></p>${people.map(a => `<label class="hm-pick"><input type="checkbox" name="who" value="${a.id}" ${onMap.has(a.id) ? "checked" : ""}> <img src="${esc(a.img)}" alt=""> ${esc(a.name)}</label>`).join("")}
      <div class="form-group"><label>Mark the bodies searched</label><div class="form-fields"><input type="checkbox" name="mark" checked></div></div></div>`,
    rejectClose: false,
    buttons: [{ action: "go", label: "Search the bodies", icon: "fa-solid fa-sack-dollar", default: true,
      callback: (e, b) => ({ who: [...b.form.querySelectorAll('input[name="who"]:checked')].map(i => i.value), mark: b.form.elements.mark.checked }) },
    { action: "cancel", label: "Cancel" }]
  });
  if (!res?.who?.length) return;
  const rows = [], catches = new Set(), gmNotes = new Set();
  for (const id of res.who) {
    const actor = game.actors.get(id);
    const wis = actor.system.abilities?.wis?.value ?? 8;
    const d = (await new Roll("1d20").evaluate()).total;
    const margin = wis - d;
    const got = [];
    const kind = pick(kinds);
    const find = pick(LOOT[kind].finds);
    got.push(await giveFind(actor, find, kind));
    catches.add(LOOT[kind].catch);
    if (find.gm && LOOT[kind].gmCatch) gmNotes.add(LOOT[kind].gmCatch);
    if (d !== 20 && margin >= 5) {
      if (Math.random() < .5) got.push(`and an odd find: ${await giveFind(actor, { name: pick(ODD) }, null)}`);
      else { const k2 = pick(kinds), f2 = pick(LOOT[k2].finds); got.push(`and ${await giveFind(actor, f2, k2)}`); catches.add(LOOT[k2].catch); if (f2.gm && LOOT[k2].gmCatch) gmNotes.add(LOOT[k2].gmCatch); }
    }
    rows.push(`<li><b>${esc(actor.name)}</b> <small>(Wisdom ${wis}, rolled ${d})</small>: ${got.join(" ")}</li>`);
  }
  if (res.mark) for (const t of bodies) await t.document.setFlag("harrowmere", "looted", true);
  await ChatMessage.create({
    speaker: { alias: "Harrowmere" },
    content: `<div class="hm-roll hm-card"><header><h3>Searching the fallen</h3></header><ul>${rows.join("")}</ul>
      <p class="hm-hint">${[...catches].map(esc).join(" ")} Townsfolk pay half price for loot, and a witchfinder notices what you carry.</p></div>`
  });
  if (gmNotes.size) await ChatMessage.create({ speaker: { alias: "Harrowmere" }, whisper: ChatMessage.getWhisperRecipients("GM"), content: `<div class="hm-roll"><p><b>For you:</b> ${[...gmNotes].map(esc).join(" ")}</p></div>` });
}

/* -------------------------------------------- */
/*  Forbidden things, given in secret           */
/* -------------------------------------------- */

export const FORBIDDEN = [
  { key: "ferrum", name: "Liber Ferrum", text: "The iron book of the old rite, hidden for centuries. Reading it is how the Liber Ferrum path begins. Lantern priests know its words when they hear them: if one finds it on you, +2 Suspicion.", path: "ferrum" },
  { key: "mortis", name: "Liber Mortis", text: "A book of the grave, from the marsh castle's library. Reading it is how the Liber Mortis path begins. Dogs won't go near whoever carries it. If the witchfinder finds it, +2 Suspicion.", path: "mortis" },
  { key: "chaotica", name: "Liber Chaotica", text: "The book of the Other Side, passed hand to hand by those who wear ordinary faces. Reading it is how the Liber Chaotica path begins. If the witchfinder finds it, +3 Suspicion, and he will want to know who gave it to you.", path: "chaotica" },
  { key: "witchglass", name: "Witchglass shard", text: "+3 Power for one roll, then gain a Mark. The Gnawkin will kill for it, and can smell it.", pack: "Witchglass shard" },
  { key: "cord", name: "A nine-knotted cord", text: "Marks you as one of the Ninefold to other cultists: they'll talk to you, and expect things. +1 Suspicion if anyone finds it on you." },
  { key: "charm", name: "A Hornkin bone charm", text: "It whispers at night. Once a night, ask it where the Hornkin will come from; it answers truly, and you gain a Mark. +1 Suspicion if found." },
  { key: "coins", name: "Coins from a reign no one remembers", text: "Grave silver, d6 silver coins. Whoever spends it gains a Mark at the next new moon, unless a Lantern priest blesses it first.", coin: "1d6" },
  { key: "bird", name: "An old coin with a two-headed bird", text: "The sign of the Iron Rite. Iron-Sworn know it and will trust you; a Lantern priest who sees it adds +1 Suspicion." },
  { key: "litany", name: "A page of the Unbroken Litany", text: "Recite it once a scene for +2 against fear. A priest who hears it: +1 Suspicion." }
];

/** GM button: hand one villager a forbidden thing. Only that player and the GM see it happen. */
export async function giveForbidden() {
  if (!game.user.isGM) return;
  const sel = [...new Set((canvas.tokens?.controlled ?? []).map(t => t.actor).filter(a => a?.type === "villager"))];
  const people = playerVillagers();
  const all = [...new Set([...sel, ...people])];
  if (!all.length) return ui.notifications.warn("There are no villagers to give it to.");
  const res = await DialogV2().wait({
    window: { title: "Give a forbidden thing", icon: "fa-solid fa-book-skull" },
    position: { width: 470 },
    content: `<div class="hm-dialog">
      <div class="form-group"><label>To</label><div class="form-fields"><select name="who">${all.map(a => `<option value="${a.id}" ${a === sel[0] ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></div></div>
      <div class="form-group"><label>What</label><div class="form-fields"><select name="what">${FORBIDDEN.map(x => `<option value="${x.key}">${esc(x.name)}</option>`).join("")}<option value="custom">Something else…</option></select></div></div>
      <div class="form-group"><label>Something else</label><div class="form-fields"><input type="text" name="cname" placeholder="name, if you picked something else"></div></div>
      <div class="form-group"><label>What it does</label><div class="form-fields"><textarea name="ctext" rows="2" placeholder="leave blank to use the usual text"></textarea></div></div>
      <div class="form-group"><label>How they came by it</label><div class="form-fields"><input type="text" name="how" placeholder="e.g. under the floorboards of the burned house"></div></div>
      <div class="form-group"><label>Attune them to its path too</label><div class="form-fields"><input type="checkbox" name="attune"></div><p class="hint">For the three books: also starts that path (as the Attune button does, with step 1).</p></div>
      <p class="hint">Only their player and you see this. It goes on their sheet with what it does.</p></div>`,
    rejectClose: false,
    buttons: [{ action: "go", label: "Give it", icon: "fa-solid fa-hand-holding", default: true, callback: (e, b) => {
      const el = b.form.elements;
      return { who: el.who.value, what: el.what.value, cname: el.cname.value.trim(), ctext: el.ctext.value.trim(), how: el.how.value.trim(), attune: el.attune.checked };
    } }, { action: "cancel", label: "Cancel" }]
  });
  if (!res || res === "cancel") return;
  const actor = game.actors.get(res.who);
  const base = FORBIDDEN.find(x => x.key === res.what) ?? { key: "custom", name: res.cname || "A forbidden thing", text: "" };
  const name = res.what === "custom" ? (res.cname || "A forbidden thing") : base.name;
  const text = res.ctext || base.text;
  let line = esc(name);
  if (base.coin) {
    const n = await rollCoin(base.coin);
    const purse = parsePurse(actor.system.silver);
    if (purse !== null) await actor.update({ "system.silver": formatMoney(purse + n * 12) });
    line += `: ${n} silver coins`;
  }
  let data = null;
  if (base.pack) {
    const pack = game.packs.get(`${HM.id}.armoury`);
    const entry = (await pack?.getIndex())?.find(e => e.name === base.pack);
    if (entry) { data = (await pack.getDocument(entry._id)).toObject(); delete data._id; delete data.folder; }
  }
  data ??= { name, type: "gear", img: "icons/svg/book.svg", system: { quantity: 1, price: "forbidden", description: `<p>${esc(text)}</p>` } };
  if (res.how) data.system.description = `${data.system.description ?? ""}<p><i>${esc(res.how)}.</i></p>`;
  data.flags = foundry.utils.mergeObject(data.flags ?? {}, { harrowmere: { forbidden: base.key } });
  await actor.createEmbeddedDocuments("Item", [data]);
  const users = game.users.filter(u => !u.isGM && actor.testUserPermission(u, "OWNER")).map(u => u.id);
  await ChatMessage.create({
    speaker: { alias: "Harrowmere" }, whisper: [...users, ...game.users.filter(u => u.isGM).map(u => u.id)],
    content: `<div class="hm-roll hm-card"><header><h3>${esc(actor.name)} has ${line}</h3><span class="hm-target">forbidden</span></header>${res.how ? `<p><i>${esc(res.how)}.</i></p>` : ""}<p>${esc(text)}</p><p class="hm-hint">Only you and the GM know.</p></div>`
  });
  game.socket.emit(`system.${HM.id}`, { type: "forbidden", users, actorId: actor.id, name: line, text, how: res.how });
  if (res.attune && base.path) await attune(actor, base.path, { why: res.how || `Found ${name}`, step: true });
  ui.notifications.info(users.length ? `${name} given to ${actor.name}. Their player has been told.` : `${name} given to ${actor.name}. No player owns them, so nobody was told.`);
}

/** On every client: the player who got a forbidden thing sees it pop up. */
export function registerLootSocket() {
  game.socket.on(`system.${HM.id}`, data => {
    if (data?.type !== "forbidden" || !data.users?.includes(game.user.id)) return;
    const actor = game.actors.get(data.actorId);
    DialogV2().prompt({
      window: { title: "Something you shouldn't have", icon: "fa-solid fa-book-skull" },
      position: { width: 440 },
      content: `<div class="hm-dialog hm-attuned"><h2>${esc(actor?.name ?? "You")}: ${data.name}</h2>${data.how ? `<p><i>${esc(data.how)}.</i></p>` : ""}<p>${esc(data.text)}</p>
        <p class="hint">It's on your sheet. Nobody else saw this. Who you tell, and whether you keep it, is up to you.</p></div>`,
      ok: { label: "Hide it away" }, rejectClose: false
    });
  });
}
