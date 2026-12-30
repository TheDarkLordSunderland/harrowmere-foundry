import { HM } from "./config.mjs";
import { reloadRounds, reloadLabel } from "./reload.mjs";
import { quickStart } from "./quickstart.mjs";
import { openKnacks } from "./knacks.mjs";
import { PATHS, pathContext, takeStep, turnBack } from "./paths.mjs";
import { marksContext, wrestle, starve, passOn, doAct } from "./marks.mjs";
import { openRites, performRite, pathRite, usePathPower } from "./rites.mjs";
import { TownDay } from "./town.mjs";
import { quickContext, runQuick, unpinQuick, chooseQuick, bindQuickbar, pinQuick } from "./quick.mjs";
import { CHOICES, choiceOptions, applyChoice, scarContext, addScar, removeScar, rankFor } from "./choices.mjs";
import { NATURES, HURT_BY, LASTS, natureOf, hurtOnlyBy } from "./tags.mjs";
import { rollDying, rollAbility, rollSpecialty, rollWeapon, rollGift, rollNpcAttack, setStep, weaponTarget } from "./rolls.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;
const TextEditorImpl = () => foundry.applications.ux.TextEditor.implementation;
const sortByName = (a, b) => a.name.localeCompare(b.name);

function ladderContext(actor) {
  const cur = actor.system.wounds.value;
  return {
    ladder: HM.steps.map((label, index) => ({ label, index, active: index === cur, passed: index > 0 && index < cur, hint: HM.stepHints[index] })),
    stepHint: `${HM.steps[cur]}: ${HM.stepHints[cur]}`
  };
}

function pickImage(doc) {
  const FP = foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  return new FP({ type: "image", current: doc.img, callback: path => doc.update({ img: path }) }).browse();
}

async function showItemInChat(actor, item) {
  const desc = await TextEditorImpl().enrichHTML(item.system.description ?? "", { relativeTo: item });
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="hm-roll hm-card"><header><h3>${foundry.utils.escapeHTML(item.name)}</h3></header>${desc}</div>`
  });
}

/* -------------------------------------------- */
/*  Shared actor sheet behaviour                */
/* -------------------------------------------- */

class HarrowmereActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["harrowmere", "sheet", "actor"],
    form: { submitOnChange: true },
    window: { resizable: true },
    actions: {
      roll: HarrowmereActorSheet.#onRoll,
      rollItem: HarrowmereActorSheet.#onRollItem,
      setStep: HarrowmereActorSheet.#onSetStep,
      createItem: HarrowmereActorSheet.#onCreateItem,
      editItem: HarrowmereActorSheet.#onEditItem,
      deleteItem: HarrowmereActorSheet.#onDeleteItem,
      showItem: HarrowmereActorSheet.#onShowItem,
      adjust: HarrowmereActorSheet.#onAdjust,
      hmEditImage: HarrowmereActorSheet.#onEditImage
    }
  };

  /** Our own drop handler, so dragging items in works the same on every Foundry version. */
  async _hmDrop(event) {
    const TE = foundry.applications.ux.TextEditor.implementation;
    const data = TE.getDragEventData(event);
    if (!data?.type) return;
    event.preventDefault();
    event.stopPropagation();
    const actor = this.document;
    let docs = [];
    if (data.type === "Item") {
      const item = await Item.implementation.fromDropData(data);
      if (!item || item.parent === actor) return;
      docs = [item];
    } else if (data.type === "Folder") {
      const folder = await fromUuid(data.uuid);
      if (folder?.type !== "Item") return;
      docs = folder.contents?.length ? folder.contents : [];
      if (folder.pack) docs = await Promise.all(docs.map(d => d.uuid ? fromUuid(d.uuid) : d));
    } else return;
    const create = [];
    const upd = {};
    for (const it of docs.filter(Boolean)) {
      const obj = it.toObject();
      delete obj._id; delete obj.folder;
      if (actor.type === "villager" && it.type === "trait") {
        if (it.system.kind === "boon" && !actor.system.boon) upd["system.boon"] = it.name;
        if (it.system.kind === "burden" && !actor.system.burden) upd["system.burden"] = it.name;
      }
      // A second copy of gear just adds to the pile.
      const same = actor.items.find(i => i.type === "gear" && it.type === "gear" && i.name === it.name);
      if (same) { await same.update({ "system.quantity": same.system.quantity + (it.system.quantity || 1) }); continue; }
      create.push(obj);
    }
    if (!foundry.utils.isEmpty(upd)) await actor.update(upd);
    if (create.length) {
      await actor.createEmbeddedDocuments("Item", create);
      ui.notifications.info(`Added ${create.map(c => c.name).join(", ")} to ${actor.name}.`);
    }
  }

  _itemFrom(target) {
    const id = target.closest("[data-item-id]")?.dataset.itemId;
    return id ? this.document.items.get(id) : null;
  }

  static #onRoll(event, target) { return rollAbility(this.document, target.dataset.roll); }

  static #onRollItem(event, target) {
    const item = this._itemFrom(target);
    if (!item) return;
    if (item.type === "weapon") return rollWeapon(this.document, item);
    if (item.type === "specialty") return rollSpecialty(this.document, item);
    if (item.type === "gift") return rollGift(this.document, item);
    return item.sheet.render(true);
  }

  static #onSetStep(event, target) {
    if (!this.isEditable) return;
    return setStep(this.document, Number(target.dataset.step));
  }

  static async #onCreateItem(event, target) {
    const type = target.dataset.type;
    const names = { weapon: "New weapon", armour: "New armour", specialty: "New specialty", gift: "New gift", gear: "New gear", trait: "New trait" };
    const [item] = await this.document.createEmbeddedDocuments("Item", [{ name: names[type] ?? "New item", type }]);
    item?.sheet.render(true);
  }

  static #onEditItem(event, target) { this._itemFrom(target)?.sheet.render(true); }

  static async #onDeleteItem(event, target) {
    const item = this._itemFrom(target);
    if (!item) return;
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Delete" }, content: `<p>Delete <b>${foundry.utils.escapeHTML(item.name)}</b>?</p>`, rejectClose: false });
    if (ok) await item.delete();
  }

  static #onShowItem(event, target) {
    const item = this._itemFrom(target);
    if (item) return showItemInChat(this.document, item);
  }

  static #onAdjust(event, target) {
    const path = target.dataset.field;
    const cur = Number(foundry.utils.getProperty(this.document, path)) || 0;
    const max = target.dataset.max !== undefined ? Number(target.dataset.max) : Infinity;
    return this.document.update({ [path]: Math.min(max, Math.max(0, cur + Number(target.dataset.delta))) });
  }

  static #onEditImage() { if (this.isEditable) return pickImage(this.document); }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const zone = this.element.querySelector(".hm-sheet");
    if (zone && this.isEditable) {
      zone.addEventListener("dragover", ev => { ev.preventDefault(); zone.classList.add("hm-dragover"); });
      zone.addEventListener("dragleave", ev => { if (!zone.contains(ev.relatedTarget)) zone.classList.remove("hm-dragover"); });
      zone.addEventListener("drop", ev => { zone.classList.remove("hm-dragover"); this._hmDrop(ev); });
    }
    this.element.querySelectorAll("input.hm-equip").forEach(box => {
      box.addEventListener("change", ev => {
        ev.stopPropagation();
        const item = this._itemFrom(box);
        item?.update({ "system.equipped": box.checked });
      });
    });
  }
}

/* -------------------------------------------- */
/*  Villager                                    */
/* -------------------------------------------- */

export class VillagerSheet extends HarrowmereActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["villager"],
    position: { width: 720, height: 860 },
    actions: { hmTab: VillagerSheet.#onTab, quickStart: VillagerSheet.#onQuickStart, knacks: VillagerSheet.#onKnacks, takeStep: VillagerSheet.#onTakeStep, removeScar: VillagerSheet.#onRemoveScar, nights: VillagerSheet.#onNights, dying: VillagerSheet.#onDying, stabilise: VillagerSheet.#onStabilise, rites: VillagerSheet.#onRites, pathRite: VillagerSheet.#onPathRite, pathPower: VillagerSheet.#onPathPower, town: VillagerSheet.#onTown,
      wrestle: VillagerSheet.#onWrestle, starve: VillagerSheet.#onStarve, passOn: VillagerSheet.#onPassOn, act: VillagerSheet.#onAct, turnBack: VillagerSheet.#onTurnBack,
      quick: VillagerSheet.#onQuick, quickAdd: VillagerSheet.#onQuickAdd, quickRemove: VillagerSheet.#onQuickRemove, quickPin: VillagerSheet.#onQuickPin }
  };

  static PARTS = { sheet: { template: "systems/harrowmere/templates/villager.hbs", scrollable: [".hm-body"] } };

  _tab = "main";

  static #onQuickStart() { if (this.isEditable) return quickStart(this.document); }
  static #onRemoveScar(event, target) { if (this.isEditable) return removeScar(this.document, Number(target.dataset.i)); }
  /** Nights survived by hand: the rank (and so reload speed) follows, as it does at dawn. */
  static #onNights(event, target) {
    if (!this.isEditable) return;
    const s = this.document.system;
    const nights = Math.max(0, s.nights + Number(target.dataset.delta));
    const order = ["", "blooded", "veteran", "captain"];
    let rank = rankFor(nights, s.rank);
    // Going up never lowers a rank the GM set by hand.
    if (Number(target.dataset.delta) > 0 && order.indexOf(s.rank) > order.indexOf(rank)) rank = s.rank;
    return this.document.update({ "system.nights": nights, "system.rank": rank });
  }
  static #onDying() { return rollDying(this.document); }
  static async #onStabilise() {
    const a = this.document, on = !a.getFlag("harrowmere", "stable");
    await a.setFlag("harrowmere", "stable", on);
    if (on) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: a }),
      content: `<div class="hm-roll hm-card"><header><h3>${foundry.utils.escapeHTML(a.name)} is stabilised</h3></header><p>No longer dying. Still Down until they heal: rest through a whole phase to heal one step.</p></div>` });
  }
  static #onRites() { return openRites(this.document); }
  static #onPathRite(event, target) { return performRite(this.document, pathRite(this.document.system.path, Number(target.dataset.step))); }
  static #onPathPower(event, target) { return usePathPower(this.document, this.document.system.path, Number(target.dataset.step)); }
  static #onWrestle() { if (this.isEditable) return wrestle(this.document); }
  static #onStarve() { if (this.isEditable) return starve(this.document); }
  static #onPassOn() { if (this.isEditable) return passOn(this.document); }
  static #onTurnBack() { if (this.isEditable) return turnBack(this.document); }
  static #onAct(event, target) {
    const i = Number(target.dataset.act);
    if (this.isEditable) return doAct(this.document, i, PATHS[this.document.system.path].acts[i]);
  }
  static #onTown() { return TownDay.open(this.document.id); }
  static #onQuick(event, target) { return runQuick(this.document, Number(target.closest("[data-quick]").dataset.quick)); }
  static #onQuickAdd() { if (this.isEditable) return chooseQuick(this.document); }
  static #onQuickRemove(event, target) { event.stopPropagation(); if (this.isEditable) return unpinQuick(this.document, Number(target.closest("[data-quick]").dataset.quick)); }
  static #onQuickPin(event, target) { const item = this._itemFrom(target); if (item && this.isEditable) return pinQuick(this.document, { kind: "item", id: item.id }); }
  static #onKnacks() { if (this.isEditable) return openKnacks(this.document); }
  static async #onTakeStep(event, target) {
    if (!this.isEditable) return;
    const a = this.document, i = Number(target.dataset.step);
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Take a path step" },
      content: `<p>Take step ${i + 1} at dawn, instead of a knack? Its price is paid now.</p>`, rejectClose: false });
    if (ok) return takeStep(a, a.system.path, i, { why: "Taken at dawn instead of a knack." });
  }

  _onRender(context, options) {
    super._onRender(context, options);
    // Dropdowns save themselves (they have no name, so the form ignores them).
    this.element.querySelectorAll("select[data-hm-choice]").forEach(sel => sel.addEventListener("change", ev => {
      ev.stopPropagation();
      if (this.isEditable) applyChoice(this.document, sel.dataset.hmChoice, sel.value);
    }));
    bindQuickbar(this);
    this.element.querySelector("select[data-hm-scar]")?.addEventListener("change", ev => {
      ev.stopPropagation();
      if (this.isEditable && ev.target.value) addScar(this.document, ev.target.value);
    });
  }

  static #onTab(event, target) {
    this._tab = target.dataset.tab;
    this.element.querySelectorAll(".hm-tabs a").forEach(a => a.classList.toggle("active", a.dataset.tab === this._tab));
    this.element.querySelectorAll(".hm-tab").forEach(t => t.classList.toggle("active", t.dataset.tab === this._tab));
  }

  async _prepareContext(options) {
    const ctx = await super._prepareContext(options);
    const actor = this.document;
    const items = actor.items.contents;
    const of = t => items.filter(i => i.type === t).sort(sortByName);
    Object.assign(ctx, {
      actor, system: actor.system, tab: this._tab, editable: this.isEditable,
      abilities: Object.entries(HM.abilities).map(([key, a]) => ({ key, ...a, value: actor.system.abilities[key].value })),
      specialties: of("specialty").sort((a, b) => (a.system.kind === "weakness") - (b.system.kind === "weakness") || a.name.localeCompare(b.name))
        .map(i => ({ id: i.id, name: i.name, system: i.system, abilityLabel: HM.abilities[i.system.ability]?.abbr ?? "", kindLabel: (HM.specialtyKinds[i.system.kind] ?? "").split(" (")[0] })),
      weapons: of("weapon").map(i => ({ id: i.id, name: i.name, system: i.system, reload: reloadLabel(reloadRounds(actor, i)), ...weaponTarget(actor, i) })),
      armours: of("armour"),
      gifts: of("gift").map(i => ({ id: i.id, name: i.name, system: i.system, kindLabel: HM.giftKinds[i.system.kind] ?? "" })),
      traits: of("trait").map(i => ({ id: i.id, name: i.name, system: i.system, kindLabel: HM.traitKinds[i.system.kind] ?? "" })),
      gear: of("gear"),
      ranks: HM.ranks, paths: HM.paths, blank: items.length === 0,
      down: actor.system.wounds.value === 4, stable: !!actor.getFlag("harrowmere", "stable"),
      quick: quickContext(actor),
      pathInfo: pathContext(actor), marks: marksContext(actor), pathLocked: !!actor.system.path && !game.user.isGM, scars: scarContext(actor),
      choice: Object.fromEntries(Object.keys(CHOICES).map(k => [k, choiceOptions(k, actor.system[k])])),
      ...ladderContext(actor)
    });
    return ctx;
  }
}

/* -------------------------------------------- */
/*  NPC                                         */
/* -------------------------------------------- */

function tagNote(actor) {
  const n = natureOf(actor), h = hurtOnlyBy(actor);
  return [n !== "none" ? `${NATURES[n]}: blessed weapons hit it one step harder.` : "", h !== "none" ? `${HURT_BY[h]} can hurt it.` : ""].filter(Boolean).join(" ");
}

export class NpcSheet extends HarrowmereActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["npc"],
    position: { width: 640, height: 760 },
    actions: { npcAttack: NpcSheet.#onAttack, toggleNotes: NpcSheet.#onToggleNotes }
  };

  static PARTS = { sheet: { template: "systems/harrowmere/templates/npc.hbs", scrollable: [".hm-body"] } };

  _editNotes = false;

  static #onAttack() { return rollNpcAttack(this.document); }
  static #onToggleNotes() { this._editNotes = !this._editNotes; this.render(); }

  async _prepareContext(options) {
    const ctx = await super._prepareContext(options);
    const actor = this.document;
    const s = actor.system;
    const labels = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma", power: "Power", stealth: "Stealth" };
    const pen = HM.stepPenalty[s.wounds.value] ?? 0;
    Object.assign(ctx, {
      actor, system: s, editable: this.isEditable, editNotes: this._editNotes && this.isEditable,
      breaks: HM.breaksAt, ignores: HM.ignoreOptions, natures: NATURES, hurtBy: HURT_BY, tagNote: tagNote(actor), livesOpts: { 1: "Once", 2: "Twice", 3: "Three times" },
      others: Object.entries(labels).map(([key, label]) => ({ key, label, value: s.stats[key] })),
      attacks: actor.items.filter(i => i.type === "weapon").sort(sortByName).map(i => ({
        id: i.id, name: i.name, system: i.system, target: i.system.attack || s.attack,
        plain: foundry.utils.escapeHTML((i.system.description ?? "").replace(/<[^>]+>/g, " ").trim())
      })),
      gifts: actor.items.filter(i => i.type === "gift").sort(sortByName),
      notesHTML: await TextEditorImpl().enrichHTML(s.notes || "<p><i>No notes.</i></p>", { relativeTo: actor }),
      attackNote: pen ? `${HM.steps[s.wounds.value]}: ${pen} to attack (taken off in the roll box).` : "",
      ...ladderContext(actor)
    });
    return ctx;
  }
}

/* -------------------------------------------- */
/*  Items                                       */
/* -------------------------------------------- */

export class HarrowmereItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["harrowmere", "sheet", "item"],
    position: { width: 520, height: 560 },
    form: { submitOnChange: true },
    window: { resizable: true },
    actions: {
      toggleNotes: HarrowmereItemSheet.#onToggleNotes,
      hmEditImage: HarrowmereItemSheet.#onEditImage
    }
  };

  static PARTS = { sheet: { template: "systems/harrowmere/templates/item.hbs", scrollable: [".hm-body"] } };

  _editNotes = false;

  static #onToggleNotes() { this._editNotes = !this._editNotes; this.render(); }
  static #onEditImage() { if (this.isEditable) return pickImage(this.document); }

  async _prepareContext(options) {
    const ctx = await super._prepareContext(options);
    const item = this.document;
    const types = { weapon: "Weapon", armour: "Armour", specialty: "Specialty", gift: "Gift", gear: "Gear", trait: "Trait or card" };
    Object.assign(ctx, {
      item, system: item.system, editable: this.isEditable, lasts: LASTS,
      editNotes: this._editNotes && this.isEditable,
      typeLabel: types[item.type] ?? item.type,
      abilityOpts: Object.fromEntries(Object.entries(HM.abilities).map(([k, a]) => [k, a.label])),
      giftRolls: { power: "Power", ...Object.fromEntries(Object.entries(HM.abilities).map(([k, a]) => [k, a.label])) },
      powderOpts: HM.powder, specKinds: HM.specialtyKinds, giftKinds: HM.giftKinds, traitKinds: HM.traitKinds,
      descriptionHTML: await TextEditorImpl().enrichHTML(item.system.description || "<p><i>No description.</i></p>", { relativeTo: item })
    });
    return ctx;
  }
}
