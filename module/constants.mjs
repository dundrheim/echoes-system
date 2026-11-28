/**
 * Constantes canônicas e parâmetros de regras do sistema Echoes (v0.3.0 — Foundry VTT v14).
 * IDs canônicos jamais devem depender de tradução.
 */

export const SYSTEM_ID = "echoes";
export const SYSTEM_VERSION = "0.3.0";
export const SCHEMA_VERSION = 2;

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

/**
 * Exatamente 3 slots compartilhados de Consequências.
 * Crítico é nível de classificação/limiar (Severa + 3), JAMAIS um 4º slot.
 */
export const CONSEQUENCE_SLOTS = Object.freeze(["light", "moderate", "severe"]);
export const CONSEQUENCE_DEGREES = Object.freeze(["light", "moderate", "severe", "critical"]);

export const RANGE_BANDS = Object.freeze(["immediate", "short", "medium", "long", "veryLong"]);
export const MANIFESTATION_RANGE_OPTIONS = Object.freeze([
  "personal",
  "immediate",
  "short",
  "medium",
  "long",
  "veryLong",
  "custom"
]);
export const MANIFESTATION_DURATION_OPTIONS = Object.freeze([
  "instant",
  "round",
  "scene",
  "extended",
  "custom"
]);

export const NPC_CATEGORIES = Object.freeze(["extra", "relevant", "boss"]);
export const WEAPON_CATEGORIES = Object.freeze([
  "unarmed",
  "melee",
  "firearm",
  "rangedSpecial",
  "supernatural"
]);
export const FIREARM_SIZES = Object.freeze(["short", "long"]);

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
  "group",
  "small",
  "medium",
  "large",
  "zone",
  "special"
]);

/**
 * Tipos legados v0.1/v0.2 mantidos para compatibilidade/migração segura.
 * A biblioteca modular v0.3.0 (30 tipos canônicos) vive em module/services/effects-catalog.mjs.
 */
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
 * Parâmetros numéricos (decisões confirmadas v0.3 + padrões de criação).
 */
export const RULES = Object.freeze({
  // Limites convencionais (GM pode salvar inteiros >= 0 acima destes valores sem clamp)
  attributeMin: 0,
  attributeMax: 3,
  skillMin: 0,
  skillMax: 5,

  // Defesas e Limiares v0.3 (armadura aplica nos Limiares, NUNCA na Defesa)
  defenseBase: 9,
  thresholdBases: Object.freeze({
    light: 6,
    moderate: 9,
    severe: 12,
    critical: 15
  }),
  criticalThresholdStep: 3,

  // Consequências (3 slots compartilhados)
  consequencePenalties: Object.freeze({
    light: 0,
    moderate: -1,
    severe: -2
  }),
  maxConsequencePenalty: -2,

  // Combate v0.3
  surpriseDamageBonus: 4,
  outOfRangeOneBandPenalty: -2,
  engagedFirearmPenalties: Object.freeze({
    short: -1,
    long: -2
  }),
  determinationMitigateCost: 2,

  // Dons
  giftDegreeMin: 1,
  giftDegreeMax: 5,
  pmPerDegree: 3,

  // Criação de personagem (7/18)
  creationAttributeBudget: 7,
  creationSkillBudget: 18,
  creationMaxSkill: 4,
  creationMaxSkillsAtFour: 1,

  // Determinação e Dificuldades
  determinationInitial: 3,
  determinationMax: 3,
  maxShiftDamageBonus: 3,
  difficulties: Object.freeze([7, 10, 13, 16, 19, 22]),
  medicineStabilizeDifficulty: 13,
  armorNormalMaxBonus: 3,

  // Orientações de PM por intensidade e ativação (referência visual; não auto-deduz)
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

  // Duelos 1.0 (Fase G — SPEC §16)
  duelMomentumMax: 5,
  duelMomentumAdvantageThreshold: 3,
  duelMomentumAdvantageBonus: 2,
  duelTensionMax: 6,
  duelStanceBonus: 2,
  duelDecisiveAttackBonus: 2,
  duelDecisiveDamageBonus: 4,

  devastatingDamageEnabled: false
});
