import { HM, damageStep, parseDamage, resolveHit } from "./config.mjs";
import { hitAgainst, defencesAgainst, asKind, natureOf, hurtOnlyBy, NATURES, HURT_BY, HIT_KINDS } from "./tags.mjs";
import { LOOT, ODD, lootKind } from "./loot.mjs";

/*
 * The GM's table companion, for in-person games: select an enemy (a token, or anyone from the GM roster)
 * and see its numbers, what a hit would do to it, and what it might carry. Nothing changes unless you press Apply.
 */

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const PACKS = ["bestiary", "factions", "warband"];
export const GM_TABLE_SCENE = "Harrowmere, GM table (secret)";

export class TableCompanion extends HandlebarsApplicationMixin(ApplicationV2) {
  static instance = null;
  static open() {
    if (!game.user.isGM) return ui.notifications.warn("The table companion is for the GM.");
    if (!this.instance) this.instance = new TableCompanion();
    return this.instance.render({ force: true });
  }

  static DEFAULT_OPTIONS = {
    id: "harrowmere-table",
    classes: ["harrowmere", "hm-table"],
    window: { title: "Table companion: hits and loot", icon: "fa-solid fa-magnifying-glass", resizable: true },
    position: { width: 560, height: 720 },
    actions: { pickToken: TableCompanion.#onPickToken, apply: TableCompanion.#onApply, rollLoot: TableCompanion.#onRollLoot, odd: TableCompanion.#onOdd }
  };
  static PARTS = { main: { template: "systems/harrowmere/templates/table.hbs", scrollable: [".hm-table-body"] } };

  tokenId = null;      // a token on the current scene
  rosterUuid = "";     // or an actor from the compendiums
  rosterActor = null;
  hit = { code: "W3K", margin: 0, kind: "steel", ap: false, cursed: false, step: null };
  #roster = null;

  async #rosterOptions() {
    if (this.#roster) return this.#roster;
    const groups = {};
    for (const key of PACKS) {
      const pack = game.packs.get(`${HM.id}.${key}`);
      if (!pack) continue;
      const idx = await pack.getIndex({ fields: ["type", "system.faction", "folder"] });
      for (const e of idx) {
        if (e.type !== "npc") continue;
        const g = e.system?.faction || pack.metadata.label;
        // The same unit is in several compendiums (roster, faction sheets, warband) with the same numbers: list it once.
        if ((groups[g] ?? []).some(x => x.name === e.name)) continue;
        (groups[g] ??= []).push({ uuid: e.uuid ?? `Compendium.${pack.collection}.Actor.${e._id}`, name: e.name });
      }
    }
    this.#roster = Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0])).map(([name, list]) => ({ name, list: list.sort((a, b) => a.name.localeCompare(b.name)) }));
    return this.#roster;
  }

  /** The enemies on the current scene, hostile first. */
  #sceneTokens() {
    return (canvas.scene?.tokens ?? []).filter(t => t.actor?.type === "npc" && !t.getFlag?.(HM.id, "defence"))
      .sort((a, b) => (a.disposition - b.disposition) || a.name.localeCompare(b.name));
  }

  #target() {
    const t = this.tokenId ? canvas.scene?.tokens.get(this.tokenId) : null;
    if (t?.actor) return { actor: t.actor, token: t };
    if (this.rosterActor) return { actor: this.rosterActor, token: null };
    return null;
  }

  /** Follow the GM's selection. */
  follow() {
    const sel = canvas.tokens?.controlled?.find(t => t.actor?.type === "npc");
    if (sel && sel.document.id !== this.tokenId) { this.tokenId = sel.document.id; this.hit.step = null; this.render(); }
  }

  async _prepareContext() {
    const roster = await this.#rosterOptions();
    const seen = {};
    const tokens = this.#sceneTokens().map(t => ({ id: t.id, name: (seen[t.name] = (seen[t.name] ?? 0) + 1) > 1 ? `${t.name} ${seen[t.name]}` : t.name, sel: t.id === this.tokenId, step: HM.steps[t.actor.system.wounds?.value ?? 0] }));
    const tgt = this.#target();
    const ctx = { tokens, roster: roster.map(g => ({ ...g, list: g.list.map(e => ({ ...e, sel: e.uuid === this.rosterUuid && !this.tokenId })) })), scene: canvas.scene?.name ?? "no scene" };
    if (!tgt) return ctx;
    const a = tgt.actor, s = a.system;
    const current = this.hit.step ?? (s.wounds?.value ?? 0);
    const nat = natureOf(a), only = hurtOnlyBy(a);
    ctx.t = {
      name: a.name, img: tgt.token?.texture?.src ?? a.img, faction: s.faction, attack: s.attack, damage: s.damage, ap: s.ap, blessed: s.blessed, cursed: s.cursed,
      armour: s.armour, protection: s.protection, breaks: HM.breaksAt[s.breaksAt] ?? "Down", ignore: HM.ignoreOptions[s.ignore ?? 0], lives: s.lives ?? 1, mob: s.mob,
      nature: nat !== "none" ? NATURES[nat] : "", only: only !== "none" ? HURT_BY[only] : "", notes: s.notes, onToken: !!tgt.token,
      steps: HM.steps.map((label, i) => ({ i, label, sel: i === current }))
    };
    ctx.hit = { ...this.hit, kinds: Object.entries(HIT_KINDS).map(([k, label]) => ({ k, label, sel: k === this.hit.kind })) };
    ctx.result = this.#work(a, current);
    const kind = lootKind(a);
    const row = kind ? LOOT[kind] : null;
    ctx.loot = row ? { name: row.name, die: `d${row.finds.length}`, catch: row.catch, gmCatch: row.gmCatch, finds: row.finds.map((f, i) => ({ n: i + 1, name: f.name, coin: f.coin, gm: f.gm })) } : null;
    return ctx;
  }

  /** What this hit would do: the same sums as the Apply button. */
  #work(actor, current) {
    const h = this.hit;
    if (!parseDamage(h.code)) return { bad: true };
    const extra = h.cursed ? 1 : 0;
    const step = damageStep(h.code, Number(h.margin) || 0, extra);
    let hit = asKind({ step, code: h.code, margin: Number(h.margin) || 0, extra, ap: h.ap }, h.kind);
    if (h.cursed) hit = { ...hit, cursed: true };
    const felt = hitAgainst(hit, actor);
    if (felt.immune) return { immune: true, note: felt.note, hit };
    const wall = defencesAgainst(hit, actor);
    const s = actor.system;
    const r = resolveHit({ step: felt.step, ap: hit.ap, armour: wall.armour, protection: wall.protection, current, ignore: s.ignore ?? 0, lives: s.lives ?? 1, killsTaken: s.killsTaken ?? 0 });
    const breaks = s.breaksAt < 6 && r.after >= s.breaksAt && r.after < 5 && current < s.breaksAt;
    return {
      hit, dealt: HM.steps[felt.step], reduced: r.reduced, word: wall.word, landed: r.landed >= 1 ? HM.steps[r.landed] : "nothing",
      before: HM.steps[current], after: HM.steps[r.after], hurt: r.after > current, killed: r.after === 5, breaks,
      note: [felt.note, r.note].filter(Boolean).join(" ")
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    el.querySelector("[name=roster]")?.addEventListener("change", async ev => {
      this.rosterUuid = ev.currentTarget.value; this.tokenId = null; this.hit.step = null;
      this.rosterActor = this.rosterUuid ? await fromUuid(this.rosterUuid) : null;
      this.render();
    });
    el.querySelectorAll("[data-hit]").forEach(f => f.addEventListener("change", ev => {
      const k = ev.currentTarget.dataset.hit;
      const v = ev.currentTarget.type === "checkbox" ? ev.currentTarget.checked : ev.currentTarget.value;
      this.hit[k] = k === "step" ? Number(v) : k === "margin" ? Number(v) || 0 : k === "code" ? String(v).trim().toUpperCase() : v;
      this.render();
    }));
  }

  static #onPickToken(event, target) {
    this.tokenId = target.dataset.id; this.hit.step = null;
    const t = canvas.tokens?.get(this.tokenId);
    if (t) { t.control({ releaseOthers: true }); canvas.animatePan({ x: t.center.x, y: t.center.y, duration: 250 }); }
    this.render();
  }

  static async #onApply() {
    const tgt = this.#target();
    if (!tgt?.token) return;
    const r = this.#work(tgt.actor, tgt.actor.system.wounds?.value ?? 0);
    if (r.bad) return;
    await game.harrowmere.applyHit({ ...r.hit, label: "Table companion" }, [tgt.actor]);
    this.hit.step = null;
    this.render();
  }

  static async #onRollLoot() {
    const tgt = this.#target();
    const kind = tgt ? lootKind(tgt.actor) : null;
    if (!kind) return;
    const row = LOOT[kind];
    const roll = await new Roll(`1d${row.finds.length}`).evaluate();
    const f = row.finds[roll.total - 1];
    let coin = "";
    if (f.coin) { const c = await new Roll(/d/.test(f.coin) ? f.coin : `${f.coin}`).evaluate(); coin = ` (${c.total} silver coin${c.total === 1 ? "" : "s"})`; }
    ChatMessage.create({ speaker: { alias: "Harrowmere" }, whisper: [game.user.id],
      content: `<div class="hm-roll"><p><b>${esc(row.name)}, d${row.finds.length}: ${roll.total}.</b> ${esc(f.name)}${coin}.</p><p class="hm-hint">${esc(row.catch)}${row.gmCatch ? ` <b>GM:</b> ${esc(row.gmCatch)}` : ""}</p></div>` });
  }

  static async #onOdd() {
    const roll = await new Roll(`1d${ODD.length}`).evaluate();
    ChatMessage.create({ speaker: { alias: "Harrowmere" }, whisper: [game.user.id], content: `<div class="hm-roll"><p><b>Odd find, d6: ${roll.total}.</b> ${esc(ODD[roll.total - 1])}.</p></div>` });
  }

  async close(options) { TableCompanion.instance = null; return super.close(options); }
}

export function registerTableHooks() {
  Hooks.on("controlToken", (t, on) => { if (on) TableCompanion.instance?.follow(); });
  for (const h of ["updateActor", "updateToken", "createToken", "deleteToken"]) Hooks.on(h, () => TableCompanion.instance?.render());
  Hooks.on("canvasReady", () => {
    TableCompanion.instance?.render();
    if (game.user.isGM && canvas.scene?.getFlag(HM.id, "gmTable")) TableCompanion.open();
  });
}
