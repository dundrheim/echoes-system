import { RULES } from "../constants.mjs";
import { ECHOES_CONFIG } from "../config.mjs";
import {
  getEffectDefinition,
  resolveEffectIntensityBonus,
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

export {
  evaluateExtraAttackAvailability,
  resolveActorExtraAttackCapability,
  resolveEffectiveLethality,
  resolveEffectiveShiftCap
};
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import { openAttackDialog } from "../ui/dialogs.mjs";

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
  const raw = manifestationSystem?.dimensions?.activation || manifestationSystem?.activation || "action";
  if (raw === "passive" || raw === "automatic") {
    return {
      raw,
      category: "passive",
      consumesAction: false,
      consumesMovement: false,
      consumesReaction: false,
      isAutomatic: raw === "automatic"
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

/**
 * Calcula custo sugerido de PM (informativo apenas — JAMAIS sobrescreve `pmCost` do usuário).
 */
export function calculateSuggestedPmCost(manifestationSystem = {}) {
  const instances = Array.isArray(manifestationSystem?.effectInstances)
    ? manifestationSystem.effectInstances.filter((i) => i && i.enabled !== false)
    : [];

  let base = 0;
  let allIncludePassive = instances.length > 0;
  for (const inst of instances) {
    const intensity = inst?.config?.intensity;
    if (inst.type === "increaseMaxHP") {
      // Custo experimental 3/7/12 PM já inclui ativação passiva (não duplicar taxa passiva!)
      const hpCost = RULES.increaseMaxHpPmCosts[intensity] ?? RULES.increaseMaxHpPmCosts.minor;
      base += hpCost;
    } else if (inst.type === "extraAttack") {
      // Custo playtest 3/6/9 PM já inclui frequência/passividade (não duplicar taxa passiva!)
      const eaCost = RULES.extraAttackPmCosts[intensity] ?? RULES.extraAttackPmCosts.minor;
      base += eaCost;
    } else if (intensity && RULES.intensityPmCosts[intensity] !== undefined) {
      base += RULES.intensityPmCosts[intensity];
      allIncludePassive = false;
    } else if (inst.type === "enhancedMobility") {
      base += Math.max(1, Number(inst?.config?.rangeBands) || 1) * 3;
      allIncludePassive = false;
    } else {
      allIncludePassive = false;
    }
  }

  const act = classifyManifestationActivation(manifestationSystem);
  let activationExtra = 0;
  if (act.raw === "reaction") activationExtra = 1;
  else if (act.raw === "automatic") activationExtra = 6;
  else if (act.raw === "passive" && base > 0 && !allIncludePassive) activationExtra = 3;

  return {
    base,
    activationExtra,
    totalSuggested: base + activationExtra
  };
}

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

/**
 * Verifica se a Manifestação possui instância ativa de `supernaturalAttack` pronta para rolagem ofensiva.
 */
export function findSupernaturalAttackInstance(manifestation) {
  const sys = manifestation?.system ?? {};
  const instances = Array.isArray(sys.effectInstances) ? sys.effectInstances : [];
  const activeHit = instances.find(
    (inst) => inst && inst.enabled !== false && inst.type === "supernaturalAttack"
  );
  if (activeHit) return activeHit;

  // Fallback legado pré-migração
  if (instances.length === 0 && Number(sys.schemaVersion ?? 1) < 2 && sys.effectType === "supernaturalAttack") {
    return {
      id: "legacy_supernatural_attack",
      type: "supernaturalAttack",
      enabled: true,
      config: {
        damageType: sys.damageType || "physical",
        damageFormula: sys.damageFormula || "2d6",
        skillId: sys.skillScope?.[0] || "channeling",
        range: sys.range || "short",
        lethal: true,
        notes: sys.limitations || ""
      }
    };
  }
  return null;
}

/**
 * Constrói uma "arma virtual" compatível com `openAttackDialog` / `rollWeaponAttack` v0.3
 * a partir de uma Manifestação com efeito `supernaturalAttack`.
 */
export function buildSupernaturalAttackWeapon(manifestation, attackInstance, parentGift = null) {
  const cfg = attackInstance?.config ?? {};
  const skillId = cfg.skillId && ECHOES_CONFIG.skills[cfg.skillId] ? cfg.skillId : "channeling";
  const defaultAttr = ECHOES_CONFIG.skills[skillId]?.defaultAttribute || "spirit";
  const range = cfg.range || manifestation?.system?.dimensions?.range || "short";
  const normalizedRange = ["immediate", "short", "medium", "long", "veryLong"].includes(range)
    ? range
    : "short";

  const rawLethality = Number(cfg.lethality);
  const lethality = Number.isFinite(rawLethality) && rawLethality >= 0
    ? Math.trunc(rawLethality)
    : RULES.defaultLethality;

  return {
    id: `man_atk_${manifestation.id}`,
    name: parentGift ? `${manifestation.name} (${parentGift.name})` : manifestation.name,
    img: manifestation.img || parentGift?.img || "systems/echoes/assets/icons/manifestation.svg",
    type: "weapon",
    system: {
      category: "supernatural",
      firearmSize: null,
      range: normalizedRange,
      attributeId: defaultAttr,
      skillId,
      damageFormula: (cfg.damageFormula || "2d6").trim(),
      damageType: cfg.damageType === "mental" ? "mental" : "physical",
      flatDamageBonus: 0,
      lethality,
      usesAttributeInDamage: false,
      attackBonus: 0,
      equipped: true,
      giftId: manifestation.system?.giftId ?? "",
      traits: [],
      notes: cfg.notes || manifestation.system?.limitations || ""
    }
  };
}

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
export async function triggerManifestationUse(actor, manifestation, { consumeResource = true } = {}) {
  if (!actor || !manifestation) return null;

  const parentGift = manifestation.system?.giftId
    ? actor.items.get(manifestation.system.giftId) ?? null
    : null;

  const check = evaluateManifestationUsage(manifestation, parentGift, actor.system?.combatResources);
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
  const atkInstance = findSupernaturalAttackInstance(manifestation);
  if (atkInstance) {
    const virtualWeapon = buildSupernaturalAttackWeapon(manifestation, atkInstance, parentGift);
    return openAttackDialog(actor, virtualWeapon);
  }

  // Consome recurso de combate quando aplicável (Passivo NUNCA consome ação!)
  let resourceConsumedLabel = null;
  if (consumeResource && actor.isOwner) {
    if (check.activation.consumesReaction && !actor.system.combatResources?.reactionUsed) {
      await actor.update({ "system.combatResources.reactionUsed": true });
      resourceConsumedLabel = game.i18n.localize("ECHOES.Header.reaction");
    } else if (check.activation.consumesAction && !actor.system.combatResources?.mainActionUsed) {
      await actor.update({ "system.combatResources.mainActionUsed": true });
      resourceConsumedLabel = game.i18n.localize("ECHOES.Header.mainAction");
    } else if (check.activation.consumesMovement && !actor.system.combatResources?.movementUsed) {
      await actor.update({ "system.combatResources.movementUsed": true });
      resourceConsumedLabel = game.i18n.localize("ECHOES.Header.movement");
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
