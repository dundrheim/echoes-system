import {
  RULES,
  normalizeManifestationActivation,
  normalizeManifestationDuration
} from "../constants.mjs";
import { ECHOES_CONFIG } from "../config.mjs";
import { warnIfMentallyCollapsed } from "./mental-health.mjs";
import {
  effectIncludesActivationCost,
  getEffectDefinition,
  getIntensityLabel,
  normalizeEffectTypeId,
  resolveEffectIntensityBonus,
  resolveEffectPmCost,
  resolveInstanceAutomationStatus
} from "./effects-catalog.mjs";
import {
  collectActiveManifestationModifiers,
  evaluateExtraAttackAvailability,
  resolveActorExtraAttackCapability,
  resolveEffectiveLethality,
  resolveEffectiveShiftCap,
  resolveStackedModifiers
} from "./modifiers.mjs";
import {
  consumeCombatResource,
  findCombatantForActor,
  getActiveEchoesCombat,
  getCombatantResourceState,
  updateCombatantResources
} from "./tactics.mjs";

export {
  evaluateExtraAttackAvailability,
  resolveActorExtraAttackCapability,
  resolveEffectiveLethality,
  resolveEffectiveShiftCap
};
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import {
  findSupernaturalAttackInstances,
  findSupernaturalAttackInstance,
  buildSupernaturalAttackWeapon,
  resolveSupernaturalAttackSource,
  collectActorSupernaturalAttackProjections
} from "./attack-modes.mjs";
import { openAttackDialog } from "../ui/dialogs.mjs";

export {
  findSupernaturalAttackInstances,
  findSupernaturalAttackInstance,
  buildSupernaturalAttackWeapon,
  resolveSupernaturalAttackSource,
  collectActorSupernaturalAttackProjections
};

/**
 * Serviços puros e adapters Foundry VTT v14 da Fase E — Dons e Manifestações Completos.
 *
 * Regras preservadas (SPEC §15 + v0.3 Parte II):
 * - Múltiplos Dons independentes com orçamento próprio (3 × Grau PM).
 * - PM é orçamento de construção permanente (NUNCA gasto por uso).
 * - Classificação explícita Passivo / Ativo / Reativo / Automático.
 * - Efeitos quantitativos suportados aplicados sem empilhar duplicados da mesma categoria
 *   (exceção explícita do GM preservada por `gmAllowStack`).
 * - Efeitos narrativos/manuais preservados com resolução manual explícita e card de chat.
 * - Ataques Sobrenaturais (`supernaturalAttack`) integrados ao fluxo de combate v0.3.
 */

/**
 * Classifica o modo de ativação efetivo de uma Manifestação (`passive` | `active` | `reactive`).
 */
export function classifyManifestationActivation(manifestationSystem = {}) {
  const rawOriginal = manifestationSystem?.dimensions?.activation || manifestationSystem?.activation || "action";
  const raw = normalizeManifestationActivation(rawOriginal, { fallback: "action" });
  if (raw === "passive") {
    return {
      raw,
      category: "passive",
      consumesAction: false,
      consumesMovement: false,
      consumesReaction: false,
      isAutomatic: rawOriginal === "automatic"
    };
  }
  if (raw === "reaction") {
    return {
      raw,
      category: "reactive",
      consumesAction: false,
      consumesMovement: false,
      consumesReaction: true,
      isAutomatic: false
    };
  }
  return {
    raw,
    category: "active",
    consumesAction: raw === "action",
    consumesMovement: raw === "movement",
    consumesReaction: false,
    isAutomatic: false
  };
}

const PM_CALC_RANGE_MODS = Object.freeze({
  personal: { value: 0, label: "Pessoal" },
  immediate: { value: 0, label: "Imediata" },
  short: { value: 1, label: "Curta" },
  medium: { value: 1, label: "Média" },
  long: { value: 2, label: "Longa" },
  veryLong: { value: 2, label: "Muito Longa" }
});

const PM_CALC_AREA_MODS = Object.freeze({
  single: { value: 0, label: "Alvo único" },
  small: { value: 1, label: "Pequena" },
  group: { value: 1, label: "Poucos alvos" },
  few: { value: 1, label: "Poucos alvos" },
  medium: { value: 2, label: "Zona / Múltiplos" },
  large: { value: 2, label: "Zona / Múltiplos" },
  zone: { value: 2, label: "Zona" },
  multiple: { value: 2, label: "Múltiplos alvos" }
});

const PM_CALC_DURATION_MODS = Object.freeze({
  instant: { value: 0, label: "Instantânea" },
  round: { value: 0, label: "1 Rodada" },
  scene: { value: 1, label: "Cena" },
  sustained: { value: 1, label: "Sustentada" },
  permanent: { value: 2, label: "Permanente" }
});

const PM_CALC_ACTIVATION_MODS = Object.freeze({
  action: { value: 0, label: "Ação Principal" },
  movement: { value: 1, label: "Movimento" },
  reaction: { value: 1, label: "Reação" },
  passive: { value: 2, label: "Passiva" }
});

const PM_CALC_CONTROL_MODS = Object.freeze({
  standard: { value: 0, label: "Padrão" },
  refined: { value: 1, label: "Refinado / Seletivo" }
});

const PM_CALC_VERSATILITY_MODS = Object.freeze({
  single: { value: 0, label: "Aplicação única" },
  broad: { value: 1, label: "Ampla" },
  veryBroad: { value: 2, label: "Muito ampla" }
});

const PM_CALC_LIMITATION_MODS = Object.freeze({
  none: { value: 0, label: "Nenhuma" },
  moderate: { value: -1, label: "Moderada" },
  severe: { value: -2, label: "Severa" }
});

/**
 * Calculadora de Custo Sugerido de PM (Echoes v2.0.1 §2.4 — guia não restritivo para o GM).
 * - Nunca bloqueia nem sobrescreve automaticamente `pmCost`.
 * - Retorna `{ sugerido, breakdown, base, activationExtra, dimensionsExtra, limitationAdjustment, totalSuggested }`.
 */
export function calculateSuggestedPMCost(manifestationData = {}) {
  const sys = manifestationData?.system ?? manifestationData ?? {};
  const instances = Array.isArray(sys.effectInstances)
    ? sys.effectInstances.filter((i) => i && i.enabled !== false)
    : [];

  const breakdown = [];
  let base = 0;
  let allIncludeActivation = instances.length > 0;
  let hasCustomIntensityWithoutRule = false;

  if (instances.length === 0) {
    breakdown.push({
      label: "Efeitos",
      valor: 0,
      nota: "Nenhum efeito selecionado"
    });
  } else {
    const REGEN_LABELS = {
      scene: "1/cena",
      every3Turns: "1/3 turnos",
      perTurn: "1/turno",
      custom: "Personalizada"
    };
    const ORIGIN_LABELS = {
      equipment: "Equipamento",
      natural: "Natural",
      supernatural: "Sobrenatural"
    };

    for (const inst of instances) {
      const normalizedType = normalizeEffectTypeId(inst.type);
      const def = getEffectDefinition(normalizedType);
      const cfg = inst?.config ?? {};
      const hasIntensityField = Array.isArray(def?.configFields) && def.configFields.includes("intensity");
      const intensity = cfg.intensity || sys.intensity || "minor";
      const customValue = intensity === "custom" ? cfg.bonus : null;
      const costInfo = resolveEffectPmCost(normalizedType, intensity, { customValue, config: cfg });
      const cost = costInfo.cost;
      const effectLabel = normalizedType === "custom"
        ? (inst.customName || "Personalizado")
        : (def?.label ?? normalizedType);

      let detailLabel = "";
      if (hasIntensityField) {
        detailLabel = getIntensityLabel(intensity, [normalizedType], { customValue });
      } else if (normalizedType === "regeneration") {
        detailLabel = REGEN_LABELS[cfg.frequency] ?? REGEN_LABELS.scene;
      } else if (normalizedType === "penetration" && Array.isArray(cfg.penetrationOrigins) && cfg.penetrationOrigins.length > 0) {
        detailLabel = [...new Set(cfg.penetrationOrigins)].map((o) => ORIGIN_LABELS[o] ?? o).join(", ");
      } else if (
        (normalizedType === "immunityCommon" || normalizedType === "immunityExotic"
          || normalizedType === "vulnerability" || normalizedType === "imbueAttack"
          || normalizedType === "alterDamageType")
        && Array.isArray(cfg.damageTags) && cfg.damageTags.length > 0
      ) {
        detailLabel = [...new Set(cfg.damageTags)].join(", ");
      }

      const includesAct = effectIncludesActivationCost(normalizedType);
      if (!includesAct) allIncludeActivation = false;

      const notes = [];
      if (!costInfo.hasRule) {
        hasCustomIntensityWithoutRule = true;
        notes.push("sem regra automática de PM; defina manualmente");
      }
      if (includesAct) {
        notes.push("já inclui passividade/frequência");
      }

      base += cost;
      breakdown.push({
        label: detailLabel ? `${effectLabel} — ${detailLabel}` : effectLabel,
        valor: cost,
        ...(notes.length > 0 ? { nota: notes.join(" · ") } : {})
      });
    }
  }

  const dims = sys.dimensions ?? {};
  const calc = sys.pmCalculator ?? {};
  let dimensionsExtra = 0;

  // 1. Alcance
  const rangeMod = PM_CALC_RANGE_MODS[dims.range];
  if (rangeMod && rangeMod.value !== 0) {
    dimensionsExtra += rangeMod.value;
    breakdown.push({ label: `Alcance: ${rangeMod.label}`, valor: rangeMod.value });
  }

  // 2. Área
  const areaMod = PM_CALC_AREA_MODS[dims.area];
  if (areaMod && areaMod.value !== 0) {
    dimensionsExtra += areaMod.value;
    breakdown.push({ label: `Área: ${areaMod.label}`, valor: areaMod.value });
  }

  // 3. Duração (normaliza aliases legados continuous/extended -> permanent, instantaneous -> instant)
  const normalizedDuration = normalizeManifestationDuration(dims.duration);
  const durMod = normalizedDuration ? PM_CALC_DURATION_MODS[normalizedDuration] : null;
  if (durMod && durMod.value !== 0) {
    dimensionsExtra += durMod.value;
    breakdown.push({ label: `Duração: ${durMod.label}`, valor: durMod.value });
  }

  // 4. Ativação (com regra anti-dupla cobrança do Manual §7 e aliases legados free/automatic -> passive)
  const rawAct = normalizeManifestationActivation(dims.activation || sys.activation || "action", { fallback: "action" });
  const actMod = PM_CALC_ACTIVATION_MODS[rawAct];
  let activationExtra = 0;
  if (actMod && actMod.value !== 0) {
    if (allIncludeActivation && instances.length > 0) {
      breakdown.push({
        label: `Ativação: ${actMod.label}`,
        valor: 0,
        nota: "+0 — já incluído no efeito"
      });
    } else {
      activationExtra = actMod.value;
      dimensionsExtra += actMod.value;
      breakdown.push({ label: `Ativação: ${actMod.label}`, valor: actMod.value });
    }
  }

  // 5. Controle
  const ctrlTier = calc.controlTier || "standard";
  const ctrlMod = PM_CALC_CONTROL_MODS[ctrlTier];
  if (ctrlMod && ctrlMod.value !== 0) {
    dimensionsExtra += ctrlMod.value;
    breakdown.push({ label: `Controle: ${ctrlMod.label}`, valor: ctrlMod.value });
  }

  // 6. Versatilidade
  const versTier = calc.versatilityTier || "single";
  const versMod = PM_CALC_VERSATILITY_MODS[versTier];
  if (versMod && versMod.value !== 0) {
    dimensionsExtra += versMod.value;
    breakdown.push({ label: `Versatilidade: ${versMod.label}`, valor: versMod.value });
  }

  // 7. Ajuste opcional de Limitação / Condição / Preço
  const limTier = calc.limitationTier || "none";
  const limMod = PM_CALC_LIMITATION_MODS[limTier];
  let limitationAdjustment = 0;
  if (limMod && limMod.value !== 0) {
    limitationAdjustment = limMod.value;
    breakdown.push({ label: `Limitação / Preço: ${limMod.label}`, valor: limMod.value });
  }

  const totalBruto = base + dimensionsExtra + limitationAdjustment;
  const sugerido = instances.length > 0 ? Math.max(1, totalBruto) : Math.max(0, totalBruto);
  if (instances.length > 0 && totalBruto < 1) {
    breakdown.push({
      label: "Piso mínimo",
      valor: 1 - totalBruto,
      nota: "mínimo 1 PM com efeito selecionado"
    });
  }

  return {
    sugerido,
    breakdown,
    base,
    activationExtra,
    dimensionsExtra,
    limitationAdjustment,
    totalSuggested: sugerido,
    hasCustomIntensityWithoutRule
  };
}

/** Alias retrocompatível preservado para consumidores v0.3–v2.0. */
export const calculateSuggestedPmCost = calculateSuggestedPMCost;

/**
 * Redefine explicitamente os usos por cena (e turno) de Ataque Adicional de um ator (Nova Cena).
 * Separado de troca de turno/round!
 */
export async function resetActorExtraAttackSceneUses(actor) {
  if (!actor) return null;
  if (!game.user?.isGM && !actor.isOwner) return null;
  await actor.update({
    "system.combatResources.extraAttackUsedThisTurn": false,
    "system.combatResources.extraAttackSceneUsesSpent": 0
  });
  return true;
}

/**
 * Redefine apenas a trava de turno (útil quando em combate sem Combat Tracker).
 */
export async function resetActorExtraAttackTurn(actor) {
  if (!actor) return null;
  if (!game.user?.isGM && !actor.isOwner) return null;
  await actor.update({
    "system.combatResources.extraAttackUsedThisTurn": false
  });
  return true;
}

/* Re-exported from attack-modes.mjs: findSupernaturalAttackInstance, buildSupernaturalAttackWeapon */

/**
 * Resumo auditável de todos os efeitos ativos de Dons & Manifestações de um Actor,
 * destacando bônus aplicados, bônus equivalentes suprimidos (não empilhados) e permissões narrativas.
 */
export function summarizeActorGiftModifiers(items = []) {
  const categories = [
    { key: "defensePhysical", effectType: "defensePhysicalBonus" },
    { key: "defenseMental", effectType: "defenseMentalBonus" },
    { key: "thresholdPhysical", effectType: "thresholdPhysicalBonus" },
    { key: "thresholdMental", effectType: "thresholdMentalBonus" },
    { key: "initiative", effectType: "initiativeBonus" },
    { key: "mobility", effectType: "mobilityBonus" },
    { key: "maxHp", effectType: "maxHpBonus" },
    { key: "lethality", effectType: "lethalityBonus" }
  ];

  const summary = {};
  const allSuppressed = [];

  for (const cat of categories) {
    const raw = collectActiveManifestationModifiers(items, { effectTypes: [cat.effectType] });
    const resolved = resolveStackedModifiers(raw);
    summary[cat.key] = resolved;
    for (const sup of resolved.suppressed) {
      allSuppressed.push({ ...sup, category: cat.key });
    }
  }
  summary.shiftCap = summary.lethality;

  // Coleta efeitos manuais/narrativos ativos em Dons ativos
  const giftMap = new Map();
  for (const item of items) {
    if (item?.type === "gift") giftMap.set(item.id ?? item._id, item);
  }

  const manualEffects = [];
  let activeManifestationCount = 0;

  for (const item of items) {
    if (item?.type !== "manifestation" || !item.system?.active) continue;
    const parentGift = item.system.giftId ? giftMap.get(item.system.giftId) : null;
    if (parentGift && !parentGift.system?.active) continue;
    activeManifestationCount++;

    const instances = Array.isArray(item.system.effectInstances) ? item.system.effectInstances : [];
    for (const inst of instances) {
      if (!inst || inst.enabled === false) continue;
      const status = resolveInstanceAutomationStatus(inst);
      if (status === "manual" || status === "partial") {
        const def = getEffectDefinition(inst.type);
        manualEffects.push({
          manifestationId: item.id ?? item._id,
          manifestationName: item.name,
          giftName: parentGift?.name ?? "",
          type: inst.type,
          label: inst.type === "custom" ? (inst.customName || def?.label || "Manual") : (def?.label ?? inst.type),
          automationStatus: status,
          scope: inst.config?.scope || "",
          bonus: resolveEffectIntensityBonus(inst.config ?? {})
        });
      }
    }
  }

  return {
    activeManifestationCount,
    categories: summary,
    suppressed: allSuppressed,
    manualEffects
  };
}

/**
 * Valida se uma Manifestação pode ser acionada agora considerando recursos de combate
 * (Reação para reativas; usos por cena se configurados).
 */
export function evaluateManifestationUsage(manifestation, parentGift, combatResources = {}) {
  if (!manifestation || manifestation.type !== "manifestation") {
    return { allowed: false, reason: "invalidManifestation" };
  }
  if (parentGift && !parentGift.system?.active) {
    return { allowed: false, reason: "parentGiftInactive" };
  }
  if (!manifestation.system?.active) {
    return { allowed: false, reason: "manifestationInactive" };
  }

  const activation = classifyManifestationActivation(manifestation.system);
  if (activation.consumesReaction && combatResources?.reactionUsed) {
    return { allowed: false, reason: "reactionUnavailable", activation };
  }

  const usesPerScene = manifestation.system?.usesPerScene;
  const usesRemaining = manifestation.system?.usesRemaining;
  if (usesPerScene !== null && usesPerScene !== undefined && usesPerScene > 0) {
    const remaining = usesRemaining !== null && usesRemaining !== undefined ? usesRemaining : usesPerScene;
    if (remaining <= 0) {
      return { allowed: false, reason: "noUsesRemaining", activation };
    }
  }

  return { allowed: true, reason: null, activation };
}

/* ============================================================================
 * Adapters Foundry VTT v14 (Acionamento de Manifestação / Ataque Sobrenatural)
 * ============================================================================ */

/**
 * Aciona uma Manifestação na ficha do personagem:
 * - Se tiver `supernaturalAttack`, abre `openAttackDialog` v0.3 com a arma virtual sobrenatural.
 * - Caso contrário, verifica recurso (Reação para reativas), consome uso/recurso se aplicável
 *   e publica um card rico no chat (preservando efeitos narrativos/manuais).
 */
export async function triggerManifestationUse(
  actor,
  manifestation,
  { consumeResource = true, attackInstanceId = null } = {}
) {
  if (!actor || !manifestation || warnIfMentallyCollapsed(actor)) return null;

  const parentGift = manifestation.system?.giftId
    ? actor.items.get(manifestation.system.giftId) ?? null
    : null;

  const activeCombat = getActiveEchoesCombat();
  const combatant = activeCombat?.started ? findCombatantForActor(activeCombat, actor) : null;
  const combatantResources = combatant ? getCombatantResourceState(combatant) : null;

  const check = evaluateManifestationUsage(
    manifestation,
    parentGift,
    combatantResources ?? actor.system?.combatResources
  );
  if (!check.allowed) {
    const keyMap = {
      parentGiftInactive: "ECHOES.PhaseE.errors.parentGiftInactive",
      manifestationInactive: "ECHOES.PhaseE.errors.manifestationInactive",
      reactionUnavailable: "ECHOES.PhaseE.errors.reactionUnavailable",
      noUsesRemaining: "ECHOES.PhaseE.errors.noUsesRemaining"
    };
    ui.notifications.warn(game.i18n.localize(keyMap[check.reason] || "ECHOES.PhaseE.errors.cannotUse"));
    return null;
  }

  // Se for Ataque Sobrenatural, abre fluxo completo de ataque v0.3
  const atkInstance = findSupernaturalAttackInstance(manifestation, attackInstanceId);
  if (atkInstance) {
    const virtualWeapon = buildSupernaturalAttackWeapon(manifestation, atkInstance, parentGift);
    return openAttackDialog(actor, virtualWeapon, {
      refreshWeapon: () => {
        const liveManifestation = actor.items.get(manifestation.id);
        if (liveManifestation?.type !== "manifestation") return null;
        const giftId = liveManifestation.system.giftId;
        const liveGift = giftId ? actor.items.get(giftId) : null;
        if (giftId && liveGift?.type !== "gift") return null;
        const liveCombatant = activeCombat?.started ? findCombatantForActor(activeCombat, actor) : null;
        const liveResources = liveCombatant ? getCombatantResourceState(liveCombatant) : actor.system?.combatResources;
        const usage = evaluateManifestationUsage(liveManifestation, liveGift, liveResources);
        const liveAttack = findSupernaturalAttackInstance(liveManifestation, atkInstance.id);
        if (!usage.allowed || !liveAttack || liveAttack.id !== atkInstance.id) return null;
        return buildSupernaturalAttackWeapon(liveManifestation, liveAttack, liveGift);
      }
    });
  }

  // Consome recurso de combate quando aplicável em combate iniciado (Passivo NUNCA consome ação!)
  let resourceConsumedLabel = null;
  if (consumeResource && combatant && (game.user?.isGM || actor.isOwner)) {
    const resourcesToCheck = combatantResources ?? {};
    let consumeResult = null;

    if (check.activation.consumesReaction) {
      consumeResult = consumeCombatResource(resourcesToCheck, "reaction");
      if (consumeResult.allowed) resourceConsumedLabel = game.i18n.localize("ECHOES.Header.reaction");
    } else if (check.activation.consumesAction) {
      consumeResult = consumeCombatResource(resourcesToCheck, "action");
      if (consumeResult.allowed) resourceConsumedLabel = game.i18n.localize("ECHOES.Header.mainAction");
    } else if (check.activation.consumesMovement) {
      consumeResult = consumeCombatResource(resourcesToCheck, "movement");
      if (consumeResult.allowed) resourceConsumedLabel = game.i18n.localize("ECHOES.Header.movement");
    }

    if (consumeResult && !consumeResult.allowed) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseF.errors." + consumeResult.reason));
      return null;
    }

    if (consumeResult) {
      await updateCombatantResources(combatant, consumeResult.next);
    }
  }

  // Decrementa usos por cena se configurado
  const usesPerScene = manifestation.system?.usesPerScene;
  let nextUsesRemaining = manifestation.system?.usesRemaining;
  if (usesPerScene !== null && usesPerScene !== undefined && usesPerScene > 0 && manifestation.isOwner) {
    const currentRem = nextUsesRemaining !== null && nextUsesRemaining !== undefined ? nextUsesRemaining : usesPerScene;
    nextUsesRemaining = Math.max(0, currentRem - 1);
    await manifestation.update({ "system.usesRemaining": nextUsesRemaining });
  }

  const instances = Array.isArray(manifestation.system?.effectInstances)
    ? manifestation.system.effectInstances.filter((i) => i && i.enabled !== false)
    : [];

  const effectTags = instances.map((inst) => {
    const def = getEffectDefinition(inst.type);
    const status = resolveInstanceAutomationStatus(inst);
    return {
      label: inst.type === "custom"
        ? (inst.customName || game.i18n.localize("ECHOES.Effects.customLabel"))
        : (def && game.i18n.has(def.labelKey) ? game.i18n.localize(def.labelKey) : (def?.label ?? inst.type)),
      scope: inst.config?.scope || "",
      automationStatus: status,
      automationLabel: game.i18n.localize(`ECHOES.Effects.Automation.${status}`)
    };
  });

  const activationLabel = ECHOES_CONFIG.manifestationActivations[check.activation.raw]
    ? game.i18n.localize(ECHOES_CONFIG.manifestationActivations[check.activation.raw])
    : check.activation.raw;

  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/manifestation-card.hbs",
    {
      actorName: actor.name,
      actorImg: actor.img,
      giftName: parentGift?.name || game.i18n.localize("ECHOES.Manifestations.unlinked"),
      manifestationName: manifestation.name,
      description: manifestation.system.description || "",
      limitations: manifestation.system.limitations || parentGift?.system?.limitations || "",
      price: manifestation.system.price || parentGift?.system?.price || "",
      pmCost: manifestation.system.pmCost,
      activationLabel,
      activationCategory: check.activation.category,
      resourceConsumedLabel,
      effectTags,
      hasUses: usesPerScene !== null && usesPerScene !== undefined && usesPerScene > 0,
      usesRemaining: nextUsesRemaining,
      usesPerScene
    }
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      content,
      flags: {
        echoes: {
          cardType: "manifestation",
          actorId: actor.id,
          giftId: parentGift?.id ?? null,
          manifestationId: manifestation.id,
          activationCategory: check.activation.category
        }
      }
    },
    getCurrentMessageMode()
  );

  return { message, activation: check.activation, resourceConsumedLabel };
}
