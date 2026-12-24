import { HM } from "./config.mjs";
import { Siege, SiegeBoard, freshSiege } from "./siege.mjs";
import { sendWave, WAVES } from "./tools.mjs";

/*
 * The campaign guide (John, 24 Dec). One GM button. In a blank or freshly reset world it starts the opening
 * sequence; after that it walks the GM through every scene of the long siege (Running It for Nine), from
 * Session 0 to the aftermath. In a world already in play it offers to reset the adventure.
 * Players only ever see the read-aloud text the GM chooses to show them. GM notes stay in the GM's window.
 */

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const DialogV2 = () => foundry.applications.api.DialogV2;
const PH = name => HM.phases.indexOf(name);
const wave = name => WAVES.findIndex(w => w.name.startsWith(name));

/** Every scene, in order. `read` is for the players; `gm` and `tests` are the GM's alone. */
export const STEPS = [
  { phase: PH("Day 1"), part: "Session 0", title: "The harvest fair and the runner", where: "The square",
    read: [
      "The harvest fair is in full swing in Harrowmere: a greased-pig chase, a puppet show, Ada Fennick's strong beer. Then the church bell starts ringing on its own, and every head turns.",
      "A man staggers out of the North Woods. He wears the torn blue sash of the king's couriers. Three black arrows stand out of his back. He has run for two days without stopping.",
      "\"The Marshal... is coming. Four days. Dawn of the fourth day. Hold until then... Keep a fire on your tower, every night. She'll look for it from Crow Hill. If the fire's out... she'll think you're dead... and she'll turn for Thornwick.\" He presses a brass token stamped with the king's stag into the nearest hand. \"Green ones... and horned ones... both behind me. And... someone paid them. Someone across the river.\""],
    gm: ["The runner is Jory Tallow. Whoever takes his token carries the king's authority, but authority isn't loyalty.",
      "Go round the table: each player introduces their villager, one thing they love about Harrowmere, and where they were when the runner fell. Hand out 15 Grit.",
      "If villagers aren't made yet, do it now: the Quick start button on a blank villager sheet. Form three squads of three, one per gate.",
      "The last line plants Ostrel's treachery. The tower fire is now a goal every night: out at night is Courage -2; out at the end of Night 4 and the army turns back."],
    tests: "Make villagers, form the squads, meet the town." },
  { phase: PH("Day 1"), part: "Session 0", title: "The square in a panic", where: "The square",
    read: ["The runner's body lies under a sheet on the trestle where the pie contest was judged. Nobody has cleared away the pies. The square fills with people all talking at once: who's to blame, who's leaving, who's hiding grain. Women pull children inside. A goat bleats and half the crowd flinches. The bread smell from the mill is gone. In its place is the smell of fear: sweat, wet wool and spilled cider."],
    gm: ["The Seven Samurai scene. Half the town wants to flee to Thornwick, half wants to bar the doors.",
      "Recruiting: every named townsperson has a Want and a Catch. Charisma (with the Standing modifier) or any skill that fits; meeting their Want gives +4 or makes it automatic.",
      "Each recruit brings a raw band of 4 to 8 (Attack 6)."],
    tests: "Who leads, who follows, and the call for blades." },
  { phase: PH("Day 1"), part: "Day 1", title: "Recruiting and drilling; bodies in the river", where: "The town, and the River Gate", town: true,
    read: ["All afternoon, while the town digs and drills, the river gives up its dead. Bodies catch in the reeds below the River Gate, one after another, pale and swollen. Nobody knows their faces."],
    gm: ["The Countess's clock (The Tithe) starts at 2. Clues if they look: river mud on the boots, and no blood in them at all.",
      "Day phase: each squad can lead one defence work, drill a band, recruit, or shop. Players set their plans in Harrowmere by day.",
      "Brandt's farm (The Quickening) starts at 6 and ticks every phase, so it fills on Day 2."],
    tests: "Defence works, bands, the town's mood." },
  { phase: PH("Night 1"), part: "Night 1: the dead, the horned and the small", title: "Dusk: the risen dead", where: "All three gates, the River first", wave: wave("Dusk: the risen dead"), battle: true,
    read: ["The sun goes down red. Down by the river, the reeds begin to move against the current. Then the bodies stand up."],
    gm: ["Three mobs of 10 risen, one per gate; the River mob reaches the wall first. Grave-bats over the church.",
      "They never break. Grave-salt stops them; fire works. Courage drops if townsfolk see their own dead walking."],
    tests: "Teamwork, grave-salt and fire." },
  { phase: PH("Night 1"), part: "Night 1: the dead, the horned and the small", title: "Midnight: the Hornkin", where: "North and South Gates", wave: wave("Midnight: the Hornkin"), battle: true,
    read: ["At midnight the forest goes quiet. Then a horn, and another, and the smell of wet fur and old blood comes over the fields."],
    gm: ["Two Hornkin mobs, a horned hound pack, and a Bloodhorn champion at the North Gate (mob +2 while he lives).",
      "They're stealthy at night. Bells make them falter (Snafued for a round)."],
    tests: "Stealth at night, bells, the champion." },
  { phase: PH("Night 1"), part: "Night 1: the dead, the horned and the small", title: "Before dawn: Snivs under a nob", where: "South and River Gates", wave: wave("Before dawn: Snivs"), battle: true,
    read: ["In the grey before dawn, small shapes scuttle along the ditch, giggling. Something flares behind the line: fire, inside the town."],
    gm: ["Two Snivs mobs and a sneak party with firebombs, led by a Grenn nob and his mob.",
      "Fires behind the line cost Stores. Killing the nob breaks the rest."],
    tests: "Fires behind the line." },
  { phase: PH("Day 2"), part: "Day 2", title: "Dawn and recovery", where: "The town", dawn: true, town: true,
    read: ["Dawn comes up over a town that held. Smoke still hangs over the barricade. Somebody starts ringing the bell, properly this time, and doesn't stop until they're crying."],
    gm: ["Use Next phase on the siege board: Power comes back, nights survived and ranks go up, deeds become improvements, and a new Ballad line waits.",
      "The table writes one line of the Ballad of Harrowmere for the night's best deed. That villager gets a reroll before the next dawn.",
      "Each villager who survived picks a knack (or a path step).",
      "Day phase: rest heals a step, one defence work per squad, shopping, rites. Sell or hand in loot in Harrowmere by day."],
    tests: "Recovery, choices, spending." },
  { phase: PH("Day 2"), part: "Day 2", title: "Brandt's farm", where: "Brandt's farm, outside the barricade",
    read: ["A boy runs in from the Brandt farm, white to the lips. Liesl's time has come, and her mother says something is wrong, and would someone please, please come."],
    gm: ["Only if The Quickening is full. Read the faction sheet: The Child at Brandt's Farm.",
      "The choice in the smoke. Captain Garrow (or Rook, if he's here) gives the order."],
    tests: "Mercy against safety." },
  { phase: PH("Night 2"), part: "Night 2: the Wyldwood and the tunnels", title: "Dusk: the Hornkin probe", where: "North Gate", wave: wave("Dusk: Hornkin probe"), battle: true, nightfall: true,
    read: ["The horns again at dusk, fewer this time. They're testing the wall."],
    gm: ["Use Next phase on the siege board for nightfall (the schemes roll).", "Two Hornkin mobs and a skirmisher group. A softer opening wave."],
    tests: "A breather before the hard part." },
  { phase: PH("Night 2"), part: "Night 2: the Wyldwood and the tunnels", title: "Midnight: the Grenn", where: "North and South Gates", wave: wave("Midnight: the Grenn"), battle: true, warboss: true,
    read: ["Drums. Not the king's. Torches come out of the woods by the hundred, and the Grenn are singing."],
    gm: ["Two Grenn mobs, a gun-mob, boar-riders and a ladder gang. Heavy armour: they need guns.",
      "If your guest warboss has joined, he arrives here: give him the warboss seat and his plunder (15 on his first Grenn night)."],
    tests: "Armour, guns, the warboss's orders." },
  { phase: PH("Night 2"), part: "Night 2: the Wyldwood and the tunnels", title: "Small hours: the Gnawkin", where: "River Gate, and inside the town", wave: wave("Small hours: the Gnawkin"), battle: true,
    read: ["A scratching under the cellar floors. Then the floors give way."],
    gm: ["A Gnawkin swarm and diggers come up under the cellars; glass-gunners on the mill roof.",
      "A fight behind the line. The diggers fill Undermine the Walls unless stopped."],
    tests: "Fighting inside the walls." },
  { phase: PH("Day 3"), part: "Day 3", title: "Someone in town", where: "The town", dawn: true, town: true,
    read: ["The third morning. Faces in the square look thinner. Somebody has been seen where they shouldn't be, and the whispering has started."],
    gm: ["Next phase for dawn, then the Ballad line and knacks.",
      "A cultist strike: refugees open a door, poison the well, or fire the granary. Or run the argument between Rook's letter and Captain Garrow (The Lantern and the Crown).",
      "Daylight expeditions suit today: the raiders' camp or the charcoal burners."],
    tests: "Who to trust. Suspicion and Standing." },
  { phase: PH("Night 3"), part: "Night 3: the night of horrors", title: "Dusk: the Countess", where: "River Gate, and inside", wave: wave("Dusk: the Countess"), battle: true, nightfall: true,
    read: ["The moon is huge and bone-white, and the river is so still it looks solid. A barge glides up it with no oars and no sail, hung with black silk that doesn't move in the breeze. A lantern burns on its prow with a pale violet flame. You catch a scent of lilies, cold stone and old copper pennies. A figure in a long grey coat stands at the bow and asks, in a pleasant voice, for whoever speaks for Harrowmere."],
    gm: ["Next phase for nightfall.", "Her get (two), two risen mobs, and charmed thralls already inside the walls. The herald's offer: her dead will hold the walls tonight for nine townsfolk.",
      "Witch-Scent finds thralls; holy ground and mind resistance matter."],
    tests: "Witch-Scent, holy ground, resisting the mind." },
  { phase: PH("Night 3"), part: "Night 3: the night of horrors", title: "Midnight: the Thorn Court", where: "They land in the square", wave: wave("Midnight: the Thorn Court"), battle: true,
    read: ["A black skiff comes up the river without a sound. The figures that step out of it are tall and graceful and bleeding, and they are smiling."],
    gm: ["Four raiders and a hunter pair. The Grenn have mauled them: every raider starts Wounded (the wave places them that way).",
      "They take captives and never kill. A puzzle to survive, not to win."],
    tests: "Survive, don't win." },
  { phase: PH("Night 3"), part: "Night 3: the night of horrors", title: "Before dawn: the iron wakes", where: "The church", wave: wave("Before dawn: the Sleepers wake"), battle: true, optional: true,
    read: ["Under the church, something made of iron takes a breath."],
    gm: ["Only if Wake the Relic filled, or someone woke them. Use the Sleepers' faction sheet: the siege's monsters break before them.",
      "Skip this scene otherwise. Don't show the players anything."],
    tests: "Awe, and what comes next." },
  { phase: PH("Day 4"), part: "Day 4", title: "Dawn of the fourth day", where: "The tower", dawn: true, courage: -1,
    read: ["Dawn of the fourth day. Every face is turned to Crow Hill. A rider comes over it at last, alone, half dead, and falls from the saddle at the gate. \"The bridge at Kessford is down. The Marshal is a day behind. Hold. One more night. Keep the fire lit.\""],
    gm: ["The twist: the players' handout promised the army today. Courage -1 (the button below).",
      "Or, darker: no runner comes at all, and the drums never sound.",
      "Next phase for dawn first, with its Ballad line and knacks."],
    tests: "That sinking feeling." },
  { phase: PH("Day 4"), part: "Day 4", title: "Last preparations", where: "The town", town: true,
    read: ["A second rider, in witch-hunter's black, with a letter sealed in red wax: \"Hold until dawn. I am coming. Rook.\""],
    gm: ["Last works, last rites, last confessions. Everyone spends what's left.", "The Great rite of a path takes the whole day and works tonight."],
    tests: "Spend what's left." },
  { phase: PH("Night 4"), part: "Night 4: the finale", title: "All night: everything at once", where: "All three gates", wave: wave("All night: everything at once"), battle: true, nightfall: true, warboss: true,
    read: ["Every horn, every drum, every howl at once. They're all coming tonight."],
    gm: ["Next phase for nightfall.", "The warboss with his warband (plunder 25 and a free Bonebreaker), or three Grenn mobs, a ram crew and a ladder gang. Two Hornkin mobs and a wood-bull. Two Gnawkin swarms and gas-throwers, with a mine under the wall: Walls -4 unless countermined.",
      "Fall back to the church at Walls 0 (or the second line, if they built it). Run as many waves as the table has in it.",
      "Judge the tower fire at the end of the night."],
    tests: "The last stand." },
  { phase: PH("Day 5"), part: "The dawn after", title: "Rook arrives", where: "The weakest gate", wave: wave("Dawn: Rook arrives"), dawn: true,
    read: ["The sun comes up. On the road, a horn, clear and cold. Four knights with lanterns on their lances ride down whatever is still fighting, and behind them walks a man in black with a ledger under his arm."],
    gm: ["Next phase for dawn and the last Ballad line. If the tower fire was out at the end of Night 4, the army turned back: only Rook comes.",
      "Rook's men are friendly tokens; place them at the weakest gate."],
    tests: "Relief, and the ledger opens." },
  { phase: PH("Day 5"), part: "The dawn after", title: "The iron in her chest", where: "The square", ledger: true,
    read: ["Rook's men drag old Mother Hesk out into the square. She doesn't struggle. She mutters, \"The King sleeps.\" Someone in the crowd, very quietly: \"The iron wakes.\""],
    gm: ["Rook hands a loaded pistol to the nearest player: \"The Lantern has carried you through four nights. Carry it now. Shoot the heretic.\"",
      "Give them one breath. If anyone hesitates, argues or looks to the others, Rook shoots her himself: \"There's your damned iron. In your chest, where it belongs.\" Then to the one who hesitated: \"Next time my bullet is for the coward who fails the Lantern or the realm of men.\"",
      "Consequences are on the GM guide page The iron in her chest (shoot -2 Suspicion and a scar; hesitate +2; refuse +3; step in front: Charisma -4)."],
    tests: "Keep it short and sudden." },
  { phase: PH("Day 5"), part: "The dawn after", title: "The king's drums, and the Ballad", where: "The square", ballad: true, ledger: true,
    read: ["If the tower fire burned all night: drums on the road. Pike and shot, banners, cannon, the Marshal on a grey horse. The king's army has come to Harrowmere at last.",
      "Somebody asks for the song. The whole town listens while the Ballad of Harrowmere is read aloud, one night at a time."],
    gm: ["Only read the drums if the fire burned. If it went out, there are no drums: only Rook.",
      "Use the button to post the Ballad to chat. Then open Rook's ledger: the witchfinder judges each name.",
      "If the Sleepers woke, the beacon is the hook for the next adventure."],
    tests: "What it was all for." }
];

/* -------------------------------------------- */
/*  State                                       */
/* -------------------------------------------- */

export function registerCampaignSettings() {
  game.settings.register(HM.id, "campaign", {
    scope: "world", config: false, type: Object, default: { started: false, step: 0 },
    onChange: () => CampaignGuide.instance?.render()
  });
  Hooks.on("updateSetting", s => { if (s.key === `${HM.id}.siege`) CampaignGuide.instance?.render(); });
}

const camp = () => foundry.utils.deepClone(game.settings.get(HM.id, "campaign") ?? { started: false, step: 0 });

/** A blank world: the guide hasn't started and the siege board is untouched. */
export function isBlank() {
  if (camp().started) return false;
  const s = game.settings.get(HM.id, "siege");
  return (s.phase ?? 0) === 0 && !(s.clocks ?? []).some(c => c.filled > 0 && c.faction !== "Countess Varn" && c.faction !== "Brandt's farm") && !(s.ballad ?? []).length;
}

/** The clocks as Running It for Nine starts them. */
function planSiege() {
  const s = freshSiege();
  for (const c of s.clocks) {
    if (c.name === "The Tithe") c.filled = 2;
    if (c.name === "The Quickening") c.filled = 6;
    if (["Ninefold Brotherhood", "Holy Office", "The Thorn Court"].includes(c.faction)) c.active = false;
  }
  s.chronicle = "A new siege. Session 0: the harvest fair and the runner.";
  return s;
}

/** Show read-aloud text to every player, and keep it in chat. */
async function showPlayers(step) {
  const body = step.read.map(p => `<p>${esc(p)}</p>`).join("");
  game.socket.emit(`system.${HM.id}`, { type: "campaignShow", title: step.title, part: step.part, body });
  await ChatMessage.create({ speaker: { alias: "Harrowmere" }, content: `<div class="hm-roll hm-card hm-story"><header><h3>${esc(step.title)}</h3><span class="hm-target">${esc(step.part)}</span></header>${body}</div>` });
}

export function registerCampaignSocket() {
  game.socket.on(`system.${HM.id}`, data => {
    if (data?.type !== "campaignShow" || game.user.isGM) return;
    DialogV2().prompt({
      window: { title: data.part, icon: "fa-solid fa-book-open" },
      position: { width: 520 },
      content: `<div class="hm-dialog hm-story"><h2>${esc(data.title)}</h2>${data.body}</div>`,
      ok: { label: "Go on" }, rejectClose: false
    });
  });
}

/* -------------------------------------------- */
/*  Begin and reset                             */
/* -------------------------------------------- */

export async function beginAdventure() {
  if (!game.user.isGM) return;
  const ok = await DialogV2().confirm({
    window: { title: "Begin the adventure", icon: "fa-solid fa-book-open" },
    content: `<p>Start Hold the Line at Harrowmere from the beginning?</p><ul>
      <li>The siege board starts at Day 1, with the Countess's clock at 2 and Brandt's farm at 6, and the Ninefold, Holy Office and Thorn Court benched until their night.</li>
      <li>Every player sees the opening: the harvest fair and the king's runner.</li>
      <li>This window then walks you through each scene. Your notes in it are never shown to the players.</li></ul>`,
    rejectClose: false
  });
  if (!ok) return;
  await Siege.set(planSiege());
  await game.settings.set(HM.id, "campaign", { started: true, step: 0, began: Date.now() });
  const overview = game.scenes.find(s => s.name !== "Harrowmere battle map" && /harrowmere/i.test(s.name));
  if (overview) await overview.activate();
  await showPlayers(STEPS[0]);
  CampaignGuide.open();
}

/** Put the world back to the start. Asks first, and lets the GM keep the players' villagers. */
export async function resetAdventure() {
  if (!game.user.isGM) return;
  const pcs = game.actors.filter(a => a.type === "villager" && game.users.some(u => !u.isGM && a.testUserPermission(u, "OWNER")));
  const res = await DialogV2().wait({
    window: { title: "Reset the adventure", icon: "fa-solid fa-rotate-left" },
    position: { width: 500 },
    content: `<div class="hm-dialog"><p class="hm-warn"><b>This can't be undone.</b> It puts the world back before Session 0.</p>
      <ul><li>The siege board, the warboss's muster, Rook's ledger and the day's plans go back to the start.</li>
      <li>Enemy tokens and placed defences come off every scene, and the imported attackers are deleted.</li></ul>
      <div class="form-group"><label>Keep the players' villagers</label><div class="form-fields"><input type="checkbox" name="keep" checked></div>
        <p class="hint">${pcs.length} villager${pcs.length === 1 ? "" : "s"} owned by players: ${pcs.map(a => esc(a.name)).join(", ") || "none"}. Untick to delete them, so everyone makes new ones in Session 0.</p></div>
      <div class="form-group"><label>Give kept villagers a fresh start</label><div class="form-fields"><input type="checkbox" name="fresh"></div>
        <p class="hint">Heals them, Grit back to 15, Power full, and clears Suspicion, Marks, deeds, nights, rank and path. Their stats, gear and gifts stay.</p></div>
      <div class="form-group"><label>Clear the chat log</label><div class="form-fields"><input type="checkbox" name="chat"></div></div>
      <div class="form-group"><label>Type RESET to confirm</label><div class="form-fields"><input type="text" name="confirm" autocomplete="off"></div></div></div>`,
    rejectClose: false,
    buttons: [{ action: "go", label: "Reset the adventure", icon: "fa-solid fa-rotate-left", callback: (e, b) => {
      const f = b.form.elements;
      return { keep: f.keep.checked, fresh: f.fresh.checked, chat: f.chat.checked, confirm: f.confirm.value.trim().toUpperCase() };
    } }, { action: "cancel", label: "Cancel", default: true }]
  });
  if (!res || res === "cancel") return;
  if (res.confirm !== "RESET") return ui.notifications.warn("Nothing was reset: type RESET to confirm.");
  const note = ui.notifications.info("Resetting Harrowmere…");

  // Tokens: enemies, NPCs and defences off every scene. Player villagers' tokens stay if their villagers stay.
  for (const scene of game.scenes) {
    const ids = scene.tokens.filter(t => {
      const a = t.actor;
      if (t.getFlag("harrowmere", "defence")) return true;
      if (!a) return true;
      if (a.type === "npc") return true;
      return !res.keep && pcs.includes(game.actors.get(a.id));
    }).map(t => t.id);
    if (ids.length) await scene.deleteEmbeddedDocuments("Token", ids);
  }
  // Imported attackers and the warband's own actors.
  for (const name of ["Tonight's attackers", "Gutrakk's warband"]) {
    const folder = game.folders.find(f => f.type === "Actor" && f.name === name);
    const ids = folder?.contents.map(a => a.id) ?? [];
    if (ids.length) await Actor.deleteDocuments(ids);
  }
  // The players' villagers.
  if (!res.keep && pcs.length) await Actor.deleteDocuments(pcs.map(a => a.id));
  else if (res.fresh) {
    for (const a of pcs) {
      await a.update({ "system.wounds.value": 0, "system.grit": 15, "system.power.value": a.system.power?.max ?? a.system.power?.value ?? 0,
        "system.suspicion": /outsider/i.test(a.system.origin ?? "") ? 1 : 0, "system.marks": 0, "system.deeds": 0, "system.nights": 0, "system.rank": "",
        "system.path": "", "system.devotion": 0, "flags.harrowmere.stable": false, "flags.harrowmere.handedIn": null });
      const steps = a.items.filter(i => i.type === "gift" && i.system.kind === "path").map(i => i.id);
      if (steps.length) await a.deleteEmbeddedDocuments("Item", steps);
    }
  }
  // Boards and records.
  await Siege.set(freshSiege());
  for (const [key, value] of [["warband", { night: "Night 1", budget: 15, units: [], lost: [], history: [] }],
    ["ledger", { entries: [], sentences: {} }], ["townDay", { day: 0, plans: {} }], ["campaign", { started: false, step: 0 }]]) {
    try { await game.settings.set(HM.id, key, value); } catch (err) { console.warn(`Harrowmere | reset: ${key}`, err); }
  }
  if (res.chat) await ChatMessage.deleteDocuments(game.messages.map(m => m.id));
  ui.notifications.remove?.(note);
  ui.notifications.info("Harrowmere is reset. Press the campaign button again to begin the adventure.");
  CampaignGuide.instance?.render();
}

/** The one GM button: begin in a blank world, otherwise open the guide (which can also reset). */
export function campaignButton() {
  if (!game.user.isGM) return;
  if (isBlank()) return beginAdventure();
  return CampaignGuide.open();
}

/* -------------------------------------------- */
/*  The guide window                            */
/* -------------------------------------------- */

export class CampaignGuide extends HandlebarsApplicationMixin(ApplicationV2) {
  static instance = null;
  static open() {
    if (!game.user.isGM) return;
    this.instance ??= new CampaignGuide();
    return this.instance.render({ force: true });
  }
  static DEFAULT_OPTIONS = {
    id: "harrowmere-campaign",
    classes: ["harrowmere", "hm-campaign"],
    window: { title: "The campaign: Hold the Line at Harrowmere", icon: "fa-solid fa-book-open", resizable: true },
    position: { width: 620, height: 760 },
    actions: {
      go: CampaignGuide.#onGo, show: CampaignGuide.#onShow, wave: CampaignGuide.#onWave, nextPhase: CampaignGuide.#onNextPhase,
      board: () => SiegeBoard.open(), town: () => game.harrowmere.openTown?.(), ledger: () => game.harrowmere.openLedger?.(),
      seat: () => game.harrowmere.seatWarboss?.(), battle: CampaignGuide.#onBattle, courage: CampaignGuide.#onCourage,
      ballad: CampaignGuide.#onBallad, begin: () => beginAdventure(), reset: () => resetAdventure(), jump: CampaignGuide.#onJump
    }
  };
  static PARTS = { body: { template: "systems/harrowmere/templates/campaign.hbs" } };

  async _prepareContext() {
    const c = camp();
    const s = game.settings.get(HM.id, "siege");
    const i = Math.max(0, Math.min(STEPS.length - 1, c.step ?? 0));
    const st = STEPS[i];
    const behind = c.started && st.phase > (s.phase ?? 0);
    return {
      started: !!c.started, blank: isBlank(), i, n: i + 1, total: STEPS.length, step: st, first: i === 0, last: i === STEPS.length - 1,
      phaseName: HM.phases[st.phase], boardPhase: HM.phases[s.phase ?? 0], behind, ahead: c.started && st.phase < (s.phase ?? 0),
      waveName: st.wave >= 0 && st.wave !== undefined ? WAVES[st.wave]?.name : null,
      fire: s.fire, walls: s.walls, stores: s.stores, courage: s.courage,
      list: STEPS.map((x, k) => ({ k, title: x.title, part: x.part, cur: k === i, done: k < i }))
    };
  }

  static async #onGo(event, target) {
    const c = camp();
    c.step = Math.max(0, Math.min(STEPS.length - 1, (c.step ?? 0) + Number(target.dataset.delta)));
    await game.settings.set(HM.id, "campaign", c);
  }
  static async #onJump(event, target) {
    const c = camp();
    c.step = Number(target.value ?? target.dataset.k) || 0;
    await game.settings.set(HM.id, "campaign", c);
  }
  static #onShow() { return showPlayers(STEPS[camp().step ?? 0]); }
  static #onWave() { const st = STEPS[camp().step ?? 0]; if (st.wave >= 0) return sendWave(st.wave); }
  static #onNextPhase() { return SiegeBoard.nextPhase(); }
  static async #onBattle() {
    const sc = game.scenes.getName("Harrowmere battle map");
    if (!sc) return ui.notifications.warn("No battle map scene in this world.");
    return sc.activate();
  }
  static async #onCourage() {
    const st = STEPS[camp().step ?? 0];
    await Siege.adjust("courage", st.courage ?? -1);
    ui.notifications.info(`Courage ${st.courage ?? -1}.`);
  }
  static async #onBallad() {
    const s = game.settings.get(HM.id, "siege");
    const lines = (s.ballad ?? []).filter(b => b.line);
    if (!lines.length) return ui.notifications.warn("The Ballad has no lines yet. Write them on the siege board.");
    return ChatMessage.create({ speaker: { alias: "Harrowmere" }, content: `<div class="hm-roll hm-card hm-story"><header><h3>The Ballad of Harrowmere</h3></header>${lines.map(b => `<p><i>${esc(b.line)}</i><br><small>${esc(b.night)}${b.villager ? `, ${esc(b.villager)}` : ""}</small></p>`).join("")}</div>` });
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.element.querySelector("[data-hm-jump]")?.addEventListener("change", ev => CampaignGuide.#onJump.call(this, ev, ev.target));
  }
  _onClose(options) { super._onClose?.(options); if (CampaignGuide.instance === this) CampaignGuide.instance = null; }
}
