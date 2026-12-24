import { HM } from "./config.mjs";

const fields = foundry.data.fields;
const int = (initial = 0, opts = {}) => new fields.NumberField({ required: true, nullable: false, integer: true, initial, ...opts });
const str = (initial = "") => new fields.StringField({ required: true, blank: true, initial });
const bool = (initial = false) => new fields.BooleanField({ initial });
const html = () => new fields.HTMLField({ required: true, blank: true, initial: "" });
const track = (value, max) => new fields.SchemaField({ value: int(value, { min: 0 }), max: int(max, { min: 0 }) });

/* -------------------------------------------- */
/*  Actors                                      */
/* -------------------------------------------- */

export class VillagerData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const ability = (v = 8) => new fields.SchemaField({ value: int(v, { min: 0, max: 30 }) });
    return {
      origin: str("Local"),
      profession: str(),
      abilities: new fields.SchemaField({
        str: ability(), dex: ability(), con: ability(), int: ability(), wis: ability(), cha: ability()
      }),
      power: track(8, 8),
      standing: int(10, { min: 0, max: 20 }),
      suspicion: int(0, { min: 0 }),
      marks: int(0, { min: 0, max: 10 }),
      grit: int(15, { min: 0 }),
      wounds: track(0, 5),
      armourBase: int(0, { min: 0 }),
      protectionBase: int(0, { min: 0 }),
      rank: str(),
      nights: int(0, { min: 0 }),
      deeds: int(0, { min: 0, max: 3 }),
      path: str(),
      devotion: int(0, { min: 0, max: 10 }),
      silver: str(),
      boon: str(), burden: str(), quirk: str(), hope: str(), kin: str(), secret: str(),
      scars: str(),
      gear: html(),
      biography: html()
    };
  }

  prepareDerivedData() {
    let armour = this.armourBase;
    let protection = this.protectionBase;
    for (const item of this.parent.items ?? []) {
      if (item.type !== "armour" || !item.system.equipped) continue;
      armour += item.system.rating;
      protection += item.system.protection;
    }
    this.armour = armour;
    this.protection = protection;
    this.wounds.max = 5;
    this.resist = Math.max(this.abilities.wis.value, this.power.value);
    this.init = this.abilities.dex.value + 0.5; // players win ties
    this.stepLabel = HM.steps[this.wounds.value] ?? "Okay";
  }
}

export class NpcData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      faction: str(),
      attack: int(10, { min: 0, max: 30 }),
      damage: str("W3K"),
      ap: bool(false),
      blessed: bool(false),
      blessedDawns: int(0, { min: 0, max: 2 }),
      cursed: bool(false),
      nature: str("auto"),
      hurtBy: str("auto"),
      armour: int(0, { min: 0 }),
      protection: int(0, { min: 0 }),
      breaksAt: int(4, { min: 1, max: 6 }),
      ignore: int(0, { min: 0, max: 2 }),
      lives: int(1, { min: 1, max: 3 }),
      killsTaken: int(0, { min: 0 }),
      mob: bool(false),
      heldBack: bool(false),
      cost: int(0, { min: 0 }),
      wounds: track(0, 5),
      stats: new fields.SchemaField({
        str: int(0, { min: 0 }), dex: int(0, { min: 0 }), con: int(0, { min: 0 }),
        int: int(0, { min: 0 }), wis: int(0, { min: 0 }), cha: int(0, { min: 0 }),
        power: int(0, { min: 0 }), stealth: int(0, { min: 0 })
      }),
      notes: html()
    };
  }

  prepareDerivedData() {
    this.wounds.max = 5;
    this.init = this.stats.dex || 0;
    this.stepLabel = HM.steps[this.wounds.value] ?? "Okay";
    this.broken = this.breaksAt < 6 && this.wounds.value >= this.breaksAt;
    this.resist = Math.max(this.stats.wis, this.stats.power);
  }
}

/* -------------------------------------------- */
/*  Items                                       */
/* -------------------------------------------- */

export class WeaponData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      damage: str("W3K"),
      skill: str(),
      ability: str("str"),
      ap: bool(false),
      blessed: bool(false),
      blessedDawns: int(0, { min: 0, max: 2 }), // dawns until a borrowed blessing fades; 0 is for good
      cursed: bool(false),
      powder: str("none"),
      attack: int(0, { min: 0 }),
      reload: str(),
      price: str(),
      description: html()
    };
  }
}

export class ArmourData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      rating: int(1, { min: 0 }),
      protection: int(0, { min: 0 }),
      equipped: bool(true),
      price: str(),
      description: html()
    };
  }
}

export class SpecialtyData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      ability: str("str"),
      kind: str("common"),
      flat: int(10, { min: 0 }),
      description: html()
    };
  }

  prepareDerivedData() {
    const actor = this.parent.actor;
    const base = actor?.system.abilities?.[this.ability]?.value ?? 0;
    switch (this.kind) {
      case "weakness": this.rating = 1; break;
      case "narrow":
      case "open": this.rating = base + 6; break;
      case "flat": this.rating = this.flat; break;
      default: this.rating = base + 4;
    }
    this.physical = HM.abilities[this.ability]?.physical ?? false;
  }
}

export class GiftData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      kind: str("inborn"),
      tell: str(),
      drain: int(1, { min: 0 }),
      tiers: bool(false),
      roll: str("power"),
      description: html()
    };
  }
}

export class GearData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      quantity: int(1, { min: 0 }),
      price: str(),
      description: html()
    };
  }
}

export class TraitData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      kind: str("other"),
      cost: str(),
      description: html()
    };
  }
}
