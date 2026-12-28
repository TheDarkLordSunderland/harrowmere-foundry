import { summonButton } from "./summons.mjs";
import { HM } from "./config.mjs";
import { PATHS } from "./paths.mjs";
import { rollCheck, rollGift } from "./rolls.mjs";
import { afterShedding, mayToday, doneToday } from "./marks.mjs";

/*
 * Rites (rituals) and path powers you can click.
 * A rite opens a card that says when and how to do it, then rolls it with the ritual rules:
 * one leads, each helper +1 (up to +5); Minor an hour, Major a phase at -2, Great a night at -4.
 * A path's Great rite takes the day phase instead, and works that night.
 * Margin 5+: it lasts to the next dawn too. Fail: ingredients spent. Fail by 5+ or a 20: it goes wrong.
 */

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const DialogV2 = () => foundry.applications.api.DialogV2;

export const SIZES = {
  Minor: { mod: 0, time: "about an hour" },
  Major: { mod: -2, time: "a whole phase (the day, or the night)" },
  Great: { mod: -4, time: "a whole night, and something rare" }
};

const LANTERN = { lead: ["wis"], who: "Led on Wisdom by the faithful.", cost: "No Suspicion.", lantern: true };
const HEDGE = { lead: ["wis"], who: "Led on Wisdom.", cost: "+1 Suspicion if the witchfinder sees." };
const NIGHT = { lead: ["power"], who: "Led on Power by cunning-folk.", cost: "It drains 1 Power if Minor, 3 if Major, 5 if Great. Every helper gains a Mark.", drain: true };

/** The rites on the players' rules card. Anyone can try them, if they have what it needs. */
export const RITES = [
  { key: "blessing", name: "Blessing of Arms", trad: "Lantern rite", size: "Minor", needs: "Lamp oil from the undying flame", effect: "One band's weapons count as Blessed for a night: +1 damage step against things from the Other Side, Hornkin and the dead. Cursed weapons they carry are cleaned instead, and become ordinary.", ...LANTERN },
  { key: "vigil", name: "The Vigil", trad: "Lantern rite", size: "Major", needs: "A candle in each gatehouse, and 1 Stores of tallow", effect: "Things from the Other Side and the risen dead can't cross the barricade while the candles burn. A candle that goes out opens that gate to them.", ...LANTERN },
  { key: "yard", name: "Hallowing the Yard", trad: "Lantern rite", size: "Major", needs: "Grave-salt and a full mass", effect: "The churchyard can't be raised by the dead for the rest of the siege.", ...LANTERN },
  { key: "confession", name: "Confession", trad: "Lantern rite", size: "Minor", needs: "A private hour with a priest", effect: "Lose 2 Suspicion and 1 Mark. Once a day for each villager. The priest writes it down, and priests' books are where the witchfinder looks first.", ...LANTERN, suspicion: -2, marks: -1, daily: "confessed" },
  { key: "circle", name: "Salt-and-Iron Circle", trad: "Hedge-craft", size: "Minor", needs: "A sack of salt, a horseshoe", effect: "Protection 3 against witchery for everyone inside it, for a night.", ...HEDGE },
  { key: "bottle", name: "Witch-Bottle", trad: "Hedge-craft", size: "Minor", needs: "A bottle, pins, and the target's hair or piss", effect: "The next curse, charm or command against that person bounces back on whoever cast it.", ...HEDGE },
  { key: "rowan", name: "Rowan at the Door", trad: "Hedge-craft", size: "Minor", needs: "Rowan twigs and red thread", effect: "Nothing that walks by night can enter that house without being asked in.", ...HEDGE },
  { key: "bones", name: "Reading the Bones", trad: "Hedge-craft", size: "Major", needs: "Knucklebones and a fire", effect: "Turn over one hidden enemy clock, or learn how many segments it has left.", ...HEDGE },
  { key: "candle", name: "Corpse-Candle", trad: "Hedge-craft", size: "Major", needs: "A candle made from a dead man's fat", effect: "Ask the dead three questions. A fourth is answered by something else.", ...HEDGE },
  { key: "blood", name: "Blood-Binding", trad: "Night rite", size: "Major", needs: "A cup of everyone's blood", effect: "For the rest of the siege, all who drank can spend Grit on each other at any distance, and feel when one is hurt. Something old can taste it.", ...NIGHT },
  { key: "mist", name: "Calling the Mist", trad: "Night rite", size: "Major", needs: "Water from three wells", effect: "Thick fog all night: enemy archers and guns at -4, and yours too. Nothing can fly.", ...NIGHT },
  { key: "seal", name: "Sealing the Door", trad: "Night rite", size: "Major", needs: "A witchglass shard", effect: "Seal one tunnel or the crypt. Only a stronger cunning-folk can open it.", ...NIGHT },
  { key: "bind", name: "Binding a Thing", trad: "Night rite", size: "Great", needs: "A sacrifice: blood, a memory, or a year of your life", effect: "A lesser thing from the Other Side fights for you for one scene. Afterwards it wants paying.", ...NIGHT }
];

/** Who leads each path's rites. */
const PATH_LEAD = { lantern: ["wis"], ferrum: ["int", "wis"], mortis: ["wis", "power"], chaotica: ["power"] };

/** A path step's rite as a rite: "Hallow Ground (Major): one area... Needs grave-salt and a full mass." */
export function pathRite(key, i) {
  const p = PATHS[key];
  const raw = p?.steps[i]?.[2];
  if (!raw) return null;
  const m = raw.match(/^(.+?) \((Minor|Major|Great)\):\s*(.*)$/);
  const name = m ? m[1] : raw, size = m ? m[2] : "Major";
  let effect = m ? m[3] : raw, needs = "";
  const n = effect.match(/\s*Needs ([^.]+)\.?/);
  if (n) { needs = n[1].charAt(0).toUpperCase() + n[1].slice(1); effect = effect.replace(n[0], "").trim(); }
  effect = effect.charAt(0).toUpperCase() + effect.slice(1);
  if (!needs) needs = size === "Great" ? "Something rare: the GM says what" : "The time and the circle; the GM may ask for more";
  const lead = PATH_LEAD[key] ?? ["wis"];
  return {
    key: `${key}-${i}`, name, trad: `${p.name}, step ${i + 1}`, size, needs, effect,
    lead, who: p.lead.split(".")[0] + ".", cost: "Nothing more: you paid the path's price when you took the step.",
    lantern: key === "lantern", path: key, secret: key === "mortis" || key === "chaotica" || key === "ferrum"
  };
}

function statValue(actor, k) {
  if (k === "power") return actor.system.power?.value ?? 0;
  return actor.system.abilities?.[k]?.value ?? 0;
}
const statLabel = k => k === "power" ? "Power" : HM.abilities[k]?.label ?? k;

/** Everyone who should see a secret rite or power: the GM and the villager's own players. */
const ownersAndGM = actor => game.users.filter(u => u.isGM || actor.testUserPermission(u, "OWNER")).map(u => u.id);

/** The rite card: what it is, when and how, then roll it. */
export async function performRite(actor, rite) {
  if (!actor || !rite) return;
  const size = SIZES[rite.size] ?? SIZES.Major;
  const time = rite.path && rite.size === "Great" ? "the whole day phase, and it works that night. It needs something rare too" : size.time;
  if (rite.daily && !(await mayToday(actor, rite.daily, rite.daily))) return;
  const leads = [...new Set([...(rite.lead ?? ["wis"]), "wis", "int", "cha", "power"])];
  const best = (rite.lead ?? ["wis"]).reduce((a, k) => statValue(actor, k) > statValue(actor, a) ? k : a, rite.lead?.[0] ?? "wis");
  const leadOpts = leads.map(k => `<option value="${k}" ${k === best ? "selected" : ""}>${statLabel(k)} (${statValue(actor, k)})</option>`).join("");
  const power = actor.system.power?.value ?? 0;
  // A night rite drains by its size: Minor 1, Major 3, Great 5.
  const cost = { Minor: 1, Major: 3, Great: 5 }[rite.size] ?? 3, canPay = power >= cost;
  const content = `<div class="hm-dialog hm-rite">
    <p class="hm-rite-tag">${esc(rite.trad)} · <b>${esc(rite.size)}</b></p>
    <p>${esc(rite.effect)}</p>
    <p><b>Needs:</b> ${esc(rite.needs)}</p>
    <p><b>When and how:</b> it takes ${time}${size.mod ? `, at ${size.mod}` : ", with no penalty"}. ${esc(rite.who)} One person leads and rolls; everyone helping adds +1 (up to +5) and must stay in the circle. ${esc(rite.cost)}</p>
    <p class="hint">Margin 5 or more: it lasts to the next dawn too. Fail: the ingredients are spent. Fail by 5+ or roll a 20: it goes wrong. Break the circle and it fails, which is also how you stop an enemy's rite.</p>
    <hr>
    <div class="form-group"><label>Led on</label><div class="form-fields"><select name="lead">${leadOpts}</select></div></div>
    <div class="form-group"><label>Helpers in the circle</label><div class="form-fields"><input type="number" name="helpers" value="0" min="0" max="5"></div></div>
    ${rite.lantern ? `<div class="form-group"><label>On holy ground</label><div class="form-fields"><input type="checkbox" name="holy"></div><p class="hint">Lantern rites get +2 on holy ground. They don't work at all on ground that has been desecrated.</p></div>` : ""}
    ${rite.drain ? (canPay ? `<p>This one drains <b>${cost} Power</b>. It comes back at dawn.</p>` : `<p class="hm-warn">${esc(actor.name)} needs ${cost} Power for this and has ${power}. It comes back at dawn.</p>`) : ""}
    <div class="form-group"><label>Have what it needs</label><div class="form-fields"><input type="checkbox" name="have" checked></div></div>
  </div>`;
  const res = await DialogV2().wait({
    window: { title: rite.name, icon: "fa-solid fa-hand-sparkles" },
    position: { width: 470 },
    content,
    rejectClose: false,
    buttons: [{ action: "go", label: "Begin the rite", icon: "fa-solid fa-dice-d20", default: true, callback: (e, b) => {
      const f = b.form.elements;
      return { lead: f.lead.value, helpers: Math.max(0, Math.min(5, Number(f.helpers.value) || 0)), holy: !!f.holy?.checked,
        drain: rite.drain ? cost : 0, have: f.have.checked };
    } }, { action: "cancel", label: "Not now" }]
  });
  if (!res || res === "cancel") return;
  if (!res.have) return ui.notifications.warn(`Without what it needs, ${rite.name} can't be done. Find it first.`);
  if (rite.drain && !canPay) return;

  const mod = size.mod + res.helpers + (res.holy ? 2 : 0);
  const r = await rollCheck({ actor, label: `${rite.name} (${statLabel(res.lead)}, ${rite.size} rite)`, target: statValue(actor, res.lead), mod,
    modHint: `${rite.size} ${size.mod || "+0"}, helpers +${res.helpers}${res.holy ? ", holy ground +2" : ""}.` });
  if (!r) return;

  // What happened, and what it costs.
  const lines = [];
  const upd = {};
  if (r.success) lines.push(`<p><b>The rite works.</b> ${esc(rite.effect)}</p>`, r.margin >= 5 ? `<p>Margin ${r.margin}: <b>it lasts to the next dawn too.</b></p>` : "");
  else lines.push(`<p><b>The rite fails.</b> The ingredients are spent.</p>`);
  if (r.complication) lines.push(`<p class="hm-warn"><b>It goes wrong.</b> The GM says how.</p>`);
  if (rite.drain && res.drain) { upd["system.power.value"] = Math.max(0, (actor.system.power?.value ?? 0) - res.drain); lines.push(`<p>Power drained: <b>${res.drain}</b>. Every helper gains a Mark.</p>`); }
  if (rite.suspicion && r.success) { upd["system.suspicion"] = Math.max(0, (actor.system.suspicion ?? 0) + rite.suspicion); lines.push(`<p>Suspicion ${rite.suspicion}. The priest writes it down.</p>`); }
  if (rite.marks && r.success) {
    const now = afterShedding(actor, -rite.marks), had = actor.system.marks ?? 0;
    if (now < had) { upd["system.marks"] = now; lines.push(`<p>Marks ${now - had}.</p>`); }
    else if (had) lines.push(`<p>The Marks that are left are the price of the book, and stay.</p>`);
  }
  if (rite.daily && r.success && actor.isOwner) await doneToday(actor, rite.daily);
  if (r.success) { const b = summonButton(rite, actor, r.margin); if (b) lines.push(b); }
  if (rite.key === "blessing" && r.success) lines.push(`<div class="hm-buttons"><button type="button" data-hm-action="bless" data-dawns="${r.margin >= 5 ? 2 : 1}"><i class="fa-solid fa-sun"></i> GM: bless the selected tokens' weapons</button></div>`);
  if (!rite.lantern && !rite.path && !rite.drain) lines.push(`<p class="hm-hint">Hedge-craft: +1 Suspicion if the witchfinder sees.</p>`);
  if (!foundry.utils.isEmpty(upd) && actor.isOwner) await actor.update(upd);
  const msg = {
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="hm-roll hm-card hm-rite-result ${r.success ? "ok" : "fail"}"><header><h3>${esc(rite.name)}</h3><span class="hm-target">${esc(rite.trad)} · ${esc(rite.size)}</span></header>${lines.join("")}</div>`
  };
  if (rite.secret) msg.whisper = ownersAndGM(actor);
  else ChatMessage.applyRollMode(msg, game.settings.get("core", "rollMode"));
  return ChatMessage.create(msg);
}

/** Click a path power: tell the GM (and the player) what's being done, and roll it if it's a roll. */
export async function usePathPower(actor, key, i) {
  const p = PATHS[key];
  const step = p?.steps[i];
  if (!step) return;
  const [title, power] = step;
  const [pname, ptext] = power.includes(":") ? [power.split(":")[0], power.slice(power.indexOf(":") + 1).trim()] : [title, power];
  const item = actor.items.find(it => it.type === "gift" && it.name === `${p.name} ${i + 1}: ${title}`);
  const once = /once per session/i.test(power) ? "Once per session." : /once per scene/i.test(power) ? "Once per scene." : "";
  const canRoll = !!item && /\b[SWMDK][1-9][SWMDK]\b/.test(power);
  const res = await DialogV2().wait({
    window: { title: pname, icon: "fa-solid fa-book-skull" },
    position: { width: 430 },
    content: `<div class="hm-dialog hm-rite"><p class="hm-rite-tag">${esc(p.name)} · step ${i + 1}, ${esc(title)}</p>
      <p>${esc(ptext)}</p>${once ? `<p><b>${once}</b></p>` : ""}
      <p class="hint">It takes your action and costs no Power. ${key === "lantern" ? "It goes dark if you've lied to a priest, or used cunning-craft or a night rite, since your last confession. A gift you've confessed is allowed." : "Only you and the GM see this."}</p>
      <div class="form-group"><label>On whom, or how</label><div class="form-fields"><input type="text" name="note" placeholder="e.g. the risen at the North Gate"></div></div></div>`,
    rejectClose: false,
    buttons: [
      { action: "tell", label: "Use it (tell the GM)", icon: "fa-solid fa-paper-plane", default: true, callback: (e, b) => ({ go: "tell", note: b.form.elements.note.value.trim() }) },
      ...(canRoll ? [{ action: "roll", label: "Use it and roll", icon: "fa-solid fa-dice-d20", callback: (e, b) => ({ go: "roll", note: b.form.elements.note.value.trim() }) }] : []),
      { action: "cancel", label: "Not now" }
    ]
  });
  if (!res || res === "cancel" || !res.go) return;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    whisper: ownersAndGM(actor),
    content: `<div class="hm-roll hm-card"><header><h3>${esc(actor.name)} uses ${esc(pname)}</h3><span class="hm-target">${esc(p.name)} ${i + 1}</span></header>
      <p>${esc(ptext)}</p>${res.note ? `<p><b>On:</b> ${esc(res.note)}</p>` : ""}${once ? `<p class="hm-hint">${once}</p>` : ""}</div>`
  });
  if (res.go === "roll") return rollGift(actor, item);
}

/** The list of every rite a villager can try: the common ones, plus their path's rites. */
export async function openRites(actor) {
  const own = [];
  const key = actor.system.path;
  if (PATHS[key]) PATHS[key].steps.forEach((s, i) => {
    if (actor.items.some(it => it.type === "gift" && it.name === `${PATHS[key].name} ${i + 1}: ${s[0]}`)) own.push(pathRite(key, i));
  });
  const row = r => `<a class="hm-rite-row" data-rite="${r.key}"><b>${esc(r.name)}</b> <small>${esc(r.trad)} · ${esc(r.size)}</small><br><span>${esc(r.effect)}</span></a>`;
  const groups = [["Your path's rites", own], ...["Lantern rite", "Hedge-craft", "Night rite"].map(t => [t === "Hedge-craft" ? "Hedge-craft" : `${t}s`, RITES.filter(r => r.trad === t)])];
  const all = [...own, ...RITES];
  let picked = null;
  await DialogV2().wait({
    window: { title: `Rites: ${actor.name}`, icon: "fa-solid fa-hand-sparkles" },
    position: { width: 500, height: 620 },
    classes: ["hm-rites-list"],
    content: `<div class="hm-dialog hm-rites">${groups.filter(g => g[1].length).map(([h, list]) => `<h3 class="hm-h">${esc(h)}</h3>${list.map(row).join("")}`).join("")}</div>`,
    rejectClose: false,
    render: (event, dialog) => {
      const el = dialog.element ?? event?.target?.element;
      el?.querySelectorAll("[data-rite]").forEach(a => a.addEventListener("click", () => { picked = a.dataset.rite; dialog.close(); }));
    },
    buttons: [{ action: "close", label: "Close" }]
  });
  if (picked) return performRite(actor, all.find(r => r.key === picked));
}
