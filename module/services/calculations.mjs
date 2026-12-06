import { ATTRIBUTE_IDS, SKILL_IDS, RULES, AGENT_LEVEL_TABLE } from "../constants.mjs";
import { collectActiveManifestationModifiers, resolveStackedModifiers } from "./modifiers.mjs";

/**
 * Serviços puros de cálculos derivados do Echoes (v0.3.0).
 * Sem dependência de globais do Foundry para testes unitários isolados.
 *
 * Regras v0.3.0:
 * - Armadura equipada aumenta os LIMIARES Físicos (L/M/S/C), JAMAIS a Defesa.
 * - Limiar Crítico = Severa + 3 (base 15 + Físico ou 15 + Espírito).
 * - Atributos e Skills aceitam valores excepcionais do GM (>= 0) sem clamp oculto.
 */

export function clampNumber(value, min, max) {
  const num = Number(value);
  if (Number.isNaN(num)) return min;
  return Math.min(max, Math.max(min, num));
}

export function calculateDefenseBase(attributeValue) {
  const attr = Number(attributeValue) || 0;
  return RULES.defenseBase + attr;
}

/**
 * Calcula PV máximos automáticos de Personagens Completos pelo Modelo C (Echoes v2.0.1):
 * - pvBaseAuto = 4 + Math.floor((fisicoBase + espiritoBase) / 3)
 * - pvMax = Math.max(1, pvBaseAuto + bonusDons + gmBonus)
 * Usa exclusivamente os ranks BASE de Físico e Espírito (nunca Atributo Efetivo temporário).
 */
export function calculateMaxPV({ fisico = 0, espirito = 0, bonusDons = 0, gmBonus = 0 } = {}) {
  const safeFisico = Math.max(0, Math.trunc(Number(fisico) || 0));
  const safeEspirito = Math.max(0, Math.trunc(Number(espirito) || 0));
  const safeDons = Math.trunc(Number(bonusDons) || 0);
  const safeGm = Math.trunc(Number(gmBonus) || 0);
  const baseAuto = RULES.hpModelCBase + Math.floor((safeFisico + safeEspirito) / RULES.hpModelCDivisor);
  const max = Math.max(RULES.hpMinMax, baseAuto + safeDons + safeGm);
  return {
    baseAuto,
    bonusDons: safeDons,
    gmBonus: safeGm,
    max
  };
}

/**
 * Calcula a Resistência derivada (RF / RM) na v1.1/v2.0:
 * RF = Math.round(Físico × 0,6) | RM = Math.round(Espírito × 0,6).
 * Valor derivado apenas (jamais recurso/reserva/atributo editável).
 */
export function calculateResistance(attributeValue) {
  const attr = Math.max(0, Number(attributeValue) || 0);
  return Math.round(attr * RULES.resistanceAttributeMultiplier);
}

/**
 * Calcula o Limiar de Resistência (LR) único e o Golpe Debilitante (2 × LR) — Echoes v2.0 (§2.1):
 * - `resistance = Math.round(effectiveAttr × 0,6)`
 * - `lr = (overrideLr ?? (9 + resistance)) + bonus` (armadura + Fortalecer Limiares somam ao LR)
 * - `debilitating = lr × 2` (sempre derivado automaticamente do LR final!)
 */
export function calculateResistanceThreshold(
  attributeValue,
  { bonus = 0, overrideLr = null, effectiveAttributeBonus = 0 } = {}
) {
  const effectiveAttr = Math.max(0, (Number(attributeValue) || 0) + (Number(effectiveAttributeBonus) || 0));
  const resistance = calculateResistance(effectiveAttr);
  const extra = Number(bonus) || 0;
  const hasOverride = overrideLr !== null && overrideLr !== undefined && Number.isFinite(Number(overrideLr));
  const baseLr = hasOverride ? Math.max(0, Math.trunc(Number(overrideLr))) : (RULES.resistanceThresholdBase + resistance);
  const lr = Math.max(0, baseLr + extra);
  const debilitating = lr * RULES.debilitatingMultiplier;

  return {
    resistance,
    baseLr,
    lr,
    debilitating
  };
}

/**
 * Calcula Limiar de Resistência (LR) e Golpe Debilitante (2 × LR) mantendo aliases legados
 * (`major`, `severe`, `rupture`, `light`, `moderate`, `critical`) apenas para compatibilidade
 * de leitura com documentos/cards pré-v2.0.
 */
export function calculateThresholds(
  attributeValue,
  { bonus = 0, overrides = null, effectiveAttributeBonus = 0 } = {}
) {
  const overrideLr = overrides?.lr ?? overrides?.major ?? overrides?.moderate ?? null;
  const res = calculateResistanceThreshold(attributeValue, {
    bonus,
    overrideLr,
    effectiveAttributeBonus
  });
  const lr = res.lr;
  const debilitating = res.debilitating;

  return {
    lr,
    debilitating,
    resistance: res.resistance,
    // Aliases legados de leitura (v1.1 / v0.3)
    major: lr,
    severe: lr + RULES.damageEscalationStep,
    rupture: debilitating,
    light: Math.max(0, lr - RULES.damageEscalationStep),
    moderate: lr,
    critical: debilitating
  };
}

export function calculateCharacterInitiativeBonus(reflexes, perception, manifestationBonus = 0) {
  return (Number(reflexes) || 0) + (Number(perception) || 0) + (Number(manifestationBonus) || 0);
}

export function calculateSpentPoints(valuesMap, allowedKeys) {
  if (!valuesMap || typeof valuesMap !== "object") return 0;
  return allowedKeys.reduce((acc, key) => acc + (Number(valuesMap[key]) || 0), 0);
}

/**
 * Calcula os orçamentos oficiais de Atributos e Skills para um Nível de Agente (Fase H2.1).
 * Níveis 1–10 seguem exatamente AGENT_LEVEL_TABLE; níveis extraordinários do GM (>10)
 * extrapolam sem truncar (+1 Atributo em níveis ímpares, +2 Skills por nível).
 * Overrides opcionais do GM substituem o orçamento calculado sem alterar stats já comprados.
 */
export function getAgentLevelBudgets(
  level = RULES.agentLevelMin,
  { attributeBudgetOverride = null, skillBudgetOverride = null } = {}
) {
  const parsed = Math.trunc(Number(level));
  const safeLevel = Number.isFinite(parsed) && parsed >= RULES.agentLevelMin ? parsed : RULES.agentLevelMin;

  const tableRow = AGENT_LEVEL_TABLE[safeLevel];
  const baseAttrBudget = tableRow
    ? tableRow.attributeBudget
    : AGENT_LEVEL_TABLE[RULES.agentLevelMax].attributeBudget + Math.floor((safeLevel - RULES.agentLevelMax + 1) / 2);
  const baseSkillBudget = tableRow
    ? tableRow.skillBudget
    : RULES.creationSkillBudget + (safeLevel - 1) * 2;

  const hasAttrOverride = attributeBudgetOverride !== null && attributeBudgetOverride !== undefined && Number.isFinite(Number(attributeBudgetOverride));
  const hasSkillOverride = skillBudgetOverride !== null && skillBudgetOverride !== undefined && Number.isFinite(Number(skillBudgetOverride));

  return {
    level: safeLevel,
    attributeBudget: hasAttrOverride ? Math.max(0, Math.trunc(Number(attributeBudgetOverride))) : baseAttrBudget,
    skillBudget: hasSkillOverride ? Math.max(0, Math.trunc(Number(skillBudgetOverride))) : baseSkillBudget,
    baseAttributeBudget: baseAttrBudget,
    baseSkillBudget: baseSkillBudget,
    allowAttributeFive: safeLevel >= 2,
    maxAttributeAtCreation: safeLevel <= 1 ? RULES.creationMaxAttribute : null,
    allowSkillFive: safeLevel >= 2,
    maxSkillsAtFour: safeLevel <= 1 ? RULES.creationMaxSkillsAtFour : null,
    isExtraordinaryLevel: safeLevel > RULES.agentLevelMax,
    hasOverride: hasAttrOverride || hasSkillOverride
  };
}

export function calculateGiftPmMax(degree) {
  const clamped = clampNumber(degree ?? RULES.giftDegreeMin, RULES.giftDegreeMin, RULES.giftDegreeMax);
  return clamped * RULES.pmPerDegree;
}

export function calculateGiftPmSummary(degree, manifestations = []) {
  const max = calculateGiftPmMax(degree);
  const spent = manifestations.reduce((sum, m) => {
    const cost = Number(m?.system?.pmCost ?? m?.pmCost ?? 0);
    return sum + (Number.isFinite(cost) && cost > 0 ? cost : 0);
  }, 0);
  const remaining = max - spent;
  return {
    max,
    spent,
    remaining,
    overBudget: spent > max
  };
}

/**
 * Lê o bônus de proteção de limiar de um item `armor` (v0.3).
 * Faz fallback somente de leitura para o campo legado se o campo novo não existir em objeto não migrado,
 * JAMAIS somando ambos.
 */
export function getArmorThresholdBonusValue(armorItem, kind = "physical") {
  const sys = armorItem?.system ?? {};
  if (kind === "mental") {
    if (sys.mentalThresholdBonus !== undefined && sys.mentalThresholdBonus !== null) {
      return Math.max(0, Number(sys.mentalThresholdBonus) || 0);
    }
    return Math.max(0, Number(sys.mentalDefenseBonus) || 0);
  }

  if (sys.physicalThresholdBonus !== undefined && sys.physicalThresholdBonus !== null) {
    return Math.max(0, Number(sys.physicalThresholdBonus) || 0);
  }
  return Math.max(0, Number(sys.physicalDefenseBonus) || 0);
}

/**
 * Maior bônus de armadura equipada aplicável aos LIMIARES (não empilha múltiplos coletes por padrão).
 */
export function calculateArmorThresholdBonus(items = [], kind = "physical") {
  let best = 0;
  let sourceName = null;

  for (const item of items) {
    if (item?.type !== "armor" || !item?.system?.equipped) continue;
    const bonus = getArmorThresholdBonusValue(item, kind);
    if (bonus > best) {
      best = bonus;
      sourceName = item.name ?? null;
    }
  }

  return { bonus: best, sourceName };
}

/**
 * Compatibilidade explícita v0.3: armadura equipada NÃO acrescenta à Defesa.
 * @deprecated Na v0.3 armaduras aplicam-se aos Limiares via calculateArmorThresholdBonus.
 */
export function calculateArmorDefenseBonus() {
  return { bonus: 0, sourceName: null };
}

/**
 * Calcula todos os valores derivados de um personagem (Actor.type === "character")
 * sem mutar valores-fonte e sem truncar atributos/skills excepcionais.
 */
export function calculateCharacterDerived(system, items = []) {
  const attributes = system?.attributes ?? {};
  const skills = system?.skills ?? {};
  const overrides = system?.overrides ?? {};
  const creation = system?.characterCreation ?? {};

  const physical = Number(attributes.physical) || 0;
  const reflexes = Number(attributes.reflexes) || 0;
  const spirit = Number(attributes.spirit) || 0;
  const perception = Number(skills.perception) || 0;

  // Modificadores ativos de Manifestações (v0.3: separados por natureza sem duplicação)
  const physDefMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: ["defensePhysicalBonus"] })
  );
  const mentDefMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: ["defenseMentalBonus"] })
  );
  const physThrMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: ["thresholdPhysicalBonus"] })
  );
  const mentThrMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: ["thresholdMentalBonus"] })
  );
  const initMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: ["initiativeBonus"] })
  );
  const mobilityMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: ["mobilityBonus"] })
  );
  const maxHpMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: ["maxHpBonus"] })
  );

  // PV Modelo C (v2.0.1): 4 + floor((FísicoBase + EspíritoBase)/3) + maior bônus passivo de Dom + pvGmBonus (piso 1; NUNCA cura ao aumentar máximo)
  // Usa exclusivamente os ranks BASE de Físico e Espírito (Atributo Efetivo temporário não altera pvMax).
  const pvGmBonus = Math.trunc(Number(system?.pvGmBonus ?? 0));
  const legacyHpModifier = Math.trunc(Number(system?.hp?.modifier ?? 0));
  const totalGmBonus = pvGmBonus + legacyHpModifier;
  const pvModel = calculateMaxPV({
    fisico: physical,
    espirito: spirit,
    bonusDons: maxHpMods.total,
    gmBonus: totalGmBonus
  });
  const hpBase = pvModel.baseAuto;
  const hpModifier = totalGmBonus;
  const hpMax = pvModel.max;
  const hpRawVal = system?.hp?.value !== undefined && system?.hp?.value !== null
    ? Math.trunc(Number(system.hp.value))
    : hpMax;
  const hpCurrent = clampNumber(Number.isFinite(hpRawVal) ? hpRawVal : hpMax, 0, hpMax);
  const activeSequelas = Array.isArray(system?.sequelas)
    ? system.sequelas.filter((s) => s && s.active !== false)
    : [];

  const initiativeBase = calculateCharacterInitiativeBonus(reflexes, perception, 0);
  const initiativeBonus = initiativeBase + initMods.total;

  // Defesas v0.3: Base + Manifestações de Defesa (NUNCA Armadura)
  const physicalDefenseBase = overrides.physicalDefense ?? calculateDefenseBase(reflexes);
  const mentalDefenseBase = overrides.mentalDefense ?? calculateDefenseBase(spirit);

  const physicalDefenseFinal = physicalDefenseBase + physDefMods.total;
  const mentalDefenseFinal = mentalDefenseBase + mentDefMods.total;

  // Atributo Efetivo explicitamente aplicável a Limiares (NUNCA amplificações contextuais comuns!)
  const physEffAttrMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, {
      effectTypes: ["effectiveAttributeThresholds"],
      attributeId: "physical"
    })
  );
  const mentEffAttrMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, {
      effectTypes: ["effectiveAttributeThresholds"],
      attributeId: "spirit"
    })
  );

  // Armaduras e Fortalecer Limiares v2.0: somam DIRETAMENTE ao LR antes do cálculo de 2 × LR
  const physicalArmor = calculateArmorThresholdBonus(items, "physical");
  const mentalArmor = calculateArmorThresholdBonus(items, "mental");

  const physThresholdTotalBonus = physicalArmor.bonus + physThrMods.total;
  const mentThresholdTotalBonus = mentalArmor.bonus + mentThrMods.total;

  const physicalThresholdsBase = calculateThresholds(physical, {
    bonus: 0,
    overrides: overrides.physicalThresholds,
    effectiveAttributeBonus: physEffAttrMods.total
  });
  const mentalThresholdsBase = calculateThresholds(spirit, {
    bonus: 0,
    overrides: overrides.mentalThresholds,
    effectiveAttributeBonus: mentEffAttrMods.total
  });

  const physicalFinal = calculateThresholds(physical, {
    bonus: physThresholdTotalBonus,
    overrides: overrides.physicalThresholds,
    effectiveAttributeBonus: physEffAttrMods.total
  });
  const mentalFinal = calculateThresholds(spirit, {
    bonus: mentThresholdTotalBonus,
    overrides: overrides.mentalThresholds,
    effectiveAttributeBonus: mentEffAttrMods.total
  });

  const physicalThresholds = {
    ...physicalFinal,
    base: physicalThresholdsBase,
    armor: physicalArmor.bonus,
    armorSource: physicalArmor.sourceName,
    manifestation: physThrMods.total
  };

  const mentalThresholds = {
    ...mentalFinal,
    base: mentalThresholdsBase,
    armor: mentalArmor.bonus,
    armorSource: mentalArmor.sourceName,
    manifestation: mentThrMods.total
  };

  const spentAttributePoints = calculateSpentPoints(attributes, ATTRIBUTE_IDS);
  const spentSkillPoints = calculateSpentPoints(skills, SKILL_IDS);

  const levelInfo = getAgentLevelBudgets(system?.level ?? RULES.agentLevelMin, {
    attributeBudgetOverride: creation.attributeBudgetOverride ?? null,
    skillBudgetOverride: creation.skillBudgetOverride ?? null
  });

  // Se não houver nível explícito em objeto legado parcial com orçamento customizado, preserva compatibilidade
  const attributeBudget =
    system?.level === undefined && creation.attributeBudget !== undefined
      ? Number(creation.attributeBudget)
      : levelInfo.attributeBudget;
  const skillBudget =
    system?.level === undefined && creation.skillBudget !== undefined
      ? Number(creation.skillBudget)
      : levelInfo.skillBudget;

  const remainingAttributePoints = attributeBudget - spentAttributePoints;
  const remainingSkillPoints = skillBudget - spentSkillPoints;

  const skillsAtFour = SKILL_IDS.filter((id) => (Number(skills[id]) || 0) === 4).length;
  const hasSkillFive = SKILL_IDS.some((id) => (Number(skills[id]) || 0) >= 5);

  return {
    initiativeBonus,
    initiativeBase,
    initiativeManifestation: initMods.total,
    mobilityBonusBands: mobilityMods.total,
    hp: {
      base: hpBase,
      baseAuto: hpBase,
      gmBonus: totalGmBonus,
      pvGmBonus,
      modifier: hpModifier,
      giftBonus: maxHpMods.total,
      appliedMods: maxHpMods.applied,
      suppressedMods: maxHpMods.suppressed,
      max: hpMax,
      value: hpCurrent
    },
    guard: {
      high: system?.guard?.high !== false,
      ignoreGuard: Boolean(system?.guard?.ignoreGuard)
    },
    sequelas: {
      activeCount: activeSequelas.length,
      maxPenalty: activeSequelas.length > 0 ? RULES.sequelaMaxPenalty : 0
    },
    defenses: {
      physical: {
        base: physicalDefenseBase,
        armor: 0,
        armorSource: null,
        manifestation: physDefMods.total,
        total: physicalDefenseFinal,
        isOverridden: overrides.physicalDefense !== null && overrides.physicalDefense !== undefined
      },
      mental: {
        base: mentalDefenseBase,
        armor: 0,
        armorSource: null,
        manifestation: mentDefMods.total,
        total: mentalDefenseFinal,
        isOverridden: overrides.mentalDefense !== null && overrides.mentalDefense !== undefined
      }
    },
    thresholds: {
      physical: physicalThresholds,
      mental: mentalThresholds
    },
    rf: physicalThresholdsBase.resistance,
    rm: mentalThresholdsBase.resistance,
    lr: {
      physical: physicalThresholds.lr,
      mental: mentalThresholds.lr
    },
    debilitating: {
      physical: physicalThresholds.debilitating,
      mental: mentalThresholds.debilitating
    },
    resistance: {
      physical: physicalThresholdsBase.resistance,
      mental: mentalThresholdsBase.resistance
    },
    progression: {
      level: levelInfo.level,
      isExtraordinaryLevel: levelInfo.isExtraordinaryLevel,
      allowAttributeFive: levelInfo.allowAttributeFive,
      maxAttributeAtCreation: levelInfo.maxAttributeAtCreation,
      allowSkillFive: levelInfo.allowSkillFive,
      hasOverride: levelInfo.hasOverride,
      spentAttributePoints,
      attributeBudget,
      remainingAttributePoints,
      overAttributeBudget: remainingAttributePoints < 0,
      exceededAttributePoints: remainingAttributePoints < 0 ? Math.abs(remainingAttributePoints) : 0,
      spentSkillPoints,
      skillBudget,
      remainingSkillPoints,
      overSkillBudget: remainingSkillPoints < 0,
      exceededSkillPoints: remainingSkillPoints < 0 ? Math.abs(remainingSkillPoints) : 0
    },
    creation: {
      spentAttributePoints,
      attributeBudget,
      remainingAttributePoints,
      overAttributeBudget: remainingAttributePoints < 0,
      spentSkillPoints,
      skillBudget,
      remainingSkillPoints,
      overSkillBudget: remainingSkillPoints < 0,
      skillsAtFour,
      hasSkillFive
    }
  };
}

/**
 * Calcula todos os valores derivados de um NPC/Criatura (`Actor.type === "npc"`) na v2.0 (DRY):
 * - LR Físico e Mental editáveis diretamente pelo GM, somando armaduras equipadas e `Fortalecer Limiares`.
 * - Golpe Debilitante (`2 × LR`) sempre derivado automaticamente do LR final.
 * - PV editáveis livremente + bônus de Dom `increaseMaxHP` + flag `supernaturalResilience`.
 */
export function calculateNpcDerived(system, items = []) {
  const maxHpMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: ["maxHpBonus"] })
  );
  const physThrMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: ["thresholdPhysicalBonus"] })
  );
  const mentThrMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: ["thresholdMentalBonus"] })
  );
  const physicalArmor = calculateArmorThresholdBonus(items, "physical");
  const mentalArmor = calculateArmorThresholdBonus(items, "mental");

  const hpBase = Math.max(0, Math.trunc(Number(system?.hp?.base ?? RULES.npcHpBaseDefault)));
  const hpModifier = Math.trunc(Number(system?.hp?.modifier ?? 0));
  const hpGiftBonus = Math.max(0, Math.trunc(Number(maxHpMods.total) || 0));
  const hpMax = Math.max(0, hpBase + hpGiftBonus + hpModifier);
  const hpValue = Math.min(hpMax, Math.max(0, Math.trunc(Number(system?.hp?.value ?? hpMax))));

  const rawPhys = system?.thresholds?.physical ?? {};
  const rawMent = system?.thresholds?.mental ?? {};
  const basePhysLr = Math.max(0, Math.trunc(Number(rawPhys.lr ?? rawPhys.major ?? rawPhys.moderate ?? RULES.resistanceThresholdBase)));
  const baseMentLr = Math.max(0, Math.trunc(Number(rawMent.lr ?? rawMent.major ?? rawMent.moderate ?? RULES.resistanceThresholdBase)));

  const physLr = Math.max(0, basePhysLr + physicalArmor.bonus + physThrMods.total);
  const mentLr = Math.max(0, baseMentLr + mentalArmor.bonus + mentThrMods.total);
  const physDebilitating = physLr * RULES.debilitatingMultiplier;
  const mentDebilitating = mentLr * RULES.debilitatingMultiplier;

  const activeSequelas = Array.isArray(system?.sequelas)
    ? system.sequelas.filter((s) => s && s.active !== false)
    : [];

  return {
    isExtra: system?.npc?.category === "extra",
    supernaturalResilience: Boolean(system?.npc?.supernaturalResilience),
    usesSharedSlots: false,
    hp: {
      base: hpBase,
      modifier: hpModifier,
      giftBonus: hpGiftBonus,
      max: hpMax,
      value: hpValue
    },
    guard: {
      high: system?.guard?.high !== false,
      ignoreGuard: Boolean(system?.guard?.ignoreGuard)
    },
    lr: {
      physical: physLr,
      mental: mentLr
    },
    debilitating: {
      physical: physDebilitating,
      mental: mentDebilitating
    },
    thresholds: {
      physical: {
        lr: physLr,
        debilitating: physDebilitating,
        baseLr: basePhysLr,
        armor: physicalArmor.bonus,
        armorSource: physicalArmor.sourceName,
        manifestation: physThrMods.total,
        major: physLr,
        severe: physLr + RULES.damageEscalationStep,
        rupture: physDebilitating
      },
      mental: {
        lr: mentLr,
        debilitating: mentDebilitating,
        baseLr: baseMentLr,
        armor: mentalArmor.bonus,
        armorSource: mentalArmor.sourceName,
        manifestation: mentThrMods.total,
        major: mentLr,
        severe: mentLr + RULES.damageEscalationStep,
        rupture: mentDebilitating
      }
    },
    sequelas: {
      activeCount: activeSequelas.length,
      maxPenalty: activeSequelas.length > 0 ? RULES.sequelaMaxPenalty : 0
    }
  };
}

function roundCoord(value) {
  return Number(Number(value).toFixed(2));
}

function computeRadarRingLevels(scaleMax) {
  const max = Math.max(1, Math.trunc(Number(scaleMax) || 1));
  if (max <= 6) {
    return Array.from({ length: max }, (_, idx) => idx + 1);
  }
  const step = Math.max(1, Math.ceil(max / 5));
  const levels = [];
  for (let v = step; v < max; v += step) {
    levels.push(v);
  }
  if (!levels.includes(max)) {
    levels.push(max);
  }
  return levels;
}

/**
 * Gera os dados geométricos efêmeros (jamais persistidos no Actor) para o Radar Chart
 * pentagonal dos 5 Atributos em sentido horário (FIS no vértice superior: FIS, REF, INT, PRE, ESP).
 *
 * - Usa `RULES.attributeMax` por padrão (sem hardcode; adapta-se automaticamente se mudar para 0–5).
 * - Expande dinamicamente a escala quando houver Atributos extraordinários acima do máximo convencional.
 */
export function buildAttributeRadarData(
  attributes = [],
  {
    conventionalMax = RULES.attributeMax,
    width = 320,
    height = 296,
    centerX = 160,
    centerY = 156,
    radius = 96,
    labelOffset = 22
  } = {}
) {
  const safeConventionalMax = Math.max(1, Math.trunc(Number(conventionalMax) || RULES.attributeMax || 3));

  // Normaliza entrada (array de attributeList ou mapa { physical, reflexes, ... }) preservando ordem canônica
  const byId = new Map();
  if (Array.isArray(attributes)) {
    for (const entry of attributes) {
      if (entry?.id) byId.set(entry.id, entry);
    }
  } else if (attributes && typeof attributes === "object") {
    for (const id of ATTRIBUTE_IDS) {
      byId.set(id, { id, value: attributes[id] });
    }
  }

  const orderedEntries = ATTRIBUTE_IDS.map((id) => {
    const raw = byId.get(id) ?? {};
    const numVal = Number(raw.value);
    const value = Number.isFinite(numVal) ? Math.max(0, numVal) : 0;
    return {
      id,
      short: String(raw.short ?? id.slice(0, 3).toUpperCase()),
      label: String(raw.label ?? id),
      value,
      isExtraordinary: Boolean(raw.isExtraordinary ?? value > safeConventionalMax)
    };
  });

  const maxAttrValue = orderedEntries.reduce((acc, item) => Math.max(acc, item.value), 0);
  const scaleMax = Math.max(safeConventionalMax, Math.ceil(maxAttrValue));
  const isExpanded = maxAttrValue > safeConventionalMax;
  const axisCount = orderedEntries.length;

  const vertexPoint = (index, dist) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / axisCount;
    return {
      x: roundCoord(centerX + Math.cos(angle) * dist),
      y: roundCoord(centerY + Math.sin(angle) * dist),
      cos: Math.cos(angle),
      sin: Math.sin(angle)
    };
  };

  const buildPentagonPoints = (dist) =>
    orderedEntries
      .map((_, idx) => {
        const pt = vertexPoint(idx, dist);
        return `${pt.x},${pt.y}`;
      })
      .join(" ");

  const ringLevels = computeRadarRingLevels(scaleMax);
  const rings = ringLevels.map((level) => {
    const ratio = level / scaleMax;
    const dist = radius * ratio;
    const topPt = vertexPoint(0, dist);
    return {
      value: level,
      ratio: roundCoord(ratio),
      points: buildPentagonPoints(dist),
      labelX: roundCoord(topPt.x + 6),
      labelY: roundCoord(topPt.y + 3),
      isOuter: level === scaleMax,
      isConventionalBoundary: level === safeConventionalMax
    };
  });

  const conventionalBoundaryPoints = isExpanded
    ? buildPentagonPoints(radius * (safeConventionalMax / scaleMax))
    : null;

  const axes = orderedEntries.map((entry, idx) => {
    const outer = vertexPoint(idx, radius);
    const labelPos = vertexPoint(idx, radius + labelOffset);
    const valueRatio = scaleMax > 0 ? Math.min(1, entry.value / scaleMax) : 0;
    const valPt = vertexPoint(idx, radius * valueRatio);

    let textAnchor = "middle";
    if (labelPos.cos > 0.35) textAnchor = "start";
    else if (labelPos.cos < -0.35) textAnchor = "end";

    // Pequeno ajuste vertical para rótulos laterais/inferiores manterem equilíbrio óptico
    const labelY = idx === 0
      ? roundCoord(labelPos.y - 2)
      : (labelPos.sin > 0.5 ? roundCoord(labelPos.y + 4) : roundCoord(labelPos.y + 3));
    const labelX = textAnchor === "start"
      ? roundCoord(outer.x + 12)
      : textAnchor === "end"
        ? roundCoord(outer.x - 12)
        : labelPos.x;

    return {
      id: entry.id,
      short: entry.short,
      label: entry.label,
      value: entry.value,
      tooltip: `${entry.label}: ${entry.value}`,
      isExtraordinary: entry.isExtraordinary,
      spokeX: outer.x,
      spokeY: outer.y,
      labelX,
      labelY,
      textAnchor,
      pointX: valPt.x,
      pointY: valPt.y
    };
  });

  const polygonPoints = axes.map((a) => `${a.pointX},${a.pointY}`).join(" ");

  return {
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    centerX,
    centerY,
    radius,
    scaleMin: 0,
    scaleMax,
    conventionalMax: safeConventionalMax,
    isExpanded,
    rings,
    conventionalBoundaryPoints,
    axes,
    polygonPoints
  };
}
