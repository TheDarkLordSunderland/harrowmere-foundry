import { dawnSummons } from "./summons.mjs";
import { fadeBlessings } from "./tags.mjs";
import { HM } from "./config.mjs";
import { Warband, Muster } from "./warband.mjs";
import { rankFor } from "./choices.mjs";
import { spawnWave, areaHit, seatWarboss, isWarboss } from "./tools.mjs";
import { Ledger } from "./ledger.mjs";
import { startExpedition, changeExpedition, endExpedition, placeTrouble, openMineMap, expeditionContext } from "./expeditions.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

const CLOCKS = [
  ["The Grenn", "Take the Bell", 8, false, true, "Full assault on the church tower, Gutrakk leading."],
  ["The Hornkin", "Claim the Witch-Blood", 6, false, true, "They drag a touched villager into the forest."],
  ["The Hornkin", "Wake the Relic", 8, false, false, "Ulmoth reaches the crypt; things from the Other Side pour through."],
  ["The Gnawkin", "Undermine the Walls", 6, false, true, "A wall collapses (Walls -4); they swarm the cellars."],
  ["Countess Varn", "The Tithe", 6, false, true, "Nine thralls open the River Gate at midnight."],
  ["Ninefold Brotherhood", "Open the Gate", 6, true, false, "Cultists kill the guards and open the North Gate."],
  ["Margravate of Ostrel", "Bleed the Crown", 8, true, true, "The bridge burns: the army arrives a phase late."],
  ["Holy Office", "The Pyre", 6, true, false, "Rook arrives early, names one accused, starts his ledger."],
  ["Freeholders' League", "Raise the Valley", 6, true, false, "Rebels arrive, but the army now sees a rebel town."],
  ["The Thorn Court", "The Harvest", 4, false, false, "A night raid from the black ship takes captives."],
  ["Brandt's farm", "The Quickening", 8, true, true, "The darkened birth (see its faction sheet). Ticks +1 every phase, no roll."]
];

/** A fresh siege, before Night 1. */
export function freshSiege() {
  return {
    version: 1,
    phase: 0, fire: true, players: 9, dread: 6, roar: 0, plunder: 15,
    walls: 10, stores: 10, courage: 10,
    places: [
      { name: "North Gate", state: 0 }, { name: "South Gate", state: 0 }, { name: "River Gate", state: 0 },
      { name: "Barricade", state: 0 }, { name: "Church roof", state: 0 }, { name: "Bell tower and signal fire", state: 0 },
      { name: "Granary (the stores)", state: 0 }, { name: "Armoury", state: 0 }, { name: "Watermill", state: 0 }
    ],
    clocks: CLOCKS.map(([faction, name, segments, hidden, active, when], i) => ({
      id: foundry.utils.randomID(), faction, name, segments, filled: 0, hidden, active, when, auto: faction === "Brandt's farm"
    })),
    expedition: null, sitesDone: [],
    ballad: [],
    chronicle: ""
  };
}

/** Where John's table left off after the first session (21 December). */
export function campaignSiege() {
  const s = freshSiege();
  s.phase = 1; // Night 1, about two-thirds through
  const set = (name, st) => { const p = s.places.find(x => x.name === name); if (p) p.state = st; };
  set("North Gate", 2); set("South Gate", 2); set("Church roof", 2); set("Barricade", 1); set("Granary (the stores)", 1);
  const c = n => s.clocks.find(x => x.name === n);
  c("Take the Bell").filled = 5;
  c("The Tithe").filled = 2;
  c("The Quickening").filled = 6;
  s.chronicle = "Session 0 and Day 1 played. Bodies washed up by the river.\n"
    + "Night 1, about two-thirds through: Grant destroyed the church roof. The North and South gates are wrecked. "
    + "The warboss's scouting party did heavy damage to the walls and stores. Take the Bell reached 5 of 8.\n"
    + "(Set Walls and Stores to match your paper board.)";
  return s;
}

export const Siege = {
  get() {
    const s = foundry.utils.deepClone(game.settings.get(HM.id, "siege"));
    s.roar ??= 0; s.plunder ??= 0; s.expedition ??= null; s.sitesDone ??= [];
    return s;
  },
  /** Dread each phase: one per player, but six at most with seven or more (Running it for Nine). */
  dreadFor(players) { return players >= 7 ? 6 : players; },
  /** What the warboss may change: Roar, plunder and the Take the Bell clock. */
  async warbossOp(op, delta) {
    const s = this.get();
    if (op === "roar") s.roar = Math.max(0, Math.min(6, s.roar + delta));
    else if (op === "plunder") return Warband.apply("budget", { delta });
    else if (op === "bell") {
      const c = s.clocks.find(x => x.name === "Take the Bell");
      if (!c) return;
      c.filled = Math.max(0, Math.min(c.segments, c.filled + delta));
    } else return;
    return this.set(s);
  },
  async set(data) {
    if (!game.user.isGM) return ui.notifications.warn("Only the GM can change the siege board.");
    return game.settings.set(HM.id, "siege", data);
  },
  async adjust(key, delta) {
    const s = this.get();
    const max = ["walls", "stores", "courage"].includes(key) ? 10 : 99;
    s[key] = Math.max(0, Math.min(max, (Number(s[key]) || 0) + delta));
    return this.set(s);
  },
  open() { return SiegeBoard.open(); }
};

/**
 * Worlds made before 1.26 showed John's table state as the default without saving it.
 * Save it for them, so the new fresh default doesn't reset a siege in progress.
 */
export async function keepOldDefaultSiege() {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  if (!game.settings.get(HM.id, "setupDone")) return; // a brand-new world: fresh siege
  const stored = game.settings.storage.get("world")?.find?.(s => s.key === `${HM.id}.siege`);
  if (!stored) await game.settings.set(HM.id, "siege", campaignSiege());
}

export function registerSiegeSettings() {
  game.settings.register(HM.id, "siege", {
    scope: "world", config: false, type: Object, default: freshSiege(),
    onChange: () => SiegeBoard.instance?.render()
  });
  game.settings.register(HM.id, "warbossUser", {
    scope: "world", config: false, type: String, default: "",
    onChange: () => SiegeBoard.instance?.render()
  });
}

/* -------------------------------------------- */

function pie(clock, gm) {
  const n = clock.segments, r = 46, c = 50;
  let g = "";
  for (let i = 0; i < n; i++) {
    const a0 = i / n * 2 * Math.PI - Math.PI / 2, a1 = (i + 1) / n * 2 * Math.PI - Math.PI / 2;
    const d = `M${c} ${c}L${(c + r * Math.cos(a0)).toFixed(2)} ${(c + r * Math.sin(a0)).toFixed(2)}A${r} ${r} 0 0 1 ${(c + r * Math.cos(a1)).toFixed(2)} ${(c + r * Math.sin(a1)).toFixed(2)}Z`;
    g += `<path d="${d}" class="seg ${i < clock.filled ? "filled" : ""}" ${gm ? `data-action="clockSeg" data-clock="${clock.id}" data-seg="${i}"` : ""}/>`;
  }
  return `<svg viewBox="0 0 100 100" class="hm-pie">${g}</svg>`;
}

export class SiegeBoard extends HandlebarsApplicationMixin(ApplicationV2) {
  static instance = null;

  static open() {
    if (!this.instance) this.instance = new SiegeBoard();
    return this.instance.render({ force: true });
  }

  static DEFAULT_OPTIONS = {
    id: "harrowmere-siege",
    classes: ["harrowmere", "hm-siege"],
    window: { title: "The Siege of Harrowmere", icon: "fa-solid fa-chess-rook", resizable: true },
    position: { width: 860, height: 820 },
    actions: {
      phase: SiegeBoard.#onPhase,
      track: SiegeBoard.#onTrack,
      cell: SiegeBoard.#onCell,
      fire: SiegeBoard.#onFire,
      place: SiegeBoard.#onPlace,
      clockSeg: SiegeBoard.#onClockSeg,
      clockFlag: SiegeBoard.#onClockFlag,
      clockDelete: SiegeBoard.#onClockDelete,
      clockEdit: SiegeBoard.#onClockEdit,
      clockAdd: SiegeBoard.#onClockAdd,
      placeAdd: SiegeBoard.#onPlaceAdd,
      balladAdd: SiegeBoard.#onBalladAdd,
      songSheet: () => game.harrowmere.openBallad(),
      balladDelete: SiegeBoard.#onBalladDelete,
      schemes: SiegeBoard.#onSchemes,
      warboss: SiegeBoard.#onWarboss,
      spawnWave: () => spawnWave(),
      spendPowder: SiegeBoard.#onSpendPowder,
      expStart: () => startExpedition(),
      expChange: (event, target) => changeExpedition(target.dataset.key, Number(target.dataset.delta)),
      expHome: () => endExpedition(),
      expTrouble: () => placeTrouble(),
      expMap: () => openMineMap(),
      areaHit: () => areaHit(),
      ledger: () => Ledger.open(),
      town: () => game.harrowmere.openTown(),
      campaign: () => game.harrowmere.campaign(),
      gmHotbar: () => game.harrowmere.offerGmMacros(),
      tableCompanion: () => game.harrowmere.openTable(),
      loot: () => game.harrowmere.lootTheFallen(),
      forbidden: () => game.harrowmere.giveForbidden(),
      seatWarboss: () => seatWarboss(),
      muster: () => Muster.open(),
      reset: SiegeBoard.#onReset,
      setupWorld: () => game.harrowmere.setupWorld()
    }
  };

  static PARTS = { board: { template: "systems/harrowmere/templates/siege.hbs", scrollable: [".hm-siege-body"] } };

  async _prepareContext() {
    const s = Siege.get();
    const gm = game.user.isGM;
    const warboss = isWarboss();
    const seatId = game.settings.get(HM.id, "warbossUser");
    const bell = s.clocks.find(c => c.name === "Take the Bell");
    const tracks = [
      ["walls", "Walls", "At 0 the enemy is inside: the last stand is in the church."],
      ["stores", "Stores", "Powder, food and timber. At 0 every gun gets one shot per scene."],
      ["courage", "Courage", "At 0 half the town flees and someone opens a gate."]
    ].map(([key, label, hint]) => ({
      key, label, hint, value: s[key],
      cells: Array.from({ length: 11 }, (_, i) => ({ i, on: i <= s[key] && i > 0, cur: i === s[key] }))
    }));
    const clocks = s.clocks.filter(c => gm || c.active).map(c => ({
      ...c,
      shownName: !gm && c.hidden ? "A face-down scheme" : c.name,
      shownFaction: !gm && c.hidden ? "Unknown" : c.faction,
      full: c.filled >= c.segments,
      svg: pie(c, gm)
    }));
    return {
      gm, s, exp: expeditionContext(s), warboss, canWarband: gm || warboss, plunderLeft: Warband.totals().left, plunderBudget: Warband.get().budget,
      seatName: game.users.get(seatId)?.name ?? "",
      bell: bell ? { ...bell, svg: pie(bell, false) } : null,
      roarCells: Array.from({ length: 6 }, (_, i) => i < s.roar),
      nextLabel: HM.phases[s.phase + 1] ?? "",
      phaseLabel: HM.phases[s.phase] ?? "?",
      isNight: (s.phase % 2) === 1,
      tracks,
      places: s.places.map((p, i) => ({ ...p, i, label: HM.placeStates[p.state] ?? "Intact" })),
      active: clocks.filter(c => c.active),
      benched: clocks.filter(c => !c.active),
      ballad: s.ballad.map((b, i) => ({ ...b, i })),
      chronicleHTML: esc(s.chronicle).replace(/\n/g, "<br>")
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    if (!game.user.isGM) return;
    // Text fields save on change.
    this.element.querySelectorAll("[data-hm-field]").forEach(el => {
      el.addEventListener("change", async () => {
        const s = Siege.get();
        const path = el.dataset.hmField;
        let v = el.type === "checkbox" ? el.checked : el.value;
        if (el.type === "number") v = Number(v) || 0;
        foundry.utils.setProperty(s, path, v);
        await Siege.set(s);
      });
    });
  }

  static async #onPhase(event, target) {
    const s = Siege.get();
    s.phase = Math.max(0, Math.min(HM.phases.length - 1, s.phase + Number(target.dataset.delta)));
    return Siege.set(s);
  }

  static #onTrack(event, target) { return Siege.adjust(target.dataset.key, Number(target.dataset.delta)); }

  static async #onCell(event, target) {
    const s = Siege.get();
    s[target.dataset.key] = Number(target.dataset.i);
    return Siege.set(s);
  }

  static async #onWarboss(event, target) {
    const op = target.dataset.op, delta = Number(target.dataset.delta);
    if (game.user.isGM) return Siege.warbossOp(op, delta);
    if (!isWarboss()) return;
    if (!game.users.activeGM) return ui.notifications.warn("The GM needs to be online.");
    game.socket.emit(`system.${HM.id}`, { type: "warboss", userId: game.user.id, op, delta });
  }

  /** Firing costs the town 1 Stores per scene for each musket band, and 1 for the falconet. */
  static async #onSpendPowder() {
    const cost = await foundry.applications.api.DialogV2.wait({
      window: { title: "Spend powder" },
      content: `<div class="hm-dialog"><p>Press this once per scene. Stores now: <b>${Siege.get().stores}</b>.</p>
        <div class="form-group"><label>Musket bands that fired</label><div class="form-fields"><input type="number" name="bands" value="1" min="0" max="10" step="1"></div><p class="hint">1 Stores each, however often they shot.</p></div>
        <div class="form-group"><label>The falconet fired</label><div class="form-fields"><input type="checkbox" name="falconet"></div><p class="hint">1 Stores.</p></div></div>`,
      rejectClose: false,
      buttons: [{ action: "ok", label: "Spend it", icon: "fa-solid fa-bomb", default: true, callback: (e, b) => {
        const f = b.form.elements;
        return { bands: Math.max(0, Math.floor(Number(f.bands.value) || 0)), falconet: f.falconet.checked };
      } }, { action: "cancel", label: "Cancel" }]
    });
    if (!cost || typeof cost !== "object") return;
    const total = cost.bands + (cost.falconet ? 1 : 0);
    if (!total) return;
    const before = Number(Siege.get().stores) || 0;
    await Siege.adjust("stores", -total);
    const after = Math.max(0, before - total);
    const who = [cost.bands ? `${cost.bands} musket band${cost.bands === 1 ? "" : "s"}` : "", cost.falconet ? "the falconet" : ""].filter(Boolean).join(" and ");
    await ChatMessage.create({ speaker: { alias: "Harrowmere" }, content: `<div class="hm-roll"><p><b>Powder spent:</b> ${who}. Stores ${before} → <b>${after}</b>.${after === 0 ? " The powder is nearly gone: every gun gets one shot per scene." : ""}</p></div>` });
  }

  static async #onFire() {
    const s = Siege.get();
    s.fire = !s.fire;
    await Siege.set(s);
    ChatMessage.create({ speaker: { alias: "Harrowmere" }, content: `<div class="hm-roll"><p><b>The tower fire is ${s.fire ? "lit" : "out"}.</b>${s.fire ? "" : " Out at night: Courage -2. Out at the end of Night 4: the army turns back."}</p></div>` });
  }

  static async #onPlace(event, target) {
    const s = Siege.get();
    const p = s.places[Number(target.dataset.i)];
    if (event.shiftKey) { s.places.splice(Number(target.dataset.i), 1); return Siege.set(s); }
    p.state = (p.state + 1) % HM.placeStates.length;
    return Siege.set(s);
  }

  static async #onPlaceAdd() {
    const s = Siege.get();
    s.places.push({ name: "New place", state: 0 });
    return Siege.set(s);
  }

  static async #onClockSeg(event, target) {
    const s = Siege.get();
    const c = s.clocks.find(x => x.id === target.dataset.clock);
    if (!c) return;
    const seg = Number(target.dataset.seg);
    c.filled = c.filled === seg + 1 ? seg : seg + 1;
    return Siege.set(s);
  }

  static async #onClockFlag(event, target) {
    const s = Siege.get();
    const c = s.clocks.find(x => x.id === target.dataset.clock);
    if (!c) return;
    const flag = target.dataset.flag;
    c[flag] = !c[flag];
    return Siege.set(s);
  }

  static async #onClockDelete(event, target) {
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Remove clock" }, content: "<p>Remove this clock?</p>", rejectClose: false });
    if (!ok) return;
    const s = Siege.get();
    s.clocks = s.clocks.filter(x => x.id !== target.dataset.clock);
    return Siege.set(s);
  }

  static async #onClockEdit(event, target) {
    const s = Siege.get();
    const c = s.clocks.find(x => x.id === target.dataset.clock);
    if (!c) return;
    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: "Edit clock" },
      content: `<div class="hm-dialog">
        <div class="form-group"><label>Faction</label><div class="form-fields"><input type="text" name="faction" value="${esc(c.faction)}"></div></div>
        <div class="form-group"><label>Scheme</label><div class="form-fields"><input type="text" name="name" value="${esc(c.name)}"></div></div>
        <div class="form-group"><label>Segments</label><div class="form-fields"><input type="number" name="segments" value="${c.segments}" min="2" max="12"></div></div>
        <div class="form-group"><label>Filled</label><div class="form-fields"><input type="number" name="filled" value="${c.filled}" min="0" max="12"></div></div>
        <div class="form-group"><label>When it fills</label><div class="form-fields"><input type="text" name="when" value="${esc(c.when)}"></div></div></div>`,
      rejectClose: false,
      buttons: [{ action: "ok", label: "Save", default: true, callback: (e, b) => {
        const f = b.form.elements;
        return { faction: f.faction.value, name: f.namedItem("name").value, segments: Math.max(2, Math.min(12, Number(f.segments.value) || 6)), filled: Math.max(0, Number(f.filled.value) || 0), when: f.when.value };
      } }, { action: "cancel", label: "Cancel" }]
    });
    if (!res) return;
    Object.assign(c, res);
    c.filled = Math.min(c.filled, c.segments);
    return Siege.set(s);
  }

  static async #onClockAdd() {
    const s = Siege.get();
    s.clocks.push({ id: foundry.utils.randomID(), faction: "Faction", name: "New scheme", segments: 6, filled: 0, hidden: false, active: true, when: "", auto: false });
    return Siege.set(s);
  }

  static async #onBalladAdd() {
    const s = Siege.get();
    s.ballad.push({ night: HM.phases[s.phase] ?? "", villager: "", line: "", used: false });
    return Siege.set(s);
  }

  static async #onBalladDelete(event, target) {
    const s = Siege.get();
    s.ballad.splice(Number(target.dataset.i), 1);
    return Siege.set(s);
  }

  static async #onReset(event, target) {
    const which = target.dataset.which;
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Reset the siege board" },
      content: which === "fresh" ? "<p>Start a brand new siege? Every track and clock goes back to the start.</p>"
        : "<p>Load where your table left off after the first session? This replaces the board.</p>",
      rejectClose: false
    });
    if (ok) return Siege.set(which === "fresh" ? freshSiege() : campaignSiege());
  }

  /** For the campaign guide: the same Next phase as the button. */
  static nextPhase() { return SiegeBoard.#onSchemes(); }

  /** Next phase: everything that changes when Day turns to Night or Night to Day, then the schemes. */
  static async #onSchemes() {
    const s = Siege.get();
    if (s.phase >= HM.phases.length - 1) return ui.notifications.warn("That was the last phase on the board.");
    const from = HM.phases[s.phase], to = HM.phases[s.phase + 1];
    const dawn = s.phase % 2 === 1;
    const dread = Siege.dreadFor(s.players);
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Next phase: ${to}` },
      content: `<p>Move from <b>${from}</b> to <b>${to}</b>?</p><ul>
        <li>Dread resets to ${dread}.</li>
        ${dawn ? "<li>Dawn: every villager gets their Power back, counts a night survived (and may rank up), and anyone with 3 deeds takes an improvement. Last night's Ballad reroll expires and a new verse is added.</li>"
          : `<li>Nightfall.${s.fire ? "" : " The tower fire is out: Courage -2."}</li>`}
        <li>Anyone Snafued shakes it off.</li>
        <li>Brandt's farm ticks, and every clock in play rolls a d6 in the open.</li></ul>`,
      rejectClose: false
    });
    if (!ok) return;
    s.phase += 1;
    s.dread = dread;
    const notes = [`Dread resets to ${dread}.`];

    // Villagers
    const villagers = game.actors.filter(a => a.type === "villager");
    const improve = [], ranked = [];
    for (const a of villagers) {
      const sys = a.system, upd = {};
      if (sys.wounds.value === 1) upd["system.wounds.value"] = 0;
      if (dawn && sys.wounds.value < 5) {
        if (sys.power.value < sys.power.max) upd["system.power.value"] = sys.power.max;
        const nights = sys.nights + 1;
        upd["system.nights"] = nights;
        const rank = rankFor(nights, sys.rank);
        if (rank !== sys.rank && HM.ranks[rank]) { upd["system.rank"] = rank; ranked.push(`${foundry.utils.escapeHTML(a.name)} is now ${HM.ranks[rank]}`); }
        if (sys.deeds >= 3) { upd["system.deeds"] = 0; improve.push(foundry.utils.escapeHTML(a.name)); }
      }
      if (!foundry.utils.isEmpty(upd)) await a.update(upd);
    }
    if (dawn) {
      notes.push(...await dawnSummons());
      const faded = await fadeBlessings();
      if (faded) notes.push(`${faded} borrowed blessing${faded === 1 ? " wears" : "s wear"} off with the dawn.`);
      notes.push("Dawn: every villager's Power is back. One knack each for surviving the night (or a path step).");
      if (ranked.length) notes.push(ranked.join(". ") + ".");
      if (improve.length) notes.push(`Three deeds, so an improvement now: ${improve.join(", ")}.`);
      if (villagers.some(a => a.system.nights >= 3)) notes.push("Third night survived: a villager with Standing 14+ can be named Captain of the Gate by the council.");
      s.ballad.forEach(b => { b.used = true; b.sealed = true; });
      s.ballad.push({ night: from, villager: "", line: "", used: false });
      notes.push(`The table writes a line of the Ballad for ${from} on the song sheet (anyone can write it). That villager gets one reroll before the next dawn.`);
      if (from === "Night 4" && !s.fire) notes.push("The tower fire was out at the end of Night 4: the army turns back.");
    } else if (!s.fire) {
      s.courage = Math.max(0, s.courage - 2);
      notes.push("The tower fire is out as night falls: Courage -2.");
    }

    // The schemes
    const pub = [], gm = [];
    for (const c of s.clocks) {
      if (!c.active || c.filled >= c.segments) continue;
      const name = c.hidden ? "A face-down scheme" : `${esc(c.faction)}: ${esc(c.name)}`;
      let add, rollTxt;
      if (c.auto) { add = 1; rollTxt = "ticks"; }
      else {
        const r = await new Roll("1d6").evaluate();
        add = r.total <= 2 ? 1 : r.total <= 5 ? 2 : 3;
        rollTxt = `d6 ${r.total}`;
      }
      c.filled = Math.min(c.segments, c.filled + add);
      const full = c.filled >= c.segments;
      pub.push(`<li>${name}: ${rollTxt}, +${add} → <b>${c.filled}/${c.segments}</b>${full ? ` <b class="hm-full">FULL</b>` : ""}</li>`);
      if (full) gm.push(`<li><b>${esc(c.name)}</b> fills this phase: ${esc(c.when)}</li>`);
    }
    await Siege.set(s);
    await ChatMessage.create({
      speaker: { alias: "Harrowmere" },
      content: `<div class="hm-roll hm-schemes"><header><h3>${dawn ? "Dawn" : "Nightfall"}: ${to}</h3><span class="hm-target">next phase</span></header>
        ${notes.map(n => `<p>${n}</p>`).join("")}
        <p><b>The schemes</b></p><ul>${pub.join("") || "<li>No clocks in play.</li>"}</ul>
        <p class="hm-parts">1-2: +1 · 3-5: +2 · 6: +3. Push a clock back one segment for each scheme you hinder, or two on a margin of 5+.</p></div>`
    });
    if (gm.length) await ChatMessage.create({
      speaker: { alias: "The schemes" }, whisper: ChatMessage.getWhisperRecipients("GM"),
      content: `<div class="hm-roll"><header><h3>A clock is full</h3></header><ul>${gm.join("")}</ul><p>It happens now, in this phase. Then set it aside.</p></div>`
    });
  }

  _onClose(options) {
    super._onClose?.(options);
    if (SiegeBoard.instance === this) SiegeBoard.instance = null;
  }
}
