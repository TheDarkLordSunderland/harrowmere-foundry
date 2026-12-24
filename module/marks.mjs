import { HM } from "./config.mjs";
import { rollCheck } from "./rolls.mjs";
import { rewordPaths } from "./path-wording.mjs";

/*
 * Marks of the Other Side: what they do, how many you can carry, and how to shed them.
 * Everyone is taken at 7. Liber Chaotica followers are held up by the thing in the book, so their limit rises with
 * each step, but one Mark a step can't be shed while they hold it. To change the numbers, change RULES.
 */
export const RULES = {
  shows: 3,                 // tells can't be hidden
  darkened: 5,
  taken: 7,                 // everyone
  chaotica: [7, 8, 9, 10],  // Liber Chaotica, by steps taken
  favourFrom: 7,            // from here, each new Mark comes with a favour
  actsPerPhase: 2           // Devotion from acts, per phase
};

const BOOK = "Liber Chaotica";
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const DialogV2 = () => foundry.applications.api.DialogV2;
const clampMarks = n => Math.max(0, Math.min(10, n));

/** GM only: what the Patron asks for, and what the body does when the voice wins. */
export const FAVOURS = [
  "Leave one door in town unbarred until dusk.", "Blow out one lantern in the church.", "Tell a stranger one true secret about a friend.",
  "Carry something for it: a tooth, a ring, a stoppered jar. Don't look inside.", "Interrupt a prayer before it's finished.", "Say its name once, where people can hear."
];
export const BODY = [
  "Says one sentence aloud in someone else's voice.", "Moves a key, a candle or a powder horn, and doesn't remember it.", "Lets someone through a door they shouldn't pass.",
  "Writes a line on a wall, in the villager's own hand.", "Shakes hands with a refugee, who smiles as if they've met.", "Nothing anyone noticed. Tell them so, and smile."
];

/** Steps taken on the Liber Chaotica (0 if the villager isn't on that path). */
export function chaoticaSteps(actor) {
  if (actor.system.path !== "chaotica") return 0;
  return Math.min(3, actor.items.filter(i => i.type === "gift" && i.system.kind === "path" && i.name.startsWith(`${BOOK} `)).length);
}
export const markLimit = actor => actor.system.path === "chaotica" ? RULES.chaotica[chaoticaSteps(actor)] : RULES.taken;
/** The price of the book: these Marks can't be shed while they hold it. */
export const markFloor = actor => chaoticaSteps(actor);

export function marksContext(actor) {
  const n = actor.system.marks ?? 0, limit = markLimit(actor);
  const state = n >= limit ? "Taken: the Other Side has them." : n >= RULES.darkened ? "Darkened: holy water and Lantern rites hurt." : n >= RULES.shows ? "Tells can't be hidden." : "";
  return { limit, floor: markFloor(actor), state, chaotica: actor.system.path === "chaotica", free: !!actor.getFlag?.(HM.id, "freeGift"),
    hint: `At ${RULES.shows} your tells show, at ${RULES.darkened} you're darkened, at ${limit} you're taken.${state ? ` Now: ${state}` : ""}` };
}

/** What a villager's Marks become after shedding some, never below the price of the book. */
export function afterShedding(actor, by = 1) {
  const n = actor.system.marks ?? 0;
  return Math.min(n, Math.max(markFloor(actor), n - by));
}

/* -------------------------------------------- */
/*  Once a day, once a phase                    */
/* -------------------------------------------- */

function phaseNow() { try { return Number(game.settings.get(HM.id, "siege").phase) || 0; } catch (e) { return 0; } }
/** Phases run Day 1, Night 1, Day 2..., so a day and the night after it share a number. */
const dayNow = () => Math.floor(phaseNow() / 2);

/** False if this was already done today and the player leaves it there. The table can always overrule the board. */
export async function mayToday(actor, key, what) {
  if (actor.getFlag(HM.id, "daily")?.[key] !== dayNow()) return true;
  return !!(await DialogV2().confirm({ window: { title: "Once a day" },
    content: `<p>${esc(actor.name)} has already ${esc(what)} today, by the siege board. Do it anyway?</p><p class="hint">Say yes only if the board hasn't been moved on to the right day.</p>`, rejectClose: false }));
}
export const doneToday = (actor, key) => actor.setFlag(HM.id, "daily", { ...(actor.getFlag(HM.id, "daily") ?? {}), [key]: dayNow() });

/** An act of devotion: each different one counts once per phase, up to two a phase. */
export function actsThisPhase(actor) {
  const f = actor.getFlag?.(HM.id, "acts");
  return f && f.phase === phaseNow() && f.path === actor.system.path ? [...(f.done ?? [])] : [];
}
export async function doAct(actor, i, name) {
  const done = actsThisPhase(actor);
  if (done.includes(i)) return ui.notifications.warn("That act has already counted this phase. A different one still can.");
  if (done.length >= RULES.actsPerPhase) return ui.notifications.warn(`Only ${RULES.actsPerPhase} acts of devotion count each phase.`);
  const devotion = Math.min(10, (actor.system.devotion ?? 0) + 1);
  await actor.update({ "system.devotion": devotion, [`flags.${HM.id}.acts`]: { phase: phaseNow(), path: actor.system.path, done: [...done, i] } });
  return tell(actor, "An act of devotion", `<p>${esc(name)}</p><p>Devotion is now <b>${devotion}</b>.</p>`);
}

/* -------------------------------------------- */
/*  Messages only the player and the GM see      */
/* -------------------------------------------- */

const ownersAndGM = actor => game.users.filter(u => u.isGM || actor.testUserPermission(u, "OWNER")).map(u => u.id);
const gms = () => game.users.filter(u => u.isGM).map(u => u.id);
function tell(actor, title, html, whisper = ownersAndGM(actor)) {
  return ChatMessage.create({ speaker: { alias: title }, whisper, content: `<div class="hm-roll hm-card"><header><h3>${esc(title)}</h3><span class="hm-target">${esc(actor.name)}</span></header>${html}</div>` });
}
async function pick(list) { const r = await new Roll("1d6").evaluate(); return { n: r.total, text: list[r.total - 1] }; }

/** On the GM's client: when Marks rise, say what that means. */
export function registerMarkHooks() {
  Hooks.on("preUpdateActor", (actor, changed, options) => {
    if (actor.type === "villager" && foundry.utils.hasProperty(changed, "system.marks")) options.hmOldMarks = actor.system.marks;
  });
  Hooks.on("updateActor", async (actor, changed, options) => {
    if (options.hmOldMarks === undefined || game.users.activeGM?.id !== game.user.id) return;
    const old = options.hmOldMarks, now = actor.system.marks, limit = markLimit(actor);
    if (now <= old) return;
    if (now >= limit) return tell(actor, "Taken", `<p class="hm-warn"><b>${now} Marks.</b> The Other Side has ${esc(actor.name)}, who becomes the GM's villager at the end of the session.</p>`);
    if (actor.system.path === "chaotica" && now >= RULES.favourFrom) {
      await tell(actor, "A hand steadies you", `<p><b>${now} Marks</b>, and you're still yourself, just. You'll be taken at ${limit}. Whatever holds you up asks a small favour. The GM will say what.</p><p>Refuse, and your gifts and powers go dead until dawn.</p>`);
      const f = await pick(FAVOURS);
      return tell(actor, "The Patron's favour", `<p>Suggestion (d6 = ${f.n}): <b>${esc(f.text)}</b></p><p class="hm-hint">Saying yes is accepting a bargain, so it's an act of devotion.</p>`, gms());
    }
    if (old < RULES.darkened && now >= RULES.darkened) return tell(actor, "Darkened", `<p><b>${now} Marks.</b> Holy water and Lantern rites hurt you now, and the ones who wear ordinary faces start whispering to you.</p>`);
    if (old < RULES.shows && now >= RULES.shows) return tell(actor, "The Marks show", `<p><b>${now} Marks.</b> Your tells can't be hidden any more.</p>`);
  });
}

/* -------------------------------------------- */
/*  Shedding a Mark (Liber Chaotica)            */
/* -------------------------------------------- */

const priceOnly = actor => ui.notifications.info(`${actor.name} has nothing left to shed. What remains is the price of the book, 1 Mark for each step.`);

export async function wrestle(actor) {
  const marks = actor.system.marks ?? 0;
  if (afterShedding(actor) === marks) return priceOnly(actor);
  if (!(await mayToday(actor, "wrestled", "wrestled the voice"))) return;
  const r = await rollCheck({ actor, label: "Wrestle the Voice (Power)", target: actor.system.power.value, mod: -marks, modHint: `-1 for each Mark (${marks}).`, whisper: ownersAndGM(actor) });
  if (!r) return;
  await doneToday(actor, "wrestled");
  if (r.success) {
    const now = afterShedding(actor), free = r.margin >= 5;
    await actor.update({ "system.marks": now, ...(free ? { [`flags.${HM.id}.freeGift`]: true } : {}) });
    return tell(actor, "The voice goes quiet", `<p>You lose 1 Mark: <b>${now}</b> left.</p>${free ? "<p>Margin 5 or more: <b>your next gift drains no Power</b>.</p>" : ""}`);
  }
  if (r.complication) {
    await tell(actor, "The voice goes quiet", `<p>It lets you think you won. Gain <b>1 Mark</b> and <b>1 Devotion</b>.</p>`);
    return actor.update({ "system.marks": clampMarks(marks + 1), "system.devotion": Math.min(10, (actor.system.devotion ?? 0) + 1) });
  }
  await tell(actor, "The voice is still there", `<p>The Mark stays, and today your body does one small thing you didn't choose. The GM says what.</p>`);
  // The player's own client can't roll this in secret, so ask the GM's to.
  return toGM("body", { actorId: actor.id });
}

export async function starve(actor) {
  if (afterShedding(actor) === actor.system.marks) return priceOnly(actor);
  const ok = await DialogV2().confirm({ window: { title: "Starve it" },
    content: `<p>Has ${esc(actor.name)} used no gifts, powers or rites for a full day and night?</p><p>Then they lose 1 Mark.</p>`, rejectClose: false });
  if (!ok || !(await mayToday(actor, "starved", "starved it"))) return;
  const now = afterShedding(actor);
  await actor.update({ "system.marks": now });
  await doneToday(actor, "starved");
  return tell(actor, "Starved", `<p>A day and a night without feeding it. You lose 1 Mark: <b>${now}</b> left.</p>`);
}

export async function passOn(actor) {
  if (afterShedding(actor) === actor.system.marks) return priceOnly(actor);
  if (!game.user.isGM && !game.users.activeGM) return ui.notifications.warn("The GM has to be here for this.");
  const others = game.actors.filter(a => a.type === "villager" && a.id !== actor.id && a.system.wounds.value < 5).sort((a, b) => a.name.localeCompare(b.name));
  const res = await DialogV2().wait({
    window: { title: "Pass it on" }, position: { width: 420 }, rejectClose: false,
    content: `<div class="hm-dialog"><p>Give 1 Mark to someone else.</p>
      <div class="form-group"><label>To whom</label><div class="form-fields"><select name="to"><option value="">Someone in town who doesn't know</option>${others.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select></div>
        <p class="hint">A friend has to be willing, so ask first. Someone in town doesn't, but it costs +1 Suspicion, and they may turn up again, changed.</p></div>
      <div class="form-group"><label>If it's someone in town, who?</label><div class="form-fields"><input type="text" name="who" placeholder="e.g. the baker's boy"></div></div></div>`,
    buttons: [{ action: "go", label: "Pass it on", default: true, callback: (e, b) => ({ to: b.form.elements.to.value, who: b.form.elements.who.value.trim() }) }, { action: "cancel", label: "Cancel" }]
  });
  if (!res || res === "cancel" || !(await mayToday(actor, "passed", "passed a Mark on"))) return;
  const upd = { "system.marks": afterShedding(actor) };
  if (!res.to) upd["system.suspicion"] = (actor.system.suspicion ?? 0) + 1;
  await actor.update(upd);
  await doneToday(actor, "passed");
  if (res.to) await toGM("mark", { to: res.to, from: actor.id });
  const name = res.to ? game.actors.get(res.to)?.name : (res.who || "someone in town");
  return tell(actor, "Passed on", `<p>1 Mark goes to <b>${esc(name)}</b>. You have <b>${upd["system.marks"]}</b> left.</p>${res.to ? "" : "<p>+1 Suspicion. They don't know yet.</p>"}`);
}

/* -------------------------------------------- */
/*  What only the GM's client can do            */
/* -------------------------------------------- */

function toGM(op, args) {
  if (game.user.isGM) return gmDoes(op, args);
  game.socket.emit(`system.${HM.id}`, { type: "marks", op, args, userId: game.user.id });
}

async function gmDoes(op, args) {
  if (op === "body") {
    const actor = game.actors.get(args.actorId);
    if (!actor) return;
    const b = await pick(BODY);
    return tell(actor, "What the body does", `<p>Suggestion (d6 = ${b.n}): <b>${esc(b.text)}</b></p>`, gms());
  }
  if (op === "mark") {
    const to = game.actors.get(args.to), from = game.actors.get(args.from);
    if (to?.type !== "villager" || !from) return;
    await tell(to, "A Mark, freely taken", `<p>${esc(from.name)} passes you 1 Mark.</p>`);
    return to.update({ "system.marks": clampMarks((to.system.marks ?? 0) + 1) });
  }
}

export function registerMarkSocket() {
  game.socket.on(`system.${HM.id}`, data => {
    if (data?.type !== "marks" || game.users.activeGM?.id !== game.user.id) return;
    // Players can only act for villagers they own.
    const actor = game.actors.get(data.args?.from ?? data.args?.actorId), user = game.users.get(data.userId);
    if (actor && user && actor.testUserPermission(user, "OWNER")) return gmDoes(data.op, data.args);
  });
}

/* -------------------------------------------- */
/*  Worlds made before 1.18                     */
/* -------------------------------------------- */

const WORDING = 1;
export function registerPathWording() {
  game.settings.register(HM.id, "pathWording", { scope: "world", config: false, type: Number, default: 0 });
}

/** Bring the journals and cards already in a world up to date, once. */
export async function updatePathWording() {
  if (!game.user.isGM || (game.users.activeGM ?? game.user) !== game.user || game.settings.get(HM.id, "pathWording") >= WORDING) return;
  const cards = items => items.filter(i => i.system.description && rewordPaths(i.system.description) !== i.system.description)
    .map(i => ({ _id: i.id, "system.description": rewordPaths(i.system.description) }));
  try {
    for (const journal of game.journal) {
      const updates = journal.pages.filter(p => p.text?.content && rewordPaths(p.text.content) !== p.text.content)
        .map(p => ({ _id: p.id, "text.content": rewordPaths(p.text.content) }));
      if (updates.length) await journal.updateEmbeddedDocuments("JournalEntryPage", updates);
    }
    const loose = cards(game.items.contents);
    if (loose.length) await Item.updateDocuments(loose);
    for (const actor of game.actors) {
      const owned = cards(actor.items.contents);
      if (owned.length) await actor.updateEmbeddedDocuments("Item", owned);
    }
    await game.settings.set(HM.id, "pathWording", WORDING);
  } catch (err) {
    console.warn("Harrowmere | could not finish updating the path rules; will try again next time", err);
  }
}
