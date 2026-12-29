import { HM } from "./config.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

/** Costs from the guest warboss pack ("Who you can bring" and "Mogrub's contraptions"). */
export const WARBAND_COSTS = {
  "Snivs, mob": 1, "Snivs sneak party": 2, "Snivs, sneak party": 2, "Biter pack": 2, "Grenn mob": 3, "Gun-mob": 3, "Grenn gun-mob": 3,
  "Boar-riders": 4, "Boar-riders, mob": 4, "Ladder gang": 2, "Ram crew": 3, "Nob": 3, "Grenn nob": 3,
  "Ironjaw nob (up to 2)": 4, "Ironjaw nobs": 4, "Mogrub, hedge-shaman": 3, "Hedge-shaman Mogrub": 3,
  "Rock-flinger": 4, "The Big Boomer": 6, "Boom-crew and the Big Boomer": 6, "Scrap tower": 5, "Stink-pots": 2,
  "Warboss Gutrakk": 0, "Bonebreaker, the war-boar": 0, "Bonebreaker, Gutrakk's war-boar": 0
};
const CONTRAPTIONS = new Set(["Rock-flinger", "The Big Boomer", "Boom-crew and the Big Boomer", "Scrap tower", "Stink-pots"]);
const WHAT = {
  "Rock-flinger": "Every other round, smash Walls -1 or hit one band at a gate (Maimed).",
  "The Big Boomer": "A cannon: D1K, fires every third round. Smashes a gate: Walls -2. On a 20 it bursts and kills its crew.",
  "Scrap tower": "Rolls up to one gate. Ladders there can't be pushed off, and every Grenn at that gate gets +2.",
  "Stink-pots": "Fill one gate with smoke for two rounds: -2 to shoot through it, both sides."
};
const isMogrub = n => /mogrub/i.test(n);
const isIronjaw = n => /ironjaw/i.test(n);

export const STATUSES = {
  fight: "In the fight",
  held: "Held back",
  broke: "Broke and ran (back free)",
  killed: "Killed (lost)",
  wrecked: "Wrecked by villagers (half back)",
  ready: "Survived: back free"
};
const GONE = new Set(["killed", "wrecked"]);
/** Where a unit goes in when the muster is sent onto the map (the wave spawner's spots). */
export const GATES = { N: "North Gate", S: "South Gate", R: "River Gate", F: "The fields", Q: "The Square", C: "The church" };

function freshWarband() {
  return { night: "Night 1", budget: 15, units: [], lost: [], history: [] };
}

export function registerWarbandSettings() {
  game.settings.register(HM.id, "warband", {
    scope: "world", config: false, type: Object, default: freshWarband(),
    onChange: () => { Muster.instance?.render(); game.harrowmere?.SiegeBoard?.instance?.render(); }
  });
}

/** Plunder spent this night: units bought tonight, less half back for contraptions the villagers wrecked. */
function totals(w) {
  let spent = 0;
  for (const u of w.units) {
    spent += u.paid;
    if (u.status === "wrecked") spent -= Math.floor(u.paid / 2);
  }
  return { spent, left: w.budget - spent };
}

export const Warband = {
  get() {
    const w = foundry.utils.deepClone(game.settings.get(HM.id, "warband") ?? freshWarband());
    w.units ??= []; w.lost ??= []; w.history ??= [];
    return w;
  },
  totals() { return totals(this.get()); },
  canCommand(user = game.user) {
    return user.isGM || (!!game.settings.get(HM.id, "warbossUser") && game.settings.get(HM.id, "warbossUser") === user.id);
  },

  /** Ask for a change: the GM writes it, the warboss's requests go to the GM over the socket. */
  async request(op, args = {}) {
    if (game.user.isGM) return this.apply(op, args);
    if (!this.canCommand()) return ui.notifications.warn("Only the warboss and the GM can change the warband.");
    if (!game.users.activeGM) return ui.notifications.warn("The GM needs to be online.");
    game.socket.emit(`system.${HM.id}`, { type: "warband", userId: game.user.id, op, args });
  },

  /** Runs on the GM's client. */
  async apply(op, args) {
    if (!game.user.isGM) return;
    const w = this.get();
    const unit = args.id ? w.units.find(u => u.id === args.id) : null;
    switch (op) {
      case "add": {
        const cost = Math.max(0, Number(args.cost) || 0);
        w.units.push({ id: foundry.utils.randomID(), name: String(args.name ?? "Unit"), img: args.img ?? "", uuid: args.uuid ?? "",
          cost, paid: cost, status: "fight", kind: CONTRAPTIONS.has(args.name) ? "contraption" : "unit", since: w.night });
        break;
      }
      case "status": if (unit && STATUSES[args.status]) unit.status = args.status; break;
      case "gate": if (unit && GATES[args.gate]) unit.gate = args.gate; break;
      case "deploy": return game.harrowmere.deployMuster({ hidden: !!args.hidden });
      case "paid": if (unit) unit.paid = Math.max(0, Number(args.paid) || 0); break;
      case "remove": w.units = w.units.filter(u => u.id !== args.id); break;
      case "budget": w.budget = Math.max(0, w.budget + (Number(args.delta) || 0)); break;
      case "setBudget": w.budget = Math.max(0, Number(args.value) || 0); break;
      case "night": w.night = String(args.night ?? w.night).slice(0, 60); break;
      case "unlose": {
        const l = w.lost.find(x => x.id === args.id);
        if (!l) break;
        w.lost = w.lost.filter(x => x.id !== args.id);
        w.units.push({ ...l.unit, status: "ready", paid: 0 });
        break;
      }
      case "endNight": {
        const { spent } = totals(w);
        w.history.push({ night: w.night, budget: w.budget, spent,
          survived: w.units.filter(u => !GONE.has(u.status)).length, lost: w.units.filter(u => GONE.has(u.status)).length });
        for (const u of w.units.filter(u => GONE.has(u.status)))
          w.lost.push({ id: foundry.utils.randomID(), name: u.name, night: w.night, how: STATUSES[u.status], unit: u });
        w.units = w.units.filter(u => !GONE.has(u.status)).map(u => ({ ...u, status: "ready", paid: 0 }));
        w.night = String(args.night || "Next Grenn night").slice(0, 60);
        w.budget = Math.max(0, Number(args.budget) || 0);
        if (args.finale && !w.units.some(u => /bonebreaker/i.test(u.name))) {
          const p = game.packs.get(`${HM.id}.warband`);
          const idx = p ? await p.getIndex() : [];
          const bb = idx.find?.(e => /bonebreaker/i.test(e.name));
          w.units.push({ id: foundry.utils.randomID(), name: "Bonebreaker, the war-boar", img: bb?.img ?? "", uuid: bb?.uuid ?? "",
            cost: 0, paid: 0, status: "ready", kind: "unit", since: w.night });
        }
        break;
      }
      case "reset": Object.assign(w, freshWarband()); break;
      default: return;
    }
    return game.settings.set(HM.id, "warband", w);
  }
};

/* -------------------------------------------- */

export class Muster extends HandlebarsApplicationMixin(ApplicationV2) {
  static instance = null;
  static open() {
    if (!Warband.canCommand()) return ui.notifications.warn("The warband muster is for the warboss and the GM.");
    if (!this.instance) this.instance = new Muster();
    return this.instance.render({ force: true });
  }

  static DEFAULT_OPTIONS = {
    id: "harrowmere-muster",
    classes: ["harrowmere", "hm-muster"],
    window: { title: "Gutrakk's muster", icon: "fa-solid fa-skull", resizable: true },
    position: { width: 640, height: 720 },
    actions: {
      budget: Muster.#onBudget,
      remove: Muster.#onRemove,
      unlose: Muster.#onUnlose,
      endNight: Muster.#onEndNight,
      deploy: Muster.#onDeploy,
      buy: Muster.#onBuy,
      report: Muster.#onReport,
      reset: Muster.#onReset
    }
  };

  static PARTS = { body: { template: "systems/harrowmere/templates/muster.hbs", scrollable: [".hm-muster-body"] } };

  async _prepareContext() {
    const w = Warband.get();
    const t = totals(w);
    const rows = w.units.map(u => ({ ...u, gone: GONE.has(u.status), free: u.paid === 0,
      gates: Object.entries(GATES).map(([k, v]) => ({ k, v, sel: k === (u.gate ?? "N") })),
      options: Object.entries(STATUSES).filter(([k]) => k !== "wrecked" || u.kind === "contraption").map(([k, v]) => ({ k, v, sel: k === u.status })) }));
    // The units on offer, from the compendium, with their costs.
    let shop = [];
    const p = game.packs.get(`${HM.id}.warband`);
    if (p) {
      const idx = await p.getIndex();
      shop = idx.filter(e => e.name in WARBAND_COSTS && WARBAND_COSTS[e.name] > 0)
        .map(e => ({ name: e.name, img: e.img, uuid: e.uuid, cost: WARBAND_COSTS[e.name], contraption: CONTRAPTIONS.has(e.name), what: WHAT[e.name] ?? "" }))
        .sort((a, b) => a.contraption - b.contraption || a.cost - b.cost || a.name.localeCompare(b.name));
    }
    const mogrub = w.units.some(u => isMogrub(u.name) && !GONE.has(u.status));
    const builtTonight = w.units.find(u => u.kind === "contraption" && u.since === w.night && u.paid > 0);
    return {
      w, ...t, over: t.left < 0, gm: game.user.isGM, mogrub, builtTonight: builtTonight?.name ?? "",
      units: shop.filter(x => !x.contraption), contraptions: shop.filter(x => x.contraption),
      fighting: rows.filter(r => !r.gone), gone: rows.filter(r => r.gone), inFight: rows.filter(r => r.status === "fight").length,
      lost: [...w.lost].reverse(), history: w.history, shop
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    // Drop actors (from the Actors tab, the warband compendium or a token's sheet) to muster them.
    const zone = el.querySelector(".hm-muster-body");
    zone.addEventListener("dragover", ev => { ev.preventDefault(); zone.classList.add("hm-drop-hover"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("hm-drop-hover"));
    zone.addEventListener("drop", async ev => {
      ev.preventDefault(); zone.classList.remove("hm-drop-hover");
      const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(ev);
      if (data?.hmMuster) return; // a row dragged inside the window
      if (data?.type !== "Actor") return ui.notifications.warn("Drop a warband unit (an actor) here.");
      const actor = await fromUuid(data.uuid);
      if (actor) await Muster.buy(actor.name, actor.img, actor.uuid);
    });
    // Rows can be dragged onto the map like any actor.
    el.querySelectorAll("[data-drag-uuid]").forEach(r => {
      r.setAttribute("draggable", "true");
      r.addEventListener("dragstart", ev => {
        if (!r.dataset.dragUuid) return;
        ev.dataTransfer.setData("text/plain", JSON.stringify({ type: "Actor", uuid: r.dataset.dragUuid, hmMuster: true }));
      });
    });
    el.querySelectorAll("select[data-status]").forEach(s => s.addEventListener("change", () => Warband.request("status", { id: s.dataset.status, status: s.value })));
    el.querySelectorAll("select[data-gate]").forEach(s => s.addEventListener("change", () => Warband.request("gate", { id: s.dataset.gate, gate: s.value })));
    el.querySelectorAll("input[data-paid]").forEach(i => i.addEventListener("change", () => Warband.request("paid", { id: i.dataset.paid, paid: i.value })));
    el.querySelector("input[name=night]")?.addEventListener("change", ev => Warband.request("night", { night: ev.target.value }));
    el.querySelector("input[name=budget]")?.addEventListener("change", ev => Warband.request("setBudget", { value: ev.target.value }));
  }

  /** Buy a unit at its listed cost, with a warning for the pack's limits. */
  static async buy(name, img, uuid) {
    const w = Warband.get();
    const alive = w.units.filter(u => !GONE.has(u.status));
    let cost = WARBAND_COSTS[name];
    if (cost === undefined) {
      ui.notifications.warn(`${name} has no plunder cost in the guest pack. Added at 0: type its cost in the row if it should have one.`);
      cost = 0;
    }
    if (isMogrub(name) && alive.some(u => isMogrub(u.name))) ui.notifications.warn("There is only one Mogrub.");
    if (isIronjaw(name) && alive.filter(u => isIronjaw(u.name)).length >= 2) ui.notifications.warn("Two Ironjaw nobs at most.");
    if (CONTRAPTIONS.has(name)) {
      // Guest pack: Mogrub builds one contraption each Day phase before your night, paid from that night's plunder.
      const gm = game.user.isGM;
      if (!alive.some(u => isMogrub(u.name))) {
        if (!gm) return ui.notifications.warn("Only Mogrub can build contraptions, and he isn't in your warband (or he's dead). Muster him first.");
        ui.notifications.warn("Mogrub isn't in the warband. Built anyway because you're the GM.");
      }
      if (w.units.some(u => u.kind === "contraption" && u.since === w.night && u.paid > 0)) {
        if (!gm) return ui.notifications.warn("Mogrub builds one contraption a day, and he's already built tonight's.");
        ui.notifications.warn("Mogrub already built one for this night. Built anyway because you're the GM.");
      }
    }
    if (cost > totals(w).left) ui.notifications.warn(`That costs ${cost} and only ${totals(w).left} plunder is left. Added anyway: the GM can allow it.`);
    return Warband.request("add", { name, img, uuid, cost });
  }

  static #onDeploy() {
    const hidden = !!this.element.querySelector("input[name=deployHidden]")?.checked;
    return Warband.request("deploy", { hidden });
  }
  static #onBuy(event, target) { return Muster.buy(target.dataset.name, target.dataset.img, target.dataset.uuid); }
  static #onBudget(event, target) { return Warband.request("budget", { delta: Number(target.dataset.delta) }); }
  static #onRemove(event, target) { return Warband.request("remove", { id: target.dataset.id }); }
  static #onUnlose(event, target) { return Warband.request("unlose", { id: target.dataset.id }); }

  static async #onEndNight() {
    const w = Warband.get();
    const back = w.units.filter(u => !GONE.has(u.status)).length, lost = w.units.filter(u => GONE.has(u.status)).length;
    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: "End of the night" },
      content: `<div class="hm-dialog"><p>${back} unit${back === 1 ? "" : "s"} survived and come back next night for free. ${lost} ${lost === 1 ? "is" : "are"} lost for good. Plunder you didn't spend doesn't carry over.</p>
        <div class="form-group"><label>Next night</label><div class="form-fields"><input type="text" name="night" value="Next Grenn night"></div></div>
        <div class="form-group"><label>Plunder to spend</label><div class="form-fields"><input type="number" name="budget" value="15"></div></div>
        <div class="form-group"><label>The finale</label><div class="form-fields"><input type="checkbox" name="finale"></div><p class="hint">25 plunder, and Bonebreaker joins for free.</p></div></div>`,
      rejectClose: false,
      buttons: [{ action: "go", label: "Next night", default: true, callback: (e, b) => {
        const f = b.form.elements;
        const finale = f.namedItem("finale").checked;
        return { night: f.namedItem("night").value, budget: finale ? Math.max(25, Number(f.namedItem("budget").value) || 0) : f.namedItem("budget").value, finale };
      } }, { action: "cancel", label: "Cancel" }]
    });
    if (!res || res === "cancel") return;
    return Warband.request("endNight", res);
  }

  static async #onReport() {
    const ctx = await this._prepareContext();
    const li = r => `<li>${esc(r.name)}: ${esc(STATUSES[r.status])}</li>`;
    await ChatMessage.create({
      speaker: { alias: "Warboss Gutrakk" },
      whisper: game.users.filter(u => Warband.canCommand(u)).map(u => u.id),
      content: `<div class="hm-roll hm-card"><header><h3>${esc(ctx.w.night)}: the muster</h3></header>
        <p>Plunder ${ctx.w.budget}, spent ${ctx.spent}, left ${ctx.left}.</p><ul>${[...ctx.fighting, ...ctx.gone].map(li).join("") || "<li>Nobody mustered yet.</li>"}</ul></div>`
    });
  }

  static async #onReset() {
    if (!game.user.isGM) return;
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Clear the muster" }, content: "<p>Clear every unit, loss and night from the muster and start again at Night 1 with 15 plunder?</p>" });
    if (ok) return Warband.request("reset");
  }

  _onClose(options) { super._onClose?.(options); if (Muster.instance === this) Muster.instance = null; }
}
