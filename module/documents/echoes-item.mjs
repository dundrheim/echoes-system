import { ECHOES_CONFIG } from "../config.mjs";

/**
 * Classe de documento Item do sistema Echoes (Foundry VTT v14).
 */
export class EchoesItem extends foundry.documents.Item {
  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;

    const defaultIcon = ECHOES_CONFIG.defaultImages[data.type];
    if (defaultIcon && (!data.img || data.img === "icons/svg/item-bag.svg")) {
      this.updateSource({ img: defaultIcon });
    }
  }

  /** @override */
  getRollData() {
    const data = super.getRollData();
    if (this.actor) {
      data.actor = this.actor.getRollData();
    }
    return data;
  }
}
