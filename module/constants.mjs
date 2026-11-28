/**
 * Constantes canônicas e parâmetros de protótipo do sistema Echoes.
 * IDs canônicos jamais devem depender de tradução.
 */

export const SYSTEM_ID = "echoes";
export const SCHEMA_VERSION = 1;

export const ACTOR_TYPES = Object.freeze(["character", "npc"]);
export const ITEM_TYPES = Object.freeze(["weapon", "armor", "gear", "gift", "manifestation"]);

export const ATTRIBUTE_IDS = Object.freeze([
  "physical",
  "reflexes",
  "intellect",
  "presence",
  "spirit"
]);

export const SKILL_IDS = Object.freeze([
  "athletics",
  "unarmed",
  "melee",
  "ranged",
  "stealth",
  "perception",
  "investigation",
  "technology",
  "medicine",
  "knowledge",
  "influence",
  "deception",
  "channeling",
  "survival",
  "piloting"
]);

export const DAMAGE_TYPES = Object.freeze(["physical", "mental"]);
export const CONSEQUENCE_SLOTS = Object.freeze(["light", "moderate", "severe"]);
export const RANGE_BANDS = Object.freeze(["immediate", "short", "medium", "long", "veryLong"]);
export const NPC_CATEGORIES = Object.freeze(["extra", "relevant", "boss"]);
export const WEAPON_CATEGORIES = Object.freeze([
  "unarmed",
  "melee",
  "firearm",
  "rangedSpecial",
  "supernatural"
]);
export const ARMOR_COVERAGES = Object.freeze([
  "ballistic",
  "melee",
  "impact",
  "environmental",
  "supernatural",
  "mental"
]);
export const GIFT_ORIGINS = Object.freeze([
  "pact",
  "magic",
  "relic",
  "innate",
  "mutation",
  "technology",
  "other"
]);
export const MANIFESTATION_INTENSITIES = Object.freeze(["minor", "major", "extreme", "custom"]);
export const MANIFESTATION_ACTIVATIONS = Object.freeze([
  "action",
  "reaction",
  "passive",
  "automatic",
  "special"
]);
export const MANIFESTATION_AREAS = Object.freeze([
  "single",
  "small",
  "medium",
  "large",
  "zone",
  "special"
]);
export const MANIFESTATION_EFFECT_TYPES = Object.freeze([
  "testBonus",
  "attackBonus",
  "damageBonus",
  "defensePhysicalBonus",
  "defenseMentalBonus",
  "thresholdPhysicalBonus",
  "thresholdMentalBonus",
  "initiativeBonus",
  "movementBonus",
  "effectiveAttribute",
  "supernaturalAttack",
  "narrativePermission",
  "specialManual"
]);

export const DUEL_STANCES = Object.freeze(["aggressive", "defensive", "technical"]);
export const DUEL_BIDS = Object.freeze([0, 1, 2]);

/**
 * Parâmetros numéricos (decisões confirmadas + padrões experimentais do protótipo Alpha).
 * Marcados conforme seção 23 da SPEC para ajuste centralizado sem reescrever arquitetura.
 */
export const RULES = Object.freeze({
  // Confirmados pelo design
  attributeMin: 0,
  attributeMax: 3,
  skillMin: 0,
  skillMax: 5,
  defenseBase: 9,
  thresholdBases: Object.freeze({
    light: 6,
    moderate: 9,
    severe: 12
  }),
  consequencePenalties: Object.freeze({
    light: 0,
    moderate: -1,
    severe: -2
  }),
  maxConsequencePenalty: -2,
  surpriseDamageBonus: 4,
  outOfRangeOneBandPenalty: -2,
  giftDegreeMin: 1,
  giftDegreeMax: 5,
  pmPerDegree: 3,

  // Experimentais / ajustáveis no protótipo Alpha (TODO: DESIGN)
  creationAttributeBudget: 7,
  creationSkillBudget: 18,
  creationMaxSkill: 4,
  creationMaxSkillsAtFour: 1,
  determinationInitial: 3,
  determinationMax: 3,
  maxShiftDamageBonus: 3,
  difficulties: Object.freeze([7, 10, 13, 16, 19, 22]),
  medicineStabilizeDifficulty: 13,
  armorNormalMaxBonus: 3,
  intensityPmCosts: Object.freeze({
    minor: 1,
    major: 3,
    extreme: 6,
    custom: 0
  }),
  intensityBonuses: Object.freeze({
    minor: 1,
    major: 2,
    extreme: 3,
    custom: 0
  }),
  activationExtraPmCosts: Object.freeze({
    action: 0,
    reaction: 1,
    passive: 3,
    automatic: 6,
    special: 0
  }),
  // Opção explicitamente NÃO aprovada — mantida desligada
  devastatingDamageEnabled: false
});
