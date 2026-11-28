import { ECHOES_CONFIG } from "../config.mjs";

/**
 * Classe de documento Actor do sistema Echoes (Foundry VTT v14).
 */
export class EchoesActor extends foundry.documents.Actor {
  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;

    const updates = {};
    if (!data.img || data.img === "icons/svg/mystery-man.svg") {
      updates.img = ECHOES_CONFIG.defaultImages.actor;
    }

    if (data.type === "character" && !data.prototypeToken?.actorLink) {
      updates.prototypeToken = {
        actorLink: true,
        disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY
      };
    }

    if (Object.keys(updates).length > 0) {
      this.updateSource(updates);
    }
  }

  /** @override */
  getRollData() {
    const data = super.getRollData();

    if (this.type === "character") {
      data.initiativeBonus = this.system.derived?.initiativeBonus ?? this.system.initiativeBonus ?? 0;
      data.defenses = this.system.derived?.defenses ?? {
        physical: { total: 9 },
        mental: { total: 9 }
      };
      data.thresholds = this.system.derived?.thresholds ?? {
        physical: { light: 6, moderate: 9, severe: 12 },
        mental: { light: 6, moderate: 9, severe: 12 }
      };
    } else if (this.type === "npc") {
      data.initiativeBonus = Number(this.system.initiativeBonus) || 0;
      data.defenses = this.system.defenses;
      data.thresholds = this.system.thresholds;
    }

    return data;
  }
}
