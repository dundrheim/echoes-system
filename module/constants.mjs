/**
 * Constantes canônicas e parâmetros de regras do sistema Echoes (v0.3.0 — Foundry VTT v14).
 * IDs canônicos jamais devem depender de tradução.
 */

export const SYSTEM_ID = "echoes";
export const SYSTEM_VERSION = "2.1.0";
export const SCHEMA_VERSION = 5;
export const RULES_SCHEMA_VERSION = 201;

export const ACTOR_TYPES = Object.freeze(["character", "npc"]);
export const ITEM_TYPES = Object.freeze(["weapon", "armor", "gear", "gift", "manifestation"]);

export const ATTRIBUTE_IDS = Object.freeze([
  "physical",
  "reflexes",
  "intellect",
  "presence",
  "spirit"
]);

export const SEQUELA_AFFECTED_ATTRIBUTES = Object.freeze([
  "none",
  ...ATTRIBUTE_IDS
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
 * Faixas canônicas de dano v1.0 (Maior / Severa / Ruptura).
 * CONSEQUENCE_SLOTS e CONSEQUENCE_DEGREES permanecem exportados exclusivamente
 * para compatibilidade de leitura/migração não destrutiva de fichas v0.3.
 */
export const DAMAGE_TIERS = Object.freeze(["major", "severe", "rupture"]);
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
  "sustained",
  "permanent",
  "custom"
]);
export const LEGACY_MANIFESTATION_DURATION_ALIASES = Object.freeze({
  continuous: "permanent",
  extended: "permanent",
  instantaneous: "instant"
});

export function normalizeManifestationDuration(value, { fallback = null } = {}) {
  const key = String(value ?? "").trim();
  if (!key) return fallback;
  const normalized = LEGACY_MANIFESTATION_DURATION_ALIASES[key] ?? key;
  return MANIFESTATION_DURATION_OPTIONS.includes(normalized) ? normalized : fallback;
}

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
  "movement",
  "reaction",
  "passive"
]);
export const LEGACY_MANIFESTATION_ACTIVATION_ALIASES = Object.freeze({
  free: "passive",
  automatic: "passive",
  special: "action"
});
export const ALL_MANIFESTATION_ACTIVATIONS = Object.freeze([
  ...MANIFESTATION_ACTIVATIONS,
  ...Object.keys(LEGACY_MANIFESTATION_ACTIVATION_ALIASES)
]);

export function normalizeManifestationActivation(value, { fallback = null } = {}) {
  const key = String(value ?? "").trim();
  if (!key) return fallback;
  const normalized = LEGACY_MANIFESTATION_ACTIVATION_ALIASES[key] ?? key;
  return MANIFESTATION_ACTIVATIONS.includes(normalized) ? normalized : fallback;
}
export const MANIFESTATION_CONTROL_TIERS = Object.freeze(["standard", "refined"]);
export const MANIFESTATION_VERSATILITY_TIERS = Object.freeze(["single", "broad", "veryBroad"]);
export const MANIFESTATION_LIMITATION_TIERS = Object.freeze(["none", "moderate", "severe"]);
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
  "lethalityBonus",
  "shiftCapBonus",
  "narrativePermission",
  "specialManual"
]);

export const DUEL_STANCES = Object.freeze(["aggressive", "defensive", "technical"]);
export const DUEL_BIDS = Object.freeze([0, 1, 2]);

/**
 * Tabela oficial de Níveis de Experiência de Agente (1–10) — Echoes 1.1.0.
 * Mantém progressão separada da Classe/Patente MI13 (`bio.rank` / `bio.division`).
 * Nível 1 = criação (12 Atributos até rank 4 / 18 Skills, máx. 1 Skill em 4, sem Skill 5).
 * Nível 2+ libera Atributo 5 e Skill 5 normalmente; +2 Skills/nível; Atributos conforme tabela 1.1.
 */
export const AGENT_LEVEL_TABLE = Object.freeze({
  1: Object.freeze({ level: 1, attributeBudget: 12, skillBudget: 18, allowAttributeFive: false, maxAttributeAtCreation: 4, allowSkillFive: false, maxSkillsAtFour: 1 }),
  2: Object.freeze({ level: 2, attributeBudget: 12, skillBudget: 20, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  3: Object.freeze({ level: 3, attributeBudget: 13, skillBudget: 22, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  4: Object.freeze({ level: 4, attributeBudget: 13, skillBudget: 24, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  5: Object.freeze({ level: 5, attributeBudget: 14, skillBudget: 26, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  6: Object.freeze({ level: 6, attributeBudget: 15, skillBudget: 28, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  7: Object.freeze({ level: 7, attributeBudget: 15, skillBudget: 30, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  8: Object.freeze({ level: 8, attributeBudget: 16, skillBudget: 32, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  9: Object.freeze({ level: 9, attributeBudget: 17, skillBudget: 34, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  10: Object.freeze({ level: 10, attributeBudget: 18, skillBudget: 36, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null })
});

/**
 * Parâmetros numéricos (Echoes 1.1.0).
 */
export const RULES = Object.freeze({
  // Limites convencionais 1.1 (0–5 para Atributos e Skills; GM pode salvar 6+ sem clamp)
  attributeMin: 0,
  attributeMax: 5,
  skillMin: 0,
  skillMax: 5,

  // Resistência v2.0.1: Modelo C de PV para PCs (4 + floor((Fís + Esp)/3)), mínimo 1 PV; figurantes ref. 2/3/4 PV; LR único (9 + RF/RM)
  hpModelCBase: 4,
  hpModelCDivisor: 3,
  hpMinMax: 1,
  hpBaseDefault: 4,
  npcHpBaseDefault: 3,
  npcExtraHpReference: Object.freeze({
    fragile: 2,
    common: 3,
    sturdy: 4
  }),
  defenseBase: 9,
  resistanceAttributeMultiplier: 0.6,
  resistanceThresholdBase: 9,
  damageEscalationStep: 3,
  debilitatingMultiplier: 2,
  sequelaPvThreshold: 3,
  thresholdBases: Object.freeze({
    lr: 9,
    major: 9,
    severe: 12,
    rupture: 15,
    // Aliases legados mantidos apenas para migração segura de documentos v0.1–v1.1
    light: 6,
    moderate: 9,
    critical: 15
  }),
  ruptureThresholdStep: 3,
  criticalThresholdStep: 3,

  // Sequelas v1.0 (penalidade contextual máxima -2; não acumula)
  sequelaMaxPenalty: -2,
  consequencePenalties: Object.freeze({
    light: 0,
    moderate: -1,
    severe: -2
  }),
  maxConsequencePenalty: -2,

  // Combate v1.0 (mantém armas/alcance/engajamento v0.3 + Guarda Alta + Críticos 2d6 + Surpresa +4 no acerto)
  surpriseAttackBonus: 4,
  surpriseDamageBonus: 0,
  outOfRangeOneBandPenalty: -2,
  engagedFirearmPenalties: Object.freeze({
    short: -1,
    long: -2
  }),
  recklessAttackBonusDefault: 2, // PROPOSTA/EXPERIMENTAL (configurável em game.settings)
  naturalCritBonusDiceDefault: 1, // PROPOSTA/EXPERIMENTAL: 1d6 padrão, 2d6 opcional em setting
  determinationRerollCheckCost: 1,
  determinationNarrativeDetailCost: 1,
  determinationDeathSaveRerollCost: 2,
  determinationMitigateEnabled: false, // Removido na v1.0 (sem mitigação de dano/gravidade por PD)
  determinationMitigateCost: 2,

  // Efeito #31: Ampliar Pontos de Vida (PROPOSTA/EXPERIMENTAL — já inclui ativação passiva)
  increaseMaxHpBonuses: Object.freeze({
    minor: 1,
    major: 2,
    extreme: 3,
    custom: 0
  }),
  increaseMaxHpPmCosts: Object.freeze({
    minor: 2,
    major: 5,
    extreme: 9,
    custom: 0
  }),

  // Efeito #32: Ataque Adicional (PLAYTEST v1.0 — já inclui frequência/passividade, sem taxa duplicada)
  extraAttackHitPenalty: -2,
  extraAttackPmCosts: Object.freeze({
    minor: 3,
    major: 6,
    extreme: 9,
    custom: 0
  }),
  extraAttackUsesPerScene: Object.freeze({
    minor: 1,
    major: 2,
    extreme: null, // ilimitado por cena (máx. 1 por turno)
    custom: 1
  }),

  // Níveis de experiência de Agente (Fase H2.1)
  agentLevelMin: 1,
  agentLevelMax: 10,

  // Dons
  giftDegreeMin: 1,
  giftDegreeMax: 5,
  pmPerDegree: 3,

  // Criação de personagem (v1.1: 12 Atributos até rank 4 / 18 Skills)
  creationAttributeBudget: 12,
  creationSkillBudget: 18,
  creationMaxAttribute: 4,
  creationMaxSkill: 4,
  creationMaxSkillsAtFour: 1,

  // Determinação, Letalidade (v2.0) e Dificuldades (v1.1/v2.0: 8/11/14/17/20/23)
  determinationInitial: 3,
  determinationMax: 3,
  defaultLethality: 5,
  maxShiftDamageBonus: 5,
  amplifyLethalityBonuses: Object.freeze({
    minor: 1,
    major: 2,
    extreme: 3,
    custom: 0
  }),
  offensivePotentialBonuses: Object.freeze({
    minor: 1,
    major: 2,
    extreme: 3,
    custom: 0
  }),
  difficulties: Object.freeze([8, 11, 14, 17, 20, 23]),
  medicineStabilizeDifficulty: 14,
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
  duelMomentumMax: 10,
  duelMomentumStage1Threshold: 3,
  duelMomentumStage1Bonus: 1,
  duelMomentumStage2Threshold: 5,
  duelMomentumStage2Bonus: 2,
  duelMomentumAdvantageThreshold: 3,
  duelMomentumAdvantageBonus: 1,
  duelTensionDefault: 6,
  duelTensionExperimental: 9,
  duelTensionMax: 6,
  duelStanceBonus: 2,
  duelDecisiveAttackBonus: 2,
  duelDecisiveDamageBonus: 4,

  devastatingDamageEnabled: false
});
