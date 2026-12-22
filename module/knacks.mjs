const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
export const KNACK_COST = 3;

/**
 * The knack page: every knack from the Boons, burdens and traits compendium.
 * A knack can be bought with 3 deeds (an improvement, John's house rule), or taken free as the knack
 * you earn at dawn after surviving a night.
 */
export async function openKnacks(actor) {
  const p = game.packs.get("harrowmere.traits");
  if (!p) return ui.notifications.warn("The traits compendium is missing.");
  const docs = (await p.getDocuments()).filter(d => d.system.kind === "knack").sort((a, b) => a.name.localeCompare(b.name));
  const owned = new Set(actor.items.filter(i => i.type === "trait").map(i => i.name));
  const deeds = actor.system.deeds ?? 0;
  const strip = h => String(h ?? "").replace(/<p><i>.*?<\/i><\/p>/g, "").replace(/<[^>]+>/g, " ").trim();
  const rows = docs.map((d, i) => `<label class="hm-knack ${owned.has(d.name) ? "owned" : ""}">
      <input type="radio" name="k" value="${d.id}" ${owned.has(d.name) ? "disabled" : ""} ${i === docs.findIndex(x => !owned.has(x.name)) ? "checked" : ""}>
      <span><b>${esc(d.name)}</b>${owned.has(d.name) ? " <small>(already yours)</small>" : ""}<br>${esc(strip(d.system.description))}</span></label>`).join("");
  const canBuy = deeds >= KNACK_COST;
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: `Knacks: ${actor.name}` },
    position: { width: 520 },
    content: `<div class="hm-dialog hm-knacks"><p>You have <b>${deeds}</b> deed${deeds === 1 ? "" : "s"}. A knack costs ${KNACK_COST} deeds, or take one free as your knack at dawn after surviving a night.</p>
      <div class="hm-knack-list">${rows}</div></div>`,
    rejectClose: false,
    buttons: [
      { action: "buy", label: `Spend ${KNACK_COST} deeds`, icon: "fa-solid fa-star", default: canBuy, disabled: !canBuy,
        callback: (e, b) => ({ how: "deeds", id: b.form.elements.namedItem("k")?.value }) },
      { action: "dawn", label: "Free dawn knack", icon: "fa-solid fa-sun", default: !canBuy,
        callback: (e, b) => ({ how: "dawn", id: b.form.elements.namedItem("k")?.value }) },
      { action: "cancel", label: "Cancel" }
    ]
  });
  if (!res?.id) return;
  const doc = docs.find(d => d.id === res.id);
  if (!doc || owned.has(doc.name)) return;
  if (res.how === "deeds") {
    if ((actor.system.deeds ?? 0) < KNACK_COST) return ui.notifications.warn(`${actor.name} needs ${KNACK_COST} deeds.`);
    await actor.update({ "system.deeds": actor.system.deeds - KNACK_COST });
  }
  const data = doc.toObject(); delete data._id; delete data.folder;
  await actor.createEmbeddedDocuments("Item", [data]);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="hm-roll hm-card"><header><h3>A new knack: ${esc(doc.name)}</h3></header><p>${esc(strip(doc.system.description))}</p>
      <p class="hm-parts">${res.how === "deeds" ? `Bought with ${KNACK_COST} deeds.` : "Taken as the knack for surviving the night."}</p></div>`
  });
}
