/**
 * Constantes canônicas e parâmetros de regras do sistema Echoes (v3.0.0 — Foundry VTT v14).
 * IDs canônicos jamais devem depender de tradução.
 */

export const SYSTEM_ID = "echoes";
export const SYSTEM_VERSION = "3.1.2";
export const SCHEMA_VERSION = 6;
export const RULES_SCHEMA_VERSION = 300;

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

export const INJURY_ZONES = Object.freeze([
  "head", "torso", "leftArm", "rightArm", "leftLeg", "rightLeg", "mind", "systemic", "unlocated"
]);

export const FORCE_LIMIT_COST = 2;

export const DAMAGE_TAG_CODES = Object.freeze([
  "CT", "CO", "PE", "BA", "IG", "CR", "EL", "AC", "TO", "SO", "PS", "ES", "RA", "NE", "EC"
]);
export const COMMON_DAMAGE_TAG_CODES = Object.freeze(["CT", "CO", "PE", "BA"]);
export const EXOTIC_DAMAGE_TAG_CODES = Object.freeze([
  "IG", "CR", "EL", "AC", "TO", "SO", "PS", "ES", "RA", "NE", "EC"
]);

export const ATTACK_PROPERTIES = Object.freeze([
  "silver", "coldIron", "consecrated", "supernatural", "antimagic"
]);

export const PROTECTION_ORIGINS = Object.freeze(["equipment", "natural", "supernatural"]);
export const DAMAGE_AFFINITY_KINDS = Object.freeze(["protection", "vulnerable", "severe", "extreme", "immune"]);
export const AFFINITY_NATURES = Object.freeze([...DAMAGE_TYPES, "both"]);
export const AFFINITY_PLAYTEST = Object.freeze({
  minimumLr: 2,
  vulnerability: Object.freeze({ vulnerable: 2, severe: 4, extreme: 4 })
});

export const PROTECTION_INTENSITY_BONUSES = Object.freeze({
  minor: 1,
  major: 2,
  extreme: 4,
  custom: 0
});
export const PROTECTION_PM_COSTS_PER_TAG = Object.freeze({
  common: Object.freeze({ minor: 2, major: 3, extreme: 6, custom: 0 }),
  exotic: Object.freeze({ minor: 1, major: 2, extreme: 4, custom: 0 })
});
export const IMMUNITY_PM_COSTS_PER_TAG = Object.freeze({
  common: 12,
  exotic: 8
});
export const PENETRATION_PM_COST_PER_ORIGIN = 4;
export const BYPASS_IMMUNITY_PM_COST = 8;
export const REGENERATION_FREQUENCIES = Object.freeze(["scene", "every3Turns", "perTurn", "custom"]);
export const REGENERATION_PM_COSTS = Object.freeze({
  scene: 3,
  every3Turns: 6,
  perTurn: 12,
  custom: 0
});
export const FAST_RELOAD_PM_COSTS = Object.freeze({
  minor: 3,
  major: 6,
  custom: 0
});
export const EXPANDED_CAPACITY_PM_COST = 3;
export const EXPANDED_CAPACITY_CAP_BONUS = 2;
export const MANIFESTED_AMMO_PM_COST = 4;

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
export const NPC_SIZES = Object.freeze(["tiny", "small", "medium", "large", "huge", "colossal"]);
export const NPC_CAPACITY_ACTIVATIONS = Object.freeze(["active", "passive", "reaction", "triggered"]);
export const WEAPON_CATEGORIES = Object.freeze([
  "unarmed",
  "melee",
  "firearm",
  "rangedSpecial",
  "supernatural"
]);
export const FIREARM_SIZES = Object.freeze(["short", "long"]);
export const ANCHOR_WEAPON_PRESET_IDS = Object.freeze([
  "unarmedStrike",
  "longsword",
  "servicePistol",
  "shotgun",
  "assaultRifle",
  "sniperRifle",
  "antimaterielRifle"
]);
export const WEAPON_PRESET_ALIASES = Object.freeze({
  twoHandedWeapon: "battleAxe",
  compoundBow: "bow",
  magnumPistol: "revolver",
  antiMaterielRifle: "antimaterielRifle",
  supernaturalModular: "supernaturalStandard"
});
export const SUPERNATURAL_SOURCE_TYPES = Object.freeze([
  "",
  "manifestation",
  "gift",
  "relic",
  "innate",
  "gm"
]);

export function resolveWeaponPresetId(presetId) {
  const key = String(presetId ?? "").trim();
  if (!key) return "";
  return WEAPON_PRESET_ALIASES[key] ?? key;
}

export const ARMOR_COVERAGES = Object.freeze([
  "ballistic",
  "melee",
  "impact",
  "environmental",
  "supernatural",
  "mental"
]);

export const PASSIVE_COMPETENCY_IDS = Object.freeze(["poise", "erudition", "awareness"]);

export const PASSIVE_COMPETENCY_SPECS = Object.freeze({
  poise: Object.freeze({ id: "poise", attributeId: "presence", skillId: "influence" }),
  erudition: Object.freeze({ id: "erudition", attributeId: "intellect", skillId: "knowledge" }),
  awareness: Object.freeze({ id: "awareness", attributeId: "reflexes", skillId: "perception" })
});

export const PASSIVE_COMPETENCY_TIERS = Object.freeze([
  Object.freeze({ id: "inexistent", min: 0, max: 0 }),
  Object.freeze({ id: "rudimentary", min: 1, max: 2 }),
  Object.freeze({ id: "basic", min: 3, max: 4 }),
  Object.freeze({ id: "competent", min: 5, max: 6 }),
  Object.freeze({ id: "exceptional", min: 7, max: 8 }),
  Object.freeze({ id: "masterful", min: 9, max: 10 }),
  Object.freeze({ id: "superhuman", min: 11, max: Infinity })
]);

export const GIFT_ORIGINS = Object.freeze([
  "pact",
  "magic",
  "relic",
  "innate",
  "mutation",
  "technology",
  "extraordinaryTraining",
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
/**
 * Tabela oficial de Progressão de Nível de Agente (Echoes v3.0 — M4, L1–10 sem XP).
 * - Atributos: 12 + floor(nível / 2) (12..17).
 * - Skills: 18 + 2 × (nível − 1) (18..36).
 * - Limites convencionais: L1–3 (Atr 4 / Skl 4), L4–5 (Atr 4 / Skl 5), L6–10 (Atr 5 / Skl 5).
 * - Nível 1 preserva restrição de criação (máx. 1 Skill em 4).
 */
export const AGENT_LEVEL_TABLE = Object.freeze({
  1: Object.freeze({ level: 1, attributeBudget: 12, skillBudget: 18, maxAttribute: 4, maxSkill: 4, allowAttributeFive: false, maxAttributeAtCreation: 4, allowSkillFive: false, maxSkillsAtFour: 1 }),
  2: Object.freeze({ level: 2, attributeBudget: 13, skillBudget: 20, maxAttribute: 4, maxSkill: 4, allowAttributeFive: false, maxAttributeAtCreation: null, allowSkillFive: false, maxSkillsAtFour: null }),
  3: Object.freeze({ level: 3, attributeBudget: 13, skillBudget: 22, maxAttribute: 4, maxSkill: 4, allowAttributeFive: false, maxAttributeAtCreation: null, allowSkillFive: false, maxSkillsAtFour: null }),
  4: Object.freeze({ level: 4, attributeBudget: 14, skillBudget: 24, maxAttribute: 4, maxSkill: 5, allowAttributeFive: false, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  5: Object.freeze({ level: 5, attributeBudget: 14, skillBudget: 26, maxAttribute: 4, maxSkill: 5, allowAttributeFive: false, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  6: Object.freeze({ level: 6, attributeBudget: 15, skillBudget: 28, maxAttribute: 5, maxSkill: 5, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  7: Object.freeze({ level: 7, attributeBudget: 15, skillBudget: 30, maxAttribute: 5, maxSkill: 5, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  8: Object.freeze({ level: 8, attributeBudget: 16, skillBudget: 32, maxAttribute: 5, maxSkill: 5, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  9: Object.freeze({ level: 9, attributeBudget: 16, skillBudget: 34, maxAttribute: 5, maxSkill: 5, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null }),
  10: Object.freeze({ level: 10, attributeBudget: 17, skillBudget: 36, maxAttribute: 5, maxSkill: 5, allowAttributeFive: true, maxAttributeAtCreation: null, allowSkillFive: true, maxSkillsAtFour: null })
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
  lucidityBase: 2,
  npcHpBaseDefault: 3,
  npcExtraHpReference: Object.freeze({
    fragile: 2,
    common: 3,
    sturdy: 4
  }),
  defenseBase: 13,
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

  // Motor de resolução v3.0 (M1): 2d10, críticos 19–20 (3%) e falhas críticas 2–3 (3%)
  resolutionDice: "2d10",
  resolutionDiceCount: 2,
  resolutionDieFaces: 10,
  naturalCritMinSum: 19,
  naturalFumbleMaxSum: 3,
  defaultDifficulty: 14,

  // Combate (Guarda Alta + Surpresa +4 no acerto; naturalCritBonusDice depreciado na v3.0 — D6)
  surpriseAttackBonus: 4,
  surpriseDamageBonus: 0,
  outOfRangeOneBandPenalty: -2,
  engagedFirearmPenalties: Object.freeze({
    short: -1,
    long: -2
  }),
  recklessAttackBonusDefault: 2, // PROPOSTA/EXPERIMENTAL (configurável em game.settings)
  naturalCritBonusDiceDefault: 0, // Depreciado na v3.0 (D6): sem efeito operacional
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

  // Níveis de experiência de Agente (v3.0 M4: L1–10, desbloqueio 5 em L4 Skills / L6 Atributos)
  agentLevelMin: 1,
  agentLevelMax: 10,
  skillFiveUnlockLevel: 4,
  attributeFiveUnlockLevel: 6,

  // Dons (v3.0 M5: escala convencional 1–10, PM = Grau × 3)
  giftDegreeMin: 1,
  giftDegreeMax: 10,
  pmPerDegree: 3,
  giftDegreeBudgetDefault: 0,

  // Criação de personagem (v1.1: 12 Atributos até rank 4 / 18 Skills)
  creationAttributeBudget: 12,
  creationSkillBudget: 18,
  creationMaxAttribute: 4,
  creationMaxSkill: 4,
  creationMaxSkillsAtFour: 1,

  // Determinação, Análise Tática (v3.0 M7), Letalidade (v2.0) e Dificuldades (v3.0)
  determinationInitial: 3,
  determinationMax: 3,
  tacticalAnalysisPdCost: 1,
  tacticalAdvantageBaseBonus: 2,
  tacticalAdvantageHighBonus: 3,
  tacticalAdvantageHighShifts: 4,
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
  difficulties: Object.freeze([8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 30]),
  medicineStabilizeDifficulty: 18,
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

  // Duelos 2.0 (v3.0 M3 + D8)
  duelMomentumMax: 10,
  duelMomentumStage1Threshold: 3,
  duelMomentumStage1Bonus: 1,
  duelMomentumStage2Threshold: 5,
  duelMomentumStage2Bonus: 2,
  duelMomentumAdvantageThreshold: 3,
  duelMomentumAdvantageBonus: 1,
  duelTensionDefault: 9,
  duelTensionShort: 6,
  duelTensionExperimental: 9,
  duelTensionMax: 9,
  duelStanceBonus: 2,
  duelDecisiveAttackBonus: 2,
  duelDecisiveDamageBonus: 4,

  devastatingDamageEnabled: false
});

/* ============================================================================
 * Munição e Recarga (B6 — Infraestrutura central)
 * ============================================================================ */

export const AMMO_CATEGORIES = Object.freeze([
  "light",
  "heavy",
  "shells",
  "rifle",
  "precision",
  "bolts",
  "cells"
]);

export const AMMO_SPECIAL_TYPES = Object.freeze([
  "conventional",
  "silver",
  "coldIron",
  "consecrated",
  "enchanted",
  "exorcist",
  "incendiary",
  "cryogenic",
  "antimagic",
  "armorPiercing"
]);

export const AMMO_SPECIAL_PRESETS = Object.freeze({
  conventional: Object.freeze({ damageTags: Object.freeze([]), properties: Object.freeze([]), penetrationOrigins: Object.freeze([]), bypassImmunityIds: Object.freeze([]) }),
  silver: Object.freeze({ damageTags: Object.freeze([]), properties: Object.freeze(["silver"]), penetrationOrigins: Object.freeze([]), bypassImmunityIds: Object.freeze([]) }),
  coldIron: Object.freeze({ damageTags: Object.freeze([]), properties: Object.freeze(["coldIron"]), penetrationOrigins: Object.freeze([]), bypassImmunityIds: Object.freeze([]) }),
  consecrated: Object.freeze({ damageTags: Object.freeze([]), properties: Object.freeze(["consecrated"]), penetrationOrigins: Object.freeze([]), bypassImmunityIds: Object.freeze([]) }),
  enchanted: Object.freeze({ damageTags: Object.freeze([]), properties: Object.freeze(["supernatural"]), penetrationOrigins: Object.freeze([]), bypassImmunityIds: Object.freeze([]) }),
  exorcist: Object.freeze({ damageTags: Object.freeze(["ES"]), properties: Object.freeze([]), penetrationOrigins: Object.freeze([]), bypassImmunityIds: Object.freeze([]) }),
  incendiary: Object.freeze({ damageTags: Object.freeze(["IG"]), properties: Object.freeze([]), penetrationOrigins: Object.freeze([]), bypassImmunityIds: Object.freeze([]) }),
  cryogenic: Object.freeze({ damageTags: Object.freeze(["CR"]), properties: Object.freeze([]), penetrationOrigins: Object.freeze([]), bypassImmunityIds: Object.freeze([]) }),
  antimagic: Object.freeze({ damageTags: Object.freeze([]), properties: Object.freeze(["antimagic"]), penetrationOrigins: Object.freeze([]), bypassImmunityIds: Object.freeze([]) }),
  armorPiercing: Object.freeze({ damageTags: Object.freeze([]), properties: Object.freeze([]), penetrationOrigins: Object.freeze(["equipment"]), bypassImmunityIds: Object.freeze([]) })
});

export const DEFAULT_WEAPON_AMMO_PROFILES = Object.freeze({
  chainsaw: Object.freeze({ category: "cells", max: 4 }),
  crossbow: Object.freeze({ category: "bolts", max: 1 }),
  derringer: Object.freeze({ category: "light", max: 2 }),
  compactPistol: Object.freeze({ category: "light", max: 4 }),
  servicePistol: Object.freeze({ category: "light", max: 5 }),
  heavyPistol: Object.freeze({ category: "heavy", max: 3 }),
  revolver: Object.freeze({ category: "heavy", max: 3 }),
  submachineGun: Object.freeze({ category: "light", max: 4 }),
  doubleBarrelShotgun: Object.freeze({ category: "shells", max: 2 }),
  shotgun: Object.freeze({ category: "shells", max: 4 }),
  carbine: Object.freeze({ category: "rifle", max: 4 }),
  assaultRifle: Object.freeze({ category: "rifle", max: 5 }),
  battleRifle: Object.freeze({ category: "rifle", max: 4 }),
  machineGun: Object.freeze({ category: "rifle", max: 8 }),
  sniperRifle: Object.freeze({ category: "precision", max: 3 }),
  antimaterielRifle: Object.freeze({ category: "precision", max: 2 }),
  stunBaton: Object.freeze({ category: "cells", max: 4 }),
  electroshockProjector: Object.freeze({ category: "cells", max: 3 }),
  thermalProjector: Object.freeze({ category: "cells", max: 3 }),
  cryogenicProjector: Object.freeze({ category: "cells", max: 4 }),
  acousticEmitter: Object.freeze({ category: "cells", max: 4 }),
  corrosiveProjector: Object.freeze({ category: "cells", max: 3 }),
  toxinInjector: Object.freeze({ category: "cells", max: 3 }),
  radiantEmitter: Object.freeze({ category: "cells", max: 3 }),
  spiritualContainmentProjector: Object.freeze({ category: "cells", max: 4 }),
  echoRadiationEmitter: Object.freeze({ category: "cells", max: 2 })
});

export const DEFENSIVE_EQUIPMENT_PRESETS = Object.freeze({
  reinforcedClothing: Object.freeze({
    id: "reinforcedClothing",
    name: "Vestimenta reforçada",
    value: 1,
    damageTags: Object.freeze(["CT", "CO"]),
    nature: "physical",
    origin: "equipment",
    isPhysicalArmor: true
  }),
  ballisticVest: Object.freeze({
    id: "ballisticVest",
    name: "Colete balístico",
    value: 2,
    damageTags: Object.freeze(["BA"]),
    nature: "physical",
    origin: "equipment",
    isPhysicalArmor: true
  }),
  tacticalPlateCarrier: Object.freeze({
    id: "tacticalPlateCarrier",
    name: "Colete tático com placas",
    value: 4,
    damageTags: Object.freeze(["BA", "PE"]),
    nature: "physical",
    origin: "equipment",
    isPhysicalArmor: true
  }),
  plateArmor: Object.freeze({
    id: "plateArmor",
    name: "Armadura de placas",
    value: 3,
    damageTags: Object.freeze(["CT", "CO", "PE"]),
    nature: "physical",
    origin: "equipment",
    isPhysicalArmor: true
  }),
  thermalContainmentSuit: Object.freeze({
    id: "thermalContainmentSuit",
    name: "Traje de contenção térmica",
    value: 4,
    damageTags: Object.freeze(["IG", "CR"]),
    nature: "physical",
    origin: "equipment",
    isPhysicalArmor: true
  }),
  chemicalContainmentSuit: Object.freeze({
    id: "chemicalContainmentSuit",
    name: "Traje de contenção química",
    value: 4,
    damageTags: Object.freeze(["AC", "TO"]),
    nature: "physical",
    origin: "equipment",
    isPhysicalArmor: true
  }),
  electricalInsulationSuit: Object.freeze({
    id: "electricalInsulationSuit",
    name: "Traje de isolamento elétrico",
    value: 4,
    damageTags: Object.freeze(["EL"]),
    nature: "physical",
    origin: "equipment",
    isPhysicalArmor: true
  }),
  ritualVestment: Object.freeze({
    id: "ritualVestment",
    name: "Vestimenta ritualística",
    value: 2,
    damageTags: Object.freeze(["ES", "NE"]),
    nature: "both",
    origin: "supernatural",
    isPhysicalArmor: true
  }),
  echoContainmentSuit: Object.freeze({
    id: "echoContainmentSuit",
    name: "Traje de contenção de Eco",
    value: 4,
    damageTags: Object.freeze(["EC"]),
    nature: "physical",
    origin: "equipment",
    isPhysicalArmor: true
  })
});

export const LEGACY_ARMOR_COVERAGE_TO_TAGS = Object.freeze({
  ballistic: Object.freeze(["BA"]),
  melee: Object.freeze(["CO", "PE"]),
  impact: Object.freeze(["CT"]),
  environmental: Object.freeze(["IG", "CR", "AC", "TO", "EL"]),
  mental: Object.freeze(["PS"])
});

// DUEL-LAB/draft-01 — isolado do Duelo v3.1.
export const DUEL_LAB_SETTING_FLAG = "experimentalDuels";
export const DUEL_LAB_STATE_KEY = "experimentalDuelState";
export const DUEL_LAB_POSTURES = Object.freeze(["Agressiva", "Defensiva", "Técnica"]);
