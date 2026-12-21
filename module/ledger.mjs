import { HM } from "./config.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

export const SENTENCES = { "": "Not yet judged", pardon: "Pardoned", service: "The Lantern's service", exile: "Exile", stake: "The stake" };

export function registerLedgerSettings() {
  game.settings.register(HM.id, "ledger", {
    scope: "world", config: false, type: Object, default: { entries: [], sentences: {} },
    onChange: () => Ledger.instance?.render()
  });
}

function phaseNow() {
  try { return HM.phases[game.settings.get(HM.id, "siege").phase] ?? ""; } catch (e) { return ""; }
}

/** Write a line in Rook's ledger (GM only). */
export async function ledgerNote(actor, text, susp = 0) {
  if (!game.user.isGM || !actor) return;
  const l = foundry.utils.deepClone(game.settings.get(HM.id, "ledger"));
  l.entries.push({ id: foundry.utils.randomID(), actorId: actor.id, phase: phaseNow(), text, susp });
  await game.settings.set(HM.id, "ledger", l);
}

/** Automatic entries: Suspicion rising, and gifts used. Runs on the GM's client. */
export function registerLedgerHooks() {
  Hooks.on("preUpdateActor", (actor, changed, options) => {
    if (actor.type === "villager" && foundry.utils.hasProperty(changed, "system.suspicion")) options.hmOldSuspicion = actor.system.suspicion;
  });
  Hooks.on("updateActor", (actor, changed, options) => {
    if (game.users.activeGM?.id !== game.user.id) return;
    if (options.hmOldSuspicion === undefined || options.hmNoLedger) return;
    const diff = actor.system.suspicion - options.hmOldSuspicion;
    if (diff > 0) ledgerNote(actor, `Suspicion rose to ${actor.system.suspicion}`, diff);
  });
  Hooks.on("createChatMessage", message => {
    if (game.users.activeGM?.id !== game.user.id) return;
    const g = message.flags?.harrowmere?.gift;
    if (!g) return;
    const actor = game.actors.get(g.actorId);
    if (actor?.type === "villager") ledgerNote(actor, `Used a gift: ${g.name}${g.backfire ? " (it backfired)" : ""}. Seen by anyone?`, 0);
  });
}

export class Ledger extends HandlebarsApplicationMixin(ApplicationV2) {
  static instance = null;
  static open() {
    if (!game.user.isGM) return ui.notifications.warn("Only the GM may read Rook's ledger.");
    if (!this.instance) this.instance = new Ledger();
    return this.instance.render({ force: true });
  }

  static DEFAULT_OPTIONS = {
    id: "harrowmere-ledger",
    classes: ["harrowmere", "hm-ledger"],
    window: { title: "Rook's ledger (GM only)", icon: "fa-solid fa-book-skull", resizable: true },
    position: { width: 700, height: 720 },
    actions: {
      add: Ledger.#onAdd,
      remove: Ledger.#onRemove,
      readAloud: Ledger.#onRead
    }
  };

  static PARTS = { body: { template: "systems/harrowmere/templates/ledger.hbs", scrollable: [".hm-ledger-body"] } };

  async _prepareContext() {
    const l = game.settings.get(HM.id, "ledger");
    const villagers = game.actors.filter(a => a.type === "villager").sort((a, b) => b.system.suspicion - a.system.suspicion || a.name.localeCompare(b.name));
    return {
      sentences: SENTENCES,
      rows: villagers.map(a => ({
        id: a.id, name: a.name, img: a.img, suspicion: a.system.suspicion, marks: a.system.marks,
        dead: a.system.wounds.value >= 5, sentence: l.sentences?.[a.id] ?? "",
        entries: l.entries.filter(e => e.actorId === a.id)
      }))
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.element.querySelectorAll("select[data-sentence]").forEach(sel => sel.addEventListener("change", async () => {
      const l = foundry.utils.deepClone(game.settings.get(HM.id, "ledger"));
      l.sentences = l.sentences ?? {};
      l.sentences[sel.dataset.sentence] = sel.value;
      await game.settings.set(HM.id, "ledger", l);
    }));
  }

  static async #onAdd(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    if (!actor) return;
    const row = target.closest(".hm-ledger-row");
    const text = row.querySelector("input[name=text]").value.trim();
    const susp = Number(row.querySelector("input[name=susp]").value) || 0;
    if (!text && !susp) return;
    await ledgerNote(actor, text || "Noted", susp);
    if (susp) await actor.update({ "system.suspicion": Math.max(0, actor.system.suspicion + susp) }, { hmNoLedger: true });
  }

  static async #onRemove(event, target) {
    const l = foundry.utils.deepClone(game.settings.get(HM.id, "ledger"));
    l.entries = l.entries.filter(e => e.id !== target.dataset.id);
    await game.settings.set(HM.id, "ledger", l);
  }

  static async #onRead() {
    const ctx = await this._prepareContext();
    const rows = ctx.rows.filter(r => r.suspicion > 0 || r.entries.length || r.sentence);
    const html = rows.map(r => `<li><b>${esc(r.name)}</b>, Suspicion ${r.suspicion}${r.marks ? `, ${r.marks} Mark${r.marks > 1 ? "s" : ""}` : ""}.
      ${r.entries.length ? `<i>${r.entries.map(e => esc(e.text)).join("; ")}.</i>` : ""} ${r.sentence ? `<b>Sentence: ${SENTENCES[r.sentence]}.</b>` : ""}</li>`).join("");
    await ChatMessage.create({
      speaker: { alias: "Witch-Captain Sebald Rook" },
      content: `<div class="hm-roll hm-card"><header><h3>The ledger is opened</h3></header><p>"I have written down everything I saw. Now we will speak of it."</p><ul>${html || "<li>The pages are clean. For now.</li>"}</ul></div>`
    });
  }

  _onClose(options) { super._onClose?.(options); if (Ledger.instance === this) Ledger.instance = null; }
}
