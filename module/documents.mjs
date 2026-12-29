import { HM } from "./config.mjs";
import { NEW_VILLAGER_ART } from "./art.mjs";

export class HarrowmereActor extends Actor {
  /** Default token settings for new actors. */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    const proto = {
      displayBars: CONST.TOKEN_DISPLAY_MODES.OWNER_HOVER,
      bar1: { attribute: "wounds" },
      displayName: CONST.TOKEN_DISPLAY_MODES.HOVER
    };
    if (this.type === "villager" && (!data.img || /mystery-man/.test(data.img))) {
      this.updateSource({ img: NEW_VILLAGER_ART });
      proto.texture = { src: NEW_VILLAGER_ART };
    }
    if (this.type === "villager") Object.assign(proto, { actorLink: true, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY, sight: { enabled: true } });
    else proto.disposition = CONST.TOKEN_DISPOSITIONS.HOSTILE;
    const merged = foundry.utils.mergeObject(proto, data.prototypeToken ?? {}, { inplace: false });
    // Names always showing (John, 29 Dec), except the wooden blocks and carts of Build defences.
    if (!data.flags?.harrowmere?.defence) merged.displayName = CONST.TOKEN_DISPLAY_MODES.ALWAYS;
    this.updateSource({ prototypeToken: merged });
  }

  _onUpdate(changed, options, userId) {
    super._onUpdate(changed, options, userId);
    if (game.user.id !== userId) return;
    if (foundry.utils.hasProperty(changed, "system.wounds.value")) this._syncWoundStatus();
  }

  /** Mirror the damage ladder onto token status icons. */
  async _syncWoundStatus() {
    const step = this.system.wounds.value;
    for (let i = 1; i <= 5; i++) {
      const id = HM.stepStatus[i];
      const want = step === i;
      if (this.statuses.has(id) !== want) {
        try { await this.toggleStatusEffect(id, { active: want, overlay: id === "dead" }); }
        catch (err) { console.warn("Harrowmere | status sync failed", err); }
      }
    }
  }
}
