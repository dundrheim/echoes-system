import { ECHOES_CONFIG } from "../config.mjs";
import {
  AFFINITY_NATURES,
  AMMO_CATEGORIES,
  AMMO_SPECIAL_TYPES,
  ATTRIBUTE_IDS,
  ATTACK_PROPERTIES,
  COMMON_DAMAGE_TAG_CODES,
  DAMAGE_AFFINITY_KINDS,
  DAMAGE_TAG_CODES,
  DEFENSIVE_EQUIPMENT_PRESETS,
  EXOTIC_DAMAGE_TAG_CODES,
  MANIFESTATION_CONTROL_TIERS,
  MANIFESTATION_LIMITATION_TIERS,
  MANIFESTATION_VERSATILITY_TIERS,
  PROTECTION_ORIGINS,
  REGENERATION_FREQUENCIES,
  RULES,
  SKILL_IDS,
  SUPERNATURAL_SOURCE_TYPES,
  normalizeManifestationActivation,
  normalizeManifestationDuration
} from "../constants.mjs";
import { planPhysicalArmorEquipUpdates } from "../services/affinities.mjs";
import { SUPERNATURAL_ATTACK_PRESETS, getSupernaturalAttackPreset } from "../services/ranges.mjs";
import { calculateGiftPmSummary, enforceGiftDegreePolicy } from "../services/calculations.mjs";
import { computeWeaponPreview, resolveWeaponAttackBonus } from "../services/combat.mjs";
import { calculateSuggestedPMCost } from "../services/gifts.mjs";
import {
  getWeaponAmmoConfig,
  resolveActorWeaponAmmoManifestations,
  resolveSpecialAmmoPreset,
  setWeaponAmmoCurrent
} from "../services/ammunition.mjs";
import { sortLocalizedEntries } from "../services/rename-sync.mjs";
import {
  getEffectDefinition,
  getIntensityOptions,
  resolveEffectIntensityBonus,
  resolveInstanceAutomationStatus,
  resolveProtectionBonus,
  sanitizeCustomIntensityValue
} from "../services/effects-catalog.mjs";
import { openAttackDialog, openManualDamageDialog, openReloadWeaponDialog } from "../ui/dialogs.mjs";
import { openEffectPickerDialog } from "../ui/effect-picker.mjs";
import { confirmArmorSwap } from "../ui/health.mjs";
import { DAMAGE_TYPE_BY_CODE, describeDamageTags, renderDamageIcon } from "../ui/lucide-icons.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

function damageAffinityChoices(selected = []) {
  return [
    { labelKey: "ECHOES.AttackModes.commonDamageTags", codes: COMMON_DAMAGE_TAG_CODES },
    { labelKey: "ECHOES.AttackModes.exoticDamageTags", codes: EXOTIC_DAMAGE_TAG_CODES }
  ].map(({ labelKey, codes }) => ({
    labelKey,
    tags: describeDamageTags(codes).map((tag) => ({ ...tag, selected: selected.includes(tag.code) }))
  }));
}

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
      reloadWeapon: EchoesItemSheet.#onReloadWeapon,
      applySupernaturalPreset: EchoesItemSheet.#onApplySupernaturalPreset,
      applyDefensivePreset: EchoesItemSheet.#onApplyDefensivePreset,
      addItemDefensiveAffinity: EchoesItemSheet.#onAddItemDefensiveAffinity,
      editItemDefensiveAffinity: EchoesItemSheet.#onAddItemDefensiveAffinity,
      removeItemDefensiveAffinity: EchoesItemSheet.#onRemoveItemDefensiveAffinity,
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
      context.weaponAffinityModes = (modes.length ? modes : [{}]).map((mode, index) => ({
        index,
        label: modes.length > 1 ? mode.label : "",
        groups: damageAffinityChoices(mode.damageTags)
      }));
      context.editStandardMode = modes.length === 0 || (
        modes.length === 1 && standard.id === "standard"
      );
      if (context.editStandardMode) {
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
    context.ammoCategoryOptions = Object.entries(ECHOES_CONFIG.ammoCategories).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.ammoSpecialTypeOptions = Object.entries(ECHOES_CONFIG.ammoSpecialTypes).map(([value, key]) => ({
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
      context.showWeaponReloadBtn = Boolean(item.actor && system.ammo?.usesAmmo);
      context.weaponLoadedAmmoName = system.ammo?.loadedSnapshot?.name || "";
      const ammoMods = item.actor ? resolveActorWeaponAmmoManifestations(item.actor, item) : { capBonus: 0 };
      context.weaponAmmoConfig = getWeaponAmmoConfig(item, { capBonus: ammoMods.capBonus });
      context.canEditWeaponCharge = this.isEditable && context.isGM;
      context.isSupernaturalWeapon = system.category === "supernatural";
      context.isSupernaturalProjectionLocked = Boolean(system.supernatural?.manifestationId);
      context.canApplySupernaturalPreset = Boolean(game.user?.isGM || item.actor?.type === "npc");
      context.supernaturalPresetOptions = Object.values(SUPERNATURAL_ATTACK_PRESETS).map((preset) => ({
        value: preset.id,
        label: `${preset.name} (${preset.damageFormula}+${preset.flatDamageBonus}, LET ${preset.lethality})`
      }));
      context.supernaturalSourceTypeOptions = SUPERNATURAL_SOURCE_TYPES
        .filter((t) => Boolean(t))
        .map((value) => ({
          value,
          label: game.i18n.localize(`ECHOES.SupernaturalAttack.sourceTypes.${value}`)
        }));
    }

    if (item.type === "armor" || item.type === "gear") {
      const affs = Array.isArray(system.defensiveAffinities) ? system.defensiveAffinities : [];
      context.itemDefensiveAffinities = affs.map((entry) => {
        const kindLabel = game.i18n.localize(`ECHOES.Health.affinityKinds.${entry.kind ?? "protection"}`);
        const originLabel = game.i18n.localize(`ECHOES.Health.origins.${entry.origin ?? "equipment"}`);
        const natureLabel = game.i18n.localize(`ECHOES.Health.natures.${entry.nature ?? "physical"}`);
        const tagsText = Array.isArray(entry.damageTags) ? entry.damageTags.join(", ") : "";
        return {
          id: entry.id,
          name: entry.name || entry.id,
          kindLabel,
          originLabel,
          natureLabel,
          value: entry.kind === "protection" ? entry.value : null,
          tagsText,
          damageAffinities: describeDamageTags(entry.damageTags)
        };
      });
      context.showDefensiveSection = Boolean(
        item.type === "armor"
        || game.user?.isGM
        || affs.length > 0
        || system.unbreakableGuard === true
      );
      if (item.type === "armor") {
        context.defensiveEquipmentPresetOptions = Object.values(DEFENSIVE_EQUIPMENT_PRESETS).map((preset) => ({
          value: preset.id,
          label: `${preset.name} (+${preset.value} ${preset.damageTags.join(", ")})`
        }));
      }
    }

    if (item.type === "gear") {
      const ammo = system.ammo ?? {};
      context.isGM = Boolean(game.user?.isGM);
      context.gearAmmoDamageTags = DAMAGE_TAG_CODES.map((code) => ({
        value: code,
        label: game.i18n.localize(`ECHOES.AttackModes.tags.${code}`),
        checked: Array.isArray(ammo.damageTags) && ammo.damageTags.includes(code)
      }));
      context.gearAmmoProperties = ATTACK_PROPERTIES.map((prop) => ({
        value: prop,
        label: game.i18n.localize(`ECHOES.AttackModes.properties.${prop}`),
        checked: Array.isArray(ammo.properties) && ammo.properties.includes(prop)
      }));
      context.gearAmmoPenetrationOrigins = PROTECTION_ORIGINS.map((origin) => ({
        value: origin,
        label: game.i18n.localize(`ECHOES.ProtectionOrigins.${origin}`),
        checked: Array.isArray(ammo.penetrationOrigins) && ammo.penetrationOrigins.includes(origin)
      }));
      context.gearAmmoBypassIdsText = Array.isArray(ammo.bypassImmunityIds) ? ammo.bypassImmunityIds.join(", ") : "";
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

      context.originOptions = PROTECTION_ORIGINS.map((value) => ({
        value,
        label: game.i18n.localize(`ECHOES.Health.origins.${value}`)
      }));
      context.natureOptions = AFFINITY_NATURES.map((value) => ({
        value,
        label: game.i18n.localize(`ECHOES.Health.natures.${value}`)
      }));
      context.regenerationFrequencyOptions = REGENERATION_FREQUENCIES.map((value) => ({
        value,
        label: game.i18n.localize(`ECHOES.Effects.RegenerationFrequencies.${value}`)
      }));
      context.vulnerabilitySeverityOptions = ["vulnerable", "severe", "extreme"].map((value) => ({
        value,
        label: game.i18n.localize(`ECHOES.Effects.VulnerabilitySeverities.${value}`)
      }));
      context.ammoCategoryOptions = AMMO_CATEGORIES.map((value) => ({
        value,
        label: game.i18n.localize(`ECHOES.Ammo.categories.${value}`)
      }));
      context.ammoSpecialTypeOptions = AMMO_SPECIAL_TYPES.map((value) => ({
        value,
        label: game.i18n.localize(`ECHOES.Ammo.specialTypes.${value}`)
      }));

      const rawInstances = Array.isArray(system.effectInstances) ? system.effectInstances : [];
      context.effectInstancesView = rawInstances.map((inst) => {
        const def = getEffectDefinition(inst.type);
        const fields = new Set(def?.configFields ?? ["scope", "notes"]);
        const automationStatus = resolveInstanceAutomationStatus(inst);
        const cfg = inst.config ?? {};
        const isCustomIntensity = cfg.intensity === "custom";
        const isProtectionEffect = def?.id === "amplifyProtectionCommon" || def?.id === "amplifyProtectionExotic";
        const resolvedBonus = isProtectionEffect ? resolveProtectionBonus(cfg) : resolveEffectIntensityBonus(cfg);
        const parsedCustom = sanitizeCustomIntensityValue(cfg.bonus, { fallback: resolvedBonus });
        const label = inst.type === "custom"
          ? (inst.customName || game.i18n.localize("ECHOES.Effects.customLabel"))
          : (def && game.i18n.has(def.labelKey) ? game.i18n.localize(def.labelKey) : (def?.label ?? inst.type));
        const description = def && game.i18n.has(def.descriptionKey)
          ? game.i18n.localize(def.descriptionKey)
          : (def?.description ?? "");

        const allowedTags = Array.isArray(def?.allowedDamageTags) ? def.allowedDamageTags : DAMAGE_TAG_CODES;
        const selectedTags = new Set(Array.isArray(cfg.damageTags) ? cfg.damageTags : []);
        const selectedProps = new Set(Array.isArray(cfg.properties) ? cfg.properties : []);
        const selectedReqProps = new Set(Array.isArray(cfg.requiresProperties) ? cfg.requiresProperties : []);
        const selectedExcProps = new Set(Array.isArray(cfg.exceptProperties) ? cfg.exceptProperties : []);
        const selectedOrigins = new Set(Array.isArray(cfg.penetrationOrigins) ? cfg.penetrationOrigins : []);

        return {
          id: inst.id,
          type: inst.type,
          isCustom: inst.type === "custom",
          deprecated: Boolean(def?.deprecated),
          enabled: inst.enabled !== false,
          customName: inst.customName ?? "",
          label,
          description,
          automationStatus,
          automationLabel: game.i18n.localize(`ECHOES.Effects.Automation.${automationStatus}`),
          automationTooltip: game.i18n.localize(`ECHOES.Effects.AutomationTooltip.${automationStatus}`),
          config: cfg,
          resolvedBonus,
          isCustomIntensity,
          customIntensityValue: parsedCustom.value,
          intensityOptions: getIntensityOptions(inst.type),
          showIntensity: fields.has("intensity"),
          showDefense: fields.has("defense"),
          showThresholdKind: fields.has("thresholdKind"),
          showAttribute: fields.has("attributeId"),
          showSkill: fields.has("skillId"),
          showDamageType: fields.has("damageType"),
          allowAnyDamageType: inst.type !== "supernaturalAttack",
          showWeaponCategory: fields.has("weaponCategory"),
          showPresetKey: fields.has("presetKey"),
          showDamageFormula: fields.has("damageFormula"),
          showFlatDamageBonus: fields.has("flatDamageBonus"),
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
          showScope: fields.has("scope"),
          showOrigin: fields.has("origin"),
          showNature: fields.has("nature"),
          showDamageTags: fields.has("damageTags"),
          damageTagChoices: allowedTags.map((code) => ({
            value: code,
            label: game.i18n.localize(`ECHOES.AttackModes.tags.${code}`),
            checked: selectedTags.has(code)
          })),
          showProperties: fields.has("properties"),
          propertyChoices: ATTACK_PROPERTIES.map((prop) => ({
            value: prop,
            label: game.i18n.localize(`ECHOES.AttackModes.properties.${prop}`),
            checked: selectedProps.has(prop)
          })),
          showRequiresProperties: fields.has("requiresProperties"),
          requiresPropertyChoices: ATTACK_PROPERTIES.map((prop) => ({
            value: prop,
            label: game.i18n.localize(`ECHOES.AttackModes.properties.${prop}`),
            checked: selectedReqProps.has(prop)
          })),
          showExceptProperties: fields.has("exceptProperties"),
          exceptPropertyChoices: ATTACK_PROPERTIES.map((prop) => ({
            value: prop,
            label: game.i18n.localize(`ECHOES.AttackModes.properties.${prop}`),
            checked: selectedExcProps.has(prop)
          })),
          showPenetrationOrigins: fields.has("penetrationOrigins"),
          penetrationOriginChoices: PROTECTION_ORIGINS.map((orig) => ({
            value: orig,
            label: game.i18n.localize(`ECHOES.Health.origins.${orig}`),
            checked: selectedOrigins.has(orig)
          })),
          showWholeAttack: fields.has("wholeAttack"),
          showImmunityId: fields.has("immunityId"),
          showBypassImmunityIds: fields.has("bypassImmunityIds"),
          bypassImmunityIdsText: Array.isArray(cfg.bypassImmunityIds) ? cfg.bypassImmunityIds.join(", ") : "",
          showFrequency: fields.has("frequency"),
          showAllowWhileDowned: fields.has("allowWhileDowned"),
          showSeverity: fields.has("severity"),
          showGiftOnly: fields.has("giftOnly"),
          showCapBonus: fields.has("capBonus"),
          showAmmoCategory: fields.has("ammoCategory"),
          showSpecialType: fields.has("specialType")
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
      context.supernaturalPresetOptions = Object.values(SUPERNATURAL_ATTACK_PRESETS).map((preset) => ({
        value: preset.id,
        label: `${preset.name} (${preset.damageFormula}+${preset.flatDamageBonus}, LET ${preset.lethality})`
      }));
    }

    return context;
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if (!this.isEditable) return;

    const ammoCurrent = this.element.querySelector("[data-ammo-current]");
    ammoCurrent?.addEventListener("change", async (event) => {
      event.stopPropagation();
      if (!game.user?.isGM) return;
      try {
        ammoCurrent.disabled = true;
        await setWeaponAmmoCurrent(this.document, ammoCurrent.value);
      } finally {
        if (ammoCurrent.isConnected) {
          const { capBonus } = resolveActorWeaponAmmoManifestations(this.document.actor, this.document);
          ammoCurrent.value = getWeaponAmmoConfig(this.document, { capBonus }).current;
          ammoCurrent.disabled = false;
        }
      }
    });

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
      const freqEl = card.querySelector('[data-effect-field="config.frequency"]');
      if (freqEl) {
        inst.config = inst.config ?? {};
        inst.config.frequency = freqEl.value;
      }
      const wholeAttackEl = card.querySelector('[data-effect-field="config.wholeAttack"]');
      if (wholeAttackEl) {
        inst.config = inst.config ?? {};
        inst.config.wholeAttack = Boolean(wholeAttackEl.checked);
      }
      const tagChecks = card.querySelectorAll('[data-effect-field="config.damageTags"][data-effect-array-value]');
      if (tagChecks.length > 0) {
        inst.config = inst.config ?? {};
        inst.config.damageTags = Array.from(tagChecks)
          .filter((cb) => cb.checked)
          .map((cb) => cb.dataset.effectArrayValue);
      }
      const originChecks = card.querySelectorAll('[data-effect-field="config.penetrationOrigins"][data-effect-array-value]');
      if (originChecks.length > 0) {
        inst.config = inst.config ?? {};
        inst.config.penetrationOrigins = Array.from(originChecks)
          .filter((cb) => cb.checked)
          .map((cb) => cb.dataset.effectArrayValue);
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
      const doc = this.element.ownerDocument;
      listEl.replaceChildren();
      for (const row of calc.breakdown) {
        const li = doc.createElement("li");
        li.className = "echoes-pm-calc-row";

        const labelSpan = doc.createElement("span");
        labelSpan.className = "echoes-pm-calc-row-label";
        labelSpan.textContent = row.label;
        if (row.nota) {
          labelSpan.append(" ");
          const small = doc.createElement("small");
          small.className = "echoes-muted-note";
          small.textContent = `(${row.nota})`;
          labelSpan.append(small);
        }

        const valStrong = doc.createElement("strong");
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
    if (el.dataset.effectArrayValue !== undefined) {
      const card = el.closest(`[data-instance-id="${instanceId}"]`);
      const boxes = card
        ? Array.from(card.querySelectorAll(`[data-effect-field="${field}"][data-effect-array-value]`))
        : [];
      value = boxes.filter((cb) => cb.checked).map((cb) => cb.dataset.effectArrayValue);
    } else if (field === "config.bypassImmunityIds") {
      value = String(el.value ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (el.type === "checkbox") {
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
      const isProtection = target.type === "amplifyProtectionCommon" || target.type === "amplifyProtectionExotic";
      const previousBonus = isProtection
        ? resolveProtectionBonus(target.config)
        : resolveEffectIntensityBonus(target.config);
      target.config[key] = value;
      if (target.type === "supernaturalAttack" && key === "presetKey" && value) {
        const preset = getSupernaturalAttackPreset(value);
        if (preset) {
          target.config.damageFormula = preset.damageFormula;
          target.config.flatDamageBonus = preset.flatDamageBonus;
          target.config.lethality = preset.lethality;
          target.config.range = preset.range;
        }
      }
      if (key === "intensity") {
        if (value !== "custom") {
          target.config.bonus = isProtection
            ? resolveProtectionBonus({ intensity: value })
            : (RULES.intensityBonuses[value] ?? previousBonus);
        } else {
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
      if (form.querySelector('input[name="coverageChoice"]')) {
        const checked = Array.from(form.querySelectorAll('input[name="coverageChoice"]:checked')).map(
          (el) => el.value
        );
        sys.coverage = checked;
      }
      delete submitData.coverageChoice;
    }

    if (this.document.type === "weapon" && "attackBonus" in sys) {
      const parsedAtk = sys.attackBonus === "" || sys.attackBonus === null ? 0 : Number(sys.attackBonus);
      sys.attackBonus = Number.isFinite(parsedAtk) ? Math.trunc(parsedAtk) : 0;
    }
    if (this.document.type === "weapon" && sys.ammo && typeof sys.ammo === "object") {
      if (sys.ammo.category === "") sys.ammo.category = null;
      if ("max" in sys.ammo) sys.ammo.max = Math.max(0, Math.trunc(Number(sys.ammo.max ?? 0) || 0));
      if ("current" in sys.ammo) sys.ammo.current = Math.max(0, Math.trunc(Number(sys.ammo.current ?? 0) || 0));
    }
    if (this.document.type === "gear" && sys.ammo && typeof sys.ammo === "object") {
      if (sys.ammo.category === "") sys.ammo.category = null;
      const prevType = this.document.system?.ammo?.specialType || "conventional";
      const nextType = sys.ammo.specialType || "conventional";
      if (nextType !== prevType) {
        const preset = resolveSpecialAmmoPreset(nextType);
        sys.ammo.damageTags = preset.damageTags;
        sys.ammo.properties = preset.properties;
        sys.ammo.penetrationOrigins = preset.penetrationOrigins;
        sys.ammo.bypassImmunityIds = preset.bypassImmunityIds;
      } else if (game.user?.isGM) {
        if (form.querySelector('input[name="gearAmmoDamageTag"]')) {
          sys.ammo.damageTags = Array.from(form.querySelectorAll('input[name="gearAmmoDamageTag"]:checked')).map((el) => el.value);
        }
        if (form.querySelector('input[name="gearAmmoProperty"]')) {
          sys.ammo.properties = Array.from(form.querySelectorAll('input[name="gearAmmoProperty"]:checked')).map((el) => el.value);
        }
        if (form.querySelector('input[name="gearAmmoPenetrationOrigin"]')) {
          sys.ammo.penetrationOrigins = Array.from(form.querySelectorAll('input[name="gearAmmoPenetrationOrigin"]:checked')).map((el) => el.value);
        }
        if ("gearAmmoBypassIdsText" in submitData) {
          sys.ammo.bypassImmunityIds = String(submitData.gearAmmoBypassIdsText ?? "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        }
      }
      delete submitData.gearAmmoDamageTag;
      delete submitData.gearAmmoProperty;
      delete submitData.gearAmmoPenetrationOrigin;
      delete submitData.gearAmmoBypassIdsText;
    }
    const tagPickers = form.querySelectorAll("[data-weapon-affinity-mode]");
    if (this.document.type === "weapon" && tagPickers.length) {
      const modes = this.document.system.attackModes ?? [];
      const nextModes = Array.from(tagPickers, (picker, index) => {
        const mode = modes[index];
        const damageTags = Array.from(picker.querySelectorAll('input[name="weaponDamageTag"]:checked'), ({ value }) => value);
        if (!damageTags.length && !mode?.optionalDamageTags?.length) {
          if (mode?.damageTags?.length) {
            ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.requiresDamageTag"));
            for (const option of picker.querySelectorAll('input[name="weaponDamageTag"]')) {
              option.checked = mode.damageTags.includes(option.value);
            }
          }
          return mode;
        }
        const propertyInputs = form.querySelectorAll('input[name="standardAttackProperties"]');
        const properties = propertyInputs.length
          ? Array.from(form.querySelectorAll('input[name="standardAttackProperties"]:checked'), ({ value }) => value)
          : mode?.properties ?? [];
        if (!mode) {
          return {
            id: "standard",
            label: game.i18n.localize("ECHOES.AttackModes.standard"),
            damageTags,
            properties
          };
        }
        if (mode.damageTags.length === damageTags.length && damageTags.every((tag) => mode.damageTags.includes(tag))
          && mode.properties?.length === properties.length && properties.every((prop) => mode.properties.includes(prop))) return mode;
        return { ...mode, damageTags, properties };
      }).filter(Boolean);
      if (nextModes.length !== modes.length || nextModes.some((mode, index) => mode !== modes[index])) {
        sys.attackModes = nextModes;
      }
      delete submitData.weaponDamageTag;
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

  /** @override */
  async _processSubmitData(event, form, submitData, options) {
    const sys = submitData?.system;
    if (this.document.type === "armor" && sys && this.document.actor) {
      const { actor, id, system } = this.document;
      const isPhysicalArmor = sys.isPhysicalArmor ?? system.isPhysicalArmor;
      const willEquip = sys.equipped ?? system.equipped;
      if (willEquip && isPhysicalArmor !== false && (!system.equipped || system.isPhysicalArmor === false)) {
        const plan = () => planPhysicalArmorEquipUpdates(actor, id, true, { isPhysicalArmor });
        if (plan().length > 1) {
          if (!await confirmArmorSwap()) return this.render();
          const updates = plan().filter((entry) => entry._id !== id);
          return actor.updateEmbeddedDocuments("Item", [...updates, { ...submitData, _id: id }], options);
        }
      }
    }
    return super._processSubmitData(event, form, submitData, options);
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

  static async #onReloadWeapon() {
    if (!this.document.actor || this.document.type !== "weapon") return;
    try {
      await openReloadWeaponDialog(this.document.actor, this.document);
    } catch (err) {
      console.error("Echoes | Erro ao recarregar arma:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onApplySupernaturalPreset() {
    if (!this.isEditable || this.document.type !== "weapon") return;
    if (!game.user?.isGM && this.document.actor?.type !== "npc") return;
    const presetSelect = this.element?.querySelector?.('select[name="system.supernatural.presetKey"]');
    const presetKey = presetSelect?.value || this.document.system.supernatural?.presetKey || "supernaturalStandard";
    const preset = getSupernaturalAttackPreset(presetKey);
    if (!preset) return;
    await this.document.update({
      "system.presetId": preset.id,
      "system.damageFormula": preset.damageFormula,
      "system.flatDamageBonus": preset.flatDamageBonus,
      "system.lethality": preset.lethality,
      "system.range": preset.range,
      "system.supernatural.presetKey": preset.id
    });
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

  static async #onApplyDefensivePreset() {
    if (!this.isEditable || !game.user?.isGM || this.document.type !== "armor") return;
    const selectEl = this.element?.querySelector?.('[data-defensive-preset-select]');
    const presetId = String(selectEl?.value ?? "").trim();
    const preset = DEFENSIVE_EQUIPMENT_PRESETS[presetId];
    if (!preset) return;
    const changes = {
      "system.isPhysicalArmor": preset.isPhysicalArmor,
      "system.physicalThresholdBonus": 0,
      "system.mentalThresholdBonus": 0,
      "system.defensiveAffinities": [
        {
          id: preset.id,
          name: preset.name,
          kind: "protection",
          origin: preset.origin,
          nature: preset.nature,
          value: preset.value,
          damageTags: [...preset.damageTags],
          requiresProperties: [],
          exceptProperties: [],
          wholeAttack: false
        }
      ],
      "flags.echoes.v31ArmorMigrated": true
    };
    const { actor, id, system } = this.document;
    if (actor && system.equipped && system.isPhysicalArmor === false && preset.isPhysicalArmor) {
      const plan = () => planPhysicalArmorEquipUpdates(actor, id, true, { isPhysicalArmor: true });
      if (plan().length > 1) {
        if (!await confirmArmorSwap()) return;
        const updates = plan().filter((entry) => entry._id !== id);
        return actor.updateEmbeddedDocuments("Item", [...updates, { ...changes, _id: id }]);
      }
    }
    return this.document.update(changes);
  }

  static async #onAddItemDefensiveAffinity(_event, target) {
    if (!this.isEditable || !game.user?.isGM) return;
    if (this.document.type !== "armor" && this.document.type !== "gear") return;
    const affinityId = target?.dataset.affinityId;
    const existing = this.document.system.defensiveAffinities?.find((entry) => entry.id === affinityId);
    if (affinityId && !existing) return;
    const initial = existing ? JSON.stringify(existing) : null;
    const { escapeHTML } = foundry.utils;
    const label = (key) => game.i18n.localize(key);
    const makeOpts = (ids, fn, defVal) => ids.map((id) =>
      `<option value="${id}" ${id === defVal ? "selected" : ""}>${escapeHTML(fn(id))}</option>`
    ).join("");
    const picker = await foundry.applications.handlebars.renderTemplate(
      "systems/echoes/templates/parts/damage-affinity-picker.hbs",
      { groups: damageAffinityChoices(existing?.damageTags ?? ["BA"]), fieldName: "damageTags" }
    );
    const result = await foundry.applications.api.DialogV2.prompt({
      classes: ["echoes-sheet", "echoes-dialog", "echoes-equipment-affinity-dialog"],
      window: { title: label(existing ? "ECHOES.Equipment.editAffinityTitle" : "ECHOES.Equipment.addAffinityTitle") },
      position: { width: 560 },
      content: `<div class="echoes-dialog-form echoes-form-grid echoes-cols-2">
        <label class="echoes-field echoes-span-2">${label("ECHOES.Common.name")}<input name="name" value="${escapeHTML(existing?.name ?? this.document.name ?? "")}"></label>
        <label class="echoes-field">${label("ECHOES.V31.affinityKind")}<select name="kind">${makeOpts(DAMAGE_AFFINITY_KINDS, (id) => label(`ECHOES.Health.affinityKinds.${id}`), existing?.kind ?? "protection")}</select></label>
        <label class="echoes-field">${label("ECHOES.V31.affinityProtectionValue")}<input type="number" name="value" value="${existing?.value ?? 2}" min="1" step="1"></label>
        <label class="echoes-field">${label("ECHOES.V31.affinityOrigin")}<select name="origin">${makeOpts(PROTECTION_ORIGINS, (id) => label(`ECHOES.Health.origins.${id}`), existing?.origin ?? "equipment")}</select></label>
        <label class="echoes-field">${label("ECHOES.V31.affinityScope")}<select name="nature">${makeOpts(AFFINITY_NATURES, (id) => label(`ECHOES.Health.natures.${id}`), existing?.nature ?? "physical")}</select></label>
        <div class="echoes-span-2">${picker}</div>
      </div>`,
      rejectClose: false,
      render: (_event, dialog) => {
        const root = dialog?.element ?? dialog;
        if (!root?.querySelectorAll) return;
        for (const pill of root.querySelectorAll(".echoes-affinity-pill[data-damage-tag]")) {
          const code = pill.dataset.damageTag;
          const dt = DAMAGE_TYPE_BY_CODE[code];
          if (!dt) continue;
          pill.style.setProperty("--dmg-color", dt.color);
          const svg = pill.querySelector("svg");
          if (!svg) {
            pill.insertAdjacentHTML("afterbegin", renderDamageIcon(code, { size: 14, color: dt.color }));
          } else {
            svg.style.color = dt.color;
          }
        }
      },
      ok: {
        label: label("ECHOES.Common.save"),
        callback: (_event, button, dialog) => {
          const form = button.form ?? dialog.form;
          if (!form) return null;
          const data = new FormData(form);
          return {
            name: String(data.get("name") ?? "").trim(),
            kind: String(data.get("kind") ?? "protection"),
            value: Number(data.get("value") ?? 1),
            origin: String(data.get("origin") ?? "equipment"),
            nature: String(data.get("nature") ?? "physical"),
            damageTags: data.getAll("damageTags")
          };
        }
      }
    });
    if (!result || !game.user?.isGM || !this.isEditable) return;
    const damageTags = Array.isArray(result.damageTags) ? result.damageTags.filter((c) => DAMAGE_TAG_CODES.includes(c)) : [];
    const kind = DAMAGE_AFFINITY_KINDS.includes(result.kind) ? result.kind : "protection";
    if (!damageTags.length && kind !== "immune") {
      ui.notifications.warn(label("ECHOES.AttackModes.requiresDamageTag"));
      return;
    }
    const current = Array.isArray(this.document.system?.defensiveAffinities)
      ? foundry.utils.deepClone(this.document.system.defensiveAffinities)
      : [];
    const nextEntry = {
      ...existing,
      id: affinityId ?? `aff-${foundry.utils.randomID()}`,
      name: result.name || this.document.name || label("ECHOES.V31.protectionsGroup"),
      kind,
      origin: PROTECTION_ORIGINS.includes(result.origin) ? result.origin : "equipment",
      nature: AFFINITY_NATURES.includes(result.nature) ? result.nature : "physical",
      value: kind === "protection" ? Math.max(1, Math.trunc(Number(result.value) || 1)) : null,
      damageTags,
      requiresProperties: existing?.requiresProperties ?? [],
      exceptProperties: existing?.exceptProperties ?? [],
      wholeAttack: kind === "immune" && (damageTags.length === 0 || existing?.wholeAttack === true)
    };
    if (affinityId) {
      const index = current.findIndex((entry) => entry.id === affinityId);
      if (index < 0 || JSON.stringify(current[index]) !== initial) return;
      current[index] = nextEntry;
    } else {
      current.push(nextEntry);
    }
    await this.document.update({ "system.defensiveAffinities": current });
  }

  static async #onRemoveItemDefensiveAffinity(_event, target) {
    if (!this.isEditable || !game.user?.isGM) return;
    if (this.document.type !== "armor" && this.document.type !== "gear") return;
    const affinityId = target.dataset.affinityId;
    if (!affinityId) return;
    const current = Array.isArray(this.document.system?.defensiveAffinities)
      ? foundry.utils.deepClone(this.document.system.defensiveAffinities)
      : [];
    await this.document.update({
      "system.defensiveAffinities": current.filter((entry) => entry.id !== affinityId)
    });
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
