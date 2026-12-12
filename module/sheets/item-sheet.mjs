import { ECHOES_CONFIG } from "../config.mjs";
import {
  ATTRIBUTE_IDS,
  ATTACK_PROPERTIES,
  DAMAGE_TAG_CODES,
  MANIFESTATION_CONTROL_TIERS,
  MANIFESTATION_LIMITATION_TIERS,
  MANIFESTATION_VERSATILITY_TIERS,
  RULES,
  SKILL_IDS,
  normalizeManifestationActivation,
  normalizeManifestationDuration
} from "../constants.mjs";
import { calculateGiftPmSummary, enforceGiftDegreePolicy } from "../services/calculations.mjs";
import { computeWeaponPreview, resolveWeaponAttackBonus } from "../services/combat.mjs";
import { calculateSuggestedPMCost } from "../services/gifts.mjs";
import { sortLocalizedEntries } from "../services/rename-sync.mjs";
import {
  getEffectDefinition,
  getIntensityOptions,
  resolveEffectIntensityBonus,
  resolveInstanceAutomationStatus,
  sanitizeCustomIntensityValue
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
    if (item.type === "weapon") {
      const modes = system.attackModes ?? [];
      const standard = modes[0];
      context.editStandardMode = modes.length === 0 || (
        modes.length === 1 && standard.id === "standard"
      );
      if (context.editStandardMode) {
        context.damageTagChoices = DAMAGE_TAG_CODES.map((value) => ({
          value,
          label: game.i18n.localize(`ECHOES.AttackModes.tags.${value}`),
          selected: standard?.damageTags?.includes(value)
        }));
        context.attackPropertyChoices = ATTACK_PROPERTIES.map((value) => ({
          value,
          label: game.i18n.localize(`ECHOES.AttackModes.properties.${value}`),
          selected: standard?.properties?.includes(value)
        }));
      }
    }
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
      context.weaponAttackBonusValue = resolveWeaponAttackBonus(item);
    }

    if (item.type === "gift") {
      const linked = item.actor
        ? item.actor.items.filter((i) => i.type === "manifestation" && i.system.giftId === item.id)
        : [];
      const isGM = Boolean(game.user?.isGM);
      const degVal = Number(system.degree) || RULES.giftDegreeMin;
      context.isGM = isGM;
      context.giftDegreeMax = RULES.giftDegreeMax;
      context.degreeInputMax = isGM ? null : Math.max(RULES.giftDegreeMax, degVal);
      context.linkedManifestations = linked;
      context.pmSummary = calculateGiftPmSummary(system.degree, linked);
    }

    if (item.type === "manifestation") {
      context.availableGifts = item.actor
        ? item.actor.items.filter((i) => i.type === "gift").map((g) => ({ value: g.id, label: g.name }))
        : [];

      context.normalizedActivation = normalizeManifestationActivation(system.activation, { fallback: "action" });
      context.normalizedDimActivation = normalizeManifestationActivation(system.dimensions?.activation, { fallback: "" });
      context.normalizedDimDuration = normalizeManifestationDuration(system.dimensions?.duration, { fallback: "" });

      const rawInstances = Array.isArray(system.effectInstances) ? system.effectInstances : [];
      context.effectInstancesView = rawInstances.map((inst) => {
        const def = getEffectDefinition(inst.type);
        const fields = new Set(def?.configFields ?? ["scope", "notes"]);
        const automationStatus = resolveInstanceAutomationStatus(inst);
        const cfg = inst.config ?? {};
        const isCustomIntensity = cfg.intensity === "custom";
        const parsedCustom = sanitizeCustomIntensityValue(cfg.bonus, { fallback: resolveEffectIntensityBonus(cfg) });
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
          isCustomIntensity,
          customIntensityValue: parsedCustom.value,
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
        if (el.type === "number" || el.type === "text") {
          el.addEventListener("input", () => this.#refreshPmCalculatorFromDom());
        }
      }

      const pmControls = this.element.querySelectorAll(
        'select[name="system.activation"], select[name^="system.dimensions."], select[name^="system.pmCalculator."]'
      );
      for (const el of pmControls) {
        el.addEventListener("change", (ev) => this.#refreshPmCalculatorFromDom(ev.currentTarget?.name || null));
        el.addEventListener("input", (ev) => this.#refreshPmCalculatorFromDom(ev.currentTarget?.name || null));
      }
    }
  }

  #buildDraftManifestationSystemFromDom(changedFieldName = null) {
    const sys = this.document.system;
    const root = this.element;
    const draft = {
      intensity: sys.intensity,
      activation: sys.activation,
      dimensions: { ...(sys.dimensions ?? {}) },
      pmCalculator: { ...(sys.pmCalculator ?? {}) },
      effectInstances: Array.isArray(sys.effectInstances)
        ? foundry.utils.deepClone(sys.effectInstances)
        : []
    };

    if (!root?.querySelector) return draft;

    const readVal = (selector) => root.querySelector(selector)?.value;
    const topActivation = readVal('select[name="system.activation"]');
    const dimRange = readVal('select[name="system.dimensions.range"]');
    const dimArea = readVal('select[name="system.dimensions.area"]');
    const dimDuration = readVal('select[name="system.dimensions.duration"]');
    const dimActivation = readVal('select[name="system.dimensions.activation"]');
    const ctrlTier = readVal('select[name="system.pmCalculator.controlTier"]');
    const versTier = readVal('select[name="system.pmCalculator.versatilityTier"]');
    const limTier = readVal('select[name="system.pmCalculator.limitationTier"]');

    if (topActivation !== undefined) {
      draft.activation = normalizeManifestationActivation(topActivation, { fallback: "action" });
    }
    if (dimRange !== undefined) draft.dimensions.range = dimRange || null;
    if (dimArea !== undefined) draft.dimensions.area = dimArea || null;
    if (dimDuration !== undefined) draft.dimensions.duration = dimDuration || null;
    if (dimActivation !== undefined) draft.dimensions.activation = dimActivation || null;
    if (changedFieldName === "system.activation") {
      draft.dimensions.activation = draft.activation;
    } else if (changedFieldName === "system.dimensions.activation" && dimActivation) {
      draft.activation = normalizeManifestationActivation(dimActivation, { fallback: "action" });
    }
    if (ctrlTier !== undefined) draft.pmCalculator.controlTier = ctrlTier || "standard";
    if (versTier !== undefined) draft.pmCalculator.versatilityTier = versTier || "single";
    if (limTier !== undefined) draft.pmCalculator.limitationTier = limTier || "none";

    for (const inst of draft.effectInstances) {
      const card = root.querySelector(`[data-instance-id="${inst.id}"]`);
      if (!card) continue;
      const enabledEl = card.querySelector('[data-effect-field="enabled"]');
      if (enabledEl) inst.enabled = Boolean(enabledEl.checked);
      const customNameEl = card.querySelector('[data-effect-field="customName"]');
      if (customNameEl) inst.customName = customNameEl.value;
      const intensityEl = card.querySelector('[data-effect-field="config.intensity"]');
      if (intensityEl) {
        inst.config = inst.config ?? {};
        inst.config.intensity = intensityEl.value;
      }
      const bonusEl = card.querySelector('[data-effect-field="config.bonus"]');
      if (bonusEl) {
        const parsed = sanitizeCustomIntensityValue(bonusEl.value);
        if (parsed.valid) {
          inst.config = inst.config ?? {};
          inst.config.bonus = parsed.value;
        }
      }
    }

    return draft;
  }

  #refreshPmCalculatorFromDom(changedFieldName = null) {
    if (this.document.type !== "manifestation" || !this.element?.querySelector) return;
    const draft = this.#buildDraftManifestationSystemFromDom(changedFieldName);
    const calc = calculateSuggestedPMCost(draft);

    const badgeEl = this.element.querySelector('[data-testid="man-pm-suggested-value"]');
    if (badgeEl) {
      badgeEl.textContent = game.i18n.format("ECHOES.PmCalculator.suggestedCost", { value: calc.sugerido });
    }

    const customNoticeEl = this.element.querySelector('[data-testid="man-pm-custom-notice"]');
    if (customNoticeEl) {
      customNoticeEl.hidden = !calc.hasCustomIntensityWithoutRule;
    }

    const listEl = this.element.querySelector('[data-testid="man-pm-calc-breakdown"]');
    if (listEl) {
      listEl.replaceChildren();
      for (const row of calc.breakdown) {
        const li = document.createElement("li");
        li.className = "echoes-pm-calc-row";

        const labelSpan = document.createElement("span");
        labelSpan.className = "echoes-pm-calc-row-label";
        labelSpan.textContent = row.label;
        if (row.nota) {
          labelSpan.append(" ");
          const small = document.createElement("small");
          small.className = "echoes-muted-note";
          small.textContent = `(${row.nota})`;
          labelSpan.append(small);
        }

        const valStrong = document.createElement("strong");
        valStrong.className = "echoes-pm-calc-row-val";
        const signed = row.valor > 0 ? `+${row.valor}` : `${row.valor}`;
        valStrong.textContent = `${signed} PM`;

        li.append(labelSpan, valStrong);
        listEl.append(li);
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
    } else if (field === "config.bonus") {
      const prevVal = Number.isFinite(Number(target.config?.bonus)) ? Math.trunc(Number(target.config.bonus)) : 0;
      const parsed = sanitizeCustomIntensityValue(el.value, { fallback: prevVal });
      if (!parsed.valid) {
        ui.notifications.warn(game.i18n.localize("ECHOES.Effects.Fields.customIntensityInvalid"));
        el.value = String(prevVal);
        return;
      }
      value = parsed.value;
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
      const previousBonus = resolveEffectIntensityBonus(target.config);
      target.config[key] = value;
      if (key === "intensity") {
        if (value !== "custom" && RULES.intensityBonuses[value] !== undefined) {
          target.config.bonus = RULES.intensityBonuses[value];
        } else if (value === "custom") {
          const parsedExisting = sanitizeCustomIntensityValue(target.config.bonus, { fallback: previousBonus });
          target.config.bonus = parsedExisting.value;
        }
      }
    }

    this.#refreshPmCalculatorFromDom();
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

    if (this.document.type === "weapon" && "attackBonus" in sys) {
      const parsedAtk = sys.attackBonus === "" || sys.attackBonus === null ? 0 : Number(sys.attackBonus);
      sys.attackBonus = Number.isFinite(parsedAtk) ? Math.trunc(parsedAtk) : 0;
    }
    const tagPicker = form.querySelector('[name="standardDamageTags"]');
    if (this.document.type === "weapon" && tagPicker) {
      const modes = this.document.system.attackModes ?? [];
      const mode = modes[0];
      if (modes.length === 0 || (modes.length === 1 && mode.id === "standard")) {
        const damageTags = Array.from(tagPicker.selectedOptions, ({ value }) => value);
        const propertyPicker = form.querySelector('[name="standardAttackProperties"]');
        const properties = Array.from(propertyPicker?.selectedOptions ?? [], ({ value }) => value);
        if (damageTags.length > 0) {
          sys.attackModes = [{
            ...mode,
            id: "standard",
            label: game.i18n.localize("ECHOES.AttackModes.standard"),
            damageTags,
            properties
          }];
        } else if (mode) {
          ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.requiresDamageTag"));
          for (const option of tagPicker.options) option.selected = mode.damageTags.includes(option.value);
        }
      }
      delete submitData.standardDamageTags;
      delete submitData.standardAttackProperties;
    }

    // Normaliza campos opcionais nullable ("" -> null)
    for (const nullableKey of ["damageType", "firearmSize", "usesPerScene", "usesRemaining"]) {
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
      if (sys.dimensions.duration) {
        sys.dimensions.duration = normalizeManifestationDuration(sys.dimensions.duration, { fallback: sys.dimensions.duration });
      }
      if (sys.dimensions.activation) {
        sys.dimensions.activation = normalizeManifestationActivation(sys.dimensions.activation, { fallback: null });
      }
    }

    if (this.document.type === "manifestation") {
      if (sys.activation) {
        sys.activation = normalizeManifestationActivation(sys.activation, { fallback: "action" });
      }
      const triggerName = event?.target?.name ?? "";
      if (triggerName === "system.activation" && sys.dimensions && "activation" in sys.dimensions && sys.dimensions.activation) {
        sys.dimensions.activation = sys.activation;
      } else if (triggerName === "system.dimensions.activation" && sys.dimensions?.activation) {
        sys.activation = sys.dimensions.activation;
      }
    }

    if (this.document.type === "gift" && "degree" in sys) {
      const actor = this.document.actor;
      const otherGiftsSpent = actor?.type === "character"
        ? Array.from(actor.items ?? [])
            .filter((i) => i?.type === "gift" && i.id !== this.document.id)
            .reduce((sum, g) => sum + Math.max(0, Math.trunc(Number(g.system?.degree ?? RULES.giftDegreeMin) || 0)), 0)
        : 0;
      const res = enforceGiftDegreePolicy({
        currentDegree: this.document._source?.system?.degree ?? RULES.giftDegreeMin,
        nextDegree: sys.degree,
        isGM: Boolean(game.user?.isGM),
        actorGiftDegreeBudget: actor?.type === "character" ? (actor.system?.giftDegreeBudget ?? null) : null,
        otherGiftsSpent
      });
      sys.degree = res.sanitizedValue;
      if (!res.allowed) {
        ui.notifications.warn(
          game.i18n.format(`ECHOES.Gifts.errors.${res.code}`, {
            max: RULES.giftDegreeMax,
            budget: res.budget ?? 0
          })
        );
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
    const calc = calculateSuggestedPMCost(this.#buildDraftManifestationSystemFromDom());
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
