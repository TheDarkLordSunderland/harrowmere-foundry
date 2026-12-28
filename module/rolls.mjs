import { summon } from "./summons.mjs";
import { HM, damageStep, parseDamage, resolveHit } from "./config.mjs";
import { reloadRounds } from "./reload.mjs";
import { hitAgainst, defencesAgainst, natureOf, canHurt, hurtOnlyBy, asKind, isFire, HIT_KINDS, blessSelected } from "./tags.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const DialogV2 = () => foundry.applications.api.DialogV2;

/**
 * Ask for modifiers, roll a d20 under the target, and post the result.
 * @param {object} o
 * @param {Actor} [o.actor]
 * @param {string} o.label           What is being rolled
 * @param {number} o.target          The number to roll under
 * @param {boolean} [o.physical]     Apply the wound penalty
 * @param {string} [o.damage]        Damage code for attacks
 * @param {boolean} [o.ap]           Armour-piercing
 * @param {boolean} [o.blessed]     Blessed: a step harder against the dead, Hornkin and the Other Side
 * @param {boolean} [o.cursed]      Cursed: a step harder against everyone; a natural 20 gives the wielder a Mark
 * @param {boolean} [o.fire]        The attack is fire
 * @param {number} [o.misfireOn]     Natural roll at or above which a gun misfires
 * @param {object} [o.gift]          {drainOptions:number[], drain:number, backlashOn:number, item}
 * @param {number} [o.reload]        Rounds the gun takes to reload, shown on the card
 * @param {string[]} [o.whisper]    Only these users see the card
 * @param {boolean} [o.fast]         Skip the dialog
 * @param {number}  [o.table]        A d20 result rolled on real dice at the table
 */
export async function rollCheck(o) {
  const actor = o.actor ?? null;
  const isVillager = actor?.type === "villager";
  const step = actor?.system.wounds?.value ?? 0;
  const woundMod = o.physical ? (HM.stepPenalty[step] ?? 0) : 0;
  const grit = isVillager ? actor.system.grit : 0;
  const maxOwnGrit = Math.min(5, grit);

  let mods = { mod: woundMod + (o.mod ?? 0), ownGrit: 0, friendGrit: 0, friends: 0, dread: 0, extra: 0, drain: o.gift?.drain === "bleed" ? 0 : (o.gift?.drain ?? 0), bleed: o.gift?.drain === "bleed" };
  if (!o.fast) {
    const res = await rollDialog(o, { woundMod, maxOwnGrit, step, isVillager });
    if (!res) return null;
    mods = res;
  }

  // Pull together: every helper on a roll that already has Dread on it adds +1 free.
  const helpers = (mods.ownGrit > 0 ? 1 : 0) + Math.max(0, mods.friends);
  const together = mods.dread > 0 ? helpers : 0;
  const total = o.target + mods.mod + mods.ownGrit + mods.friendGrit + together - mods.dread;

  // A number rolled on a real d20 at the table, or the laptop rolls.
  if (mods.table !== null && mods.table !== undefined && !(Number.isInteger(mods.table) && mods.table >= 1 && mods.table <= 20)) {
    ui.notifications.warn("A d20 shows 1 to 20. Roll again with the number from the die.");
    return null;
  }
  const tableRoll = Number.isInteger(mods.table) && mods.table >= 1 && mods.table <= 20 ? mods.table : (Number.isInteger(o.table) ? o.table : null);
  const roll = tableRoll ? await tableD20(tableRoll) : await new Roll("1d20").evaluate();
  const n = roll.total;
  const margin = total - n;
  const success = n !== 20 && n <= total;
  const stylish = success && margin >= 5;
  const complication = n === 20 || margin <= -5;

  const lines = [];
  const parts = [`${o.target} base`];
  if (mods.mod) parts.push(`${mods.mod > 0 ? "+" : ""}${mods.mod} situation`);
  if (mods.ownGrit) parts.push(`+${mods.ownGrit} own Grit`);
  if (mods.friendGrit) parts.push(`+${mods.friendGrit} friends' Grit`);
  if (together) parts.push(`+${together} pulling together`);
  if (mods.dread) parts.push(`-${mods.dread} Dread`);

  let verdict = success ? (stylish ? "Stylish success" : "Success") : "Failure";
  if (complication) lines.push(`<p class="hm-warn"><i class="fa-solid fa-triangle-exclamation"></i> Something else goes wrong. The GM gains 1 Dread.</p>`);

  // Guns
  let misfire = null;
  if (o.misfireOn && n >= o.misfireOn) {
    const d6 = await new Roll("1d6").evaluate();
    const r = d6.total;
    misfire = r <= 3 ? "flash in the pan: reload" : r <= 5 ? "hang-fire: it goes off next round, wherever it's pointing" : "the barrel bursts: W4M to the shooter";
    lines.push(`<p class="hm-warn"><b>Misfire!</b> d6 = ${r}: ${misfire}.</p>`);
  }

  if (o.reload) lines.push(`<p>Once it's empty, it takes <b>${o.reload} round${o.reload === 1 ? "" : "s"}</b> to reload.</p>`);

  // Gifts
  if (o.gift) {
    if (o.gift.backlashOn && n >= o.gift.backlashOn) lines.push(`<p class="hm-warn"><b>Backlash!</b> The gift turns on its user (${o.gift.backlashOn}-20).</p>`);
    if (mods.drain > 0 && o.gift.free) lines.push(`<p><b>No Power drained</b>: you won the wrestle with the voice.</p>`);
    else if (mods.drain > 0) lines.push(`<p>Power drained: <b>${mods.drain}</b>. It comes back at dawn.</p>`);
    if (mods.bleed) lines.push(`<p class="hm-warn">Bled for it instead of draining Power: <b>+1 Suspicion</b>, seen or not.</p>`);
    if (complication && isVillager) lines.push(`<p class="hm-warn"><b>Backfire!</b> The gift goes wrong, and ${foundry.utils.escapeHTML(actor.name)} gains a Mark.</p>`);
  }

  if (o.cursed && n === 20 && isVillager) lines.push(`<p class="hm-warn"><b>The curse bites.</b> ${esc(actor.name)} gains a Mark.</p>`);

  // Damage (a gift's damage can depend on how hard it was pushed)
  if (!o.damage && o.gift?.damageBy) o = { ...o, damage: o.gift.damageBy[mods.drain] ?? o.gift.damageBy.any ?? null };
  let hit = null;
  if (o.damage && success && !misfire) {
    const extra = mods.extra + (o.cursed ? 1 : 0);
    const s = damageStep(o.damage, margin, extra);
    if (s) {
      hit = { step: s, ap: !!o.ap, label: o.label, code: o.damage, margin, extra, blessed: !!o.blessed, cursed: !!o.cursed, fire: !!o.fire, holy: !!o.gift?.holy, otherSide: !o.gift && natureOf(actor) === "other", kind: o.gift && !o.gift.blow ? "witchery" : "weapon" };
      const d = parseDamage(o.damage);
      lines.push(`<div class="hm-damage"><span class="hm-dmg-step s${s}">${HM.steps[s]}</span>
        <span class="hm-dmg-math">${esc(o.damage.toUpperCase())}: ${HM.steps[d.min]} +${Math.floor(Math.max(0, margin) / d.boost)} for margin${mods.extra ? ` +${mods.extra} extra` : ""}${o.cursed ? " +1 cursed" : ""}${o.ap ? " · armour-piercing" : ""}${o.blessed ? " · blessed" : ""}</span></div>`);
      if (o.blessed) lines.push(`<p class="hm-hint">Blessed: one step harder against the dead, Hornkin and things from the Other Side. Apply adds it for you.</p>`);
    }
  }

  const targets = Array.from(game.user.targets ?? []).map(t => ({ uuid: t.document.uuid, name: t.name }));
  if (hit) {
    const safe = Array.from(game.user.targets ?? []).filter(t => t.actor && !canHurt(hit, t.actor));
    if (safe.length) lines.push(`<p class="hm-warn"><b>It does ${safe.map(t => esc(t.name)).join(", ")} no harm.</b> ${safe.some(t => hurtOnlyBy(t.actor) === "spirit") ? "Only blessed weapons and witchery will." : safe.some(t => hurtOnlyBy(t.actor) === "holy") ? "Only fire and blessed weapons will." : "Only fire, blessed weapons and witchery will."}</p>`);
  }
  let buttons = "";
  if (hit) {
    const tnames = targets.length ? ` to ${targets.map(t => esc(t.name)).join(", ")}` : " to your target";
    buttons = `<div class="hm-buttons">
      <button type="button" data-hm-action="apply" title="Uses whoever you target now; if nobody, whoever was targeted when rolled; if nobody, asks">Apply${tnames}</button>
      <button type="button" data-hm-action="apply-choose" title="Pick who was hit from the tokens on the map"><i class="fa-solid fa-crosshairs"></i> Choose who was hit…</button>
      <button type="button" data-hm-action="apply-options" title="Flesh wound, extra cover or armour">Apply with options…</button></div>
      ${o.gift && o.resist ? `<p class="hm-hint">They resist first: apply it only if they fail.</p>` : ""}`;
  }

  const content = `<div class="hm-roll ${success ? "ok" : "fail"}">
    <header><h3>${esc(o.label)}</h3><span class="hm-target">needs ${total} or under</span></header>
    <div class="hm-result"><span class="hm-die ${n === 20 ? "nat20" : n === 1 ? "nat1" : ""}">${n}</span>
      <span class="hm-verdict">${verdict}<small>margin ${margin}</small></span></div>
    <p class="hm-parts">${parts.join(" · ")}${tableRoll ? " · <b>rolled at the table</b>" : ""}</p>
    ${lines.join("")}${buttons}</div>`;

  const msgData = {
    speaker: ChatMessage.getSpeaker({ actor }),
    content,
    rolls: [roll],
    sound: CONFIG.sounds.dice,
    flags: { harrowmere: { hit, targets, complication: complication && isVillager,
      gift: o.gift && actor ? { actorId: actor.id, name: o.gift.name ?? o.label, backfire: complication } : null } }
  };
  ChatMessage.applyRollMode(msgData, game.settings.get("core", "rollMode"));
  if (o.whisper) msgData.whisper = o.whisper;
  await ChatMessage.create(msgData);

  // Spend Grit and Power
  if (actor?.isOwner) {
    const upd = {};
    if (mods.ownGrit) upd["system.grit"] = Math.max(0, grit - mods.ownGrit);
    if (o.gift && mods.bleed && isVillager) upd["system.suspicion"] = (actor.system.suspicion ?? 0) + 1;
    if (o.gift && mods.drain && o.gift.free) upd["flags.harrowmere.freeGift"] = false;
    else if (o.gift && mods.drain) upd["system.power.value"] = Math.max(0, (actor.system.power?.value ?? 0) - mods.drain);
    if (o.gift && complication && isVillager) upd["system.marks"] = Math.min(10, actor.system.marks + 1);
    if (o.cursed && n === 20 && isVillager) upd["system.marks"] = Math.min(10, (upd["system.marks"] ?? actor.system.marks) + 1);
    if (!foundry.utils.isEmpty(upd)) await actor.update(upd);
  }
  return { roll, total, margin, success, stylish, complication, hit };
}

/**
 * A d20 Roll showing a number rolled on real dice. It never asks Foundry's manual dice prompt,
 * so a table set to Manual dice isn't asked twice.
 */
async function tableD20(n) {
  const roll = new Roll("1d20");
  await roll.evaluate({ allowInteractive: false });
  const die = roll.dice[0];
  if (die?.results?.[0]) { die.results[0].result = n; die.results.splice(1); }
  roll._total = n;
  return roll;
}

async function rollDialog(o, { woundMod, maxOwnGrit, step, isVillager }) {
  const num = (name, label, value, attrs = "", hint = "") => `<div class="form-group"><label>${label}</label>
    <div class="form-fields"><input type="number" name="${name}" value="${value}" ${attrs}></div>${hint ? `<p class="hint">${hint}</p>` : ""}</div>`;
  let content = `<div class="hm-dialog"><p class="hm-dialog-target">${esc(o.label)}: <b>${o.target}</b></p>`;
  content += `<div class="form-group hm-table-roll"><label>Rolled at the table</label><div class="form-fields"><input type="number" name="table" min="1" max="20" step="1" placeholder="laptop rolls"></div>
    <p class="hint">Rolled a real d20? Type the number. Leave it blank and the laptop rolls.</p></div>`;
  content += num("mod", "Situation modifier", woundMod + (o.mod ?? 0), "step=1",
    o.modHint ? `${esc(o.modHint)}${woundMod ? ` ${woundMod} for being ${HM.steps[step]}.` : ""}` : woundMod ? `Includes ${woundMod} for being ${HM.steps[step]}. Cover: -2 behind carts, -4 behind stone.` : "Cover: -2 behind carts or hedges, -4 behind stone. Point-blank: +2.");
  if (isVillager) content += num("ownGrit", "Your Grit to spend", 0, `min=0 max=${maxOwnGrit}`, `+1 each, up to 5. You have ${o.actor.system.grit}.`);
  content += num("friendGrit", "Grit from friends", 0, "min=0", "Friends take it off their own sheets.");
  content += num("friends", "How many friends helped", 0, "min=0");
  content += num("dread", "Dread the GM spends", 0, "min=0 max=5", "-1 each. Every helper gets +1 free when Dread is on the roll.");
  if (o.damage || o.gift?.damageBy) content += num("extra", "Extra damage steps", 0, "min=0", "Volley +1, hold your fire +1, charge +1.");
  if (o.gift?.drainOptions?.length) {
    const opts = o.gift.drainOptions.map(d => `<option value="${d}" ${d === o.gift.drain ? "selected" : ""}>${d === "bleed" ? "Bleed for it (no Power, +1 Suspicion)" : d === 0 ? "Gift-Wise: no drain (once a night)" : `Drain ${d} Power`}${o.gift.tierLabels?.[d] ? ` (${o.gift.tierLabels[d]})` : ""}</option>`).join("");
    content += `<div class="form-group"><label>Push it</label><div class="form-fields"><select name="drain">${opts}</select></div>
      <p class="hint">You can't push harder than your remaining Power (${o.actor?.system.power?.value ?? 0}).${o.gift.free ? " <b>This one drains nothing</b>: you won the wrestle with the voice." : ""}</p></div>`;
  }
  content += `</div>`;
  return DialogV2().wait({
    window: { title: `Roll: ${o.label}` },
    position: { width: 420 },
    content,
    rejectClose: false,
    buttons: [{
      action: "roll", label: "Roll d20", icon: "fa-solid fa-dice-d20", default: true,
      callback: (event, button) => {
        const f = button.form.elements;
        const v = k => Number(f[k]?.value || 0);
        return {
          mod: v("mod"), ownGrit: Math.min(Math.max(0, v("ownGrit")), maxOwnGrit), friendGrit: Math.max(0, v("friendGrit")),
          friends: Math.max(0, v("friends")), dread: Math.min(5, Math.max(0, v("dread"))), extra: Math.max(0, v("extra")),
          table: f.table?.value ? Math.round(Number(f.table.value)) : null,
          drain: f.drain ? (f.drain.value === "bleed" ? 0 : Number(f.drain.value)) : (o.gift?.drain === "bleed" ? 0 : (o.gift?.drain ?? 0)),
          bleed: f.drain ? f.drain.value === "bleed" : o.gift?.drain === "bleed"
        };
      }
    }, { action: "cancel", label: "Cancel" }]
  });
}

/* -------------------------------------------- */
/*  Actor helpers                               */
/* -------------------------------------------- */

export function rollAbility(actor, key) {
  const a = HM.abilities[key];
  if (actor.type === "npc") {
    const target = key === "attack" ? actor.system.attack : actor.system.stats[key];
    const label = key === "attack" ? `${actor.name}: Attack` : `${actor.name}: ${HM.abilities[key]?.label ?? (key === "power" ? "Power" : "Stealth")}`;
    return rollCheck({ actor, label, target, physical: key === "attack" || !!a?.physical });
  }
  if (key === "power") return rollCheck({ actor, label: "Power", target: actor.system.power.value });
  if (key === "standing") return rollCheck({ actor, label: "Standing", target: actor.system.standing });
  if (key === "resist") return rollCheck({ actor, label: "Resist the mind (Wisdom or Power)", target: actor.system.resist });
  return rollCheck({ actor, label: a.label, target: actor.system.abilities[key].value, physical: a.physical });
}

/**
 * The dying roll. Down means dying: dead at the end of the scene unless someone makes a Wisdom (healing) roll.
 * A Constitution roll keeps you clinging on to the next scene. Friends can add Grit in the roll window.
 * A failure is not final at once: the table still has until the scene ends to treat them.
 */
export async function rollDying(actor) {
  const r = await rollCheck({ actor, label: "Dying roll (Constitution)", target: actor.system.abilities.con.value });
  if (!r) return;
  const name = esc(actor.name);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: r.success
      ? `<div class="hm-roll hm-card"><header><h3>${name} clings on</h3></header><p>Still Down, but alive into the next scene. Roll again at the end of that scene, unless someone treats them with a Wisdom (healing) roll first.</p></div>`
      : `<div class="hm-roll hm-card"><header><h3>${name} is slipping away</h3></header><p class="hm-warn">Unless someone makes a <b>Wisdom (healing) roll</b> on them before this scene ends, ${name} dies. Bandages and spirits let anyone try; a healing poultice gives +2.</p><p class="hm-hint">If nobody saves them, set their wounds to Killed. Their kin take over the sheet.</p></div>`
  });
  return r;
}

export function rollSpecialty(actor, item) {
  return rollCheck({ actor, label: item.name, target: item.system.rating, physical: item.system.physical });
}

/** Find the best target number for a weapon on a villager. */
export function weaponTarget(actor, item) {
  const s = item.system;
  if (actor.type === "npc") return { target: s.attack || actor.system.attack, via: s.attack ? item.name : "Attack" };
  const ab = HM.abilities[s.ability] ? s.ability : "str";
  let best = { target: actor.system.abilities[ab].value, via: HM.abilities[ab].label };
  const skill = s.skill.trim().toLowerCase();
  if (skill) {
    for (const sp of actor.items.filter(i => i.type === "specialty" && i.system.kind !== "weakness")) {
      if (sp.name.toLowerCase().startsWith(skill) && sp.system.rating > best.target) best = { target: sp.system.rating, via: sp.name };
    }
  }
  return best;
}

export function rollWeapon(actor, item) {
  const s = item.system;
  const { target, via } = weaponTarget(actor, item);
  return rollCheck({
    actor, label: `${item.name} (${via})`, target, physical: true,
    damage: s.damage, ap: s.ap, blessed: s.blessed, cursed: s.cursed, fire: isFire(item.name), misfireOn: HM.misfireOn[s.powder] ?? null, reload: reloadRounds(actor, item)
  });
}

export function rollNpcAttack(actor) {
  const s = actor.system;
  return rollCheck({ actor, label: `${actor.name}: Attack`, target: s.attack, physical: true, damage: s.damage, ap: s.ap, blessed: s.blessed, cursed: s.cursed });
}

export function rollGift(actor, item) {
  const s = item.system;
  const power = actor.system.power?.value ?? actor.system.stats?.power ?? 0;
  let target = power, label = item.name;
  if (s.roll && s.roll !== "power" && actor.system.abilities?.[s.roll]) {
    target = actor.system.abilities[s.roll].value;
    label = `${item.name} (${HM.abilities[s.roll].label})`;
  }
  // Every use drains Power (1 for inborn, stranger and old blood gifts; 1, 3 or 5 for cunning-craft), and you can't
  // push harder than the Power you have left. Old blood may bleed instead: no Power, +1 Suspicion every time.
  // Path steps cost nothing in Power (their price is Suspicion or Marks at each step), so they show no choice.
  const drain = Math.max(0, Number(s.drain) || 0);
  let drainOptions = s.tiers ? [1, 3, 5] : (drain ? [drain] : []);
  if (actor.type === "villager") drainOptions = drainOptions.filter(d => d <= power);
  if (s.kind === "oldblood" && actor.type === "villager") drainOptions.push("bleed");
  // The Gift-Wise knack: once per night, use your gift without draining Power.
  if (actor.type === "villager" && (s.tiers || drain) && actor.items.some(i => i.type === "trait" && i.name === "Gift-Wise")) drainOptions.push(0);
  // Wrestling the voice by 5+ makes the next gift free, even with no Power left to drain.
  const free = actor.type === "villager" && !!(s.tiers || drain) && !!actor.getFlag("harrowmere", "freeGift");
  if (free && !drainOptions.some(d => d > 0)) drainOptions.unshift(1);
  if (!drainOptions.length && (s.tiers || drain) && actor.type === "villager")
    return ui.notifications.warn(`${actor.name} has no Power left for ${item.name}. Drained Power comes back at dawn.`);
  const dmg = giftDamage(item);
  return rollCheck({
    actor, label, target, resist: dmg.resist,
    gift: {
      damageBy: dmg.by,
      holy: s.kind === "path" && /lantern/i.test(item.name),
      name: item.name,
      blow: /^push\b/i.test(item.name), // Push hits like a blow, so ordinary armour stops it
      free,
      drain: drainOptions.includes(drain) ? drain : (drainOptions[0] ?? 0),
      drainOptions,
      tierLabels: s.tiers ? { 1: "gently", 3: "strongly", 5: "all-in" } : null,
      backlashOn: s.kind === "cunning" ? 18 : null
    }
  });
}

/**
 * Gifts that hurt someone carry a damage code in their text (W4M, W3K, D2K...).
 * Cunning-craft has one per push (gently, strongly, all-in); a path card's is in its Power, not its Rite.
 * An explicit system.damage on the item wins.
 */
export function giftDamage(item) {
  const s = item.system;
  const CODE = /\b([SWMDK][1-9][SWMDK])\b/;
  if (s.damage) return { by: { any: s.damage }, resist: false };
  let text = String(s.description ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  if (s.kind === "path") text = text.split(/\bRite\./)[0];
  const resist = /\bresists?\b/i.test(text);
  if (s.tiers) {
    const by = {};
    const parts = text.split(/(?=Gently|Strongly|All-in)/);
    for (const [k, word] of [[1, "Gently"], [3, "Strongly"], [5, "All-in"]]) {
      const m = parts.find(p => p.startsWith(word))?.match(CODE);
      if (m) by[k] = m[1].toUpperCase();
    }
    return { by: Object.keys(by).length ? by : null, resist };
  }
  const m = text.match(CODE);
  return { by: m ? { any: m[1].toUpperCase() } : null, resist };
}

/* -------------------------------------------- */
/*  Damage                                      */
/* -------------------------------------------- */

export async function setStep(actor, value) {
  value = Math.max(0, Math.min(5, value));
  const upd = { "system.wounds.value": value };
  if (actor.type === "villager" && value !== 4 && actor.getFlag?.("harrowmere", "stable")) upd["flags.harrowmere.stable"] = false;
  if (actor.type === "npc" && value === 0) upd["system.killsTaken"] = 0;
  return actor.update(upd);
}

/** Apply one hit to a list of actors (must be owner or GM). Posts a summary. */
export async function applyHit(hit, actors, opts = {}) {
  const rows = [];
  for (const actor of actors) {
    const s = actor.system;
    const felt = hitAgainst(hit, actor);
    if (felt.immune) { rows.push(`<li><b>${esc(actor.name)}</b>: ${esc(felt.note)}</li>`); continue; }
    const wall = opts.ignoreArmour ? { armour: 0, protection: 0, word: "armour" } : defencesAgainst(hit, actor);
    const r = resolveHit({
      step: felt.step, ap: hit.ap, armour: wall.armour, protection: wall.protection,
      current: s.wounds.value, ignore: s.ignore ?? 0, lives: s.lives ?? 1, killsTaken: s.killsTaken ?? 0,
      extraArmour: opts.extraArmour ?? 0, flesh: opts.flesh ?? 0
    });
    const upd = { "system.wounds.value": r.after };
    if (actor.type === "npc" && r.killsTaken !== s.killsTaken) upd["system.killsTaken"] = r.killsTaken;
    if (r.after !== r.before || upd["system.killsTaken"] !== undefined) await actor.update(upd);
    let tail = "";
    if (actor.type === "npc" && s.breaksAt < 6 && r.after >= s.breaksAt && r.after < 5 && r.before < s.breaksAt) tail = " <b>It breaks and runs!</b>";
    if (r.after === 5) tail = actor.type === "villager" ? " <b>Killed.</b> Their kin take over." : " <b>Killed.</b>";
    rows.push(`<li><b>${esc(actor.name)}</b>: ${HM.steps[felt.step]} − ${r.reduced} ${wall.word} → ${r.landed >= 1 ? HM.steps[r.landed] : "nothing"}.
      ${HM.steps[r.before]} → <b>${HM.steps[r.after]}</b>. ${esc(felt.note)} ${esc(r.note)}${r.landed >= 1 ? esc(felt.lasting) : ""}${tail}</li>`);
  }
  if (opts.flesh && opts.payer) {
    const payer = game.actors.get(opts.payer);
    if (payer?.isOwner) await payer.update({ "system.grit": Math.max(0, payer.system.grit - 5 * opts.flesh) });
    rows.push(`<li>${esc(payer?.name ?? "A friend")} spent ${5 * opts.flesh} Grit for a flesh wound.</li>`);
  }
  await ChatMessage.create({
    speaker: { alias: "Harrowmere" },
    content: `<div class="hm-roll hm-applied"><header><h3>${esc(hit.label)}: hit applied</h3></header><ul>${rows.join("")}</ul></div>`,
    whisper: opts.whisper ? ChatMessage.getWhisperRecipients("GM") : undefined
  });
}

const isDefence = t => !!(t?.document ?? t)?.getFlag?.("harrowmere", "defence");

/** Who the hit lands on: whoever you target now, else whoever was targeted at the roll, else selected tokens, else ask. */
async function actorsFromMessage(message, { choose = false } = {}) {
  const f = message.flags.harrowmere ?? {};
  if (!choose) {
    const now = Array.from(game.user.targets ?? []).filter(t => !isDefence(t)).map(t => t.actor).filter(Boolean);
    if (now.length) return now;
    const docs = [];
    for (const t of f.targets ?? []) {
      const tok = await fromUuid(t.uuid);
      if (tok?.actor) docs.push(tok.actor);
    }
    if (docs.length) return docs;
    const sel = (canvas.tokens?.controlled ?? []).filter(t => !isDefence(t) && t.actor?.id !== message.speaker?.actor).map(t => t.actor).filter(Boolean);
    if (sel.length) return sel;
  }
  return chooseTargets(message, f.targets ?? []);
}

/** A list of the tokens on the map, nearest the attacker first, to tick who was hit. */
export async function chooseTargets(message, preset = []) {
  const toks = (canvas.tokens?.placeables ?? []).filter(t => t.actor && !isDefence(t) && (game.user.isGM || t.visible));
  if (!toks.length) { ui.notifications.warn("There are no tokens on this map to hit."); return []; }
  const from = canvas.tokens.get(message?.speaker?.token) ?? toks.find(t => t.actor?.id === message?.speaker?.actor);
  const dist = t => from ? Math.hypot(t.center.x - from.center.x, t.center.y - from.center.y) : 0;
  const sq = canvas.dimensions.size, ft = canvas.dimensions.distance;
  const list = toks.filter(t => t !== from).sort((a, b) => dist(a) - dist(b)).slice(0, 40);
  const pre = new Set(preset.map(p => p.uuid));
  const rows = list.map(t => `<label class="hm-pick"><input type="checkbox" name="t" value="${t.document.uuid}" ${pre.has(t.document.uuid) ? "checked" : ""}>
    <img src="${esc(t.document.texture.src)}" alt=""> <span>${esc(t.name)}</span>${from ? `<small>${Math.round(dist(t) / sq * ft)} ${esc(canvas.dimensions.units || "ft")}</small>` : ""}</label>`).join("");
  const res = await DialogV2().wait({
    window: { title: "Who was hit?", icon: "fa-solid fa-crosshairs" },
    position: { width: 380 },
    content: `<div class="hm-dialog hm-picklist"><p class="hint">Nearest ${from ? `to ${esc(from.name)} ` : ""}first. Tick everyone the hit lands on.</p>${rows}</div>`,
    rejectClose: false,
    buttons: [{ action: "ok", label: "Hit them", icon: "fa-solid fa-crosshairs", default: true,
      callback: (e, b) => [...b.form.querySelectorAll('input[name="t"]:checked')].map(i => i.value) }, { action: "cancel", label: "Cancel" }]
  });
  if (!Array.isArray(res)) return [];
  const out = [];
  for (const u of res) { const d = await fromUuid(u); if (d?.actor) out.push(d.actor); }
  return out;
}

async function onApplyClick(message, withOptions, choose = false) {
  const hit = message.flags.harrowmere?.hit;
  if (!hit) return;
  const actors = await actorsFromMessage(message, { choose });
  if (!actors.length) return;
  let opts = {};
  if (withOptions) {
    const villagers = game.actors.filter(a => a.type === "villager" && a.isOwner);
    const payerOpts = [`<option value="">Nobody</option>`, ...villagers.map(a => `<option value="${a.id}">${esc(a.name)} (Grit ${a.system.grit})</option>`)].join("");
    opts = await DialogV2().wait({
      window: { title: "Apply the hit" },
      content: `<div class="hm-dialog"><p>${esc(hit.label)}: <b>${HM.steps[hit.step]}</b>${hit.ap ? " (armour-piercing)" : ""}</p>
        <div class="form-group"><label>Flesh wound (steps)</label><div class="form-fields"><input type="number" name="flesh" value="0" min="0" max="5"></div><p class="hint">5 Grit each: one less step.</p></div>
        <div class="form-group"><label>Who pays the Grit</label><div class="form-fields"><select name="payer">${payerOpts}</select></div></div>
        <div class="form-group"><label>Extra armour or cover</label><div class="form-fields"><input type="number" name="extraArmour" value="0"></div><p class="hint">Shield wall +1, a wet cloth against gas +2.</p></div>
        <div class="form-group"><label>What hit them</label><div class="form-fields"><select name="kind"><option value="">As rolled</option>${Object.entries(HIT_KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div><p class="hint">Some things are hurt only by fire, blessed weapons or witchery. On fouled ground a blessed weapon is ordinary steel.</p></div>
        <div class="form-group"><label>Armour-piercing</label><div class="form-fields"><input type="checkbox" name="ap" ${hit.ap ? "checked" : ""}></div></div></div>`,
      rejectClose: false,
      buttons: [{ action: "ok", label: "Apply", default: true, callback: (e, b) => {
        const f = b.form.elements;
        return { flesh: Number(f.flesh.value) || 0, payer: f.payer.value, extraArmour: Number(f.extraArmour.value) || 0, ap: f.ap.checked, kind: f.kind.value };
      } }, { action: "cancel", label: "Cancel" }]
    });
    if (!opts) return;
  }
  const h = { ...asKind(hit, opts.kind), ap: opts.ap ?? hit.ap };
  const mine = actors.filter(a => a.isOwner);
  const others = actors.filter(a => !a.isOwner);
  if (mine.length) await applyHit(h, mine, opts);
  if (others.length) {
    if (!game.users.activeGM) return ui.notifications.warn("The GM needs to be online to apply hits to tokens you don't own.");
    game.socket.emit(`system.${HM.id}`, { type: "applyHit", hit: h, uuids: others.map(a => a.uuid), opts });
    ui.notifications.info("Sent to the GM to apply.");
  }
}

export function registerChatListeners() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    html.querySelectorAll("[data-hm-action]").forEach(btn => {
      btn.addEventListener("click", ev => {
        ev.preventDefault();
        const a = btn.dataset.hmAction;
        if (a === "summon") return summon(btn.dataset.rite, btn.dataset.caster, Number(btn.dataset.dawns) || 1);
        if (a === "bless") return blessSelected(Number(btn.dataset.dawns) || 1);
        if (a === "apply" || a === "apply-options" || a === "apply-choose") onApplyClick(message, a === "apply-options", a === "apply-choose");
      });
    });
  });

  // The GM gains Dread when a villager's roll goes badly wrong.
  Hooks.on("createChatMessage", message => {
    if (!message.flags?.harrowmere?.complication) return;
    if (game.users.activeGM?.id !== game.user.id) return;
    game.harrowmere.siege.adjust("dread", 1);
  });

}

/** Call once the game is ready: listen for hits the players send to the GM. */
export function registerSocket() {
  game.socket.on(`system.${HM.id}`, async data => {
    if (game.users.activeGM?.id !== game.user.id) return;
    if (data.type === "warboss") {
      if (game.settings.get(HM.id, "warbossUser") !== data.userId) return;
      return game.harrowmere.siege.warbossOp(data.op, data.delta);
    }
    if (data.type === "ballad") return game.harrowmere.ballad.apply(data.op, data.args ?? {}, data.userId);
    if (data.type === "town") return game.harrowmere.town.apply(data.op, data.args ?? {}, data.userId);
    if (data.type === "defence") return game.harrowmere.defences.apply(data.op, data.args ?? {}, data.userId);
    if (data.type === "warband") {
      if (game.settings.get(HM.id, "warbossUser") !== data.userId) return;
      return game.harrowmere.warband.apply(data.op, data.args ?? {});
    }
    if (data.type === "applyHit") {
      const actors = [];
      for (const u of data.uuids) { const a = await fromUuid(u); if (a) actors.push(a); }
      await applyHit(data.hit, actors, data.opts ?? {});
    }
  });
}
