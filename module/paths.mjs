import { HM } from "./config.mjs";
import { RULES, actsThisPhase, chaoticaSteps } from "./marks.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

/** The four paths of devotion, from the play cards. Steps open at Devotion 0 (on attuning), 3 and 6; at 10 the path takes you.
 * Each act of devotion on a path's list counts once per phase, up to two a phase. A villager walks one path at a time. */
export const PATHS = {
  lantern: {
    name: "The Lantern Psalter", lead: "Led on Wisdom. The Church's own book, kept by the priest.",
    price: "To take step 1, confess everything to a priest, gift and all (the priest writes it down). Lie to a priest, or use cunning-craft or a night rite, and your path powers go dark until you confess again. A gift you've confessed is allowed. The witchfinder approves: -1 Suspicion at each step while your vows hold.",
    acts: ["Keep a vigil all night", "Confess", "Spare an enemy who begs", "Carry the flame into danger", "Bury the dead properly"],
    cost: { "system.suspicion": -1 }, costText: "-1 Suspicion",
    steps: [
      ["Votary", "Lantern-Light: once per scene, raise a flame and every dead or darkened thing in sight must resist or recoil a step.", "Hallow Ground (Major): one area becomes holy ground for the rest of the siege. Needs grave-salt and a full mass."],
      ["Warden", "Rebuke: once per scene, one dead or darkened thing in sight resists on its Power or takes W3K.", "Call the Watchers (Major): the spirits of Harrowmere's old defenders guard one gate for a night. A band, Attack 10, hurt only by witchery and blessed steel. Courage +1 while they stand."],
      ["Saint-in-waiting", "The Undying Flame: once per session, everyone in sight shakes off Frightened and resists the mind at +4.", "The Dawn Vigil (Great): the whole town is holy ground for one night, and Courage +2. The undying will not come that night."]
    ]
  },
  ferrum: {
    name: "Liber Ferrum", lead: "Led on Intelligence or Wisdom. The iron book of the old rite, hidden for centuries.",
    price: "+1 Suspicion at each step, because the Iron Rite is heresy. Lantern priests know its words when they hear them.",
    acts: ["Recite the Litany in battle", "Protect the relic", "Repair iron with your own hands", "Answer the call and response", "Hold a wall that should have fallen"],
    cost: { "system.suspicion": 1 }, costText: "+1 Suspicion",
    steps: [
      ["Iron-Sworn", "Iron Does Not Bend: once per scene, recite the Litany, and you and your band resist fear at +4 for the scene.", "Wake the Iron (Minor): for a night, a band's guns misfire only on a 20, and one falconet deals +1 step."],
      ["Iron-Warden", "Oath-Iron: iron you wear also protects against witchery, as a blessed medal.", "Bind the Gate (Major): one gate's iron will not break for a night. The first Walls loss at that gate is ignored."],
      ["The Waking", "Voice of the Sleeper: once per session, ask the sleeping king a question. He answers in a dream, truly but strangely.", "Raise the Iron Warden (Great): the old iron figure under the church fights for one scene. Attack 14, D2K, armour 5. Afterwards, +3 Suspicion for everyone present."]
    ]
  },
  mortis: {
    name: "Liber Mortis", lead: "Led on Wisdom or Power. A book of the grave, from the marsh castle's library.",
    price: "+1 Mark at each step. Dogs and horses won't go near you. Something old in the marsh hears every rite you work.",
    acts: ["Speak with the dead", "Take something from a grave", "Raise a corpse", "Let a wounded friend die when you could have saved them", "Drink from the marsh"],
    cost: { "system.marks": 1 }, costText: "+1 Mark",
    steps: [
      ["Grave-Speaker", "Ask a corpse three questions, once per scene. It must answer.", "Foul the Ground (Major): one area becomes fouled ground. Needed before you can raise the dead outside the churchyard."],
      ["Bone-Caller", "Cold Hands: once per scene, a bare-handed attack chills the living (W4M, and Snafued).", "Raise the Fallen (Major): up to six corpses rise as a band for one night. Attack 8, never break, feel nothing, then collapse. Courage -1 if townsfolk see; -2 and Standing -3 if they're the town's own dead."],
      ["Lord of the Barrow", "Death Can Wait: once per session, an ally who would be Killed is Down instead.", "The Grey Host (Great): the churchyard rises for a night, a whole mob of the dead at your command. The marsh castle will want you, or want you dead."]
    ]
  },
  chaotica: {
    name: "Liber Chaotica", lead: "Led on Power. The book of the Other Side, passed hand to hand by those who wear ordinary faces.",
    price: "+1 Mark at each step, but you can carry more of them than others: you're taken at 8, 9 then 10 Marks, not 7. At step 3, the GM gets one free complication against you each session. The ones who wear ordinary faces will think you're one of them.",
    acts: ["Accept a bargain", "Use a gift where all can see", "Flaunt a Mark in front of someone it frightens", "Spill blood on a rite", "Answer the Whispers' questions"],
    cost: { "system.marks": 1 }, costText: "+1 Mark",
    steps: [
      ["Seeker", "Whispers: once per scene, ask the Other Side a question. It answers truly, then asks you one, and you must answer too.", "Open the Veil (Minor): your next gift can't backfire and works as if you rolled a margin of 10, but you gain a Mark."],
      ["Changed", "A second gift: roll on the Stranger gifts table, and gain a Mark.", "Desecrate (Major): one area becomes fouled ground, and blessed things don't work there: no medals, no holy water, no Lantern rites."],
      ["Chosen", "Unmaking: once per session, burst a gate, a wall or a champion (D2K, they resist on Power).", "Summon the Hungry Host (Great): things from the Other Side fall on every foe in sight for a scene. Then roll d6. 1-3: they go back. 4-6: they turn on the town."]
    ]
  }
};
export const STEP_AT = [0, 3, 6];
const MAX = { "system.marks": 10 };

const stepItemName = (key, i) => `${PATHS[key].name} ${i + 1}: ${PATHS[key].steps[i][0]}`;
const hasStep = (actor, key, i) => actor.items.some(it => it.type === "gift" && it.name === stepItemName(key, i));

/** What the sheet shows for the villager's path. */
export function pathContext(actor) {
  const key = actor.system.path;
  const p = PATHS[key];
  if (!p) return null;
  const dev = actor.system.devotion ?? 0;
  const owned = p.steps.map((s, i) => hasStep(actor, key, i));
  const next = owned.findIndex(o => !o);
  const done = actsThisPhase(actor);
  return {
    key, name: p.name, lead: p.lead, price: p.price, costText: p.costText, taken: dev >= 10,
    actsLeft: Math.max(0, RULES.actsPerPhase - done.length), actsMax: RULES.actsPerPhase, turnBack: key === "lantern" ? "Renounce your vows" : "Burn the book",
    acts: p.acts.map((name, i) => ({ i, name, done: done.includes(i) })),
    steps: p.steps.map(([title, power, rite], i) => ({
      i, n: i + 1, title, power, rite, at: STEP_AT[i], owned: owned[i],
      open: !owned[i] && dev >= STEP_AT[i], canTake: !owned[i] && dev >= STEP_AT[i] && i === next
    }))
  };
}

/** Take a step: its card goes on the sheet and its price is paid. */
export async function takeStep(actor, key, i, { why = "" } = {}) {
  const p = PATHS[key];
  if (!p || hasStep(actor, key, i)) return;
  const pack = game.packs.get(`${HM.id}.gifts`);
  const idx = pack ? await pack.getIndex() : [];
  const entry = idx.find?.(e => e.name === stepItemName(key, i));
  if (entry) {
    const data = (await pack.getDocument(entry._id)).toObject();
    delete data._id; delete data.folder;
    await actor.createEmbeddedDocuments("Item", [data]);
  }
  const upd = {};
  for (const [path, d] of Object.entries(p.cost)) {
    const cur = Number(foundry.utils.getProperty(actor, path)) || 0;
    upd[path] = Math.max(0, Math.min(MAX[path] ?? 99, cur + d));
  }
  await actor.update(upd);
  const [title, power, rite] = p.steps[i];
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    whisper: [...game.users.filter(u => u.isGM || actor.testUserPermission(u, "OWNER")).map(u => u.id)],
    content: `<div class="hm-roll hm-card"><header><h3>${esc(p.name)}, step ${i + 1}: ${esc(title)}</h3></header>
      <p><b>Power.</b> ${esc(power)}</p><p><b>Rite.</b> ${esc(rite)}</p><p class="hm-parts">${esc(p.costText)}.${why ? ` ${esc(why)}` : ""}</p></div>`
  });
}

/** Leave a path: the book burns (or the vows are renounced), and its powers and Devotion go. True if they left it. */
export async function turnBack(actor) {
  const key = actor.system.path, p = PATHS[key];
  if (!p) return false;
  const steps = key === "chaotica" ? chaoticaSteps(actor) : 0, marks = actor.system.marks ?? 0;
  const taken = steps > 0 && marks >= RULES.taken;
  const how = key === "lantern" ? "renounce their vows in front of the priest" : "confess, and burn the book";
  const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: `Turn back from ${p.name}` },
    content: `<p>${esc(actor.name)} must ${how}. They lose all their Devotion and their path powers.</p>
      ${taken ? `<p class="hm-warn"><b>Nothing holds them up any more.</b> With ${marks} Marks, they're taken on the spot. Get below ${RULES.taken} first.</p>`
        : steps ? `<p>The price of the book goes with it: ${steps} Mark${steps === 1 ? "" : "s"}.</p>` : ""}<p>Do it?</p>`, rejectClose: false });
  if (!ok) return false;
  const cards = actor.items.filter(i => i.type === "gift" && p.steps.some((s, n) => i.name === stepItemName(key, n))).map(i => i.id);
  const upd = { "system.path": "", "system.devotion": 0 };
  if (steps && !taken) upd["system.marks"] = Math.max(0, marks - steps);
  await actor.update(upd);
  if (cards.length) await actor.deleteEmbeddedDocuments("Item", cards);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    whisper: game.users.filter(u => u.isGM || actor.testUserPermission(u, "OWNER")).map(u => u.id),
    content: `<div class="hm-roll hm-card"><header><h3>${esc(actor.name)} turns back from ${esc(p.name)}</h3></header>
      ${taken ? `<p class="hm-warn"><b>${marks} Marks and nothing to hold them up: the Other Side takes ${esc(actor.name)} on the spot.</b></p>`
        : `<p>Their Devotion and path powers are gone.${steps ? ` ${steps} Mark${steps === 1 ? " goes" : "s go"} with the book.` : ""}</p>`}</div>`
  });
  return true;
}

/* -------------------------------------------- */
/*  The GM attunes a villager                   */
/* -------------------------------------------- */

/** GM button: attune the villager behind each selected token to a path. */
export async function attuneSelected() {
  if (!game.user.isGM) return;
  const actors = [...new Set((canvas.tokens?.controlled ?? []).map(t => t.actor).filter(a => a?.type === "villager"))];
  if (!actors.length) return ui.notifications.warn("Select a villager's token first.");
  const opts = Object.entries(PATHS).map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join("");
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: "Attune to a path" },
    position: { width: 460 },
    content: `<div class="hm-dialog"><p>Attune <b>${actors.map(a => esc(a.name)).join(", ")}</b>. Only ${actors.length > 1 ? "their players" : "their player"} and you see it.</p>
      <div class="form-group"><label>Path</label><div class="form-fields"><select name="path">${opts}</select></div></div>
      <div class="form-group"><label>What they did</label><div class="form-fields"><input type="text" name="why" placeholder="e.g. threw a puppy into the well"></div></div>
      <div class="form-group"><label>Step 1 now</label><div class="form-fields"><input type="checkbox" name="step" checked></div>
        <p class="hint">Gives step 1's power and rite and charges its price (+1 Mark, +1 Suspicion, or -1 for the Psalter). Untick to only set the path; they take step 1 later from their sheet.</p></div></div>`,
    rejectClose: false,
    buttons: [{ action: "go", label: "Attune", icon: "fa-solid fa-book-skull", default: true, callback: (e, b) => {
      const f = b.form.elements;
      return { path: f.namedItem("path").value, why: f.namedItem("why").value.trim(), step: f.namedItem("step").checked };
    } }, { action: "cancel", label: "Cancel" }]
  });
  if (!res || res === "cancel") return;
  for (const a of actors) await attune(a, res.path, res);
}

export async function attune(actor, key, { why = "", step = true } = {}) {
  if (!game.user.isGM || !PATHS[key]) return;
  // One path each: they have to turn back from the old one first.
  if (PATHS[actor.system.path] && actor.system.path !== key && !(await turnBack(actor))) return;
  const upd = { "system.path": key };
  if (actor.system.path !== key) upd["system.devotion"] = 0;
  await actor.update(upd);
  if (step) await takeStep(actor, key, 0, { why });
  const users = game.users.filter(u => !u.isGM && actor.testUserPermission(u, "OWNER")).map(u => u.id);
  const msg = { type: "attuned", actorId: actor.id, path: key, why, users };
  game.socket.emit(`system.${HM.id}`, msg);
  if (!users.length) ui.notifications.info(`${actor.name} is attuned to ${PATHS[key].name}. No player owns them, so nobody got the message.`);
  else ui.notifications.info(`${actor.name} is attuned to ${PATHS[key].name}. Their player has been told.`);
}

/** On every client: show the attunement to the player whose villager it is. */
export function registerPathSocket() {
  game.socket.on(`system.${HM.id}`, data => {
    if (data?.type !== "attuned" || !data.users?.includes(game.user.id)) return;
    const actor = game.actors.get(data.actorId);
    const p = PATHS[data.path];
    if (!actor || !p) return;
    const [title, power, rite] = p.steps[0];
    foundry.applications.api.DialogV2.prompt({
      window: { title: "Something answers", icon: "fa-solid fa-book-skull" },
      position: { width: 460 },
      content: `<div class="hm-dialog hm-attuned"><h2>${esc(actor.name)} is attuned to ${esc(p.name)}</h2>
        ${data.why ? `<p><i>${esc(data.why)}.</i></p>` : ""}
        <p>${esc(p.lead)}</p>
        <p><b>Step 1, ${esc(title)}.</b> ${esc(power)}</p><p><b>Rite.</b> ${esc(rite)}</p>
        <p class="hint"><b>The price:</b> ${esc(p.price)}</p>
        <p class="hint">Your sheet's Story tab shows the path. Each act of devotion listed there is worth 1 Devotion a phase, up to ${RULES.actsPerPhase} a phase. Steps 2 and 3 open at Devotion 3 and 6. At 10, the path takes you. Keep it to yourself if you like: nobody else saw this.</p></div>`,
      ok: { label: "So be it" },
      rejectClose: false
    }).then(() => actor.sheet?.render(true));
  });
}
