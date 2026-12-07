import { ECHOES_CONFIG } from "../config.mjs";
import {
  ATTRIBUTE_IDS,
  SKILL_IDS,
  CONSEQUENCE_SLOTS,
  DAMAGE_TYPES,
  RULES,
  SEQUELA_AFFECTED_ATTRIBUTES,
  normalizeManifestationActivation,
  normalizeManifestationDuration
} from "../constants.mjs";
import { buildAttributeRadarData, calculateGiftPmSummary, clampNumber } from "../services/calculations.mjs";
import {
  validateCreationRules,
  enforceStatChangePolicy,
  isExtraordinaryStat,
  rollActorInitiative
} from "../services/rolls.mjs";
import {
  openCharacterCheckDialog,
  openAttackDialog,
  openManualDamageDialog
} from "../ui/dialogs.mjs";
import { openEffectPickerDialog } from "../ui/effect-picker.mjs";
import { computeWeaponPreview } from "../services/combat.mjs";
import {
  getEffectDefinition,
  getIntensityLabel,
  resolveInstanceAutomationStatus
} from "../services/effects-catalog.mjs";
import {
  buildRecoverSlotUpdate,
  openResolveCriticalInjuryDialog
} from "../services/consequences.mjs";
import { openLegacyHpMigrationWizard } from "../services/migrations.mjs";
import {
  buildActorStatusView,
  rollDeathSaveToChat,
  setActorStatus,
  toggleActorDowned
} from "../services/death-saves.mjs";
import { openDeterminationDialog } from "../services/determination.mjs";
import {
  classifyManifestationActivation,
  evaluateExtraAttackAvailability,
  findSupernaturalAttackInstance,
  resetActorExtraAttackSceneUses,
  resetActorExtraAttackTurn,
  resolveActorExtraAttackCapability,
  summarizeActorGiftModifiers,
  triggerManifestationUse
} from "../services/gifts.mjs";
import { openTacticalPanel } from "../ui/tactical-panel.mjs";
import { openDuelArena } from "../ui/duel-app.mjs";
import { sortLocalizedEntries } from "../services/rename-sync.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

function formatDimensionValue(dimKey, rawVal) {
  if (!rawVal) return "";
  if (dimKey === "intensity" && ECHOES_CONFIG.manifestationIntensities[rawVal]) {
    return game.i18n.localize(ECHOES_CONFIG.manifestationIntensities[rawVal]);
  }
  if (dimKey === "range" && ECHOES_CONFIG.manifestationRanges[rawVal]) {
    return game.i18n.localize(ECHOES_CONFIG.manifestationRanges[rawVal]);
  }
  if (dimKey === "area" && ECHOES_CONFIG.manifestationAreas[rawVal]) {
    return game.i18n.localize(ECHOES_CONFIG.manifestationAreas[rawVal]);
  }
  if (dimKey === "duration") {
    const normalized = normalizeManifestationDuration(rawVal);
    if (normalized && ECHOES_CONFIG.manifestationDurations[normalized]) {
      return game.i18n.localize(ECHOES_CONFIG.manifestationDurations[normalized]);
    }
  }
  if (dimKey === "activation") {
    const normalized = normalizeManifestationActivation(rawVal);
    if (normalized && ECHOES_CONFIG.manifestationActivations[normalized]) {
      return game.i18n.localize(ECHOES_CONFIG.manifestationActivations[normalized]);
    }
  }
  return String(rawVal);
}

/**
 * Ficha do Personagem Jogador (Actor.type === "character") em ActorSheetV2 (Foundry VTT v14 — v0.3.0).
 * Possui cabeçalho permanente e EXATAMENTE 4 abas principais:
 * Bio | Atributos e Skills | Dons | Inventário.
 */
export class EchoesCharacterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  /** @type {Set<string>} Estado local de UI (não persistido) para Dons expandidos */
  #expandedGifts = new Set();

  /** @type {Set<string>} Estado local de UI (não persistido) para Manifestações expandidas */
  #expandedManifestations = new Set();

  /** @type {string|null} Slot de consequência recém-marcado para receber foco pós-render */
  #focusConsequenceSlot = null;

  /** @type {Map<string, number>} Preserva scrollTop das 4 abas durante re-renders de actor.update */
  #savedTabScroll = new Map();

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["echoes-sheet", "echoes-character-sheet"],
    position: {
      width: 960,
      height: 760
    },
    window: {
      resizable: true
    },
    form: {
      submitOnChange: true,
      closeOnSubmit: false
    },
    actions: {
      tab: EchoesCharacterSheet.#onSwitchTab,
      editImage: EchoesCharacterSheet.#onEditImage,
      rollInitiative: EchoesCharacterSheet.#onRollInitiative,
      quickTest: EchoesCharacterSheet.#onQuickTest,
      openTactical: EchoesCharacterSheet.#onOpenTactical,
      openDuel: EchoesCharacterSheet.#onOpenDuel,
      rollAttribute: EchoesCharacterSheet.#onRollAttribute,
      rollSkill: EchoesCharacterSheet.#onRollSkill,
      stepStat: EchoesCharacterSheet.#onStepStat,
      stepLevel: EchoesCharacterSheet.#onStepLevel,
      setDetermination: EchoesCharacterSheet.#onSetDetermination,
      openDetermination: EchoesCharacterSheet.#onOpenDetermination,
      toggleResource: EchoesCharacterSheet.#onToggleResource,
      setHp: EchoesCharacterSheet.#onSetHp,
      stepHp: EchoesCharacterSheet.#onStepHp,
      recoverAllHp: EchoesCharacterSheet.#onRecoverAllHp,
      toggleGuard: EchoesCharacterSheet.#onToggleGuard,
      addSequela: EchoesCharacterSheet.#onAddSequela,
      recoverSequela: EchoesCharacterSheet.#onRecoverSequela,
      deleteSequela: EchoesCharacterSheet.#onDeleteSequela,
      openMigrationWizard: EchoesCharacterSheet.#onOpenMigrationWizard,
      toggleConsequence: EchoesCharacterSheet.#onToggleConsequence,
      clearConsequenceDescription: EchoesCharacterSheet.#onClearConsequenceDescription,
      recoverConsequence: EchoesCharacterSheet.#onRecoverConsequence,
      recoverAllConsequences: EchoesCharacterSheet.#onRecoverAllConsequences,
      openDeathSave: EchoesCharacterSheet.#onOpenDeathSave,
      setActorStatus: EchoesCharacterSheet.#onSetActorStatus,
      toggleDowned: EchoesCharacterSheet.#onToggleDowned,
      resolveCriticalInjury: EchoesCharacterSheet.#onResolveCriticalInjury,
      toggleGiftExpand: EchoesCharacterSheet.#onToggleGiftExpand,
      toggleManifestationExpand: EchoesCharacterSheet.#onToggleManifestationExpand,
      openEffectPicker: EchoesCharacterSheet.#onOpenEffectPicker,
      removeEffectInstance: EchoesCharacterSheet.#onRemoveEffectInstance,
      useManifestation: EchoesCharacterSheet.#onUseManifestation,
      resetManifestationUses: EchoesCharacterSheet.#onResetManifestationUses,
      resetExtraAttackScene: EchoesCharacterSheet.#onResetExtraAttackScene,
      resetExtraAttackTurn: EchoesCharacterSheet.#onResetExtraAttackTurn,
      createItem: EchoesCharacterSheet.#onCreateItem,
      openCompendiumPack: EchoesCharacterSheet.#onOpenCompendiumPack,
      editItem: EchoesCharacterSheet.#onEditItem,
      duplicateItem: EchoesCharacterSheet.#onDuplicateItem,
      deleteItem: EchoesCharacterSheet.#onDeleteItem,
      stepItemQty: EchoesCharacterSheet.#onStepItemQty,
      toggleItemActive: EchoesCharacterSheet.#onToggleItemActive,
      attackWeapon: EchoesCharacterSheet.#onAttackWeapon,
      rollDamage: EchoesCharacterSheet.#onRollDamage
    }
  };

  /** @override */
  static PARTS = {
    header: {
      template: "systems/echoes/templates/actor/parts/character-header.hbs"
    },
    tabs: {
      template: "systems/echoes/templates/actor/parts/character-tabs.hbs"
    },
    bio: {
      template: "systems/echoes/templates/actor/parts/character-bio.hbs",
      scrollable: [""]
    },
    stats: {
      template: "systems/echoes/templates/actor/parts/character-stats.hbs",
      scrollable: [""]
    },
    gifts: {
      template: "systems/echoes/templates/actor/parts/character-gifts.hbs",
      scrollable: [""]
    },
    inventory: {
      template: "systems/echoes/templates/actor/parts/character-inventory.hbs",
      scrollable: [""]
    }
  };

  /**
   * EXATAMENTE 4 abas principais obrigatórias, na ordem canônica da SPEC.
   * @override
   */
  static TABS = {
    primary: {
      initial: "bio",
      tabs: [
        { id: "bio", group: "primary", label: "ECHOES.Tabs.bio", icon: "fa-solid fa-id-card" },
        { id: "stats", group: "primary", label: "ECHOES.Tabs.stats", icon: "fa-solid fa-sliders" },
        { id: "gifts", group: "primary", label: "ECHOES.Tabs.gifts", icon: "fa-solid fa-burst" },
        { id: "inventory", group: "primary", label: "ECHOES.Tabs.inventory", icon: "fa-solid fa-briefcase" }
      ]
    }
  };

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    if (this.document.limited) {
      return {
        header: parts.header,
        tabs: parts.tabs,
        bio: parts.bio
      };
    }
    return parts;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const system = actor.system;
    const derived = system.derived ?? {};
    const isLimited = Boolean(actor.limited);
    const isGM = Boolean(game.user.isGM);

    context.actor = actor;
    context.system = system;
    context.source = actor._source.system;
    context.derived = derived;
    context.config = ECHOES_CONFIG;
    context.rules = RULES;
    context.isEditable = this.isEditable;
    context.isGM = isGM;
    context.isLimited = isLimited;
    context.showPcCombatMetrics = !isLimited;

    const preparedTabs = this._prepareTabs("primary");
    if (isLimited) {
      this.tabGroups.primary = "bio";
      context.tabs = {
        bio: {
          ...preparedTabs.bio,
          active: true,
          cssClass: "active"
        }
      };
    } else {
      context.tabs = preparedTabs;
    }

    // Pontos de Determinação (pips 1..max)
    const pdMax = Math.max(0, Number(system.determination.max) || RULES.determinationMax);
    const pdValue = clampNumber(system.determination.value, 0, pdMax);
    context.determinationPips = Array.from({ length: pdMax }, (_, i) => ({
      index: i + 1,
      filled: i < pdValue
    }));

    // Núcleo Echoes v1.0: PV unificados (físico + mental), Guarda Alta e Sequelas descritivas
    const hpDerived = derived.hp ?? {
      base: Math.max(0, Math.trunc(Number(system.hp?.base ?? RULES.hpBaseDefault))),
      giftBonus: 0,
      modifier: Number(system.hp?.modifier) || 0,
      max: Math.max(0, Math.trunc(Number(system.hp?.base ?? RULES.hpBaseDefault))),
      value: Math.max(0, Math.trunc(Number(system.hp?.value ?? RULES.hpBaseDefault)))
    };
    const hpMax = Math.max(RULES.hpMinMax, Math.trunc(Number(hpDerived.max) || RULES.hpMinMax));
    const hpValue = clampNumber(Math.trunc(Number(hpDerived.value) || 0), 0, hpMax);
    const gmBonusVal = Math.trunc(Number(hpDerived.gmBonus ?? system.pvGmBonus ?? 0));
    const gmBonusSigned = gmBonusVal >= 0 ? `+${gmBonusVal}` : `${gmBonusVal}`;
    const pcBreakdownTooltip = game.i18n.format("ECHOES.V1.hpModelCBreakdownTooltip", {
      value: hpValue,
      max: hpMax,
      base: hpDerived.baseAuto ?? hpDerived.base,
      gift: Number(hpDerived.giftBonus) || 0,
      gm: gmBonusSigned
    });
    const pcStepTooltip = isGM
      ? game.i18n.localize("ECHOES.V1.hpStepGmTooltip")
      : game.i18n.localize("ECHOES.V1.hpStepPlayerTooltip");
    context.isCharacterSheet = true;
    context.hpSummary = {
      ...hpDerived,
      value: hpValue,
      max: hpMax,
      canRecover: hpValue < hpMax,
      hasBaseDiff: hpDerived.base !== hpMax || (Number(hpDerived.giftBonus) || 0) > 0,
      hasGmBonus: gmBonusVal !== 0,
      gmBonusSigned,
      breakdownTooltip: pcBreakdownTooltip,
      stepTooltip: pcStepTooltip,
      pct: hpMax > 0 ? Math.round((hpValue / hpMax) * 100) : 0
    };
    context.showHpHearts = hpMax > 0 && hpMax <= 20;
    context.hpHearts = context.showHpHearts
      ? Array.from({ length: hpMax }, (_, i) => ({
          index: i + 1,
          filled: i < hpValue
        }))
      : [];
    context.guardHigh = system.guard?.high !== false;
    context.needsHpMigration = Boolean(system.migration?.needsHpMigration);

    context.sequelaKindOptions = DAMAGE_TYPES.map((k) => ({
      value: k,
      label: game.i18n.localize(`ECHOES.DamageTypes.${k}`)
    }));
    context.sequelaAffectedAttributeOptions = SEQUELA_AFFECTED_ATTRIBUTES.map((attrId) => ({
      value: attrId,
      label: attrId === "none"
        ? game.i18n.localize("ECHOES.V1.sequelaAttrNone")
        : game.i18n.localize(`ECHOES.Attributes.${attrId}.label`)
    }));

    const activeSequelas = Array.isArray(system.sequelas)
      ? system.sequelas.filter((s) => s && s.active !== false)
      : [];
    context.sequelaList = activeSequelas.map((seq) => {
      const affectedAttribute = SEQUELA_AFFECTED_ATTRIBUTES.includes(seq.affectedAttribute)
        ? seq.affectedAttribute
        : "none";
      return {
        id: seq.id,
        description: seq.description ?? "",
        kind: seq.kind === "mental" ? "mental" : "physical",
        kindLabel: game.i18n.localize(`ECHOES.DamageTypes.${seq.kind === "mental" ? "mental" : "physical"}`),
        affectedAttribute,
        affectedAttributeLabel: affectedAttribute === "none"
          ? game.i18n.localize("ECHOES.V1.sequelaAttrNone")
          : game.i18n.localize(`ECHOES.Attributes.${affectedAttribute}.label`),
        source: seq.source ?? "",
        penaltyMax: Number(seq.penaltyMax) || RULES.sequelaMaxPenalty
      };
    });

    // Compatibilidade legada (mantida apenas para inspeção de backup)
    context.consequenceSlots = CONSEQUENCE_SLOTS.map((slotId) => {
      const slot = system.wounds[slotId];
      const desc = slot?.description ?? "";
      return {
        id: slotId,
        label: game.i18n.localize(`ECHOES.Consequences.${slotId}`),
        penalty: RULES.consequencePenalties[slotId],
        occupied: Boolean(slot?.occupied),
        kind: slot?.kind ?? "physical",
        kindLabel: game.i18n.localize(`ECHOES.DamageTypes.${slot?.kind ?? "physical"}`),
        title: slot?.label ?? "",
        description: desc,
        hasDescription: desc.trim().length > 0
      };
    });

    context.hasOccupiedConsequence = context.sequelaList.length > 0 || context.consequenceSlots.some((s) => s.occupied);
    context.actorStatus = buildActorStatusView(system);
    context.hasDeathSaveMarks = Boolean(
      system.downed?.active
      || system.deathSaves?.dead
      || system.deathSaves?.stabilized
      || (Number(system.deathSaves?.successes) || 0) > 0
      || (Number(system.deathSaves?.failures) || 0) > 0
    );
    context.pendingCriticalInjuries = Array.isArray(system.criticalInjuriesPending)
      ? system.criticalInjuriesPending.filter((inj) => !inj.resolved)
      : [];

    // Atributos preparados (sem clamp no GM; não-GM preserva valor excepcional sem elevar)
    context.attributeList = ATTRIBUTE_IDS.map((id) => {
      const value = Number(system.attributes[id]) || 0;
      const extraordinary = isExtraordinaryStat("attribute", value);
      return {
        id,
        label: game.i18n.localize(`ECHOES.Attributes.${id}.label`),
        short: game.i18n.localize(`ECHOES.Attributes.${id}.short`),
        description: game.i18n.localize(`ECHOES.Attributes.${id}.description`),
        value,
        min: RULES.attributeMin,
        conventionalMax: RULES.attributeMax,
        inputMax: isGM ? null : Math.max(RULES.attributeMax, value),
        canIncrease: isGM || value < RULES.attributeMax,
        isExtraordinary: extraordinary
      };
    });

    // Dados geométricos efêmeros do Radar Chart pentagonal (jamais persistidos no Actor)
    context.attributeRadar = buildAttributeRadarData(context.attributeList, {
      conventionalMax: RULES.attributeMax
    });

    // 15 Skills preparadas (ordenadas alfabeticamente em pt-BR para exibição; IDs internos intactos)
    context.skillList = sortLocalizedEntries(
      SKILL_IDS.map((id) => {
        const meta = ECHOES_CONFIG.skills[id];
        const value = Number(system.skills[id]) || 0;
        const attrVal = Number(system.attributes[meta.defaultAttribute]) || 0;
        const totalBonus = attrVal + value;
        const extraordinary = isExtraordinaryStat("skill", value);
        return {
          id,
          label: game.i18n.localize(meta.label),
          defaultAttribute: meta.defaultAttribute,
          defaultAttributeLabel: game.i18n.localize(`ECHOES.Attributes.${meta.defaultAttribute}.short`),
          value,
          totalBonus,
          totalBonusSigned: totalBonus >= 0 ? `+${totalBonus}` : `${totalBonus}`,
          min: RULES.skillMin,
          conventionalMax: RULES.skillMax,
          inputMax: isGM ? null : Math.max(RULES.skillMax, value),
          canIncrease: isGM || value < RULES.skillMax,
          isExtraordinary: extraordinary
        };
      })
    );

    // Itens agrupados por tipo
    const allItems = Array.from(actor.items);
    context.weapons = allItems
      .filter((i) => i.type === "weapon")
      .map((weapon) => {
        const preview = computeWeaponPreview(actor, weapon);
        return {
          item: weapon,
          id: weapon.id,
          name: weapon.name,
          img: weapon.img,
          system: weapon.system,
          preview,
          firearmSizeLabel: preview.firearmSize
            ? game.i18n.localize(`ECHOES.FirearmSizes.${preview.firearmSize}`)
            : null,
          firearmSizeShortLabel: preview.firearmSize
            ? game.i18n.localize(`ECHOES.FirearmSizesShort.${preview.firearmSize}`)
            : null,
          attributeShort: game.i18n.localize(`ECHOES.Attributes.${weapon.system.attributeId}.short`),
          skillLabel: game.i18n.localize(`ECHOES.Skills.${weapon.system.skillId}`)
        };
      });
    context.armors = allItems.filter((i) => i.type === "armor");
    context.gears = allItems.filter((i) => i.type === "gear");

    const giftItems = allItems.filter((i) => i.type === "gift");
    const manifestationItems = allItems.filter((i) => i.type === "manifestation");
    const giftIds = new Set(giftItems.map((g) => g.id));

    const buildManifestationSummary = (m) => {
      const instances = Array.isArray(m.system.effectInstances) ? m.system.effectInstances : [];
      const effectTags = instances.map((inst) => {
        const def = getEffectDefinition(inst.type);
        const status = resolveInstanceAutomationStatus(inst);
        const label = inst.type === "custom"
          ? (inst.customName || game.i18n.localize("ECHOES.Effects.customLabel"))
          : (def && game.i18n.has(def.labelKey) ? game.i18n.localize(def.labelKey) : (def?.label ?? inst.type));
        const description = def && game.i18n.has(def.descriptionKey)
          ? game.i18n.localize(def.descriptionKey)
          : (def?.description ?? "");
        const cfg = inst.config ?? {};
        const intensityVal = cfg.intensity;
        const intensityLabel = intensityVal
          ? getIntensityLabel(intensityVal, [inst.type], {
              customValue: intensityVal === "custom" ? cfg.bonus : null
            })
          : "";

        const detailParts = [];
        if (cfg.attributeId && ECHOES_CONFIG.attributes[cfg.attributeId]) {
          detailParts.push(game.i18n.localize(ECHOES_CONFIG.attributes[cfg.attributeId].label));
        }
        if (cfg.skillId && ECHOES_CONFIG.skills[cfg.skillId]) {
          detailParts.push(game.i18n.localize(ECHOES_CONFIG.skills[cfg.skillId].label));
        }
        if (cfg.defense === "physical" || cfg.defense === "mental") {
          detailParts.push(game.i18n.localize(cfg.defense === "mental" ? "ECHOES.Header.mentalDefense" : "ECHOES.Header.physicalDefense"));
        }
        if (cfg.thresholdKind === "physical" || cfg.thresholdKind === "mental") {
          detailParts.push(game.i18n.localize(`ECHOES.DamageTypes.${cfg.thresholdKind}`));
        }
        if (cfg.damageFormula) {
          detailParts.push(String(cfg.damageFormula));
        }
        if (inst.type === "supernaturalAttack" && cfg.lethality !== undefined && cfg.lethality !== null) {
          detailParts.push(`${game.i18n.localize("ECHOES.V2.lethalityLabel")} ${cfg.lethality}`);
        }
        if (cfg.rangeBands && inst.type === "enhancedMobility") {
          detailParts.push(`+${cfg.rangeBands} ${game.i18n.localize("ECHOES.PhaseF.bandsShort")}`);
        }
        if (cfg.scope) {
          detailParts.push(String(cfg.scope).trim());
        }

        return {
          id: inst.id,
          type: inst.type,
          enabled: inst.enabled !== false,
          label,
          intensityLabel,
          description,
          detailText: detailParts.filter(Boolean).join(" · "),
          notes: String(cfg.notes ?? "").trim(),
          automationStatus: status,
          automationLabel: game.i18n.localize(`ECHOES.Effects.Automation.${status}`)
        };
      });

      const dims = m.system.dimensions ?? {};
      const dimOrder = ["range", "area", "duration", "control", "activation", "versatility"];
      const dimensionChips = [];
      for (const dimKey of dimOrder) {
        const val = dims[dimKey];
        if (!val) continue;
        dimensionChips.push({
          key: dimKey,
          label: game.i18n.localize(`ECHOES.Dimensions.Labels.${dimKey}`),
          value: formatDimensionValue(dimKey, val)
        });
      }

      const activationInfo = classifyManifestationActivation(m.system);
      const activationLabel = ECHOES_CONFIG.manifestationActivations[activationInfo.raw]
        ? game.i18n.localize(ECHOES_CONFIG.manifestationActivations[activationInfo.raw])
        : activationInfo.raw;
      const isSupernaturalAttack = Boolean(findSupernaturalAttackInstance(m));
      const usesPerScene = m.system.usesPerScene;
      const hasUses = usesPerScene !== null && usesPerScene !== undefined && usesPerScene > 0;
      const usesRemaining = hasUses
        ? (m.system.usesRemaining !== null && m.system.usesRemaining !== undefined ? m.system.usesRemaining : usesPerScene)
        : null;

      // Metadados completos para o estado expandido (C1)
      const effectIntensityLabels = [...new Set(effectTags.map((t) => t.intensityLabel).filter(Boolean))];
      const intensitySummary = effectIntensityLabels.length > 0
        ? effectIntensityLabels.join(", ")
        : (m.system.intensity ? formatDimensionValue("intensity", m.system.intensity) : "");
      const rangeVal = dims.range || (m.system.range && m.system.range !== "personal" ? m.system.range : "");
      const metadataRows = [];
      const pushMeta = (key, labelKey, val) => {
        if (!val) return;
        metadataRows.push({ key, label: game.i18n.localize(labelKey), value: val });
      };
      pushMeta("activation", "ECHOES.Dimensions.Labels.activation", activationLabel);
      pushMeta("intensity", "ECHOES.Dimensions.Labels.intensity", intensitySummary);
      pushMeta("range", "ECHOES.Dimensions.Labels.range", rangeVal ? formatDimensionValue("range", rangeVal) : "");
      pushMeta("area", "ECHOES.Dimensions.Labels.area", dims.area ? formatDimensionValue("area", dims.area) : "");
      pushMeta("duration", "ECHOES.Dimensions.Labels.duration", dims.duration ? formatDimensionValue("duration", dims.duration) : "");
      pushMeta("control", "ECHOES.Dimensions.Labels.control", String(dims.control ?? "").trim());
      pushMeta("versatility", "ECHOES.Dimensions.Labels.versatility", String(dims.versatility ?? "").trim());

      const expandedDetails = {
        description: String(m.system.description ?? "").trim(),
        metadataRows,
        effects: effectTags,
        limitations: String(m.system.limitations ?? "").trim(),
        price: String(m.system.price ?? "").trim()
      };

      return {
        item: m,
        id: m.id,
        name: m.name,
        system: m.system,
        effectTags,
        dimensionChips,
        activationCategory: activationInfo.category,
        activationLabel,
        isSupernaturalAttack,
        hasUses,
        usesPerScene,
        usesRemaining,
        expanded: this.#expandedManifestations.has(m.id),
        expandedDetails
      };
    };

    context.gifts = giftItems.map((gift) => {
      const linked = manifestationItems.filter((m) => m.system.giftId === gift.id);
      const pm = calculateGiftPmSummary(gift.system.degree, linked);
      return {
        item: gift,
        id: gift.id,
        name: gift.name,
        img: gift.img,
        system: gift.system,
        originLabel: game.i18n.localize(`ECHOES.GiftOrigins.${gift.system.origin}`),
        pm,
        expanded: this.#expandedGifts.has(gift.id),
        manifestations: linked.map(buildManifestationSummary)
      };
    });

    // Resumo auditável de modificadores ativos dos Dons (Fase E: sem empilhar duplicados)
    const rawGiftSummary = summarizeActorGiftModifiers(allItems);
    const activeBonusPills = [];
    const pillSpecs = [
      { key: "defensePhysical", labelKey: "ECHOES.Header.physicalDefense", suffix: "" },
      { key: "defenseMental", labelKey: "ECHOES.Header.mentalDefense", suffix: "" },
      { key: "thresholdPhysical", labelKey: "ECHOES.Header.physicalThresholds", suffix: "" },
      { key: "thresholdMental", labelKey: "ECHOES.Header.mentalThresholds", suffix: "" },
      { key: "maxHp", labelKey: "ECHOES.V1.hpLabel", suffix: "" },
      { key: "initiative", labelKey: "ECHOES.Header.initiative", suffix: "" },
      { key: "mobility", labelKey: "ECHOES.PhaseE.mobilityBandsLabel", suffix: "" },
      { key: "lethality", labelKey: "ECHOES.Effects.Items.amplifyLethality.label", suffix: "" }
    ];
    for (const spec of pillSpecs) {
      const cat = rawGiftSummary.categories[spec.key];
      if (!cat || cat.total === 0) continue;
      const sourceNames = cat.applied.map((m) => m.giftName ? `${m.label} (${m.giftName})` : m.label).join(", ");
      activeBonusPills.push({
        key: spec.key,
        label: game.i18n.localize(spec.labelKey),
        signed: cat.total > 0 ? `+${cat.total}` : `${cat.total}`,
        sources: sourceNames
      });
    }
    const suppressedPills = rawGiftSummary.suppressed.map((sup) => ({
      label: sup.giftName ? `${sup.label} (${sup.giftName})` : sup.label,
      signed: sup.value > 0 ? `+${sup.value}` : `${sup.value}`
    }));
    // D2 (v2.0.2): Ataque Adicional sem limite de usos na ficha
    const eaCap = resolveActorExtraAttackCapability(allItems);
    const eaEval = evaluateExtraAttackAvailability({
      capability: eaCap,
      state: system.combatResources ?? {},
      context: "mainAttack"
    });
    context.extraAttackSummary = {
      hasCapability: eaCap.hasCapability,
      available: eaEval.available,
      tierLabel: eaCap.tier ? game.i18n.localize(`ECHOES.V1.extraAttackTiers.${eaCap.tier}`) : "",
      sourceLabel: eaCap.sourceLabel,
      unlimitedScene: true,
      sceneCap: null,
      usesSpent: 0,
      usesRemaining: null,
      usedThisTurn: false,
      reasonLabel: eaEval.reason ? game.i18n.localize(`ECHOES.V1.extraAttackReasons.${eaEval.reason}`) : ""
    };

    context.giftModifiersSummary = {
      hasAny: activeBonusPills.length > 0 || suppressedPills.length > 0 || eaCap.hasCapability,
      activeBonusPills,
      suppressedPills
    };

    context.orphanManifestations = manifestationItems
      .filter((m) => !m.system.giftId || !giftIds.has(m.system.giftId))
      .map(buildManifestationSummary);

    context.giftOriginOptions = Object.entries(ECHOES_CONFIG.giftOrigins).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));

    // Progressão de Nível de Experiência do Agente (Fase H2.1 — separado da Classe/Patente MI13)
    const currentLevel = Math.max(RULES.agentLevelMin, Math.trunc(Number(system.level) || RULES.agentLevelMin));
    const progression = derived.progression ?? {
      level: currentLevel,
      attributeBudget: system.characterCreation.attributeBudget,
      skillBudget: system.characterCreation.skillBudget,
      spentAttributePoints: 0,
      spentSkillPoints: 0,
      remainingAttributePoints: 0,
      remainingSkillPoints: 0,
      overAttributeBudget: false,
      overSkillBudget: false,
      exceededAttributePoints: 0,
      exceededSkillPoints: 0,
      allowSkillFive: currentLevel >= 2,
      isExtraordinaryLevel: currentLevel > RULES.agentLevelMax
    };
    context.agentLevel = {
      value: currentLevel,
      min: RULES.agentLevelMin,
      conventionalMax: RULES.agentLevelMax,
      inputMax: isGM ? null : Math.max(RULES.agentLevelMax, currentLevel),
      canIncrease: isGM || currentLevel < RULES.agentLevelMax,
      canDecrease: currentLevel > RULES.agentLevelMin,
      isExtraordinary: currentLevel > RULES.agentLevelMax,
      progression
    };

    // Validação do Modo Criação / Orçamento por Nível (L1: 7/18 + máx. 1 Skill em 4 + sem Skill 5; L2+: libera Skill 5)
    const creationValidation = validateCreationRules(system.attributes, system.skills, {
      attributeBudget: progression.attributeBudget,
      skillBudget: progression.skillBudget,
      level: currentLevel
    });
    context.creationValidation = {
      ...creationValidation,
      errorMessages: creationValidation.errors.map((err) =>
        game.i18n.format(`ECHOES.Creation.errors.${err.code}`, err)
      ),
      warningMessages: creationValidation.warnings.map((warn) =>
        game.i18n.format(`ECHOES.Creation.warnings.${warn.code}`, warn)
      )
    };

    return context;
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if (["bio", "stats", "gifts", "inventory"].includes(partId)) {
      context.tab = context.tabs[partId];
    }
    return context;
  }

  /** @override */
  async _preRender(context, options) {
    await super._preRender(context, options);
    if (this.element) {
      for (const panel of this.element.querySelectorAll(".echoes-tab-panel[data-tab]")) {
        this.#savedTabScroll.set(panel.dataset.tab, panel.scrollTop);
      }
    }
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);

    // Restaura scrollTop da aba após re-render parcial/completo (evita salto ao topo em stepStat)
    for (const panel of this.element.querySelectorAll(".echoes-tab-panel[data-tab]")) {
      const saved = this.#savedTabScroll.get(panel.dataset.tab);
      if (typeof saved === "number" && saved > 0) {
        panel.scrollTop = saved;
      }
    }

    // Foco acessível no campo de descrição da consequência recém-marcada
    if (this.#focusConsequenceSlot) {
      const slotToFocus = this.#focusConsequenceSlot;
      this.#focusConsequenceSlot = null;
      const input = this.element.querySelector(`[data-testid="consequence-desc-${slotToFocus}"]`);
      if (input && !input.disabled) {
        input.focus();
      }
    }

    // Drag-and-drop de itens embutidos entre fichas / Compêndios (Foundry v14)
    for (const row of this.element.querySelectorAll(".draggable[data-item-id]")) {
      row.addEventListener("dragstart", (event) => {
        const item = this.document.items.get(row.dataset.itemId);
        if (!item) return;
        event.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
      });
    }

    if (!this.isEditable) return;

    // Suporte explícito a Drag-and-Drop de Itens (Compêndios, Mundo ou outro Ator)
    this.#bindItemDropHandlers();

    // Persistência inline para campos editáveis de Dons embutidos sem colidir com FormData do Actor
    const embeddedInputs = this.element.querySelectorAll("[data-embedded-item-id][data-embedded-field]");
    for (const input of embeddedInputs) {
      input.addEventListener("change", this.#onEmbeddedFieldChange.bind(this));
    }

    // Persistência inline para descrições de Sequelas v1.0
    const sequelaInputs = this.element.querySelectorAll("[data-sequela-id][data-sequela-field]");
    for (const input of sequelaInputs) {
      input.addEventListener("change", this.#onSequelaFieldChange.bind(this));
    }

    // Clique direito (GM) nos botões + / - de PV ajusta PV máximo (pvGmBonus; piso 1; nunca cura)
    const hpStepButtons = this.element.querySelectorAll('[data-action="stepHp"]');
    for (const btn of hpStepButtons) {
      btn.addEventListener("contextmenu", this.#onStepHpMaxContextMenu.bind(this));
    }
  }

  async #onStepHpMaxContextMenu(event) {
    event.preventDefault();
    if (!game.user?.isGM || !this.isEditable) return;
    const delta = Math.trunc(Number(event.currentTarget?.dataset?.delta) || 0);
    if (delta === 0) return;

    const hpDerived = this.document.system.derived?.hp ?? {};
    const currentMax = Math.max(RULES.hpMinMax, Math.trunc(Number(hpDerived.max ?? RULES.hpBaseDefault)));
    if (delta < 0 && currentMax <= RULES.hpMinMax) return;

    const currentGmBonus = Math.trunc(Number(this.document.system.pvGmBonus ?? 0));
    const nextGmBonus = currentGmBonus + delta;
    const nextMax = Math.max(RULES.hpMinMax, currentMax + delta);
    const currentVal = Math.max(0, Math.trunc(Number(this.document.system.hp?.value ?? currentMax)));
    const update = { "system.pvGmBonus": nextGmBonus };
    if (currentVal > nextMax) {
      update["system.hp.value"] = nextMax;
    }
    await this.document.update(update);
  }

  #bindItemDropHandlers() {
    const root = this.element;
    if (!root || root.dataset.echoesDropBound === "1") return;
    root.dataset.echoesDropBound = "1";

    const getDropZone = () => root.querySelector('[data-testid="inventory-dropzone"]');

    root.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      getDropZone()?.classList.add("is-dragover");
    });

    root.addEventListener("dragleave", (event) => {
      if (!root.contains(event.relatedTarget)) {
        getDropZone()?.classList.remove("is-dragover");
      }
    });

    root.addEventListener("drop", async (event) => {
      getDropZone()?.classList.remove("is-dragover");
      if (!this.isEditable) return;

      let data = null;
      try {
        const TextEditorImpl = foundry.applications?.ux?.TextEditor?.implementation;
        data = TextEditorImpl?.getDragEventData
          ? TextEditorImpl.getDragEventData(event)
          : JSON.parse(event.dataTransfer?.getData("text/plain") || "{}");
      } catch {
        data = null;
      }
      if (!data || data.type !== "Item") return;

      event.preventDefault();
      event.stopImmediatePropagation();

      try {
        const sourceItem = await foundry.documents.Item.implementation.fromDropData(data);
        if (!sourceItem) return;
        // Evita duplicar acidentalmente item já pertencente a este mesmo ator
        if (sourceItem.parent?.uuid === this.document.uuid) return;

        const itemData = sourceItem.toObject();
        delete itemData._id;
        if (sourceItem.pack) {
          itemData.flags = foundry.utils.mergeObject(itemData.flags ?? {}, {
            echoes: {
              compendiumSource: sourceItem.uuid,
              sourcePack: sourceItem.pack
            }
          });
        }
        await this.document.createEmbeddedDocuments("Item", [itemData]);
      } catch (err) {
        console.error("Echoes | Erro ao soltar Item na ficha:", err);
        ui.notifications.error(err.message);
      }
    }, true);
  }

  async #onEmbeddedFieldChange(event) {
    event.stopPropagation();
    const el = event.currentTarget;
    const itemId = el.dataset.embeddedItemId;
    const field = el.dataset.embeddedField;
    const item = this.document.items.get(itemId);
    if (!item || !item.canUserModify(game.user, "update")) return;

    let value;
    if (el.type === "checkbox") {
      value = el.checked;
    } else if (el.type === "number") {
      const parsed = Number(el.value);
      if (Number.isNaN(parsed)) return;
      const min = el.min !== "" ? Number(el.min) : -Infinity;
      const max = el.max !== "" ? Number(el.max) : Infinity;
      value = clampNumber(Math.trunc(parsed), min, max);
    } else {
      value = el.value;
    }

    await item.update({ [field]: value });
  }

  async #onSequelaFieldChange(event) {
    event.stopPropagation();
    if (!this.isEditable) return;
    const el = event.currentTarget;
    const seqId = el.dataset.sequelaId;
    const field = el.dataset.sequelaField;
    if (!seqId || !field) return;
    const list = foundry.utils.deepClone(Array.isArray(this.document.system.sequelas) ? this.document.system.sequelas : []);
    const target = list.find((s) => s.id === seqId);
    if (!target) return;
    if (field === "kind") {
      target.kind = el.value === "mental" ? "mental" : "physical";
    } else if (field === "affectedAttribute") {
      target.affectedAttribute = SEQUELA_AFFECTED_ATTRIBUTES.includes(el.value) ? el.value : "none";
    } else {
      target[field] = el.value;
    }
    await this.document.update({ "system.sequelas": list });
  }

  /** @override */
  changeTab(tab, group, options = {}) {
    super.changeTab(tab, group, options);
    const nav = options.navElement ?? this.element?.querySelector(`.tabs[data-group="${group}"]`);
    if (nav) {
      for (const el of nav.querySelectorAll("[data-tab]")) {
        const isActive = el.dataset.tab === tab;
        el.classList.toggle("active", isActive);
        el.setAttribute("aria-selected", isActive ? "true" : "false");
      }
    }
    if (this.element) {
      for (const panel of this.element.querySelectorAll(`.tab[data-group="${group}"]`)) {
        panel.classList.toggle("active", panel.dataset.tab === tab);
      }
    }
  }

  static #onSwitchTab(event, target) {
    event.preventDefault();
    const tab = target.dataset.tab;
    const group = target.dataset.group || target.closest("[data-group]")?.dataset.group || "primary";
    if (!tab) return;
    this.changeTab(tab, group, {
      event,
      force: true,
      navElement: target.closest(".tabs") ?? target.closest("nav")
    });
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

  /**
   * Aplica política de Atributos/Skills (liberdade total do GM; não-GM preserva excepcionais
   * sem poder elevar acima do convencional 3/5 nem violar Modo Criação).
   * @override
   */
  _prepareSubmitData(event, form, formData, updateData) {
    const submitData = super._prepareSubmitData(event, form, formData, updateData);
    if (!submitData.system) return submitData;

    const isGM = Boolean(game.user.isGM);
    const creationMode = Boolean(this.document.system.characterCreation.creationMode);
    const sourceLevel = Math.max(RULES.agentLevelMin, Math.trunc(Number(this.document._source.system.level) || RULES.agentLevelMin));

    // Política de PV Base: somente o GM pode editar livremente system.hp.base (sem limite máximo arbitrário)
    if (submitData.system.hp && "base" in submitData.system.hp) {
      if (!isGM) {
        delete submitData.system.hp.base;
      } else {
        const parsedBase = Number(submitData.system.hp.base);
        submitData.system.hp.base = Number.isFinite(parsedBase)
          ? Math.max(0, Math.trunc(parsedBase))
          : Math.max(0, Math.trunc(Number(this.document._source.system.hp?.base ?? RULES.hpBaseDefault)));
      }
    }

    // Política de Nível de Agente: não-GM limitado a 1..10 (preserva >10 do GM se inalterado); GM livre (>= 1)
    if ("level" in submitData.system) {
      const parsedLevel = Number(submitData.system.level);
      if (!Number.isSafeInteger(parsedLevel) || parsedLevel < RULES.agentLevelMin) {
        submitData.system.level = sourceLevel;
      } else if (!isGM && parsedLevel > RULES.agentLevelMax && parsedLevel > sourceLevel) {
        submitData.system.level = sourceLevel;
        ui.notifications.warn(
          game.i18n.format("ECHOES.PhaseH.levelConventionalCap", { max: RULES.agentLevelMax })
        );
      } else {
        submitData.system.level = parsedLevel;
      }
    }

    const effectiveLevel = Number(submitData.system.level ?? sourceLevel) || RULES.agentLevelMin;
    const prog = this.document.system.derived?.progression;
    const budgets = {
      level: effectiveLevel,
      attributeBudget: prog?.attributeBudget ?? this.document.system.characterCreation.attributeBudget,
      skillBudget: prog?.skillBudget ?? this.document.system.characterCreation.skillBudget
    };

    const sourceAttrs = this.document._source.system.attributes;
    const sourceSkills = this.document._source.system.skills;
    let warned = false;

    const warnOnce = (code, data = {}) => {
      if (warned) return;
      warned = true;
      const key = code === "invalidInteger" || code === "exceedsConventionalMax" || code === "extraordinaryGmOnly"
        ? `ECHOES.Stats.errors.${code}`
        : `ECHOES.Creation.errors.${code}`;
      ui.notifications.warn(game.i18n.format(key, data));
    };

    if (submitData.system.attributes) {
      for (const id of ATTRIBUTE_IDS) {
        if (!(id in submitData.system.attributes)) continue;
        const currentValue = Number(sourceAttrs[id]) || 0;
        const res = enforceStatChangePolicy({
          currentValue,
          nextValue: submitData.system.attributes[id],
          kind: "attribute",
          statId: id,
          isGM,
          creationMode,
          attributes: sourceAttrs,
          skills: sourceSkills,
          budgets
        });
        submitData.system.attributes[id] = res.sanitizedValue;
        if (!res.allowed) {
          warnOnce(res.code, { max: RULES.attributeMax, budget: budgets.attributeBudget });
        }
      }
    }

    if (submitData.system.skills) {
      for (const id of SKILL_IDS) {
        if (!(id in submitData.system.skills)) continue;
        const currentValue = Number(sourceSkills[id]) || 0;
        const res = enforceStatChangePolicy({
          currentValue,
          nextValue: submitData.system.skills[id],
          kind: "skill",
          statId: id,
          isGM,
          creationMode,
          attributes: sourceAttrs,
          skills: sourceSkills,
          budgets
        });
        submitData.system.skills[id] = res.sanitizedValue;
        if (!res.allowed) {
          warnOnce(res.code, {
            max: res.code === "tooManySkillsAtFour" ? RULES.creationMaxSkillsAtFour : RULES.skillMax,
            budget: budgets.skillBudget
          });
        }
      }
    }

    return submitData;
  }

  static async #onRollInitiative() {
    if (this.document.limited) return;
    try {
      await rollActorInitiative(this.document);
    } catch (err) {
      console.error("Echoes | Erro ao rolar iniciativa:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onQuickTest() {
    if (this.document.limited) return;
    try {
      await openCharacterCheckDialog(this.document);
    } catch (err) {
      console.error("Echoes | Erro ao abrir Rolagem Rápida:", err);
      ui.notifications.error(err.message);
    }
  }

  static #onOpenTactical() {
    if (this.document.limited) return;
    openTacticalPanel();
  }

  static #onOpenDuel() {
    if (this.document.limited) return;
    openDuelArena();
  }

  static async #onRollAttribute(event, target) {
    if (this.document.limited) return;
    const attributeId = target.dataset.attribute;
    if (!attributeId) return;
    try {
      await openCharacterCheckDialog(this.document, { attributeId });
    } catch (err) {
      console.error("Echoes | Erro ao abrir teste de Atributo:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onRollSkill(event, target) {
    if (this.document.limited) return;
    const skillId = target.dataset.skill;
    if (!skillId) return;
    try {
      await openCharacterCheckDialog(this.document, { skillId });
    } catch (err) {
      console.error("Echoes | Erro ao abrir teste de Skill:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onStepStat(event, target) {
    if (!this.isEditable) return;
    const path = target.dataset.path;
    const delta = Number(target.dataset.delta) || 0;
    if (!path || delta === 0) return;

    const isAttr = path.startsWith("system.attributes.");
    const kind = isAttr ? "attribute" : "skill";
    const statId = path.split(".").pop();
    const current = Number(foundry.utils.getProperty(this.document, path)) || 0;
    const proposed = Math.max(0, current + delta);
    if (proposed === current) return;

    const prog = this.document.system.derived?.progression;
    const effectiveLevel = Math.max(RULES.agentLevelMin, Math.trunc(Number(this.document.system.level) || RULES.agentLevelMin));
    const attrBudget = prog?.attributeBudget ?? this.document.system.characterCreation.attributeBudget;
    const skillBudget = prog?.skillBudget ?? this.document.system.characterCreation.skillBudget;

    const res = enforceStatChangePolicy({
      currentValue: current,
      nextValue: proposed,
      kind,
      statId,
      isGM: Boolean(game.user.isGM),
      creationMode: Boolean(this.document.system.characterCreation.creationMode),
      attributes: this.document.system.attributes,
      skills: this.document.system.skills,
      budgets: {
        level: effectiveLevel,
        attributeBudget: attrBudget,
        skillBudget: skillBudget
      }
    });

    if (!res.allowed) {
      const key = res.code === "invalidInteger" || res.code === "exceedsConventionalMax" || res.code === "extraordinaryGmOnly"
        ? `ECHOES.Stats.errors.${res.code}`
        : `ECHOES.Creation.errors.${res.code}`;
      ui.notifications.warn(
        game.i18n.format(key, {
          max: isAttr ? RULES.attributeMax : RULES.skillMax,
          budget: isAttr ? attrBudget : skillBudget
        })
      );
      return;
    }

    await this.document.update({ [path]: res.sanitizedValue });
  }

  static async #onStepLevel(event, target) {
    if (!this.isEditable) return;
    const delta = Math.trunc(Number(target.dataset.delta) || 0);
    if (delta === 0) return;

    const isGM = Boolean(game.user.isGM);
    const current = Math.max(RULES.agentLevelMin, Math.trunc(Number(this.document.system.level) || RULES.agentLevelMin));
    const proposed = Math.max(RULES.agentLevelMin, current + delta);
    if (proposed === current) return;

    if (!isGM && proposed > RULES.agentLevelMax && proposed > current) {
      ui.notifications.warn(
        game.i18n.format("ECHOES.PhaseH.levelConventionalCap", { max: RULES.agentLevelMax })
      );
      return;
    }

    // Alterar nível NUNCA modifica atributos, skills ou Dons já comprados
    await this.document.update({ "system.level": proposed });
  }

  static async #onSetDetermination(event, target) {
    if (!this.isEditable) return;
    const clicked = Number(target.dataset.value);
    if (Number.isNaN(clicked)) return;
    const current = Number(this.document.system.determination.value) || 0;
    const max = Number(this.document.system.determination.max) || RULES.determinationMax;
    const next = clicked === current ? Math.max(0, current - 1) : clampNumber(clicked, 0, max);
    await this.document.update({ "system.determination.value": next });
  }

  static async #onToggleResource(event, target) {
    if (!this.isEditable) return;
    const resource = target.dataset.resource;
    if (!["mainActionUsed", "movementUsed", "reactionUsed"].includes(resource)) return;
    const path = `system.combatResources.${resource}`;
    const current = Boolean(foundry.utils.getProperty(this.document, path));
    await this.document.update({ [path]: !current });
  }

  static async #onSetHp(event, target) {
    if (!this.isEditable) return;
    const clicked = Math.trunc(Number(target.dataset.value));
    if (Number.isNaN(clicked)) return;
    const max = Math.max(0, Math.trunc(Number(this.document.system.derived?.hp?.max ?? this.document.system.hp?.base ?? RULES.hpBaseDefault)));
    const current = clampNumber(Math.trunc(Number(this.document.system.hp?.value ?? max)), 0, max);
    const next = clicked === current ? Math.max(0, current - 1) : clampNumber(clicked, 0, max);
    await this.document.update({ "system.hp.value": next });
  }

  static async #onStepHp(event, target) {
    if (!this.isEditable) return;
    const delta = Math.trunc(Number(target.dataset.delta) || 0);
    if (delta === 0) return;
    const max = Math.max(0, Math.trunc(Number(this.document.system.derived?.hp?.max ?? this.document.system.hp?.base ?? RULES.hpBaseDefault)));
    const current = clampNumber(Math.trunc(Number(this.document.system.hp?.value ?? max)), 0, max);
    const next = clampNumber(current + delta, 0, max);
    if (next !== current) {
      await this.document.update({ "system.hp.value": next });
    }
  }

  static async #onRecoverAllHp() {
    if (!this.isEditable) return;
    const max = Math.max(0, Math.trunc(Number(this.document.system.derived?.hp?.max ?? this.document.system.hp?.base ?? RULES.hpBaseDefault)));
    await this.document.update({
      "system.hp.value": max,
      "system.guard.high": true
    });
  }

  static async #onToggleGuard() {
    if (!this.isEditable) return;
    const current = this.document.system.guard?.high !== false;
    await this.document.update({ "system.guard.high": !current });
  }

  static async #onAddSequela() {
    if (!this.isEditable) return;
    const list = foundry.utils.deepClone(Array.isArray(this.document.system.sequelas) ? this.document.system.sequelas : []);
    list.push({
      id: `seq_${foundry.utils.randomID(6)}`,
      description: "",
      kind: "physical",
      affectedAttribute: "none",
      source: "Manual",
      active: true,
      penaltyMax: RULES.sequelaMaxPenalty,
      attackId: "",
      createdAt: new Date().toISOString(),
      resolvedAt: "",
      notes: ""
    });
    await this.document.update({ "system.sequelas": list });
  }

  static async #onRecoverSequela(event, target) {
    if (!this.isEditable) return;
    const seqId = target.dataset.sequelaId;
    if (!seqId) return;
    const list = foundry.utils.deepClone(Array.isArray(this.document.system.sequelas) ? this.document.system.sequelas : []);
    const item = list.find((s) => s.id === seqId);
    if (!item) return;
    item.active = false;
    item.resolvedAt = new Date().toISOString();
    await this.document.update({ "system.sequelas": list });
  }

  static async #onDeleteSequela(event, target) {
    if (!this.isEditable) return;
    const seqId = target.dataset.sequelaId;
    if (!seqId) return;
    const list = foundry.utils.deepClone(Array.isArray(this.document.system.sequelas) ? this.document.system.sequelas : []);
    const filtered = list.filter((s) => s.id !== seqId);
    if (filtered.length === list.length) return;
    await this.document.update({ "system.sequelas": filtered });
  }

  static async #onResetExtraAttackScene() {
    if (!this.isEditable) return;
    await resetActorExtraAttackSceneUses(this.document);
  }

  static async #onResetExtraAttackTurn() {
    if (!this.isEditable) return;
    await resetActorExtraAttackTurn(this.document);
  }

  static async #onOpenMigrationWizard() {
    if (!game.user.isGM) return;
    await openLegacyHpMigrationWizard(this.document);
  }

  /**
   * Alterna marcação da bolinha de um slot de Consequência (Leve / Moderada / Severa).
   * NUNCA apaga o texto salvo ao desmarcar (Parte II, seção 9.1).
   */
  static async #onToggleConsequence(event, target) {
    if (!this.isEditable) return;
    const slotId = target.dataset.slot;
    if (!CONSEQUENCE_SLOTS.includes(slotId)) return;

    const current = Boolean(this.document.system.wounds?.[slotId]?.occupied);
    const next = !current;
    if (next) {
      this.#focusConsequenceSlot = slotId;
    }
    await this.document.update({ [`system.wounds.${slotId}.occupied`]: next });
  }

  /**
   * Limpeza explícita da descrição de uma Consequência (exige confirmação quando há texto).
   */
  static async #onClearConsequenceDescription(event, target) {
    if (!this.isEditable) return;
    const slotId = target.dataset.slot;
    if (!CONSEQUENCE_SLOTS.includes(slotId)) return;

    const existing = String(this.document.system.wounds?.[slotId]?.description ?? "");
    if (!existing.trim()) return;

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: game.i18n.localize("ECHOES.Consequences.clearTitle") },
      content: `<p>${game.i18n.format("ECHOES.Consequences.clearConfirm", {
        slot: game.i18n.localize(`ECHOES.Consequences.${slotId}`)
      })}</p>`,
      rejectClose: false
    });
    if (!confirmed) return;

    await this.document.update({ [`system.wounds.${slotId}.description`]: "" });
  }

  static async #onOpenDetermination() {
    if (!this.isEditable || this.document.limited) return;
    await openDeterminationDialog(this.document);
  }

  static async #onRecoverConsequence(event, target) {
    if (!this.isEditable) return;
    const slotId = target.dataset.slot;
    if (!CONSEQUENCE_SLOTS.includes(slotId)) return;
    const slot = this.document.system.wounds?.[slotId];
    if (!slot?.occupied) return;

    const update = buildRecoverSlotUpdate(slotId, slot);
    await this.document.update(update);
  }

  static async #onRecoverAllConsequences() {
    if (!this.isEditable) return;
    const occupiedSlots = CONSEQUENCE_SLOTS.filter((id) => this.document.system.wounds?.[id]?.occupied);
    if (occupiedSlots.length === 0) return;

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: game.i18n.localize("ECHOES.PhaseD.recoverAllTitle") },
      content: `<p>${game.i18n.format("ECHOES.PhaseD.recoverAllConfirm", {
        name: foundry.utils.escapeHTML(this.document.name),
        count: occupiedSlots.length
      })}</p>`,
      rejectClose: false
    });
    if (!confirmed) return;

    const merged = {};
    for (const slotId of occupiedSlots) {
      Object.assign(merged, buildRecoverSlotUpdate(slotId, this.document.system.wounds?.[slotId]));
    }
    await this.document.update(merged);
  }

  static async #onOpenDeathSave() {
    if (this.document.limited) return;
    await rollDeathSaveToChat(this.document);
  }

  static async #onSetActorStatus(event, target) {
    if (!game.user.isGM || this.document.limited) return;
    const nextStatus = target.dataset.status;
    if (!nextStatus) return;
    const menu = target.closest("details");
    if (menu) menu.open = false;
    await setActorStatus(this.document, nextStatus);
  }

  static async #onToggleDowned() {
    if (!game.user.isGM || this.document.limited) return;
    await toggleActorDowned(this.document);
  }

  static async #onResolveCriticalInjury(event, target) {
    if (!game.user.isGM) return;
    const injuryId = target.dataset.injuryId;
    if (!injuryId) return;
    await openResolveCriticalInjuryDialog(this.document, injuryId);
  }

  static #onToggleGiftExpand(event, target) {
    const giftId = target.dataset.itemId;
    if (!giftId) return;
    if (this.#expandedGifts.has(giftId)) {
      this.#expandedGifts.delete(giftId);
    } else {
      this.#expandedGifts.add(giftId);
    }
    this.render({ parts: ["gifts"] });
  }

  static #onToggleManifestationExpand(event, target) {
    const manId = target.dataset.itemId;
    if (!manId) return;
    if (this.#expandedManifestations.has(manId)) {
      this.#expandedManifestations.delete(manId);
    } else {
      this.#expandedManifestations.add(manId);
    }
    this.render({ parts: ["gifts"] });
  }

  static async #onOpenEffectPicker(event, target) {
    if (!this.isEditable) return;
    const item = this.document.items.get(target.dataset.itemId);
    if (!item || item.type !== "manifestation") return;
    await openEffectPickerDialog(item);
  }

  static async #onRemoveEffectInstance(event, target) {
    if (!this.isEditable) return;
    const item = this.document.items.get(target.dataset.itemId);
    const instanceId = target.dataset.instanceId;
    if (!item || item.type !== "manifestation" || !instanceId) return;

    const current = Array.isArray(item.system.effectInstances)
      ? foundry.utils.deepClone(item.system.effectInstances)
      : [];
    const found = current.find((inst) => inst.id === instanceId);
    if (!found) return;

    const def = getEffectDefinition(found.type);
    const label = found.type === "custom"
      ? (found.customName || game.i18n.localize("ECHOES.Effects.customLabel"))
      : (def?.label ?? found.type);

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: game.i18n.localize("ECHOES.Effects.removeEffectTitle") },
      content: `<p>${game.i18n.format("ECHOES.Effects.removeEffectConfirm", { name: foundry.utils.escapeHTML(label) })}</p>`,
      rejectClose: false
    });
    if (!confirmed) return;

    await item.update({ "system.effectInstances": current.filter((inst) => inst.id !== instanceId) });
  }

  static async #onUseManifestation(event, target) {
    if (this.document.limited) return;
    const item = this.document.items.get(target.dataset.itemId);
    if (!item || item.type !== "manifestation") return;
    try {
      await triggerManifestationUse(this.document, item);
    } catch (err) {
      console.error("Echoes | Erro ao acionar Manifestação:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onResetManifestationUses(event, target) {
    if (!this.isEditable) return;
    const item = this.document.items.get(target.dataset.itemId);
    if (!item || item.type !== "manifestation") return;
    const max = item.system.usesPerScene;
    if (max === null || max === undefined || max <= 0) return;
    await item.update({ "system.usesRemaining": max });
  }

  static async #onCreateItem(event, target) {
    if (!this.isEditable) return;
    const type = target.dataset.type;
    if (!type) return;

    const typeLabel = game.i18n.localize(`TYPES.Item.${type}`);
    const itemData = {
      name: game.i18n.format("ECHOES.Common.newItemName", { type: typeLabel }),
      type,
      system: {}
    };

    if (type === "manifestation" && target.dataset.giftId) {
      itemData.system.giftId = target.dataset.giftId;
      this.#expandedGifts.add(target.dataset.giftId);
    }

    const created = await this.document.createEmbeddedDocuments("Item", [itemData]);
    const newItem = created[0];
    if (type === "gift" && newItem) {
      this.#expandedGifts.add(newItem.id);
      this.render({ parts: ["gifts"] });
    }
    if (newItem && type !== "gift") {
      newItem.sheet.render({ force: true });
    }
  }

  static #onOpenCompendiumPack(event, target) {
    const packId = target.dataset.pack;
    if (!packId) return;
    const pack = game.packs.get(packId);
    if (!pack) {
      ui.notifications.warn(game.i18n.format("ECHOES.PhaseH.packNotFound", { pack: packId }));
      return;
    }
    pack.render({ force: true });
  }

  static #onEditItem(event, target) {
    const itemId = target.dataset.itemId;
    const item = this.document.items.get(itemId);
    if (item) {
      item.sheet.render({ force: true });
    }
  }

  static async #onDuplicateItem(event, target) {
    if (!this.isEditable) return;
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;

    const cloneData = item.toObject();
    delete cloneData._id;
    cloneData.name = `${item.name} (${game.i18n.localize("ECHOES.Common.copySuffix")})`;
    const created = await this.document.createEmbeddedDocuments("Item", [cloneData]);
    const newItem = created[0];

    if (item.type === "gift" && newItem) {
      const linked = this.document.items.filter(
        (m) => m.type === "manifestation" && m.system.giftId === item.id
      );
      if (linked.length > 0) {
        const clonedMans = linked.map((m) => {
          const mObj = m.toObject();
          delete mObj._id;
          mObj.system.giftId = newItem.id;
          return mObj;
        });
        await this.document.createEmbeddedDocuments("Item", clonedMans);
      }
      this.#expandedGifts.add(newItem.id);
    }
  }

  static async #onStepItemQty(event, target) {
    if (!this.isEditable) return;
    const item = this.document.items.get(target.dataset.itemId);
    const delta = Number(target.dataset.delta) || 0;
    if (!item || delta === 0) return;
    const current = Number(item.system.quantity) || 0;
    const next = Math.max(0, current + delta);
    if (next !== current) {
      await item.update({ "system.quantity": next });
    }
  }

  static async #onAttackWeapon(event, target) {
    if (this.document.limited) return;
    const weapon = this.document.items.get(target.dataset.itemId);
    if (!weapon) return;
    try {
      await openAttackDialog(this.document, weapon);
    } catch (err) {
      console.error("Echoes | Erro ao abrir ataque:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onRollDamage(event, target) {
    if (this.document.limited) return;
    const weapon = this.document.items.get(target.dataset.itemId);
    if (!weapon) return;
    try {
      await openManualDamageDialog(this.document, weapon);
    } catch (err) {
      console.error("Echoes | Erro ao rolar dano manual:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onDeleteItem(event, target) {
    if (!this.isEditable) return;
    const itemId = target.dataset.itemId;
    const item = this.document.items.get(itemId);
    if (!item) return;

    if (item.type === "gift") {
      const linked = this.document.items.filter(
        (m) => m.type === "manifestation" && m.system.giftId === item.id
      );

      if (linked.length > 0) {
        const choice = await foundry.applications.api.DialogV2.wait({
          window: { title: game.i18n.localize("ECHOES.Dialogs.deleteGiftTitle") },
          content: `<p>${game.i18n.format("ECHOES.Dialogs.deleteGiftMessage", {
            name: item.name,
            count: linked.length
          })}</p>`,
          buttons: [
            {
              action: "deleteAll",
              label: game.i18n.localize("ECHOES.Dialogs.deleteGiftWithManifestations"),
              default: true
            },
            {
              action: "unlink",
              label: game.i18n.localize("ECHOES.Dialogs.deleteGiftKeepManifestations")
            },
            {
              action: "cancel",
              label: game.i18n.localize("ECHOES.Common.cancel")
            }
          ]
        });

        if (!choice || choice === "cancel") return;
        if (choice === "deleteAll") {
          await this.document.deleteEmbeddedDocuments("Item", [item.id, ...linked.map((m) => m.id)]);
          return;
        }
        if (choice === "unlink") {
          await this.document.updateEmbeddedDocuments(
            "Item",
            linked.map((m) => ({ _id: m.id, "system.giftId": "" }))
          );
        }
      }
    }

    await this.document.deleteEmbeddedDocuments("Item", [item.id]);
  }

  static async #onToggleItemActive(event, target) {
    if (!this.isEditable) return;
    const itemId = target.dataset.itemId;
    const field = target.dataset.field || "system.active";
    const item = this.document.items.get(itemId);
    if (!item) return;
    const current = Boolean(foundry.utils.getProperty(item, field));
    await item.update({ [field]: !current });
  }
}
