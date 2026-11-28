import { ATTRIBUTE_IDS, SKILL_IDS, RULES } from "../constants.mjs";

/**
 * Serviços puros de cálculos derivados do Echoes.
 * Sem dependência de globais do Foundry para facilitar testes unitários isolados.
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

export function calculateThresholds(attributeValue) {
  const attr = Number(attributeValue) || 0;
  return {
    light: RULES.thresholdBases.light + attr,
    moderate: RULES.thresholdBases.moderate + attr,
    severe: RULES.thresholdBases.severe + attr
  };
}

export function calculateCharacterInitiativeBonus(reflexes, perception) {
  return (Number(reflexes) || 0) + (Number(perception) || 0);
}

export function calculateSpentPoints(valuesMap, allowedKeys) {
  if (!valuesMap || typeof valuesMap !== "object") return 0;
  return allowedKeys.reduce((acc, key) => acc + (Number(valuesMap[key]) || 0), 0);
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
 * Maior bônus de armadura equipada aplicável (não empilha múltiplos coletes por padrão).
 */
export function calculateArmorDefenseBonus(items = [], kind = "physical") {
  let best = 0;
  let sourceName = null;
  const field = kind === "mental" ? "mentalDefenseBonus" : "physicalDefenseBonus";

  for (const item of items) {
    if (item?.type !== "armor" || !item?.system?.equipped) continue;
    const bonus = Number(item.system[field]) || 0;
    if (bonus > best) {
      best = bonus;
      sourceName = item.name ?? null;
    }
  }

  return { bonus: best, sourceName };
}

/**
 * Calcula todos os valores derivados de um personagem (Actor.type === "character")
 * sem mutar valores-fonte.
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

  const initiativeBonus = calculateCharacterInitiativeBonus(reflexes, perception);

  const physicalDefenseBase = overrides.physicalDefense ?? calculateDefenseBase(reflexes);
  const mentalDefenseBase = overrides.mentalDefense ?? calculateDefenseBase(spirit);

  const physicalArmor = calculateArmorDefenseBonus(items, "physical");
  const mentalArmor = calculateArmorDefenseBonus(items, "mental");

  const physicalDefenseFinal = physicalDefenseBase + physicalArmor.bonus;
  const mentalDefenseFinal = mentalDefenseBase + mentalArmor.bonus;

  const basePhysThresholds = calculateThresholds(physical);
  const baseMentThresholds = calculateThresholds(spirit);

  const physicalThresholds = {
    light: overrides.physicalThresholds?.light ?? basePhysThresholds.light,
    moderate: overrides.physicalThresholds?.moderate ?? basePhysThresholds.moderate,
    severe: overrides.physicalThresholds?.severe ?? basePhysThresholds.severe
  };

  const mentalThresholds = {
    light: overrides.mentalThresholds?.light ?? baseMentThresholds.light,
    moderate: overrides.mentalThresholds?.moderate ?? baseMentThresholds.moderate,
    severe: overrides.mentalThresholds?.severe ?? baseMentThresholds.severe
  };

  const spentAttributePoints = calculateSpentPoints(attributes, ATTRIBUTE_IDS);
  const spentSkillPoints = calculateSpentPoints(skills, SKILL_IDS);
  const attributeBudget = Number(creation.attributeBudget ?? RULES.creationAttributeBudget);
  const skillBudget = Number(creation.skillBudget ?? RULES.creationSkillBudget);

  const skillsAtFour = SKILL_IDS.filter((id) => (Number(skills[id]) || 0) === 4).length;
  const hasSkillFive = SKILL_IDS.some((id) => (Number(skills[id]) || 0) >= 5);

  return {
    initiativeBonus,
    defenses: {
      physical: {
        base: physicalDefenseBase,
        armor: physicalArmor.bonus,
        armorSource: physicalArmor.sourceName,
        total: physicalDefenseFinal,
        isOverridden: overrides.physicalDefense !== null && overrides.physicalDefense !== undefined
      },
      mental: {
        base: mentalDefenseBase,
        armor: mentalArmor.bonus,
        armorSource: mentalArmor.sourceName,
        total: mentalDefenseFinal,
        isOverridden: overrides.mentalDefense !== null && overrides.mentalDefense !== undefined
      }
    },
    thresholds: {
      physical: physicalThresholds,
      mental: mentalThresholds
    },
    creation: {
      spentAttributePoints,
      attributeBudget,
      remainingAttributePoints: attributeBudget - spentAttributePoints,
      spentSkillPoints,
      skillBudget,
      remainingSkillPoints: skillBudget - spentSkillPoints,
      skillsAtFour,
      hasSkillFive
    }
  };
}
