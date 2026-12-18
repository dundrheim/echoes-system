import { ECHOES_CONFIG } from "../config.mjs";
import {
  CONSEQUENCE_SLOTS,
  DAMAGE_TYPES,
  INJURY_ZONES,
  NPC_CAPACITY_ACTIVATIONS,
  NPC_SIZES,
  RULES,
  SEQUELA_AFFECTED_ATTRIBUTES
} from "../constants.mjs";
import {
  doesAttackModeUseAmmo,
  findCompatibleAmmoItems,
  getWeaponAmmoConfig,
  resolveActorWeaponAmmoManifestations,
  resolveEffectiveReloadActionCost
} from "../services/ammunition.mjs";
import {
  buildSupernaturalAttackWeapon,
  collectActorSupernaturalAttackProjections,
  resolveSupernaturalAttackSource
} from "../services/attack-modes.mjs";
import { calculateGiftPmSummary, clampNumber, resolveActorLucidity } from "../services/calculations.mjs";
import { computeWeaponPreview } from "../services/combat.mjs";
import {
  buildRecoverSlotUpdate,
  openResolveCriticalInjuryDialog
} from "../services/consequences.mjs";
import {
  buildActorStatusView,
  rollDeathSaveToChat,
  setActorStatus,
  toggleActorDowned
} from "../services/death-saves.mjs";
import { findSupernaturalAttackInstance } from "../services/gifts.mjs";
import { openLegacyHpMigrationWizard } from "../services/migrations.mjs";
import { rollActorInitiative } from "../services/rolls.mjs";
import {
  findCombatantForActor,
  getActiveEchoesCombat,
  getCombatantResourceState,
  normalizeCombatResources,
  performRecoverGuardAction,
  resolveActorMainActionsTotal,
  updateCombatantResources
} from "../services/tactics.mjs";
import {
  applyLucidityLossFromSheet,
  configureLucidity,
  expireActorMentalScene,
  openAttackDialog,
  openManualAfflictionDialog,
  activateVirtueFromSheet,
  openManualDamageDialog,
  openNpcCheckDialog,
  openReloadWeaponDialog,
  prepareMentalHealthContext,
  promptZeroLucidityCollapse
} from "../ui/dialogs.mjs";
import { openEffectPickerDialog } from "../ui/effect-picker.mjs";
import {
  buildLrSubthresholdPills,
  deleteManualAffinity,
  editNaturalProtection,
  filterHealthRegion,
  getSelectedHealthRegion,
  prepareHealthPanel,
  prepareProtectionsTabData,
  setInventoryArmorEquipped,
  toggleProtection,
  saveManualAffinity,
  toggleUnbreakableGuard
} from "../ui/health.mjs";
import { DAMAGE_TYPE_BY_CODE, LUCIDE_SVG_PATHS } from "../ui/lucide-icons.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

const NPC_TABS = Object.freeze(["main", "gifts", "protections", "inventory", "description"]);

const TRAIT_ICON_CHOICES = Object.freeze([
  "shield",
  "zap",
  "flame",
  "skull",
  "brain",
  "ghost",
  "swords",
  "activity",
  "heart-pulse",
  "shield-check"
]);

/**
 * Ficha de NPC / Criatura (Actor.type === "npc") em ActorSheetV2 (Foundry VTT v14 — v3.1).
 * Reproduz a estrutura operacional do Bestiário com 5 abas e valores diretos editáveis pelo GM.
 */
export class EchoesNpcSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  #focusConsequenceSlot = null;
  #expandedGifts = new Set();
  #selectedSequelaId = null;
  #editingBonusCheckIndex = null;
  #gmConfigOpen = false;

  /** @type {{open:boolean, editingId:string|null, name:string, kind:string, value:number, nature:string, origin:string, damageTags:string[]}} */
  #affinityForm = {
    open: false,
    editingId: null,
    name: "",
    kind: "protection",
    value: 2,
    nature: "physical",
    origin: "natural",
    damageTags: ["BA"]
  };

  /** @override */
  tabGroups = {
    primary: "main"
  };

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["echoes-sheet", "echoes-npc-sheet"],
    position: {
      width: 720,
      height: 780
    },
    window: {
      resizable: true
    },
    form: {
      submitOnChange: true,
      closeOnSubmit: false
    },
    actions: {
      switchNpcTab: EchoesNpcSheet.#onSwitchNpcTab,
      toggleGmConfig: EchoesNpcSheet.#onToggleGmConfig,
      selectSequela: EchoesNpcSheet.#onSelectSequela,
      editImage: EchoesNpcSheet.#onEditImage,
      rollInitiative: EchoesNpcSheet.#onRollInitiative,
      rollGenericCheck: EchoesNpcSheet.#onRollGenericCheck,
      rollBonusCheck: EchoesNpcSheet.#onRollBonusCheck,
      toggleResource: EchoesNpcSheet.#onToggleResource,
      setHp: EchoesNpcSheet.#onSetHp,
      stepHp: EchoesNpcSheet.#onStepHp,
      recoverAllHp: EchoesNpcSheet.#onRecoverAllHp,
      configureLucidity,
      applyLucidityLoss: applyLucidityLossFromSheet,
      setLucidity: EchoesNpcSheet.#onSetLucidity,
      stepLucidity: EchoesNpcSheet.#onStepLucidity,
      rollAfflictionManual: openManualAfflictionDialog,
      activateVirtue: activateVirtueFromSheet,
      expireMentalScene: expireActorMentalScene,
      filterHealthRegion,
      editNaturalProtection,
      toggleProtection,
      toggleUnbreakableGuard,
      openAffinityForm: EchoesNpcSheet.#onOpenAffinityForm,
      cancelAffinityForm: EchoesNpcSheet.#onCancelAffinityForm,
      toggleAffinityFormTag: EchoesNpcSheet.#onToggleAffinityFormTag,
      saveManualAffinity: EchoesNpcSheet.#onSaveManualAffinity,
      editManualAffinity: EchoesNpcSheet.#onEditManualAffinity,
      deleteManualAffinity: EchoesNpcSheet.#onDeleteManualAffinity,
      toggleGuard: EchoesNpcSheet.#onToggleGuard,
      addSequela: EchoesNpcSheet.#onAddSequela,
      recoverSequela: EchoesNpcSheet.#onRecoverSequela,
      deleteSequela: EchoesNpcSheet.#onDeleteSequela,
      openMigrationWizard: EchoesNpcSheet.#onOpenMigrationWizard,
      toggleConsequence: EchoesNpcSheet.#onToggleConsequence,
      clearConsequenceDescription: EchoesNpcSheet.#onClearConsequenceDescription,
      recoverConsequence: EchoesNpcSheet.#onRecoverConsequence,
      recoverAllConsequences: EchoesNpcSheet.#onRecoverAllConsequences,
      openDeathSave: EchoesNpcSheet.#onOpenDeathSave,
      setActorStatus: EchoesNpcSheet.#onSetActorStatus,
      toggleDowned: EchoesNpcSheet.#onToggleDowned,
      resolveCriticalInjury: EchoesNpcSheet.#onResolveCriticalInjury,
      addBonusCheck: EchoesNpcSheet.#onAddBonusCheck,
      editBonusCheck: EchoesNpcSheet.#onEditBonusCheck,
      saveBonusCheck: EchoesNpcSheet.#onSaveBonusCheck,
      cancelBonusCheck: EchoesNpcSheet.#onCancelBonusCheck,
      removeBonusCheck: EchoesNpcSheet.#onRemoveBonusCheck,
      toggleGiftExpand: EchoesNpcSheet.#onToggleGiftExpand,
      toggleItemActive: EchoesNpcSheet.#onToggleItemActive,
      createManifestation: EchoesNpcSheet.#onCreateManifestation,
      openEffectPicker: EchoesNpcSheet.#onOpenEffectPicker,
      openManifestationLibrary: EchoesNpcSheet.#onOpenManifestationLibrary,
      addSpecialCapacity: EchoesNpcSheet.#onAddSpecialCapacity,
      editSpecialCapacity: EchoesNpcSheet.#onEditSpecialCapacity,
      deleteSpecialCapacity: EchoesNpcSheet.#onDeleteSpecialCapacity,
      addTrait: EchoesNpcSheet.#onAddTrait,
      editTrait: EchoesNpcSheet.#onEditTrait,
      deleteTrait: EchoesNpcSheet.#onDeleteTrait,
      createItem: EchoesNpcSheet.#onCreateItem,
      editItem: EchoesNpcSheet.#onEditItem,
      duplicateItem: EchoesNpcSheet.#onDuplicateItem,
      deleteItem: EchoesNpcSheet.#onDeleteItem,
      toggleArmorEquip: EchoesNpcSheet.#onToggleArmorEquip,
      attackWeapon: EchoesNpcSheet.#onAttackWeapon,
      attackSupernaturalProjection: EchoesNpcSheet.#onAttackSupernaturalProjection,
      reloadWeapon: EchoesNpcSheet.#onReloadWeapon,
      rollDamage: EchoesNpcSheet.#onRollDamage
    }
  };

  /** @override */
  static PARTS = {
    sheet: {
      template: "systems/echoes/templates/actor/npc.hbs",
      scrollable: [".echoes-npc-body"]
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const system = actor.system;
    const isLimited = Boolean(actor.limited);
    const isGM = Boolean(game.user.isGM);

    context.actor = actor;
    context.system = system;
    context.config = ECHOES_CONFIG;
    context.isEditable = this.isEditable;
    context.isGM = isGM;
    context.isLimited = isLimited;
    context.isCharacterSheet = false;

    const rawSize = String(system.npc?.size ?? "medium");
    const sizeLabel = rawSize && ECHOES_CONFIG.npcSizes[rawSize]
      ? game.i18n.localize(ECHOES_CONFIG.npcSizes[rawSize])
      : "";
    const subtitleParts = [
      String(system.npc?.classification ?? "").trim(),
      String(system.npc?.creatureType ?? "").trim(),
      sizeLabel
    ].filter(Boolean);
    context.npcSubtitle = subtitleParts.join(" · ");

    context.categoryOptions = Object.entries(ECHOES_CONFIG.npcCategories).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));
    context.sizeOptions = NPC_SIZES.map((value) => ({
      value,
      label: game.i18n.localize(`ECHOES.NpcSizes.${value}`)
    }));
    context.selectedCategoryLabel = game.i18n.localize(
      ECHOES_CONFIG.npcCategories[system.npc?.category] ?? "ECHOES.NpcCategories.extra"
    );

    if (isLimited) {
      context.lucidity = null;
      context.mentalHealth = null;
      context.healthPanel = null;
      context.protectionsTab = null;
      context.lrPills = { physical: [], mental: [], hasAny: false };
      return context;
    }

    const activeTab = NPC_TABS.includes(this.tabGroups?.primary) ? this.tabGroups.primary : "main";
    context.activeTab = activeTab;
    context.gmConfigOpen = this.#gmConfigOpen;
    context.npcTabs = [
      { id: "main", label: game.i18n.localize("ECHOES.Npc.tabMain"), active: activeTab === "main" },
      { id: "gifts", label: game.i18n.localize("ECHOES.Npc.tabGifts"), active: activeTab === "gifts" },
      { id: "protections", label: game.i18n.localize("ECHOES.Npc.tabProtections"), active: activeTab === "protections" },
      { id: "inventory", label: game.i18n.localize("ECHOES.Npc.tabInventory"), active: activeTab === "inventory" },
      { id: "description", label: game.i18n.localize("ECHOES.Npc.tabDescription"), active: activeTab === "description" }
    ];

    context.lucidity = resolveActorLucidity(actor);
    context.mentalHealth = prepareMentalHealthContext(actor);
    context.healthPanel = prepareHealthPanel(actor);
    context.protectionsTab = prepareProtectionsTabData(actor, {
      isGM,
      isEditable: this.isEditable,
      affinityForm: this.#affinityForm
    });
    context.lrPills = buildLrSubthresholdPills(actor);
    context.unbreakableGuard = Boolean(context.healthPanel?.unbreakableGuard);

    context.isExtra = system.npc.category === "extra";
    context.derived = system.derived ?? {
      lr: {
        physical: Number(system.thresholds?.physical?.lr ?? system.thresholds?.physical?.major ?? RULES.resistanceThresholdBase),
        mental: Number(system.thresholds?.mental?.lr ?? system.thresholds?.mental?.major ?? RULES.resistanceThresholdBase)
      },
      debilitating: {
        physical: Number(system.thresholds?.physical?.lr ?? system.thresholds?.physical?.major ?? RULES.resistanceThresholdBase) * RULES.debilitatingMultiplier,
        mental: Number(system.thresholds?.mental?.lr ?? system.thresholds?.mental?.major ?? RULES.resistanceThresholdBase) * RULES.debilitatingMultiplier
      },
      supernaturalResilience: Boolean(system.npc?.supernaturalResilience)
    };

    const initBonus = Math.trunc(Number(system.initiativeBonus) || 0);
    context.initiativeSigned = initBonus >= 0 ? `+${initBonus}` : `${initBonus}`;

    const genericBonus = Math.trunc(Number(system.npc?.genericCheckBonus) || 0);
    context.genericCheckSigned = genericBonus >= 0 ? `+${genericBonus}` : `${genericBonus}`;

    context.resistanceOptions = CONSEQUENCE_SLOTS.map((value) => ({
      value,
      label: game.i18n.localize(`ECHOES.Consequences.${value}`)
    }));

    // Vitalidade
    const hpDerived = system.derived?.hp ?? {
      base: Math.max(0, Math.trunc(Number(system.hp?.base ?? RULES.npcHpBaseDefault))),
      giftBonus: 0,
      modifier: Number(system.hp?.modifier) || 0,
      max: Math.max(0, Math.trunc(Number(system.hp?.base ?? RULES.npcHpBaseDefault))),
      value: Math.max(0, Math.trunc(Number(system.hp?.value ?? RULES.npcHpBaseDefault)))
    };
    const hpMax = Math.max(0, Math.trunc(Number(hpDerived.max) || 0));
    const hpValue = clampNumber(Math.trunc(Number(hpDerived.value) || 0), 0, hpMax);
    const npcBreakdownTooltip = game.i18n.format("ECHOES.V1.hpBreakdownTooltip", {
      value: hpValue,
      max: hpMax,
      base: hpDerived.base,
      gift: Number(hpDerived.giftBonus) || 0
    });
    const npcStepTooltip = isGM
      ? game.i18n.localize("ECHOES.V1.hpStepGmTooltip")
      : game.i18n.localize("ECHOES.V1.hpStepPlayerTooltip");
    context.hpSummary = {
      ...hpDerived,
      value: hpValue,
      max: hpMax,
      canRecover: hpValue < hpMax,
      hasBaseDiff: hpDerived.base !== hpMax || (Number(hpDerived.giftBonus) || 0) > 0,
      hasGmBonus: false,
      gmBonusSigned: "+0",
      breakdownTooltip: npcBreakdownTooltip,
      stepTooltip: npcStepTooltip,
      pct: hpMax > 0 ? Math.round((hpValue / hpMax) * 100) : 0
    };
    context.showHpHearts = hpMax > 0 && hpMax <= 30;
    context.hpHearts = context.showHpHearts
      ? Array.from({ length: hpMax }, (_, i) => ({
          index: i + 1,
          filled: i < hpValue
        }))
      : [];

    // Lucidez segmentada
    const lucMax = Math.max(0, Math.trunc(Number(context.lucidity?.max ?? 0)));
    const lucVal = clampNumber(Math.trunc(Number(context.lucidity?.value ?? 0)), 0, lucMax);
    context.showLuciditySegments = Boolean(context.lucidity && lucMax > 0 && lucMax <= 20);
    context.luciditySegments = context.showLuciditySegments
      ? Array.from({ length: lucMax }, (_, i) => ({
          index: i + 1,
          filled: i < lucVal
        }))
      : [];
    context.lucidityPct = context.lucidity && lucMax > 0
      ? Math.round((lucVal / lucMax) * 100)
      : 0;
    const mh = context.mentalHealth ?? {};
    context.lucidityStatusText = mh.affliction
      ? `${game.i18n.localize("ECHOES.Health.afflicted")} · ${mh.affliction.name}`
      : mh.virtue
        ? game.i18n.localize("ECHOES.Health.virtue")
        : mh.collapsed
          ? game.i18n.localize("ECHOES.Health.collapsed")
          : "";
    context.lucidityStatusClass = mh.virtue ? "is-good" : "is-alert";

    context.guardHigh = system.guard?.high !== false;
    context.needsHpMigration = Boolean(system.migration?.needsHpMigration);

    // Sequelas & Saúde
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
        zone: seq.zone ?? "",
        source: seq.source ?? "",
        penaltyMax: Number(seq.penaltyMax) || RULES.sequelaMaxPenalty,
        selected: this.#selectedSequelaId === seq.id
      };
    });
    context.selectedSequela = context.sequelaList.find((s) => s.selected) ?? null;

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

    // Ataques (armas + projeções sobrenaturais)
    const activeCombat = getActiveEchoesCombat();
    const activeCombatant = activeCombat ? findCombatantForActor(activeCombat, actor) : null;
    const inCombat = Boolean(activeCombat?.started && activeCombatant);
    const combatResources = activeCombatant ? getCombatantResourceState(activeCombatant) : null;
    context.displayCombatResources = combatResources ?? normalizeCombatResources({
      ...system.combatResources,
      mainTotal: resolveActorMainActionsTotal(actor, system.combatResources?.mainTotal)
    });
    const allItems = Array.from(actor.items);

    context.attacks = allItems
      .filter((i) => i.type === "weapon")
      .map((weapon) => this.#buildWeaponRow(actor, weapon, { inCombat, combatResources }));

    context.supernaturalProjections = collectActorSupernaturalAttackProjections(actor).map((proj) => {
      const vw = proj.virtualWeapon;
      const preview = computeWeaponPreview(actor, vw);
      const modeTags = Array.isArray(vw.system?.attackModes)
        ? [...new Set(vw.system.attackModes.flatMap((m) => Array.isArray(m?.damageTags) ? m.damageTags : []))]
        : [];
      const damageTagBadges = modeTags
        .filter((code) => DAMAGE_TYPE_BY_CODE[code])
        .map((code) => ({
          code,
          label: game.i18n.localize(`ECHOES.AttackModes.tags.${code}`),
          color: DAMAGE_TYPE_BY_CODE[code].color
        }));
      const dmgType = preview.damageType === "mental" ? "mental" : "physical";
      const atkBonus = Math.trunc(Number(preview.attackTotal) || 0);
      return {
        manifestationId: proj.manifestationId,
        effectId: proj.effectId,
        name: vw.name,
        damageFormula: preview.damageFormula,
        lethality: preview.lethality,
        natureLabel: game.i18n.localize(`ECHOES.DamageTypes.${dmgType}`),
        rangeLabel: game.i18n.localize(`ECHOES.Ranges.${vw.system?.range ?? "short"}`),
        attackSigned: atkBonus >= 0 ? `+${atkBonus}` : `${atkBonus}`,
        damageTagBadges
      };
    });

    context.hasAnyAttacks = context.attacks.length > 0 || context.supernaturalProjections.length > 0;

    // Capacidades especiais & Traços (Bestiário v3.1)
    context.specialCapacities = (Array.isArray(system.npc?.specialCapacities) ? system.npc.specialCapacities : [])
      .map((cap) => ({
        id: cap.id,
        name: cap.name || "—",
        activation: NPC_CAPACITY_ACTIVATIONS.includes(cap.activation) ? cap.activation : "active",
        activationLabel: game.i18n.localize(
          `ECHOES.NpcActivations.${NPC_CAPACITY_ACTIVATIONS.includes(cap.activation) ? cap.activation : "active"}`
        ),
        description: cap.description ?? ""
      }));

    context.traits = (Array.isArray(system.npc?.traits) ? system.npc.traits : [])
      .map((tr) => {
        const iconName = LUCIDE_SVG_PATHS[tr.icon] ? tr.icon : "shield";
        const kind = tr.kind === "active" ? "active" : "passive";
        return {
          id: tr.id,
          name: tr.name || "—",
          icon: iconName,
          kind,
          kindLabel: game.i18n.localize(`ECHOES.NpcActivations.${kind}`),
          description: tr.description ?? ""
        };
      });

    // Inventário agrupado
    context.armors = allItems.filter((i) => i.type === "armor");
    context.gear = allItems.filter((i) => i.type === "gear").map((g) => ({
      item: g,
      id: g.id,
      name: g.name,
      img: g.img,
      quantity: Math.max(0, Math.trunc(Number(g.system?.quantity ?? 0))),
      isAmmo: Boolean(g.system?.ammo?.isAmmo),
      ammoCategoryLabel: g.system?.ammo?.category
        ? game.i18n.localize(`ECHOES.Ammo.categories.${g.system.ammo.category}`)
        : ""
    }));
    context.gifts = allItems.filter((i) => i.type === "gift");
    context.manifestations = allItems.filter((i) => i.type === "manifestation");
    context.otherItems = allItems.filter((i) => !["weapon", "gift"].includes(i.type));

    const giftIds = new Set(context.gifts.map((g) => g.id));
    const buildManifestationView = (man) => {
      const actRaw = String(man.system?.dimensions?.activation ?? "passive");
      const actKey = ECHOES_CONFIG.manifestationActivations?.[actRaw];
      return {
        id: man.id,
        name: man.name,
        active: man.system?.active !== false,
        pmCost: Number(man.system?.pmCost ?? 0),
        activation: actRaw,
        activationLabel: actKey ? game.i18n.localize(actKey) : actRaw,
        isPassive: actRaw === "passive",
        effectCount: Array.isArray(man.system?.effectInstances) ? man.system.effectInstances.length : 0
      };
    };

    context.giftCards = context.gifts.map((gift) => {
      const linked = context.manifestations.filter((m) => m.system?.giftId === gift.id);
      const pm = calculateGiftPmSummary(gift.system?.degree ?? 1, linked);
      const originKey = gift.system?.origin ?? "innate";
      return {
        id: gift.id,
        name: gift.name,
        active: gift.system?.active !== false,
        degree: Number(gift.system?.degree ?? 1),
        originLabel: game.i18n.localize(`ECHOES.GiftOrigins.${originKey}`),
        expanded: this.#expandedGifts.has(gift.id),
        pm,
        manifestations: linked.map(buildManifestationView)
      };
    });

    context.independentManifestations = context.manifestations
      .filter((m) => !m.system?.giftId || !giftIds.has(m.system.giftId))
      .map(buildManifestationView);

    context.bonusChecksList = (Array.isArray(system.bonusChecks) ? system.bonusChecks : []).map((check, idx) => {
      const b = Math.trunc(Number(check?.bonus) || 0);
      return {
        index: idx,
        id: check?.id || `check-${idx + 1}`,
        label: check?.label ?? "",
        bonus: b,
        signedBonus: b >= 0 ? `+${b}` : `${b}`,
        isEditing: this.#editingBonusCheckIndex === idx
      };
    });

    return context;
  }

  #buildWeaponRow(actor, weapon, { inCombat, combatResources }) {
    const preview = computeWeaponPreview(actor, weapon);
    const ammoMods = resolveActorWeaponAmmoManifestations(actor, weapon);
    const ammoCfg = getWeaponAmmoConfig(weapon, { capBonus: ammoMods.capBonus });
    const modeTags = Array.isArray(weapon.system?.attackModes)
      ? [...new Set(weapon.system.attackModes.flatMap((m) => Array.isArray(m?.damageTags) ? m.damageTags : []))]
      : [];
    const snapshotTags = Array.isArray(ammoCfg.loadedSnapshot?.damageTags) ? ammoCfg.loadedSnapshot.damageTags : [];
    const combinedTags = [...new Set([...modeTags, ...snapshotTags])];
    const damageTagBadges = combinedTags
      .filter((code) => DAMAGE_TYPE_BY_CODE[code])
      .map((code) => ({
        code,
        label: game.i18n.localize(`ECHOES.AttackModes.tags.${code}`),
        color: DAMAGE_TYPE_BY_CODE[code].color
      }));
    const supAuth = resolveSupernaturalAttackSource(actor, weapon);

    let ammoDisplay = { usesAmmo: false };
    if (ammoCfg.usesAmmo) {
      const compatible = findCompatibleAmmoItems(actor, weapon);
      const hasManifested = (ammoMods.manifestedOptions ?? []).length > 0;
      const actionCost = resolveEffectiveReloadActionCost(ammoMods, combatResources);
      const actionCostLabel = game.i18n.localize(`ECHOES.Ammo.actionCosts.${actionCost}`);
      const actionUnavailable = inCombat && (
        (actionCost === "action" && Boolean(combatResources?.mainActionUsed))
        || (actionCost === "movement" && Boolean(combatResources?.movementUsed))
      );
      const canReload = Boolean(this.isEditable && ammoCfg.effectiveMax > 0 && (game.user.isGM || compatible.length > 0 || hasManifested) && !actionUnavailable);
      let reloadTooltip = game.i18n.format("ECHOES.Ammo.reloadTooltip", { cost: actionCostLabel });
      if (!game.user.isGM && compatible.length === 0 && !hasManifested) {
        reloadTooltip = game.i18n.localize("ECHOES.Ammo.reloadDisabledNoAmmo");
      } else if (actionUnavailable) {
        reloadTooltip = game.i18n.format("ECHOES.Ammo.reloadDisabledActionUsed", { cost: actionCostLabel });
      }
      const hasNonAmmoMode = Array.isArray(weapon.system?.attackModes)
        && weapon.system.attackModes.some((m) => !doesAttackModeUseAmmo(weapon, m));
      const canAttack = ammoCfg.current > 0 || hasNonAmmoMode;
      ammoDisplay = {
        usesAmmo: true,
        current: ammoCfg.current,
        max: ammoCfg.effectiveMax,
        isEmpty: ammoCfg.current <= 0,
        showSlots: ammoCfg.effectiveMax > 0,
        slots: ammoCfg.effectiveMax > 0
          ? Array.from({ length: ammoCfg.effectiveMax }, (_, idx) => ({
              index: idx + 1,
              filled: idx < ammoCfg.current
            }))
          : [],
        pct: ammoCfg.effectiveMax > 0 ? Math.min(100, Math.round((ammoCfg.current / ammoCfg.effectiveMax) * 100)) : 0,
        canReload,
        reloadTooltip,
        canAttack,
        attackLabel: game.i18n.localize("ECHOES.Inventory.fire"),
        attackTooltip: canAttack
          ? game.i18n.localize("ECHOES.Combat.clickToAttack")
          : game.i18n.localize("ECHOES.Ammo.attackDisabledEmpty")
      };
    }

    const dmgType = weapon.system?.damageType === "mental" ? "mental" : "physical";
    const atkBonus = Math.trunc(Number(weapon.system?.attackBonus ?? preview.attackTotal ?? 0));
    const flatBonus = Math.trunc(Number(weapon.system?.flatDamageBonus) || 0);
    const damageText = `${weapon.system?.damageFormula ?? preview.damageFormula ?? "1d6"}${flatBonus ? (flatBonus >= 0 ? `+${flatBonus}` : `${flatBonus}`) : ""}`;

    return {
      item: weapon,
      id: weapon.id,
      name: weapon.name,
      img: weapon.img,
      system: weapon.system,
      natureLabel: game.i18n.localize(`ECHOES.DamageTypes.${dmgType}`),
      rangeLabel: game.i18n.localize(`ECHOES.Ranges.${weapon.system?.range ?? "immediate"}`),
      damageText,
      lethality: weapon.system?.lethality ?? preview.lethality ?? RULES.defaultLethality,
      attackSigned: atkBonus >= 0 ? `+${atkBonus}` : `${atkBonus}`,
      damageTagBadges,
      ammoDisplay,
      isUnauthorizedSupernatural: !supAuth.authorized
    };
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);

    if (this.#focusConsequenceSlot) {
      const slotToFocus = this.#focusConsequenceSlot;
      this.#focusConsequenceSlot = null;
      const input = this.element.querySelector(`[data-testid="consequence-desc-${slotToFocus}"]`);
      if (input && !input.disabled) input.focus();
    }

    for (const row of this.element.querySelectorAll(".draggable[data-item-id]")) {
      row.addEventListener("dragstart", (event) => {
        const item = this.document.items.get(row.dataset.itemId);
        if (!item) return;
        event.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
      });
    }

    if (this.isEditable) {
      this.#bindItemDropHandlers();
      for (const input of this.element.querySelectorAll("[data-sequela-id][data-sequela-field]")) {
        input.addEventListener("change", this.#onSequelaFieldChange.bind(this));
      }

      for (const btn of this.element.querySelectorAll('[data-action="stepHp"]')) {
        btn.addEventListener("contextmenu", this.#onStepHpMaxContextMenu.bind(this));
      }

      for (const guardBtn of this.element.querySelectorAll('[data-action="toggleGuard"]')) {
        guardBtn.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          if (!game.user?.isGM) {
            ui.notifications.warn(game.i18n.localize("ECHOES.Health.gmOnly"));
            return;
          }
          toggleUnbreakableGuard.call(this, event, guardBtn);
        });
      }

      for (const field of this.element.querySelectorAll("[data-affinity-form-field]")) {
        field.addEventListener("input", () => {
          const key = field.dataset.affinityFormField;
          if (!key) return;
          this.#affinityForm[key] = key === "value" ? (Number(field.value) || 1) : field.value;
          if (key === "kind") {
            const valEl = this.element.querySelector('[data-affinity-form-field="value"]');
            if (valEl) valEl.disabled = field.value !== "protection";
          }
        });
      }
    }
  }

  async #onStepHpMaxContextMenu(event) {
    event.preventDefault();
    if (!game.user?.isGM || !this.isEditable) return;
    const delta = Math.trunc(Number(event.currentTarget?.dataset?.delta) || 0);
    if (delta === 0) return;

    const currentBase = Math.max(RULES.hpMinMax, Math.trunc(Number(this.document.system.hp?.base ?? RULES.npcHpBaseDefault)));
    const giftBonus = Number(this.document.system.derived?.hp?.giftBonus) || 0;
    const modifier = Math.trunc(Number(this.document.system.hp?.modifier ?? 0));
    const currentMax = Math.max(RULES.hpMinMax, currentBase + giftBonus + modifier);
    if (delta < 0 && currentMax <= RULES.hpMinMax) return;

    const nextBase = Math.max(RULES.hpMinMax, currentBase + delta);
    const nextMax = Math.max(RULES.hpMinMax, nextBase + giftBonus + modifier);
    const currentVal = Math.max(0, Math.trunc(Number(this.document.system.hp?.value ?? currentMax)));
    const update = { "system.hp.base": nextBase };
    if (currentVal > nextMax) {
      update["system.hp.value"] = nextMax;
    }
    await this.document.update(update);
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
    } else if (field === "zone") {
      if (!INJURY_ZONES.includes(el.value)) return;
      target.zone = el.value;
    } else {
      target[field] = el.value;
    }
    await this.document.update({ "system.sequelas": list });
  }

  #bindItemDropHandlers() {
    const root = this.element;
    if (!root || root.dataset.echoesDropBound === "1") return;
    root.dataset.echoesDropBound = "1";

    root.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    });

    root.addEventListener("drop", async (event) => {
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
        if (!sourceItem || sourceItem.parent?.uuid === this.document.uuid) return;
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
        console.error("Echoes | Erro ao soltar Item na ficha de NPC:", err);
        ui.notifications.error(err.message);
      }
    }, true);
  }

  /** @override */
  _prepareSubmitData(event, form, formData, updateData) {
    const submitData = super._prepareSubmitData(event, form, formData, updateData);
    if (submitData.system?.bonusChecks && !Array.isArray(submitData.system.bonusChecks)) {
      submitData.system.bonusChecks = Object.values(submitData.system.bonusChecks).map((entry, idx) => ({
        id: entry.id || `check-${idx + 1}`,
        label: entry.label ?? "",
        bonus: Number(entry.bonus) || 0
      }));
    }
    return submitData;
  }

  static #onSwitchNpcTab(event, target) {
    const tabId = target?.dataset?.tab;
    if (!tabId || !NPC_TABS.includes(tabId)) return;
    this.tabGroups.primary = tabId;
    return this.render();
  }

  static #onToggleGmConfig() {
    if (!game.user?.isGM) return;
    this.#gmConfigOpen = !this.#gmConfigOpen;
    return this.render();
  }

  static #onSelectSequela(event, target) {
    const id = target?.dataset?.sequelaId;
    if (!id) return;
    this.#selectedSequelaId = this.#selectedSequelaId === id ? null : id;
    return this.render();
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

  static async #onRollInitiative() {
    try {
      await rollActorInitiative(this.document);
    } catch (err) {
      console.error("Echoes | Erro ao rolar iniciativa de NPC:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onRollGenericCheck() {
    if (this.document.limited) return;
    const bonus = Math.trunc(Number(this.document.system.npc?.genericCheckBonus) || 0);
    try {
      await openNpcCheckDialog(this.document, {
        label: game.i18n.localize("ECHOES.Npc.genericChecks"),
        bonus
      });
    } catch (err) {
      console.error("Echoes | Erro ao rolar teste genérico de NPC:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onRollBonusCheck(event, target) {
    const index = Number(target.dataset.index);
    const check = this.document.system.bonusChecks?.[index];
    if (!check) return;
    try {
      await openNpcCheckDialog(this.document, {
        label: check.label,
        bonus: check.bonus
      });
    } catch (err) {
      console.error("Echoes | Erro ao rolar teste notável de NPC:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onToggleResource(event, target) {
    if (!this.isEditable) return;
    const resource = target.dataset.resource;
    if (!["mainActionUsed", "movementUsed", "reactionUsed"].includes(resource)) return;

    const activeCombat = getActiveEchoesCombat();
    const combatant = activeCombat ? findCombatantForActor(activeCombat, this.document) : null;
    const isGM = Boolean(game.user?.isGM);

    if (combatant) {
      const cur = getCombatantResourceState(combatant);
      const next = { ...cur };
      if (resource === "mainActionUsed") {
        if (isGM || !activeCombat?.started) {
          next.mainUsed = (cur.mainUsed + 1) % (cur.mainTotal + 1);
        } else {
          next.mainUsed = cur.mainUsed < cur.mainTotal ? cur.mainUsed + 1 : cur.mainUsed;
        }
        next.mainActionUsed = next.mainUsed >= cur.mainTotal;
      } else {
        if (!isGM && activeCombat?.started && cur[resource]) return;
        next[resource] = !cur[resource];
      }
      await updateCombatantResources(combatant, next);
      return;
    }

    if (resource === "mainActionUsed") {
      const mainTotal = resolveActorMainActionsTotal(this.document, this.document.system.combatResources?.mainTotal);
      const mainUsed = Math.trunc(Number(this.document.system.combatResources?.mainUsed) || 0);
      const nextUsed = (mainUsed + 1) % (mainTotal + 1);
      await this.document.update({
        "system.combatResources.mainTotal": mainTotal,
        "system.combatResources.mainUsed": nextUsed,
        "system.combatResources.mainActionUsed": nextUsed >= mainTotal
      });
    } else {
      const path = `system.combatResources.${resource}`;
      const current = Boolean(foundry.utils.getProperty(this.document, path));
      await this.document.update({ [path]: !current });
    }
  }

  static async #onSetHp(event, target) {
    if (!this.isEditable) return;
    const clicked = Math.trunc(Number(target.dataset.value));
    if (Number.isNaN(clicked)) return;
    const max = Math.max(0, Math.trunc(Number(this.document.system.derived?.hp?.max ?? this.document.system.hp?.base ?? RULES.npcHpBaseDefault)));
    const current = clampNumber(Math.trunc(Number(this.document.system.hp?.value ?? max)), 0, max);
    const next = clicked === current ? Math.max(0, current - 1) : clampNumber(clicked, 0, max);
    await this.document.update({ "system.hp.value": next });
  }

  static async #onStepHp(event, target) {
    if (!this.isEditable) return;
    const delta = Math.trunc(Number(target.dataset.delta) || 0);
    if (delta === 0) return;
    const max = Math.max(0, Math.trunc(Number(this.document.system.derived?.hp?.max ?? this.document.system.hp?.base ?? RULES.npcHpBaseDefault)));
    const current = clampNumber(Math.trunc(Number(this.document.system.hp?.value ?? max)), 0, max);
    const next = clampNumber(current + delta, 0, max);
    if (next !== current) {
      await this.document.update({ "system.hp.value": next });
    }
  }

  static async #onRecoverAllHp() {
    if (!this.isEditable) return;
    const max = Math.max(0, Math.trunc(Number(this.document.system.derived?.hp?.max ?? this.document.system.hp?.base ?? RULES.npcHpBaseDefault)));
    await this.document.update({
      "system.hp.value": max
    });
  }

  static async #onSetLucidity(event, target) {
    if (!game.user?.isGM || !this.isEditable || this.document.limited) return;
    const current = resolveActorLucidity(this.document);
    if (!current) return;
    const clicked = Math.trunc(Number(target.dataset.value) || 0);
    const nextValue = (clicked === 1 && current.value === 1) ? 0 : clampNumber(clicked, 0, current.max);
    await this.document.update({ "system.lucidity": { value: nextValue, max: current.max } });
    if (current.value > 0 && nextValue === 0) {
      await promptZeroLucidityCollapse(this.document);
    }
  }

  static async #onStepLucidity(event, target) {
    if (!game.user?.isGM || !this.isEditable || this.document.limited) return;
    const current = resolveActorLucidity(this.document);
    if (!current) return;
    const delta = Math.trunc(Number(target.dataset.delta) || 0);
    if (!delta) return;
    const nextValue = clampNumber(current.value + delta, 0, current.max);
    if (nextValue === current.value) return;
    await this.document.update({ "system.lucidity": { value: nextValue, max: current.max } });
    if (current.value > 0 && nextValue === 0) {
      await promptZeroLucidityCollapse(this.document);
    }
  }

  static #onOpenAffinityForm() {
    if (!game.user?.isGM || !this.isEditable || this.document.limited) return;
    const opening = !(this.#affinityForm.open || this.#affinityForm.editingId);
    this.#affinityForm = {
      open: opening,
      editingId: null,
      name: "",
      kind: "protection",
      value: 2,
      nature: "physical",
      origin: "natural",
      damageTags: ["BA"]
    };
    return this.render();
  }

  static #onCancelAffinityForm() {
    this.#affinityForm.open = false;
    this.#affinityForm.editingId = null;
    return this.render();
  }

  static #onToggleAffinityFormTag(event, target) {
    if (!game.user?.isGM || !this.isEditable || this.document.limited) return;
    const code = target.dataset.code;
    if (!code) return;
    const tags = new Set(this.#affinityForm.damageTags ?? []);
    if (tags.has(code)) {
      if (tags.size > 1 || this.#affinityForm.kind === "immune") tags.delete(code);
    } else {
      tags.add(code);
    }
    this.#affinityForm.damageTags = [...tags];
    return this.render();
  }

  static async #onSaveManualAffinity() {
    if (!game.user?.isGM || !this.isEditable || this.document.limited) return;
    const root = this.element;
    const readField = (name) => root?.querySelector(`[data-affinity-form-field="${name}"]`)?.value;
    const payload = {
      editingId: this.#affinityForm.editingId,
      name: readField("name") ?? this.#affinityForm.name,
      kind: readField("kind") ?? this.#affinityForm.kind,
      value: readField("value") ?? this.#affinityForm.value,
      nature: readField("nature") ?? this.#affinityForm.nature,
      origin: readField("origin") ?? this.#affinityForm.origin,
      damageTags: this.#affinityForm.damageTags
    };
    const updated = await saveManualAffinity(this.document, payload);
    if (updated) {
      this.#affinityForm.open = false;
      this.#affinityForm.editingId = null;
    }
  }

  static #onEditManualAffinity(event, target) {
    if (!game.user?.isGM || !this.isEditable || this.document.limited) return;
    const id = target.dataset.affinityId;
    const entry = this.document.system?.defensiveProfile?.affinities?.find((a) => a.id === id);
    if (!entry || entry.sourceItemId) return;
    this.#affinityForm = {
      open: true,
      editingId: entry.id,
      name: entry.name ?? "",
      kind: entry.kind ?? "protection",
      value: Number(entry.value) || 2,
      nature: entry.nature ?? "both",
      origin: entry.origin ?? "natural",
      damageTags: [...(entry.damageTags ?? [])]
    };
    return this.render();
  }

  static async #onDeleteManualAffinity(event, target) {
    if (!game.user?.isGM || !this.isEditable || this.document.limited) return;
    const id = target.dataset.affinityId;
    if (!id) return;
    return deleteManualAffinity(this.document, id);
  }

  static async #onToggleGuard() {
    if (!this.isEditable) return;
    const current = this.document.system.guard?.high !== false;
    if (game.user?.isGM) {
      await this.document.update({ "system.guard.high": !current });
      return;
    }
    if (!current) {
      await performRecoverGuardAction(this.document);
      return;
    }
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseF.errors.gmOnlyGuardToggle"));
  }

  static async #onAddSequela(event, target) {
    if (!this.isEditable) return;
    const list = foundry.utils.deepClone(Array.isArray(this.document.system.sequelas) ? this.document.system.sequelas : []);
    list.push({
      id: `seq_${foundry.utils.randomID(6)}`,
      description: "",
      kind: "physical",
      zone: getSelectedHealthRegion(target),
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

  static async #onOpenMigrationWizard() {
    if (!game.user.isGM) return;
    await openLegacyHpMigrationWizard(this.document);
  }

  static async #onToggleConsequence(event, target) {
    if (!this.isEditable) return;
    const slotId = target.dataset.slot;
    if (!CONSEQUENCE_SLOTS.includes(slotId)) return;
    const current = Boolean(this.document.system.wounds?.[slotId]?.occupied);
    const next = !current;
    if (next) this.#focusConsequenceSlot = slotId;
    await this.document.update({ [`system.wounds.${slotId}.occupied`]: next });
  }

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

  static async #onAddBonusCheck() {
    if (!this.isEditable) return;
    const current = Array.isArray(this.document.system.bonusChecks)
      ? foundry.utils.deepClone(this.document.system.bonusChecks)
      : [];
    current.push({
      id: foundry.utils.randomID(6),
      label: game.i18n.localize("ECHOES.Npc.newBonusCheck"),
      bonus: 2
    });
    this.#editingBonusCheckIndex = current.length - 1;
    await this.document.update({ "system.bonusChecks": current });
  }

  static #onEditBonusCheck(event, target) {
    if (!this.isEditable) return;
    const index = Number(target.dataset.index);
    if (Number.isNaN(index)) return;
    this.#editingBonusCheckIndex = this.#editingBonusCheckIndex === index ? null : index;
    return this.render();
  }

  static async #onSaveBonusCheck(event, target) {
    if (!this.isEditable) return;
    const index = Number(target.dataset.index);
    if (Number.isNaN(index)) return;
    const row = target.closest(".echoes-bonus-check-row");
    const labelInput = row?.querySelector('[data-bonus-check-edit="label"]');
    const bonusInput = row?.querySelector('[data-bonus-check-edit="bonus"]');
    const current = foundry.utils.deepClone(this.document.system.bonusChecks ?? []);
    if (!current[index]) return;
    current[index].label = String(labelInput?.value ?? "").trim() || game.i18n.localize("ECHOES.Npc.newBonusCheck");
    current[index].bonus = Math.trunc(Number(bonusInput?.value) || 0);
    this.#editingBonusCheckIndex = null;
    await this.document.update({ "system.bonusChecks": current });
  }

  static #onCancelBonusCheck() {
    this.#editingBonusCheckIndex = null;
    return this.render();
  }

  static async #onRemoveBonusCheck(event, target) {
    if (!this.isEditable) return;
    const index = Number(target.dataset.index);
    if (Number.isNaN(index)) return;
    const current = foundry.utils.deepClone(this.document.system.bonusChecks ?? []);
    current.splice(index, 1);
    if (this.#editingBonusCheckIndex === index) this.#editingBonusCheckIndex = null;
    await this.document.update({ "system.bonusChecks": current });
  }

  static #onToggleGiftExpand(event, target) {
    const giftId = target?.dataset?.giftId;
    if (!giftId) return;
    if (this.#expandedGifts.has(giftId)) this.#expandedGifts.delete(giftId);
    else this.#expandedGifts.add(giftId);
    return this.render();
  }

  static async #onToggleItemActive(event, target) {
    if (!this.isEditable || this.document.limited) return;
    const item = this.document.items.get(target?.dataset?.itemId);
    if (!item || !["gift", "manifestation"].includes(item.type)) return;
    await item.update({ "system.active": item.system?.active === false });
  }

  static async #onCreateManifestation(event, target) {
    if (!this.isEditable || this.document.limited) return;
    const giftId = String(target?.dataset?.giftId ?? "");
    const typeLabel = game.i18n.localize("TYPES.Item.manifestation");
    const created = await this.document.createEmbeddedDocuments("Item", [{
      name: game.i18n.format("ECHOES.Common.newItemName", { type: typeLabel }),
      type: "manifestation",
      system: giftId ? { giftId } : {}
    }]);
    if (giftId) this.#expandedGifts.add(giftId);
    created[0]?.sheet.render({ force: true });
  }

  static async #onOpenEffectPicker(event, target) {
    if (!this.isEditable || this.document.limited) return;
    const item = this.document.items.get(target?.dataset?.itemId);
    if (!item || item.type !== "manifestation") return;
    await openEffectPickerDialog(item);
  }

  static async #onOpenManifestationLibrary(event, target) {
    if (!this.isEditable || this.document.limited) return;
    const giftId = String(target?.dataset?.giftId ?? "");
    const typeLabel = game.i18n.localize("TYPES.Item.manifestation");
    const created = await this.document.createEmbeddedDocuments("Item", [{
      name: game.i18n.format("ECHOES.Common.newItemName", { type: typeLabel }),
      type: "manifestation",
      system: giftId ? { giftId } : {}
    }]);
    if (giftId) this.#expandedGifts.add(giftId);
    const item = created[0];
    if (item) await openEffectPickerDialog(item);
  }

  static async #onAddSpecialCapacity() {
    if (!this.isEditable || this.document.limited) return;
    await this.#promptSpecialCapacityDialog(null);
  }

  static async #onEditSpecialCapacity(event, target) {
    if (!this.isEditable || this.document.limited) return;
    const id = target.dataset.capacityId;
    const list = Array.isArray(this.document.system.npc?.specialCapacities)
      ? this.document.system.npc.specialCapacities
      : [];
    const existing = list.find((c) => c.id === id);
    if (!existing) return;
    await this.#promptSpecialCapacityDialog(existing);
  }

  async #promptSpecialCapacityDialog(existing) {
    const { escapeHTML } = foundry.utils;
    const activationOptions = NPC_CAPACITY_ACTIVATIONS.map((act) => {
      const selected = (existing?.activation ?? "active") === act ? "selected" : "";
      const label = game.i18n.localize(`ECHOES.NpcActivations.${act}`);
      return `<option value="${act}" ${selected}>${escapeHTML(label)}</option>`;
    }).join("");

    const result = await foundry.applications.api.DialogV2.prompt({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: {
        title: game.i18n.localize(existing ? "ECHOES.Npc.editSpecialCapacity" : "ECHOES.Npc.addSpecialCapacity")
      },
      content: `<div class="echoes-dialog-form">
        <label class="echoes-field">
          <span>${escapeHTML(game.i18n.localize("ECHOES.Npc.capacityName"))}</span>
          <input type="text" name="name" value="${escapeHTML(existing?.name ?? "")}" required />
        </label>
        <label class="echoes-field">
          <span>${escapeHTML(game.i18n.localize("ECHOES.Npc.capacityActivation"))}</span>
          <select name="activation">${activationOptions}</select>
        </label>
        <label class="echoes-field">
          <span>${escapeHTML(game.i18n.localize("ECHOES.Common.description"))}</span>
          <textarea name="description" rows="3">${escapeHTML(existing?.description ?? "")}</textarea>
        </label>
      </div>`,
      rejectClose: false,
      ok: {
        label: game.i18n.localize("ECHOES.Common.save"),
        callback: (ev, btn, dlg) => {
          const form = btn.form ?? dlg.element?.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          const name = String(fd.get("name") ?? "").trim();
          if (!name) return null;
          const activation = NPC_CAPACITY_ACTIVATIONS.includes(fd.get("activation"))
            ? fd.get("activation")
            : "active";
          return {
            name,
            activation,
            description: String(fd.get("description") ?? "").trim()
          };
        }
      }
    });
    if (!result) return;

    const list = foundry.utils.deepClone(Array.isArray(this.document.system.npc?.specialCapacities)
      ? this.document.system.npc.specialCapacities
      : []);
    if (existing) {
      const next = list.map((c) => (c.id === existing.id ? { ...c, ...result } : c));
      await this.document.update({ "system.npc.specialCapacities": next });
    } else {
      list.push({ id: `cap_${foundry.utils.randomID(6)}`, ...result });
      await this.document.update({ "system.npc.specialCapacities": list });
    }
  }

  static async #onDeleteSpecialCapacity(event, target) {
    if (!this.isEditable || this.document.limited) return;
    const id = target.dataset.capacityId;
    if (!id) return;
    const list = foundry.utils.deepClone(Array.isArray(this.document.system.npc?.specialCapacities)
      ? this.document.system.npc.specialCapacities
      : []);
    const filtered = list.filter((c) => c.id !== id);
    if (filtered.length !== list.length) {
      await this.document.update({ "system.npc.specialCapacities": filtered });
    }
  }

  static async #onAddTrait() {
    if (!this.isEditable || this.document.limited) return;
    await this.#promptTraitDialog(null);
  }

  static async #onEditTrait(event, target) {
    if (!this.isEditable || this.document.limited) return;
    const id = target.dataset.traitId;
    const list = Array.isArray(this.document.system.npc?.traits) ? this.document.system.npc.traits : [];
    const existing = list.find((t) => t.id === id);
    if (!existing) return;
    await this.#promptTraitDialog(existing);
  }

  async #promptTraitDialog(existing) {
    const { escapeHTML } = foundry.utils;
    const kindOptions = ["passive", "active"].map((k) => {
      const selected = (existing?.kind ?? "passive") === k ? "selected" : "";
      const label = game.i18n.localize(`ECHOES.NpcActivations.${k}`);
      return `<option value="${k}" ${selected}>${escapeHTML(label)}</option>`;
    }).join("");
    const iconOptions = TRAIT_ICON_CHOICES.map((ic) => {
      const selected = (existing?.icon ?? "shield") === ic ? "selected" : "";
      return `<option value="${ic}" ${selected}>${escapeHTML(ic)}</option>`;
    }).join("");

    const result = await foundry.applications.api.DialogV2.prompt({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: {
        title: game.i18n.localize(existing ? "ECHOES.Npc.editTrait" : "ECHOES.Npc.addTrait")
      },
      content: `<div class="echoes-dialog-form">
        <label class="echoes-field">
          <span>${escapeHTML(game.i18n.localize("ECHOES.Npc.traitName"))}</span>
          <input type="text" name="name" value="${escapeHTML(existing?.name ?? "")}" required />
        </label>
        <div class="echoes-form-grid echoes-cols-2">
          <label class="echoes-field">
            <span>${escapeHTML(game.i18n.localize("ECHOES.Npc.traitKind"))}</span>
            <select name="kind">${kindOptions}</select>
          </label>
          <label class="echoes-field">
            <span>${escapeHTML(game.i18n.localize("ECHOES.Npc.traitIcon"))}</span>
            <select name="icon">${iconOptions}</select>
          </label>
        </div>
        <label class="echoes-field">
          <span>${escapeHTML(game.i18n.localize("ECHOES.Common.description"))}</span>
          <textarea name="description" rows="2">${escapeHTML(existing?.description ?? "")}</textarea>
        </label>
      </div>`,
      rejectClose: false,
      ok: {
        label: game.i18n.localize("ECHOES.Common.save"),
        callback: (ev, btn, dlg) => {
          const form = btn.form ?? dlg.element?.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          const name = String(fd.get("name") ?? "").trim();
          if (!name) return null;
          return {
            name,
            kind: fd.get("kind") === "active" ? "active" : "passive",
            icon: LUCIDE_SVG_PATHS[fd.get("icon")] ? fd.get("icon") : "shield",
            description: String(fd.get("description") ?? "").trim()
          };
        }
      }
    });
    if (!result) return;

    const list = foundry.utils.deepClone(Array.isArray(this.document.system.npc?.traits)
      ? this.document.system.npc.traits
      : []);
    if (existing) {
      const next = list.map((t) => (t.id === existing.id ? { ...t, ...result } : t));
      await this.document.update({ "system.npc.traits": next });
    } else {
      list.push({ id: `trait_${foundry.utils.randomID(6)}`, ...result });
      await this.document.update({ "system.npc.traits": list });
    }
  }

  static async #onDeleteTrait(event, target) {
    if (!this.isEditable || this.document.limited) return;
    const id = target.dataset.traitId;
    if (!id) return;
    const list = foundry.utils.deepClone(Array.isArray(this.document.system.npc?.traits)
      ? this.document.system.npc.traits
      : []);
    const filtered = list.filter((t) => t.id !== id);
    if (filtered.length !== list.length) {
      await this.document.update({ "system.npc.traits": filtered });
    }
  }

  static async #onCreateItem(event, target) {
    if (!this.isEditable) return;
    const type = target.dataset.type || "weapon";
    const typeLabel = game.i18n.localize(`TYPES.Item.${type}`);
    const system = type === "weapon" ? { usesAttributeInDamage: false, attackBonus: 3, attackModes: [] } : {};
    const created = await this.document.createEmbeddedDocuments("Item", [
      {
        name: game.i18n.format("ECHOES.Common.newItemName", { type: typeLabel }),
        type,
        system
      }
    ]);
    created[0]?.sheet.render({ force: true });
  }

  static #onEditItem(event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (item) item.sheet.render({ force: true });
  }

  static async #onDuplicateItem(event, target) {
    if (!this.isEditable) return;
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;
    const cloneData = item.toObject();
    delete cloneData._id;
    cloneData.name = `${item.name} (${game.i18n.localize("ECHOES.Common.copySuffix")})`;
    await this.document.createEmbeddedDocuments("Item", [cloneData]);
  }

  static async #onToggleArmorEquip(event, target) {
    if (!this.isEditable || this.document.limited) return;
    const item = this.document.items.get(target.dataset.itemId);
    if (!item || item.type !== "armor") return;
    const nextEquipped = !Boolean(item.system?.equipped);
    return setInventoryArmorEquipped(this.document, item, nextEquipped);
  }

  static async #onAttackWeapon(event, target) {
    if (this.document.limited) return;
    const weapon = this.document.items.get(target.dataset.itemId);
    if (!weapon) return;
    try {
      await openAttackDialog(this.document, weapon);
    } catch (err) {
      console.error("Echoes | Erro ao abrir ataque de NPC:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onAttackSupernaturalProjection(event, target) {
    if (this.document.limited) return;
    const manifestationId = target.dataset.manifestationId;
    const effectId = target.dataset.effectId;
    const resolved = findSupernaturalAttackInstance(this.document, manifestationId, effectId);
    if (!resolved) return;
    const virtualWeapon = buildSupernaturalAttackWeapon(this.document, resolved.manifestation, resolved.instance);
    if (!virtualWeapon) return;
    try {
      await openAttackDialog(this.document, virtualWeapon);
    } catch (err) {
      console.error("Echoes | Erro ao abrir ataque sobrenatural de NPC:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onReloadWeapon(event, target) {
    if (!this.isEditable || this.document.limited) return;
    const weapon = this.document.items.get(target.dataset.itemId);
    if (!weapon) return;
    try {
      await openReloadWeaponDialog(this.document, weapon, { quickWhenEmpty: true });
    } catch (err) {
      console.error("Echoes | Erro ao recarregar arma de NPC:", err);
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
      console.error("Echoes | Erro ao rolar dano manual de NPC:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onDeleteItem(event, target) {
    if (!this.isEditable) return;
    const itemId = target.dataset.itemId;
    if (itemId) await this.document.deleteEmbeddedDocuments("Item", [itemId]);
  }
}
