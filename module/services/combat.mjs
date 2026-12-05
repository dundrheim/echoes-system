import { CONSEQUENCE_SLOTS, RULES, SYSTEM_ID } from "../constants.mjs";
import {
  calculateDefenseBase,
  calculateThresholds,
  getArmorThresholdBonusValue
} from "./calculations.mjs";
import {
  collectActiveManifestationModifiers,
  evaluateExtraAttackAvailability,
  resolveActorExtraAttackCapability,
  resolveEffectiveShiftCap,
  resolveStackedModifiers
} from "./modifiers.mjs";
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
    const attrId = damageType === "mental" ? "spirit" : "physical";
    const attrVal = sys.attributes?.[attrId] ?? 0;
    const effAttrMods = resolveStackedModifiers(
      collectActiveManifestationModifiers(items, {
        effectTypes: ["effectiveAttributeThresholds"],
        attributeId: attrId
      })
    );
    const overrides = damageType === "mental"
      ? sys.overrides?.mentalThresholds
      : sys.overrides?.physicalThresholds;
    baseThresholds = calculateThresholds(attrVal, {
      bonus: 0,
      overrides,
      effectiveAttributeBonus: effAttrMods.total
    });
  }

  const totalBonus = armor.bonus + thrMods.total;
  return {
    resistance: baseThresholds.resistance ?? null,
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
const extraAttackLocks = new Set();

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
    extraAttack = false,
    attackContext = "mainAttack",
    gmExtraAttackOverride = false,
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

  const actorLockKey = actor.uuid || actor.id;
  if (extraAttack) {
    if (extraAttackLocks.has(actorLockKey)) {
      return null;
    }
    extraAttackLocks.add(actorLockKey);
  }

  try {
  // Etapa 1 — Validação autoritativa de Ataque Adicional (concorrência, 1/turno, usos/cena, sem AoO/Reação/Duelo)
  let extraAttackPenalty = 0;
  let extraAttackApplied = false;
  const allowMonsterOverride = Boolean(gmExtraAttackOverride && game.user?.isGM && actor.type === "npc");
  if (extraAttack) {
    const capability = resolveActorExtraAttackCapability(actor.items);
    const eaEval = evaluateExtraAttackAvailability({
      capability,
      state: actor.system?.combatResources ?? {},
      context: attackContext,
      isMonsterGmOverride: allowMonsterOverride
    });
    if (!eaEval.available) {
      const reasonKey = `ECHOES.V1.extraAttackReasons.${eaEval.reason || "noCapability"}`;
      ui.notifications.warn(game.i18n.localize(reasonKey));
      return null;
    }
    extraAttackApplied = true;
    extraAttackPenalty = eaEval.hitPenalty; // -2 exclusivamente no acerto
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

  // Monta fórmula de ataque (Etapa 4: Surpresa +4 no acerto; Etapa 1: Ataque Adicional -2 no acerto)
  const attackTerms = isNpc
    ? [preview.attackBonus, rangeEval.penalty, engagedPenalty, extraAttackPenalty, clampedFlank, surpriseAttackBonus, recklessRes.attackBonus, sitAtk]
    : [
        Number(actor.system.attributes[sys.attributeId] ?? 0),
        Number(actor.system.skills[sys.skillId] ?? 0),
        rangeEval.penalty,
        engagedPenalty,
        extraAttackPenalty,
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

  // Persiste estado consumido SOMENTE após a rolagem real ter sido executada (cancelar nunca consome recursos!)
  const actorPostRollUpdate = {};
  if (recklessRes.applied) {
    actorPostRollUpdate["system.guard.high"] = false;
  }
  if (extraAttackApplied && !allowMonsterOverride) {
    const curSpent = Math.max(0, Math.trunc(Number(actor.system?.combatResources?.extraAttackSceneUsesSpent ?? 0)));
    actorPostRollUpdate["system.combatResources.extraAttackUsedThisTurn"] = true;
    actorPostRollUpdate["system.combatResources.extraAttackSceneUsesSpent"] = curSpent + 1;
  }
  if (Object.keys(actorPostRollUpdate).length > 0 && (game.user.isGM || actor.isOwner)) {
    await actor.update(actorPostRollUpdate);
  }

  // Avaliação de Crítico Natural (6,6) e Falha Crítica (1,1) estritamente sobre os 2 dados naturais do ataque
  const natEval = evaluateNatural2d6Faces(attackFaces, {
    bonusDice: getConfiguredNaturalCritBonusDice()
  });

  // Defesa do alvo (SEM armadura) e acerto (1,1 força erro automático; 6,6 NÃO soma no acerto!)
  const baseShiftCap = getConfiguredMaxShiftBonus();
  const shiftCapInfo = resolveEffectiveShiftCap(items, {
    baseCap: baseShiftCap,
    damageType: sys.damageType,
    weaponCategory: sys.category,
    skillId: sys.skillId,
    giftId: sys.giftId ?? null
  });
  const maxShiftBonus = shiftCapInfo.effectiveCap;
  const shiftCapBonus = shiftCapInfo.bonus;
  const shiftCapModsApplied = shiftCapInfo.applied;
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
  if (extraAttackPenalty) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.V1.extraAttackLabel"),
      signed: formatSigned(extraAttackPenalty),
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
      const shiftLabel = shiftCapBonus > 0
        ? `${game.i18n.localize("ECHOES.Rolls.shifts")} (máx. +${maxShiftBonus} · ${game.i18n.localize("ECHOES.Effects.Items.offensivePotential.label")} +${shiftCapBonus})`
        : `${game.i18n.localize("ECHOES.Rolls.shifts")} (máx. +${maxShiftBonus})`;
      damageBreakdown.push({
        label: shiftLabel,
        signed: formatSigned(damageCalc.shiftBonus),
        isGift: shiftCapBonus > 0 && damageCalc.shiftBonus > baseShiftCap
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
  const targetStateSnapshot = targetActor
    ? buildTargetStateSnapshot(targetActor, {
        damageType: sys.damageType,
        weaponCategory: sys.category,
        armorApplicable
      })
    : null;

  const damageState = damageCalc ? "damageRolled" : "notRolled";
  const resolvedSummary = formatResolvedDamageSummary({
    damageTotal: damageCalc?.total ?? null,
    hasTarget: Boolean(targetActor),
    hit: hitInfo.hit,
    consequencePreview,
    targetGuardOpenOnMiss
  });
  const canApplyConsequence = Boolean(
    targetActor && (
      (damageCalc && resolvedSummary.showApplyButton)
      || targetGuardOpenOnMiss
    )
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

  const attackCardState = {
    actorId: actor.id,
    actorUuid: actor.uuid,
    actorName: actor.name,
    actorImg: actor.img,
    weaponId: weapon.id,
    weaponName: weapon.name,
    weaponImg: weapon.img,
    weaponCategory: sys.category || "firearm",
    weaponDamageFormula: (sys.damageFormula || "1d6").trim(),
    weaponFlatDamageBonus: preview.damageFlat,
    damageModsTotal: damageMods.total,
    damageModsApplied: damageMods.applied.map((m) => ({ label: m.label, value: m.value })),
    situationalDamageBonus: sitDmg,
    armorApplicable: Boolean(armorApplicable),
    defenseOverride: defenseOverride !== null && defenseOverride !== undefined && defenseOverride !== ""
      ? Number(defenseOverride)
      : null,
    maxShiftBonus,
    baseShiftCap,
    shiftCapBonus,
    shiftCapModsApplied: shiftCapModsApplied.map((m) => ({ label: m.label, value: m.value })),
    damageType: sys.damageType,
    damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${sys.damageType}`),
    targetRange: chosenRange,
    targetRangeLabel: game.i18n.localize(`ECHOES.Ranges.${chosenRange}`),
    weaponRange: effectiveRange,
    weaponRangeLabel: game.i18n.localize(`ECHOES.Ranges.${effectiveRange}`),
    engaged: Boolean(engaged),
    engagedPenalty,
    hasTarget: Boolean(targetActor),
    targetActorId: targetActor?.id ?? null,
    targetActorUuid: targetActor?.uuid ?? null,
    targetTokenUuid: targetToken?.uuid ?? null,
    targetName,
    canRevealTargetStats,
    defenseLabel: game.i18n.localize(
      sys.damageType === "mental" ? "ECHOES.Header.mentalDefense" : "ECHOES.Header.physicalDefense"
    ),
    targetDefenseInfo,
    targetThresholdsInfo,
    targetStateSnapshot,
    attackFormula,
    attackFaces,
    attackTotal: attackRoll.total,
    attackBreakdown,
    hitInfo,
    surprise: Boolean(surprise),
    surpriseAttackBonus,
    isExtraAttack: Boolean(extraAttackApplied),
    extraAttackPenalty,
    recklessApplied: recklessRes.applied,
    recklessBonus: recklessRes.attackBonus,
    isNaturalCrit: natEval.isNaturalCrit,
    isNaturalFumble: natEval.isNaturalFumble,
    naturalCritMissed: Boolean(natEval.isNaturalCrit && hitInfo.hasTarget && hitInfo.hit === false),
    critBonusFormula: natEval.bonusFormula,
    critDamageFaces,
    critDamageTotal,
    damageState,
    hasDamage: Boolean(damageCalc),
    isUntargetedDeferred,
    canRollDeferredDamage: Boolean(!damageCalc && !natEval.isNaturalFumble && (!hitInfo.hasTarget || hitInfo.hit === true)),
    damageFormula: (sys.damageFormula || "1d6").trim(),
    damageFaces,
    damageCalc,
    damageBreakdown,
    consequencePreview,
    consequenceLabel,
    resolvedSummary,
    canApplyConsequence,
    targetGuardOpenOnMiss,
    appliedResult: null,
    gmRerollCount: 0,
    gmRerollLastAt: null
  };

  const content = await renderAttackCardContent(attackCardState);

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
          rulesVersion: "1.1",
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
          isExtraAttack: Boolean(extraAttackApplied),
          extraAttackPenalty,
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
          damageState,
          predictedTier: consequencePreview?.tier ?? (targetGuardOpenOnMiss ? "miss" : null),
          predictedSeverity: consequencePreview?.severity ?? (targetGuardOpenOnMiss ? "miss" : null),
          targetGuardOpenOnMiss,
          isCritical: Boolean(consequencePreview?.isRupture || consequencePreview?.isCritical),
          attackCard: attackCardState,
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
    extraAttackApplied,
    extraAttackPenalty,
    hitInfo,
    damageCalc,
    consequencePreview,
    targetThresholdsInfo,
    message
  };
  } finally {
    if (extraAttack) {
      extraAttackLocks.delete(actorLockKey);
    }
  }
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
 * Echoes v1.0 — Etapa 2: Card Único de Ataque + Dano Resolvido no Mesmo ChatMessage
 * ============================================================================ */

const deferredDamageLocks = new Set();

/**
 * Serializa array de `Roll` para `ChatMessage#update({ rolls })` no Foundry VTT v14
 * preservando 100% dos detalhes dos dados e da estrutura de rolagem.
 */
export function serializeRollsForChatUpdate(rolls = []) {
  return (Array.isArray(rolls) ? rolls : [])
    .filter(Boolean)
    .map((r) => (typeof r === "string" ? r : JSON.stringify(typeof r.toJSON === "function" ? r.toJSON() : r)));
}

/**
 * Formata o resultado resolvido de dano (Etapa 2) sem qualquer rótulo "Efeito previsto".
 * Função pura e determinística para testes unitários e renderização de card único.
 */
export function formatResolvedDamageSummary({
  damageTotal = null,
  hasTarget = false,
  hit = null,
  consequencePreview = null,
  targetGuardOpenOnMiss = false
} = {}) {
  if (hasTarget && hit === false) {
    if (targetGuardOpenOnMiss) {
      return {
        headline: "Errou • Guarda do alvo restaurada",
        tone: "neutral",
        pvLoss: 0,
        requiresSequelaPrompt: false,
        showApplyButton: true,
        applyButtonLabel: "Restaurar Guarda",
        applyButtonIcon: "fa-solid fa-shield-halved"
      };
    }
    return {
      headline: "Errou • Sem dano",
      tone: "muted",
      pvLoss: 0,
      requiresSequelaPrompt: false,
      showApplyButton: false,
      applyButtonLabel: "",
      applyButtonIcon: ""
    };
  }

  if (damageTotal === null || damageTotal === undefined) {
    return {
      headline: "",
      tone: "muted",
      pvLoss: 0,
      requiresSequelaPrompt: false,
      showApplyButton: false,
      applyButtonLabel: "",
      applyButtonIcon: ""
    };
  }

  const dmg = Math.max(0, Math.trunc(Number(damageTotal) || 0));

  if (!hasTarget || !consequencePreview) {
    return {
      headline: `Dano: ${dmg} • Perda de PV não determinada (sem alvo)`,
      tone: "neutral",
      pvLoss: null,
      requiresSequelaPrompt: false,
      showApplyButton: false,
      applyButtonLabel: "",
      applyButtonIcon: ""
    };
  }

  if (consequencePreview.isRupture) {
    return {
      headline: `Dano: ${dmg} • Ruptura • Downed imediato`,
      tone: "critical",
      pvLoss: consequencePreview.pvLossPreview ?? 0,
      requiresSequelaPrompt: false,
      showApplyButton: true,
      applyButtonLabel: "Aplicar Ruptura (Downed)",
      applyButtonIcon: "fa-solid fa-skull"
    };
  }

  if (consequencePreview.isSevere) {
    return {
      headline: `Dano: ${dmg} • Severa • −2 PV • Sequela`,
      tone: "severe",
      pvLoss: 2,
      requiresSequelaPrompt: true,
      showApplyButton: true,
      applyButtonLabel: "Aplicar dano (−2 PV + Sequela)",
      applyButtonIcon: "fa-solid fa-burst"
    };
  }

  if (consequencePreview.guardGuaranteedMajor) {
    return {
      headline: `Dano: ${dmg} • Maior (Guarda aberta) • −1 PV`,
      tone: "major",
      pvLoss: 1,
      requiresSequelaPrompt: false,
      showApplyButton: true,
      applyButtonLabel: "Aplicar dano (−1 PV)",
      applyButtonIcon: "fa-solid fa-burst"
    };
  }

  if (consequencePreview.isMajor) {
    return {
      headline: `Dano: ${dmg} • Maior • −1 PV`,
      tone: "major",
      pvLoss: 1,
      requiresSequelaPrompt: false,
      showApplyButton: true,
      applyButtonLabel: "Aplicar dano (−1 PV)",
      applyButtonIcon: "fa-solid fa-burst"
    };
  }

  if (consequencePreview.guardOpens) {
    return {
      headline: `Dano: ${dmg} • Guarda aberta • −0 PV`,
      tone: "guard",
      pvLoss: 0,
      requiresSequelaPrompt: false,
      showApplyButton: true,
      applyButtonLabel: "Abrir Guarda (−0 PV)",
      applyButtonIcon: "fa-solid fa-shield"
    };
  }

  return {
    headline: `Dano: ${dmg} • Abaixo de Maior • −0 PV`,
    tone: "muted",
    pvLoss: 0,
    requiresSequelaPrompt: false,
    showApplyButton: false,
    applyButtonLabel: "",
    applyButtonIcon: ""
  };
}

/**
 * Captura snapshot imutável do estado relevante do alvo no momento da resolução do dano
 * para detectar mudanças fora de ordem antes da confirmação de "Aplicar dano".
 */
export function buildTargetStateSnapshot(targetActor, { damageType = "physical", weaponCategory = "firearm", armorApplicable = true } = {}) {
  if (!targetActor) return null;
  const thr = resolveTargetThresholds(targetActor, { damageType, weaponCategory, armorApplicable });
  const hpVal = Math.max(0, Math.trunc(Number(targetActor.system?.derived?.hp?.value ?? targetActor.system?.hp?.value ?? RULES.hpBaseDefault)));
  const hpMax = Math.max(0, Math.trunc(Number(targetActor.system?.derived?.hp?.max ?? targetActor.system?.hp?.base ?? RULES.hpBaseDefault)));
  return {
    hpValue: hpVal,
    hpMax,
    guardHigh: targetActor.system?.guard?.high !== false,
    ignoreGuard: Boolean(targetActor.system?.guard?.ignoreGuard),
    thresholds: thr ? { major: thr.major, severe: thr.severe, rupture: thr.rupture } : null
  };
}

/**
 * Detecta se Guarda, PV ou Limiares do alvo mudaram entre a rolagem de dano e o clique em Aplicar.
 */
export function detectTargetStateDrift({
  snapshot = null,
  liveTargetActor = null,
  damageType = "physical",
  weaponCategory = "firearm",
  armorApplicable = true
} = {}) {
  if (!snapshot || !liveTargetActor) {
    return { drifted: false, changes: [], liveSnapshot: null };
  }
  const liveSnapshot = buildTargetStateSnapshot(liveTargetActor, { damageType, weaponCategory, armorApplicable });
  const changes = [];
  if (Boolean(snapshot.guardHigh) !== Boolean(liveSnapshot.guardHigh)) {
    changes.push(`Guarda (${snapshot.guardHigh ? "Alta" : "Aberta"} → ${liveSnapshot.guardHigh ? "Alta" : "Aberta"})`);
  }
  if (Number(snapshot.hpValue) !== Number(liveSnapshot.hpValue)) {
    changes.push(`PV (${snapshot.hpValue} → ${liveSnapshot.hpValue})`);
  }
  if (
    snapshot.thresholds && liveSnapshot.thresholds && (
      snapshot.thresholds.major !== liveSnapshot.thresholds.major
      || snapshot.thresholds.severe !== liveSnapshot.thresholds.severe
      || snapshot.thresholds.rupture !== liveSnapshot.thresholds.rupture
    )
  ) {
    changes.push(
      `Limiares (${snapshot.thresholds.major}/${snapshot.thresholds.severe}/${snapshot.thresholds.rupture} → ${liveSnapshot.thresholds.major}/${liveSnapshot.thresholds.severe}/${liveSnapshot.thresholds.rupture})`
    );
  }
  return {
    drifted: changes.length > 0,
    changes,
    liveSnapshot
  };
}

/**
 * Renderiza o template `attack-card.hbs` deterministamente a partir do estado persistido `cardState`.
 * Nunca executa rolagens nem muta estado.
 */
export async function renderAttackCardContent(cardState) {
  const resolved = cardState.resolvedSummary ?? formatResolvedDamageSummary({
    damageTotal: cardState.damageCalc?.total ?? null,
    hasTarget: Boolean(cardState.hasTarget),
    hit: cardState.hitInfo?.hit,
    consequencePreview: cardState.consequencePreview,
    targetGuardOpenOnMiss: Boolean(cardState.targetGuardOpenOnMiss)
  });

  const damageState = cardState.damageState || (cardState.hasDamage ? "damageRolled" : "notRolled");
  const isApplied = damageState === "applied";
  const canRollDamage = Boolean(
    !isApplied
    && damageState === "notRolled"
    && !cardState.isNaturalFumble
    && (!cardState.hasTarget || cardState.hitInfo?.hit === true)
  );
  const canAssignTargetLate = Boolean(!isApplied && !cardState.hasTarget && !cardState.isNaturalFumble);
  const showApplyAction = Boolean(
    !isApplied
    && cardState.hasTarget
    && (
      (damageState === "damageRolled" && resolved.showApplyButton)
      || Boolean(cardState.targetGuardOpenOnMiss)
    )
  );

  const damageStateLabel = game.i18n.localize(`ECHOES.V1.cardState.${damageState}`);
  const appliedSummaryText = isApplied && cardState.appliedResult
    ? (cardState.appliedResult.summary || game.i18n.localize("ECHOES.V1.cardState.applied"))
    : "";

  return foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/attack-card.hbs",
    {
      ...cardState,
      resolvedSummary: resolved,
      damageState,
      damageStateLabel,
      isApplied,
      canRollDamage,
      canAssignTargetLate,
      showApplyAction,
      appliedSummaryText,
      hasGmReroll: Number(cardState.gmRerollCount || 0) > 0,
      gmRerollCount: Number(cardState.gmRerollCount || 0)
    }
  );
}

/**
 * Constrói lista de breakdown de dano determinística a partir de `damageCalc` e metadados do card.
 */
export function buildDamageBreakdownEntries({
  damageFormula = "1d6",
  damageCalc,
  hasTarget = false,
  maxShiftBonus = RULES.maxShiftDamageBonus,
  shiftCapBonus = 0,
  baseShiftCap = RULES.maxShiftDamageBonus,
  critBonusFormula = null,
  damageModsApplied = []
} = {}) {
  const entries = [
    {
      label: `${game.i18n.localize("ECHOES.Combat.weaponDice")} (${damageFormula})`,
      signed: `${damageCalc.weaponRollTotal}`
    }
  ];
  if (damageCalc.critBonusTotal > 0 && critBonusFormula) {
    entries.push({
      label: `${game.i18n.localize("ECHOES.V1.naturalCritLabel")} (+${critBonusFormula})`,
      signed: formatSigned(damageCalc.critBonusTotal),
      isGift: true
    });
  }
  if (damageCalc.flatDamageBonus !== 0) {
    entries.push({
      label: game.i18n.localize("ECHOES.Items.flatDamageBonus"),
      signed: formatSigned(damageCalc.flatDamageBonus)
    });
  }
  if (!hasTarget) {
    entries.push({
      label: game.i18n.localize("ECHOES.V1.deferredShiftsZeroLabel"),
      signed: "+0"
    });
  } else if (damageCalc.shiftBonus > 0) {
    const capBonus = Math.max(0, Math.trunc(Number(shiftCapBonus) || 0));
    const shiftLabel = capBonus > 0
      ? `${game.i18n.localize("ECHOES.Rolls.shifts")} (máx. +${maxShiftBonus} · ${game.i18n.localize("ECHOES.Effects.Items.offensivePotential.label")} +${capBonus})`
      : `${game.i18n.localize("ECHOES.Rolls.shifts")} (máx. +${maxShiftBonus})`;
    entries.push({
      label: shiftLabel,
      signed: formatSigned(damageCalc.shiftBonus),
      isGift: capBonus > 0 && damageCalc.shiftBonus > baseShiftCap
    });
  }
  for (const mod of Array.isArray(damageModsApplied) ? damageModsApplied : []) {
    if (Number(mod?.value) !== 0) {
      entries.push({
        label: mod.label || game.i18n.localize("ECHOES.Header.giftShort"),
        signed: formatSigned(mod.value),
        isGift: true
      });
    }
  }
  if (damageModsApplied.length === 0 && damageCalc.manifestationDamageBonus !== 0) {
    entries.push({
      label: game.i18n.localize("ECHOES.Header.giftShort"),
      signed: formatSigned(damageCalc.manifestationDamageBonus),
      isGift: true
    });
  }
  if (damageCalc.situationalDamageBonus !== 0) {
    entries.push({
      label: game.i18n.localize("ECHOES.Rolls.situationalBonus"),
      signed: formatSigned(damageCalc.situationalDamageBonus)
    });
  }
  return entries;
}

/**
 * Monta snapshot imutável do ataque sem alvo (mantido para compatibilidade e testes unitários).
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
 * Máquina de estados pura para rolagem única de dano no card de ataque.
 */
export function transitionDeferredDamageState(currentState, action = "start") {
  if (action === "start") {
    if (currentState !== "ATTACK_ROLLED_UNTARGETED" && currentState !== "notRolled") {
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
 * Etapa 2: Rola o dano uma única vez e ATUALIZA O MESMO ChatMessage in-place (ZERO segunda mensagem!).
 * Funciona tanto para ataques sem alvo quanto para ataques com alvo após rerrolagem de ataque pelo GM.
 * Preserva integralmente `message.id`, `rolls` (ataque + dano + crit), `whisper` e `blind`.
 */
export async function rollAttackCardDamageInPlace(attackMessage) {
  if (!attackMessage) return null;
  const flags = attackMessage.flags?.[SYSTEM_ID] ?? {};
  const card = flags.attackCard ? foundry.utils.deepClone(flags.attackCard) : null;
  const snap = flags.untargetedAttackSnapshot ?? null;

  if (!card && !snap) return null;

  const isFumble = Boolean(card?.isNaturalFumble ?? snap?.isNaturalFumble);
  if (isFumble) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.deferredDamageFumbleBlocked"));
    return null;
  }

  // Bloqueia dano se atacou com alvo e ERROU
  if (card?.hasTarget && card?.hitInfo?.hit === false) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.missedAttackNoDamage"));
    return null;
  }

  const currentDamageState = card?.damageState ?? (snap?.state === "ATTACK_ROLLED_UNTARGETED" ? "notRolled" : "damageRolled");
  if (currentDamageState !== "notRolled") {
    return null;
  }

  // Valida permissão: GM, autor da mensagem ou dono do ator atacante
  let actor = null;
  const actorUuid = card?.actorUuid ?? snap?.actorUuid;
  const actorId = card?.actorId ?? snap?.actorId;
  if (actorUuid) {
    try {
      const resolved = await fromUuid(actorUuid);
      actor = resolved?.actor ?? resolved;
    } catch {
      actor = null;
    }
  }
  if (!actor && actorId) {
    actor = game.actors?.get(actorId) ?? null;
  }

  const authorized = Boolean(game.user?.isGM || attackMessage.isAuthor || actor?.isOwner);
  if (!authorized) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.deferredDamageNoPermission"));
    return null;
  }

  if (deferredDamageLocks.has(attackMessage.id)) return null;
  deferredDamageLocks.add(attackMessage.id);

  try {
    // Revalida estado vivo após adquirir trava (concorrência/duplo clique)
    const liveCard = attackMessage.getFlag(SYSTEM_ID, "attackCard");
    const liveSnap = attackMessage.getFlag(SYSTEM_ID, "untargetedAttackSnapshot");
    const liveState = liveCard?.damageState ?? (liveSnap?.state === "ATTACK_ROLLED_UNTARGETED" ? "notRolled" : "damageRolled");
    if (liveState !== "notRolled") return null;

    const workingCard = liveCard
      ? foundry.utils.deepClone(liveCard)
      : {
          actorId: liveSnap.actorId,
          actorUuid: liveSnap.actorUuid,
          actorName: actor?.name || attackMessage.speaker?.alias || "",
          actorImg: actor?.img || "",
          weaponId: liveSnap.weaponId,
          weaponName: liveSnap.weaponName,
          weaponImg: liveSnap.weaponImg,
          weaponCategory: "firearm",
          weaponDamageFormula: liveSnap.damageFormula || "1d6",
          weaponFlatDamageBonus: liveSnap.flatDamageBonus || 0,
          damageModsTotal: liveSnap.manifestationDamageBonus || 0,
          damageModsApplied: [],
          situationalDamageBonus: liveSnap.situationalDamageBonus || 0,
          armorApplicable: true,
          maxShiftBonus: liveSnap.maxShiftBonus || RULES.maxShiftDamageBonus,
          damageType: liveSnap.damageType || "physical",
          damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${liveSnap.damageType || "physical"}`),
          hasTarget: false,
          hitInfo: { hasTarget: false, hit: null, shifts: 0, shiftDamageBonus: 0 },
          isNaturalCrit: Boolean(liveSnap.isNaturalCrit),
          isNaturalFumble: Boolean(liveSnap.isNaturalFumble),
          critBonusFormula: liveSnap.critBonusFormula ?? null,
          attackTotal: liveSnap.attackTotal || 0,
          attackFaces: liveSnap.naturalFaces || [],
          attackFormula: attackMessage.rolls?.[0]?.formula || "2d6",
          attackBreakdown: []
        };

    const damageFormula = workingCard.weaponDamageFormula || workingCard.damageFormula || "1d6";
    const damageRoll = new foundry.dice.Roll(damageFormula);
    await damageRoll.evaluate();
    const damageFaces = extractDieFaces(damageRoll);

    let critDamageRoll = null;
    let critDamageFaces = [];
    let critDamageTotal = 0;
    if (workingCard.isNaturalCrit && workingCard.critBonusFormula) {
      critDamageRoll = new foundry.dice.Roll(workingCard.critBonusFormula);
      await critDamageRoll.evaluate();
      critDamageFaces = extractDieFaces(critDamageRoll);
      critDamageTotal = Number(critDamageRoll.total) || 0;
    }

    const shifts = workingCard.hasTarget ? (Number(workingCard.hitInfo?.shifts) || 0) : 0;
    const damageCalc = calculateDamage({
      weaponRollTotal: damageRoll.total,
      flatDamageBonus: workingCard.weaponFlatDamageBonus ?? 0,
      shifts,
      maxShiftDamageBonus: workingCard.maxShiftBonus ?? RULES.maxShiftDamageBonus,
      surprise: false, // Etapa 4: Surpresa nunca soma no dano
      manifestationDamageBonus: workingCard.damageModsTotal ?? 0,
      situationalDamageBonus: workingCard.situationalDamageBonus ?? 0,
      critBonusTotal: critDamageTotal
    });

    const damageBreakdown = buildDamageBreakdownEntries({
      damageFormula,
      damageCalc,
      hasTarget: Boolean(workingCard.hasTarget),
      maxShiftBonus: workingCard.maxShiftBonus ?? RULES.maxShiftDamageBonus,
      shiftCapBonus: workingCard.shiftCapBonus ?? 0,
      baseShiftCap: workingCard.baseShiftCap ?? RULES.maxShiftDamageBonus,
      critBonusFormula: workingCard.critBonusFormula,
      damageModsApplied: workingCard.damageModsApplied ?? []
    });

    // Resolve alvo atual se o card já tiver alvo vinculado
    let targetActor = null;
    if (workingCard.hasTarget) {
      if (workingCard.targetTokenUuid) {
        try {
          const td = await fromUuid(workingCard.targetTokenUuid);
          targetActor = td?.actor ?? null;
        } catch {
          targetActor = null;
        }
      }
      if (!targetActor && workingCard.targetActorUuid) {
        try {
          const doc = await fromUuid(workingCard.targetActorUuid);
          targetActor = doc?.actor ?? doc ?? null;
        } catch {
          targetActor = null;
        }
      }
      if (!targetActor && workingCard.targetActorId) {
        targetActor = game.actors?.get(workingCard.targetActorId) ?? null;
      }
    }

    let consequencePreview = null;
    let targetThresholdsInfo = workingCard.targetThresholdsInfo ?? null;
    let targetStateSnapshot = workingCard.targetStateSnapshot ?? null;
    if (targetActor) {
      targetThresholdsInfo = resolveTargetThresholds(targetActor, {
        damageType: workingCard.damageType || "physical",
        weaponCategory: workingCard.weaponCategory || "firearm",
        armorApplicable: workingCard.armorApplicable !== false
      });
      consequencePreview = evaluateTargetConsequencePreview(targetActor, damageCalc.total, {
        damageType: workingCard.damageType || "physical",
        weaponCategory: workingCard.weaponCategory || "firearm",
        armorApplicable: workingCard.armorApplicable !== false
      });
      targetStateSnapshot = buildTargetStateSnapshot(targetActor, {
        damageType: workingCard.damageType || "physical",
        weaponCategory: workingCard.weaponCategory || "firearm",
        armorApplicable: workingCard.armorApplicable !== false
      });
    }

    const resolvedSummary = formatResolvedDamageSummary({
      damageTotal: damageCalc.total,
      hasTarget: Boolean(targetActor),
      hit: workingCard.hitInfo?.hit,
      consequencePreview,
      targetGuardOpenOnMiss: false
    });

    workingCard.damageState = "damageRolled";
    workingCard.hasDamage = true;
    workingCard.isUntargetedDeferred = false;
    workingCard.canRollDeferredDamage = false;
    workingCard.damageFormula = damageFormula;
    workingCard.damageFaces = damageFaces;
    workingCard.critDamageFaces = critDamageFaces;
    workingCard.critDamageTotal = critDamageTotal;
    workingCard.damageCalc = damageCalc;
    workingCard.damageBreakdown = damageBreakdown;
    workingCard.targetThresholdsInfo = targetThresholdsInfo;
    workingCard.targetStateSnapshot = targetStateSnapshot;
    workingCard.consequencePreview = consequencePreview;
    workingCard.resolvedSummary = resolvedSummary;
    workingCard.canApplyConsequence = Boolean(targetActor && resolvedSummary.showApplyButton);

    const updatedContent = await renderAttackCardContent(workingCard);

    // Preserva o Roll de ataque original (índice 0) e anexa dano (+ crit se houver) no MESMO ChatMessage!
    const existingAttackRoll = attackMessage.rolls?.[0] ?? null;
    const nextRolls = [];
    if (existingAttackRoll) nextRolls.push(existingAttackRoll);
    nextRolls.push(damageRoll);
    if (critDamageRoll) nextRolls.push(critDamageRoll);

    const nextFlags = foundry.utils.deepClone(attackMessage.flags?.[SYSTEM_ID] ?? {});
    nextFlags.damageState = "damageRolled";
    nextFlags.damageTotal = damageCalc.total;
    nextFlags.critDamageTotal = critDamageTotal;
    nextFlags.predictedTier = consequencePreview?.tier ?? null;
    nextFlags.predictedSeverity = consequencePreview?.severity ?? null;
    nextFlags.isCritical = Boolean(consequencePreview?.isRupture || consequencePreview?.isCritical);
    nextFlags.attackCard = workingCard;
    if (nextFlags.untargetedAttackSnapshot) {
      nextFlags.untargetedAttackSnapshot = {
        ...nextFlags.untargetedAttackSnapshot,
        state: "DAMAGE_ROLLED_UNTARGETED",
        damageMessageId: attackMessage.id
      };
    }

    await attackMessage.update({
      content: updatedContent,
      rolls: serializeRollsForChatUpdate(nextRolls),
      [`flags.${SYSTEM_ID}`]: nextFlags
    });

    return {
      damageRoll,
      critDamageRoll,
      damageCalc,
      consequencePreview,
      resolvedSummary,
      message: attackMessage
    };
  } finally {
    deferredDamageLocks.delete(attackMessage.id);
  }
}

/** Alias de compatibilidade: aponta para atualização in-place no mesmo ChatMessage. */
export const rollDeferredUntargetedDamage = rollAttackCardDamageInPlace;

/**
 * Etapa 2: Atribui um alvo tardiamente a um card de ataque sem alvo (antes ou depois de rolar dano),
 * recalculando acerto, Shifts (máx. +3), Limiares e resultado resolvido no MESMO ChatMessage!
 * Nunca re-rola dados já rolados.
 */
export async function assignTargetToAttackCard(
  attackMessage,
  { targetActor, targetToken = null, armorApplicable = true } = {}
) {
  if (!attackMessage || !targetActor) return null;
  const flags = attackMessage.flags?.[SYSTEM_ID] ?? {};
  if (flags.consequenceApplied || flags.attackCard?.damageState === "applied") {
    ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.alreadyApplied"));
    return null;
  }
  const card = flags.attackCard ? foundry.utils.deepClone(flags.attackCard) : null;
  if (!card) return null;

  let attacker = null;
  if (card.actorUuid) {
    try {
      const doc = await fromUuid(card.actorUuid);
      attacker = doc?.actor ?? doc ?? null;
    } catch {
      attacker = null;
    }
  }
  const authorized = Boolean(game.user?.isGM || attackMessage.isAuthor || attacker?.isOwner);
  if (!authorized) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.deferredDamageNoPermission"));
    return null;
  }

  const damageType = card.damageType || "physical";
  const weaponCategory = card.weaponCategory || "firearm";
  const maxShiftBonus = card.maxShiftBonus ?? getConfiguredMaxShiftBonus();

  const targetDefenseInfo = resolveTargetDefense(targetActor, {
    damageType,
    defenseOverride: card.defenseOverride ?? null
  });
  const targetThresholdsInfo = resolveTargetThresholds(targetActor, {
    damageType,
    weaponCategory,
    armorApplicable
  });
  const hitInfo = calculateHit({
    attackTotal: card.attackTotal,
    targetDefense: targetDefenseInfo?.total ?? null,
    maxShiftDamageBonus: maxShiftBonus,
    isNaturalFumble: Boolean(card.isNaturalFumble)
  });

  const targetGuardOpenOnMiss = Boolean(
    hitInfo.hasTarget && hitInfo.hit === false && targetActor.system?.guard?.high === false && !targetActor.system?.guard?.ignoreGuard
  );

  let damageCalc = card.damageCalc ?? null;
  let damageBreakdown = card.damageBreakdown ?? [];
  let consequencePreview = null;
  let damageState = card.damageState || "notRolled";
  let nextRolls = null;

  if (hitInfo.hit === false) {
    // Se errou o alvo selecionado, não permite aplicar dano como acerto
    damageCalc = null;
    damageBreakdown = [];
    damageState = "notRolled";
    if (attackMessage.rolls?.length > 1) {
      nextRolls = [attackMessage.rolls[0]];
    }
  } else if (damageState === "damageRolled" && damageCalc) {
    // Recalcula dano preservando exatamente os dados já rolados, agora incluindo Shifts do alvo!
    damageCalc = calculateDamage({
      weaponRollTotal: damageCalc.weaponRollTotal,
      flatDamageBonus: card.weaponFlatDamageBonus ?? damageCalc.flatDamageBonus ?? 0,
      shifts: hitInfo.shifts,
      maxShiftDamageBonus: maxShiftBonus,
      surprise: false,
      manifestationDamageBonus: card.damageModsTotal ?? damageCalc.manifestationDamageBonus ?? 0,
      situationalDamageBonus: card.situationalDamageBonus ?? damageCalc.situationalDamageBonus ?? 0,
      critBonusTotal: card.critDamageTotal ?? damageCalc.critBonusTotal ?? 0
    });
    damageBreakdown = buildDamageBreakdownEntries({
      damageFormula: card.damageFormula || card.weaponDamageFormula || "1d6",
      damageCalc,
      hasTarget: true,
      maxShiftBonus,
      shiftCapBonus: card.shiftCapBonus ?? 0,
      baseShiftCap: card.baseShiftCap ?? RULES.maxShiftDamageBonus,
      critBonusFormula: card.critBonusFormula,
      damageModsApplied: card.damageModsApplied ?? []
    });
    consequencePreview = evaluateTargetConsequencePreview(targetActor, damageCalc.total, {
      damageType,
      weaponCategory,
      armorApplicable
    });
  }

  const targetStateSnapshot = buildTargetStateSnapshot(targetActor, {
    damageType,
    weaponCategory,
    armorApplicable
  });

  const resolvedSummary = formatResolvedDamageSummary({
    damageTotal: damageCalc?.total ?? null,
    hasTarget: true,
    hit: hitInfo.hit,
    consequencePreview,
    targetGuardOpenOnMiss
  });

  const canRevealTargetStats = Boolean(
    game.user.isGM || targetActor.testUserPermission(game.user, "OBSERVER")
  );
  const targetName = targetToken?.name ?? targetActor.name;

  card.hasTarget = true;
  card.targetActorId = targetActor.id;
  card.targetActorUuid = targetActor.uuid;
  card.targetTokenUuid = targetToken?.uuid ?? null;
  card.targetName = targetName;
  card.canRevealTargetStats = canRevealTargetStats;
  card.armorApplicable = Boolean(armorApplicable);
  card.targetDefenseInfo = targetDefenseInfo;
  card.targetThresholdsInfo = targetThresholdsInfo;
  card.targetStateSnapshot = targetStateSnapshot;
  card.hitInfo = hitInfo;
  card.naturalCritMissed = Boolean(card.isNaturalCrit && hitInfo.hit === false);
  card.targetGuardOpenOnMiss = targetGuardOpenOnMiss;
  card.damageState = damageState;
  card.hasDamage = Boolean(damageCalc);
  card.damageCalc = damageCalc;
  card.damageBreakdown = damageBreakdown;
  card.consequencePreview = consequencePreview;
  card.resolvedSummary = resolvedSummary;
  card.canApplyConsequence = Boolean((damageCalc && resolvedSummary.showApplyButton) || targetGuardOpenOnMiss);
  card.isUntargetedDeferred = false;

  const updatedContent = await renderAttackCardContent(card);

  const nextFlags = foundry.utils.deepClone(flags);
  nextFlags.targetActorId = targetActor.id;
  nextFlags.targetActorUuid = targetActor.uuid;
  nextFlags.targetTokenUuid = targetToken?.uuid ?? null;
  nextFlags.hit = hitInfo.hit;
  nextFlags.shifts = hitInfo.shifts;
  nextFlags.damageState = damageState;
  nextFlags.damageTotal = damageCalc?.total ?? null;
  nextFlags.predictedTier = consequencePreview?.tier ?? (targetGuardOpenOnMiss ? "miss" : null);
  nextFlags.predictedSeverity = consequencePreview?.severity ?? (targetGuardOpenOnMiss ? "miss" : null);
  nextFlags.targetGuardOpenOnMiss = targetGuardOpenOnMiss;
  nextFlags.isCritical = Boolean(consequencePreview?.isRupture || consequencePreview?.isCritical);
  nextFlags.attackCard = card;

  const updatePayload = {
    content: updatedContent,
    [`flags.${SYSTEM_ID}`]: nextFlags
  };
  if (nextRolls) {
    updatePayload.rolls = serializeRollsForChatUpdate(nextRolls);
  }

  await attackMessage.update(updatePayload);
  return { message: attackMessage, hitInfo, damageCalc, consequencePreview, resolvedSummary };
}

/**
 * Abre diálogo compacto para selecionar/alocar um alvo tardiamente em um card de ataque sem alvo.
 */
export async function openLateTargetPickerDialog(attackMessage) {
  if (!attackMessage) return null;
  const options = [];
  const lookup = new Map();

  for (const token of Array.from(game.user?.targets ?? [])) {
    if (!token.actor) continue;
    const key = `tok:${token.document?.id ?? token.id}`;
    if (lookup.has(key)) continue;
    lookup.set(key, { actor: token.actor, token: token.document ?? token });
    options.push({ key, label: `${token.name} [${game.i18n.localize("ECHOES.Combat.targetedTag")}]`, selected: options.length === 0 });
  }
  for (const token of canvas?.tokens?.placeables ?? []) {
    if (!token.actor) continue;
    const key = `tok:${token.document?.id ?? token.id}`;
    if (lookup.has(key)) continue;
    lookup.set(key, { actor: token.actor, token: token.document ?? token });
    options.push({ key, label: token.name, selected: options.length === 0 });
  }
  for (const actor of game.actors ?? []) {
    const key = `act:${actor.id}`;
    if (Array.from(lookup.values()).some((v) => v.actor?.id === actor.id)) continue;
    if (!game.user.isGM && !actor.testUserPermission(game.user, "LIMITED")) continue;
    lookup.set(key, { actor, token: null });
    options.push({ key, label: actor.name, selected: options.length === 0 });
  }

  if (options.length === 0) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.targetNotFound"));
    return null;
  }

  const optsHtml = options
    .map((o) => `<option value="${foundry.utils.escapeHTML(o.key)}" ${o.selected ? "selected" : ""}>${foundry.utils.escapeHTML(o.label)}</option>`)
    .join("");

  const content = `
    <div class="echoes-dialog-form" data-testid="late-target-dialog">
      <label class="echoes-field">
        <span>${game.i18n.localize("ECHOES.Combat.target")}</span>
        <select name="targetKey" data-testid="late-target-select">${optsHtml}</select>
      </label>
      <label class="echoes-checkbox-inline">
        <input type="checkbox" name="armorApplicable" checked />
        <span>${game.i18n.localize("ECHOES.Combat.armorApplicableOption")}</span>
      </label>
    </div>
  `;

  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: game.i18n.localize("ECHOES.V1.assignTargetBtn") },
    position: { width: 400 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: "confirm",
        label: game.i18n.localize("ECHOES.V1.assignTargetConfirm"),
        icon: "fa-solid fa-crosshairs",
        default: true,
        callback: (ev, btn, dlg) => {
          const form = btn.form ?? dlg.element.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          return {
            key: String(fd.get("targetKey") || ""),
            armorApplicable: fd.get("armorApplicable") === "on"
          };
        }
      },
      {
        action: "cancel",
        label: game.i18n.localize("ECHOES.Common.cancel"),
        callback: () => null
      }
    ]
  });

  if (!picked?.key) return null;
  const entry = lookup.get(picked.key);
  if (!entry?.actor) return null;

  return assignTargetToAttackCard(attackMessage, {
    targetActor: entry.actor,
    targetToken: entry.token,
    armorApplicable: picked.armorApplicable
  });
}
