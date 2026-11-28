import { ECHOES_CONFIG } from "../config.mjs";
import { ATTRIBUTE_IDS, SKILL_IDS, RULES } from "../constants.mjs";
import { calculateGiftPmSummary } from "../services/calculations.mjs";
import { computeWeaponPreview } from "../services/combat.mjs";
import { openAttackDialog, openManualDamageDialog } from "../ui/dialogs.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

/**
 * Classe base ItemSheetV2 (Foundry VTT v13) para os 5 tipos de Item do Echoes.
 */
export class EchoesItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["echoes-sheet", "echoes-item-sheet"],
    position: {
      width: 580,
      height: 540
    },
    window: {
      resizable: true
    },
    form: {
      submitOnChange: true,
      closeOnSubmit: false
    },
    actions: {
      editImage: EchoesItemSheet.#onEditImage,
      attackWeapon: EchoesItemSheet.#onAttackWeapon,
      rollDamage: EchoesItemSheet.#onRollDamage
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const item = this.document;
    const system = item.system;

    context.item = item;
    context.system = system;
    context.config = ECHOES_CONFIG;
    context.rules = RULES;
    context.isEditable = this.isEditable;
    context.isGM = game.user.isGM;
    context.typeLabel = game.i18n.localize(`TYPES.Item.${item.type}`);

    // Listas de opções comuns
    context.attributeOptions = ATTRIBUTE_IDS.map((id) => ({
      value: id,
      label: game.i18n.localize(`ECHOES.Attributes.${id}.label`)
    }));
    context.skillOptions = SKILL_IDS.map((id) => ({
      value: id,
      label: game.i18n.localize(`ECHOES.Skills.${id}`)
    }));
    context.rangeOptions = Object.entries(ECHOES_CONFIG.ranges).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.damageTypeOptions = Object.entries(ECHOES_CONFIG.damageTypes).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.weaponCategoryOptions = Object.entries(ECHOES_CONFIG.weaponCategories).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.armorCoverageOptions = Object.entries(ECHOES_CONFIG.armorCoverages).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key),
      checked: Array.isArray(system.coverage) && system.coverage.includes(value)
    }));
    context.giftOriginOptions = Object.entries(ECHOES_CONFIG.giftOrigins).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.intensityOptions = Object.entries(ECHOES_CONFIG.manifestationIntensities).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.activationOptions = Object.entries(ECHOES_CONFIG.manifestationActivations).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.areaOptions = Object.entries(ECHOES_CONFIG.manifestationAreas).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.effectTypeOptions = Object.entries(ECHOES_CONFIG.manifestationEffectTypes).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));

    // Campos de texto auxiliares para arrays simples (traits / tags)
    if (Array.isArray(system.traits)) {
      context.traitsText = system.traits.join(", ");
    }
    if (Array.isArray(system.tags)) {
      context.tagsText = system.tags.join(", ");
    }

    // Prévia de fórmula de ataque/dano quando Item é arma (SPEC seção 5)
    if (item.type === "weapon") {
      context.isOwned = Boolean(item.actor);
      context.weaponPreview = computeWeaponPreview(item.actor, item);
    }

    // Resumo de PM e Manifestações quando aberto diretamente um Item.gift pertencente a um Actor
    if (item.type === "gift") {
      const linked = item.actor
        ? item.actor.items.filter((i) => i.type === "manifestation" && i.system.giftId === item.id)
        : [];
      context.linkedManifestations = linked;
      context.pmSummary = calculateGiftPmSummary(system.degree, linked);
    }

    // Dons disponíveis no mesmo Actor para vincular uma Manifestação
    if (item.type === "manifestation") {
      context.availableGifts = item.actor
        ? item.actor.items.filter((i) => i.type === "gift").map((g) => ({ value: g.id, label: g.name }))
        : [];
    }

    return context;
  }

  /** @override */
  _prepareSubmitData(event, form, formData, updateData) {
    const submitData = super._prepareSubmitData(event, form, formData, updateData);
    const sys = submitData.system;
    if (!sys) return submitData;

    // Normaliza strings separadas por vírgula para ArrayField
    if (typeof sys.traitsText === "string") {
      sys.traits = sys.traitsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      delete sys.traitsText;
    }
    if (typeof sys.tagsText === "string") {
      sys.tags = sys.tagsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      delete sys.tagsText;
    }

    // Normaliza checkboxes múltiplos de cobertura de armadura
    if (this.document.type === "armor") {
      const checked = Array.from(form.querySelectorAll('input[name="coverageChoice"]:checked')).map(
        (el) => el.value
      );
      sys.coverage = checked;
      delete submitData.coverageChoice;
    }

    // Normaliza campos opcionais nullable ("" -> null)
    for (const nullableKey of ["attackBonus", "damageType", "usesPerScene", "usesRemaining"]) {
      if (sys[nullableKey] === "") {
        sys[nullableKey] = null;
      }
    }

    return submitData;
  }

  static async #onEditImage(event, target) {
    if (!this.isEditable) return;
    const field = target.dataset.field || "img";
    const current = foundry.utils.getProperty(this.document, field);
    const PickerClass = foundry.applications?.apps?.FilePicker?.implementation ?? FilePicker;
    const fp = new PickerClass({
      type: "image",
      current,
      callback: (path) => this.document.update({ [field]: path })
    });
    return fp.browse();
  }

  static async #onAttackWeapon() {
    if (!this.document.actor || this.document.type !== "weapon") return;
    try {
      await openAttackDialog(this.document.actor, this.document);
    } catch (err) {
      console.error("Echoes | Erro ao abrir ataque pela ficha da arma:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onRollDamage() {
    if (!this.document.actor || this.document.type !== "weapon") return;
    try {
      await openManualDamageDialog(this.document.actor, this.document);
    } catch (err) {
      console.error("Echoes | Erro ao rolar dano pela ficha da arma:", err);
      ui.notifications.error(err.message);
    }
  }
}

export class EchoesWeaponSheet extends EchoesItemSheet {
  static PARTS = {
    body: {
      template: "systems/echoes/templates/item/weapon.hbs",
      scrollable: [".echoes-item-body"]
    }
  };
}

export class EchoesArmorSheet extends EchoesItemSheet {
  static PARTS = {
    body: {
      template: "systems/echoes/templates/item/armor.hbs",
      scrollable: [".echoes-item-body"]
    }
  };
}

export class EchoesGearSheet extends EchoesItemSheet {
  static PARTS = {
    body: {
      template: "systems/echoes/templates/item/gear.hbs",
      scrollable: [".echoes-item-body"]
    }
  };
}

export class EchoesGiftSheet extends EchoesItemSheet {
  static DEFAULT_OPTIONS = {
    position: {
      width: 640,
      height: 660
    }
  };

  static PARTS = {
    body: {
      template: "systems/echoes/templates/item/gift.hbs",
      scrollable: [".echoes-item-body"]
    }
  };
}

export class EchoesManifestationSheet extends EchoesItemSheet {
  static DEFAULT_OPTIONS = {
    position: {
      width: 620,
      height: 640
    }
  };

  static PARTS = {
    body: {
      template: "systems/echoes/templates/item/manifestation.hbs",
      scrollable: [".echoes-item-body"]
    }
  };
}
