import { registerStealthQuery } from "./services/stealth.mjs";
import { SYSTEM_ID, SYSTEM_VERSION, RULES } from "./constants.mjs";
import { ECHOES_CONFIG } from "./config.mjs";
import { CharacterData } from "./data/actor-character.mjs";
import { NpcData } from "./data/actor-npc.mjs";
import { WeaponData } from "./data/item-weapon.mjs";
import { ArmorData } from "./data/item-armor.mjs";
import { GearData } from "./data/item-gear.mjs";
import { GiftData } from "./data/item-gift.mjs";
import { ManifestationData } from "./data/item-manifestation.mjs";
import { EchoesActor } from "./documents/echoes-actor.mjs";
import { EchoesItem } from "./documents/echoes-item.mjs";
import { EchoesCharacterSheet } from "./sheets/character-sheet.mjs";
import { EchoesNpcSheet } from "./sheets/npc-sheet.mjs";
import {
  EchoesWeaponSheet,
  EchoesArmorSheet,
  EchoesGearSheet,
  EchoesGiftSheet,
  EchoesManifestationSheet
} from "./sheets/item-sheet.mjs";
import { EFFECT_CATALOG, getIntensityLabel } from "./services/effects-catalog.mjs";
import {
  DEFAULT_WEAPON_PRESETS,
  SUPERNATURAL_ATTACK_PRESETS,
  getWeaponPresetData,
  resolveWeaponPresetId
} from "./services/ranges.mjs";
import {
  auditWorldV31Migration,
  auditV312Transition,
  buildV11ShotgunMigrationUpdate,
  buildV2ActorMigrationUpdate,
  buildV3ActorMigrationUpdate,
  buildV2ManifestationMigrationUpdate,
  buildV2WeaponMigrationUpdate,
  buildV31ArmorMigrationUpdate,
  buildV31ArsenalMigrationUpdate,
  buildV31ManifestationAuditUpdate,
  buildV31NpcBestiaryMigrationUpdate,
  lucidityMigrationPatch,
  migrateWorldToV03,
  migrateWorldToV1,
  migrateWorldToV2,
  migrateWorldToV3,
  migrateWorldToV31,
  openLegacyHpMigrationWizard
} from "./services/migrations.mjs";
import {
  collectEquipmentDefensiveAffinities,
  getActivePhysicalArmor,
  planPhysicalArmorEquipUpdates
} from "./services/affinities.mjs";
import {
  calculateMaxPV,
  calculateNpcDerived,
  calculateResistance,
  calculateResistanceThreshold
} from "./services/calculations.mjs";
import { ensureOfficialCompendiumsPopulated } from "./services/compendium-seed.mjs";
import {
  applyAttackConsequenceDirect,
  applyV1DamagePlan,
  applyV2DamagePlan,
  openApplyConsequenceDialog,
  openPostDamageSequelaPrompt,
  openResolveCriticalInjuryDialog,
  registerApplyDamageQuery,
  registerGuardRestoreQuery
} from "./services/consequences.mjs";
import {
  assignTargetToAttackCard,
  buildCriticalDamageFormula,
  classifyDamageTier,
  computeAttackPdRerollCardState,
  detectTargetStateDrift,
  evaluateAttackPdRerollEligibility,
  evaluateMissGuardRestoration,
  formatResolvedDamageSummary,
  openLateTargetPickerDialog,
  registerDamageQuery,
  registerAttackPdRerollQuery,
  rerollMissedAttackWithDetermination,
  resolveAttackDamageFormula,
  resolveDamageImpact,
  resolveRecklessAttackChoice,
  rollAttackCardDamageInPlace,
  rollDeferredUntargetedDamage
} from "./services/combat.mjs";
import {
  evaluateNatural2d10Faces,
  isLegacy2d6ChatMessage
} from "./services/rolls.mjs";
import {
  gmRerollChatMessage,
  openGmRerollHistoryDialog,
  registerChatRerollHook
} from "./services/chat-reroll.mjs";
import {
  createAndAssignWeaponMacro,
  executeWeaponMacro,
  registerWeaponHotbarHook
} from "./services/hotbar.mjs";
import {
  ACTOR_STATUS_IDS,
  buildActorStatusUpdate,
  openDeathSavePanel,
  openMedicineStabilizeDialog,
  registerDeathSaveCardQuery,
  registerDeathSaveCardResult,
  rerollDeathSaveCardWithPd,
  resolveActorStatus,
  rollDeathSaveToChat,
  runInteractiveDeathSave,
  setActorStatus
} from "./services/death-saves.mjs";
import {
  openDeterminationDialog,
  registerCheckPdRerollQuery,
  rerollCheckWithDetermination,
  resolveCheckForceLimitCapabilities,
  restoreDeterminationNewSession
} from "./services/determination.mjs";
import {
  calculateSuggestedPMCost,
  evaluateExtraAttackAvailability,
  resetActorExtraAttackSceneUses,
  resetActorExtraAttackTurn,
  resolveActorExtraAttackCapability,
  resolveEffectiveLethality,
  resolveEffectiveShiftCap,
  summarizeActorGiftModifiers,
  triggerManifestationUse
} from "./services/gifts.mjs";
import {
  handleCombatTurnStart,
  setCombatEngagement,
  setCombatAbstractRange,
  performSprintAction,
  performCarefulDisengage,
  performCarelessDisengage,
  performOpportunityAttack
} from "./services/tactics.mjs";
import {
  advanceTacticalScene,
  clearSceneTacticalAdvantages,
  consumeBinaryTacticalAdvantage,
  evaluateVtGenerationMode,
  executeTacticalAnalysisAuthoritative,
  getTacticalAdvantageCount,
  getTacticalSceneState,
  grantBinaryTacticalAdvantage,
  hasBinaryTacticalAdvantage,
  performTacticalAnalysis,
  registerTacticalAnalysisQuery,
  setActorTacticalAdvantageGM
} from "./services/tactical-analysis.mjs";
import {
  RESOLUTION_PHASES,
  applyResolutionChoice,
  classifyOutcomeRank,
  createResolutionState,
  evaluateResolutionOptions,
  selectBestVtOutcome,
  selectForceLimitOutcome,
  withResolutionLock
} from "./services/roll-resolution.mjs";
import { openTacticalPanel, refreshTacticalPanelIfOpen } from "./ui/tactical-panel.mjs";
import { openTacticalAnalysisDialog } from "./ui/dialogs.mjs";
import {
  registerDuelSettingsAndQueries,
  registerDuelBroadcastOpenHandler,
  checkBroadcastDuelOnReady,
  getActiveDuelState,
  startDuelSession,
  submitDuelSecretChoice,
  executeDecisiveStrike,
  gmCancelOrCloseDuel,
  gmResetRoundLocks,
  gmAdjustDuelState,
  gmSetDuelOptions
} from "./services/duel-controller.mjs";
import {
  isLegacy2d6DuelState,
  normalizeDuelTensionLimit
} from "./services/duel-engine.mjs";
import { openDuelArena as openClassicDuelArena, refreshDuelArenaIfOpen } from "./ui/duel-app.mjs";
import { openDuelArena, refreshDuelLab } from "./ui/duel-lab-app.mjs";
import { registerDuelLab, recoverLostDuelLabSecretsIfNeeded } from "./services/duel-lab/foundry-controller.mjs";
import { resolveLiveDisplayName, sortLocalizedEntries } from "./services/rename-sync.mjs";
import { DAMAGE_TYPE_BY_CODE, renderDamageIcon, renderElementIcon, renderLucideIcon } from "./ui/lucide-icons.mjs";
import { registerMentalHealthQueries } from "./services/mental-health.mjs";
import { registerWeaponReloadQuery } from "./services/ammunition.mjs";

const PARTIAL_TEMPLATES = [
  "systems/echoes/templates/parts/damage-affinity-picker.hbs",
  "systems/echoes/templates/parts/damage-affinity-icons.hbs",
  "systems/echoes/templates/actor/parts/consequences.hbs",
  "systems/echoes/templates/actor/parts/health.hbs",
  "systems/echoes/templates/actor/parts/determination.hbs",
  "systems/echoes/templates/dialogs/roll-test.hbs",
  "systems/echoes/templates/dialogs/attack.hbs",
  "systems/echoes/templates/dialogs/attack-mode.hbs",
  "systems/echoes/templates/dialogs/tactical-analysis.hbs",
  "systems/echoes/templates/dialogs/effect-picker.hbs",
  "systems/echoes/templates/dialogs/apply-consequence.hbs",
  "systems/echoes/templates/dialogs/death-save-panel.hbs",
  "systems/echoes/templates/dialogs/tactical-panel.hbs",
  "systems/echoes/templates/dialogs/duel-arena.hbs",
  "systems/echoes/templates/dialogs/duel-lab-arena.hbs",
  "systems/echoes/templates/parts/duel-lab-momentum.hbs",
  "systems/echoes/templates/parts/duel-lab-exchange.hbs",
  "systems/echoes/templates/chat/duel-lab-card.hbs",
  "systems/echoes/templates/chat/roll-card.hbs",
  "systems/echoes/templates/chat/attack-card.hbs",
  "systems/echoes/templates/chat/damage-card.hbs",
  "systems/echoes/templates/chat/consequence-card.hbs",
  "systems/echoes/templates/chat/death-save-card.hbs",
  "systems/echoes/templates/chat/determination-card.hbs",
  "systems/echoes/templates/chat/manifestation-card.hbs",
  "systems/echoes/templates/chat/tactical-card.hbs",
  "systems/echoes/templates/chat/duel-card.hbs",
  "systems/echoes/templates/chat/collapse-card.hbs",
  "systems/echoes/templates/chat/gm-reroll-card.hbs"
];

Hooks.once("init", async () => {
  console.info(`Echoes | Inicializando sistema nativo v${SYSTEM_VERSION} para Foundry VTT v14`);

  CONFIG.ECHOES = ECHOES_CONFIG;

  // Classes de Documento
  CONFIG.Actor.documentClass = EchoesActor;
  CONFIG.Item.documentClass = EchoesItem;

  // Registro de TypeDataModels v14
  CONFIG.Actor.dataModels = {
    character: CharacterData,
    npc: NpcData
  };

  CONFIG.Item.dataModels = {
    weapon: WeaponData,
    armor: ArmorData,
    gear: GearData,
    gift: GiftData,
    manifestation: ManifestationData
  };

  // Registro de ActorSheetV2 e ItemSheetV2 via DocumentSheetConfig v14
  const { DocumentSheetConfig } = foundry.applications.apps;

  DocumentSheetConfig.registerSheet(foundry.documents.Actor, SYSTEM_ID, EchoesCharacterSheet, {
    types: ["character"],
    label: "ECHOES.Sheets.character",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Actor, SYSTEM_ID, EchoesNpcSheet, {
    types: ["npc"],
    label: "ECHOES.Sheets.npc",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, SYSTEM_ID, EchoesWeaponSheet, {
    types: ["weapon"],
    label: "ECHOES.Sheets.weapon",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, SYSTEM_ID, EchoesArmorSheet, {
    types: ["armor"],
    label: "ECHOES.Sheets.armor",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, SYSTEM_ID, EchoesGearSheet, {
    types: ["gear"],
    label: "ECHOES.Sheets.gear",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, SYSTEM_ID, EchoesGiftSheet, {
    types: ["gift"],
    label: "ECHOES.Sheets.gift",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, SYSTEM_ID, EchoesManifestationSheet, {
    types: ["manifestation"],
    label: "ECHOES.Sheets.manifestation",
    makeDefault: true
  });

  // Configurações do Mundo
  game.settings.register(SYSTEM_ID, "maxShiftDamageBonus", {
    name: "ECHOES.Settings.maxShiftDamageBonus.name",
    hint: "ECHOES.Settings.maxShiftDamageBonus.hint",
    scope: "world",
    config: false,
    type: Number,
    default: RULES.maxShiftDamageBonus,
    range: { min: 0, max: 10, step: 1 }
  });

  game.settings.register(SYSTEM_ID, "recklessAttackBonus", {
    name: "ECHOES.Settings.recklessAttackBonus.name",
    hint: "ECHOES.Settings.recklessAttackBonus.hint",
    scope: "world",
    config: true,
    type: Number,
    default: RULES.recklessAttackBonusDefault,
    range: { min: 0, max: 6, step: 1 }
  });

  game.settings.register(SYSTEM_ID, "qualitativeAffinityFeedback", {
    name: "ECHOES.Settings.qualitativeAffinityFeedback.name",
    hint: "ECHOES.Settings.qualitativeAffinityFeedback.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  // Decisão D6 (v3.0): configuração legada depreciada e oculta, sem efeito operacional na v3.0
  game.settings.register(SYSTEM_ID, "naturalCritBonusDice", {
    name: "ECHOES.Settings.naturalCritBonusDice.name",
    hint: "ECHOES.Settings.naturalCritBonusDice.hint",
    scope: "world",
    config: false,
    type: Number,
    default: 0
  });

  game.settings.register(SYSTEM_ID, "systemMigrationVersion", {
    name: "Versão da Migração de Dados",
    scope: "world",
    config: false,
    type: String,
    default: "0.0.0"
  });

  game.settings.register(SYSTEM_ID, "tacticalScene", {
    name: "Ocorrência de Cena Narrativa (VT)",
    scope: "world",
    config: false,
    type: Object,
    default: { sceneId: "scene-1", revision: 1, phase: "open" }
  });

  // Registro de configurações e queries ponto-a-ponto v14 do Sistema de Duelos (Fase G / H3) e ações de chat (v2.0.1)
  registerDuelSettingsAndQueries();
  registerDuelBroadcastOpenHandler(() => openClassicDuelArena());
  registerDuelLab(refreshDuelLab);
  registerApplyDamageQuery();
  registerGuardRestoreQuery();
  registerDeathSaveCardQuery();
  registerStealthQuery();
  registerDamageQuery();
  registerAttackPdRerollQuery();
  registerCheckPdRerollQuery();
  registerTacticalAnalysisQuery();
  registerMentalHealthQueries();
  registerWeaponReloadQuery();

  // Registro dos hooks Echoes v1.0 (G3): Menu Rerrolar (GM) no Chat + Drag-to-Hotbar de Armas
  registerChatRerollHook();
  registerWeaponHotbarHook();

  // Helpers Handlebars mínimos e seguros
  Handlebars.registerHelper("echoesSigned", (value) => {
    const num = Number(value) || 0;
    return num >= 0 ? `+${num}` : `${num}`;
  });

  Handlebars.registerHelper("echoesEq", (a, b) => a === b);

  Handlebars.registerHelper("echoesLucide", (name, options) => {
    return new Handlebars.SafeString(renderLucideIcon(name, options?.hash ?? {}));
  });

  Handlebars.registerHelper("echoesDamageIcon", (code, options) => {
    return new Handlebars.SafeString(renderDamageIcon(code, options?.hash ?? {}));
  });

  Handlebars.registerHelper("echoesElementIcon", (key, options) => {
    return new Handlebars.SafeString(renderElementIcon(key, options?.hash ?? {}));
  });

  // API pública utilitária do sistema para macros/GM/testes
  let resolveReadyPromise = null;
  const readyPromise = new Promise((resolve) => {
    resolveReadyPromise = resolve;
  });

  game.echoes = {
    version: SYSTEM_VERSION,
    readyPromise,
    _resolveReadyPromise: resolveReadyPromise,
    effectCatalog: EFFECT_CATALOG,
    weaponPresets: DEFAULT_WEAPON_PRESETS,
    supernaturalAttackPresets: SUPERNATURAL_ATTACK_PRESETS,
    getWeaponPresetData,
    resolveWeaponPresetId,
    migrateWorldToV03,
    migrateWorldToV1,
    migrateWorldToV2,
    migrateWorldToV3,
    migrateWorldToV31,
    auditWorldV31Migration,
    auditV312Transition,
    buildV31ManifestationAuditUpdate,
    buildV31NpcBestiaryMigrationUpdate,
    auditV312Transition,
  buildV11ShotgunMigrationUpdate,
    buildV2ActorMigrationUpdate,
    buildV3ActorMigrationUpdate,
    buildV2WeaponMigrationUpdate,
    buildV31ArmorMigrationUpdate,
    buildV31ArsenalMigrationUpdate,
    buildV2ManifestationMigrationUpdate,
    collectEquipmentDefensiveAffinities,
    getActivePhysicalArmor,
    planPhysicalArmorEquipUpdates,
    calculateMaxPV,
    calculateResistance,
    calculateResistanceThreshold,
    calculateNpcDerived,
    calculateSuggestedPMCost,
    getIntensityLabel,
    evaluateMissGuardRestoration,
    buildCriticalDamageFormula,
    resolveAttackDamageFormula,
    resolveDamageImpact,
    resolveEffectiveLethality,
    resolveEffectiveShiftCap,
    openLegacyHpMigrationWizard,
    ensureOfficialCompendiumsPopulated,
    applyV1DamagePlan,
    applyV2DamagePlan,
    classifyDamageTier,
    formatResolvedDamageSummary,
    detectTargetStateDrift,
    resolveRecklessAttackChoice,
    evaluateNatural2d10Faces,
    isLegacy2d6ChatMessage,
    isLegacy2d6DuelState,
    normalizeDuelTensionLimit,
    gmRerollChatMessage,
    openGmRerollHistoryDialog,
    rollAttackCardDamageInPlace,
    rollDeferredUntargetedDamage,
    rerollMissedAttackWithDetermination,
    evaluateAttackPdRerollEligibility,
    computeAttackPdRerollCardState,
    assignTargetToAttackCard,
    openLateTargetPickerDialog,
    createAndAssignWeaponMacro,
    executeWeaponMacro,
    applyAttackConsequenceDirect,
    openApplyConsequenceDialog,
    openPostDamageSequelaPrompt,
    openResolveCriticalInjuryDialog,
    openDeathSavePanel,
    ACTOR_STATUS_IDS,
    resolveActorStatus,
    buildActorStatusUpdate,
    setActorStatus,
    rollDeathSaveToChat,
    runInteractiveDeathSave,
    registerDeathSaveCardResult,
    rerollDeathSaveCardWithPd,
    openMedicineStabilizeDialog,
    openDeterminationDialog,
    rerollCheckWithDetermination,
    restoreDeterminationNewSession,
    summarizeActorGiftModifiers,
    triggerManifestationUse,
    resolveActorExtraAttackCapability,
    evaluateExtraAttackAvailability,
    resetActorExtraAttackSceneUses,
    resetActorExtraAttackTurn,
    openTacticalPanel,
    setCombatEngagement,
    setCombatAbstractRange,
    performSprintAction,
    performCarefulDisengage,
    performCarelessDisengage,
    performOpportunityAttack,
    performTacticalAnalysis,
    executeTacticalAnalysisAuthoritative,
    setActorTacticalAdvantageGM,
    clearSceneTacticalAdvantages,
    getTacticalSceneState,
    getTacticalAdvantageCount,
    advanceTacticalScene,
    hasBinaryTacticalAdvantage,
    grantBinaryTacticalAdvantage,
    consumeBinaryTacticalAdvantage,
    evaluateVtGenerationMode,
    RESOLUTION_PHASES,
    classifyOutcomeRank,
    selectBestVtOutcome,
    selectForceLimitOutcome,
    evaluateResolutionOptions,
    createResolutionState,
    applyResolutionChoice,
    withResolutionLock,
    openTacticalAnalysisDialog,
    openDuelArena,
    openClassicDuelArena,
    getActiveDuelState,
    startDuelSession,
    submitDuelSecretChoice,
    executeDecisiveStrike,
    gmCancelOrCloseDuel,
    gmResetRoundLocks,
    gmAdjustDuelState,
    gmSetDuelOptions,
    sortLocalizedEntries,
    resolveLiveDisplayName
  };

  // Preload de parciais com a API namespaced de v14
  await foundry.applications.handlebars.loadTemplates(PARTIAL_TEMPLATES);
});

async function ensureEchoesTranslations() {
  if (game.i18n?.translations?.ECHOES) return;
  try {
    const response = await fetch("systems/echoes/lang/pt-BR.json");
    if (!response.ok) return;
    const ptBr = await response.json();
    foundry.utils.mergeObject(game.i18n.translations, ptBr, { inplace: true, overwrite: false });
  } catch (err) {
    console.warn("Echoes | Falha ao carregar fallback pt-BR:", err);
  }
}

Hooks.once("i18nInit", () => {
  void ensureEchoesTranslations();
});

Hooks.once("ready", async () => {
  try {
    await ensureEchoesTranslations();
    if (game.user?.isGM) {
      await ensureOfficialCompendiumsPopulated();
      await migrateWorldToV3();
      if (game.users.activeGM === game.user) {
        // Migre os sintéticos antes que herdem a marca do ator de origem.
        for (const scene of game.scenes) {
          for (const token of scene.tokens) {
            if (token.actorLink || token.actor?.type !== "character") continue;
            const patch = lucidityMigrationPatch(token.actor);
            if (patch) await token.actor.update(patch, { echoesLucidityMigration: true });
          }
        }
        const patches = game.actors.map(lucidityMigrationPatch).filter(Boolean);
        if (patches.length) await EchoesActor.updateDocuments(patches, { echoesLucidityMigration: true });
      }
    }
    checkBroadcastDuelOnReady();
    await recoverLostDuelLabSecretsIfNeeded();
    console.info(`Echoes | Sistema pronto v${SYSTEM_VERSION} (Foundry VTT v14)`);
  } finally {
    game.echoes?._resolveReadyPromise?.();
  }
});

/**
 * Resolve o Actor alvo a partir das flags de uma ChatMessage de ataque (Token sintético ou Actor vinculado).
 */
async function resolveTargetActorFromFlags(flags) {
  if (!flags) return null;
  if (flags.targetTokenUuid) {
    try {
      const tokenDoc = await fromUuid(flags.targetTokenUuid);
      if (tokenDoc?.actor) return tokenDoc.actor;
    } catch {
      // fallback abaixo
    }
  }
  if (flags.targetActorUuid) {
    try {
      const doc = await fromUuid(flags.targetActorUuid);
      if (doc?.actor) return doc.actor;
      if (doc) return doc;
    } catch {
      // fallback abaixo
    }
  }
  if (flags.targetActorId) {
    return game.actors.get(flags.targetActorId) ?? null;
  }
  return null;
}

/**
 * Interações nativas nos cards de chat (Foundry VTT v14: renderChatMessageHTML recebe HTMLElement nativo).
 */
Hooks.on("renderChatMessageHTML", (message, html) => {
  if (!(html instanceof HTMLElement)) return;
  const flags = message.flags?.echoes;
  if (!flags) return;

  for (const chip of html.querySelectorAll(".echoes-dmg-chip[data-damage-tag]")) {
    const code = chip.dataset.damageTag;
    const dt = DAMAGE_TYPE_BY_CODE[code];
    if (!dt) continue;
    chip.style.setProperty("--dmg-color", dt.color);
    const existingSvg = chip.querySelector("svg");
    if (!existingSvg) {
      chip.insertAdjacentHTML("afterbegin", renderDamageIcon(code, { size: 13, color: dt.color }));
    } else {
      existingSvg.style.color = dt.color;
    }
  }

  const card = html.querySelector(".echoes-chat-card");
  if (card && message.isContentVisible && Array.isArray(flags.rollHistory) && flags.rollHistory.length) {
    const details = document.createElement("details");
    details.className = "echoes-roll-history";
    const summary = document.createElement("summary");
    summary.textContent = game.i18n.localize("ECHOES.Rolls.history");
    const attempts = document.createElement("ol");
    for (const rolls of flags.rollHistory) {
      const attempt = document.createElement("li");
      attempt.textContent = rolls.map(({ formula, total, faces }) =>
        `${formula} · [${faces.join(", ")}] = ${total}`).join(" / ");
      attempts.append(attempt);
    }
    details.append(summary, attempts);
    card.append(details);
  }

  // 1. Botão principal (aplicação direta imediata) + Engrenagem ("Configurar aplicação") em cards de ataque
  const applyBtn = html.querySelector('[data-action="applyAttackConsequence"]');
  const gearBtn = html.querySelector('[data-action="configureAttackConsequence"]');
  if (applyBtn || gearBtn) {
    const alreadyApplied = Boolean(
      message.getFlag("echoes", "consequenceApplied") ||
      message.flags?.echoes?.attackCard?.damageState === "applied"
    );

    const setActionButtonsDisabled = (disabled) => {
      if (applyBtn) applyBtn.disabled = disabled;
      if (gearBtn) gearBtn.disabled = disabled;
    };

    if (alreadyApplied) {
      setActionButtonsDisabled(true);
      if (applyBtn) {
        applyBtn.classList.remove("is-active");
        applyBtn.classList.add("is-applied");
        const span = applyBtn.querySelector("span");
        if (span) span.textContent = game.i18n.localize("ECHOES.V1.cardState.applied");
      }
      if (gearBtn) {
        gearBtn.hidden = true;
      }
    } else {
      const buildApplyParams = async () => {
        const targetActor = await resolveTargetActorFromFlags(flags);
        return {
          targetActor,
          attackMessage: message,
          predictedTier: flags.predictedTier ?? flags.predictedSeverity ?? "belowMajor",
          predictedSeverity: flags.predictedSeverity || "belowMajor",
          hit: flags.hit !== false,
          damageTotal: Number(flags.damageTotal) || 0,
          damageType: flags.damageType || "physical",
          source: flags.weaponName || "",
          attackId: message.id
        };
      };

      if (applyBtn) {
        applyBtn.addEventListener("click", async (event) => {
          event.preventDefault();
          if (applyBtn.disabled) return;
          setActionButtonsDisabled(true);
          try {
            const params = await buildApplyParams();
            const result = await applyAttackConsequenceDirect(params);
            if (!result && !message.getFlag("echoes", "consequenceApplied")) {
              setActionButtonsDisabled(false);
            }
          } catch (err) {
            console.error("Echoes | Erro ao aplicar dano diretamente pelo chat:", err);
            ui.notifications.error(err.message);
            if (!message.getFlag("echoes", "consequenceApplied")) {
              setActionButtonsDisabled(false);
            }
          }
        });
      }

      if (gearBtn) {
        gearBtn.addEventListener("click", async (event) => {
          event.preventDefault();
          if (gearBtn.disabled) return;
          setActionButtonsDisabled(true);
          try {
            const params = await buildApplyParams();
            const result = await openApplyConsequenceDialog(params);
            if (!result && !message.getFlag("echoes", "consequenceApplied")) {
              setActionButtonsDisabled(false);
            }
          } catch (err) {
            console.error("Echoes | Erro ao configurar aplicação de dano pelo chat:", err);
            ui.notifications.error(err.message);
            if (!message.getFlag("echoes", "consequenceApplied")) {
              setActionButtonsDisabled(false);
            }
          }
        });
      }
    }
  }

  // 2. Botão "Forçar o Limite" / "Rerrolar (1 PD)" em cards de teste 2d10 de PC (cards 2d6 são bloqueados com aviso D2)
  const rerollBtn = html.querySelector('[data-action="rerollWithPD"]');
  if (rerollBtn) {
    if (message.getFlag("echoes", "pdRerolled")) {
      rerollBtn.disabled = true;
      rerollBtn.classList.remove("is-secondary");
      rerollBtn.classList.add("is-applied");
      const span = rerollBtn.querySelector("span");
      if (span) span.textContent = game.i18n.localize("ECHOES.PhaseD.alreadyRerolledShort");
    } else {
      rerollBtn.addEventListener("click", async (event) => {
        event.preventDefault();
        if (rerollBtn.disabled) return;
        rerollBtn.disabled = true;
        try {
          const res = await rerollCheckWithDetermination(message);
          if (!res && !message.getFlag("echoes", "pdRerolled")) {
            rerollBtn.disabled = false;
          }
        } catch (err) {
          console.error("Echoes | Erro ao rerrolar no Forçar o Limite:", err);
          ui.notifications.error(err.message);
          rerollBtn.disabled = false;
        }
      });
    }
  }

  // 2b. Botão "Rerrolar (1 PD)" em cards de ataque errado (mesmo ChatMessage in-place)
  const rerollAttackPdBtn = html.querySelector('[data-action="rerollAttackWithPD"]');
  if (rerollAttackPdBtn) {
    let attackerActor = null;
    if (flags.actorUuid && typeof fromUuidSync === "function") {
      try {
        const doc = fromUuidSync(flags.actorUuid);
        attackerActor = doc?.actor ?? doc ?? null;
      } catch {
        attackerActor = null;
      }
    }
    if (!attackerActor && flags.actorId) {
      attackerActor = game.actors?.get(flags.actorId) ?? null;
    }

    const canAct = Boolean(game.user?.isGM || attackerActor?.isOwner);
    const elig = evaluateAttackPdRerollEligibility({
      attackerActor,
      hitInfo: flags.attackCard?.hitInfo ?? { hasTarget: Boolean(flags.attackCard?.hasTarget), hit: flags.hit },
      pdUsed: Boolean(flags.pdUsed || flags.pdRerolled || flags.attackCard?.pdUsed),
      damageState: flags.attackCard?.damageState || flags.damageState || "notRolled",
      consequenceApplied: Boolean(flags.consequenceApplied),
      isNaturalFumble: Boolean(flags.isNaturalFumble || flags.attackCard?.isNaturalFumble),
      forceLimit: flags.attackCard?.forceLimit === true,
      canAct
    });

    if (!elig.eligible) {
      const footer = rerollAttackPdBtn.closest(".echoes-chat-footer");
      rerollAttackPdBtn.remove();
      if (footer && !footer.querySelector("button, .echoes-chat-applied-banner, .echoes-chat-resolved-summary, .echoes-chat-muted-result")) {
        footer.remove();
      }
    } else {
      rerollAttackPdBtn.addEventListener("click", async (event) => {
        event.preventDefault();
        if (rerollAttackPdBtn.disabled) return;
        rerollAttackPdBtn.disabled = true;
        try {
          const res = await rerollMissedAttackWithDetermination(message, { interactive: true });
          if (!res && !message.getFlag("echoes", "pdUsed") && !message.getFlag("echoes", "consequenceApplied")) {
            rerollAttackPdBtn.disabled = false;
          }
        } catch (err) {
          console.error("Echoes | Erro ao rerrolar ataque com PD:", err);
          ui.notifications.error(err.message);
          if (!message.getFlag("echoes", "pdUsed")) {
            rerollAttackPdBtn.disabled = false;
          }
        }
      });
    }
  }

  // 3. Botão "Rolar dano" (Etapa 2: atualiza o MESMO ChatMessage in-place, uso único)
  const deferredDmgBtn = html.querySelector('[data-action="rollDeferredDamage"]');
  if (deferredDmgBtn) {
    const attackCard = message.getFlag("echoes", "attackCard");
    const snap = message.getFlag("echoes", "untargetedAttackSnapshot");
    const isNotRolled = attackCard
      ? attackCard.damageState === "notRolled"
      : snap?.state === "ATTACK_ROLLED_UNTARGETED";
    if (!isNotRolled) {
      deferredDmgBtn.disabled = true;
      deferredDmgBtn.classList.remove("is-active");
      deferredDmgBtn.classList.add("is-applied");
      const span = deferredDmgBtn.querySelector("span");
      if (span) span.textContent = game.i18n.localize("ECHOES.V1.deferredDamageRolledShort");
    } else {
      const requestDamage = async (event, manualCritical = false) => {
        event.preventDefault();
        if (deferredDmgBtn.disabled) return;
        deferredDmgBtn.disabled = true;
        try {
          if (manualCritical) {
            const confirmed = await foundry.applications.api.DialogV2.confirm({
              window: { title: game.i18n.localize("ECHOES.Combat.manualCriticalTitle") },
              content: `<p>${game.i18n.localize("ECHOES.Combat.manualCriticalMessage")}</p>`,
              yes: { label: game.i18n.localize("ECHOES.Combat.manualCriticalConfirm") },
              no: { label: game.i18n.localize("ECHOES.Common.cancel") },
              defaultYes: false,
              rejectClose: false
            });
            if (!confirmed || !game.user.isGM || message.getFlag("echoes", "attackCard") !== attackCard) {
              deferredDmgBtn.disabled = false;
              return;
            }
          }
          const res = await rollAttackCardDamageInPlace(message, { manualCritical });
          if (!res) {
            const latestCard = message.getFlag("echoes", "attackCard");
            const latestSnap = message.getFlag("echoes", "untargetedAttackSnapshot");
            const stillNotRolled = latestCard
              ? latestCard.damageState === "notRolled"
              : latestSnap?.state === "ATTACK_ROLLED_UNTARGETED";
            if (stillNotRolled) {
              deferredDmgBtn.disabled = false;
            }
          }
        } catch (err) {
          console.error("Echoes | Erro ao rolar dano no card:", err);
          ui.notifications.error(err.message);
          deferredDmgBtn.disabled = false;
        }
      };
      deferredDmgBtn.addEventListener("click", event => requestDamage(event));
      deferredDmgBtn.addEventListener("contextmenu", event => {
        if (game.user.isGM && !deferredDmgBtn.disabled) {
          event.stopPropagation();
          return requestDamage(event, true);
        }
      });
    }
  }

  // 3b. Botão "Selecionar alvo" (Etapa 2: escolha tardia de alvo no MESMO ChatMessage)
  const assignTargetBtn = html.querySelector('[data-action="assignAttackTarget"]');
  if (assignTargetBtn) {
    if (message.getFlag("echoes", "consequenceApplied")) {
      assignTargetBtn.disabled = true;
    } else {
      assignTargetBtn.addEventListener("click", async (event) => {
        event.preventDefault();
        if (assignTargetBtn.disabled) return;
        assignTargetBtn.disabled = true;
        try {
          await openLateTargetPickerDialog(message);
        } catch (err) {
          console.error("Echoes | Erro ao selecionar alvo tardio no card:", err);
          ui.notifications.error(err.message);
        } finally {
          if (!message.getFlag("echoes", "consequenceApplied")) {
            assignTargetBtn.disabled = false;
          }
        }
      });
    }
  }

  // 3c. Botões do Card de Death Save v2.0.1 ("Registrar Resultado" e "Rerrolar (2 PD)" no mesmo card)
  const dsRegisterBtn = html.querySelector('[data-action="registerDeathSave"]');
  const dsRerollPdBtn = html.querySelector('[data-action="rerollDeathSavePd"]');
  if (dsRegisterBtn || dsRerollPdBtn) {
    const isRegistered = Boolean(flags.registered);
    const setDsButtonsDisabled = (disabled) => {
      if (dsRegisterBtn) dsRegisterBtn.disabled = disabled;
      if (dsRerollPdBtn) dsRerollPdBtn.disabled = disabled;
    };

    if (isRegistered) {
      setDsButtonsDisabled(true);
    } else {
      if (dsRegisterBtn) {
        dsRegisterBtn.addEventListener("click", async (event) => {
          event.preventDefault();
          if (dsRegisterBtn.disabled) return;
          setDsButtonsDisabled(true);
          try {
            const res = await registerDeathSaveCardResult(message);
            if (!res && !message.flags?.echoes?.registered) {
              setDsButtonsDisabled(false);
            }
          } catch (err) {
            console.error("Echoes | Erro ao registrar resultado de Death Save:", err);
            ui.notifications.error(err.message);
            if (!message.flags?.echoes?.registered) {
              setDsButtonsDisabled(false);
            }
          }
        });
      }

      if (dsRerollPdBtn && !dsRerollPdBtn.disabled) {
        dsRerollPdBtn.addEventListener("click", async (event) => {
          event.preventDefault();
          if (dsRerollPdBtn.disabled) return;
          setDsButtonsDisabled(true);
          try {
            const res = await rerollDeathSaveCardWithPd(message);
            if (!res && !message.flags?.echoes?.registered) {
              setDsButtonsDisabled(false);
            }
          } catch (err) {
            console.error("Echoes | Erro ao rerrolar Death Save com 2 PD:", err);
            ui.notifications.error(err.message);
            if (!message.flags?.echoes?.registered) {
              setDsButtonsDisabled(false);
            }
          }
        });
      }
    }
  }

  // 4. Botão discreto de Histórico de Rerrolagens (ESTRICTAMENTE GM — Etapa 2.5)
  const gmHistory = message.getFlag("echoes", "gmRerollHistory");
  if (game.user?.isGM && Array.isArray(gmHistory) && gmHistory.length > 0 && !html.querySelector('[data-action="openGmRerollHistory"]')) {
    const card = html.querySelector(".echoes-chat-card");
    if (card) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "echoes-chat-apply-btn is-secondary echoes-gm-history-btn";
      btn.dataset.action = "openGmRerollHistory";
      btn.dataset.testid = "chat-gm-reroll-history-btn";
      btn.innerHTML = `<i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i><span>${game.i18n.localize("ECHOES.V1.gmRerollHistoryBtn")} (${gmHistory.length})</span>`;
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        void openGmRerollHistoryDialog(message);
      });
      card.appendChild(btn);
    }
  }
});

/**
 * Fase F — Combat Tracker v14: reset automático de Ação/Movimento/Reação no início do turno
 * exclusivamente para o combatente ativo (somente GM executa).
 */
Hooks.on("combatTurnChange", async (combat, prior, current) => {
  if (game.user?.isGM && current?.combatantId) {
    const activeCombatant = combat.combatants.get(current.combatantId);
    if (activeCombatant) {
      await handleCombatTurnStart(combat, activeCombatant);
    }
  }
  refreshTacticalPanelIfOpen();
});

for (const hookName of ["updateCombat", "updateCombatant", "createCombatant", "deleteCombatant", "deleteCombat"]) {
  Hooks.on(hookName, () => {
    refreshTacticalPanelIfOpen();
  });
}

// Echoes v1.0 — Clamping não-curativo de PV quando Dom/Manifestação que aumenta PV máximo é desativado/removido
async function clampActorHpAfterItemChange(item, options, userId) {
  if (userId !== game.user?.id) return;
  const actor = item?.parent;
  if (!actor || (actor.type !== "character" && actor.type !== "npc")) return;
  if (item.type !== "gift" && item.type !== "manifestation") return;
  if (!actor.canUserModify(game.user, "update")) return;
  const maxHp = Number(actor.system?.derived?.hp?.max ?? actor.system?.hp?.base ?? (actor.type === "npc" ? RULES.npcHpBaseDefault : RULES.hpBaseDefault));
  const storedVal = Number(actor._source?.system?.hp?.value ?? actor.system?.hp?.value ?? maxHp);
  if (storedVal > maxHp) {
    await actor.update({ "system.hp.value": maxHp });
  }
}

Hooks.on("updateItem", (item, changed, options, userId) => {
  void clampActorHpAfterItemChange(item, options, userId);
});

Hooks.on("deleteItem", (item, options, userId) => {
  void clampActorHpAfterItemChange(item, options, userId);
});

// Persista apenas o excesso para que remover uma penalidade não restaure saldo.
for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
  Hooks.on(hook, (effect) => {
    if (game.users.activeGM !== game.user) return;
    const actor = effect.parent?.actor ?? effect.parent;
    if (actor?.type !== "character") return;
    const max = actor.system.lucidity?.max;
    if (Number.isSafeInteger(max) && max >= 0 && actor._source.system.lucidity?.value > max) {
      void actor.update({ "system.lucidity.value": max });
    }
  });
}

// Fase H1.4 — Propagação ao vivo de renomeação de Actor/Token para painéis abertos
Hooks.on("updateActor", (actor, changed) => {
  if (changed?.system?.lucidity || changed?.system?.mentalHealth || changed?.ownership || changed?.name) {
    refreshDuelLab(actor.id);
  }
  if ("name" in (changed ?? {})) {
    refreshTacticalPanelIfOpen();
    refreshDuelArenaIfOpen();
  }
});

Hooks.on("updateToken", (tokenDoc, changed) => {
  if ("name" in (changed ?? {}) || changed?.delta?.name) {
    refreshTacticalPanelIfOpen();
    refreshDuelArenaIfOpen();
  }
});

/**
 * Fase F — Injeta botão compacto para abrir o Painel Tático Echoes no Combat Tracker v14.
 */
Hooks.on("renderCombatTracker", (app, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector(".echoes-tracker-toolbar")) return;
  const header = root.querySelector("header.combat-tracker-header, .combat-tracker-header");
  if (!header) return;

  const bar = document.createElement("div");
  bar.className = "echoes-tracker-toolbar";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "echoes-btn echoes-btn-secondary echoes-btn-compact";
  btn.dataset.testid = "tracker-open-tactical";
  btn.innerHTML = `<i class="fa-solid fa-chess-knight" aria-hidden="true"></i><span>${game.i18n.localize("ECHOES.PhaseF.panelTitle")}</span>`;
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    openTacticalPanel();
  });
  bar.appendChild(btn);
  header.appendChild(bar);
});

Hooks.on("userConnected", () => {
  if (game.ready) void recoverLostDuelLabSecretsIfNeeded();
});
