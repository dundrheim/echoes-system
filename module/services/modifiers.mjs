import { CONSEQUENCE_SLOTS, RULES, SEQUELA_AFFECTED_ATTRIBUTES } from "../constants.mjs";
import { resolveEffectIntensityBonus } from "./effects-catalog.mjs";

/**
 * Serviços puros para coleta e resolução de modificadores rastreáveis (v0.3.0).
 * Sem dependência de globais do Foundry para testes unitários isolados.
 *
 * Regras de composição (SPEC v0.3.0 seção 14.3):
 * - Efeitos só atuam quando o Dom pai e a Manifestação estão ativos.
 * - Benefícios da mesma categoria/natureza não se acumulam: aplica-se apenas o maior.
 * - Quando `effectInstances` está presente (ou schemaVersion >= 2), NUNCA aplica o caminho legado
 *   `effectType` simultaneamente para impedir duplicação de bônus.
 * - Efeitos condicionais (`amplifyTest`) sem escopo explícito (atributo ou skill) NÃO concedem
 *   bônus global automático (`scope: all`).
 */

const LEGACY_TO_CANONICAL_REQUEST = Object.freeze({
  testBonus: "testBonus",
  attackBonus: "attackBonus",
  damageBonus: "damageBonus",
  defensePhysicalBonus: "defensePhysicalBonus",
  defenseMentalBonus: "defenseMentalBonus",
  thresholdPhysicalBonus: "thresholdPhysicalBonus",
  thresholdMentalBonus: "thresholdMentalBonus",
  initiativeBonus: "initiativeBonus",
  mobilityBonus: "mobilityBonus",
  maxHpBonus: "maxHpBonus",
  lethalityBonus: "lethalityBonus",
  shiftCapBonus: "lethalityBonus",
  effectiveAttribute: "effectiveAttribute",
  effectiveAttributeThresholds: "effectiveAttributeThresholds",
  // Aliases v0.3 / v1.0 / v1.1 / v2.0
  amplifyTest: "testBonus",
  amplifyDamage: "damageBonus",
  amplifyDefensePhysical: "defensePhysicalBonus",
  amplifyDefenseMental: "defenseMentalBonus",
  strengthenThresholdsPhysical: "thresholdPhysicalBonus",
  strengthenThresholdsMental: "thresholdMentalBonus",
  amplifyInitiative: "initiativeBonus",
  enhancedMobility: "mobilityBonus",
  increaseMaxHP: "maxHpBonus",
  amplifyLethality: "lethalityBonus",
  offensivePotential: "lethalityBonus",
  potencialOfensivo: "lethalityBonus"
});

function normalizeRequestedEffectTypes(effectTypes = []) {
  const set = new Set();
  for (const t of effectTypes) {
    set.add(t);
    if (LEGACY_TO_CANONICAL_REQUEST[t]) {
      set.add(LEGACY_TO_CANONICAL_REQUEST[t]);
    }
  }
  return set;
}

/**
 * Coleta modificadores ativos de Manifestações (suportando instâncias v0.3 e legado v0.1/v0.2 sem duplicação).
 */
export function collectActiveManifestationModifiers(
  items = [],
  {
    effectTypes = ["testBonus", "effectiveAttribute"],
    attributeId = null,
    skillId = null,
    damageType = null,
    weaponCategory = null,
    giftId = null
  } = {}
) {
  const giftMap = new Map();
  for (const item of items) {
    if (item?.type === "gift") {
      giftMap.set(item.id ?? item._id, item);
    }
  }

  const allowedTypes = normalizeRequestedEffectTypes(effectTypes);
  const modifiers = [];

  for (const item of items) {
    if (item?.type !== "manifestation") continue;
    const sys = item.system ?? {};
    if (!sys.active) continue;

    // Se vinculada a um Dom pai, o Dom pai precisa estar ativo
    let giftName = "";
    if (sys.giftId) {
      const parentGift = giftMap.get(sys.giftId);
      if (parentGift) {
        if (!parentGift.system?.active) continue;
        giftName = parentGift.name ?? "";
      }
    }

    const instances = Array.isArray(sys.effectInstances) ? sys.effectInstances : [];
    const useInstancesPath = instances.length > 0 || Number(sys.schemaVersion ?? 1) >= 2;

    if (useInstancesPath) {
      for (const inst of instances) {
        if (!inst || inst.enabled === false) continue;
        const cfg = inst.config ?? {};
        const bonus = inst.type === "enhancedMobility"
          ? Math.max(0, Math.trunc(Number(cfg.rangeBands) || 0))
          : resolveEffectIntensityBonus(cfg);
        if (bonus === 0) continue;

        const baseLabel = sys.label || item.name || "Manifestação";
        const sourceId = `${item.id ?? item._id ?? item.name}:${inst.id}`;

        if (inst.type === "amplifyDefense") {
          const defKind = cfg.defense === "mental" ? "defenseMentalBonus" : "defensePhysicalBonus";
          if (!allowedTypes.has(defKind)) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: defKind,
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "strengthenThresholds") {
          const thrKind = cfg.thresholdKind === "mental" ? "thresholdMentalBonus" : "thresholdPhysicalBonus";
          if (!allowedTypes.has(thrKind)) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: thrKind,
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "amplifyInitiative") {
          if (!allowedTypes.has("initiativeBonus")) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: "initiativeBonus",
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "increaseMaxHP") {
          if (!allowedTypes.has("maxHpBonus")) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: "maxHpBonus",
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "amplifyDamage") {
          if (!allowedTypes.has("damageBonus")) continue;
          if (cfg.damageType && damageType && cfg.damageType !== damageType) continue;
          if (cfg.weaponCategory && weaponCategory && cfg.weaponCategory !== weaponCategory) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: "damageBonus",
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "amplifyTest") {
          const acceptsTest = allowedTypes.has("testBonus") || allowedTypes.has("attackBonus");
          if (!acceptsTest) continue;
          // Regra 14.3: sem escopo configurado (nem atributo nem skill), não aplica bônus global irrestrito
          if (!cfg.attributeId && !cfg.skillId) continue;
          if (cfg.attributeId && cfg.attributeId !== attributeId) continue;
          if (cfg.skillId && cfg.skillId !== skillId) continue;

          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: allowedTypes.has("attackBonus") && !allowedTypes.has("testBonus") ? "attackBonus" : "testBonus",
            giftId: sys.giftId ?? "",
            giftName,
            scope: String(cfg.scope ?? "").trim(),
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "amplifyLethality" || inst.type === "offensivePotential" || inst.type === "potencialOfensivo") {
          if (!allowedTypes.has("lethalityBonus") && !allowedTypes.has("shiftCapBonus")) continue;
          if (cfg.damageType && (!damageType || cfg.damageType !== damageType)) continue;
          if (cfg.weaponCategory && (!weaponCategory || cfg.weaponCategory !== weaponCategory)) continue;
          if (cfg.skillId && (!skillId || cfg.skillId !== skillId)) continue;
          if (cfg.giftOnly && (!giftId || !sys.giftId || sys.giftId !== giftId)) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: "lethalityBonus",
            giftId: sys.giftId ?? "",
            giftName,
            scope: String(cfg.scope ?? "").trim(),
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "effectiveAttribute") {
          // Atributo Efetivo atua em testes do atributo delimitado e SOMENTE afeta Limiares
          // quando explicitamente marcado `appliesToThresholds: true` (Echoes v1.1 §6).
          if (allowedTypes.has("effectiveAttributeThresholds")) {
            if (cfg.appliesToThresholds === true && cfg.attributeId && cfg.attributeId === attributeId) {
              modifiers.push({
                sourceId,
                label: baseLabel,
                value: bonus,
                effectType: "effectiveAttributeThresholds",
                giftId: sys.giftId ?? "",
                giftName,
                gmAllowStack: Boolean(cfg.gmAllowStack)
              });
            }
            if (!allowedTypes.has("effectiveAttribute")) continue;
          }
          if (!allowedTypes.has("effectiveAttribute")) continue;
          if (!cfg.attributeId || cfg.attributeId !== attributeId) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: "effectiveAttribute",
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "enhancedMobility") {
          if (!allowedTypes.has("mobilityBonus")) continue;
          const bands = Math.max(0, Math.trunc(Number(cfg.rangeBands) || 0));
          if (bands === 0) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bands,
            effectType: "mobilityBonus",
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
        }
      }
      continue;
    }

    // Caminho legado (v0.1/v0.2 pré-migração apenas; nunca executado junto com effectInstances)
    if (!allowedTypes.has(sys.effectType)) continue;

    if (sys.attributeScope && attributeId && sys.attributeScope !== attributeId) {
      continue;
    }
    if (sys.attributeScope && !attributeId) {
      continue;
    }

    const skillScope = Array.isArray(sys.skillScope) ? sys.skillScope : [];
    if (skillScope.length > 0 && (!skillId || !skillScope.includes(skillId))) {
      continue;
    }

    const bonus = Number(sys.bonus) || 0;
    if (bonus === 0) continue;

    modifiers.push({
      sourceId: item.id ?? item._id ?? item.name,
      label: sys.label || item.name || "Manifestação",
      value: bonus,
      effectType: sys.effectType,
      giftId: sys.giftId ?? "",
      giftName
    });
  }

  return modifiers;
}

/**
 * Resolve modificadores da mesma categoria (`effectType`) aplicando apenas a maior
 * magnitude positiva (e a maior penalidade negativa, se houver) por categoria.
 */
export function resolveStackedModifiers(modifiers = []) {
  const positivesByCategory = new Map();
  const negativesByCategory = new Map();

  for (const mod of modifiers) {
    const val = Number(mod?.value) || 0;
    if (val === 0) continue;
    const cat = mod.effectType || "generic";
    const bucket = val > 0 ? positivesByCategory : negativesByCategory;
    if (!bucket.has(cat)) bucket.set(cat, []);
    bucket.get(cat).push({ ...mod, value: val });
  }

  const applied = [];
  const suppressed = [];

  for (const list of positivesByCategory.values()) {
    list.sort((a, b) => b.value - a.value);
    applied.push(list[0]);
    for (let i = 1; i < list.length; i++) {
      if (list[i].gmAllowStack) {
        applied.push(list[i]);
      } else {
        suppressed.push(list[i]);
      }
    }
  }

  for (const list of negativesByCategory.values()) {
    list.sort((a, b) => a.value - b.value);
    applied.push(list[0]);
    for (let i = 1; i < list.length; i++) {
      suppressed.push(list[i]);
    }
  }

  const total = applied.reduce((sum, mod) => sum + mod.value, 0);
  return { total, applied, suppressed };
}

/**
 * Calcula a penalidade contextual de Sequelas ativas (v1.0: teto -2, não acumula;
 * recomenda aplicação automática quando o atributo afetado coincide com `attributeId`)
 * ou de Consequências legadas (v0.3: Leve 0, Moderada -1, Severa -2).
 */
export function getConsequencePenalty(sequelasOrWounds = {}, skillId = null, { attributeId = null } = {}) {
  let worstPenalty = 0;
  const sources = [];
  let autoRecommended = false;

  // Caminho v1.0: array de Sequelas descritivas contextuais (máx. -2 total, sem empilhar)
  if (Array.isArray(sequelasOrWounds)) {
    for (const seq of sequelasOrWounds) {
      if (!seq || seq.active === false) continue;
      const pen = Number.isFinite(Number(seq.penaltyMax))
        ? Math.min(0, Math.max(RULES.sequelaMaxPenalty, Math.trunc(Number(seq.penaltyMax))))
        : RULES.sequelaMaxPenalty;
      const affectedAttribute = SEQUELA_AFFECTED_ATTRIBUTES.includes(seq.affectedAttribute)
        ? seq.affectedAttribute
        : "none";
      const matchesAttribute = Boolean(
        attributeId && affectedAttribute !== "none" && affectedAttribute === attributeId
      );
      if (matchesAttribute) autoRecommended = true;
      if (pen < worstPenalty) worstPenalty = pen;
      sources.push({
        slot: seq.id || "sequela",
        label: seq.description || seq.source || "Sequela",
        kind: seq.kind === "mental" ? "mental" : "physical",
        affectedAttribute,
        penalty: pen,
        matchesSkill: false,
        matchesAttribute
      });
    }
    const penalty = Math.max(RULES.sequelaMaxPenalty, worstPenalty);
    return { penalty, sources, autoRecommended };
  }

  // Fallback legado v0.3: objeto wounds { light, moderate, severe }
  for (const slotId of CONSEQUENCE_SLOTS) {
    const slot = sequelasOrWounds?.[slotId];
    if (!slot?.occupied) continue;
    const pen = RULES.consequencePenalties[slotId] ?? 0;
    if (pen === 0) continue;

    const appliesTo = Array.isArray(slot.appliesTo) ? slot.appliesTo : [];
    const matchesSkill = Boolean(skillId && appliesTo.includes(skillId));
    if (matchesSkill) autoRecommended = true;

    if (pen < worstPenalty) {
      worstPenalty = pen;
    }
    sources.push({
      slot: slotId,
      label: slot.description || slot.label || slotId,
      penalty: pen,
      matchesSkill
    });
  }

  const penalty = Math.max(RULES.maxConsequencePenalty, worstPenalty);
  return { penalty, sources, autoRecommended };
}

/** Aplica uma Sequela por categoria pertinente e acrescenta Aflito separadamente. */
export function getActorHealthPenalty(actor, { attributeId = null, skillId = null, includeContextual = false } = {}) {
  const system = actor?.system ?? {};
  const sequelas = Array.isArray(system.sequelas) ? system.sequelas : [];
  const active = sequelas.filter((sequela) => sequela && sequela.active !== false);
  const breakdown = getConsequencePenalty(active.length ? active : system.wounds, skillId, { attributeId });
  const applicable = breakdown.sources.filter((source) => source.matchesAttribute
    || (includeContextual && source.affectedAttribute === "none"));
  const physical = applicable.filter((source) => source.kind === "physical");
  const mental = applicable.filter((source) => source.kind === "mental");
  const byKind = (sources) => Math.min(0, ...sources.map((source) => source.penalty));
  const sequelaPenalty = active.length
    ? byKind(physical) + byKind(mental)
    : includeContextual ? breakdown.penalty : 0;
  const afflictionPenalty = system.mentalHealth?.affliction != null ? -2 : 0;
  return {
    ...breakdown,
    autoRecommended: !active.length && breakdown.autoRecommended,
    penalty: sequelaPenalty + afflictionPenalty
  };
}

const EXTRA_ATTACK_TIER_RANK = Object.freeze({
  none: 0,
  minor: 1,
  major: 2,
  extreme: 3
});

/**
 * Etapa 1 — Resolve a capacidade efetiva de `Ataque Adicional` de um ator a partir de seus Dons/Manifestações ativos.
 * Múltiplos Dons/Manifestações com `extraAttack` NÃO empilham usos nem concedem mais de 1 ataque extra por turno:
 * prevalece a maior intensidade ativa (`extreme` > `major` > `minor`).
 */
export function resolveActorExtraAttackCapability(items = []) {
  const list = Array.isArray(items) ? items : Array.from(items ?? []);
  const giftMap = new Map();
  for (const item of list) {
    if (item?.type === "gift") giftMap.set(item.id ?? item._id, item);
  }

  let bestTier = "none";
  let sourceLabel = "";
  let sourceCount = 0;

  for (const item of list) {
    if (item?.type !== "manifestation" || !item.system?.active) continue;
    const parentGift = item.system.giftId ? giftMap.get(item.system.giftId) : null;
    if (parentGift && !parentGift.system?.active) continue;

    const instances = Array.isArray(item.system.effectInstances) ? item.system.effectInstances : [];
    for (const inst of instances) {
      if (!inst || inst.enabled === false || inst.type !== "extraAttack") continue;
      const tier = ["minor", "major", "extreme"].includes(inst.config?.intensity)
        ? inst.config.intensity
        : "minor";
      sourceCount += 1;
      if (EXTRA_ATTACK_TIER_RANK[tier] > EXTRA_ATTACK_TIER_RANK[bestTier]) {
        bestTier = tier;
        sourceLabel = parentGift ? `${item.name} (${parentGift.name})` : (item.name || "Ataque Adicional");
      }
    }
  }

  if (bestTier === "none") {
    return {
      hasCapability: false,
      tier: null,
      sceneCap: null,
      perTurnCap: null,
      hitPenalty: RULES.extraAttackHitPenalty,
      sourceLabel: "",
      sourceCount: 0
    };
  }

  return {
    hasCapability: true,
    tier: bestTier,
    sceneCap: null,
    perTurnCap: 1,
    hitPenalty: RULES.extraAttackHitPenalty,
    sourceLabel,
    sourceCount
  };
}

/**
 * Avalia elegibilidade de realizar um Ataque Adicional de Manifestação neste momento (3.1.2 M3 / CAND-ATAQUE-ADICIONAL-01).
 * - Bloqueia em Reações, AoO, Duelos, Golpe Decisivo e Ataques em Área.
 * - Permite no máximo 1 Ataque Adicional por turno próprio, partilhado entre todas as fontes,
 *   exigindo ataque convencional elegível já confirmado no turno e respeitando o teto de 4 execuções.
 * - Permite exceção explícita do GM apenas para monstros/NPCs (`isMonsterGmOverride`).
 */
export function evaluateExtraAttackAvailability({
  capability = null,
  state = {},
  context = "mainAttack",
  isMonsterGmOverride = false,
  inCombat = true,
  isOwnTurn = true
} = {}) {
  const blockedContexts = new Set(["reaction", "aoo", "duel", "decisiveBlow", "areaAttack"]);
  if (blockedContexts.has(context)) {
    return {
      available: false,
      hitPenalty: RULES.extraAttackHitPenalty,
      usesRemainingInScene: 0,
      reason: "blockedContext"
    };
  }

  if (isMonsterGmOverride) {
    return {
      available: true,
      hitPenalty: RULES.extraAttackHitPenalty,
      usesRemainingInScene: null,
      reason: null,
      isGmOverride: true
    };
  }

  if (!capability?.hasCapability) {
    return {
      available: false,
      hitPenalty: RULES.extraAttackHitPenalty,
      usesRemainingInScene: 0,
      reason: "noCapability"
    };
  }

  if (inCombat) {
    if (!isOwnTurn) {
      return {
        available: false,
        hitPenalty: RULES.extraAttackHitPenalty,
        usesRemainingInScene: null,
        reason: "notOwnTurn"
      };
    }

    if (Boolean(state?.extraAttackUsedThisTurn)) {
      return {
        available: false,
        hitPenalty: RULES.extraAttackHitPenalty,
        usesRemainingInScene: null,
        reason: "usedThisTurn"
      };
    }

    if (!state?.eligibleAttackId) {
      return {
        available: false,
        hitPenalty: RULES.extraAttackHitPenalty,
        usesRemainingInScene: null,
        reason: "requiresEligibleAttack"
      };
    }

    const totalExecutions = (Math.trunc(Number(state?.mainUsed) || 0))
      + (Math.trunc(Number(state?.extraActionsUsed) || 0))
      + (state?.extraAttackUsedThisTurn ? 1 : 0);
    if (totalExecutions >= 4) {
      return {
        available: false,
        hitPenalty: RULES.extraAttackHitPenalty,
        usesRemainingInScene: null,
        reason: "turnExecutionCapReached"
      };
    }
  }

  return {
    available: true,
    hitPenalty: RULES.extraAttackHitPenalty,
    usesRemainingInScene: null,
    reason: null
  };
}

/**
 * Resolve a Letalidade Efetiva de uma arma/ataque/manifestação (Echoes v2.0 §2.5):
 * Letalidade Efetiva = letalidadeBase + maior modificador aplicável de `Ampliar Letalidade`
 * (também aceita instâncias legadas `offensivePotential` / `potencialOfensivo` sem duplicação).
 * - Respeita filtros de escopo (`weaponCategory`, `damageType`, `skillId`, `giftId`).
 * - Não empilha instâncias equivalentes (prevalece o maior; preserva exceção `gmAllowStack`).
 * - Manifestações inativas ou de Dons inativos são ignoradas automaticamente.
 */
export function resolveEffectiveLethality(
  items = [],
  {
    baseLethality = RULES.defaultLethality,
    damageType = null,
    weaponCategory = null,
    skillId = null,
    giftId = null
  } = {}
) {
  const parsedBase = Number(baseLethality);
  const safeBase = Number.isFinite(parsedBase)
    ? Math.max(0, Math.trunc(parsedBase))
    : RULES.defaultLethality;

  const raw = collectActiveManifestationModifiers(Array.from(items ?? []), {
    effectTypes: ["lethalityBonus"],
    damageType,
    weaponCategory,
    skillId,
    giftId
  });
  const resolved = resolveStackedModifiers(raw);
  const bonus = Math.max(0, Math.trunc(Number(resolved.total) || 0));

  return {
    baseLethality: safeBase,
    bonus,
    effectiveLethality: safeBase + bonus,
    applied: resolved.applied,
    suppressed: resolved.suppressed
  };
}

/**
 * Alias retrocompatível (v1.1 → v2.0) para `resolveEffectiveLethality`.
 */
export function resolveEffectiveShiftCap(
  items = [],
  {
    baseCap = RULES.defaultLethality,
    baseLethality = null,
    damageType = null,
    weaponCategory = null,
    skillId = null,
    giftId = null
  } = {}
) {
  const res = resolveEffectiveLethality(items, {
    baseLethality: baseLethality !== null && baseLethality !== undefined ? baseLethality : baseCap,
    damageType,
    weaponCategory,
    skillId,
    giftId
  });
  return {
    baseCap: res.baseLethality,
    baseLethality: res.baseLethality,
    bonus: res.bonus,
    effectiveCap: res.effectiveLethality,
    effectiveLethality: res.effectiveLethality,
    applied: res.applied,
    suppressed: res.suppressed
  };
}
