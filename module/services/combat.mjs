import { CONSEQUENCE_SLOTS, RULES, SYSTEM_ID } from "../constants.mjs";
import {
  calculateDefenseBase,
  calculateThresholds,
  getArmorThresholdBonusValue
} from "./calculations.mjs";
import { collectActiveManifestationModifiers, resolveStackedModifiers } from "./modifiers.mjs";
import { evaluateRange } from "./ranges.mjs";
import {
  buildCheckFormula,
  evaluateNatural2d6Faces,
  formatSigned,
  getConfiguredNaturalCritBonusDice,
  getConfiguredRecklessAttackBonus
} from "./rolls.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";

/**
 * Serviços puros de combate Echoes v0.3.0 (Foundry VTT v14):
 * - Armadura aumenta LIMIARES contextuais, JAMAIS a Defesa e JAMAIS reduz dano.
 * - Dano NÃO soma Atributos diretamente (`usesAttributeInDamage` legado é ignorado).
 * - Disparos enquanto Engajado: curta -1, longa -2 (apenas no acerto; Engajamento != Imediata).
 * - Limiar Crítico = Severa + 3 (classificação/limiar, jamais 4º slot).
 */

const CATEGORY_TO_COVERAGES = Object.freeze({
  firearm: ["ballistic", "impact", "supernatural"],
  rangedSpecial: ["ballistic", "impact", "supernatural"],
  melee: ["melee", "impact", "supernatural"],
  unarmed: ["melee", "impact", "supernatural"],
  supernatural: ["supernatural", "ballistic", "melee", "impact"]
});

const SHORT_FIREARM_TRAITS = new Set(["sidearm", "pistol", "short", "arma curta"]);
const LONG_FIREARM_TRAITS = new Set(["longgun", "long", "rifle", "shotgun", "smg", "arma longa"]);

/**
 * Resolve o porte de arma de fogo a partir do campo tipado `firearmSize` ou traits canônicas.
 * Nunca adivinha a partir do nome visível da arma (Parte I, seção 1.5).
 * @returns {"short"|"long"|null}
 */
export function resolveFirearmSize(weapon) {
  const sys = weapon?.system ?? weapon ?? {};
  if (sys.firearmSize === "short" || sys.firearmSize === "long") {
    return sys.firearmSize;
  }
  if (sys.category !== "firearm") return null;

  const traits = Array.isArray(sys.traits) ? sys.traits : [];
  for (const raw of traits) {
    const t = String(raw ?? "").trim().toLowerCase();
    if (SHORT_FIREARM_TRAITS.has(t)) return "short";
    if (LONG_FIREARM_TRAITS.has(t)) return "long";
  }
  return null;
}

/**
 * Calcula penalidade de disparo enquanto Engajado (Parte I, seção 1.5):
 * - Somente no acerto (nunca no dano).
 * - Somente quando `engaged === true` (Engajamento ≠ distância Imediata automaticamente).
 * - Arma de fogo curta: -1; arma de fogo longa: -2; demais armas: 0.
 */
export function getEngagedFirearmPenalty(weapon, { engaged = false } = {}) {
  if (!engaged) return 0;
  const size = resolveFirearmSize(weapon);
  if (!size) return 0;
  return RULES.engagedFirearmPenalties[size] ?? 0;
}

/**
 * Verifica se uma armadura equipada se aplica aos LIMIARES contra o ataque
 * considerando tipo de dano e cobertura. Coletes comuns não dão proteção mental.
 */
export function isArmorApplicableToAttack(
  armorItem,
  { damageType = "physical", weaponCategory = "firearm" } = {}
) {
  if (!armorItem || armorItem.type !== "armor" || !armorItem.system?.equipped) {
    return false;
  }

  const coverage = Array.isArray(armorItem.system.coverage) ? armorItem.system.coverage : [];
  const bonus = getArmorThresholdBonusValue(armorItem, damageType);
  if (bonus <= 0) return false;

  if (damageType === "mental") {
    if (coverage.length === 0) return true;
    return coverage.includes("mental") || coverage.includes("supernatural");
  }

  if (coverage.length === 0) return true;
  const accepted = CATEGORY_TO_COVERAGES[weaponCategory] ?? ["ballistic", "melee", "impact", "supernatural"];
  return coverage.some((cov) => accepted.includes(cov));
}

/**
 * Seleciona o maior bônus de LIMIAR de armadura equipada aplicável (não empilha múltiplos coletes).
 */
export function getBestApplicableArmor(
  items = [],
  { damageType = "physical", weaponCategory = "firearm" } = {}
) {
  let bestBonus = 0;
  let bestSource = null;

  for (const item of items) {
    if (!isArmorApplicableToAttack(item, { damageType, weaponCategory })) continue;
    const bonus = getArmorThresholdBonusValue(item, damageType);
    if (bonus > bestBonus) {
      bestBonus = bonus;
      bestSource = item.name ?? null;
    }
  }

  return { bonus: bestBonus, sourceName: bestSource };
}

/**
 * Resolve a Defesa do alvo (Física ou Mental) na v0.3.0:
 * - Armadura NÃO modifica Defesa (`armorBonus` sempre 0).
 * - Manifestações `amplifyDefense` e overrides do GM continuam aplicáveis.
 */
export function resolveTargetDefense(
  targetActor,
  {
    damageType = "physical",
    defenseOverride = null
  } = {}
) {
  if (!targetActor) return null;

  const isOverridden = defenseOverride !== null && defenseOverride !== undefined && defenseOverride !== "";

  if (targetActor.type === "npc") {
    const base = Number(targetActor.system?.defenses?.[damageType]) || RULES.defenseBase;
    const total = isOverridden ? Math.trunc(Number(defenseOverride)) : base;
    return {
      total,
      base,
      armorBonus: 0,
      armorSource: null,
      manifestationBonus: 0,
      appliedDefenseMods: [],
      isOverridden
    };
  }

  const sys = targetActor.system ?? {};
  const attrs = sys.attributes ?? {};
  const overrides = sys.overrides ?? {};
  const items = Array.from(targetActor.items ?? []);

  const base = damageType === "mental"
    ? (overrides.mentalDefense ?? calculateDefenseBase(attrs.spirit ?? 0))
    : (overrides.physicalDefense ?? calculateDefenseBase(attrs.reflexes ?? 0));

  const defenseEffectType = damageType === "mental" ? "defenseMentalBonus" : "defensePhysicalBonus";
  const defMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: [defenseEffectType] })
  );

  const total = isOverridden ? Math.trunc(Number(defenseOverride)) : base + defMods.total;

  return {
    total,
    base,
    armorBonus: 0,
    armorSource: null,
    manifestationBonus: defMods.total,
    appliedDefenseMods: defMods.applied,
    isOverridden
  };
}

/**
 * Resolve os 4 Limiares contextuais (L/M/S/C) do alvo para um ataque específico:
 * - Soma maior armadura equipada aplicável ao tipo/cobertura do ataque (se `armorApplicable`).
 * - Soma Manifestações `strengthenThresholds` (se houver).
 * - Para NPCs com limiares customizados, soma proteção contextual após o valor customizado,
 *   garantindo `critical = customCritical ?? (severe + 3)`.
 */
export function resolveTargetThresholds(
  targetActor,
  {
    damageType = "physical",
    weaponCategory = "firearm",
    armorApplicable = true
  } = {}
) {
  if (!targetActor) return null;

  const items = Array.from(targetActor.items ?? []);
  const armor = armorApplicable
    ? getBestApplicableArmor(items, { damageType, weaponCategory })
    : { bonus: 0, sourceName: null };

  const thresholdEffectType = damageType === "mental" ? "thresholdMentalBonus" : "thresholdPhysicalBonus";
  const thrMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: [thresholdEffectType] })
  );

  let baseThresholds;
  if (targetActor.type === "npc") {
    const raw = targetActor.system?.thresholds?.[damageType] ?? {};
    const major = Number(raw.major ?? raw.moderate ?? RULES.thresholdBases.major);
    const severe = Number(raw.severe ?? RULES.thresholdBases.severe);
    const rupture = raw.rupture !== null && raw.rupture !== undefined
      ? Number(raw.rupture)
      : raw.critical !== null && raw.critical !== undefined
        ? Number(raw.critical)
        : severe + RULES.ruptureThresholdStep;
    const light = Number(raw.light ?? RULES.thresholdBases.light);
    baseThresholds = { major, severe, rupture, light, moderate: major, critical: rupture };
  } else {
    const sys = targetActor.system ?? {};
    const attrVal = damageType === "mental"
      ? (sys.attributes?.spirit ?? 0)
      : (sys.attributes?.physical ?? 0);
    const overrides = damageType === "mental"
      ? sys.overrides?.mentalThresholds
      : sys.overrides?.physicalThresholds;
    baseThresholds = calculateThresholds(attrVal, { bonus: 0, overrides });
  }

  const totalBonus = armor.bonus + thrMods.total;
  return {
    major: baseThresholds.major + totalBonus,
    severe: baseThresholds.severe + totalBonus,
    rupture: baseThresholds.rupture + totalBonus,
    // Aliases legados de leitura
    light: baseThresholds.light + totalBonus,
    moderate: baseThresholds.major + totalBonus,
    critical: baseThresholds.rupture + totalBonus,
    base: baseThresholds,
    armorBonus: armor.bonus,
    armorSource: armor.sourceName,
    manifestationBonus: thrMods.total,
    appliedThresholdMods: thrMods.applied
  };
}

/**
 * Avalia acerto e shifts de um ataque contra Defesa fixa.
 * Empate (`attackTotal === targetDefense`) acerta com 0 shifts; falha não gera dano.
 */
/**
 * Avalia elegibilidade do Ataque Inconsequente (Echoes v1.0 — Seção 5):
 * - Exige Guarda Alta do atacante (`attackerGuardHigh === true`).
 * - Concede bônus experimental configurável (padrão +2) APENAS na rolagem de ataque (nunca no dano).
 * - Abre voluntariamente a Guarda do atacante no momento em que o ataque é rolado.
 * - Não pode ser acumulado mais de uma vez na mesma ação.
 */
export function resolveRecklessAttackChoice({
  requested = false,
  attackerGuardHigh = true,
  bonus = RULES.recklessAttackBonusDefault
} = {}) {
  if (!requested) {
    return {
      requested: false,
      applied: false,
      attackBonus: 0,
      opensAttackerGuard: false,
      blockedReason: null
    };
  }
  if (!attackerGuardHigh) {
    return {
      requested: true,
      applied: false,
      attackBonus: 0,
      opensAttackerGuard: false,
      blockedReason: "guardAlreadyOpen"
    };
  }
  const safeBonus = Math.max(0, Math.min(6, Math.trunc(Number(bonus) ?? RULES.recklessAttackBonusDefault)));
  return {
    requested: true,
    applied: true,
    attackBonus: safeBonus,
    opensAttackerGuard: true,
    blockedReason: null
  };
}

export function calculateHit({
  attackTotal,
  targetDefense = null,
  maxShiftDamageBonus = RULES.maxShiftDamageBonus,
  isNaturalFumble = false
} = {}) {
  const total = Number(attackTotal) || 0;
  if (targetDefense === null || targetDefense === undefined) {
    return {
      hasTarget: false,
      hit: isNaturalFumble ? false : null,
      targetDefense: null,
      shifts: 0,
      shiftDamageBonus: 0,
      isNaturalFumble: Boolean(isNaturalFumble)
    };
  }

  const def = Number(targetDefense);
  const hit = isNaturalFumble ? false : total >= def;
  const shifts = hit ? Math.max(0, total - def) : 0;
  const shiftDamageBonus = hit ? Math.min(shifts, Math.max(0, Number(maxShiftDamageBonus) || 0)) : 0;

  return {
    hasTarget: true,
    hit,
    targetDefense: def,
    shifts,
    shiftDamageBonus,
    isNaturalFumble: Boolean(isNaturalFumble)
  };
}

/**
 * Resolve o bônus de Surpresa na rolagem de ACERTO (Etapa 4 — Echoes v1.0):
 * - Concede +4 exclusivamente na rolagem de acerto do primeiro ataque elegível (NUNCA no dano).
 * - Nunca é reaplicado automaticamente em Ataque Adicional salvo elegibilidade individual explícita.
 */
export function resolveSurpriseAttackBonus({ surprise = false } = {}) {
  return surprise ? RULES.surpriseAttackBonus : 0;
}

/**
 * Calcula dano total conforme Echoes v1.0 (sem Atributo no dano; sem Armadura no dano; sem Surpresa no dano):
 * - NENHUM Atributo é somado diretamente ao dano.
 * - Armadura JAMAIS é subtraída do dano.
 * - Surpresa atua APENAS no acerto (+4), JAMAIS no dano (`surpriseBonus` sempre 0).
 * - Shifts limitados a `maxShiftDamageBonus` (padrão +3).
 * - Crítico natural (6,6) em ataque acertado adiciona `critBonusTotal` (+1d6 ou +2d6 experimental).
 */
export function calculateDamage({
  weaponRollTotal = 0,
  flatDamageBonus = 0,
  shifts = 0,
  maxShiftDamageBonus = RULES.maxShiftDamageBonus,
  surprise = false,
  manifestationDamageBonus = 0,
  situationalDamageBonus = 0,
  critBonusTotal = 0
} = {}) {
  const diceTotal = Number(weaponRollTotal) || 0;
  const flatBonus = Number(flatDamageBonus) || 0;
  const shiftBonus = Math.min(
    Math.max(0, Number(shifts) || 0),
    Math.max(0, Number(maxShiftDamageBonus) || 0)
  );
  // Etapa 4: Surpresa NÃO soma ao dano (atua exclusivamente no acerto).
  const surpriseBonus = 0;
  const manBonus = Number(manifestationDamageBonus) || 0;
  const sitBonus = Number(situationalDamageBonus) || 0;
  const critBonus = Math.max(0, Number(critBonusTotal) || 0);

  const total = Math.max(
    0,
    diceTotal + flatBonus + shiftBonus + surpriseBonus + manBonus + sitBonus + critBonus
  );

  return {
    total,
    weaponRollTotal: diceTotal,
    attributeBonus: 0,
    flatDamageBonus: flatBonus,
    shiftBonus,
    surpriseBonus,
    manifestationDamageBonus: manBonus,
    situationalDamageBonus: sitBonus,
    critBonusTotal: critBonus
  };
}

/**
 * Classifica o dano final na maior faixa alcançada pelos 3 limiares v1.0 do alvo:
 * `rupture` (>= Ruptura) → `severe` (>= Severa) → `major` (>= Maior) → `belowMajor` (< Maior).
 */
export function classifyDamageTier(damageTotal, thresholds) {
  const dmg = Number(damageTotal) || 0;
  const major = Number(thresholds?.major ?? thresholds?.moderate ?? RULES.thresholdBases.major);
  const severe = Number(thresholds?.severe ?? RULES.thresholdBases.severe);
  const rupture = thresholds?.rupture !== null && thresholds?.rupture !== undefined
    ? Number(thresholds.rupture)
    : thresholds?.critical !== null && thresholds?.critical !== undefined
      ? Number(thresholds.critical)
      : severe + RULES.ruptureThresholdStep;

  if (dmg >= rupture) return "rupture";
  if (dmg >= severe) return "severe";
  if (dmg >= major) return "major";
  return "belowMajor";
}

/**
 * Compatibilidade de leitura v0.3: classifica em `critical | severe | moderate | light | null`.
 */
export function classifyConsequence(damageTotal, thresholds) {
  const dmg = Number(damageTotal) || 0;
  const light = Number(thresholds?.light ?? RULES.thresholdBases.light);
  const moderate = Number(thresholds?.moderate ?? thresholds?.major ?? RULES.thresholdBases.moderate);
  const severe = Number(thresholds?.severe ?? RULES.thresholdBases.severe);
  const critical = thresholds?.critical !== null && thresholds?.critical !== undefined
    ? Number(thresholds.critical)
    : thresholds?.rupture !== null && thresholds?.rupture !== undefined
      ? Number(thresholds.rupture)
      : severe + RULES.criticalThresholdStep;

  if (dmg < light) return null;
  if (dmg >= critical) return "critical";
  if (dmg >= severe) return "severe";
  if (dmg >= moderate) return "moderate";
  return "light";
}

/**
 * Gera a prévia contextual v1.0 de dano no alvo (PV únicos, Limiares Maior/Severa/Ruptura,
 * Guarda Alta/Aberta, Sequela e Downed; SEM mitigação por PD).
 */
export function evaluateTargetConsequencePreview(
  targetActor,
  damageTotal,
  options = "physical"
) {
  if (!targetActor) return null;

  const opts = typeof options === "string" ? { damageType: options } : (options ?? {});
  const damageType = opts.damageType ?? "physical";
  const weaponCategory = opts.weaponCategory ?? "firearm";
  const armorApplicable = opts.armorApplicable !== false;

  const thresholds = resolveTargetThresholds(targetActor, {
    damageType,
    weaponCategory,
    armorApplicable
  });

  const tier = classifyDamageTier(damageTotal, thresholds);
  const ignoreGuard = Boolean(targetActor.system?.guard?.ignoreGuard);
  const guardHighBefore = targetActor.system?.guard?.high !== false;

  let effectiveTier = tier;
  let pvLossPreview = 0;
  let guardOpens = false;
  let guardRestores = false;
  let guardGuaranteedMajor = false;
  let createsSequela = false;
  let triggersImmediateDowned = false;

  if (tier === "rupture") {
    triggersImmediateDowned = true;
    guardRestores = !ignoreGuard && !guardHighBefore;
  } else if (tier === "severe") {
    pvLossPreview = 2;
    createsSequela = true;
    guardRestores = !ignoreGuard && !guardHighBefore;
  } else if (tier === "major") {
    pvLossPreview = 1;
    guardRestores = !ignoreGuard && !guardHighBefore;
  } else {
    // belowMajor
    if (ignoreGuard) {
      pvLossPreview = 0;
    } else if (guardHighBefore) {
      pvLossPreview = 0;
      guardOpens = true;
    } else {
      effectiveTier = "major";
      pvLossPreview = 1;
      guardRestores = true;
      guardGuaranteedMajor = true;
    }
  }

  const currentHp = Number(targetActor.system?.derived?.hp?.value ?? targetActor.system?.hp?.value ?? RULES.hpBaseDefault);
  const hpAfterPreview = triggersImmediateDowned ? 0 : Math.max(0, currentHp - pvLossPreview);
  if (hpAfterPreview <= 0 && pvLossPreview > 0) {
    triggersImmediateDowned = true;
  }

  const legacySeverity = tier === "rupture"
    ? "critical"
    : tier === "severe"
      ? "severe"
      : tier === "major"
        ? "moderate"
        : null;

  const isExtra = targetActor.type === "npc" && targetActor.system?.npc?.category === "extra";
  return {
    tier,
    effectiveTier,
    severity: legacySeverity,
    isRupture: tier === "rupture",
    isCritical: tier === "rupture",
    isSevere: tier === "severe",
    isMajor: effectiveTier === "major",
    isBelowMajor: tier === "belowMajor",
    guardHighBefore,
    guardOpens,
    guardRestores,
    guardGuaranteedMajor,
    pvLossPreview,
    hpAfterPreview,
    createsSequela,
    thresholds,
    isExtra,
    extraResistance: null,
    incapacitatesExtra: Boolean(isExtra && triggersImmediateDowned),
    triggersImmediateDowned,
    canMitigateWithDetermination: false
  };
}

/**
 * Resolução pura determinística de resultado Crítico / Downed / 2 PD / Pendência de Ferimento Permanente
 * (Parte I, seção 1.7 e testes da seção 4).
 *
 * Não muta documentos do Foundry diretamente — retorna o próximo estado calculado para testes puros
 * e para futura integração transacional completa na Fase D.
 */
export function evaluateCriticalOutcome({
  actorState,
  damageType = "physical",
  lethal = true,
  source = "",
  damage = 0,
  attackId = "",
  useDetermination = false
} = {}) {
  const state = structuredClone(actorState ?? {});
  state.wounds = state.wounds ?? {
    light: { occupied: false, kind: "physical", description: "" },
    moderate: { occupied: false, kind: "physical", description: "" },
    severe: { occupied: false, kind: "physical", description: "" }
  };
  state.downed = state.downed ?? { active: false, lethal: false, reason: "" };
  state.determination = state.determination ?? { value: 0, max: RULES.determinationMax };
  state.criticalInjuriesPending = Array.isArray(state.criticalInjuriesPending) ? state.criticalInjuriesPending : [];
  state.appliedAttackIds = Array.isArray(state.appliedAttackIds) ? state.appliedAttackIds : [];

  // Idempotência por attackId: reaplicar o mesmo ataque não duplica consequência, PD nem pendência
  if (attackId && state.appliedAttackIds.includes(attackId)) {
    return {
      applied: false,
      duplicate: true,
      mitigatedToSevere: false,
      pdSpent: 0,
      state
    };
  }

  if (attackId) {
    state.appliedAttackIds.push(attackId);
  }

  // Mitigação por Determinação (2 PD reduzem Crítico -> Severa ANTES da aplicação; máx. 1 por ataque)
  if (useDetermination) {
    const currentPd = Number(state.determination.value) || 0;
    if (currentPd < RULES.determinationMitigateCost) {
      throw new RangeError(`PD insuficiente para mitigar Crítico (necessário ${RULES.determinationMitigateCost} PD).`);
    }
    state.determination.value = currentPd - RULES.determinationMitigateCost;

    // Severa existente -> agravamento leva a Downed (sem gerar pendência de ferimento permanente de Crítico)
    if (state.wounds.severe?.occupied) {
      state.downed = {
        active: true,
        lethal: Boolean(lethal),
        reason: "severeEscalation"
      };
    } else {
      state.wounds.severe = {
        ...state.wounds.severe,
        occupied: true,
        kind: damageType,
        source: source || state.wounds.severe?.source || ""
      };
    }

    return {
      applied: true,
      duplicate: false,
      mitigatedToSevere: true,
      pdSpent: RULES.determinationMitigateCost,
      resultingSeverity: "severe",
      state
    };
  }

  // Sem mitigação: Crítico -> Downed imediato sem criar 4º slot
  state.downed = {
    active: true,
    lethal: Boolean(lethal),
    reason: "critical"
  };

  // Preenche Severa se vazia; se já ocupada, preserva a consequência existente
  if (!state.wounds.severe?.occupied) {
    state.wounds.severe = {
      ...state.wounds.severe,
      occupied: true,
      kind: damageType,
      source: source || state.wounds.severe?.source || ""
    };
  }

  // Pendência de ferimento permanente (evita duplicação pelo mesmo attackId)
  const alreadyPending = attackId && state.criticalInjuriesPending.some((p) => p.attackId === attackId);
  if (!alreadyPending) {
    state.criticalInjuriesPending.push({
      id: attackId ? `crit_${attackId}` : `crit_${Date.now()}`,
      attackId: attackId || "",
      kind: damageType,
      source: source || "",
      damage: Number(damage) || 0,
      resolved: false,
      resolutionNote: ""
    });
  }

  return {
    applied: true,
    duplicate: false,
    mitigatedToSevere: false,
    pdSpent: 0,
    resultingSeverity: "critical",
    deathSavesEnabled: Boolean(lethal),
    state
  };
}

/**
 * Calcula prévia do bônus de ataque e fórmula de dano de uma arma pertencente a um ator (v0.3.0).
 * - PC: ataque = Atributo + Skill (suporta valores excepcionais do GM).
 * - NPC: ataque = `weapon.system.attackBonus` (jamais soma Atributo/Skill duas vezes).
 * - Dano: `damageFormula + flatDamageBonus` (JAMAIS soma Atributo; evita duplicar `+N` se já constar na fórmula).
 */
export function computeWeaponPreview(actor, weapon) {
  const sys = weapon?.system ?? {};
  const isNpc = actor?.type === "npc";

  let attackBonus = 0;
  if (isNpc) {
    attackBonus = Number(sys.attackBonus ?? 0) || 0;
  } else if (actor?.type === "character") {
    const attrVal = Number(actor.system?.attributes?.[sys.attributeId] ?? 0) || 0;
    const skillVal = Number(actor.system?.skills?.[sys.skillId] ?? 0) || 0;
    attackBonus = attrVal + skillVal;
  }

  const dice = (sys.damageFormula || "1d6").trim();
  const flatBonus = Number(sys.flatDamageBonus) || 0;

  // Evita exibir "+ 2 + 2" caso o usuário tenha digitado manualmente "+2" na própria string de fórmula
  const formulaHasExplicitModifier = /[+-]\s*\d+\s*$/.test(dice);
  const effectiveFlat = formulaHasExplicitModifier ? 0 : flatBonus;
  const damagePreview = effectiveFlat === 0
    ? dice
    : `${dice} ${effectiveFlat > 0 ? `+ ${effectiveFlat}` : `- ${Math.abs(effectiveFlat)}`}`;

  return {
    attackBonus,
    attackFormula: buildCheckFormula([attackBonus]),
    offensiveAttributeValue: 0,
    usesAttributeInDamage: false,
    firearmSize: resolveFirearmSize(weapon),
    damageDice: dice,
    damageFlat: effectiveFlat,
    damagePreview
  };
}

/* ============================================================================
 * Adapters Foundry VTT v14 (foundry.dice.Roll + ChatMessage#applyMode)
 * ============================================================================ */

function getConfiguredMaxShiftBonus() {
  try {
    const val = game.settings?.get(SYSTEM_ID, "maxShiftDamageBonus");
    if (Number.isFinite(Number(val))) return Math.max(0, Math.trunc(Number(val)));
  } catch {
    // Fallback para default quando setting ainda não registrada (ex.: testes)
  }
  return RULES.maxShiftDamageBonus;
}

function extractDieFaces(roll) {
  const faces = [];
  for (const die of roll.dice ?? []) {
    for (const res of die.results ?? []) {
      if (res.active !== false) faces.push(res.result);
    }
  }
  return faces;
}

/**
 * Executa o fluxo completo de ataque v0.3.0 no Foundry v14:
 * 1. Valida alcance abstrato;
 * 2. Aplica penalidade de tiro Engajado (curta -1 / longa -2) apenas quando marcado `engaged`;
 * 3. Resolve Defesa do alvo (SEM armadura) e Limiares contextuais (COM armadura aplicável + Crítico);
 * 4. Rola ataque 2d6 e, se acertou, rola dados de dano sem Atributo no dano;
 * 5. Classifica consequência prevista (inclusive `critical`) e publica card adaptado ao chat.
 */
export async function rollWeaponAttack(
  actor,
  weapon,
  {
    targetActor = null,
    targetToken = null,
    targetRange = null,
    gmRangeOverride = false,
    engaged = false,
    armorApplicable = true,
    defenseOverride = null,
    surprise = false,
    recklessAttack = false,
    flankBonus = 0,
    situationalAttackBonus = 0,
    situationalDamageBonus = 0,
    rollDamageOnNoTarget = false,
    messageMode = null,
    rollMode = null
  } = {}
) {
  if (!actor || !weapon) {
    throw new Error("rollWeaponAttack requer Actor e Item weapon válidos.");
  }

  const sys = weapon.system;
  const effectiveRange = sys.range || "immediate";
  const chosenRange = targetRange || effectiveRange;
  const rangeEval = evaluateRange(effectiveRange, chosenRange, { gmOverride: gmRangeOverride });

  if (!rangeEval.feasible) {
    ui.notifications.warn(game.i18n.localize("ECHOES.Combat.outOfRangeBlocked"));
    return null;
  }

  const isNpc = actor.type === "npc";
  const preview = computeWeaponPreview(actor, weapon);
  const engagedPenalty = getEngagedFirearmPenalty(weapon, { engaged: Boolean(engaged) });

  // Modificadores ativos de Manifestações (apenas PC por padrão; NPC usa bônus prontos)
  const items = Array.from(actor.items ?? []);
  const attackMods = isNpc
    ? { total: 0, applied: [], suppressed: [] }
    : resolveStackedModifiers(
        collectActiveManifestationModifiers(items, {
          effectTypes: ["attackBonus", "testBonus"],
          attributeId: sys.attributeId,
          skillId: sys.skillId
        })
      );

  const damageMods = isNpc
    ? { total: 0, applied: [], suppressed: [] }
    : resolveStackedModifiers(
        collectActiveManifestationModifiers(items, {
          effectTypes: ["damageBonus"],
          attributeId: sys.attributeId,
          skillId: sys.skillId,
          damageType: sys.damageType,
          weaponCategory: sys.category
        })
      );

  const clampedFlank = Math.max(0, Math.min(2, Math.trunc(Number(flankBonus) || 0)));
  const sitAtk = Math.trunc(Number(situationalAttackBonus) || 0);
  const sitDmg = Math.trunc(Number(situationalDamageBonus) || 0);

  // Ataque Inconsequente (Echoes v1.0): exige Guarda Alta do atacante, soma bônus APENAS no ataque e abre a Guarda ao rolar
  const attackerGuardBefore = actor.system?.guard?.high !== false;
  const recklessRes = resolveRecklessAttackChoice({
    requested: Boolean(recklessAttack),
    attackerGuardHigh: attackerGuardBefore,
    bonus: getConfiguredRecklessAttackBonus()
  });
  if (recklessAttack && !recklessRes.applied) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.recklessRequiresHighGuard"));
  }

  const surpriseAttackBonus = resolveSurpriseAttackBonus({ surprise: Boolean(surprise) });

  // Monta fórmula de ataque (Etapa 4: Surpresa +4 no acerto, nunca no dano)
  const attackTerms = isNpc
    ? [preview.attackBonus, rangeEval.penalty, engagedPenalty, clampedFlank, surpriseAttackBonus, recklessRes.attackBonus, sitAtk]
    : [
        Number(actor.system.attributes[sys.attributeId] ?? 0),
        Number(actor.system.skills[sys.skillId] ?? 0),
        rangeEval.penalty,
        engagedPenalty,
        clampedFlank,
        surpriseAttackBonus,
        recklessRes.attackBonus,
        attackMods.total,
        sitAtk
      ];

  const attackFormula = buildCheckFormula(attackTerms);
  const attackRoll = new foundry.dice.Roll(attackFormula);
  await attackRoll.evaluate();
  const attackFaces = extractDieFaces(attackRoll);

  // Consome Guarda Alta do atacante somente após a rolagem real ter sido executada (cancelar o diálogo nunca abre Guarda)
  if (recklessRes.applied && (game.user.isGM || actor.isOwner)) {
    await actor.update({ "system.guard.high": false });
  }

  // Avaliação de Crítico Natural (6,6) e Falha Crítica (1,1) estritamente sobre os 2 dados naturais do ataque
  const natEval = evaluateNatural2d6Faces(attackFaces, {
    bonusDice: getConfiguredNaturalCritBonusDice()
  });

  // Defesa do alvo (SEM armadura) e acerto (1,1 força erro automático; 6,6 NÃO soma no acerto!)
  const maxShiftBonus = getConfiguredMaxShiftBonus();
  const targetDefenseInfo = targetActor
    ? resolveTargetDefense(targetActor, {
        damageType: sys.damageType,
        defenseOverride
      })
    : null;

  const targetThresholdsInfo = targetActor
    ? resolveTargetThresholds(targetActor, {
        damageType: sys.damageType,
        weaponCategory: sys.category,
        armorApplicable
      })
    : null;

  const hitInfo = calculateHit({
    attackTotal: attackRoll.total,
    targetDefense: targetDefenseInfo?.total ?? null,
    maxShiftDamageBonus: maxShiftBonus,
    isNaturalFumble: natEval.isNaturalFumble
  });

  // Breakdown de ataque
  const attackBreakdown = [];
  if (isNpc) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Items.npcAttackBonus"),
      signed: formatSigned(preview.attackBonus)
    });
  } else {
    attackBreakdown.push({
      label: game.i18n.localize(`ECHOES.Attributes.${sys.attributeId}.label`),
      signed: formatSigned(actor.system.attributes[sys.attributeId] ?? 0)
    });
    attackBreakdown.push({
      label: game.i18n.localize(`ECHOES.Skills.${sys.skillId}`),
      signed: formatSigned(actor.system.skills[sys.skillId] ?? 0)
    });
  }
  if (rangeEval.penalty) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Combat.rangePenalty"),
      signed: formatSigned(rangeEval.penalty),
      isPenalty: true
    });
  }
  if (engagedPenalty) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Combat.engagedFirearmPenalty"),
      signed: formatSigned(engagedPenalty),
      isPenalty: true
    });
  }
  if (clampedFlank > 0) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Combat.flankBonus"),
      signed: formatSigned(clampedFlank)
    });
  }
  if (surpriseAttackBonus > 0) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Combat.surprise"),
      signed: formatSigned(surpriseAttackBonus),
      isGift: true
    });
  }
  if (recklessRes.applied) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.V1.recklessAttackLabel"),
      signed: formatSigned(recklessRes.attackBonus),
      isGift: true
    });
  }
  for (const mod of attackMods.applied) {
    attackBreakdown.push({
      label: mod.label,
      signed: formatSigned(mod.value),
      isGift: true
    });
  }
  if (sitAtk !== 0) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Rolls.situationalBonus"),
      signed: formatSigned(sitAtk)
    });
  }

  // Rola dano se acertou (1,1 nunca rola dano; 6,6 soma +1d6/+2d6 APENAS no dano de ataque acertado)
  let damageRoll = null;
  let critDamageRoll = null;
  let damageFaces = [];
  let critDamageFaces = [];
  let critDamageTotal = 0;
  let damageCalc = null;
  let damageBreakdown = [];
  let consequencePreview = null;

  const shouldRollDamage = !natEval.isNaturalFumble && (hitInfo.hit === true || (!hitInfo.hasTarget && rollDamageOnNoTarget));
  if (shouldRollDamage) {
    const diceFormula = (sys.damageFormula || "1d6").trim();
    damageRoll = new foundry.dice.Roll(diceFormula);
    await damageRoll.evaluate();
    damageFaces = extractDieFaces(damageRoll);

    if (natEval.isNaturalCrit && natEval.bonusFormula) {
      critDamageRoll = new foundry.dice.Roll(natEval.bonusFormula);
      await critDamageRoll.evaluate();
      critDamageFaces = extractDieFaces(critDamageRoll);
      critDamageTotal = Number(critDamageRoll.total) || 0;
    }

    damageCalc = calculateDamage({
      weaponRollTotal: damageRoll.total,
      flatDamageBonus: preview.damageFlat,
      shifts: hitInfo.shifts,
      maxShiftDamageBonus: maxShiftBonus,
      surprise,
      manifestationDamageBonus: damageMods.total,
      situationalDamageBonus: sitDmg,
      critBonusTotal: critDamageTotal
    });

    damageBreakdown.push({
      label: `${game.i18n.localize("ECHOES.Combat.weaponDice")} (${diceFormula})`,
      signed: `${damageCalc.weaponRollTotal}`
    });
    if (critDamageTotal > 0) {
      damageBreakdown.push({
        label: `${game.i18n.localize("ECHOES.V1.naturalCritLabel")} (+${natEval.bonusFormula})`,
        signed: formatSigned(critDamageTotal),
        isGift: true
      });
    }
    if (damageCalc.flatDamageBonus !== 0) {
      damageBreakdown.push({
        label: game.i18n.localize("ECHOES.Items.flatDamageBonus"),
        signed: formatSigned(damageCalc.flatDamageBonus)
      });
    }
    if (damageCalc.shiftBonus > 0) {
      damageBreakdown.push({
        label: `${game.i18n.localize("ECHOES.Rolls.shifts")} (máx. +${maxShiftBonus})`,
        signed: formatSigned(damageCalc.shiftBonus)
      });
    }
    if (damageCalc.surpriseBonus > 0) {
      damageBreakdown.push({
        label: game.i18n.localize("ECHOES.Combat.surprise"),
        signed: formatSigned(damageCalc.surpriseBonus),
        isGift: true
      });
    }
    for (const mod of damageMods.applied) {
      damageBreakdown.push({
        label: mod.label,
        signed: formatSigned(mod.value),
        isGift: true
      });
    }
    if (damageCalc.situationalDamageBonus !== 0) {
      damageBreakdown.push({
        label: game.i18n.localize("ECHOES.Rolls.situationalBonus"),
        signed: formatSigned(damageCalc.situationalDamageBonus)
      });
    }

    if (targetActor) {
      consequencePreview = evaluateTargetConsequencePreview(targetActor, damageCalc.total, {
        damageType: sys.damageType,
        weaponCategory: sys.category,
        armorApplicable
      });
    }
  }

  // Privacidade: não vazar Defesa/Limiares exatos de NPC secreto para jogadores sem permissão OBSERVER
  const canRevealTargetStats = targetActor
    ? (game.user.isGM || targetActor.testUserPermission(game.user, "OBSERVER"))
    : false;

  const targetName = targetToken?.name ?? targetActor?.name ?? null;
  const targetGuardOpenOnMiss = Boolean(
    targetActor && hitInfo.hasTarget && hitInfo.hit === false && targetActor.system?.guard?.high === false && !targetActor.system?.guard?.ignoreGuard
  );
  const effectivePreviewTier = consequencePreview?.effectiveTier ?? (targetGuardOpenOnMiss ? "miss" : null);
  const consequenceLabel = effectivePreviewTier
    ? game.i18n.localize(`ECHOES.V1.tiers.${effectivePreviewTier}`)
    : null;
  const canApplyConsequence = Boolean(
    targetActor && (hitInfo.hit === true || targetGuardOpenOnMiss)
  );

  const activeMessageMode = messageMode || rollMode || getCurrentMessageMode();
  const isUntargetedDeferred = Boolean(!hitInfo.hasTarget && !damageCalc);
  const untargetedAttackSnapshot = isUntargetedDeferred
    ? buildUntargetedAttackSnapshot({
        actor,
        weapon,
        preview,
        damageModsTotal: damageMods.total,
        situationalDamageBonus: sitDmg,
        surprise: Boolean(surprise),
        maxShiftBonus,
        attackTotal: attackRoll.total,
        natEval,
        messageMode: activeMessageMode
      })
    : null;

  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/attack-card.hbs",
    {
      actorName: actor.name,
      actorImg: actor.img,
      weaponName: weapon.name,
      weaponImg: weapon.img,
      damageType: sys.damageType,
      damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${sys.damageType}`),
      targetRangeLabel: game.i18n.localize(`ECHOES.Ranges.${chosenRange}`),
      weaponRangeLabel: game.i18n.localize(`ECHOES.Ranges.${effectiveRange}`),
      engaged: Boolean(engaged),
      engagedPenalty,
      hasTarget: Boolean(targetActor),
      targetName,
      canRevealTargetStats,
      defenseLabel: game.i18n.localize(
        sys.damageType === "mental" ? "ECHOES.Header.mentalDefense" : "ECHOES.Header.physicalDefense"
      ),
      targetDefenseInfo,
      targetThresholdsInfo,
      attackFormula,
      attackFaces,
      attackTotal: attackRoll.total,
      attackBreakdown,
      hitInfo,
      surprise,
      recklessApplied: recklessRes.applied,
      recklessBonus: recklessRes.attackBonus,
      isNaturalCrit: natEval.isNaturalCrit,
      isNaturalFumble: natEval.isNaturalFumble,
      naturalCritMissed: Boolean(natEval.isNaturalCrit && hitInfo.hasTarget && hitInfo.hit === false),
      critBonusFormula: natEval.bonusFormula,
      critDamageFaces,
      critDamageTotal,
      hasDamage: Boolean(damageCalc),
      isUntargetedDeferred,
      canRollDeferredDamage: Boolean(isUntargetedDeferred && !natEval.isNaturalFumble),
      damageFaces,
      damageCalc,
      damageBreakdown,
      consequencePreview,
      consequenceLabel,
      canApplyConsequence,
      targetGuardOpenOnMiss,
      extraResistanceLabel: consequencePreview?.extraResistance
        ? game.i18n.localize(`ECHOES.Consequences.${consequencePreview.extraResistance}`)
        : null
    }
  );

  const rollsArray = [attackRoll];
  if (damageRoll) rollsArray.push(damageRoll);
  if (critDamageRoll) rollsArray.push(critDamageRoll);

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: rollsArray,
      content,
      flags: {
        echoes: {
          cardType: "attack",
          rulesVersion: "1.0",
          actorId: actor.id,
          actorUuid: actor.uuid,
          weaponId: weapon.id,
          weaponName: weapon.name,
          targetActorId: targetActor?.id ?? null,
          targetActorUuid: targetActor?.uuid ?? null,
          targetTokenUuid: targetToken?.uuid ?? null,
          hit: hitInfo.hit,
          shifts: hitInfo.shifts,
          surprise: Boolean(surprise),
          surpriseAttackBonus,
          engaged: Boolean(engaged),
          engagedPenalty,
          recklessAttack: {
            applied: recklessRes.applied,
            bonus: recklessRes.attackBonus,
            attackerGuardBefore
          },
          naturalFaces: natEval.naturalFaces,
          isNaturalCrit: natEval.isNaturalCrit,
          isNaturalFumble: natEval.isNaturalFumble,
          critBonusFormula: natEval.bonusFormula,
          critDamageTotal,
          damageTotal: damageCalc?.total ?? null,
          damageType: sys.damageType,
          predictedTier: consequencePreview?.tier ?? (targetGuardOpenOnMiss ? "miss" : null),
          predictedSeverity: consequencePreview?.severity ?? (targetGuardOpenOnMiss ? "miss" : null),
          targetGuardOpenOnMiss,
          isCritical: Boolean(consequencePreview?.isRupture || consequencePreview?.isCritical),
          untargetedAttackSnapshot
        }
      }
    },
    activeMessageMode
  );

  return {
    attackRoll,
    damageRoll,
    critDamageRoll,
    naturalCrit: natEval,
    recklessAttack: recklessRes,
    hitInfo,
    damageCalc,
    consequencePreview,
    targetThresholdsInfo,
    message
  };
}

/**
 * Rola dano manual de uma arma (v0.3.0: sem Atributo no dano).
 */
export async function rollWeaponDamageManual(
  actor,
  weapon,
  {
    shifts = 0,
    surprise = false,
    situationalDamageBonus = 0,
    messageMode = null,
    rollMode = null
  } = {}
) {
  if (!actor || !weapon) return null;

  const sys = weapon.system;
  const preview = computeWeaponPreview(actor, weapon);
  const maxShiftBonus = getConfiguredMaxShiftBonus();

  const diceFormula = (sys.damageFormula || "1d6").trim();
  const damageRoll = new foundry.dice.Roll(diceFormula);
  await damageRoll.evaluate();
  const damageFaces = extractDieFaces(damageRoll);

  const damageCalc = calculateDamage({
    weaponRollTotal: damageRoll.total,
    flatDamageBonus: preview.damageFlat,
    shifts,
    maxShiftDamageBonus: maxShiftBonus,
    surprise,
    situationalDamageBonus
  });

  const damageBreakdown = [
    {
      label: `${game.i18n.localize("ECHOES.Combat.weaponDice")} (${diceFormula})`,
      signed: `${damageCalc.weaponRollTotal}`
    }
  ];
  if (damageCalc.flatDamageBonus !== 0) {
    damageBreakdown.push({
      label: game.i18n.localize("ECHOES.Items.flatDamageBonus"),
      signed: formatSigned(damageCalc.flatDamageBonus)
    });
  }
  if (damageCalc.shiftBonus > 0) {
    damageBreakdown.push({
      label: `${game.i18n.localize("ECHOES.Rolls.shifts")} (máx. +${maxShiftBonus})`,
      signed: formatSigned(damageCalc.shiftBonus)
    });
  }
  if (damageCalc.surpriseBonus > 0) {
    damageBreakdown.push({
      label: game.i18n.localize("ECHOES.Combat.surprise"),
      signed: formatSigned(damageCalc.surpriseBonus),
      isGift: true
    });
  }
  if (damageCalc.situationalDamageBonus !== 0) {
    damageBreakdown.push({
      label: game.i18n.localize("ECHOES.Rolls.situationalBonus"),
      signed: formatSigned(damageCalc.situationalDamageBonus)
    });
  }

  const activeMessageMode = messageMode || rollMode || getCurrentMessageMode();
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/damage-card.hbs",
    {
      actorName: actor.name,
      actorImg: actor.img,
      weaponName: weapon.name,
      weaponImg: weapon.img,
      damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${sys.damageType}`),
      damageFaces,
      damageCalc,
      damageBreakdown
    }
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: [damageRoll],
      content,
      flags: {
        echoes: {
          cardType: "damageManual",
          actorId: actor.id,
          weaponId: weapon.id,
          damageTotal: damageCalc.total,
          damageType: sys.damageType
        }
      }
    },
    activeMessageMode
  );

  return { damageRoll, damageCalc, message };
}

/* ============================================================================
 * Echoes v1.0 — Ataque Sem Alvo (Dano Diferido — Seção 11)
 * ============================================================================ */

const deferredDamageLocks = new Set();

/**
 * Monta snapshot imutável do ataque sem alvo para rolagem diferida de dano.
 */
export function buildUntargetedAttackSnapshot({
  actor,
  weapon,
  preview,
  damageModsTotal = 0,
  situationalDamageBonus = 0,
  surprise = false,
  maxShiftBonus = RULES.maxShiftDamageBonus,
  attackTotal = 0,
  natEval = { isNaturalCrit: false, isNaturalFumble: false, bonusFormula: null, naturalFaces: [] },
  messageMode = "public"
} = {}) {
  const sys = weapon?.system ?? {};
  return {
    state: "ATTACK_ROLLED_UNTARGETED",
    actorId: actor?.id ?? null,
    actorUuid: actor?.uuid ?? null,
    weaponId: weapon?.id ?? null,
    weaponName: weapon?.name ?? "Arma",
    weaponImg: weapon?.img ?? "",
    damageFormula: String(sys.damageFormula || preview?.damageDice || "1d6").trim(),
    flatDamageBonus: Number(preview?.damageFlat ?? sys.flatDamageBonus ?? 0) || 0,
    damageType: sys.damageType === "mental" ? "mental" : "physical",
    surprise: Boolean(surprise),
    manifestationDamageBonus: Number(damageModsTotal) || 0,
    situationalDamageBonus: Number(situationalDamageBonus) || 0,
    maxShiftBonus: Math.max(0, Number(maxShiftBonus) || RULES.maxShiftDamageBonus),
    attackTotal: Number(attackTotal) || 0,
    naturalFaces: Array.isArray(natEval?.naturalFaces) ? [...natEval.naturalFaces] : [],
    isNaturalCrit: Boolean(natEval?.isNaturalCrit),
    isNaturalFumble: Boolean(natEval?.isNaturalFumble),
    critBonusFormula: natEval?.bonusFormula ?? null,
    messageMode: String(messageMode || "public"),
    damageMessageId: null
  };
}

/**
 * Máquina de estados pura para o botão "Rolar dano" de ataques sem alvo (uso único atômico).
 */
export function transitionDeferredDamageState(currentState, action = "start") {
  if (action === "start") {
    if (currentState !== "ATTACK_ROLLED_UNTARGETED") {
      return { allowed: false, nextState: currentState, reason: "alreadyRolledOrPending" };
    }
    return { allowed: true, nextState: "DAMAGE_PENDING", reason: null };
  }
  if (action === "complete") {
    return { allowed: true, nextState: "DAMAGE_ROLLED_UNTARGETED", reason: null };
  }
  if (action === "rollback") {
    return { allowed: true, nextState: "ATTACK_ROLLED_UNTARGETED", reason: null };
  }
  return { allowed: false, nextState: currentState, reason: "invalidAction" };
}

/**
 * Rola o dano diferido de um card de ataque sem alvo (uso único, preserva visibilidade original,
 * reserva 6,6 natural, bloqueia 1,1 automático, Shifts +0 padrão e altera ZERO atores).
 */
export async function rollDeferredUntargetedDamage(attackMessage) {
  if (!attackMessage) return null;
  const snap = attackMessage.flags?.[SYSTEM_ID]?.untargetedAttackSnapshot;
  if (!snap) return null;

  if (snap.isNaturalFumble) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.deferredDamageFumbleBlocked"));
    return null;
  }

  const transition = transitionDeferredDamageState(snap.state, "start");
  if (!transition.allowed) {
    return null;
  }

  // Valida permissão: GM, autor da mensagem ou dono do ator atacante
  let actor = null;
  if (snap.actorUuid) {
    try {
      const resolved = await fromUuid(snap.actorUuid);
      actor = resolved?.actor ?? resolved;
    } catch {
      actor = null;
    }
  }
  if (!actor && snap.actorId) {
    actor = game.actors?.get(snap.actorId) ?? null;
  }

  const authorized = Boolean(game.user?.isGM || attackMessage.isAuthor || actor?.isOwner);
  if (!authorized) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.deferredDamageNoPermission"));
    return null;
  }

  if (deferredDamageLocks.has(attackMessage.id)) return null;
  deferredDamageLocks.add(attackMessage.id);

  try {
    // Revalida estado vivo após adquirir trava
    const liveSnap = attackMessage.getFlag(SYSTEM_ID, "untargetedAttackSnapshot");
    if (!liveSnap || liveSnap.state !== "ATTACK_ROLLED_UNTARGETED") return null;

    if (game.user?.isGM || attackMessage.isAuthor) {
      await attackMessage.setFlag(SYSTEM_ID, "untargetedAttackSnapshot", {
        ...liveSnap,
        state: "DAMAGE_PENDING"
      });
    }

    const damageRoll = new foundry.dice.Roll(liveSnap.damageFormula || "1d6");
    await damageRoll.evaluate();
    const damageFaces = extractDieFaces(damageRoll);

    let critDamageRoll = null;
    let critDamageFaces = [];
    let critDamageTotal = 0;
    if (liveSnap.isNaturalCrit && liveSnap.critBonusFormula) {
      critDamageRoll = new foundry.dice.Roll(liveSnap.critBonusFormula);
      await critDamageRoll.evaluate();
      critDamageFaces = extractDieFaces(critDamageRoll);
      critDamageTotal = Number(critDamageRoll.total) || 0;
    }

    const damageCalc = calculateDamage({
      weaponRollTotal: damageRoll.total,
      flatDamageBonus: liveSnap.flatDamageBonus,
      shifts: 0,
      maxShiftDamageBonus: liveSnap.maxShiftBonus,
      surprise: liveSnap.surprise,
      manifestationDamageBonus: liveSnap.manifestationDamageBonus,
      situationalDamageBonus: liveSnap.situationalDamageBonus,
      critBonusTotal: critDamageTotal
    });

    const damageBreakdown = [
      {
        label: `${game.i18n.localize("ECHOES.Combat.weaponDice")} (${liveSnap.damageFormula})`,
        signed: `${damageCalc.weaponRollTotal}`
      },
      {
        label: game.i18n.localize("ECHOES.V1.deferredShiftsZeroLabel"),
        signed: "+0"
      }
    ];
    if (critDamageTotal > 0) {
      damageBreakdown.push({
        label: `${game.i18n.localize("ECHOES.V1.naturalCritLabel")} (+${liveSnap.critBonusFormula})`,
        signed: formatSigned(critDamageTotal),
        isGift: true
      });
    }
    if (damageCalc.flatDamageBonus !== 0) {
      damageBreakdown.push({
        label: game.i18n.localize("ECHOES.Items.flatDamageBonus"),
        signed: formatSigned(damageCalc.flatDamageBonus)
      });
    }
    if (damageCalc.surpriseBonus > 0) {
      damageBreakdown.push({
        label: game.i18n.localize("ECHOES.Combat.surprise"),
        signed: formatSigned(damageCalc.surpriseBonus),
        isGift: true
      });
    }
    if (damageCalc.manifestationDamageBonus !== 0) {
      damageBreakdown.push({
        label: game.i18n.localize("ECHOES.Header.giftShort"),
        signed: formatSigned(damageCalc.manifestationDamageBonus),
        isGift: true
      });
    }
    if (damageCalc.situationalDamageBonus !== 0) {
      damageBreakdown.push({
        label: game.i18n.localize("ECHOES.Rolls.situationalBonus"),
        signed: formatSigned(damageCalc.situationalDamageBonus)
      });
    }

    const content = await foundry.applications.handlebars.renderTemplate(
      "systems/echoes/templates/chat/damage-card.hbs",
      {
        actorName: actor?.name || attackMessage.speaker?.alias || "",
        actorImg: actor?.img || "",
        weaponName: liveSnap.weaponName,
        weaponImg: liveSnap.weaponImg,
        subtitleOverride: game.i18n.localize("ECHOES.V1.deferredDamageCardSubtitle"),
        damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${liveSnap.damageType}`),
        damageFaces,
        critDamageFaces,
        damageCalc,
        damageBreakdown
      }
    );

    const rollsArr = critDamageRoll ? [damageRoll, critDamageRoll] : [damageRoll];
    // Preserva rigorosamente a visibilidade original (whisper / blind) da mensagem de ataque!
    const damageMsg = await foundry.documents.ChatMessage.implementation.create({
      author: game.user.id,
      speaker: attackMessage.speaker ? foundry.utils.deepClone(attackMessage.speaker) : {},
      rolls: rollsArr,
      content,
      whisper: attackMessage.whisper instanceof Set
        ? Array.from(attackMessage.whisper)
        : Array.isArray(attackMessage.whisper)
          ? [...attackMessage.whisper]
          : [],
      blind: Boolean(attackMessage.blind),
      flags: {
        [SYSTEM_ID]: {
          cardType: "damageDeferred",
          rulesVersion: "1.0",
          sourceAttackMessageId: attackMessage.id,
          actorId: liveSnap.actorId,
          actorUuid: liveSnap.actorUuid,
          weaponId: liveSnap.weaponId,
          damageTotal: damageCalc.total,
          damageType: liveSnap.damageType,
          isNaturalCrit: liveSnap.isNaturalCrit,
          critDamageTotal
        }
      }
    });

    if (game.user?.isGM || attackMessage.isAuthor) {
      await attackMessage.setFlag(SYSTEM_ID, "untargetedAttackSnapshot", {
        ...liveSnap,
        state: "DAMAGE_ROLLED_UNTARGETED",
        damageMessageId: damageMsg?.id ?? null
      });
    }

    return { damageRoll, critDamageRoll, damageCalc, message: damageMsg };
  } finally {
    deferredDamageLocks.delete(attackMessage.id);
  }
}
