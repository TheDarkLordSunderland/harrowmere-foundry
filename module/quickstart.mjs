import { HM } from "./config.mjs";
import { professionArt } from "./art.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

/* Inline items for kit the armoury doesn't sell. */
const W = (name, damage, skill, ability) => ({ name, type: "weapon", img: "icons/svg/sword.svg", system: { damage, skill, ability } });
const A = (name, rating) => ({ name, type: "armour", img: "icons/svg/shield.svg", system: { rating, equipped: true } });

export const LOCALS = [
  { name: "Smith", spec: [["Smithing", "int"]], items: [W("Smith's hammer", "W3K", "Brawling", "str"), A("Leather apron", 1), "Powder and shot"], gear: "Powder pouch" },
  { name: "Priest or acolyte", spec: [["Scripture", "int"]], items: ["Club, cudgel, staff"], gear: "Lantern missal, lantern", standing: 12 },
  { name: "Old soldier", spec: [["Polearms", "str"]], items: ["Pike, halberd", "Buff coat"] },
  { name: "Herbwife or barber", spec: [["Herbs and Poultices", "wis"]], items: ["Knife, dagger", ["Healing poultice", 3]] },
  { name: "Poacher or hunter", spec: [["Bows", "dex"]], items: ["Longbow"], gear: "20 arrows, snares" },
  { name: "Noble's child", spec: [["Rallying", "cha"]], items: ["Rapier", "Wheellock pistol", "Breastplate and helmet"], standing: 12, silver: 15 },
  { name: "Miller or farmer", spec: [["Hard Labour", "con"]], items: ["Flail, threshing tool"], gear: "A cart and a mule" },
  { name: "Innkeeper or alewife", spec: [["Reading People", "wis"]], items: ["Hatchet, cleaver"], gear: "Cellar keys, a barrel of strong beer" },
  { name: "Carpenter", spec: [["Fortifications", "int"]], items: ["Hatchet, cleaver"], gear: "Tools, a ladder" },
  { name: "Pedlar or merchant", spec: [["Haggling", "cha"]], items: ["Knife, dagger", "Wheellock pistol"], gear: "A cart of odd goods" },
  { name: "Shepherd or herder", spec: [["Animal Handling", "wis"]], items: ["Sling", "Club, cudgel, staff"], gear: "Two dogs" },
  { name: "Gravedigger", spec: [["Strong Stomach", "con"]], items: [W("Spade", "W4K", "Brawling", "str")], gear: "Lantern" }
];
/** On the full creation sheet but not on the quick-start d12, so they can be picked but never rolled. */
export const MORE_LOCALS = [
  { name: "Clerk or schoolmaster", spec: [["Letters and Law", "int"]], gear: "Ink, the town ledger, spectacles" },
  { name: "Boatman", spec: [["Rivers and Boats", "dex"]], gear: "Boat hook, a flat-bottomed boat" }
];
export const OUTSIDERS = [
  { name: "Sellsword", spec: [["Polearms", "str"], ["Firearms", "dex"]], items: { Polearms: ["Pike, halberd"], Firearms: ["Matchlock musket", "Powder and shot"] }, also: ["Buff coat"], gear: "A company tattoo" },
  { name: "Hedge-witch", spec: [["Hiding in Plain Sight", "dex"]], items: ["Knife, dagger"], gear: "Charms, herbs", cunning: true },
  { name: "Disgraced knight", spec: [["Mounted Fighting", "str"]], items: ["Sword, sabre", "Breastplate and helmet"], gear: "A lame horse, a broken oath", standing: 2 },
  { name: "Duellist", spec: [["Fencing", "dex"]], items: ["Rapier", "Wheellock pistol"], gear: "Fine clothes going threadbare" },
  { name: "Wandering friar", spec: [["Sermons", "cha"]], items: ["Club, cudgel, staff"], gear: "Begging bowl, forbidden questions" },
  { name: "Monster hunter", spec: [["Beast Lore", "wis"]], items: ["Crossbow", "Knife, dagger"], gear: "Hornkin horns" },
  { name: "Travelling surgeon", spec: [["Surgery", "wis"]], items: ["Laudanum", W("Bone saw", "W4M", "Blades", "str")], gear: "Bonesetter's kit" },
  { name: "Ostrel rider", spec: [["Firearms", "dex"], ["Lasso", "dex"]], items: ["Ostrel six-gun", "Lasso", ["Ostrel cartridges", 2], A("Oilcloth coat", 1)], gear: "Riding horse, wide hat", standing: 2 },
  { name: "Ostrel deserter", spec: [["Gunnery", "int"]], items: ["Wheellock pistol"], gear: "Ostrel coat worn inside out", standing: 2 },
  { name: "Travelling tinker", spec: [["Locks and Clockwork", "int"]], items: [], gear: "Tools, a cart of curiosities, a fortune-telling deck" }
];
export const BOONS = ["Tough as Old Boots", "Well Liked", "Friends in Every Tavern", "Steady Hands", "Lucky Charm", "Born Leader", "Blessed", "Hard to Kill", "Fleet-Footed"];
export const BURDENS = ["Coward at Heart", "Debt", "Drink", "Grudge", "Old Wound", "Wanted", "Devout to a Fault", "Hothead"];
const GIFTS = ["Carrying Voice", "Iron Skin", "Half-Second", "Night-Eyes", "True Gaze", "Beast-Tongue", "Quick Healing", "Witch-Scent", "Strong as Three", "Spider-Grip", "Cold Blood", "Sparkfinger", "Stillness", "Dream-Walk", "Bone-Sense", "Second Mouth", "Ghost-Touch", "Weather Sense", "Bloodhound", "Twice-touched"];
const FIRST = ["Anke", "Bram", "Clara", "Dietz", "Elsa", "Fenn", "Grete", "Hob", "Ilse", "Jost", "Kathe", "Lenz", "Marte", "Nils", "Odila", "Pell", "Rike", "Sepp", "Trude", "Ulf"];
const LAST = ["Ashdown", "Brenner", "Cole", "Dunmoor", "Eckhart", "Fennick", "Graumann", "Holle", "Kettle", "Marsh", "Roth", "Weaver"];
export const QUIRKS = ["Hums hymns off-key when scared", "Collects teeth", "Never takes off their hat", "Talks to the town cat like an old friend", "Counts everything twice", "Laughs at the worst moments", "Swears by a saint nobody has heard of", "Can't stand the sight of blood (their own)", "Always eating", "Wants to be in the Ballad more than anything"];
const KEYS = ["str", "dex", "con", "int", "wis", "cha"];

async function d(formula, log, what) {
  const r = await new Roll(formula).evaluate();
  log.rolls.push(r);
  if (what) log.lines.push(`${what}: <b>${r.total}</b>`);
  return r.total;
}

/** Find a document by name in one of the system's compendiums, as plain data. */
export async function fromPack(pack, name) {
  const p = game.packs.get(`harrowmere.${pack}`);
  if (!p) return null;
  const idx = await p.getIndex();
  const entry = idx.find(e => e.name === name);
  if (!entry) return null;
  const doc = await p.getDocument(entry._id);
  const data = doc.toObject();
  delete data._id; delete data.folder;
  return data;
}

function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export async function quickStart(actor) {
  const profOpts = (list, prefix) => list.map((p, i) => `<option value="${prefix}${i}">${prefix === "L" ? "Local" : "Outsider"}: ${esc(p.name)}</option>`).join("");
  const isDefaultName = /^(New Actor|Actor|Villager)\b/i.test(actor.name) || !actor.name.trim();
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: `Quick start: ${actor.name}` },
    position: { width: 480 },
    content: `<div class="hm-dialog hm-quick">
      <p>Rolls a ready-to-play villager the quick-start way. Every roll goes to chat. Change anything afterwards.</p>
      <div class="form-group"><label>Local or outsider</label><div class="form-fields"><select name="origin">
        <option value="random">Roll for it (even odds)</option><option value="local">Local</option><option value="outsider">Outsider</option></select></div></div>
      <div class="form-group"><label>Profession</label><div class="form-fields"><select name="prof">
        <option value="roll">Roll it (d12 locals, d10 outsiders)</option>${profOpts(LOCALS, "L")}${profOpts(OUTSIDERS, "O")}</select></div>
        <p class="hint">Picking one here also sets local or outsider.</p></div>
      <div class="form-group"><label>Abilities</label><div class="form-fields"><select name="abil">
        <option value="array">10 10 8 8 6 6, a 10 in your profession's ability</option>
        <option value="shuffle">10 10 8 8 6 6 in a random order</option>
        <option value="roll">Roll each: d20 halved, at least 4</option>
        <option value="keep">Keep the numbers already on the sheet</option></select></div></div>
      <div class="form-group"><label>Also roll</label><div class="form-fields hm-checks">
        <label><input type="checkbox" name="boon" checked> Boon (d10)</label>
        <label><input type="checkbox" name="burden" checked> Burden (d8)</label>
        <label><input type="checkbox" name="gift" checked> Gift (d20)</label>
        <label><input type="checkbox" name="power" checked> Power (d20, min 8)</label>
        <label><input type="checkbox" name="name" ${isDefaultName ? "checked" : ""}> Name</label>
        <label><input type="checkbox" name="quirk" checked> Quirk (d10)</label></div></div>
      <div class="form-group"><label>Clear the sheet first</label><div class="form-fields"><input type="checkbox" name="clear" ${actor.items.size ? "" : "checked"}></div>
        <p class="hint">Removes the items already on this sheet.</p></div></div>`,
    rejectClose: false,
    buttons: [{ action: "go", label: "Roll my villager", icon: "fa-solid fa-dice", default: true, callback: (e, b) => {
      const f = b.form.elements, c = n => f.namedItem(n).checked;
      return { origin: f.namedItem("origin").value, prof: f.namedItem("prof").value, abil: f.namedItem("abil").value,
        boon: c("boon"), burden: c("burden"), gift: c("gift"), power: c("power"), name: c("name"), quirk: c("quirk"), clear: c("clear") };
    } }, { action: "cancel", label: "Cancel" }]
  });
  if (!res) return;

  const log = { rolls: [], lines: [] };
  const upd = {};
  const items = [];

  // Origin and profession
  let local, prof;
  if (res.prof !== "roll") {
    local = res.prof[0] === "L";
    prof = (local ? LOCALS : OUTSIDERS)[Number(res.prof.slice(1))];
  } else {
    local = res.origin === "random" ? (await d("1d2", log)) === 1 : res.origin === "local";
    const list = local ? LOCALS : OUTSIDERS;
    prof = list[(await d(`1d${list.length}`, log, "Profession")) - 1];
  }
  log.lines.unshift(`<b>${local ? "Local" : "Outsider"}</b>, <b>${esc(prof.name)}</b>`);
  const [specName, specAb] = prof.spec.length > 1 ? pick(prof.spec) : prof.spec[0];
  upd["system.origin"] = local ? "Local" : "Outsider";
  upd["system.profession"] = prof.name;
  upd["system.standing"] = prof.standing ?? (local ? 10 : 4);
  upd["system.suspicion"] = (local ? 0 : 1) + (prof.cunning ? 1 : 0);
  upd["system.silver"] = prof.silver ? `${prof.silver} silver coins` : local ? `${await d("1d6", log, "Silver coins")} silver coins` : "5 silver coins, an advance on your fee";
  upd["system.grit"] = 15;
  upd["system.wounds.value"] = 0;

  // Abilities
  if (res.abil !== "keep") {
    let vals = {};
    if (res.abil === "roll") {
      const rolled = [];
      for (const k of KEYS) { vals[k] = Math.max(4, Math.floor((await d("1d20", log)) / 2)); rolled.push(`${HM.abilities[k].abbr} ${vals[k]}`); }
      log.lines.push(`Abilities rolled: ${rolled.join(", ")}`);
    } else {
      let order = shuffle(KEYS);
      if (res.abil === "array") order = [specAb, ...shuffle(KEYS.filter(k => k !== specAb))];
      [10, 10, 8, 8, 6, 6].forEach((v, i) => vals[order[i]] = v);
      log.lines.push(`Abilities: ${KEYS.map(k => `${HM.abilities[k].abbr} ${vals[k]}`).join(", ")}`);
    }
    for (const k of KEYS) upd[`system.abilities.${k}.value`] = vals[k];
  }

  items.push({ name: specName, type: "specialty", img: "icons/svg/book.svg", system: { ability: specAb, kind: "common" } });
  items.push({ name: "Open slot (name it in play)", type: "specialty", img: "icons/svg/book.svg", system: { ability: specAb, kind: "open" } });

  // Kit
  let kit = Array.isArray(prof.items) ? prof.items : prof.items[specName] ?? [];
  kit = [...kit, ...(prof.also ?? [])];
  for (const k of kit) {
    if (typeof k === "object" && !Array.isArray(k)) { items.push(foundry.utils.deepClone(k)); continue; }
    const [nm, qty] = Array.isArray(k) ? k : [k, null];
    const data = await fromPack("armoury", nm);
    if (!data) continue;
    if (qty && data.type === "gear") data.system.quantity = qty;
    items.push(data);
  }
  upd["system.gear"] = prof.gear ?? "";

  // Boon and burden
  if (res.boon) {
    const r = await d("1d10", log);
    const boon = r === 10 ? null : BOONS[r - 1];
    log.lines.push(`Boon (d10 ${r}): <b>${boon ?? "choose any boon"}</b>`);
    if (boon) {
      upd["system.boon"] = boon;
      const t = await fromPack("traits", boon); if (t) items.push(t);
      if (boon === "Well Liked") upd["system.standing"] += 3;
    }
  }
  if (res.burden) {
    const r = await d("1d8", log);
    const burden = BURDENS[r - 1];
    log.lines.push(`Burden (d8 ${r}): <b>${burden}</b>`);
    upd["system.burden"] = burden;
    const t = await fromPack("traits", burden); if (t) items.push(t);
    if (burden === "Wanted") upd["system.standing"] = Math.max(0, upd["system.standing"] - 3);
  }

  // Gift
  if (res.gift) {
    if (prof.cunning) {
      const p = game.packs.get("harrowmere.gifts");
      const idx = p ? await p.getIndex({ fields: ["system.kind"] }) : [];
      const powers = shuffle(idx.filter(e => e.system?.kind === "cunning")).slice(0, 2);
      for (const e of powers) { const doc = await p.getDocument(e._id); const data = doc.toObject(); delete data._id; delete data.folder; items.push(data); }
      log.lines.push(`Cunning-craft: <b>${powers.map(e => esc(e.name)).join("</b> and <b>")}</b>`);
    } else {
      let names = [];
      const r = await d("1d20", log);
      if (r === 20) {
        log.lines.push("Gift (d20 20): <b>Twice-touched</b>, roll twice and start with 1 Mark");
        upd["system.marks"] = 1;
        for (let i = 0; i < 2; i++) names.push(GIFTS[(await d("1d19", log)) - 1]);
      } else names.push(GIFTS[r - 1]);
      for (const n of names) {
        const g = await fromPack("gifts", n);
        if (g) items.push(g);
        if (r !== 20) log.lines.push(`Gift (d20 ${r}): <b>${n}</b>`); else log.lines.push(`Twice-touched gives: <b>${n}</b>`);
      }
    }
  }
  if (res.power) {
    const r = await d("1d20", log);
    const pw = Math.max(8, r);
    upd["system.power.value"] = pw; upd["system.power.max"] = pw;
    log.lines.push(`Power (d20 ${r}): <b>${pw}</b>`);
  }
  if (res.name) {
    const n = `${FIRST[(await d("1d20", log)) - 1]} ${LAST[(await d("1d12", log)) - 1]}`;
    upd.name = n;
    upd["prototypeToken.name"] = n;
    log.lines.push(`Name: <b>${n}</b>`);
  }
  if (res.quirk) {
    const q = QUIRKS[(await d("1d10", log)) - 1];
    upd["system.quirk"] = q;
    log.lines.push(`Quirk: <b>${esc(q)}</b>`);
  }

  // A token picture for the profession, unless they already chose one.
  if (!actor.img || /mystery-man|prof-a-new-villager/.test(actor.img)) upd.img = professionArt(prof.name);
  const ttex = actor.prototypeToken.texture.src;
  if (!ttex || /mystery-man|prof-a-new-villager/.test(ttex)) upd["prototypeToken.texture.src"] = professionArt(prof.name);

  if (res.clear && actor.items.size) await actor.deleteEmbeddedDocuments("Item", actor.items.map(i => i.id));
  await actor.update(upd);
  await actor.createEmbeddedDocuments("Item", items);

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="hm-roll hm-card"><header><h3>A new villager answers the call</h3><span class="hm-target">quick start</span></header>
      <ul>${log.lines.map(l => `<li>${l}</li>`).join("")}</ul>
      <p class="hm-parts">Specialty: ${esc(specName)} (${HM.abilities[specAb].abbr} + 4). Hope, kin and secret can come later.</p></div>`,
    rolls: log.rolls,
    sound: CONFIG.sounds.dice
  });
}
