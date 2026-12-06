import { ECHOES_CONFIG } from "../config.mjs";
import {
  ATTRIBUTE_IDS,
  MANIFESTATION_CONTROL_TIERS,
  MANIFESTATION_LIMITATION_TIERS,
  MANIFESTATION_VERSATILITY_TIERS,
  RULES,
  SKILL_IDS
} from "../constants.mjs";
import { calculateGiftPmSummary } from "../services/calculations.mjs";
import { computeWeaponPreview } from "../services/combat.mjs";
import { calculateSuggestedPMCost } from "../services/gifts.mjs";
import { sortLocalizedEntries } from "../services/rename-sync.mjs";
import {
  getEffectDefinition,
  getIntensityOptions,
  resolveEffectIntensityBonus,
  resolveInstanceAutomationStatus
} from "../services/effects-catalog.mjs";
import { openAttackDialog, openManualDamageDialog } from "../ui/dialogs.mjs";
import { openEffectPickerDialog } from "../ui/effect-picker.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

/**
 * Classe base ItemSheetV2 (Foundry VTT v14 — Echoes v0.3.0) para os 5 tipos de Item.
 */
export class EchoesItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["echoes-sheet", "echoes-item-sheet"],
    position: {
      width: 600,
      height: 560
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
      rollDamage: EchoesItemSheet.#onRollDamage,
      openEffectPicker: EchoesItemSheet.#onOpenEffectPicker,
      removeEffectInstance: EchoesItemSheet.#onRemoveEffectInstance,
      applySuggestedPm: EchoesItemSheet.#onApplySuggestedPm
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
    context.skillOptions = sortLocalizedEntries(
      SKILL_IDS.map((id) => ({
        value: id,
        label: game.i18n.localize(`ECHOES.Skills.${id}`)
      })),
      game.i18n?.lang || "pt-BR"
    );
    context.rangeOptions = Object.entries(ECHOES_CONFIG.ranges).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.manifestationRangeOptions = Object.entries(ECHOES_CONFIG.manifestationRanges).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.manifestationDurationOptions = Object.entries(ECHOES_CONFIG.manifestationDurations).map(([value, key]) => ({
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
    context.firearmSizeOptions = Object.entries(ECHOES_CONFIG.firearmSizes).map(([value, key]) => ({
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
    context.intensityOptions = getIntensityOptions();
    context.activationOptions = Object.entries(ECHOES_CONFIG.manifestationActivations).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.areaOptions = Object.entries(ECHOES_CONFIG.manifestationAreas).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));

    if (Array.isArray(system.traits)) {
      context.traitsText = system.traits.join(", ");
    }
    if (Array.isArray(system.tags)) {
      context.tagsText = system.tags.join(", ");
    }

    if (item.type === "weapon") {
      context.isOwned = Boolean(item.actor);
      context.weaponPreview = computeWeaponPreview(item.actor, item);
    }

    if (item.type === "gift") {
      const linked = item.actor
        ? item.actor.items.filter((i) => i.type === "manifestation" && i.system.giftId === item.id)
        : [];
      context.linkedManifestations = linked;
      context.pmSummary = calculateGiftPmSummary(system.degree, linked);
    }

    if (item.type === "manifestation") {
      context.availableGifts = item.actor
        ? item.actor.items.filter((i) => i.type === "gift").map((g) => ({ value: g.id, label: g.name }))
        : [];

      const rawInstances = Array.isArray(system.effectInstances) ? system.effectInstances : [];
      context.effectInstancesView = rawInstances.map((inst) => {
        const def = getEffectDefinition(inst.type);
        const fields = new Set(def?.configFields ?? ["scope", "notes"]);
        const automationStatus = resolveInstanceAutomationStatus(inst);
        const cfg = inst.config ?? {};
        const label = inst.type === "custom"
          ? (inst.customName || game.i18n.localize("ECHOES.Effects.customLabel"))
          : (def && game.i18n.has(def.labelKey) ? game.i18n.localize(def.labelKey) : (def?.label ?? inst.type));
        const description = def && game.i18n.has(def.descriptionKey)
          ? game.i18n.localize(def.descriptionKey)
          : (def?.description ?? "");

        return {
          id: inst.id,
          type: inst.type,
          isCustom: inst.type === "custom",
          enabled: inst.enabled !== false,
          customName: inst.customName ?? "",
          label,
          description,
          automationStatus,
          automationLabel: game.i18n.localize(`ECHOES.Effects.Automation.${automationStatus}`),
          automationTooltip: game.i18n.localize(`ECHOES.Effects.AutomationTooltip.${automationStatus}`),
          config: cfg,
          resolvedBonus: resolveEffectIntensityBonus(cfg),
          intensityOptions: getIntensityOptions(inst.type),
          showIntensity: fields.has("intensity"),
          showDefense: fields.has("defense"),
          showThresholdKind: fields.has("thresholdKind"),
          showAttribute: fields.has("attributeId"),
          showSkill: fields.has("skillId"),
          showDamageType: fields.has("damageType"),
          allowAnyDamageType: inst.type === "amplifyLethality" || inst.type === "offensivePotential" || inst.type === "potencialOfensivo",
          showWeaponCategory: fields.has("weaponCategory"),
          showDamageFormula: fields.has("damageFormula"),
          showLethality: fields.has("lethality"),
          showRange: fields.has("range"),
          showLethal: fields.has("lethal"),
          showRangeBands: fields.has("rangeBands"),
          showDuration: fields.has("duration"),
          showConditionName: fields.has("conditionName"),
          showEscapeCondition: fields.has("escapeCondition"),
          showTargetScope: fields.has("targetScope"),
          showThreatCategory: fields.has("threatCategory"),
          showPenaltyValue: fields.has("penaltyValue"),
          showScope: fields.has("scope")
        };
      });

      const pmCalcRaw = calculateSuggestedPMCost(system);
      context.pmCalc = {
        ...pmCalcRaw,
        breakdown: pmCalcRaw.breakdown.map((row) => ({
          ...row,
          signed: row.valor > 0 ? `+${row.valor}` : `${row.valor}`
        }))
      };
      context.controlTierOptions = MANIFESTATION_CONTROL_TIERS.map((value) => ({
        value,
        label: game.i18n.localize(`ECHOES.PmCalculator.Control.${value}`)
      }));
      context.versatilityTierOptions = MANIFESTATION_VERSATILITY_TIERS.map((value) => ({
        value,
        label: game.i18n.localize(`ECHOES.PmCalculator.Versatility.${value}`)
      }));
      context.limitationTierOptions = MANIFESTATION_LIMITATION_TIERS.map((value) => ({
        value,
        label: game.i18n.localize(`ECHOES.PmCalculator.Limitation.${value}`)
      }));
    }

    return context;
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if (!this.isEditable) return;

    if (this.document.type === "manifestation") {
      const inputs = this.element.querySelectorAll("[data-effect-instance-id][data-effect-field]");
      for (const el of inputs) {
        el.addEventListener("change", this.#onEffectInstanceFieldChange.bind(this));
      }
    }
  }

  async #onEffectInstanceFieldChange(event) {
    event.stopPropagation();
    const el = event.currentTarget;
    const instanceId = el.dataset.effectInstanceId;
    const field = el.dataset.effectField;
    if (!instanceId || !field) return;

    const current = Array.isArray(this.document.system.effectInstances)
      ? foundry.utils.deepClone(this.document.system.effectInstances)
      : [];
    const target = current.find((inst) => inst.id === instanceId);
    if (!target) return;

    let value;
    if (el.type === "checkbox") {
      value = el.checked;
    } else if (el.type === "number") {
      const parsed = Number(el.value);
      value = Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
    } else {
      value = el.value;
    }

    if (field === "enabled" || field === "customName") {
      target[field] = value;
    } else if (field.startsWith("config.")) {
      const key = field.slice("config.".length);
      target.config = target.config ?? {};
      target.config[key] = value;
      if (key === "intensity" && value !== "custom" && RULES.intensityBonuses[value] !== undefined) {
        target.config.bonus = RULES.intensityBonuses[value];
      }
    }

    await this.document.update({ "system.effectInstances": current });
  }

  /** @override */
  _prepareSubmitData(event, form, formData, updateData) {
    const submitData = super._prepareSubmitData(event, form, formData, updateData);
    const sys = submitData.system;
    if (!sys) return submitData;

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

    if (this.document.type === "armor") {
      const checked = Array.from(form.querySelectorAll('input[name="coverageChoice"]:checked')).map(
        (el) => el.value
      );
      sys.coverage = checked;
      delete submitData.coverageChoice;
    }

    // Normaliza campos opcionais nullable ("" -> null)
    for (const nullableKey of ["attackBonus", "damageType", "firearmSize", "usesPerScene", "usesRemaining"]) {
      if (sys[nullableKey] === "") {
        sys[nullableKey] = null;
      }
    }

    if (sys.dimensions && typeof sys.dimensions === "object") {
      for (const dimKey of ["range", "area", "duration", "control", "activation", "versatility"]) {
        if (sys.dimensions[dimKey] === "") {
          sys.dimensions[dimKey] = null;
        }
      }
    }

    return submitData;
  }

  static async #onEditImage(event, target) {
    if (!this.isEditable) return;
    const field = target.dataset.field || "img";
    const current = foundry.utils.getProperty(this.document, field);
    const PickerClass = foundry.applications.apps.FilePicker.implementation;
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

  static async #onApplySuggestedPm() {
    if (!this.isEditable || this.document.type !== "manifestation") return;
    const calc = calculateSuggestedPMCost(this.document.system);
    await this.document.update({ "system.pmCost": calc.sugerido });
  }

  static async #onOpenEffectPicker() {
    if (!this.isEditable || this.document.type !== "manifestation") return;
    await openEffectPickerDialog(this.document);
  }

  static async #onRemoveEffectInstance(event, target) {
    if (!this.isEditable || this.document.type !== "manifestation") return;
    const instanceId = target.dataset.instanceId;
    if (!instanceId) return;

    const current = Array.isArray(this.document.system.effectInstances)
      ? foundry.utils.deepClone(this.document.system.effectInstances)
      : [];
    const found = current.find((inst) => inst.id === instanceId);
    if (!found) return;

    const def = getEffectDefinition(found.type);
    const label = found.type === "custom"
      ? (found.customName || game.i18n.localize("ECHOES.Effects.customLabel"))
      : (def?.label ?? found.type);

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("ECHOES.Effects.removeEffectTitle") },
      content: `<p>${game.i18n.format("ECHOES.Effects.removeEffectConfirm", { name: foundry.utils.escapeHTML(label) })}</p>`,
      rejectClose: false
    });
    if (!confirmed) return;

    const next = current.filter((inst) => inst.id !== instanceId);
    await this.document.update({ "system.effectInstances": next });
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
    classes: ["echoes-manifestation-sheet"],
    position: {
      width: 680,
      height: 620
    }
  };

  static PARTS = {
    body: {
      template: "systems/echoes/templates/item/manifestation.hbs",
      scrollable: [".echoes-item-body"]
    }
  };
}
