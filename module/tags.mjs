import { HM, damageStep } from "./config.mjs";

/*
 * Blessed and cursed weapons, beside armour-piercing.
 * Blessed: one step harder against the dead, Hornkin and things from the Other Side, and it hurts what ordinary steel can't.
 * Cursed: one step harder against everyone and counts as witchery, but a natural 20 gives the wielder a Mark.
 * A weapon is never both.
 */

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const DialogV2 = () => foundry.applications.api.DialogV2;

export const NATURES = { auto: "Work it out (name and faction)", none: "Ordinary flesh and blood", dead: "The dead or undying", hornkin: "Hornkin", other: "From the Other Side" };
export const HURT_BY = { auto: "Work it out (from the notes)", none: "Anything", witchery: "Only fire, blessed weapons, witchery", holy: "Only fire and blessed weapons", spirit: "Only blessed weapons and witchery (not fire)" };
export const LASTS = { 0: "Always", 1: "Until dawn", 2: "Until the dawn after next" };
export const ONLY_LINE = { witchery: "only fire, blessed weapons and witchery hurt it.", holy: "only fire and blessed weapons hurt it.", spirit: "only blessed weapons and witchery hurt it. Fire passes through." };
export const HIT_KINDS = { steel: "Steel, shot, blast or gas", fire: "Fire", blessed: "Blessed weapon or holy water", witchery: "Witchery" };

/** What a target is, for blessed weapons: "dead", "hornkin", "other", "oldblood" or "none". */
export function natureOf(actor) {
  if (actor?.type === "villager") return actor.items?.some(i => i.type === "gift" && i.system.kind === "oldblood") ? "oldblood" : "none";
  const s = actor?.system ?? {};
  if (s.nature && s.nature !== "auto") return s.nature;
  const name = actor?.name ?? "", faction = s.faction ?? "";
  if (/lesser thing|greater thing|the vessel|unmaker|hungry host|brandt-child|child of ash/i.test(name) || /^the other side$/i.test(faction.trim())) return "other";
  if (/hornkin/i.test(faction)) return "hornkin";
  // Charmed people and living beasts serve the Countess, but they aren't dead.
  if (/countess|\bdead\b/i.test(faction) && !/charmed|thrall|grave-bats|wolves/i.test(name)) return "dead";
  return "none";
}

/** What can hurt a target: "none" (anything), "witchery", "holy" or "spirit" (blessed steel and witchery, never fire). */
export function hurtOnlyBy(actor) {
  const s = actor?.system ?? {};
  if (actor?.type !== "npc") return "none";
  if (s.hurtBy && s.hurtBy !== "auto") return s.hurtBy;
  const notes = String(s.notes ?? "").replace(/<[^>]+>/g, " ");
  if (/hurt only by fire, blessed weapons and witchery/i.test(notes)) return "witchery";
  if (/hurt only by witchery and blessed steel/i.test(notes)) return "spirit";
  if (/only blessed weapons, fire or sunlight|fire and blessed steel only/i.test(notes)) return "holy";
  return "none";
}

const healsEachRound = actor => actor?.type === "npc" && /heals a step each round/i.test(String(actor.system?.notes ?? ""));

/** True if this hit can do this target any harm at all. Hits rolled before these tags existed always can. */
export function canHurt(hit, actor) {
  if (!hit.kind) return true;
  const only = hurtOnlyBy(actor);
  if (only === "none" || hit.blessed || hit.holy) return true;
  if (only === "spirit") return !!(hit.cursed || hit.kind === "witchery");
  if (hit.fire) return true;
  return only === "witchery" && (hit.cursed || hit.kind === "witchery");
}

/** The hit as this target feels it: the step it deals, whether it can hurt at all, and a line to say why. */
export function hitAgainst(hit, actor) {
  if (!canHurt(hit, actor)) {
    return { step: 0, immune: true, note: `No harm: ${ONLY_LINE[hurtOnlyBy(actor)] ?? ONLY_LINE.witchery}` };
  }
  let step = hit.step, note = "";
  if (hit.blessed && natureOf(actor) !== "none") {
    const harder = hit.code ? damageStep(hit.code, hit.margin ?? 0, (hit.extra ?? 0) + 1) : Math.min(5, step + 1);
    note = harder > step ? "Blessed: one step harder." : "Blessed: already at the weapon's last step.";
    step = Math.max(step, harder);
  }
  const lasting = (hit.blessed || hit.holy || hit.fire) && healsEachRound(actor) ? " It can't heal this wound by itself." : "";
  return { step, immune: false, note, lasting };
}

/**
 * What stands between this hit and this target.
 * Armour stops blows, shot and blades, but not witchery. Protection stops witchery, and is never halved.
 * Both count against a cursed weapon, or against the claws of a thing from the Other Side.
 */
export function defencesAgainst(hit, actor) {
  const s = actor?.system ?? {}, armour = s.armour ?? 0, protection = s.protection ?? 0;
  if (hit.cursed || hit.otherSide) return { armour, protection, word: "armour and protection" };
  if (hit.kind === "witchery") return { armour: 0, protection, word: "protection" };
  return { armour, protection: 0, word: "armour" };
}

/** Change what kind of hit it was, from the Apply window. */
export function asKind(hit, kind) {
  if (!kind) return hit;
  return { ...hit, kind: kind === "witchery" ? "witchery" : "weapon", fire: kind === "fire", blessed: kind === "blessed", holy: false, cursed: false, otherSide: false };
}

/** Weapons named for fire (a torch, a firebomb) hurt what fire hurts. "Firearm" doesn't count. */
export const isFire = name => /\b(fire(?!arm)|flam|burning|torch)/i.test(String(name ?? ""));

/* -------------------------------------------- */
/*  Blessing, cleaning and wearing off          */
/* -------------------------------------------- */

const canBless = s => !(s.blessed && !s.blessedDawns);

/** Ask which weapon gets a blessing. Resolves to an item, or null. */
export async function pickWeaponToBless(actor) {
  const list = actor.items.filter(i => i.type === "weapon" && !i.system.cursed && canBless(i.system));
  if (!list.length) {
    ui.notifications.warn(`${actor.name} has no weapon this blessing would take on. A cursed weapon must be cleaned by a Lantern rite first.`);
    return null;
  }
  const id = await DialogV2().wait({
    window: { title: "Which weapon is blessed?", icon: "fa-solid fa-sun" },
    content: `<div class="hm-dialog"><div class="form-group"><label>Weapon</label><div class="form-fields"><select name="w">${list.map(i => `<option value="${i.id}">${esc(i.name)}</option>`).join("")}</select></div></div>
      <p class="hint">It counts as blessed until the next dawn.</p></div>`,
    rejectClose: false,
    buttons: [{ action: "ok", label: "Bless it", icon: "fa-solid fa-sun", default: true, callback: (e, b) => b.form.elements.w.value }, { action: "cancel", label: "Cancel" }]
  });
  return actor.items.get(id) ?? null;
}

export const blessItem = (item, dawns = 1) => item.update({ "system.blessed": true, "system.cursed": false, "system.blessedDawns": dawns });

/** Blessing of Arms on the selected tokens: cursed weapons come out ordinary, the rest count as blessed. */
export async function blessSelected(dawns = 1) {
  if (!game.user.isGM) return ui.notifications.warn("The GM selects who was in the band and blesses their weapons.");
  const actors = [...new Set((canvas.tokens?.controlled ?? []).map(t => t.actor).filter(Boolean))];
  if (!actors.length) return ui.notifications.warn("Select the tokens of the band whose weapons were blessed, then press the button again.");
  const rows = [];
  const change = s => s.cursed ? { "system.cursed": false } : canBless(s) ? { "system.blessed": true, "system.blessedDawns": dawns } : null;
  for (const actor of actors) {
    let blessed = 0, cleaned = 0;
    const count = s => { if (s.cursed) cleaned++; else blessed++; };
    const ups = [];
    for (const i of actor.items.filter(i => i.type === "weapon")) {
      const u = change(i.system);
      if (u) ups.push({ _id: i.id, ...u });
      count(i.system);
    }
    if (actor.type === "npc" && actor.system.damage) {
      const u = change(actor.system);
      count(actor.system);
      if (u) await actor.update(u);
    }
    if (ups.length) await actor.updateEmbeddedDocuments("Item", ups);
    rows.push(`<li><b>${esc(actor.name)}</b>: ${[blessed ? `${blessed} blessed` : "", cleaned ? `${cleaned} cleaned of a curse, now ordinary` : ""].filter(Boolean).join(", ") || "no weapons"}</li>`);
  }
  return ChatMessage.create({ speaker: { alias: "Harrowmere" },
    content: `<div class="hm-roll hm-card"><header><h3>Weapons blessed</h3><span class="hm-target">${LASTS[dawns]?.toLowerCase() ?? ""}</span></header><ul>${rows.join("")}</ul></div>` });
}

/** At dawn, count borrowed blessings down and take off the ones that are spent. Returns how many wore off. */
export async function fadeBlessings() {
  const actors = new Set(game.actors);
  for (const scene of game.scenes) for (const t of scene.tokens) if (!t.actorLink && t.actor) actors.add(t.actor);
  let gone = 0;
  const fade = s => {
    if (!s.blessed || !(s.blessedDawns > 0)) return null;
    if (s.blessedDawns > 1) return { "system.blessedDawns": s.blessedDawns - 1 };
    gone++;
    return { "system.blessed": false, "system.blessedDawns": 0 };
  };
  for (const actor of actors) {
    const own = actor.type === "npc" ? fade(actor.system) : null;
    if (own) await actor.update(own);
    const ups = actor.items.filter(i => i.type === "weapon").map(i => ({ i, u: fade(i.system) })).filter(x => x.u).map(x => ({ _id: x.i.id, ...x.u }));
    if (ups.length) await actor.updateEmbeddedDocuments("Item", ups);
  }
  return gone;
}

/** Ticking one tag unticks the other. */
export function registerTagHooks() {
  const exclusive = (doc, changes) => {
    const c = changes.system;
    if (!c || doc.system?.blessed === undefined) return;
    if (c.blessed && !doc.system.blessed) c.cursed = false;
    else if (c.cursed && !doc.system.cursed) { c.blessed = false; c.blessedDawns = 0; }
  };
  Hooks.on("preUpdateItem", exclusive);
  Hooks.on("preUpdateActor", exclusive);
  game.settings.register(HM.id, "weaponTags", { scope: "world", config: false, type: Number, default: 0 });
}

/** Old sentence, new sentence. build/tags-text.mjs puts the same words in the compendiums. */
const SENTENCES = [
  ["One weapon counts as blessed for a day", "One weapon counts as Blessed until the next dawn. It won't take on a cursed weapon"],
  ["Or bless one weapon for a scene", "Or makes one weapon Blessed for a scene"],
  ["One band's weapons count as blessed for a night: +1 damage step against things from the Other Side, Hornkin and the dead.",
    "One band's weapons count as Blessed for a night: +1 damage step against things from the Other Side, Hornkin and the dead. Cursed weapons they carry are cleaned instead, and become ordinary."],
  ["up to the last step (<b>K</b>illed).</li>",
    "up to the last step (<b>K</b>illed). <b>Cursed</b> weapons add one step; so do <b>Blessed</b> ones against the dead, Hornkin and things from the Other Side.</li>"],
  ["Only blessed weapons, fire or sunlight hurt him.</", "Only blessed weapons, fire or sunlight hurt him. Whoever takes his sword has a Cursed weapon.</"],
  ["<b>Hexed cartridges</b> hit one damage step harder.", "<b>Hexed cartridges</b> make the gun a Cursed weapon: it hits one damage step harder and counts as witchery."],
  ["A hit reduced below Snafued does nothing.</p>",
    "A hit reduced below Snafued does nothing.</p>\n<p><b>Blessed</b> weapons: +1 step to the dead, Hornkin and the Other Side, and the Countess can't heal it. <b>Cursed:</b> +1 step to everyone, counts as witchery, and a natural 20 gives the wielder a Mark. Add the step before armour, up to the weapon's last.</p>"]
];
const RULE = "<h2>Blessed and cursed weapons</h2><p><b>Blessed:</b> hurts things ordinary weapons can't, and hits <b>one step harder</b> against the dead, Hornkin and things from the Other Side. The undying can't heal the wound. <b>Cursed:</b> hits <b>everyone</b> one step harder and counts as witchery, but on a natural <b>20</b> you gain a Mark. If a priest or witchfinder sees it: +1 Suspicion. Never both: a Lantern rite cleans a cursed weapon, which makes it ordinary.</p>";

/** Foundry may store an apostrophe as itself or as an entity, so try each spelling. */
export function rewordTags(text) {
  let out = String(text ?? "");
  const spell = s => ["'", "&#x27;", "&#39;"].map(ap => s.replaceAll("'", ap));
  for (const [from, to] of SENTENCES) {
    if (spell(to).some(b => out.includes(b))) continue;
    const at = spell(from).findIndex(a => out.includes(a));
    if (at >= 0) out = out.replaceAll(spell(from)[at], () => spell(to)[at]);
  }
  if (!out.includes("<h2>Blessed and cursed weapons</h2>")) out = out.replace("<h2>Using a gift</h2>", m => RULE + m);
  return out;
}

/** Worlds made before the tags: enemies who carry blessed weapons get the tag, and the rules get the new words, once. */
export async function tagExistingWorld() {
  if (!game.user.isGM || (game.users.activeGM ?? game.user) !== game.user || game.settings.get(HM.id, "weaponTags") >= 1) return;
  const itemUpdates = items => [...items].filter(i => rewordTags(i.system.description) !== (i.system.description ?? ""))
    .map(i => ({ _id: i.id, "system.description": rewordTags(i.system.description) }));
  try {
    for (const journal of game.journal) {
      const pages = [...journal.pages].filter(p => p.text?.content && rewordTags(p.text.content) !== p.text.content)
        .map(p => ({ _id: p.id, "text.content": rewordTags(p.text.content) }));
      if (pages.length) await journal.updateEmbeddedDocuments("JournalEntryPage", pages);
    }
    const loose = itemUpdates(game.items);
    if (loose.length) await Item.updateDocuments(loose);
    for (const actor of game.actors) {
      const owned = itemUpdates(actor.items);
      if (owned.length) await actor.updateEmbeddedDocuments("Item", owned);
      const notes = actor.type === "npc" ? actor.system.notes : "";
      if (notes && rewordTags(notes) !== notes) await actor.update({ "system.notes": rewordTags(notes) });
    }
    for (const actor of game.actors.filter(a => a.type === "npc")) {
      if (/^(witchfinder's men|lantern knights)/i.test(actor.name)) await actor.update({ "system.blessed": true, "system.cursed": false });
      if (/sebald rook/i.test(actor.name) && !actor.items.some(i => i.system.blessed)) await actor.createEmbeddedDocuments("Item", [ROOK_SWORD]);
    }
    await game.settings.set(HM.id, "weaponTags", 1);
  } catch (err) { console.warn("Harrowmere | could not finish tagging blessed weapons; will try again next time", err); }
}

export const ROOK_SWORD = { name: "Blessed sword W3K", type: "weapon", img: "icons/svg/sword.svg",
  system: { damage: "W3K", skill: "", ability: "str", ap: false, blessed: true, blessedDawns: 0, cursed: false, powder: "none", attack: 0, reload: "", price: "", description: "" } };
