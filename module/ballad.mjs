import { HM } from "./config.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

/**
 * The Ballad of Harrowmere as a song sheet everyone can open.
 * The verses stay in the siege setting (siege.ballad). Players write the open verse
 * (the one for the night just gone) themselves; their edits go through the GM's client.
 * A verse is sealed at the next dawn, and then only the GM can change it.
 */
export const Ballad = {
  verses() { return game.harrowmere.siege.get().ballad ?? []; },

  /** Players may change a verse that isn't sealed; the GM may change anything. */
  canEdit(v, user = game.user) { return !!v && (user.isGM || !v.sealed); },

  request(op, args = {}) {
    if (game.user.isGM) return this.apply(op, args, game.user.id);
    if (!game.users.activeGM) return ui.notifications.warn("The GM needs to be online to write in the Ballad.");
    game.socket.emit(`system.${HM.id}`, { type: "ballad", userId: game.user.id, op, args });
  },

  /** Runs on the GM's client. */
  async apply(op, args, userId) {
    if (!game.user.isGM) return;
    const user = game.users.get(userId);
    if (!user) return;
    const S = game.harrowmere.siege;
    const s = S.get();
    s.ballad ??= [];
    if (op === "add") {
      // Players may start a verse only when no verse is open.
      if (!user.isGM && s.ballad.some(b => !b.sealed)) return;
      s.ballad.push({ night: (HM.phases[s.phase] ?? "").startsWith("Night") ? HM.phases[s.phase] : (HM.phases[Math.max(0, s.phase - 1)] ?? ""), villager: "", line: "", used: false, by: "" });
      return S.set(s);
    }
    const v = s.ballad[Number(args.i)];
    if (!v || !this.canEdit(v, user)) return;
    if (op === "write") {
      for (const k of ["night", "villager", "line"]) {
        if (k === "night" && !user.isGM) continue;
        if (typeof args[k] === "string") v[k] = args[k].slice(0, k === "line" ? 400 : 80);
      }
      if (typeof args.line === "string") v.by = user.name;
      return S.set(s);
    }
    if (op === "used") { v.used = !!args.used; return S.set(s); }
    if (op === "seal" && user.isGM) { v.sealed = !!args.sealed; return S.set(s); }
    if (op === "delete" && user.isGM) { s.ballad.splice(Number(args.i), 1); return S.set(s); }
  },

  /** Post the whole song to chat. */
  async sing() {
    const lines = this.verses().filter(b => b.line);
    if (!lines.length) return ui.notifications.warn("The Ballad has no verses yet.");
    return ChatMessage.create({
      speaker: { alias: "Harrowmere" },
      content: `<div class="hm-roll hm-card hm-story hm-ballad-chat"><header><h3>The Ballad of Harrowmere</h3></header>${lines.map(b =>
        `<p><i>${esc(b.line)}</i><br><small>${esc(b.night)}${b.villager ? `, ${esc(b.villager)}` : ""}</small></p>`).join("")}</div>`
    });
  }
};

export function registerBalladHooks() {
  Hooks.on("updateSetting", s => { if (s.key === `${HM.id}.siege`) BalladSheet.instance?.refresh(); });
}

export class BalladSheet extends HandlebarsApplicationMixin(ApplicationV2) {
  static instance = null;

  static open() {
    if (!this.instance) this.instance = new BalladSheet();
    return this.instance.render({ force: true });
  }

  static DEFAULT_OPTIONS = {
    id: "harrowmere-ballad",
    classes: ["harrowmere", "hm-songsheet"],
    window: { title: "The Ballad of Harrowmere", icon: "fa-solid fa-music", resizable: true },
    position: { width: 560, height: 680 },
    actions: {
      add: () => Ballad.request("add"),
      sing: () => Ballad.sing(),
      seal: BalladSheet.#onSeal,
      del: BalladSheet.#onDelete
    }
  };

  static PARTS = { main: { template: "systems/harrowmere/templates/ballad.hbs", scrollable: [".hm-song"] } };

  #waiting = false;

  /** Re-render when the song changes, but never under someone's pen. */
  refresh() {
    if (!this.rendered) return;
    const a = document.activeElement;
    if (a && this.element.contains(a) && a.matches("input, textarea")) { this.#waiting = true; return; }
    this.render();
  }

  async _prepareContext() {
    const verses = Ballad.verses();
    const gm = game.user.isGM;
    const villagers = game.actors.filter(a => a.type === "villager" && a.hasPlayerOwner).map(a => a.name).sort();
    const rows = verses.map((v, i) => ({
      ...v, i, num: i + 1, edit: Ballad.canEdit(v), open: !v.sealed,
      mine: !gm && !v.sealed
    }));
    return {
      gm, rows, villagers,
      any: rows.length > 0,
      canAdd: gm || !rows.some(r => r.open),
      written: rows.filter(r => r.line).length
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    el.querySelectorAll("[data-verse-field]").forEach(f => {
      f.addEventListener("change", ev => {
        const i = Number(ev.currentTarget.closest("[data-i]").dataset.i);
        Ballad.request("write", { i, [ev.currentTarget.dataset.verseField]: ev.currentTarget.value.trim() });
      });
    });
    el.querySelectorAll("[data-verse-used]").forEach(f => f.addEventListener("change", ev => {
      const i = Number(ev.currentTarget.closest("[data-i]").dataset.i);
      Ballad.request("used", { i, used: ev.currentTarget.checked });
    }));
    el.addEventListener("focusout", () => {
      setTimeout(() => {
        if (!this.#waiting) return;
        const a = document.activeElement;
        if (a && this.element?.contains(a) && a.matches("input, textarea")) return;
        this.#waiting = false;
        this.render();
      }, 50);
    });
  }

  static #onSeal(event, target) {
    const i = Number(target.closest("[data-i]").dataset.i);
    const v = Ballad.verses()[i];
    return Ballad.request("seal", { i, sealed: !v?.sealed });
  }

  static async #onDelete(event, target) {
    const i = Number(target.closest("[data-i]").dataset.i);
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Strike out a verse" }, content: "<p>Remove this verse from the Ballad?</p>", rejectClose: false });
    if (ok) return Ballad.request("delete", { i });
  }

  async close(options) {
    BalladSheet.instance = null;
    return super.close(options);
  }
}
