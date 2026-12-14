import {
  ATTACK_PROPERTIES,
  BYPASS_IMMUNITY_PM_COST,
  COMMON_DAMAGE_TAG_CODES,
  DAMAGE_TAG_CODES,
  EXOTIC_DAMAGE_TAG_CODES,
  EXPANDED_CAPACITY_CAP_BONUS,
  EXPANDED_CAPACITY_PM_COST,
  FAST_RELOAD_PM_COSTS,
  IMMUNITY_PM_COSTS_PER_TAG,
  MANIFESTED_AMMO_PM_COST,
  PENETRATION_PM_COST_PER_ORIGIN,
  PROTECTION_INTENSITY_BONUSES,
  PROTECTION_ORIGINS,
  PROTECTION_PM_COSTS_PER_TAG,
  REGENERATION_FREQUENCIES,
  REGENERATION_PM_COSTS,
  RULES
} from "../constants.mjs";

/**
 * Biblioteca modular de Efeitos Canônicos de Manifestações (Echoes v3.1).
 * 4 categorias (16 + 15 + 6 + 9 = 46 entradas únicas, chaves estáveis em inglês).
 * Declarativa e segura: zero eval/Function/scripts arbitrários.
 */

export const EFFECT_CATEGORIES = Object.freeze([
  Object.freeze({
    id: "amplificationResistance",
    labelKey: "ECHOES.Effects.Categories.amplificationResistance",
    expectedCount: 16
  }),
  Object.freeze({
    id: "offensiveControl",
    labelKey: "ECHOES.Effects.Categories.offensiveControl",
    expectedCount: 15
  }),
  Object.freeze({
    id: "mobilityTransformation",
    labelKey: "ECHOES.Effects.Categories.mobilityTransformation",
    expectedCount: 6
  }),
  Object.freeze({
    id: "perceptionCreationManipulation",
    labelKey: "ECHOES.Effects.Categories.perceptionCreationManipulation",
    expectedCount: 9
  })
]);

export const EFFECT_CATALOG = Object.freeze([
  // =========================================================================
  // 1. Amplificação e Resistência (8)
  // =========================================================================
  Object.freeze({
    id: "amplifyTest",
    category: "amplificationResistance",
    label: "Amplificar Teste",
    labelKey: "ECHOES.Effects.Items.amplifyTest.label",
    description: "+1/+2/+3 apenas para testes relacionados ao escopo declarado do Dom.",
    descriptionKey: "ECHOES.Effects.Items.amplifyTest.description",
    automationStatus: "automated",
    applicability: "tests",
    supportsMultipleInstances: true,
    configFields: ["intensity", "attributeId", "skillId", "scope", "notes"],
    defaultConfig: { intensity: "minor", bonus: 1, attributeId: "", skillId: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "amplifyDamage",
    category: "amplificationResistance",
    label: "Amplificar Dano",
    labelKey: "ECHOES.Effects.Items.amplifyDamage.label",
    description: "+1/+2/+3 no dano de ataques explicitamente abrangidos pelo Dom.",
    descriptionKey: "ECHOES.Effects.Items.amplifyDamage.description",
    automationStatus: "automated",
    applicability: "damage",
    supportsMultipleInstances: true,
    configFields: ["intensity", "damageType", "weaponCategory", "scope", "notes"],
    defaultConfig: { intensity: "minor", bonus: 1, damageType: "physical", weaponCategory: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "amplifyDefense",
    category: "amplificationResistance",
    label: "Amplificar Defesa",
    labelKey: "ECHOES.Effects.Items.amplifyDefense.label",
    description: "+1/+2/+3 na Defesa Física ou Mental (não altera Limiares).",
    descriptionKey: "ECHOES.Effects.Items.amplifyDefense.description",
    automationStatus: "automated",
    applicability: "defense",
    supportsMultipleInstances: true,
    configFields: ["defense", "intensity", "scope", "notes"],
    defaultConfig: { defense: "physical", intensity: "minor", bonus: 1, scope: "", notes: "" }
  }),
  Object.freeze({
    id: "strengthenThresholds",
    category: "amplificationResistance",
    label: "Fortalecer Limiares",
    labelKey: "ECHOES.Effects.Items.strengthenThresholds.label",
    description: "+1/+2/+3 nos Limiares Físicos ou Mentais (não altera Defesa).",
    descriptionKey: "ECHOES.Effects.Items.strengthenThresholds.description",
    automationStatus: "automated",
    applicability: "thresholds",
    deprecated: true,
    replacedBy: Object.freeze(["amplifyProtectionCommon", "amplifyProtectionExotic"]),
    supportsMultipleInstances: true,
    configFields: ["thresholdKind", "intensity", "scope", "notes"],
    defaultConfig: { thresholdKind: "physical", intensity: "minor", bonus: 1, scope: "", notes: "" }
  }),
  Object.freeze({
    id: "amplifyInitiative",
    category: "amplificationResistance",
    label: "Amplificar Iniciativa",
    labelKey: "ECHOES.Effects.Items.amplifyInitiative.label",
    description: "+1/+2/+3 no bônus de Iniciativa do personagem.",
    descriptionKey: "ECHOES.Effects.Items.amplifyInitiative.description",
    automationStatus: "automated",
    applicability: "initiative",
    supportsMultipleInstances: true,
    configFields: ["intensity", "scope", "notes"],
    defaultConfig: { intensity: "minor", bonus: 1, scope: "", notes: "" }
  }),
  Object.freeze({
    id: "effectiveAttribute",
    category: "amplificationResistance",
    label: "Atributo Efetivo",
    labelKey: "ECHOES.Effects.Items.effectiveAttribute.label",
    description: "Aumenta atributo somente em aplicação delimitada (não soma automaticamente em derivados ou dano).",
    descriptionKey: "ECHOES.Effects.Items.effectiveAttribute.description",
    automationStatus: "partial",
    applicability: "tests",
    supportsMultipleInstances: true,
    configFields: ["attributeId", "intensity", "scope", "notes"],
    defaultConfig: { attributeId: "physical", intensity: "minor", bonus: 1, scope: "", notes: "" }
  }),
  Object.freeze({
    id: "specialResistance",
    category: "amplificationResistance",
    label: "Resistência Especial",
    labelKey: "ECHOES.Effects.Items.specialResistance.label",
    description: "Protege contra dano ou condição específica definida narrativamente.",
    descriptionKey: "ECHOES.Effects.Items.specialResistance.description",
    automationStatus: "manual",
    applicability: "resistance",
    deprecated: true,
    replacedBy: Object.freeze(["amplifyProtectionCommon", "amplifyProtectionExotic"]),
    supportsMultipleInstances: true,
    configFields: ["threatCategory", "intensity", "scope", "notes"],
    defaultConfig: { threatCategory: "", intensity: "minor", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "immunity",
    category: "amplificationResistance",
    label: "Imunidade",
    labelKey: "ECHOES.Effects.Items.immunity.label",
    description: "Ignora efeito muito específico, sujeito a limites e exceções claras.",
    descriptionKey: "ECHOES.Effects.Items.immunity.description",
    automationStatus: "manual",
    applicability: "resistance",
    deprecated: true,
    replacedBy: Object.freeze(["immunityCommon", "immunityExotic"]),
    supportsMultipleInstances: true,
    configFields: ["threatCategory", "scope", "notes"],
    defaultConfig: { threatCategory: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "increaseMaxHP",
    category: "amplificationResistance",
    label: "Ampliar Vitalidade",
    labelKey: "ECHOES.Effects.Items.increaseMaxHP.label",
    description: "Passivo: aumenta a Vitalidade máxima em +1 (Menor / 2 PM), +2 (Maior / 5 PM) ou +3 (Extremo / 9 PM — custos experimentais já com passivo embutido). Nunca cura automaticamente ao ativar.",
    descriptionKey: "ECHOES.Effects.Items.increaseMaxHP.description",
    automationStatus: "automated",
    applicability: "hp",
    includesPassiveCost: true,
    experimentalPmCosts: RULES.increaseMaxHpPmCosts,
    supportsMultipleInstances: true,
    configFields: ["intensity", "scope", "notes"],
    defaultConfig: { intensity: "minor", bonus: 1, scope: "", notes: "" }
  }),
  Object.freeze({
    id: "amplifyProtectionCommon",
    category: "amplificationResistance",
    label: "Ampliar Proteção Comum",
    labelKey: "ECHOES.Effects.Items.amplifyProtectionCommon.label",
    description: "Concede Proteção (+1 Menor / +2 Maior / +4 Extrema no LR) contra tipos comuns selecionados (CT, CO, PE, BA). Custo por tipo.",
    descriptionKey: "ECHOES.Effects.Items.amplifyProtectionCommon.description",
    automationStatus: "automated",
    applicability: "resistance",
    allowedDamageTags: COMMON_DAMAGE_TAG_CODES,
    supportsMultipleInstances: true,
    configFields: ["intensity", "damageTags", "origin", "nature", "requiresProperties", "exceptProperties", "scope", "notes"],
    defaultConfig: {
      intensity: "minor",
      bonus: 1,
      damageTags: [],
      origin: "supernatural",
      nature: "both",
      requiresProperties: [],
      exceptProperties: [],
      scope: "",
      notes: ""
    }
  }),
  Object.freeze({
    id: "amplifyProtectionExotic",
    category: "amplificationResistance",
    label: "Ampliar Proteção Exótica",
    labelKey: "ECHOES.Effects.Items.amplifyProtectionExotic.label",
    description: "Concede Proteção (+1 Menor / +2 Maior / +4 Extrema no LR) contra tipos exóticos selecionados (IG..EC). Custo por tipo.",
    descriptionKey: "ECHOES.Effects.Items.amplifyProtectionExotic.description",
    automationStatus: "automated",
    applicability: "resistance",
    allowedDamageTags: EXOTIC_DAMAGE_TAG_CODES,
    supportsMultipleInstances: true,
    configFields: ["intensity", "damageTags", "origin", "nature", "requiresProperties", "exceptProperties", "scope", "notes"],
    defaultConfig: {
      intensity: "minor",
      bonus: 1,
      damageTags: [],
      origin: "supernatural",
      nature: "both",
      requiresProperties: [],
      exceptProperties: [],
      scope: "",
      notes: ""
    }
  }),
  Object.freeze({
    id: "immunityCommon",
    category: "amplificationResistance",
    label: "Imunidade Comum",
    labelKey: "ECHOES.Effects.Items.immunityCommon.label",
    description: "Anula dano de tipos comuns selecionados (CT, CO, PE, BA) ou ataque integral, respeitando escopo e exceções (12 PM/tipo).",
    descriptionKey: "ECHOES.Effects.Items.immunityCommon.description",
    automationStatus: "automated",
    applicability: "resistance",
    allowedDamageTags: COMMON_DAMAGE_TAG_CODES,
    supportsMultipleInstances: true,
    configFields: ["damageTags", "wholeAttack", "immunityId", "origin", "nature", "requiresProperties", "exceptProperties", "scope", "notes"],
    defaultConfig: {
      damageTags: [],
      wholeAttack: false,
      immunityId: "",
      origin: "supernatural",
      nature: "both",
      requiresProperties: [],
      exceptProperties: [],
      scope: "",
      notes: ""
    }
  }),
  Object.freeze({
    id: "immunityExotic",
    category: "amplificationResistance",
    label: "Imunidade Exótica",
    labelKey: "ECHOES.Effects.Items.immunityExotic.label",
    description: "Anula dano de tipos exóticos selecionados (IG..EC) ou ataque integral, respeitando escopo e exceções (8 PM/tipo).",
    descriptionKey: "ECHOES.Effects.Items.immunityExotic.description",
    automationStatus: "automated",
    applicability: "resistance",
    allowedDamageTags: EXOTIC_DAMAGE_TAG_CODES,
    supportsMultipleInstances: true,
    configFields: ["damageTags", "wholeAttack", "immunityId", "origin", "nature", "requiresProperties", "exceptProperties", "scope", "notes"],
    defaultConfig: {
      damageTags: [],
      wholeAttack: false,
      immunityId: "",
      origin: "supernatural",
      nature: "both",
      requiresProperties: [],
      exceptProperties: [],
      scope: "",
      notes: ""
    }
  }),
  Object.freeze({
    id: "regeneration",
    category: "amplificationResistance",
    label: "Regeneração",
    labelKey: "ECHOES.Effects.Items.regeneration.label",
    description: "Recupera 1 VIT até o máximo por frequência (1/cena 3 PM, 1/3 turnos 6 PM, 1/turno 12 PM — já inclui passivo). Não cura Sequelas nem LUC.",
    descriptionKey: "ECHOES.Effects.Items.regeneration.description",
    automationStatus: "automated",
    applicability: "hp",
    includesPassiveCost: true,
    experimentalPmCosts: REGENERATION_PM_COSTS,
    supportsMultipleInstances: true,
    configFields: ["frequency", "allowWhileDowned", "scope", "notes"],
    defaultConfig: {
      frequency: "scene",
      allowWhileDowned: false,
      resource: "hp",
      scope: "",
      notes: ""
    }
  }),
  Object.freeze({
    id: "unbreakableGuard",
    category: "amplificationResistance",
    label: "Guarda Inquebrável",
    labelKey: "ECHOES.Effects.Items.unbreakableGuard.label",
    description: "Impede que golpes abaixo do Limiar de Resistência rompam a Guarda Alta do personagem.",
    descriptionKey: "ECHOES.Effects.Items.unbreakableGuard.description",
    automationStatus: "automated",
    applicability: "resistance",
    supportsMultipleInstances: true,
    configFields: ["scope", "notes"],
    defaultConfig: { scope: "", notes: "" }
  }),
  Object.freeze({
    id: "vulnerability",
    category: "amplificationResistance",
    label: "Vulnerabilidade",
    labelKey: "ECHOES.Effects.Items.vulnerability.label",
    description: "Fraqueza defensiva contra tipos selecionados (-2/-4 no LR ou Extrema). Sem reembolso automático de PM.",
    descriptionKey: "ECHOES.Effects.Items.vulnerability.description",
    automationStatus: "automated",
    applicability: "resistance",
    supportsMultipleInstances: true,
    configFields: ["severity", "damageTags", "nature", "requiresProperties", "exceptProperties", "scope", "notes"],
    defaultConfig: {
      severity: "vulnerable",
      damageTags: [],
      nature: "both",
      requiresProperties: [],
      exceptProperties: [],
      scope: "",
      notes: ""
    }
  }),

  // =========================================================================
  // 2. Ofensiva e Controle (10)
  // =========================================================================
  Object.freeze({
    id: "supernaturalAttack",
    category: "offensiveControl",
    label: "Ataque Sobrenatural",
    labelKey: "ECHOES.Effects.Items.supernaturalAttack.label",
    description: "Ataque sobrenatural físico ou mental com fórmula de dados e Letalidade próprias.",
    descriptionKey: "ECHOES.Effects.Items.supernaturalAttack.description",
    automationStatus: "partial",
    applicability: "attack",
    supportsMultipleInstances: true,
    configFields: ["presetKey", "damageType", "damageTags", "damageFormula", "flatDamageBonus", "lethality", "skillId", "range", "lethal", "notes", "attackModes"],
    defaultConfig: {
      presetKey: "",
      damageType: "physical",
      damageTags: [],
      damageFormula: "2d6",
      flatDamageBonus: 0,
      lethality: RULES.defaultLethality,
      skillId: "channeling",
      range: "short",
      lethal: true,
      attackModes: null,
      notes: ""
    }
  }),
  Object.freeze({
    id: "penetration",
    category: "offensiveControl",
    label: "Penetração",
    labelKey: "ECHOES.Effects.Items.penetration.label",
    description: "Ignora Proteções por origem selecionada (Equipamento, Natural, Sobrenatural; 4 PM por origem).",
    descriptionKey: "ECHOES.Effects.Items.penetration.description",
    automationStatus: "automated",
    applicability: "attack",
    supportsMultipleInstances: true,
    configFields: ["penetrationOrigins", "weaponCategory", "damageType", "giftOnly", "targetProtection", "scope", "notes"],
    defaultConfig: {
      penetrationOrigins: [],
      weaponCategory: "",
      damageType: "",
      giftOnly: false,
      targetProtection: "",
      scope: "",
      notes: ""
    }
  }),
  Object.freeze({
    id: "bypassImmunity",
    category: "offensiveControl",
    label: "Superar Imunidade",
    labelKey: "ECHOES.Effects.Items.bypassImmunity.label",
    description: "Permite superar Imunidades específicas identificadas por ID (8 PM).",
    descriptionKey: "ECHOES.Effects.Items.bypassImmunity.description",
    automationStatus: "automated",
    applicability: "attack",
    supportsMultipleInstances: true,
    configFields: ["bypassImmunityIds", "weaponCategory", "damageType", "giftOnly", "scope", "notes"],
    defaultConfig: {
      bypassImmunityIds: [],
      weaponCategory: "",
      damageType: "",
      giftOnly: false,
      scope: "",
      notes: ""
    }
  }),
  Object.freeze({
    id: "imbueAttack",
    category: "offensiveControl",
    label: "Imbuir Ataque",
    labelKey: "ECHOES.Effects.Items.imbueAttack.label",
    description: "Adiciona tipos de dano e/ou propriedades autorizadas ao ataque compatível.",
    descriptionKey: "ECHOES.Effects.Items.imbueAttack.description",
    automationStatus: "automated",
    applicability: "attack",
    supportsMultipleInstances: true,
    configFields: ["damageTags", "properties", "weaponCategory", "damageType", "giftOnly", "scope", "notes"],
    defaultConfig: {
      damageTags: [],
      properties: [],
      weaponCategory: "",
      damageType: "",
      giftOnly: false,
      scope: "",
      notes: ""
    }
  }),
  Object.freeze({
    id: "alterDamageType",
    category: "offensiveControl",
    label: "Alterar Tipo de Dano",
    labelKey: "ECHOES.Effects.Items.alterDamageType.label",
    description: "Substitui os tipos de dano de ataques compatíveis pelos tipos declarados.",
    descriptionKey: "ECHOES.Effects.Items.alterDamageType.description",
    automationStatus: "automated",
    applicability: "attack",
    supportsMultipleInstances: true,
    configFields: ["damageTags", "weaponCategory", "damageType", "giftOnly", "scope", "notes"],
    defaultConfig: {
      damageTags: [],
      weaponCategory: "",
      damageType: "",
      giftOnly: false,
      scope: "",
      notes: ""
    }
  }),
  Object.freeze({
    id: "immobilization",
    category: "offensiveControl",
    label: "Imobilização",
    labelKey: "ECHOES.Effects.Items.immobilization.label",
    description: "Restringe movimentos de um alvo com condição de escape definida.",
    descriptionKey: "ECHOES.Effects.Items.immobilization.description",
    automationStatus: "manual",
    applicability: "control",
    supportsMultipleInstances: true,
    configFields: ["targetScope", "duration", "escapeCondition", "notes"],
    defaultConfig: { targetScope: "", duration: "", escapeCondition: "", notes: "" }
  }),
  Object.freeze({
    id: "forcedMovement",
    category: "offensiveControl",
    label: "Deslocamento Forçado",
    labelKey: "ECHOES.Effects.Items.forcedMovement.label",
    description: "Empurra, puxa ou arremessa alvos entre faixas narrativas.",
    descriptionKey: "ECHOES.Effects.Items.forcedMovement.description",
    automationStatus: "manual",
    applicability: "control",
    supportsMultipleInstances: true,
    configFields: ["direction", "rangeBands", "targetScope", "notes"],
    defaultConfig: { direction: "", rangeBands: 1, targetScope: "", notes: "" }
  }),
  Object.freeze({
    id: "debilitation",
    category: "offensiveControl",
    label: "Debilitação",
    labelKey: "ECHOES.Effects.Items.debilitation.label",
    description: "Aplica penalidade temporária sobre atributo, Skill ou ação do alvo.",
    descriptionKey: "ECHOES.Effects.Items.debilitation.description",
    automationStatus: "manual",
    applicability: "control",
    supportsMultipleInstances: true,
    configFields: ["targetScope", "penaltyValue", "duration", "notes"],
    defaultConfig: { targetScope: "", penaltyValue: -1, duration: "", notes: "" }
  }),
  Object.freeze({
    id: "supernaturalCondition",
    category: "offensiveControl",
    label: "Condição Sobrenatural",
    labelKey: "ECHOES.Effects.Items.supernaturalCondition.label",
    description: "Aplica condição sobrenatural específica com duração e remoção definidas.",
    descriptionKey: "ECHOES.Effects.Items.supernaturalCondition.description",
    automationStatus: "manual",
    applicability: "control",
    supportsMultipleInstances: true,
    configFields: ["conditionName", "duration", "escapeCondition", "notes"],
    defaultConfig: { conditionName: "", duration: "", escapeCondition: "", notes: "" }
  }),
  Object.freeze({
    id: "barrier",
    category: "offensiveControl",
    label: "Barreira",
    labelKey: "ECHOES.Effects.Items.barrier.label",
    description: "Bloqueia ataques, movimento ou acesso em uma área/zona.",
    descriptionKey: "ECHOES.Effects.Items.barrier.description",
    automationStatus: "manual",
    applicability: "control",
    supportsMultipleInstances: true,
    configFields: ["blockType", "duration", "scope", "notes"],
    defaultConfig: { blockType: "", duration: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "areaAttack",
    category: "offensiveControl",
    label: "Ataque em Área",
    labelKey: "ECHOES.Effects.Items.areaAttack.label",
    description: "Estende efeito ofensivo a múltiplos alvos em uma zona.",
    descriptionKey: "ECHOES.Effects.Items.areaAttack.description",
    automationStatus: "manual",
    applicability: "attack",
    supportsMultipleInstances: true,
    configFields: ["targetScope", "scope", "notes"],
    defaultConfig: { targetScope: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "extraAttack",
    category: "offensiveControl",
    label: "Ataque Adicional",
    labelKey: "ECHOES.Effects.Items.extraAttack.label",
    description: "Durante uma Ação Principal usada para atacar, permite 1 ataque extra opcional com −2 no acerto: Menor (1/cena, 3 PM), Maior (2/cena, 6 PM) ou Extrema (1/turno, 9 PM — já inclui passividade). Máx. 1/turno.",
    descriptionKey: "ECHOES.Effects.Items.extraAttack.description",
    automationStatus: "automated",
    applicability: "attack",
    includesPassiveCost: true,
    experimentalPmCosts: RULES.extraAttackPmCosts,
    supportsMultipleInstances: true,
    configFields: ["intensity", "scope", "notes"],
    defaultConfig: { intensity: "minor", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "amplifyLethality",
    category: "offensiveControl",
    label: "Ampliar Letalidade",
    labelKey: "ECHOES.Effects.Items.amplifyLethality.label",
    description: "Amplia a Letalidade (limite de conversão de Shifts em dano) em ataques compatíveis: Menor (+1, 1 PM), Maior (+2, 3 PM) ou Extrema (+3, 6 PM). Não concede acerto nem dano direto.",
    descriptionKey: "ECHOES.Effects.Items.amplifyLethality.description",
    automationStatus: "automated",
    applicability: "attack",
    supportsMultipleInstances: true,
    configFields: ["intensity", "weaponCategory", "damageType", "skillId", "scope", "notes"],
    defaultConfig: { intensity: "minor", bonus: 1, weaponCategory: "", damageType: "", skillId: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "fastReload",
    category: "offensiveControl",
    label: "Recarga Rápida / Instantânea",
    labelKey: "ECHOES.Effects.Items.fastReload.label",
    description: "Reduz o custo de ação da recarga: Menor — Recarga Rápida (Movimento, 3 PM) ou Maior — Recarga Instantânea (Ação Livre 1×/turno, 6 PM).",
    descriptionKey: "ECHOES.Effects.Items.fastReload.description",
    automationStatus: "automated",
    applicability: "attack",
    supportsMultipleInstances: true,
    configFields: ["intensity", "weaponCategory", "ammoCategory", "giftOnly", "scope", "notes"],
    defaultConfig: { intensity: "minor", weaponCategory: "", ammoCategory: "", giftOnly: false, scope: "", notes: "" }
  }),
  Object.freeze({
    id: "expandedCapacity",
    category: "offensiveControl",
    label: "Capacidade Ampliada",
    labelKey: "ECHOES.Effects.Items.expandedCapacity.label",
    description: "Amplia em +2 a capacidade máxima (CAP) da arma compatível (3 PM, não cumulativo).",
    descriptionKey: "ECHOES.Effects.Items.expandedCapacity.description",
    automationStatus: "automated",
    applicability: "attack",
    supportsMultipleInstances: true,
    configFields: ["capBonus", "weaponCategory", "ammoCategory", "giftOnly", "scope", "notes"],
    defaultConfig: { capBonus: EXPANDED_CAPACITY_CAP_BONUS, weaponCategory: "", ammoCategory: "", giftOnly: false, scope: "", notes: "" }
  }),

  // =========================================================================
  // 3. Mobilidade e Transformação (6)
  // =========================================================================
  Object.freeze({
    id: "enhancedMobility",
    category: "mobilityTransformation",
    label: "Mobilidade Aprimorada",
    labelKey: "ECHOES.Effects.Items.enhancedMobility.label",
    description: "Aumenta deslocamento, salto ou velocidade em faixas narrativas.",
    descriptionKey: "ECHOES.Effects.Items.enhancedMobility.description",
    automationStatus: "manual",
    applicability: "mobility",
    supportsMultipleInstances: true,
    configFields: ["rangeBands", "scope", "notes"],
    defaultConfig: { rangeBands: 1, scope: "", notes: "" }
  }),
  Object.freeze({
    id: "flight",
    category: "mobilityTransformation",
    label: "Voo",
    labelKey: "ECHOES.Effects.Items.flight.label",
    description: "Permite mover-se pelo ar conforme limitações e duração do Dom.",
    descriptionKey: "ECHOES.Effects.Items.flight.description",
    automationStatus: "manual",
    applicability: "mobility",
    supportsMultipleInstances: true,
    configFields: ["duration", "scope", "notes"],
    defaultConfig: { duration: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "teleportation",
    category: "mobilityTransformation",
    label: "Teletransporte",
    labelKey: "ECHOES.Effects.Items.teleportation.label",
    description: "Reposicionamento instantâneo entre faixas narrativas com restrições.",
    descriptionKey: "ECHOES.Effects.Items.teleportation.description",
    automationStatus: "manual",
    applicability: "mobility",
    supportsMultipleInstances: true,
    configFields: ["range", "targetScope", "scope", "notes"],
    defaultConfig: { range: "short", targetScope: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "intangibility",
    category: "mobilityTransformation",
    label: "Intangibilidade",
    labelKey: "ECHOES.Effects.Items.intangibility.label",
    description: "Atravessa matéria sólida ou permite que ataques o atravessem.",
    descriptionKey: "ECHOES.Effects.Items.intangibility.description",
    automationStatus: "manual",
    applicability: "transformation",
    supportsMultipleInstances: true,
    configFields: ["duration", "scope", "notes"],
    defaultConfig: { duration: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "metamorphosis",
    category: "mobilityTransformation",
    label: "Metamorfose",
    labelKey: "ECHOES.Effects.Items.metamorphosis.label",
    description: "Altera aparência, anatomia ou propriedades físicas.",
    descriptionKey: "ECHOES.Effects.Items.metamorphosis.description",
    automationStatus: "manual",
    applicability: "transformation",
    supportsMultipleInstances: true,
    configFields: ["forms", "duration", "scope", "notes"],
    defaultConfig: { forms: "", duration: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "adaptation",
    category: "mobilityTransformation",
    label: "Adaptação",
    labelKey: "ECHOES.Effects.Items.adaptation.label",
    description: "Permite operar normalmente em ambientes hostis ou extremos.",
    descriptionKey: "ECHOES.Effects.Items.adaptation.description",
    automationStatus: "manual",
    applicability: "transformation",
    supportsMultipleInstances: true,
    configFields: ["environment", "duration", "scope", "notes"],
    defaultConfig: { environment: "", duration: "", scope: "", notes: "" }
  }),

  // =========================================================================
  // 4. Percepção, Criação e Manipulação (8)
  // =========================================================================
  Object.freeze({
    id: "supernaturalSense",
    category: "perceptionCreationManipulation",
    label: "Sentido Sobrenatural",
    labelKey: "ECHOES.Effects.Items.supernaturalSense.label",
    description: "Detecta elementos, energias ou presenças imperceptíveis.",
    descriptionKey: "ECHOES.Effects.Items.supernaturalSense.description",
    automationStatus: "manual",
    applicability: "perception",
    supportsMultipleInstances: true,
    configFields: ["detectedTarget", "range", "scope", "notes"],
    defaultConfig: { detectedTarget: "", range: "medium", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "revelation",
    category: "perceptionCreationManipulation",
    label: "Revelação",
    labelKey: "ECHOES.Effects.Items.revelation.label",
    description: "Descobre informações ocultas, verdades ou rastros sobrenaturais.",
    descriptionKey: "ECHOES.Effects.Items.revelation.description",
    automationStatus: "manual",
    applicability: "perception",
    supportsMultipleInstances: true,
    configFields: ["infoType", "range", "scope", "notes"],
    defaultConfig: { infoType: "", range: "short", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "illusion",
    category: "perceptionCreationManipulation",
    label: "Ilusão",
    labelKey: "ECHOES.Effects.Items.illusion.label",
    description: "Altera a percepção sensorial de alvos.",
    descriptionKey: "ECHOES.Effects.Items.illusion.description",
    automationStatus: "manual",
    applicability: "perception",
    supportsMultipleInstances: true,
    configFields: ["senses", "targetScope", "duration", "notes"],
    defaultConfig: { senses: "", targetScope: "", duration: "", notes: "" }
  }),
  Object.freeze({
    id: "creation",
    category: "perceptionCreationManipulation",
    label: "Criação",
    labelKey: "ECHOES.Effects.Items.creation.label",
    description: "Materializa objetos, estruturas ou substâncias sob limites claros.",
    descriptionKey: "ECHOES.Effects.Items.creation.description",
    automationStatus: "manual",
    applicability: "creation",
    supportsMultipleInstances: true,
    configFields: ["substance", "duration", "scope", "notes"],
    defaultConfig: { substance: "", duration: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "summoning",
    category: "perceptionCreationManipulation",
    label: "Invocação",
    labelKey: "ECHOES.Effects.Items.summoning.label",
    description: "Invoca ou convoca entidade auxiliar temporária.",
    descriptionKey: "ECHOES.Effects.Items.summoning.description",
    automationStatus: "manual",
    applicability: "creation",
    supportsMultipleInstances: true,
    configFields: ["entityType", "duration", "scope", "notes"],
    defaultConfig: { entityType: "", duration: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "manipulation",
    category: "perceptionCreationManipulation",
    label: "Manipulação",
    labelKey: "ECHOES.Effects.Items.manipulation.label",
    description: "Controla matéria, energia ou fenômeno dentro do Domínio.",
    descriptionKey: "ECHOES.Effects.Items.manipulation.description",
    automationStatus: "manual",
    applicability: "manipulation",
    supportsMultipleInstances: true,
    configFields: ["domainTarget", "targetScope", "scope", "notes"],
    defaultConfig: { domainTarget: "", targetScope: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "nullification",
    category: "perceptionCreationManipulation",
    label: "Anulação",
    labelKey: "ECHOES.Effects.Items.nullification.label",
    description: "Interrompe, suprime ou enfraquece efeito sobrenatural.",
    descriptionKey: "ECHOES.Effects.Items.nullification.description",
    automationStatus: "manual",
    applicability: "manipulation",
    supportsMultipleInstances: true,
    configFields: ["targetEffect", "scope", "notes"],
    defaultConfig: { targetEffect: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "restoration",
    category: "perceptionCreationManipulation",
    label: "Restauração",
    labelKey: "ECHOES.Effects.Items.restoration.label",
    description: "Recupera, repara ou resolve condição ou dano sob critérios narrativos.",
    descriptionKey: "ECHOES.Effects.Items.restoration.description",
    automationStatus: "manual",
    applicability: "manipulation",
    supportsMultipleInstances: true,
    configFields: ["targetScope", "recoveryType", "scope", "notes"],
    defaultConfig: { targetScope: "", recoveryType: "", scope: "", notes: "" }
  }),
  Object.freeze({
    id: "manifestedAmmo",
    category: "perceptionCreationManipulation",
    label: "Munição Manifestada",
    labelKey: "ECHOES.Effects.Items.manifestedAmmo.label",
    description: "Dispensa reserva de inventário na recarga (4 PM), mantendo a ação de recarga e aplicando apenas propriedades especiais autorizadas.",
    descriptionKey: "ECHOES.Effects.Items.manifestedAmmo.description",
    automationStatus: "automated",
    applicability: "creation",
    supportsMultipleInstances: true,
    configFields: [
      "weaponCategory",
      "ammoCategory",
      "specialType",
      "damageTags",
      "properties",
      "penetrationOrigins",
      "bypassImmunityIds",
      "giftOnly",
      "scope",
      "notes"
    ],
    defaultConfig: {
      weaponCategory: "",
      ammoCategory: "",
      specialType: "conventional",
      damageTags: [],
      properties: [],
      penetrationOrigins: [],
      bypassImmunityIds: [],
      giftOnly: false,
      scope: "",
      notes: ""
    }
  })
]);

export const CANONICAL_EFFECT_IDS = Object.freeze(EFFECT_CATALOG.map((e) => e.id));
export const DEPRECATED_EFFECT_IDS = Object.freeze(
  EFFECT_CATALOG.filter((e) => e.deprecated).map((e) => e.id)
);
export const LEGACY_EFFECT_ID_ALIASES = Object.freeze({
  offensivePotential: "amplifyLethality",
  potencialOfensivo: "amplifyLethality"
});
export const EFFECT_INSTANCE_TYPES = Object.freeze([
  ...CANONICAL_EFFECT_IDS,
  ...Object.keys(LEGACY_EFFECT_ID_ALIASES),
  "custom"
]);

const EFFECT_BY_ID = new Map(EFFECT_CATALOG.map((entry) => [entry.id, entry]));

export function normalizeEffectTypeId(type) {
  const key = String(type ?? "").trim();
  return LEGACY_EFFECT_ID_ALIASES[key] ?? key;
}

export const CUSTOM_EFFECT_DEFINITION = Object.freeze({
  id: "custom",
  category: "custom",
  label: "Aplicação Personalizada (Manual)",
  labelKey: "ECHOES.Effects.customLabel",
  description: "Aplicação narrativa personalizada fora dos tipos canônicos; resolvida manualmente.",
  descriptionKey: "ECHOES.Effects.customDescription",
  automationStatus: "manual",
  applicability: "manual",
  supportsMultipleInstances: true,
  configFields: ["scope", "notes"],
  defaultConfig: { scope: "", notes: "" }
});

export const EFFECT_PM_TIERS = Object.freeze({
  standardAmp: Object.freeze({ minor: 1, major: 3, extreme: 6, custom: 1 }),
  increaseMaxHP: Object.freeze({ minor: 2, major: 5, extreme: 9, custom: 2 }),
  extraAttack: Object.freeze({ minor: 3, major: 6, extreme: 9, custom: 3 }),
  tacticalUtility: Object.freeze({ minor: 1, major: 3, extreme: 5, custom: 1 }),
  highImpact: Object.freeze({ minor: 2, major: 4, extreme: 7, custom: 2 })
});

export const EFFECT_PM_TIER_BY_ID = Object.freeze({
  // Amplificações numéricas padrão (1 / 3 / 6)
  amplifyTest: "standardAmp",
  amplifyDamage: "standardAmp",
  amplifyDefense: "standardAmp",
  strengthenThresholds: "standardAmp",
  amplifyInitiative: "standardAmp",
  effectiveAttribute: "standardAmp",
  amplifyLethality: "standardAmp",
  // Específicos já com passividade / frequência inclusa
  increaseMaxHP: "increaseMaxHP",
  extraAttack: "extraAttack",
  // Táticos / utilidade / sensoriais (1 / 3 / 5)
  supernaturalAttack: "tacticalUtility",
  penetration: "tacticalUtility",
  forcedMovement: "tacticalUtility",
  debilitation: "tacticalUtility",
  specialResistance: "tacticalUtility",
  enhancedMobility: "tacticalUtility",
  adaptation: "tacticalUtility",
  supernaturalSense: "tacticalUtility",
  revelation: "tacticalUtility",
  illusion: "tacticalUtility",
  // Alto impacto / controle forte / criação (2 / 4 / 7)
  immobilization: "highImpact",
  supernaturalCondition: "highImpact",
  barrier: "highImpact",
  areaAttack: "highImpact",
  flight: "highImpact",
  teleportation: "highImpact",
  intangibility: "highImpact",
  metamorphosis: "highImpact",
  creation: "highImpact",
  summoning: "highImpact",
  manipulation: "highImpact",
  nullification: "highImpact",
  restoration: "highImpact",
  immunity: "highImpact",
  amplifyProtectionCommon: "standardAmp",
  amplifyProtectionExotic: "standardAmp",
  immunityCommon: "highImpact",
  immunityExotic: "highImpact",
  regeneration: "highImpact",
  unbreakableGuard: "highImpact",
  vulnerability: "tacticalUtility",
  bypassImmunity: "highImpact",
  imbueAttack: "tacticalUtility",
  alterDamageType: "tacticalUtility",
  fastReload: "tacticalUtility",
  expandedCapacity: "tacticalUtility",
  manifestedAmmo: "highImpact"
});

const EFFECTS_WITH_INCLUDED_ACTIVATION_COST = new Set(["increaseMaxHP", "extraAttack", "regeneration"]);

/**
 * Retorna true quando o custo-base do efeito já embute passividade ou frequência própria
 * (Manual §7: Ampliar Pontos de Vida e Ataque Adicional não sofrem dupla cobrança de Ativação).
 */
export function effectIncludesActivationCost(effectType) {
  const normalized = normalizeEffectTypeId(effectType);
  return EFFECTS_WITH_INCLUDED_ACTIVATION_COST.has(normalized);
}

/**
 * Valida e normaliza um valor numérico inteiro para Intensidade Personalizada (sem teto artificial).
 * Rejeita valores vazios, não numéricos, decimais ou não finitos.
 */
export function sanitizeCustomIntensityValue(rawValue, { fallback = 0 } = {}) {
  const safeFallback = Number.isFinite(Number(fallback)) ? Math.trunc(Number(fallback)) : 0;
  if (rawValue === null || rawValue === undefined || typeof rawValue === "boolean") {
    return { valid: false, value: safeFallback };
  }
  if (typeof rawValue === "string") {
    const trimmed = rawValue.trim();
    if (!/^[+-]?\d+$/.test(trimmed)) {
      return { valid: false, value: safeFallback };
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isSafeInteger(parsed)) {
      return { valid: false, value: safeFallback };
    }
    return { valid: true, value: parsed };
  }
  if (typeof rawValue === "number" && Number.isSafeInteger(rawValue)) {
    return { valid: true, value: rawValue };
  }
  return { valid: false, value: safeFallback };
}

const NUMERIC_BONUS_PM_TIERS = new Set(["standardAmp", "increaseMaxHP"]);
const CONVENTIONAL_BONUS_TO_INTENSITY = Object.freeze({
  1: "minor",
  2: "major",
  3: "extreme"
});

const PROTECTION_EFFECT_CONFIG = Object.freeze({
  amplifyProtectionCommon: Object.freeze({ kind: "common", allowedTags: COMMON_DAMAGE_TAG_CODES }),
  amplifyProtectionExotic: Object.freeze({ kind: "exotic", allowedTags: EXOTIC_DAMAGE_TAG_CODES })
});

const IMMUNITY_EFFECT_CONFIG = Object.freeze({
  immunityCommon: Object.freeze({ kind: "common", allowedTags: COMMON_DAMAGE_TAG_CODES }),
  immunityExotic: Object.freeze({ kind: "exotic", allowedTags: EXOTIC_DAMAGE_TAG_CODES })
});

function getUniqueAllowedTags(rawTags, allowedTags) {
  if (!Array.isArray(rawTags)) return [];
  const allowed = new Set(allowedTags);
  return [...new Set(rawTags.filter((tag) => allowed.has(tag)))];
}

/**
 * Resolve o bônus numérico de Proteção (+1/+2/+4 ou valor inteiro positivo personalizado).
 */
export function resolveProtectionBonus(config = {}) {
  const intensity = config?.intensity;
  if (intensity && intensity !== "custom" && PROTECTION_INTENSITY_BONUSES[intensity] !== undefined) {
    return PROTECTION_INTENSITY_BONUSES[intensity];
  }
  const parsed = sanitizeCustomIntensityValue(config?.bonus);
  return parsed.valid && parsed.value > 0 ? parsed.value : 0;
}

/**
 * Resolve o custo-base de PM e informa se existe regra automática de custo para a intensidade informada.
 * Para intensidade `"custom"`, utiliza a regra existente apenas quando o valor coincide com uma faixa
 * convencional (1/2/3 em efeitos numéricos); fora disso, não inventa fórmula e sinaliza `hasRule: false`.
 */
export function resolveEffectPmCost(effectType, intensity = "minor", { customValue = null, config = null } = {}) {
  const normalized = normalizeEffectTypeId(effectType);
  const tierId = EFFECT_PM_TIER_BY_ID[normalized] ?? "tacticalUtility";
  const table = EFFECT_PM_TIERS[tierId] ?? EFFECT_PM_TIERS.tacticalUtility;
  const cfg = config ?? {};

  const protectionSpec = PROTECTION_EFFECT_CONFIG[normalized];
  if (protectionSpec) {
    const tags = getUniqueAllowedTags(cfg.damageTags, protectionSpec.allowedTags);
    if (intensity === "minor" || intensity === "major" || intensity === "extreme") {
      const rate = PROTECTION_PM_COSTS_PER_TAG[protectionSpec.kind][intensity];
      return { cost: rate * tags.length, hasRule: true, tierId: normalized };
    }
    return { cost: 0, hasRule: false, tierId: normalized };
  }

  const immunitySpec = IMMUNITY_EFFECT_CONFIG[normalized];
  if (immunitySpec) {
    const tags = getUniqueAllowedTags(cfg.damageTags, immunitySpec.allowedTags);
    if (tags.length > 0) {
      return { cost: IMMUNITY_PM_COSTS_PER_TAG[immunitySpec.kind] * tags.length, hasRule: true, tierId: normalized };
    }
    if (cfg.wholeAttack === true) {
      return { cost: 0, hasRule: false, tierId: normalized };
    }
    return { cost: 0, hasRule: true, tierId: normalized };
  }

  if (normalized === "penetration") {
    const origins = getUniqueAllowedTags(cfg.penetrationOrigins, PROTECTION_ORIGINS);
    if (origins.length > 0) {
      return { cost: PENETRATION_PM_COST_PER_ORIGIN * origins.length, hasRule: true, tierId: normalized };
    }
  }

  if (normalized === "bypassImmunity") {
    return { cost: BYPASS_IMMUNITY_PM_COST, hasRule: true, tierId: normalized };
  }

  if (normalized === "regeneration") {
    const freq = REGENERATION_FREQUENCIES.includes(cfg.frequency) ? cfg.frequency : "scene";
    if (freq === "custom") {
      return { cost: 0, hasRule: false, tierId: normalized };
    }
    return { cost: REGENERATION_PM_COSTS[freq] ?? REGENERATION_PM_COSTS.scene, hasRule: true, tierId: normalized };
  }

  if (normalized === "vulnerability") {
    return { cost: 0, hasRule: true, tierId: normalized };
  }

  if (normalized === "unbreakableGuard" || normalized === "imbueAttack" || normalized === "alterDamageType") {
    return { cost: 0, hasRule: false, tierId: normalized };
  }

  if (normalized === "fastReload") {
    if (intensity === "minor" || intensity === "major") {
      return { cost: FAST_RELOAD_PM_COSTS[intensity], hasRule: true, tierId: normalized };
    }
    return { cost: 0, hasRule: false, tierId: normalized };
  }

  if (normalized === "expandedCapacity") {
    const capBonus = Math.trunc(Number(cfg.capBonus ?? EXPANDED_CAPACITY_CAP_BONUS));
    if (capBonus === EXPANDED_CAPACITY_CAP_BONUS) {
      return { cost: EXPANDED_CAPACITY_PM_COST, hasRule: true, tierId: normalized };
    }
    return { cost: 0, hasRule: false, tierId: normalized };
  }

  if (normalized === "manifestedAmmo") {
    return { cost: MANIFESTED_AMMO_PM_COST, hasRule: true, tierId: normalized };
  }

  if (intensity === "minor" || intensity === "major" || intensity === "extreme") {
    return { cost: table[intensity], hasRule: true, tierId };
  }

  if (intensity === "custom") {
    if (NUMERIC_BONUS_PM_TIERS.has(tierId)) {
      const parsed = sanitizeCustomIntensityValue(customValue);
      if (parsed.valid && CONVENTIONAL_BONUS_TO_INTENSITY[parsed.value]) {
        const mappedKey = CONVENTIONAL_BONUS_TO_INTENSITY[parsed.value];
        return { cost: table[mappedKey], hasRule: true, tierId };
      }
    }
    return { cost: 0, hasRule: false, tierId };
  }

  return { cost: table.minor, hasRule: true, tierId };
}

/**
 * Retorna o custo-base sugerido de PM para um efeito + intensidade (Echoes v2.0.1).
 */
export function getEffectPmBaseCost(effectType, intensity = "minor", { customValue = null, config = null } = {}) {
  if (config !== null || (intensity === "custom" && customValue !== null && customValue !== undefined)) {
    return resolveEffectPmCost(effectType, intensity, { customValue, config }).cost;
  }
  const normalized = normalizeEffectTypeId(effectType);
  const tierId = EFFECT_PM_TIER_BY_ID[normalized] ?? "tacticalUtility";
  const table = EFFECT_PM_TIERS[tierId] ?? EFFECT_PM_TIERS.tacticalUtility;
  const key = ["minor", "major", "extreme", "custom"].includes(intensity) ? intensity : "minor";
  return table[key] ?? table.minor;
}

/**
 * Retorna o rótulo formatado de Intensidade incluindo o bônus mecânico ou frequência correspondente
 * (Echoes v2.0.1 §2.3):
 * - Padrão numérico / geral: Menor (+1), Maior (+2), Extrema (+3)
 * - Proteções Comum/Exótica: Menor (+1), Maior (+2), Extrema (+4)
 * - Ataque Adicional: Menor (1 uso/cena), Maior (2 usos/cena), Extrema (1 uso/turno)
 * - Personalizada: exibe o valor numérico entre parênteses quando informado via `customValue`.
 */
export function getIntensityLabel(intensity, effectIds = [], { customValue = null } = {}) {
  const ids = Array.isArray(effectIds)
    ? effectIds.map((id) => normalizeEffectTypeId(id))
    : effectIds
      ? [normalizeEffectTypeId(effectIds)]
      : [];
  const isExtraAttack = ids.length > 0 && ids.every((id) => id === "extraAttack");
  const isProtection = ids.length > 0 && ids.every((id) => id in PROTECTION_EFFECT_CONFIG);
  const isFastReload = ids.length > 0 && ids.every((id) => id === "fastReload");

  const formatCustomLabel = () => {
    if (customValue !== null && customValue !== undefined && customValue !== "") {
      const parsed = sanitizeCustomIntensityValue(customValue);
      if (parsed.valid) {
        const signed = parsed.value > 0 ? `+${parsed.value}` : `${parsed.value}`;
        return `Personalizada (${signed})`;
      }
    }
    return "Personalizada";
  };

  if (isFastReload) {
    switch (intensity) {
      case "minor": return "Menor — Recarga Rápida (Movimento)";
      case "major": return "Maior — Recarga Instantânea (Ação Livre 1×/turno)";
      case "custom": return "Personalizada";
      default: return String(intensity || "");
    }
  }

  if (isExtraAttack) {
    switch (intensity) {
      case "minor": return "Menor (1 uso/cena)";
      case "major": return "Maior (2 usos/cena)";
      case "extreme": return "Extrema (1 uso/turno)";
      case "custom": return formatCustomLabel();
      default: return String(intensity || "");
    }
  }

  if (isProtection) {
    switch (intensity) {
      case "minor": return "Menor (+1)";
      case "major": return "Maior (+2)";
      case "extreme": return "Extrema (+4)";
      case "custom": return formatCustomLabel();
      default: return String(intensity || "");
    }
  }

  switch (intensity) {
    case "minor": return "Menor (+1)";
    case "major": return "Maior (+2)";
    case "extreme": return "Extrema (+3)";
    case "custom": return formatCustomLabel();
    default: return String(intensity || "");
  }
}

/**
 * Constrói a lista de opções de Intensidade formatada para o tipo de efeito especificado.
 */
export function getIntensityOptions(effectType = null) {
  const normalized = effectType ? normalizeEffectTypeId(effectType) : null;
  const ids = normalized ? [normalized] : [];
  const levels = normalized === "fastReload" ? ["minor", "major", "custom"] : ["minor", "major", "extreme", "custom"];
  return levels.map((value) => ({
    value,
    label: getIntensityLabel(value, ids)
  }));
}

export function getEffectDefinition(type) {
  const normalized = normalizeEffectTypeId(type);
  if (normalized === "custom") return CUSTOM_EFFECT_DEFINITION;
  return EFFECT_BY_ID.get(normalized) ?? null;
}

/**
 * Normaliza texto para busca tolerante a acentos e caixa.
 */
export function normalizeSearchText(str) {
  return String(str ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Pesquisa no catálogo dos 30 efeitos canônicos por nome, descrição, ID ou categoria.
 */
export function searchEffectCatalog(query = "", { category = null, includeDeprecated = false } = {}) {
  const q = normalizeSearchText(query);
  return EFFECT_CATALOG.filter((entry) => {
    if (!includeDeprecated && entry.deprecated) return false;
    if (category && entry.category !== category) return false;
    if (!q) return true;
    const haystack = normalizeSearchText(`${entry.label} ${entry.description} ${entry.id}`);
    return haystack.includes(q);
  });
}

/**
 * Gera um identificador estável único para cada instância de efeito na Manifestação.
 */
export function generateEffectInstanceId(prefix = "eff") {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `${prefix}_${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  const rand = Math.floor(Date.now() % 1_000_000_000).toString(36);
  const seq = (generateEffectInstanceId._seq = (generateEffectInstanceId._seq ?? 0) + 1).toString(36);
  return `${prefix}_${rand}_${seq}`;
}

/**
 * Calcula o bônus numérico convencional a partir de intensidade ou bônus explícito.
 */
export function resolveEffectIntensityBonus(config = {}) {
  if (config.intensity && config.intensity !== "custom" && RULES.intensityBonuses[config.intensity] !== undefined) {
    return RULES.intensityBonuses[config.intensity];
  }
  const num = Number(config.bonus ?? 0);
  return Number.isFinite(num) ? Math.trunc(num) : 0;
}

/**
 * Cria uma nova instância de efeito validada a partir do catálogo.
 */
export function createEffectInstance(type, { id = null, enabled = true, customName = "", config = {} } = {}) {
  const def = getEffectDefinition(type);
  if (!def) {
    throw new RangeError(`Tipo de efeito desconhecido no catálogo Echoes: ${type}`);
  }
  const mergedConfig = { ...def.defaultConfig, ...(config ?? {}) };
  if (mergedConfig.intensity && mergedConfig.intensity !== "custom" && "bonus" in def.defaultConfig) {
    mergedConfig.bonus = def.id in PROTECTION_EFFECT_CONFIG
      ? resolveProtectionBonus(mergedConfig)
      : resolveEffectIntensityBonus(mergedConfig);
  }
  return {
    id: id || generateEffectInstanceId(type === "custom" ? "cst" : "eff"),
    type: def.id,
    enabled: Boolean(enabled),
    customName: type === "custom" ? String(customName || "") : "",
    config: mergedConfig
  };
}

/**
 * Determina o status de automação REAL de uma instância de efeito com base na engine implementada.
 * Regra 14.3: escopo não configurado em efeitos condicionais (ex.: amplifyTest sem skill/atributo)
 * resulta em resolução manual, jamais aplicando bônus global `scope: all` por omissão.
 */
export function resolveInstanceAutomationStatus(instance) {
  if (!instance) return "manual";
  const def = getEffectDefinition(instance.type);
  if (!def) return "manual";
  if (def.id === "custom") return "manual";

  const cfg = instance.config ?? {};

  switch (def.id) {
    case "amplifyDefense":
      return cfg.defense === "physical" || cfg.defense === "mental" ? "automated" : "manual";
    case "strengthenThresholds":
      return cfg.thresholdKind === "physical" || cfg.thresholdKind === "mental" ? "automated" : "manual";
    case "amplifyInitiative":
      return resolveEffectIntensityBonus(cfg) !== 0 ? "automated" : "manual";
    case "increaseMaxHP":
      return resolveEffectIntensityBonus(cfg) !== 0 ? "automated" : "manual";
    case "extraAttack":
      return ["minor", "major", "extreme"].includes(cfg.intensity) ? "automated" : "manual";
    case "amplifyDamage":
      return resolveEffectIntensityBonus(cfg) !== 0 ? "automated" : "manual";
    case "amplifyLethality":
      return resolveEffectIntensityBonus(cfg) !== 0 ? "automated" : "manual";
    case "amplifyTest":
      return (cfg.attributeId || cfg.skillId) && resolveEffectIntensityBonus(cfg) !== 0
        ? "automated"
        : "manual";
    case "effectiveAttribute":
      return cfg.attributeId && resolveEffectIntensityBonus(cfg) !== 0 ? "partial" : "manual";
    case "supernaturalAttack":
      return cfg.damageFormula ? "partial" : "manual";
    case "amplifyProtectionCommon":
    case "amplifyProtectionExotic": {
      const spec = PROTECTION_EFFECT_CONFIG[def.id];
      const tags = getUniqueAllowedTags(cfg.damageTags, spec.allowedTags);
      return tags.length > 0 && resolveProtectionBonus(cfg) > 0 ? "automated" : "manual";
    }
    case "immunityCommon":
    case "immunityExotic": {
      const spec = IMMUNITY_EFFECT_CONFIG[def.id];
      const tags = getUniqueAllowedTags(cfg.damageTags, spec.allowedTags);
      return tags.length > 0 || cfg.wholeAttack === true ? "automated" : "manual";
    }
    case "vulnerability":
      return getUniqueAllowedTags(cfg.damageTags, DAMAGE_TAG_CODES).length > 0 ? "automated" : "manual";
    case "unbreakableGuard":
      return "automated";
    case "regeneration":
      return ["scene", "every3Turns", "perTurn"].includes(cfg.frequency) ? "automated" : "manual";
    case "penetration":
      return getUniqueAllowedTags(cfg.penetrationOrigins, PROTECTION_ORIGINS).length > 0 ? "automated" : "manual";
    case "bypassImmunity": {
      const ids = Array.isArray(cfg.bypassImmunityIds)
        ? cfg.bypassImmunityIds.filter((id) => typeof id === "string" && id.trim())
        : [];
      return ids.length > 0 ? "automated" : "manual";
    }
    case "imbueAttack": {
      const tags = getUniqueAllowedTags(cfg.damageTags, DAMAGE_TAG_CODES);
      const props = getUniqueAllowedTags(cfg.properties, ATTACK_PROPERTIES);
      return tags.length > 0 || props.length > 0 ? "automated" : "manual";
    }
    case "alterDamageType":
      return getUniqueAllowedTags(cfg.damageTags, DAMAGE_TAG_CODES).length > 0 ? "automated" : "manual";
    case "fastReload":
      return ["minor", "major"].includes(cfg.intensity) ? "automated" : "manual";
    case "expandedCapacity":
      return Math.trunc(Number(cfg.capBonus ?? EXPANDED_CAPACITY_CAP_BONUS)) > 0 ? "automated" : "manual";
    case "manifestedAmmo":
      return "automated";
    default:
      return def.automationStatus;
  }
}

/**
 * Mapeamento seguro de tipos legados (v0.1/v0.2) para instâncias da biblioteca v0.3.0.
 * Se não houver equivalência segura, preserva em `custom` / `manual` sem perder dados.
 */
export function mapLegacyEffectTypeToInstances(legacySystem = {}) {
  const legacyType = legacySystem?.effectType;
  if (!legacyType || legacyType === "narrativePermission") {
    return [];
  }

  const intensity = legacySystem.intensity || "minor";
  const bonus = Number(legacySystem.bonus) || RULES.intensityBonuses[intensity] || 0;
  const skillScope = Array.isArray(legacySystem.skillScope) ? legacySystem.skillScope : [];
  const firstSkill = skillScope[0] || "";
  const attrScope = legacySystem.attributeScope || "";
  const baseNotes = legacySystem.limitations || "";

  switch (legacyType) {
    case "testBonus":
    case "attackBonus":
      return [
        createEffectInstance("amplifyTest", {
          id: "mig_legacy_1",
          enabled: true,
          config: {
            intensity: bonus >= 1 && bonus <= 3 ? (["", "minor", "major", "extreme"][bonus]) : "custom",
            bonus,
            attributeId: attrScope,
            skillId: firstSkill,
            scope: legacyType === "attackBonus" ? "Ataques" : (legacySystem.label || ""),
            notes: baseNotes
          }
        })
      ];
    case "damageBonus":
      return [
        createEffectInstance("amplifyDamage", {
          id: "mig_legacy_1",
          enabled: true,
          config: {
            intensity: bonus >= 1 && bonus <= 3 ? (["", "minor", "major", "extreme"][bonus]) : "custom",
            bonus,
            damageType: legacySystem.damageType || "physical",
            scope: legacySystem.label || "",
            notes: baseNotes
          }
        })
      ];
    case "defensePhysicalBonus":
      return [
        createEffectInstance("amplifyDefense", {
          id: "mig_legacy_1",
          enabled: true,
          config: {
            defense: "physical",
            intensity: bonus >= 1 && bonus <= 3 ? (["", "minor", "major", "extreme"][bonus]) : "custom",
            bonus,
            scope: legacySystem.label || "",
            notes: baseNotes
          }
        })
      ];
    case "defenseMentalBonus":
      return [
        createEffectInstance("amplifyDefense", {
          id: "mig_legacy_1",
          enabled: true,
          config: {
            defense: "mental",
            intensity: bonus >= 1 && bonus <= 3 ? (["", "minor", "major", "extreme"][bonus]) : "custom",
            bonus,
            scope: legacySystem.label || "",
            notes: baseNotes
          }
        })
      ];
    case "thresholdPhysicalBonus":
      return [
        createEffectInstance("strengthenThresholds", {
          id: "mig_legacy_1",
          enabled: true,
          config: {
            thresholdKind: "physical",
            intensity: bonus >= 1 && bonus <= 3 ? (["", "minor", "major", "extreme"][bonus]) : "custom",
            bonus,
            scope: legacySystem.label || "",
            notes: baseNotes
          }
        })
      ];
    case "thresholdMentalBonus":
      return [
        createEffectInstance("strengthenThresholds", {
          id: "mig_legacy_1",
          enabled: true,
          config: {
            thresholdKind: "mental",
            intensity: bonus >= 1 && bonus <= 3 ? (["", "minor", "major", "extreme"][bonus]) : "custom",
            bonus,
            scope: legacySystem.label || "",
            notes: baseNotes
          }
        })
      ];
    case "initiativeBonus":
      return [
        createEffectInstance("amplifyInitiative", {
          id: "mig_legacy_1",
          enabled: true,
          config: {
            intensity: bonus >= 1 && bonus <= 3 ? (["", "minor", "major", "extreme"][bonus]) : "custom",
            bonus,
            scope: legacySystem.label || "",
            notes: baseNotes
          }
        })
      ];
    case "movementBonus":
      return [
        createEffectInstance("enhancedMobility", {
          id: "mig_legacy_1",
          enabled: true,
          config: {
            rangeBands: Math.max(1, bonus || 1),
            scope: legacySystem.label || "",
            notes: baseNotes
          }
        })
      ];
    case "effectiveAttribute":
      return [
        createEffectInstance("effectiveAttribute", {
          id: "mig_legacy_1",
          enabled: true,
          config: {
            attributeId: attrScope || "physical",
            intensity: bonus >= 1 && bonus <= 3 ? (["", "minor", "major", "extreme"][bonus]) : "custom",
            bonus,
            scope: legacySystem.label || "",
            notes: baseNotes
          }
        })
      ];
    case "supernaturalAttack":
      return [
        createEffectInstance("supernaturalAttack", {
          id: "mig_legacy_1",
          enabled: true,
          config: {
            damageType: legacySystem.damageType || "physical",
            damageFormula: legacySystem.damageFormula || "2d6",
            skillId: firstSkill || "channeling",
            range: legacySystem.range || "short",
            lethal: true,
            notes: baseNotes
          }
        })
      ];
    case "specialManual":
    default:
      return [
        createEffectInstance("custom", {
          id: "mig_legacy_1",
          enabled: true,
          customName: legacySystem.label || "Efeito Especial (Legado)",
          config: {
            scope: legacyType,
            notes: legacySystem.description || baseNotes
          }
        })
      ];
  }
}
