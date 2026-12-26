import { pickWeaponToBless, blessItem } from "./tags.mjs";
import { HM } from "./config.mjs";
import { rollCheck } from "./rolls.mjs";
import { SITES } from "./expeditions.mjs";
import { RITES, performRite, pathRite } from "./rites.mjs";
import { PATHS } from "./paths.mjs";
import { salvageContext, sellItem } from "./salvage.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

/*
 * Harrowmere by day: the market (buy items, services and hirelings from the town's own price list)
 * and the day's plans (each villager says how they spend the day). Plans live in a world setting the
 * GM's client writes, so players send theirs over the socket.
 */

/* -------------------------------------------- */
/*  Money                                       */
/* -------------------------------------------- */

/** "6s", "2p a night", "1s for six" → { p: pennies, per: " a night" }. Free is 0; anything else can't be bought. */
export function parsePrice(text) {
  const t = String(text ?? "").trim().toLowerCase();
  if (t === "free") return { p: 0, per: "" };
  const m = t.match(/^(\d+)\s*([sp])\b\s*(.*)$/);
  if (!m) return null;
  return { p: Number(m[1]) * (m[2] === "s" ? 12 : 1), per: m[3] ? ` ${m[3]}` : "" };
}

/** Read the money box: "5 silver coins", "3s 4p", "7". Returns pennies, or null if it can't be read. */
export function parsePurse(text) {
  const t = String(text ?? "").toLowerCase().replace(/,/g, " ");
  if (!t.trim()) return 0;
  let p = 0, found = false;
  for (const m of t.matchAll(/(\d+)\s*(silver coins?|silver|coins?|s)\b/g)) { p += Number(m[1]) * 12; found = true; }
  for (const m of t.matchAll(/(\d+)\s*(pennies|penny|pence|p)\b/g)) { p += Number(m[1]); found = true; }
  if (!found && /^\s*\d+\s*$/.test(t)) return Number(t) * 12;
  return found ? p : null;
}

export function formatMoney(p) {
  const s = Math.floor(p / 12), d = p % 12;
  if (!s && d) return `${d}p`;
  return `${s} silver coin${s === 1 ? "" : "s"}${d ? ` ${d}p` : ""}`;
}
const short = p => (p % 12 ? (p >= 12 ? `${Math.floor(p / 12)}s ${p % 12}p` : `${p}p`) : `${p / 12}s`);

const FOOD_POWDER = /powder|rations|cartridge|grenado|keg/i;
const SERVICES = new Set(["Barber-surgeon", "Smith's repair", "Room at the Croak and Dagger", "Scribe's letter", "Lantern blessing"]);
const RARE_AT = 20 * 12;

function phaseIndex() { try { return game.settings.get(HM.id, "siege").phase ?? 0; } catch (e) { return 0; } }
/** From the first night on, prices double (the players' rules). */
const inflated = () => phaseIndex() >= 1;
/** Plans are for today, or for tomorrow if it's night. */
const dayIndex = () => { const p = phaseIndex(); return p % 2 === 0 ? p : p + 1; };

/* -------------------------------------------- */
/*  Ways to spend the day                       */
/* -------------------------------------------- */

/** The defence works and path works from the players' rules: [name, roll ability, specialty, Stores, what it does, needs]. */
export const WORKS = [
  ["Shore up the barricade", "int", "Fortifications", 1, "Walls +2, up to 10."],
  ["Ditch and stakes", "str", "Hard Labour", 0, "At one gate, charges are at -2, and a mob that charges takes W4M."],
  ["Firing step", "int", "Fortifications", 0, "At one gate, defenders count as behind stone: -4 to hit them."],
  ["Hoarding over the gate", "int", "", 1, "Drop stones and boiling water: W3K on everyone at the gate, once a fight."],
  ["Fire baskets", "wis", "", 1, "No darkness penalty at one gate, and enemies can't sneak up to it."],
  ["Bells and horns", "cha", "", 0, "The town can't be ambushed at that gate."],
  ["Water and sand", "wis", "", 0, "Fires in town do half the harm, and Stores are safe from the first fire."],
  ["Powder mine", "int", "Gunnery", 1, "Once: D2K on a mob that crosses it."],
  ["Cannon platform", "int", "Gunnery", 0, "A falconet there gets +1 damage step and can turn to cover two gates."],
  ["The second line", "str", "Hard Labour", 2, "When Walls hit 0, fight on at the second line with Walls 4."],
  ["Infirmary", "wis", "healing", 1, "Everyone treated in the church heals two steps a phase, not one."],
  ["Granary watch", "wis", "", 0, "Rats, thieves and cultists can't touch the Stores without a fight."],
  ["Drill yard", "cha", "Rallying", 0, "Each phase, one raw band trains up to drilled without a roll."],
  ["Tunnel listening-post", "wis", "", 0, "A Gnawkin tunnel is heard a phase before it breaks through."],
  ["Hallowed gate", "wis", "", 0, "The gate is holy ground; the dead and darkened must fight the Watchers to pass.", "Lantern Psalter step 1"],
  ["Iron-bound gate", "int", "", 0, "The gate can't be broken by a ram, only by witchery or powder.", "Liber Ferrum step 2"],
  ["Bone fence", "wis", "", 0, "Hornkin and beasts must resist to come near it. -1 Courage while it stands.", "Liber Mortis step 1"],
  ["Thorn of the Other Side", "cha", "", 0, "Anything climbing takes W3K. Each night: Courage -1, someone gains a Mark.", "Liber Chaotica step 2"]
].map(([name, ab, spec, stores, does, needs]) => ({ name, ab, spec, stores, does, needs }));

const GATES = ["North Gate", "South Gate", "River Gate", "The town"];

export const ACTIVITIES = {
  expedition: { label: "Go on an expedition", icon: "fa-route", hint: "Beyond the barricade for powder or food. You're gone all day: no work, rest or rite in town. The GM starts it from the siege board." },
  work: { label: "Lead a defence work", icon: "fa-trowel-bricks", hint: "Takes a band (or a named recruit) for the whole day, the Stores shown, and a roll. Margin 5+: the band also counts as drilled. Fail: Stores spent, try again tomorrow." },
  repair: { label: "Repair something wrecked", icon: "fa-hammer", hint: "A band and the day. Counts as a deed for the town." },
  drill: { label: "Drill townsfolk", icon: "fa-people-group", hint: "A day of drill: a raw band (Attack 6) fights as drilled (8) from tonight. Guns then take 1 round to reload." },
  recruit: { label: "Recruit townsfolk", icon: "fa-handshake", hint: "Charisma to win over a recruit and their band of 4 to 8 (raw). Veterans get +2. Counts as a deed." },
  heal: { label: "Rest and heal", icon: "fa-bed", hint: "Treated, then rest the whole day: heal one step. A Maimed limb needs a real healer." },
  tend: { label: "Tend the wounded", icon: "fa-kit-medical", hint: "A Wisdom (healing) roll treats someone, so their rest heals them. Healing someone from Wounded or worse is a deed." },
  rite: { label: "Work a rite", icon: "fa-hand-sparkles", hint: "Minor rites take an hour, Major ones the whole day." },
  scout: { label: "Scout", icon: "fa-binoculars", hint: "Dexterity to go unseen, Wisdom to spot what's there. Come back with the truth: a deed." },
  shop: { label: "Shopping and errands", icon: "fa-basket-shopping", hint: "Buy what you need from the market tab." },
  other: { label: "Something else", icon: "fa-feather", hint: "Say what in the note." }
};

/* -------------------------------------------- */
/*  State and requests                          */
/* -------------------------------------------- */

export function registerTownSettings() {
  game.settings.register(HM.id, "townDay", {
    scope: "world", config: false, type: Object, default: { day: 0, plans: {} },
    onChange: () => TownDay.instance?.render()
  });
  for (const h of ["updateActor", "createItem", "updateItem", "deleteItem"]) Hooks.on(h, () => { if (TownDay.instance?.tab === "sell") TownDay.instance.render(); });
  Hooks.on("updateSetting", s => { if (s.key === `${HM.id}.siege`) TownDay.instance?.render(); });
}

export const Town = {
  plans() {
    const t = game.settings.get(HM.id, "townDay") ?? {};
    return t.day === dayIndex() ? (t.plans ?? {}) : {};
  },
  request(op, args) {
    if (game.user.isGM) return this.apply(op, args, game.user.id);
    if (!game.users.activeGM) return ui.notifications.warn("The GM needs to be online for that.");
    game.socket.emit(`system.${HM.id}`, { type: "town", userId: game.user.id, op, args });
  },
  /** Runs on the GM's client. */
  async apply(op, args, userId) {
    if (!game.user.isGM) return;
    const user = game.users.get(userId);
    if (op === "plan") {
      const actor = game.actors.get(args.actorId);
      if (!actor || !(user?.isGM || actor.testUserPermission(user, "OWNER"))) return;
      const t = { day: dayIndex(), plans: foundry.utils.deepClone(this.plans()) };
      if (args.plan) t.plans[actor.id] = { ...t.plans[actor.id], ...args.plan };
      else delete t.plans[actor.id];
      return game.settings.set(HM.id, "townDay", t);
    }
    if (op === "clear") return game.settings.set(HM.id, "townDay", { day: dayIndex(), plans: {} });
    if (op === "stores") {
      const s = game.harrowmere.siege;
      await s.adjust("stores", -Math.abs(Number(args.n) || 1));
    }
    if (op === "place") {
      const s = game.harrowmere.siege.get();
      const p = s.places?.find(x => x.name === args.name);
      if (!p) return;
      p.state = Math.max(0, p.state - 1);
      return game.harrowmere.siege.set(s);
    }
  }
};

/* -------------------------------------------- */
/*  Buying                                      */
/* -------------------------------------------- */

let marketCache = null;
async function market() {
  if (marketCache) return marketCache;
  const pack = game.packs.get(`${HM.id}.armoury`);
  if (!pack) return [];
  const docs = await pack.getDocuments();
  const folderName = d => d.folder?.name ?? (d.folder ? pack.folders?.get?.(d.folder)?.name : "") ?? "";
  // Scavenged weapons are found, not sold, and shouldn't be spoiled in the shop.
  marketCache = docs.filter(d => d.system.price !== "loot").map(d => {
    const price = parsePrice(d.system.price);
    const group = SERVICES.has(d.name) ? "Services" : folderName(d) || ({ weapon: "Weapons", armour: "Armour" }[d.type] ?? "Items");
    return { id: d.id, uuid: d.uuid, name: d.name, type: d.type, img: d.img, priceText: d.system.price, price, group,
      rare: price ? price.p >= RARE_AT : /priceless/i.test(d.system.price ?? ""), stores: d.type === "weapon" || d.type === "armour" || FOOD_POWDER.test(d.name) };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return marketCache;
}

function bestRoll(actor, ab, spec) {
  let best = { target: actor.system.abilities?.[ab]?.value ?? 0, via: HM.abilities[ab]?.label ?? ab };
  if (spec) for (const sp of actor.items.filter(i => i.type === "specialty"))
    if (sp.name.toLowerCase().includes(spec.toLowerCase()) && sp.system.rating > best.target) best = { target: sp.system.rating, via: sp.name };
  return best;
}

async function buy(actor, entry, { haggle = false } = {}) {
  if (!actor?.isOwner) return;
  const base = entry.price;
  if (!base) return ui.notifications.warn(`${entry.name} isn't for sale.`);
  let cost = inflated() ? base.p * 2 : base.p;
  const purse = parsePurse(actor.system.silver);
  if (purse === null) return ui.notifications.warn(`Can't read ${actor.name}'s money box ("${actor.system.silver}"). Write it as, say, "5 silver coins" or "3s 4p".`);
  const lines = [];
  if (entry.rare) {
    const r = await rollCheck({ actor, label: `Find ${entry.name} (Standing)`, target: actor.system.standing ?? 0 });
    if (!r) return;
    if (!r.success) return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="hm-roll"><p>Nobody in Harrowmere will part with <b>${esc(entry.name)}</b> for ${esc(actor.name)} today.</p></div>` });
    lines.push("Found one (Standing roll).");
  }
  if (haggle && cost > 0) {
    const cha = bestRoll(actor, "cha", "Haggling");
    const r = await rollCheck({ actor, label: `Haggle for ${entry.name} (${cha.via})`, target: cha.target });
    if (!r) return;
    if (r.success && r.margin >= 5) { cost = Math.max(1, Math.ceil(cost / 2)); lines.push("Haggled down to half price."); }
    else if (r.success) lines.push("A friendly haggle, but the price stands: half price takes a margin of 5+.");
    else if (r.complication) return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="hm-roll"><p>The seller is insulted, and won't deal with <b>${esc(actor.name)}</b> again this siege. GM: other stalls may still sell.</p></div>` });
    else lines.push("The haggling got nowhere.");
  }
  if (cost > purse) return ui.notifications.warn(`${entry.name} costs ${short(cost)}. ${actor.name} has ${formatMoney(purse)}.`);
  // The priest blesses one weapon, so ask which before any money changes hands.
  const blessed = entry.name === "Lantern blessing" ? await pickWeaponToBless(actor) : null;
  if (entry.name === "Lantern blessing" && !blessed) return;
  await actor.update({ "system.silver": formatMoney(purse - cost) });
  if (blessed) { await blessItem(blessed); lines.push(`<b>${esc(blessed.name)}</b> counts as blessed until dawn.`); }
  if (entry.group !== "Services") {
    const owned = entry.type === "gear" && actor.items.find(i => i.type === "gear" && i.name === entry.name);
    if (owned) await owned.update({ "system.quantity": (owned.system.quantity ?? 0) + 1 });
    else {
      const data = (await fromUuid(entry.uuid)).toObject();
      delete data._id; delete data.folder;
      await actor.createEmbeddedDocuments("Item", [data]);
    }
  }
  const drains = entry.stores && inflated();
  if (drains) { Town.request("stores", { n: 1 }); lines.push("It comes out of the town's Stores: <b>Stores -1</b>."); }
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="hm-roll hm-card"><header><h3>${esc(actor.name)} buys ${esc(entry.name)}</h3><span class="hm-target">${short(cost)}${esc(base.per)}</span></header>
      ${lines.map(l => `<p>${l}</p>`).join("")}<p class="hm-parts">${formatMoney(purse - cost)} left.${entry.group === "Services" && !blessed ? " A service: nothing goes on the sheet." : ""}</p></div>`
  });
}

/* -------------------------------------------- */
/*  The window                                  */
/* -------------------------------------------- */

export class TownDay extends HandlebarsApplicationMixin(ApplicationV2) {
  static instance = null;
  static open(actorId) {
    if (!this.instance) this.instance = new TownDay();
    if (actorId) this.instance.buyerId = actorId;
    return this.instance.render({ force: true });
  }
  static DEFAULT_OPTIONS = {
    id: "harrowmere-town",
    classes: ["harrowmere", "hm-town"],
    window: { title: "Harrowmere by day", icon: "fa-solid fa-sun", resizable: true },
    position: { width: 760, height: 760 },
    actions: {
      townTab: TownDay.#onTab, buy: TownDay.#onBuy, rollPlan: TownDay.#onRollPlan, announce: TownDay.#onAnnounce,
      announceAll: TownDay.#onAnnounceAll, sell: TownDay.#onSell, clearPlans: TownDay.#onClear, resolve: TownDay.#onResolve, clearPlan: TownDay.#onClearPlan
    }
  };
  static PARTS = { body: { template: "systems/harrowmere/templates/town.hbs", scrollable: [".hm-town-body"] } };

  tab = "plans";
  buyerId = null;
  filter = "";

  #villagers() {
    return game.actors.filter(a => a.type === "villager" && (game.user.isGM ? game.users.some(u => !u.isGM && a.testUserPermission(u, "OWNER")) || a.isOwner : a.isOwner))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async _prepareContext() {
    const p = phaseIndex(), night = p % 2 === 1;
    const mine = game.actors.filter(a => a.type === "villager" && a.isOwner).sort((a, b) => a.name.localeCompare(b.name));
    if (!mine.find(a => a.id === this.buyerId)) this.buyerId = (game.user.character?.type === "villager" && game.user.character.isOwner ? game.user.character.id : mine[0]?.id) ?? null;
    const buyer = game.actors.get(this.buyerId);
    const purse = buyer ? parsePurse(buyer.system.silver) : null;
    const items = (await market()).filter(e => !this.filter || e.name.toLowerCase().includes(this.filter.toLowerCase()));
    const order = ["Weapons", "Armour", "Items", "Services", "Beasts and hirelings", "Ostrel kit"];
    const groups = {};
    for (const e of items) {
      const cost = e.price ? (inflated() ? e.price.p * 2 : e.price.p) : null;
      (groups[e.group] ??= []).push({ ...e, cost: cost === null ? esc(e.priceText || "—") : `${short(cost)}${esc(e.price.per)}`, buyable: cost !== null, afford: cost !== null && purse !== null && cost <= purse });
    }
    const market_ = Object.entries(groups).sort((a, b) => (order.indexOf(a[0]) + 99) % 99 - (order.indexOf(b[0]) + 99) % 99).map(([name, list]) => ({ name, list }));

    const plans = Town.plans();
    const s = game.settings.get(HM.id, "siege");
    const wrecked = (s.places ?? []).filter(x => x.state > 0).map(x => `${x.name} (${HM.placeStates[x.state]})`);
    const rows = this.#villagers().map(a => {
      const pl = plans[a.id] ?? {};
      const act = ACTIVITIES[pl.activity];
      let details = [];
      if (pl.activity === "expedition") details = Object.values(SITES).map(x => x.name);
      if (pl.activity === "work") details = WORKS.map(w => w.name + (w.needs ? ` (needs ${w.needs})` : "") + (w.stores ? `, ${w.stores} Stores` : ""));
      if (pl.activity === "repair") details = wrecked.length ? wrecked : ["Nothing is wrecked"];
      if (pl.activity === "rite") details = riteNames(a);
      const work = pl.activity === "work" ? WORKS.find(w => pl.detail?.startsWith(w.name)) : null;
      return {
        id: a.id, name: a.name, img: a.img, mine: a.isOwner, plan: pl, act, hint: act?.hint ?? "", step: HM.steps[a.system.wounds?.value ?? 0], hurt: (a.system.wounds?.value ?? 0) > 0,
        acts: Object.entries(ACTIVITIES).map(([k, v]) => ({ k, label: v.label, sel: k === pl.activity })),
        details: details.map(d => ({ d, sel: d === pl.detail })), hasDetails: details.length > 0,
        gates: pl.activity === "work" ? GATES.map(g => ({ g, sel: g === pl.gate })) : null,
        work: work ? { ...work, roll: bestRoll(a, work.ab, work.spec) } : null,
        canRoll: ["work", "repair", "recruit", "tend", "scout", "rite"].includes(pl.activity)
      };
    });
    return {
      gm: game.user.isGM, tab: this.tab, night, phase: HM.phases[p], day: HM.phases[dayIndex()] ?? "the day",
      inflated: inflated(), mine: mine.map(a => ({ id: a.id, name: a.name, sel: a.id === this.buyerId })), buyer: buyer ? { name: buyer.name, purse: purse === null ? `"${buyer.system.silver}" (can't read it)` : formatMoney(purse), standing: buyer.system.standing } : null,
      market: market_, rows, filter: this.filter, stores: s.stores, marketShut: night && !game.user.isGM,
      salvage: this.tab === "sell" ? salvageContext(buyer) : null
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    el.querySelector("[data-hm-buyer]")?.addEventListener("change", ev => { this.buyerId = ev.target.value; this.render(); });
    const f = el.querySelector("[data-hm-filter]");
    f?.addEventListener("input", foundry.utils.debounce(ev => { this.filter = ev.target.value; this.render().then(() => { const n = this.element.querySelector("[data-hm-filter]"); n?.focus(); n?.setSelectionRange(n.value.length, n.value.length); }); }, 300));
    // Selling: drag a thing from the list (or an item from a sheet) onto a buyer, or use the buttons.
    el.querySelectorAll("[data-sell-item]").forEach(chip => chip.addEventListener("dragstart", ev => {
      ev.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid: chip.dataset.sellItem }));
    }));
    el.querySelectorAll("[data-buyer-drop]").forEach(zone => {
      zone.addEventListener("dragover", ev => { ev.preventDefault(); zone.classList.add("over"); });
      zone.addEventListener("dragleave", () => zone.classList.remove("over"));
      zone.addEventListener("drop", async ev => {
        ev.preventDefault(); zone.classList.remove("over");
        let data; try { data = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch (e) { return; }
        const item = data?.uuid ? await fromUuid(data.uuid) : null;
        if (!item?.parent || item.parent.type !== "villager") return ui.notifications.warn("Drag something a villager is carrying.");
        await sellItem(item.parent, item, zone.dataset.buyerDrop);
        this.render();
      });
    });
    el.querySelectorAll("[data-plan-field]").forEach(input => input.addEventListener("change", ev => {
      const row = ev.target.closest("[data-actor]");
      const field = ev.target.dataset.planField;
      const plan = { [field]: ev.target.value };
      if (field === "activity") Object.assign(plan, { detail: "", gate: "" });
      Town.request("plan", { actorId: row.dataset.actor, plan });
    }));
  }

  static async #onSell(event, target) {
    const actor = game.actors.get(this.buyerId);
    const item = actor?.items.get(target.closest("[data-sell-item]")?.dataset.id);
    await sellItem(actor, item, target.dataset.to);
    this.render();
  }
  static #onTab(event, target) { this.tab = target.dataset.tab; this.render(); }
  static async #onBuy(event, target) {
    const actor = game.actors.get(this.buyerId);
    if (!actor) return ui.notifications.warn("Pick whose money it is first.");
    const entry = (await market()).find(e => e.id === target.dataset.id);
    const haggle = !!this.element.querySelector("[data-hm-haggle]")?.checked;
    await buy(actor, entry, { haggle });
    this.render();
  }
  static async #onRollPlan(event, target) {
    const actor = game.actors.get(target.closest("[data-actor]").dataset.actor);
    if (!actor?.isOwner) return;
    const pl = Town.plans()[actor.id] ?? {};
    const r = (ab, spec, label) => { const b = bestRoll(actor, ab, spec); return rollCheck({ actor, label: `${label} (${b.via})`, target: b.target }); };
    if (pl.activity === "work") {
      const w = WORKS.find(x => pl.detail?.startsWith(x.name));
      if (!w) return ui.notifications.warn("Pick which work first.");
      const res = await r(w.ab, w.spec, `${w.name}${pl.gate ? ` at the ${pl.gate}` : ""}`);
      if (res && w.stores) { Town.request("stores", { n: w.stores }); ChatMessage.create({ speaker: { alias: "Harrowmere" }, content: `<div class="hm-roll"><p>${esc(w.name)} uses ${w.stores} Stores${res.success ? "" : ", spent even though it failed"}.</p>${res.success ? `<p>${esc(w.does)}${res.margin >= 5 ? " Done with time to spare: the band also counts as drilled." : ""}</p>` : "<p>Try again tomorrow.</p>"}</div>` }); }
      return;
    }
    if (pl.activity === "repair") return r("int", "Fortifications", `Repair ${pl.detail || "the damage"}`);
    if (pl.activity === "recruit") return r("cha", "", "Win over a recruit");
    if (pl.activity === "tend") return r("wis", "healing", "Tend the wounded");
    if (pl.activity === "scout") return r("dex", "Stealth", "Scout unseen");
    if (pl.activity === "rite") {
      const rite = ritesFor(actor).find(x => x.name === pl.detail);
      if (!rite) return ui.notifications.warn("Pick which rite first.");
      return performRite(actor, rite);
    }
  }
  static #onAnnounce(event, target) {
    const actor = game.actors.get(target.closest("[data-actor]").dataset.actor);
    const pl = Town.plans()[actor?.id];
    if (!pl?.activity) return ui.notifications.warn("Choose how they spend the day first.");
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="hm-roll hm-card"><header><h3>${esc(HM.phases[dayIndex()] ?? "Today")}: ${esc(actor.name)}</h3></header><p>${planLine(pl)}</p></div>` });
  }
  static #onAnnounceAll() {
    const plans = Town.plans();
    const rows = Object.entries(plans).map(([id, pl]) => [game.actors.get(id), pl]).filter(([a, pl]) => a && pl.activity)
      .map(([a, pl]) => `<li><b>${esc(a.name)}</b>: ${planLine(pl)}</li>`);
    if (!rows.length) return ui.notifications.warn("Nobody has said how they're spending the day yet.");
    return ChatMessage.create({ speaker: { alias: "Harrowmere" }, content: `<div class="hm-roll hm-card"><header><h3>${esc(HM.phases[dayIndex()] ?? "Today")}: how the day is spent</h3></header><ul>${rows.join("")}</ul></div>` });
  }
  static async #onClear() {
    if (!game.user.isGM) return;
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Clear the day's plans" }, content: "<p>Wipe everyone's plans for this day?</p>", rejectClose: false });
    if (ok) Town.request("clear", {});
  }
  static #onClearPlan(event, target) { Town.request("plan", { actorId: target.closest("[data-actor]").dataset.actor, plan: null }); }
  /** GM: a repair is done (the place gets one state better), or a rest heals a step. */
  static async #onResolve(event, target) {
    if (!game.user.isGM) return;
    const actor = game.actors.get(target.closest("[data-actor]").dataset.actor);
    const pl = Town.plans()[actor?.id] ?? {};
    if (pl.activity === "repair" && pl.detail) return Town.apply("place", { name: pl.detail.replace(/ \((Damaged|Wrecked)\)$/, "") }, game.user.id);
    if (pl.activity === "heal") {
      const st = actor.system.wounds.value;
      if (!st) return ui.notifications.info(`${actor.name} isn't hurt.`);
      if (st === 3) return ui.notifications.warn("A Maimed limb needs a real healer. Heal it from the sheet if they had one.");
      if (st >= 4) return ui.notifications.warn(`${actor.name} is ${HM.steps[st]}: rest won't do it.`);
      await actor.update({ "system.wounds.value": st - 1 });
      return ChatMessage.create({ speaker: { alias: "Harrowmere" }, content: `<div class="hm-roll"><p><b>${esc(actor.name)}</b> rests the day: ${HM.steps[st]} → ${HM.steps[st - 1]}.</p></div>` });
    }
  }
  _onClose(options) { super._onClose?.(options); if (TownDay.instance === this) TownDay.instance = null; }
}

function planLine(pl) {
  const act = ACTIVITIES[pl.activity];
  return `${esc(act?.label ?? pl.activity)}${pl.detail ? `: ${esc(pl.detail)}` : ""}${pl.gate ? ` at the ${esc(pl.gate)}` : ""}${pl.note ? `. <i>${esc(pl.note)}</i>` : ""}`;
}
function ritesFor(actor) {
  const key = actor.system.path, p = PATHS[key];
  const own = p ? p.steps.map((st, i) => actor.items.some(it => it.type === "gift" && it.name === `${p.name} ${i + 1}: ${st[0]}`) ? pathRite(key, i) : null).filter(Boolean) : [];
  return [...own, ...RITES];
}
function riteNames(actor) { return ritesFor(actor).map(r => r.name); }
