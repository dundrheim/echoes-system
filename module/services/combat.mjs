import { AFFINITY_PLAYTEST, CONSEQUENCE_SLOTS, LEGACY_ARMOR_COVERAGE_TO_TAGS, RULES, SYSTEM_ID } from "../constants.mjs";
import { applyLucidityLoss, getForceLimitPayment, isMentalHealthAuthority, warnIfMentallyCollapsed } from "./mental-health.mjs";
import {
  collectDefensiveAffinities,
  hasUnbreakableGuard,
  resolveAffinityQualitativeFeedback,
  resolveDamageAffinities
} from "./affinities.mjs";
import {
  calculateDefenseBase,
  calculateThresholds,
  consumeTacticalAdvantageAtomic,
  getArmorThresholdBonusValue,
  resolveActorLucidity
} from "./calculations.mjs";
import {
  collectActiveManifestationModifiers,
  getActorHealthPenalty,
  evaluateExtraAttackAvailability,
  resolveActorExtraAttackCapability,
  resolveEffectiveLethality,
  resolveEffectiveShiftCap,
  resolveStackedModifiers
} from "./modifiers.mjs";
import { evaluateRange } from "./ranges.mjs";
import {
  buildCheckFormula,
  evaluateNatural2d10Faces,
  formatSigned,
  getConfiguredRecklessAttackBonus,
  isLegacy2d6ChatMessage
} from "./rolls.mjs";
import { archiveChatRolls, canReadChatRoll, chatRollRerollLocks, createEchoesChatMessage, getCurrentMessageMode, serializeRollsForChatUpdate } from "./chat.mjs";
import { describeDamageTags } from "../ui/lucide-icons.mjs";
import { spendDeterminationPoints } from "./determination.mjs";
import { authorizeQuerySender } from "./query-auth.mjs";
import { selectBestVtOutcome } from "./roll-resolution.mjs";
import { consumeBinaryTacticalAdvantage, hasBinaryTacticalAdvantage } from "./tactical-analysis.mjs";
import {
  applyOffensiveManifestationEffectsToAttackMode,
  getLiveAttackWeapon,
  isAttackNatureSupported,
  resolveSupernaturalAttackSource,
  resolveWeaponAttackMode
} from "./attack-modes.mjs";
import {
  applyLoadedAmmoToAttackSnapshot,
  consumeWeaponAmmo,
  doesAttackModeUseAmmo,
  evaluateWeaponAmmoForAttack,
  resolveActorWeaponAmmoManifestations,
  withWeaponAmmoLock
} from "./ammunition.mjs";
import {
  evaluateCombatMainActionAccess,
  findCombatantForActor,
  getActiveEchoesCombat,
  getCombatantResourceState,
  updateCombatantResources
} from "./tactics.mjs";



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
    const rawDef = targetActor.system?.defenses?.[damageType];
    const parsedDef = (rawDef !== null && rawDef !== undefined && rawDef !== "") ? Number(rawDef) : Number.NaN;
    const base = Number.isFinite(parsedDef) ? Math.trunc(parsedDef) : RULES.defenseBase;
    const items = Array.from(targetActor.items ?? []);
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
 * Resolve o Limiar de Resistência (LR) contextual e o Golpe Debilitante (`2 × LR`) do alvo (Echoes v2.0 §2.1):
 * - Soma maior armadura equipada aplicável ao tipo/cobertura do ataque (se `armorApplicable`) ao LR.
 * - Soma Manifestações `strengthenThresholds` diretamente ao LR.
 * - `debilitating = lr × 2` é SEMPRE derivado automaticamente do LR final (já incluindo armadura e mods).
 */
export function getAttackDefenseOptions(card) {
  const useAffinityRules = card?.useAffinityRules === true;
  return {
    damageType: card?.damageType ?? "physical",
    weaponCategory: card?.weaponCategory ?? "firearm",
    armorApplicable: card?.armorApplicable !== false,
    useAffinityRules,
    // Cards pendentes de armas legadas podem ter gravado a munição inteira sem gravar o modo.
    attackMode: useAffinityRules
      ? card.attackMode ?? (card.ammoSpent ? applyLoadedAmmoToAttackSnapshot(null, card.loadedAmmo) : null)
      : null
  };
}

export function resolveTargetThresholds(
  targetActor,
  {
    damageType = "physical",
    weaponCategory = "firearm",
    armorApplicable = true,
    useAffinityRules = false,
    attackMode = null
  } = {}
) {
  if (!targetActor) return null;

  const items = Array.from(targetActor.items ?? []);
  const classified = useAffinityRules && Boolean(attackMode?.damageTags?.length);
  const entries = useAffinityRules ? collectDefensiveAffinities(targetActor) : [];
  const affinities = resolveDamageAffinities({ entries, damageType, attackMode: useAffinityRules ? attackMode : null });
  const partialImmunity = classified && !affinities.immune
    && attackMode.damageTags.some((tag) => !affinities.remainingDamageTags.has(tag));
  const convertedArmorIds = new Set((classified ? entries : [])
    .filter((entry) => entry.kind === "protection" && entry.origin === "equipment")
    .map((entry) => entry.sourceItemId));
  const armor = armorApplicable
    ? getBestApplicableArmor(
      items.filter((item) => {
        if (item.id && convertedArmorIds.has(item.id)) return false;
        if (Array.isArray(item.system?.defensiveAffinities) && item.system.defensiveAffinities.length > 0) return false;
        const coverage = item.system?.coverage;
        return !partialImmunity || !Array.isArray(coverage) || coverage.length === 0
          || coverage.some((origin) => !LEGACY_ARMOR_COVERAGE_TO_TAGS[origin]
            || LEGACY_ARMOR_COVERAGE_TO_TAGS[origin].some((tag) => affinities.remainingDamageTags.has(tag)));
      }),
      { damageType, weaponCategory }
    )
    : { bonus: 0, sourceName: null };

  const thresholdEffectType = damageType === "mental" ? "thresholdMentalBonus" : "thresholdPhysicalBonus";
  const thrMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: [thresholdEffectType] })
  );
  const lrFloor = classified ? AFFINITY_PLAYTEST.minimumLr : 0;
  const penetration = classified && Array.isArray(attackMode?.penetrationOrigins) ? attackMode.penetrationOrigins : [];
  const armorBonus = affinities.immune || penetration.includes("equipment") ? 0 : armor.bonus;
  const protection = Math.max(affinities.protection, armorBonus);
  const legacySupernaturalBonus = classified && penetration.includes("supernatural") ? 0 : thrMods.total;
  const totalBonus = classified
    ? Math.max(protection, legacySupernaturalBonus) - affinities.vulnerability
    : protection + thrMods.total - affinities.vulnerability;
  const legacyArmorApplies = armorBonus > 0 && armorBonus === protection;

  let baseThresholds;
  let finalLr;
  if (targetActor.type === "npc") {
    const raw = targetActor.system?.thresholds?.[damageType] ?? {};
    const baseLr = Math.max(
      0,
      Math.trunc(Number(raw.lr ?? raw.major ?? raw.moderate ?? RULES.resistanceThresholdBase))
    );
    finalLr = Math.max(lrFloor, baseLr + totalBonus);
    baseThresholds = {
      resistance: null,
      lr: baseLr,
      debilitating: baseLr * RULES.debilitatingMultiplier,
      major: baseLr,
      severe: baseLr + RULES.damageEscalationStep,
      rupture: baseLr * RULES.debilitatingMultiplier,
      light: Math.max(0, baseLr - RULES.damageEscalationStep),
      moderate: baseLr,
      critical: baseLr * RULES.debilitatingMultiplier
    };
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
    finalLr = Math.max(lrFloor, baseThresholds.lr + totalBonus);
  }

  const finalDebilitating = finalLr * RULES.debilitatingMultiplier;
  return {
    ...(useAffinityRules ? {
      immune: affinities.immune,
      extreme: affinities.extreme,
      protectionDelta: protection,
      vulnerabilityDelta: affinities.vulnerability
    } : {}),
    resistance: baseThresholds.resistance ?? null,
    lr: finalLr,
    debilitating: finalDebilitating,
    // Aliases legados de leitura (v1.1 / v0.3)
    major: finalLr,
    severe: finalLr + RULES.damageEscalationStep,
    rupture: finalDebilitating,
    light: Math.max(0, finalLr - RULES.damageEscalationStep),
    moderate: finalLr,
    critical: finalDebilitating,
    base: baseThresholds,
    armorBonus: legacyArmorApplies ? armor.bonus : 0,
    armorSource: legacyArmorApplies ? armor.sourceName : null,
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

export function resolveWeaponBaseLethality(weapon) {
  const raw = weapon?.system?.lethality ?? weapon?.lethality;
  if (raw !== undefined && raw !== null && raw !== "") {
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 0) return Math.trunc(num);
  }
  return RULES.defaultLethality;
}

/**
 * Dobra exclusivamente a quantidade de dados elegíveis em uma fórmula de dano (Echoes v3.0 — M2.3):
 * - Exemplos: `1d6` → `2d6`, `2d8+2` → `4d8+2`, `3d6+3` → `6d6+3`, `2d6+1d8+4` → `4d6+2d8+4`, `d6` → `2d6`.
 * - Preserva faces, modificadores de dado (ex.: `kh1`), bônus fixos e rótulos de sabor `[...]`.
 * - Jamais dobra bônus fixos, Shifts, Letalidade, Atributos ou multiplica o resultado rolado por 2.
 */
export function buildCriticalDamageFormula(damageFormula = "1d6") {
  const baseFormula = String(damageFormula ?? "").trim() || "1d6";
  let doubledDice = false;

  // Preserva integralmente segmentos entre colchetes `[flavor]` do Foundry
  const segments = baseFormula.split(/(\[[^\]]*\])/g);
  const transformed = segments
    .map((segment) => {
      if (segment.startsWith("[") && segment.endsWith("]")) {
        return segment;
      }
      return segment.replace(/(?<![A-Za-z0-9_])(\d*)d(\d+|%)/gi, (_match, rawCount, faces) => {
        const count = rawCount === "" ? 1 : Math.trunc(Number(rawCount));
        if (!Number.isFinite(count) || count < 0) return _match;
        if (count > 0) doubledDice = true;
        return `${count * 2}d${faces}`;
      });
    })
    .join("");

  return {
    baseFormula,
    effectiveFormula: transformed,
    doubledDice
  };
}

/**
 * Resolve a fórmula de dano efetiva de um ataque (convencional ou crítico v3.0).
 * Sempre parte da fórmula base da arma para impedir dupla duplicação em rerrolagens.
 */
export function resolveAttackDamageFormula(damageFormula = "1d6", { isCritical = false } = {}) {
  const baseFormula = String(damageFormula ?? "").trim() || "1d6";
  if (!isCritical) {
    return {
      baseFormula,
      effectiveFormula: baseFormula,
      isCritical: false,
      doubledDice: false
    };
  }
  const crit = buildCriticalDamageFormula(baseFormula);
  return {
    ...crit,
    isCritical: true
  };
}

export function calculateHit({
  attackTotal,
  targetDefense = null,
  lethality = null,
  maxShiftDamageBonus = RULES.defaultLethality,
  isNaturalCrit = false,
  isNaturalFumble = false
} = {}) {
  const effectiveLethality = lethality !== null && lethality !== undefined
    ? Math.max(0, Math.trunc(Number(lethality) || 0))
    : Math.max(0, Math.trunc(Number(maxShiftDamageBonus) || 0));
  const total = Number(attackTotal) || 0;
  const fumble = Boolean(isNaturalFumble);
  const crit = Boolean(isNaturalCrit) && !fumble;

  if (targetDefense === null || targetDefense === undefined) {
    return {
      hasTarget: false,
      hit: fumble ? false : crit ? true : null,
      targetDefense: null,
      shifts: 0,
      shiftDamageBonus: 0,
      effectiveLethality,
      isNaturalCrit: crit,
      isNaturalFumble: fumble,
      autoHitBelowDefense: false,
      autoMissAboveDefense: false
    };
  }

  const def = Number(targetDefense);
  // M2.2: 19–20 acerta automaticamente (com 0 Shifts se total < Defesa); 2–3 erra automaticamente mesmo se total >= Defesa.
  const hit = fumble ? false : crit ? true : total >= def;
  const shifts = hit ? Math.max(0, total - def) : 0;
  const shiftDamageBonus = hit ? Math.min(shifts, effectiveLethality) : 0;

  return {
    hasTarget: true,
    hit,
    targetDefense: def,
    shifts,
    shiftDamageBonus,
    effectiveLethality,
    isNaturalCrit: crit,
    isNaturalFumble: fumble,
    autoHitBelowDefense: Boolean(crit && total < def),
    autoMissAboveDefense: Boolean(fumble && total >= def)
  };
}

/** Cards antigos só têm "surprise", sem a declaração de dano crítico. */
export function damageCriticalOrigins({ isNaturalCrit, surpriseCritical, manualCritical, hitInfo } = {}) {
  return [
    isNaturalCrit && "natural",
    surpriseCritical && hitInfo?.hit === true && "surprise",
    manualCritical && "manual"
  ].filter(Boolean);
}

/**
 * Calcula dano total conforme Echoes v1.0 (sem Atributo no dano; sem Armadura no dano; sem Surpresa no dano):
 * - NENHUM Atributo é somado diretamente ao dano.
 * - Armadura JAMAIS é subtraída do dano.
 * - Shifts limitados a `maxShiftDamageBonus` (padrão +3).
 * - Crítico natural (19–20) em ataque acertado dobra apenas os dados elegíveis de dano.
 */
export function calculateDamage({
  weaponRollTotal = 0,
  flatDamageBonus = 0,
  shifts = 0,
  lethality = null,
  maxShiftDamageBonus = RULES.defaultLethality,
  manifestationDamageBonus = 0,
  situationalDamageBonus = 0,
  critBonusTotal = 0
} = {}) {
  const effectiveLethality = lethality !== null && lethality !== undefined
    ? Math.max(0, Math.trunc(Number(lethality) || 0))
    : Math.max(0, Math.trunc(Number(maxShiftDamageBonus) || 0));
  const diceTotal = Number(weaponRollTotal) || 0;
  const flatBonus = Number(flatDamageBonus) || 0;
  const realShifts = Math.max(0, Math.trunc(Number(shifts) || 0));
  const shiftBonus = Math.min(realShifts, effectiveLethality);
  const manBonus = Number(manifestationDamageBonus) || 0;
  const sitBonus = Number(situationalDamageBonus) || 0;
  const critBonus = Math.max(0, Number(critBonusTotal) || 0);

  const total = Math.max(
    0,
    diceTotal + flatBonus + shiftBonus + manBonus + sitBonus + critBonus
  );

  return {
    total,
    weaponRollTotal: diceTotal,
    attributeBonus: 0,
    flatDamageBonus: flatBonus,
    shiftBonus,
    surpriseBonus: 0, // Compatibilidade com cards antigos.
    manifestationDamageBonus: manBonus,
    situationalDamageBonus: sitBonus,
    critBonusTotal: critBonus,
    shifts: realShifts,
    effectiveLethality
  };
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
 * Função pura centralizada de resolução de impacto v2.0 (DRY — Spec §2.2, §2.3 e §3.1):
 * - Erro (`hit === false`): 0 PV; Guarda Aberta retorna para Alta.
 * - Dano < LR:
 *   * Guarda Alta -> 0 PV, Guarda passa para Aberta.
 *   * Guarda Aberta -> 1 PV garantido, Guarda retorna para Alta.
 * - LR <= Dano < 2×LR:
 *   * `pvPerdidos = 1 + Math.floor((dano - LR) / 3)`; Guarda Aberta retorna para Alta.
 * - Dano >= 2×LR (Golpe Debilitante):
 *   * Padrão: Downed imediato independentemente dos PV; Guarda Aberta retorna para Alta.
 *   * Com `resilienciaSobrenatural`: NÃO fica Downed instantaneamente; sofre `1 + Math.floor((dano - LR) / 3)` PV
 *     (Downed apenas se PV chegarem a 0), mantendo gatilhos de Sequela e Cicatriz Permanente.
 * - Gatilhos:
 *   * `disparaSequela`: `pvPerdidos >= 3 || golpeDebilitante || causaDowned`
 *   * `disparaCicatriz`: `golpeDebilitante || causaDowned` (avaliação única sem duplicação)
 */
export function resolveDamageImpact({
  dano = null,
  damage = null,
  lr = RULES.resistanceThresholdBase,
  guardaAlta = null,
  guardHigh = true,
  ignoreGuard = false,
  resilienciaSobrenatural = null,
  supernaturalResilience = false,
  hit = true,
  currentHp = null,
  immune = false,
  extreme = false,
  unbreakableGuard = false,
  tierOverride = null,
  pvLossOverride = null
} = {}) {
  const dmg = Math.max(0, Math.trunc(Number(dano ?? damage ?? 0) || 0));
  const safeLr = Math.max(0, Math.trunc(Number(lr) || 0));
  const debilitatingThreshold = safeLr * RULES.debilitatingMultiplier;
  const guardBefore = guardaAlta !== null && guardaAlta !== undefined ? Boolean(guardaAlta) : guardHigh !== false;
  const hasResilience = resilienciaSobrenatural !== null && resilienciaSobrenatural !== undefined
    ? Boolean(resilienciaSobrenatural)
    : Boolean(supernaturalResilience);
  const hasHpContext = currentHp !== null && currentHp !== undefined && Number.isFinite(Number(currentHp));
  const hpBefore = hasHpContext ? Math.max(0, Math.trunc(Number(currentHp))) : null;

  let pvPerdidos = 0;
  let golpeDebilitante = false;
  let causaDowned = false;
  let abaixoDoLimiar = false;
  let proximaGuarda = guardBefore;
  let guardOpens = false;
  let guardRestores = false;
  let guardGuaranteedHit = false;
  let tier = "belowLr";

  if (!hit) {
    tier = "miss";
  } else if (immune) {
    tier = "immune";
  } else if (tierOverride === "belowLr" || (!tierOverride && dmg < safeLr)) {
    abaixoDoLimiar = true;
    tier = "belowLr";
    if (extreme || (!ignoreGuard && !guardBefore)) pvPerdidos = 1;
    if (!ignoreGuard && !guardBefore) {
      proximaGuarda = true;
      guardRestores = true;
      guardGuaranteedHit = true;
    } else if (!ignoreGuard && !unbreakableGuard && pvPerdidos === 0) {
      proximaGuarda = false;
      guardOpens = true;
    }
  } else if (tierOverride === "normal" || (!tierOverride && dmg < debilitatingThreshold)) {
    tier = "normal";
    pvPerdidos = Math.max(1, 1 + Math.floor((dmg - safeLr) / RULES.damageEscalationStep));
    if (!ignoreGuard && !guardBefore) {
      proximaGuarda = true;
      guardRestores = true;
    }
  } else {
    tier = "debilitating";
    golpeDebilitante = true;
    if (!ignoreGuard && !guardBefore) {
      proximaGuarda = true;
      guardRestores = true;
    }
    if (hasResilience) {
      pvPerdidos = Math.max(1, 1 + Math.floor((dmg - safeLr) / RULES.damageEscalationStep));
      causaDowned = hasHpContext ? Math.max(0, hpBefore - pvPerdidos) <= 0 : false;
    } else {
      pvPerdidos = hasHpContext ? hpBefore : 1 + Math.floor((dmg - safeLr) / RULES.damageEscalationStep);
      causaDowned = true;
    }
  }

  if (hit && !immune && (pvPerdidos > 0 || (tier === "normal" && pvLossOverride !== null))
    && (!golpeDebilitante || hasResilience) && Number.isSafeInteger(pvLossOverride)) {
    pvPerdidos = Math.max(extreme ? 1 : 0, pvLossOverride);
    causaDowned = false;
  }

  if (!causaDowned && hasHpContext && pvPerdidos > 0 && Math.max(0, hpBefore - pvPerdidos) <= 0) {
    causaDowned = true;
  }

  const hpAfter = hasHpContext
    ? (causaDowned && !hasResilience && golpeDebilitante ? 0 : Math.max(0, hpBefore - pvPerdidos))
    : null;
  const disparaSequela = Boolean(
    hit && (pvPerdidos >= RULES.sequelaPvThreshold || golpeDebilitante || causaDowned)
  );
  const disparaCicatriz = Boolean(hit && (golpeDebilitante || causaDowned));

  return {
    // Campos canônicos em português (Spec §3.1)
    pvPerdidos,
    golpeDebilitante,
    causaDowned,
    disparaSequela,
    disparaCicatriz,
    proximaGuarda,
    abaixoDoLimiar,
    // Campos e aliases em inglês para interoperabilidade interna
    tier,
    damage: dmg,
    lr: safeLr,
    debilitatingThreshold,
    pvLost: pvPerdidos,
    debilitatingBlow: golpeDebilitante,
    causesDowned: causaDowned,
    triggersSequela: disparaSequela,
    triggersPermanentScar: disparaCicatriz,
    guardBefore,
    nextGuardHigh: proximaGuarda,
    belowLr: abaixoDoLimiar,
    guardOpens,
    guardRestores,
    guardGuaranteedHit,
    supernaturalResilience: hasResilience,
    hpAfter
  };
}

/**
 * Avalia se um ataque que ERROU pode restaurar a Guarda do alvo de Aberta para Alta (Echoes v2.0.1 §2.5).
 * - Ataque acertado ou alvo já com Guarda Alta (ou ignorando Guarda): `podeRestaurarGuarda = false`.
 * - Ataque errado contra alvo com Guarda Aberta: `podeRestaurarGuarda = true`, `proximaGuarda = true`.
 */
export function evaluateMissGuardRestoration({
  hit = false,
  targetGuardHigh = true,
  ignoreGuard = false
} = {}) {
  void hit;
  void ignoreGuard;
  return {
    podeRestaurarGuarda: false,
    proximaGuarda: Boolean(targetGuardHigh)
  };
}

/**
 * Classifica o dano em faixas v2.0 (`belowLr` | `normal` | `debilitating`) a partir do LR.
 */
export function classifyDamageTier(damageTotal, thresholds) {
  const dmg = Number(damageTotal) || 0;
  const lr = Number(thresholds?.lr ?? thresholds?.major ?? thresholds?.moderate ?? RULES.resistanceThresholdBase);
  const debilitating = Number(thresholds?.debilitating ?? (lr * RULES.debilitatingMultiplier));
  if (dmg >= debilitating) return "debilitating";
  if (dmg >= lr) return "normal";
  return "belowLr";
}

/**
 * Gera a prévia contextual v2.0 de dano no alvo (LR único, degrau de 3, Guarda Alta,
 * Golpe Debilitante `2×LR`, Resiliência Sobrenatural, Sequela >= 3 PV e Downed).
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
    ...opts,
    damageType,
    weaponCategory,
    armorApplicable
  });

  const ignoreGuard = Boolean(targetActor.system?.guard?.ignoreGuard);
  const guardHighBefore = targetActor.system?.guard?.high !== false;
  const supernaturalResilience = Boolean(
    targetActor.type === "npc" && targetActor.system?.npc?.supernaturalResilience
  );
  const defaultHp = targetActor.type === "npc" ? RULES.npcHpBaseDefault : RULES.hpBaseDefault;
  const currentHp = Number(targetActor.system?.derived?.hp?.value ?? targetActor.system?.hp?.value ?? defaultHp);

  const impact = resolveDamageImpact({
    damage: damageTotal,
    lr: thresholds.lr,
    guardHigh: guardHighBefore,
    ignoreGuard,
    supernaturalResilience,
    hit: true,
    currentHp,
    immune: thresholds.immune,
    extreme: thresholds.extreme,
    unbreakableGuard: opts.useAffinityRules && hasUnbreakableGuard(targetActor),
    tierOverride: opts.tierOverride,
    pvLossOverride: opts.pvLossOverride
  });

  const blockedReason = opts.useAffinityRules && damageType === "mental" && impact.tier !== "immune"
    ? impact.golpeDebilitante ? "mentalDebilitating" : impact.causaDowned ? "mentalZero" : null
    : null;
  const effectiveTier = blockedReason ? "mentalPending" : impact.tier === "immune" ? "immune" : impact.golpeDebilitante
    ? "debilitating"
    : impact.abaixoDoLimiar
      ? (impact.guardOpens ? "guardOpened" : impact.pvPerdidos > 0 ? "normal" : "belowLr")
      : "normal";

  const isExtra = targetActor.type === "npc" && targetActor.system?.npc?.category === "extra";
  return {
    ...(blockedReason ? { blockedReason } : {}),
    rulesVersion: "2.0",
    tier: impact.tier,
    effectiveTier,
    severity: impact.golpeDebilitante ? "debilitating" : impact.pvPerdidos > 0 ? "normal" : null,
    lr: thresholds.lr,
    debilitatingThreshold: thresholds.debilitating,
    isDebilitating: impact.golpeDebilitante,
    isRupture: impact.golpeDebilitante,
    isCritical: impact.golpeDebilitante,
    isSevere: impact.disparaSequela && !impact.golpeDebilitante,
    isMajor: impact.pvPerdidos > 0 && !impact.golpeDebilitante,
    isBelowLr: impact.abaixoDoLimiar,
    isBelowMajor: impact.abaixoDoLimiar,
    supernaturalResilience,
    unbreakableGuard: Boolean(opts.useAffinityRules && hasUnbreakableGuard(targetActor)),
    guardHighBefore,
    guardOpens: impact.guardOpens,
    guardRestores: impact.guardRestores,
    guardGuaranteedMajor: impact.guardGuaranteedHit,
    guardGuaranteedHit: impact.guardGuaranteedHit,
    pvLossPreview: impact.pvPerdidos,
    hpAfterPreview: impact.hpAfter ?? Math.max(0, currentHp - impact.pvPerdidos),
    createsSequela: impact.disparaSequela,
    triggersSequela: impact.disparaSequela,
    triggersPermanentScar: impact.disparaCicatriz,
    thresholds,
    impact,
    isExtra,
    extraResistance: null,
    incapacitatesExtra: Boolean(isExtra && impact.causaDowned),
    triggersImmediateDowned: impact.causaDowned,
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
 * Resolve o Bônus de Ataque individual configurado na arma (inteiro positivo, negativo ou zero; padrão 0).
 * Armas existentes sem o campo ou com `null` assumem `0`. Afeta exclusivamente a rolagem de acerto.
 */
export function resolveWeaponAttackBonus(weapon) {
  const raw = weapon?.system?.attackBonus ?? weapon?.attackBonus;
  if (raw === null || raw === undefined || raw === "") return 0;
  const num = Number(raw);
  return Number.isFinite(num) ? Math.trunc(num) : 0;
}

/**
 * Coleta Manifestações ativas elegíveis para o ataque da arma (`Amplificar Teste` / `attackBonus` legado),
 * reutilizando integralmente `collectActiveManifestationModifiers` (sem pipeline paralelo).
 */
export function collectWeaponAttackManifestations(actor, weapon) {
  if (!actor || !weapon || actor.type === "npc") return [];
  const sys = weapon.system ?? {};
  const items = Array.from(actor.items ?? []);
  return collectActiveManifestationModifiers(items, {
    effectTypes: ["attackBonus", "testBonus"],
    attributeId: sys.attributeId || null,
    skillId: sys.skillId || null
  });
}

/**
 * Resolve os modificadores de Manifestações aplicáveis ao ataque da arma respeitando seleção por checkbox,
 * deduplicação por `sourceId` (evita dupla aplicação automática + manual) e regras de não acúmulo.
 */
export function resolveWeaponAttackManifestationModifiers(
  actor,
  weapon,
  { selectedManifestationIds = null } = {}
) {
  const eligible = collectWeaponAttackManifestations(actor, weapon);
  if (eligible.length === 0) {
    return { eligible: [], selected: [], total: 0, applied: [], suppressed: [] };
  }

  let chosen;
  if (selectedManifestationIds !== null && selectedManifestationIds !== undefined) {
    const idSet = new Set(
      Array.isArray(selectedManifestationIds)
        ? selectedManifestationIds.map(String)
        : Array.from(selectedManifestationIds).map(String)
    );
    const seen = new Set();
    chosen = eligible.filter((mod) => {
      const sid = String(mod.sourceId);
      if (!idSet.has(sid) || seen.has(sid)) return false;
      seen.add(sid);
      return true;
    });
  } else {
    const seen = new Set();
    chosen = eligible.filter((mod) => {
      const sid = String(mod.sourceId);
      if (seen.has(sid)) return false;
      seen.add(sid);
      return true;
    });
  }

  const resolved = resolveStackedModifiers(chosen);
  return {
    eligible,
    selected: chosen,
    ...resolved
  };
}

/**
 * Calcula prévia do bônus de ataque e fórmula de dano de uma arma pertencente a um ator (v0.3.0).
 * - PC: ataque = Atributo + Skill + Bônus de Ataque da Arma (suporta valores excepcionais do GM).
 * - NPC: ataque = `weapon.system.attackBonus` (jamais soma Atributo/Skill duas vezes).
 * - Dano: `damageFormula + flatDamageBonus` (JAMAIS soma Atributo nem Bônus de Ataque; evita duplicar `+N`).
 */
export function computeWeaponPreview(actor, weapon, { applyConsequencePenalty = false } = {}) {
  const sys = weapon?.system ?? {};
  const isNpc = actor?.type === "npc";
  const weaponAttackBonus = resolveWeaponAttackBonus(weapon);
  const healthPenalty = getActorHealthPenalty(actor, {
    attributeId: isNpc ? null : sys.attributeId,
    includeContextual: applyConsequencePenalty
  }).penalty;

  let attackBonus = weaponAttackBonus;
  if (isNpc) {
    attackBonus = weaponAttackBonus;
  } else if (actor?.type === "character") {
    const attrVal = Number(actor.system?.attributes?.[sys.attributeId] ?? 0) || 0;
    const skillVal = Number(actor.system?.skills?.[sys.skillId] ?? 0) || 0;
    attackBonus = attrVal + skillVal + weaponAttackBonus;
  }

  const dice = (sys.damageFormula || "1d6").trim();
  const flatBonus = Number(sys.flatDamageBonus) || 0;

  // Evita exibir "+ 2 + 2" caso o usuário tenha digitado manualmente "+2" na própria string de fórmula
  const formulaHasExplicitModifier = /[+-]\s*\d+\s*$/.test(dice);
  const effectiveFlat = formulaHasExplicitModifier ? 0 : flatBonus;
  const damagePreview = effectiveFlat === 0
    ? dice
    : `${dice} ${effectiveFlat > 0 ? `+ ${effectiveFlat}` : `- ${Math.abs(effectiveFlat)}`}`;

  const baseLethality = resolveWeaponBaseLethality(weapon);
  const actorItems = actor?.items ? Array.from(actor.items) : [];
  const lethalityInfo = !isNpc && actorItems.length > 0
    ? resolveEffectiveLethality(actorItems, {
        baseLethality,
        damageType: sys.damageType || "physical",
        weaponCategory: sys.category || "melee",
        skillId: sys.skillId || null,
        giftId: sys.giftId ?? null
      })
    : { baseLethality, bonus: 0, effectiveLethality: baseLethality };

  return {
    weaponAttackBonus,
    attackBonus,
    healthPenalty,
    attackFormula: buildCheckFormula([attackBonus, healthPenalty]),
    offensiveAttributeValue: 0,
    usesAttributeInDamage: false,
    firearmSize: resolveFirearmSize(weapon),
    damageDice: dice,
    damageFlat: effectiveFlat,
    damagePreview,
    lethality: baseLethality,
    lethalityBonus: lethalityInfo.bonus,
    effectiveLethality: lethalityInfo.effectiveLethality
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

const extraAttackLocks = new Set();
const mainActionLocks = new Set();

function resolveAttackForRoll(actor, weapon, selection) {
  const liveWeapon = getLiveAttackWeapon(actor, weapon);
  const supAuth = resolveSupernaturalAttackSource(actor, liveWeapon);
  if (!supAuth.authorized) {
    const errKey = supAuth.reason
      ? `ECHOES.SupernaturalAttack.errors.${supAuth.reason}`
      : "ECHOES.AttackModes.unavailable";
    ui?.notifications?.warn?.(game.i18n.localize(errKey));
    return null;
  }
  const authorizedWeapon = supAuth.weapon;
  const resolved = resolveWeaponAttackMode(authorizedWeapon, selection);
  if (resolved) {
    if (doesAttackModeUseAmmo(authorizedWeapon, resolved.snapshot)) {
      resolved.snapshot = applyLoadedAmmoToAttackSnapshot(resolved.snapshot, authorizedWeapon.system.ammo?.loadedSnapshot);
    }
    resolved.snapshot = applyOffensiveManifestationEffectsToAttackMode(actor, resolved.weapon, resolved.snapshot);
    const formula = resolved.weapon.system.damageFormula;
    if (!resolved.snapshot || (typeof formula === "string" && foundry.dice.Roll.validate(formula))) {
      return { ...resolved, liveWeapon: authorizedWeapon };
    }
  }
  ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.invalid"));
  return null;
}

/** Valida o modo e resolve alcance, acerto, dano e card pelo fluxo compartilhado. */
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
    gmActionOverride = false,
    flankBonus = 0,
    situationalAttackBonus = 0,
    situationalDamageBonus = 0,
    applyConsequencePenalty = false,
    useTacticalAdvantage = false,
    selectedManifestationIds = null,
    attackSelection = null,
    rollDamageOnNoTarget = false,
    messageMode = null,
    rollMode = null
  } = {}
) {
  if (!actor || !weapon) {
    throw new Error("rollWeaponAttack requer Actor e Item weapon válidos.");
  }

  if (warnIfMentallyCollapsed(actor)) return null;
  const resolvedAttack = resolveAttackForRoll(actor, weapon, attackSelection);
  if (!resolvedAttack) return null;
  const liveWeapon = resolvedAttack.liveWeapon;
  weapon = resolvedAttack.weapon;
  const attackMode = resolvedAttack.snapshot;
  const ammoManifestations = resolveActorWeaponAmmoManifestations(actor, liveWeapon);
  const preAmmoEval = evaluateWeaponAmmoForAttack(liveWeapon, {
    mode: attackMode,
    attackContext,
    capBonus: ammoManifestations.capBonus
  });
  if (!preAmmoEval.canAttack) {
    ui.notifications.warn(game.i18n.localize("ECHOES.Ammo.errors.outOfAmmo"));
    return null;
  }
  const defenseOptions = {
    damageType: weapon.system.damageType,
    weaponCategory: weapon.system.category,
    armorApplicable,
    useAffinityRules: true,
    attackMode
  };
  targetActor = targetActor ?? targetToken?.actor ?? null;

  const actorLockKey = actor.uuid || actor.id;
  if (extraAttack) {
    if (extraAttackLocks.has(actorLockKey)) {
      return null;
    }
    extraAttackLocks.add(actorLockKey);
  }

  const isRegularMainAttack = attackContext === "mainAttack" && !extraAttack;
  if (isRegularMainAttack) {
    if (mainActionLocks.has(actorLockKey)) {
      return null;
    }
    mainActionLocks.add(actorLockKey);
  }

  try {
  const executeAttackBody = async () => {
  if (preAmmoEval.usesAmmo) {
    const liveAmmoCheck = evaluateWeaponAmmoForAttack(liveWeapon, {
      mode: attackMode,
      attackContext,
      capBonus: ammoManifestations.capBonus
    });
    if (!liveAmmoCheck.canAttack) {
      ui.notifications.warn(game.i18n.localize("ECHOES.Ammo.errors.outOfAmmo"));
      return null;
    }
  }
  // Etapa 1 / M3 — Validação autoritativa de Ataque Adicional (concorrência, 1/turno, habilitador, teto 4, sem AoO/Reação/Duelo/Área)
  let extraAttackPenalty = 0;
  let extraAttackApplied = false;
  let eaCombatant = null;
  let eaInCombat = false;
  let eaState = actor.system?.combatResources ?? {};
  const allowMonsterOverride = Boolean(gmExtraAttackOverride && game.user?.isGM && actor.type === "npc");
  if (extraAttack) {
    const activeCombat = getActiveEchoesCombat();
    eaCombatant = activeCombat?.started ? findCombatantForActor(activeCombat, actor) : null;
    eaInCombat = Boolean(activeCombat?.started && eaCombatant);
    eaState = eaCombatant ? getCombatantResourceState(eaCombatant) : (actor.system?.combatResources ?? {});
    const eaIsOwnTurn = !eaInCombat || !activeCombat.combatant || activeCombat.combatant.id === eaCombatant.id;

    const capability = resolveActorExtraAttackCapability(actor.items);
    const eaEval = evaluateExtraAttackAvailability({
      capability,
      state: eaState,
      context: attackContext,
      isMonsterGmOverride: allowMonsterOverride,
      inCombat: eaInCombat,
      isOwnTurn: eaIsOwnTurn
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

  let mainActionAccess = null;
  if (isRegularMainAttack) {
    mainActionAccess = evaluateCombatMainActionAccess(actor, { gmActionOverride });
    if (!mainActionAccess.allowed) {
      ui.notifications.warn(game.i18n.localize(`ECHOES.PhaseF.errors.${mainActionAccess.reason}`));
      return null;
    }
  }

  const isNpc = actor.type === "npc";
  const preview = computeWeaponPreview(actor, weapon, { applyConsequencePenalty });
  const weaponAttackBonus = preview.weaponAttackBonus;
  const engagedPenalty = getEngagedFirearmPenalty(weapon, { engaged: Boolean(engaged) });

  // Modificadores ativos de Manifestações (apenas PC por padrão; NPC usa bônus prontos)
  // Quando selectedManifestationIds é informado (checkboxes do diálogo), aplica SOMENTE os selecionados sem duplicação.
  const items = Array.from(actor.items ?? []);
  const attackMods = isNpc
    ? { total: 0, applied: [], suppressed: [] }
    : resolveWeaponAttackManifestationModifiers(actor, weapon, { selectedManifestationIds });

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

  const surpriseCritical = Boolean(surprise && targetActor);

  const tacticalAdvantageBonus = 0;

  const attackTerms = isNpc
    ? [preview.attackBonus, rangeEval.penalty, engagedPenalty, extraAttackPenalty, clampedFlank, recklessRes.attackBonus, sitAtk]
    : [
        Number(actor.system.attributes[sys.attributeId] ?? 0),
        Number(actor.system.skills[sys.skillId] ?? 0),
        weaponAttackBonus,
        rangeEval.penalty,
        engagedPenalty,
        extraAttackPenalty,
        clampedFlank,
        recklessRes.attackBonus,
        attackMods.total,
        tacticalAdvantageBonus,
        sitAtk
      ];

  const attackFormula = buildCheckFormula([...attackTerms, preview.healthPenalty]);
  const attackRoll = new foundry.dice.Roll(attackFormula);
  await attackRoll.evaluate();
  const attackFaces = extractDieFaces(attackRoll);

  if (mainActionAccess?.inCombat && mainActionAccess.consumesAction && mainActionAccess.combatant && mainActionAccess.nextResources) {
    const nextWithEligible = {
      ...mainActionAccess.nextResources,
      eligibleAttackId: mainActionAccess.nextResources.eligibleAttackId || weapon.id || "mainAttack"
    };
    await updateCombatantResources(mainActionAccess.combatant, nextWithEligible);
  } else if (extraAttackApplied && !allowMonsterOverride && eaInCombat && eaCombatant) {
    await updateCombatantResources(eaCombatant, {
      ...eaState,
      extraAttackUsedThisTurn: true
    });
  }

  let ammoConsumedInfo = {
    spent: false,
    previousCurrent: preAmmoEval.current,
    nextCurrent: preAmmoEval.current,
    max: preAmmoEval.max,
    loadedSnapshot: preAmmoEval.loadedSnapshot
  };
  if (preAmmoEval.usesAmmo) {
    ammoConsumedInfo = await consumeWeaponAmmo(actor, liveWeapon, {
      mode: attackMode,
      capBonus: ammoManifestations.capBonus,
      alreadyLocked: true
    });
  }

  // Persiste estado consumido SOMENTE após a rolagem real ter sido executada (cancelar nunca consome recursos!)
  const actorPostRollUpdate = {};
  if (recklessRes.applied) {
    actorPostRollUpdate["system.guard.high"] = false;
  }
  // v2.0.2 (D2): Ataque Adicional não consome nem bloqueia usos por turno/cena na ficha.
  if (Object.keys(actorPostRollUpdate).length > 0 && (game.user.isGM || actor.isOwner)) {
    await actor.update(actorPostRollUpdate);
  }

  // Avaliação de Crítico Natural (19–20) e Falha Crítica (2–3) estritamente sobre os 2d10 naturais do ataque (M2.2)
  const natEval = evaluateNatural2d10Faces(attackFaces);

  // Defesa do alvo (13 + REF/ESP, SEM armadura) e Letalidade efetiva individual da arma/ataque
  const baseLethality = resolveWeaponBaseLethality(weapon);
  const lethalityInfo = resolveEffectiveLethality(items, {
    baseLethality,
    damageType: sys.damageType,
    weaponCategory: sys.category,
    skillId: sys.skillId,
    giftId: sys.giftId ?? null
  });
  const effectiveLethality = lethalityInfo.effectiveLethality;
  const lethalityBonus = lethalityInfo.bonus;
  const lethalityModsApplied = lethalityInfo.applied;
  const maxShiftBonus = effectiveLethality;
  const baseShiftCap = baseLethality;
  const shiftCapBonus = lethalityBonus;
  const shiftCapModsApplied = lethalityModsApplied;
  const targetDefenseInfo = targetActor
    ? resolveTargetDefense(targetActor, {
        damageType: sys.damageType,
        defenseOverride
      })
    : null;

  const targetThresholdsInfo = targetActor
    ? resolveTargetThresholds(targetActor, defenseOptions)
    : null;

  const hitInfo = calculateHit({
    attackTotal: attackRoll.total,
    targetDefense: targetDefenseInfo?.total ?? null,
    maxShiftDamageBonus: maxShiftBonus,
    isNaturalCrit: natEval.isNaturalCrit,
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
    if (weaponAttackBonus !== 0) {
      attackBreakdown.push({
        label: game.i18n.localize("ECHOES.Items.weaponAttackBonus"),
        signed: formatSigned(weaponAttackBonus),
        ...(weaponAttackBonus < 0 ? { isPenalty: true } : {})
      });
    }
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
  if (tacticalAdvantageBonus > 0) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.TacticalAnalysis.advantageLabel"),
      signed: formatSigned(tacticalAdvantageBonus),
      isGift: true
    });
  }
  if (preview.healthPenalty) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Health.label"),
      signed: formatSigned(preview.healthPenalty),
      isPenalty: true
    });
  }
  if (sitAtk !== 0) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Rolls.situationalBonus"),
      signed: formatSigned(sitAtk)
    });
  }

  // Rola dano se acertou (2–3 nunca rola dano; 19–20 acerta automaticamente e dobra apenas os dados elegíveis de dano — M2.3)
  const baseDamageFormula = (sys.damageFormula || "1d6").trim();
  let rolledDamageFormula = baseDamageFormula;
  let isCriticalDamage = false;
  let damageRoll = null;
  const critDamageRoll = null;
  let damageFaces = [];
  const critDamageFaces = [];
  const critDamageTotal = 0;
  let damageCalc = null;
  let damageBreakdown = [];
  let consequencePreview = null;

  const shouldRollDamage = !natEval.isNaturalFumble && (hitInfo.hit === true || (!hitInfo.hasTarget && rollDamageOnNoTarget));
  if (shouldRollDamage) {
    const dmgFormulaInfo = resolveAttackDamageFormula(baseDamageFormula, {
      isCritical: damageCriticalOrigins({ ...natEval, surpriseCritical, hitInfo }).length > 0
    });
    rolledDamageFormula = dmgFormulaInfo.effectiveFormula;
    isCriticalDamage = Boolean(dmgFormulaInfo.doubledDice);

    damageRoll = new foundry.dice.Roll(rolledDamageFormula);
    await damageRoll.evaluate();
    damageFaces = extractDieFaces(damageRoll);

    damageCalc = calculateDamage({
      weaponRollTotal: damageRoll.total,
      flatDamageBonus: preview.damageFlat,
      shifts: hitInfo.shifts,
      maxShiftDamageBonus: maxShiftBonus,
      manifestationDamageBonus: damageMods.total,
      situationalDamageBonus: sitDmg,
      critBonusTotal: 0
    });

    damageBreakdown.push({
      label: isCriticalDamage
        ? `${game.i18n.localize("ECHOES.Combat.weaponDice")} (${rolledDamageFormula} · ${game.i18n.localize("ECHOES.V3.critDiceDoubledShort")})`
        : `${game.i18n.localize("ECHOES.Combat.weaponDice")} (${rolledDamageFormula})`,
      signed: `${damageCalc.weaponRollTotal}`,
      ...(isCriticalDamage ? { isGift: true } : {})
    });
    if (damageCalc.flatDamageBonus !== 0) {
      damageBreakdown.push({
        label: game.i18n.localize("ECHOES.Items.flatDamageBonus"),
        signed: formatSigned(damageCalc.flatDamageBonus)
      });
    }
    if (damageCalc.shiftBonus > 0) {
      const lethalityLabel = game.i18n.localize("ECHOES.V2.lethalityLabel");
      const ampLabel = game.i18n.localize("ECHOES.Effects.Items.amplifyLethality.label");
      const shiftLabel = lethalityBonus > 0
        ? `${game.i18n.localize("ECHOES.Rolls.shifts")} (${hitInfo.shifts} reais · ${lethalityLabel} ${effectiveLethality} · ${ampLabel} +${lethalityBonus})`
        : `${game.i18n.localize("ECHOES.Rolls.shifts")} (${hitInfo.shifts} reais · ${lethalityLabel} ${effectiveLethality})`;
      damageBreakdown.push({
        label: shiftLabel,
        signed: formatSigned(damageCalc.shiftBonus),
        isGift: lethalityBonus > 0 && damageCalc.shiftBonus > baseLethality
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
      consequencePreview = evaluateTargetConsequencePreview(targetActor, damageCalc.total, defenseOptions);
    }
  }

  // Privacidade: não vazar Defesa/Limiares exatos de NPC secreto para jogadores sem permissão OBSERVER
  const canRevealTargetStats = targetActor
    ? (game.user.isGM || targetActor.testUserPermission(game.user, "OBSERVER"))
    : false;

  const targetName = targetToken?.name ?? targetActor?.name ?? null;
  const targetGuardOpenOnMiss = Boolean(
    targetActor
    && hitInfo.hasTarget
    && evaluateMissGuardRestoration({
      hit: hitInfo.hit !== false,
      targetGuardHigh: targetActor.system?.guard?.high !== false,
      ignoreGuard: Boolean(targetActor.system?.guard?.ignoreGuard)
    }).podeRestaurarGuarda
  );
  const effectivePreviewTier = consequencePreview?.effectiveTier ?? (targetGuardOpenOnMiss ? "miss" : null);
  const consequenceLabel = effectivePreviewTier
    ? game.i18n.localize(`ECHOES.V1.tiers.${effectivePreviewTier}`)
    : null;
  const targetStateSnapshot = targetActor
    ? buildTargetStateSnapshot(targetActor, defenseOptions)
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
        attackMode,
        useAffinityRules: true,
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
    attackMode,
    useAffinityRules: true,
    forceLimit: resolveActorLucidity(actor) != null,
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
    baseLethality,
    lethalityBonus,
    effectiveLethality,
    lethalityModsApplied: lethalityModsApplied.map((m) => ({ label: m.label, value: m.value })),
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
    surprise: surpriseCritical,
    surpriseCritical,
    isExtraAttack: Boolean(extraAttackApplied),
    extraAttackPenalty,
    recklessApplied: recklessRes.applied,
    recklessBonus: recklessRes.attackBonus,
    tacticalAdvantageBonus,
    isNaturalCrit: natEval.isNaturalCrit,
    isNaturalFumble: natEval.isNaturalFumble,
    naturalSum: natEval.naturalSum,
    naturalCritMissed: false,
    autoHitBelowDefense: Boolean(hitInfo.autoHitBelowDefense),
    critBonusFormula: null,
    critDamageFaces,
    critDamageTotal,
    isCriticalDamage,
    resolutionEngine: RULES.resolutionDice,
    damageState,
    hasDamage: Boolean(damageCalc),
    isUntargetedDeferred,
    canRollDeferredDamage: Boolean(!damageCalc && !natEval.isNaturalFumble && (!hitInfo.hasTarget || hitInfo.hit === true)),
    damageFormula: rolledDamageFormula,
    damageFaces,
    damageCalc,
    damageBreakdown,
    consequencePreview,
    consequenceLabel,
    resolvedSummary,
    canApplyConsequence,
    targetGuardOpenOnMiss,
    ammoSpent: Boolean(ammoConsumedInfo?.spent),
    ammoRemaining: ammoConsumedInfo?.spent ? ammoConsumedInfo.nextCurrent : null,
    ammoMax: ammoConsumedInfo?.spent ? ammoConsumedInfo.max : null,
    loadedAmmo: ammoConsumedInfo?.spent ? (attackMode?.loadedAmmo ?? ammoConsumedInfo.loadedSnapshot ?? null) : null,
    pdUsed: false,
    appliedResult: null,
    gmRerollCount: 0,
    gmRerollLastAt: null
  };

  const sharedCard = prepareAttackCardForChat(attackCardState, targetActor);
  const content = await renderAttackCardContent(sharedCard);

  const rollsArray = [attackRoll];
  if (damageRoll) rollsArray.push(damageRoll);

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: rollsArray,
      content,
      flags: {
        echoes: {
          cardType: "attack",
          resolutionEngine: RULES.resolutionDice,
          rulesVersion: "3.0",
          actorId: actor.id,
          actorUuid: actor.uuid,
          weaponId: weapon.id,
          weaponName: weapon.name,
          targetActorId: targetActor?.id ?? null,
          targetActorUuid: targetActor?.uuid ?? null,
          targetTokenUuid: targetToken?.uuid ?? null,
          hit: hitInfo.hit,
          shifts: hitInfo.shifts,
          surprise: surpriseCritical,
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
          naturalSum: natEval.naturalSum,
          isNaturalCrit: natEval.isNaturalCrit,
          isNaturalFumble: natEval.isNaturalFumble,
          critBonusFormula: null,
          critDamageTotal: 0,
          isCriticalDamage,
          damageTotal: damageCalc?.total ?? null,
          damageType: sys.damageType,
          damageState,
          predictedTier: sharedCard.consequencePreview?.tier ?? (targetGuardOpenOnMiss ? "miss" : null),
          predictedSeverity: sharedCard.consequencePreview?.severity ?? (targetGuardOpenOnMiss ? "miss" : null),
          targetGuardOpenOnMiss,
          ammoSpent: Boolean(ammoConsumedInfo?.spent),
          ammoRemaining: ammoConsumedInfo?.spent ? ammoConsumedInfo.nextCurrent : null,
          ammoMax: ammoConsumedInfo?.spent ? ammoConsumedInfo.max : null,
          pdUsed: false,
          isCritical: Boolean(sharedCard.consequencePreview?.isRupture || sharedCard.consequencePreview?.isCritical),
          attackCard: sharedCard,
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
    ammoConsumed: ammoConsumedInfo,
    message
  };
  };
  if (preAmmoEval.usesAmmo) {
    const lockedRes = await withWeaponAmmoLock(actor, liveWeapon, executeAttackBody);
    if (lockedRes?.locked) {
      ui.notifications.warn(game.i18n.localize("ECHOES.Ammo.errors.concurrentOperation"));
      return null;
    }
    return lockedRes;
  }
  return await executeAttackBody();
  } finally {
    if (extraAttack) {
      extraAttackLocks.delete(actorLockKey);
    }
    if (isRegularMainAttack) {
      mainActionLocks.delete(actorLockKey);
    }
  }
}

/**
 * Calcula dano manual v2.0 de uma arma usando Letalidade individual + Ampliar Letalidade
 * (mesma regra de `rollWeaponAttack`, sem restaurar o teto global legado +5).
 */
export function computeManualWeaponDamage({
  actor,
  weapon,
  weaponRollTotal = 0,
  shifts = 0,
  situationalDamageBonus = 0
} = {}) {
  const sys = weapon?.system ?? {};
  const preview = computeWeaponPreview(actor, weapon);
  const items = Array.from(actor?.items ?? []);
  const baseLethality = resolveWeaponBaseLethality(weapon);
  const lethalityInfo = resolveEffectiveLethality(items, {
    baseLethality,
    damageType: sys.damageType || "physical",
    weaponCategory: sys.category || "firearm",
    skillId: sys.skillId ?? null,
    giftId: sys.giftId ?? null
  });
  const effectiveLethality = lethalityInfo.effectiveLethality;
  const damageCalc = calculateDamage({
    weaponRollTotal,
    flatDamageBonus: preview.damageFlat,
    shifts,
    lethality: effectiveLethality,
    situationalDamageBonus
  });
  return {
    preview,
    baseLethality,
    lethalityBonus: lethalityInfo.bonus,
    effectiveLethality,
    lethalityModsApplied: lethalityInfo.applied,
    damageCalc
  };
}

/**
 * Resolve a Letalidade efetiva de um card de ataque distinguindo explicitamente
 * cards v2.0 (Letalidade individual) de cards históricos pré-v2.0 (cap legado).
 */
export function resolveAttackCardEffectiveLethality({
  card = null,
  rulesVersion = null,
  attackerActor = null
} = {}) {
  const hasV2LethalityField =
    (card?.effectiveLethality !== undefined && card?.effectiveLethality !== null)
    || (card?.baseLethality !== undefined && card?.baseLethality !== null);
  const parsedRulesMajor = Number.parseFloat(String(rulesVersion ?? ""));
  const isV2Card = hasV2LethalityField || (Number.isFinite(parsedRulesMajor) && parsedRulesMajor >= 2);

  if (!isV2Card) {
    const historicalCap = Math.max(
      0,
      Math.trunc(Number(card?.maxShiftBonus ?? getConfiguredMaxShiftBonus()) || 0)
    );
    return {
      effectiveLethality: historicalCap,
      baseLethality: historicalCap,
      lethalityBonus: 0,
      isHistoricalCap: true
    };
  }

  if (card?.effectiveLethality !== undefined && card?.effectiveLethality !== null) {
    const effectiveLethality = Math.max(0, Math.trunc(Number(card.effectiveLethality) || 0));
    const baseLethality = card.baseLethality !== undefined && card.baseLethality !== null
      ? Math.max(0, Math.trunc(Number(card.baseLethality) || 0))
      : effectiveLethality;
    const lethalityBonus = Math.max(0, Math.trunc(Number(card.lethalityBonus ?? (effectiveLethality - baseLethality)) || 0));
    return {
      effectiveLethality,
      baseLethality,
      lethalityBonus,
      isHistoricalCap: false
    };
  }

  const embeddedWeapon = attackerActor && card?.weaponId
    ? attackerActor.items?.get?.(card.weaponId)
      ?? Array.from(attackerActor.items ?? []).find((i) => i?.id === card.weaponId)
    : null;
  if (embeddedWeapon) {
    const baseLethality = resolveWeaponBaseLethality(embeddedWeapon);
    const lethInfo = resolveEffectiveLethality(Array.from(attackerActor.items ?? []), {
      baseLethality,
      damageType: card.damageType || embeddedWeapon.system?.damageType || "physical",
      weaponCategory: card.weaponCategory || embeddedWeapon.system?.category || "firearm",
      skillId: embeddedWeapon.system?.skillId ?? null,
      giftId: embeddedWeapon.system?.giftId ?? null
    });
    return {
      effectiveLethality: lethInfo.effectiveLethality,
      baseLethality,
      lethalityBonus: lethInfo.bonus,
      isHistoricalCap: false
    };
  }

  const fallbackBase = card?.baseLethality !== undefined && card?.baseLethality !== null
    ? Math.max(0, Math.trunc(Number(card.baseLethality) || 0))
    : RULES.defaultLethality;
  return {
    effectiveLethality: fallbackBase,
    baseLethality: fallbackBase,
    lethalityBonus: 0,
    isHistoricalCap: false
  };
}

/**
 * Rola dano manual de uma arma (v2.0: Letalidade individual + Ampliar Letalidade, sem Atributo no dano).
 */
export async function rollWeaponDamageManual(
  actor,
  weapon,
  {
    shifts = 0,
    situationalDamageBonus = 0,
    attackSelection = null,
    messageMode = null,
    rollMode = null
  } = {}
) {
  if (!actor || !weapon) return null;

  const resolvedAttack = resolveAttackForRoll(actor, weapon, attackSelection);
  if (!resolvedAttack) return null;
  weapon = resolvedAttack.weapon;
  const sys = weapon.system;
  const diceFormula = (sys.damageFormula || "1d6").trim();
  const damageRoll = new foundry.dice.Roll(diceFormula);
  await damageRoll.evaluate();
  const damageFaces = extractDieFaces(damageRoll);

  const manual = computeManualWeaponDamage({
    actor,
    weapon,
    weaponRollTotal: damageRoll.total,
    shifts,
    situationalDamageBonus
  });
  const { damageCalc, baseLethality, lethalityBonus, effectiveLethality } = manual;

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
    const lethalityLabel = game.i18n.localize("ECHOES.V2.lethalityLabel");
    const ampLabel = game.i18n.localize("ECHOES.Effects.Items.amplifyLethality.label");
    const realShifts = Math.max(0, Math.trunc(Number(shifts) || 0));
    const shiftLabel = lethalityBonus > 0
      ? `${game.i18n.localize("ECHOES.Rolls.shifts")} (${realShifts} reais · ${lethalityLabel} ${effectiveLethality} · ${ampLabel} +${lethalityBonus})`
      : `${game.i18n.localize("ECHOES.Rolls.shifts")} (${realShifts} reais · ${lethalityLabel} ${effectiveLethality})`;
    damageBreakdown.push({
      label: shiftLabel,
      signed: formatSigned(damageCalc.shiftBonus),
      isGift: lethalityBonus > 0 && damageCalc.shiftBonus > baseLethality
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
      damageAffinities: describeDamageTags(resolvedAttack.snapshot?.damageTags),
      damageFaces,
      damageCalc,
      damageBreakdown,
      effectiveLethality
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
          rulesVersion: "2.0",
          actorId: actor.id,
          weaponId: weapon.id,
          attackMode: resolvedAttack.snapshot,
          damageTotal: damageCalc.total,
          damageType: sys.damageType,
          shifts: damageCalc.shifts,
          shiftDamageBonus: damageCalc.shiftBonus,
          baseLethality,
          lethalityBonus,
          effectiveLethality
        }
      }
    },
    activeMessageMode
  );

  return { damageRoll, damageCalc, baseLethality, lethalityBonus, effectiveLethality, message };
}

/* ============================================================================
 * Echoes v1.0 — Etapa 2: Card Único de Ataque + Dano Resolvido no Mesmo ChatMessage
 * ============================================================================ */

const DAMAGE_QUERY = "echoes.rollCardDamage";

export function registerDamageQuery() {
  CONFIG.queries[DAMAGE_QUERY] = async (payload = {}, queryOptions = {}) => {
    if (!isMentalHealthAuthority() || !payload?.messageId) return false;
    const message = game.messages.get(payload.messageId);
    const flags = message?.flags?.echoes;
    if (flags?.cardType !== "attack") return false;
    const actor = flags.actorUuid ? await fromUuid(flags.actorUuid) : game.actors.get(flags.actorId);
    const auth = await authorizeQuerySender({
      payload, queryOptions,
      canExecute: user => canReadChatRoll(message, user) && (user.isGM === true ||
        (!payload.manualCritical && (message.author?.id === user.id || actor?.testUserPermission?.(user, "OWNER") === true)))
    });
    if (!auth.ok || message._stats.modifiedTime !== payload.revision) return false;
    return Boolean(await rollAttackCardDamageInPlace(message, { manualCritical: payload.manualCritical === true }));
  };
}

export { serializeRollsForChatUpdate };

/**
 * Formata o resultado resolvido de dano (Etapa 2) sem qualquer rótulo "Efeito previsto".
 * Função pura e determinística para testes unitários e renderização de card único.
 */
export const INDIFFERENT_HIT_KEY = "ECHOES.Combat.indifferentHit";
const indifferentHitSummary = Object.freeze({
  headline: INDIFFERENT_HIT_KEY,
  tone: "muted",
  pvLoss: null,
  mentalOnly: false,
  requiresSequelaPrompt: false,
  applyButtonLabel: "",
  applyButtonIcon: "",
  showApplyButton: false
});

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
        headline: "Errou • Alvo com Guarda Aberta (Restaurar Guarda Alta)",
        tone: "neutral",
        pvLoss: 0,
        requiresSequelaPrompt: false,
        showApplyButton: true,
        applyButtonLabel: "Restaurar Guarda Alta",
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
      headline: `Dano: ${dmg} • Perda de VIT não determinada (sem alvo)`,
      tone: "neutral",
      pvLoss: null,
      requiresSequelaPrompt: false,
      showApplyButton: false,
      applyButtonLabel: "",
      applyButtonIcon: ""
    };
  }

  if (consequencePreview.blockedReason === "mentalDebilitating") {
    return {
      headline: `Dano: ${dmg} • Golpe Debilitante Mental · Saldo de VIT pendente`,
      tone: "severe",
      pvLoss: null,
      mentalOnly: true,
      requiresSequelaPrompt: false,
      showApplyButton: true,
      applyButtonLabel: "Aplicar Colapso e Sequela",
      applyButtonIcon: "fa-solid fa-burst"
    };
  }
  if (consequencePreview.tier === "immune") {
    return indifferentHitSummary;
  }
  if (consequencePreview.blockedReason) {
    return {
      headline: `Dano: ${dmg} • Consequência mental pendente`,
      tone: "muted",
      pvLoss: null,
      requiresSequelaPrompt: false,
      showApplyButton: false,
      applyButtonLabel: "",
      applyButtonIcon: ""
    };
  }

  const isDebilitating = Boolean(consequencePreview.isDebilitating || consequencePreview.isRupture);
  const pvLoss = Math.max(0, Math.trunc(Number(consequencePreview.pvLossPreview ?? 0)));
  const hasSupernaturalResilience = Boolean(consequencePreview.supernaturalResilience);
  const triggersSequela = Boolean(consequencePreview.triggersSequela || consequencePreview.createsSequela || pvLoss >= RULES.sequelaPvThreshold);

  if (isDebilitating && !hasSupernaturalResilience) {
    const debLabel = consequencePreview.debilitatingThreshold
      ? `Golpe Debilitante (≥ ${consequencePreview.debilitatingThreshold})`
      : "Golpe Debilitante";
    return {
      headline: `Dano: ${dmg} • ${debLabel} • Incapacitado imediato`,
      tone: "critical",
      pvLoss,
      requiresSequelaPrompt: true,
      showApplyButton: true,
      applyButtonLabel: "Aplicar Golpe Debilitante (Incapacitado)",
      applyButtonIcon: "fa-solid fa-skull"
    };
  }

  if (isDebilitating && hasSupernaturalResilience) {
    const downedSuffix = consequencePreview.triggersImmediateDowned ? " • Incapacitado" : "";
    return {
      headline: `Dano: ${dmg} • Golpe Debilitante (Resiliência Sobrenatural) • −${pvLoss} VIT • Sequela${downedSuffix}`,
      tone: "severe",
      pvLoss,
      requiresSequelaPrompt: true,
      showApplyButton: true,
      applyButtonLabel: `Aplicar dano (−${pvLoss} VIT + Sequela)`,
      applyButtonIcon: "fa-solid fa-burst"
    };
  }

  if (consequencePreview.guardGuaranteedHit || consequencePreview.guardGuaranteedMajor) {
    return {
      headline: `Dano: ${dmg} • Abaixo do LR (Guarda aberta) • −1 VIT`,
      tone: "major",
      pvLoss: 1,
      requiresSequelaPrompt: Boolean(consequencePreview.triggersImmediateDowned),
      showApplyButton: true,
      applyButtonLabel: "Aplicar dano (−1 VIT)",
      applyButtonIcon: "fa-solid fa-burst"
    };
  }

  if (pvLoss > 0) {
    const seqTag = triggersSequela ? " • Sequela" : "";
    const downedTag = consequencePreview.triggersImmediateDowned ? " • Incapacitado" : "";
    return {
      headline: `Dano: ${dmg} • −${pvLoss} VIT${seqTag}${downedTag}`,
      tone: triggersSequela ? "severe" : "major",
      pvLoss,
      requiresSequelaPrompt: triggersSequela,
      showApplyButton: true,
      applyButtonLabel: triggersSequela ? `Aplicar dano (−${pvLoss} VIT + Sequela)` : `Aplicar dano (−${pvLoss} VIT)`,
      applyButtonIcon: "fa-solid fa-burst"
    };
  }

  if (consequencePreview.guardOpens) {
    return {
      headline: `Dano: ${dmg} • Abaixo do LR • Abrir Guarda (−0 VIT)`,
      tone: "guard",
      pvLoss: 0,
      requiresSequelaPrompt: false,
      showApplyButton: true,
      applyButtonLabel: "Abrir Guarda (−0 VIT)",
      applyButtonIcon: "fa-solid fa-shield"
    };
  }

  return {
    headline: `Dano: ${dmg} • Abaixo do LR • −0 VIT`,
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
export function buildTargetStateSnapshot(targetActor, defenseOptions = {}) {
  if (!targetActor) return null;
  const thr = resolveTargetThresholds(targetActor, defenseOptions);
  const defaultHp = targetActor.type === "npc" ? RULES.npcHpBaseDefault : RULES.hpBaseDefault;
  const hpVal = Math.max(0, Math.trunc(Number(targetActor.system?.derived?.hp?.value ?? targetActor.system?.hp?.value ?? defaultHp)));
  const hpMax = Math.max(0, Math.trunc(Number(targetActor.system?.derived?.hp?.max ?? targetActor.system?.hp?.base ?? defaultHp)));
  return {
    hpValue: hpVal,
    hpMax,
    guardHigh: targetActor.system?.guard?.high !== false,
    ignoreGuard: Boolean(targetActor.system?.guard?.ignoreGuard),
    supernaturalResilience: Boolean(targetActor.type === "npc" && targetActor.system?.npc?.supernaturalResilience),
    thresholds: thr ? { lr: thr.lr, debilitating: thr.debilitating, major: thr.lr, severe: thr.severe, rupture: thr.debilitating } : null
  };
}

/**
 * Detecta se Guarda, PV ou Limiar de Resistência (LR) do alvo mudaram entre a rolagem de dano e o clique em Aplicar.
 */
export function detectTargetStateDrift({
  snapshot = null,
  liveTargetActor = null,
  ...defenseOptions
} = {}) {
  if (!snapshot || !liveTargetActor) {
    return { drifted: false, changes: [], liveSnapshot: null };
  }
  const liveSnapshot = buildTargetStateSnapshot(liveTargetActor, defenseOptions);
  const changes = [];
  if (Boolean(snapshot.guardHigh) !== Boolean(liveSnapshot.guardHigh)) {
    changes.push(`Guarda (${snapshot.guardHigh ? "Alta" : "Aberta"} → ${liveSnapshot.guardHigh ? "Alta" : "Aberta"})`);
  }
  if (Number(snapshot.hpValue) !== Number(liveSnapshot.hpValue)) {
    changes.push(`VIT (${snapshot.hpValue} → ${liveSnapshot.hpValue})`);
  }
  const snapLr = snapshot.thresholds?.lr ?? snapshot.thresholds?.major ?? null;
  const liveLr = liveSnapshot.thresholds?.lr ?? null;
  if (snapLr !== null && liveLr !== null && Number(snapLr) !== Number(liveLr)) {
    changes.push(`LR (${snapLr} → ${liveLr})`);
  }
  return {
    drifted: changes.length > 0,
    changes,
    liveSnapshot
  };
}

/**
 * Em mensagens compartilhadas, a permissão de quem rolou não autoriza revelar dados do NPC.
 */
export function canShareB2TargetStats(targetActor) {
  const observer = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OBSERVER ?? 2;
  return targetActor?.type !== "npc" || (targetActor.ownership?.default ?? 0) >= observer;
}

function buildAttackQualitativeFeedback(card) {
  if (!card?.useAffinityRules || !card?.hasTarget || !card?.hitInfo?.hit || !card?.hasDamage) return [];
  const settingEnabled = globalThis.game?.settings?.get?.(SYSTEM_ID, "qualitativeAffinityFeedback") !== false;
  const suppressed = !settingEnabled || card.suppressQualitativeFeedback === true;
  if (suppressed) return [];

  const preview = card.consequencePreview;
  const thr = preview?.thresholds ?? card.targetThresholdsInfo ?? {};
  const impact = preview?.impact ?? {};
  const unbreakableGuardTriggered = Boolean(
    card.unbreakableGuardTriggered
    || (
      preview?.unbreakableGuard
      && impact.abaixoDoLimiar
      && preview?.tier !== "immune"
      && !impact.guardOpens
      && Number(impact.pvPerdidos ?? 0) === 0
    )
  );

  return resolveAffinityQualitativeFeedback({
    protectionDelta: Number(thr.protectionDelta ?? 0),
    vulnerabilityDelta: Number(thr.vulnerabilityDelta ?? 0),
    unbreakableGuardTriggered,
    suppressed: false
  }).map((cue) => ({
    id: cue.id,
    text: globalThis.game?.i18n?.localize?.(cue.key) ?? cue.key
  }));
}

export function prepareAttackCardForChat(card, targetActor = null) {
  if (!card.useAffinityRules || !card.hasTarget) return card;
  const shareStats = canShareB2TargetStats(targetActor) && card.canRevealTargetStats !== false;
  const indifferentHit = card.hitInfo?.hit === true && (
    card.consequencePreview
      ? card.consequencePreview.tier === "immune"
      : card.resolvedSummary?.headline === INDIFFERENT_HIT_KEY
  );
  if (indifferentHit) {
    return {
      ...card,
      targetThresholdsInfo: null,
      targetStateSnapshot: null,
      targetGuardOpenOnMiss: false,
      consequencePreview: null,
      consequenceLabel: null,
      qualitativeFeedback: [],
      resolvedSummary: indifferentHitSummary,
      canRevealTargetStats: shareStats,
      targetDefenseInfo: shareStats ? card.targetDefenseInfo : null,
      hitInfo: shareStats ? card.hitInfo : { ...card.hitInfo, targetDefense: null },
      canApplyConsequence: false
    };
  }
  const { immune, ...sharedThresholds } = card.targetThresholdsInfo ?? {};
  if (immune) card = { ...card, targetThresholdsInfo: sharedThresholds };
  const qualitativeFeedback = card.consequencePreview
    ? buildAttackQualitativeFeedback(card)
    : (card.qualitativeFeedback ?? []).filter((cue) => cue.id !== "immune");
  if (shareStats) {
    return qualitativeFeedback.length > 0 || card.qualitativeFeedback
      ? { ...card, qualitativeFeedback } : card;
  }

  const ordinaryApplication = card.hitInfo?.hit === true && card.resolvedSummary?.showApplyButton;
  return {
    ...card,
    qualitativeFeedback,
    canRevealTargetStats: false,
    targetDefenseInfo: null,
    targetThresholdsInfo: null,
    targetStateSnapshot: null,
    hitInfo: card.hitInfo ? { ...card.hitInfo, targetDefense: null } : null,
    consequencePreview: null,
    resolvedSummary: ordinaryApplication ? {
      headline: `Dano: ${card.damageCalc?.total ?? 0} • Consequência disponível`,
      tone: "neutral",
      pvLoss: null,
      showApplyButton: true,
      applyButtonLabel: "Aplicar consequência",
      applyButtonIcon: "fa-solid fa-burst"
    } : card.resolvedSummary
  };
}

/** Renderiza o card sem rolar dados ou alterar o estado. */
export async function renderAttackCardContent(cardState) {
  const targetGuardOpenOnMiss = false;
  const resolved = cardState.resolvedSummary ?? formatResolvedDamageSummary({
    damageTotal: cardState.damageCalc?.total ?? null,
    hasTarget: Boolean(cardState.hasTarget),
    hit: cardState.hitInfo?.hit,
    consequencePreview: cardState.consequencePreview,
    targetGuardOpenOnMiss
  });

  const damageState = cardState.damageState || (cardState.hasDamage ? "damageRolled" : "notRolled");
  const indifferentHit = resolved.headline === INDIFFERENT_HIT_KEY;
  const isApplied = damageState === "applied";
  const pdUsed = Boolean(cardState.pdUsed || cardState.pdRerolled);
  const canRollDamage = Boolean(
    !isApplied
    && damageState === "notRolled"
    && !cardState.isNaturalFumble
    && (!cardState.hasTarget || cardState.hitInfo?.hit === true)
  );
  const canAssignTargetLate = Boolean(!isApplied && !cardState.hasTarget && !cardState.isNaturalFumble);
  const showApplyAction = Boolean(
    !isApplied
    && !indifferentHit
    && cardState.hasTarget
    && (
      (damageState === "damageRolled" && resolved.showApplyButton)
      || targetGuardOpenOnMiss
    )
  );
  const showRerollAttackPd = Boolean(
    !isApplied
    && !pdUsed
    && (
      cardState.forceLimit === true
      || (
        !cardState.hasDamage
        && (cardState.hitInfo?.hit === false || (!cardState.hasTarget && cardState.isNaturalFumble))
      )
    )
  );
  const showMissActionsFooter = Boolean(targetGuardOpenOnMiss || showRerollAttackPd);
  const criticalDamagePreviewFormula = buildCriticalDamageFormula(
    cardState.weaponDamageFormula || cardState.damageFormula || "1d6"
  ).effectiveFormula;

  const damageStateLabel = game.i18n.localize(`ECHOES.V1.cardState.${damageState}`);
  const appliedSummaryText = isApplied && cardState.appliedResult
    ? (cardState.appliedResult.summary || game.i18n.localize("ECHOES.V1.cardState.applied"))
    : "";

  return foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/attack-card.hbs",
    {
      ...cardState,
      criticalOrigins: cardState.hasDamage
        ? damageCriticalOrigins(cardState).map(id => game.i18n.localize(`ECHOES.Combat.criticalOrigin.${id}`)).join(" + ")
        : "",
      damageAffinities: describeDamageTags(
        cardState.attackMode?.damageTags?.length
          ? cardState.attackMode.damageTags
          : cardState.loadedAmmo?.damageTags
      ),
      targetGuardOpenOnMiss,
      pdUsed,
      resolvedSummary: resolved,
      indifferentHit,
      damageState,
      damageStateLabel,
      isApplied,
      canRollDamage,
      canAssignTargetLate,
      showApplyAction,
      showRerollAttackPd,
      showMissActionsFooter,
      criticalDamagePreviewFormula,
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
  shifts = null,
  effectiveLethality = null,
  baseLethality = null,
  lethalityBonus = null,
  maxShiftBonus = RULES.defaultLethality,
  shiftCapBonus = 0,
  baseShiftCap = RULES.defaultLethality,
  critBonusFormula = null,
  isCriticalDamage = false,
  damageModsApplied = []
} = {}) {
  const effLeth = effectiveLethality !== null && effectiveLethality !== undefined
    ? Math.max(0, Math.trunc(Number(effectiveLethality) || 0))
    : Math.max(0, Math.trunc(Number(maxShiftBonus) || 0));
  const baseLeth = baseLethality !== null && baseLethality !== undefined
    ? Math.max(0, Math.trunc(Number(baseLethality) || 0))
    : Math.max(0, Math.trunc(Number(baseShiftCap) || 0));
  const lethBonus = lethalityBonus !== null && lethalityBonus !== undefined
    ? Math.max(0, Math.trunc(Number(lethalityBonus) || 0))
    : Math.max(0, Math.trunc(Number(shiftCapBonus) || 0));
  const realShifts = shifts !== null && shifts !== undefined
    ? Math.max(0, Math.trunc(Number(shifts) || 0))
    : Math.max(0, Math.trunc(Number(damageCalc?.shifts ?? damageCalc?.shiftBonus ?? 0) || 0));

  const entries = [
    {
      label: isCriticalDamage
        ? `${game.i18n.localize("ECHOES.Combat.weaponDice")} (${damageFormula} · ${game.i18n.localize("ECHOES.V3.critDiceDoubledShort")})`
        : `${game.i18n.localize("ECHOES.Combat.weaponDice")} (${damageFormula})`,
      signed: `${damageCalc.weaponRollTotal}`,
      ...(isCriticalDamage ? { isGift: true } : {})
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
    const lethalityLabel = game.i18n.localize("ECHOES.V2.lethalityLabel");
    const ampLabel = game.i18n.localize("ECHOES.Effects.Items.amplifyLethality.label");
    const shiftLabel = lethBonus > 0
      ? `${game.i18n.localize("ECHOES.Rolls.shifts")} (${realShifts} reais · ${lethalityLabel} ${effLeth} · ${ampLabel} +${lethBonus})`
      : `${game.i18n.localize("ECHOES.Rolls.shifts")} (${realShifts} reais · ${lethalityLabel} ${effLeth})`;
    entries.push({
      label: shiftLabel,
      signed: formatSigned(damageCalc.shiftBonus),
      isGift: lethBonus > 0 && damageCalc.shiftBonus > baseLeth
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
  attackMode = null,
  useAffinityRules = false,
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
    attackMode,
    ...(useAffinityRules ? { useAffinityRules } : {}),
    damageFormula: String(sys.damageFormula || preview?.damageDice || "1d6").trim(),
    flatDamageBonus: Number(preview?.damageFlat ?? sys.flatDamageBonus ?? 0) || 0,
    damageType: sys.damageType ?? "physical",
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
export async function rollAttackCardDamageInPlace(attackMessage, { manualCritical = false } = {}) {
  if (!attackMessage || (manualCritical && !game.user?.isGM)) return null;
  const gm = game.users?.activeGM;
  if (gm && gm.id !== game.user.id) {
    const ok = await gm.query(DAMAGE_QUERY, { messageId: attackMessage.id, manualCritical, revision: attackMessage._stats.modifiedTime });
    return ok ? { message: attackMessage } : null;
  }
  const flags = attackMessage.flags?.[SYSTEM_ID] ?? {};
  const card = flags.attackCard ? foundry.utils.deepClone(flags.attackCard) : null;
  const snap = flags.untargetedAttackSnapshot ?? null;

  if (!card && !snap) return null;
  if (!isAttackNatureSupported(card?.damageType ?? snap?.damageType ?? flags.damageType)) {
    ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.invalid"));
    return null;
  }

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

  // M2 / D2: operações pendentes originadas em cards históricos 2d6 não são executadas sob regras v3.0
  if (isLegacy2d6ChatMessage(attackMessage)) {
    ui.notifications?.warn?.(game.i18n.localize("ECHOES.V3.legacy2d6PendingOpBlocked"));
    return null;
  }

  if (game.messages?.get && game.messages.get(attackMessage.id) !== attackMessage) return null;
  if (chatRollRerollLocks.has(attackMessage.id)) return null;
  chatRollRerollLocks.add(attackMessage.id);

  try {
    // Revalida estado vivo após adquirir trava (concorrência/duplo clique)
    const liveCard = attackMessage.getFlag(SYSTEM_ID, "attackCard");
    const liveSnap = attackMessage.getFlag(SYSTEM_ID, "untargetedAttackSnapshot");
    if (!isAttackNatureSupported(liveCard?.damageType ?? liveSnap?.damageType ?? flags.damageType)) return null;
    const liveState = liveCard?.damageState ?? (liveSnap?.state === "ATTACK_ROLLED_UNTARGETED" ? "notRolled" : "damageRolled");
    if (liveState !== "notRolled" || liveCard?.hasDamage || liveCard?.isNaturalFumble ||
        liveSnap?.isNaturalFumble || (liveCard?.hasTarget && liveCard.hitInfo?.hit !== true) ||
        attackMessage.flags?.echoes?.consequenceApplied || (manualCritical && !game.user?.isGM)) return null;

    const workingCard = liveCard
      ? foundry.utils.deepClone(liveCard)
      : {
          actorId: liveSnap.actorId,
          actorUuid: liveSnap.actorUuid,
          actorName: actor?.name || attackMessage.speaker?.alias || "",
          actorImg: actor?.img || "",
          weaponId: liveSnap.weaponId,
          attackMode: liveSnap.attackMode ?? null,
          useAffinityRules: liveSnap.useAffinityRules === true,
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
          attackFormula: attackMessage.rolls?.[0]?.formula || RULES.resolutionDice,
          attackBreakdown: []
        };

    workingCard.manualCritical = manualCritical === true;
    const baseDamageFormula = (workingCard.weaponDamageFormula || workingCard.damageFormula || "1d6").trim();
    const dmgFormulaInfo = resolveAttackDamageFormula(baseDamageFormula, {
      isCritical: damageCriticalOrigins(workingCard).length > 0
    });
    const damageFormula = dmgFormulaInfo.effectiveFormula;
    const isCriticalDamage = Boolean(dmgFormulaInfo.doubledDice);

    const damageRoll = new foundry.dice.Roll(damageFormula);
    await damageRoll.evaluate();
    const damageFaces = extractDieFaces(damageRoll);

    const critDamageRoll = null;
    const critDamageFaces = [];
    const critDamageTotal = 0;

    const shifts = workingCard.hasTarget ? (Number(workingCard.hitInfo?.shifts) || 0) : 0;
    const lethalityMeta = resolveAttackCardEffectiveLethality({
      card: workingCard,
      rulesVersion: flags.rulesVersion,
      attackerActor: actor
    });
    const damageCalc = calculateDamage({
      weaponRollTotal: damageRoll.total,
      flatDamageBonus: workingCard.weaponFlatDamageBonus ?? 0,
      shifts,
      lethality: lethalityMeta.effectiveLethality,
      manifestationDamageBonus: workingCard.damageModsTotal ?? 0,
      situationalDamageBonus: workingCard.situationalDamageBonus ?? 0,
      critBonusTotal: 0
    });

    const damageBreakdown = buildDamageBreakdownEntries({
      damageFormula,
      damageCalc,
      hasTarget: Boolean(workingCard.hasTarget),
      shifts,
      effectiveLethality: lethalityMeta.effectiveLethality,
      baseLethality: lethalityMeta.baseLethality,
      lethalityBonus: lethalityMeta.lethalityBonus,
      critBonusFormula: null,
      isCriticalDamage,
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
      targetThresholdsInfo = resolveTargetThresholds(targetActor, getAttackDefenseOptions(workingCard));
      consequencePreview = evaluateTargetConsequencePreview(targetActor, damageCalc.total, getAttackDefenseOptions(workingCard));
      targetStateSnapshot = buildTargetStateSnapshot(targetActor, getAttackDefenseOptions(workingCard));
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
    workingCard.weaponDamageFormula = baseDamageFormula;
    workingCard.damageFormula = damageFormula;
    workingCard.damageFaces = damageFaces;
    workingCard.critBonusFormula = null;
    workingCard.critDamageFaces = critDamageFaces;
    workingCard.critDamageTotal = critDamageTotal;
    workingCard.isCriticalDamage = isCriticalDamage;
    workingCard.damageCalc = damageCalc;
    workingCard.damageBreakdown = damageBreakdown;
    workingCard.targetThresholdsInfo = targetThresholdsInfo;
    workingCard.targetStateSnapshot = targetStateSnapshot;
    workingCard.consequencePreview = consequencePreview;
    workingCard.resolvedSummary = resolvedSummary;
    workingCard.canApplyConsequence = Boolean(targetActor && resolvedSummary.showApplyButton);

    const sharedCard = prepareAttackCardForChat(workingCard, targetActor);
    const updatedContent = await renderAttackCardContent(sharedCard);
    if (attackMessage.getFlag(SYSTEM_ID, "attackCard") !== liveCard ||
        attackMessage.flags?.echoes?.consequenceApplied || (manualCritical && !game.user?.isGM)) return null;

    // Preserva o Roll de ataque original (índice 0) e anexa dano no MESMO ChatMessage!
    const existingAttackRoll = attackMessage.rolls?.[0] ?? null;
    const nextRolls = [];
    if (existingAttackRoll) nextRolls.push(existingAttackRoll);
    nextRolls.push(damageRoll);

    const nextFlags = foundry.utils.deepClone(attackMessage.flags?.[SYSTEM_ID] ?? {});
    nextFlags.damageState = "damageRolled";
    nextFlags.damageTotal = damageCalc.total;
    nextFlags.critBonusFormula = null;
    nextFlags.critDamageTotal = 0;
    nextFlags.isCriticalDamage = isCriticalDamage;
    nextFlags.predictedTier = sharedCard.consequencePreview?.tier ?? null;
    nextFlags.predictedSeverity = sharedCard.consequencePreview?.severity ?? null;
    nextFlags.isCritical = Boolean(sharedCard.consequencePreview?.isRupture || sharedCard.consequencePreview?.isCritical);
    nextFlags.attackCard = sharedCard;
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
    chatRollRerollLocks.delete(attackMessage.id);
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
  if (!isAttackNatureSupported(card.damageType ?? flags.damageType)) {
    ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.invalid"));
    return null;
  }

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

  // M2 / D2: operações pendentes em cards históricos 2d6 não são recalculadas sob regras v3.0
  if (isLegacy2d6ChatMessage(attackMessage)) {
    ui.notifications?.warn?.(game.i18n.localize("ECHOES.V3.legacy2d6PendingOpBlocked"));
    return null;
  }

  const damageType = card.damageType || "physical";
  const defenseOptions = { ...getAttackDefenseOptions(card), armorApplicable };
  const lethalityMeta = resolveAttackCardEffectiveLethality({
    card,
    rulesVersion: flags.rulesVersion,
    attackerActor: attacker
  });
  const effectiveLethality = lethalityMeta.effectiveLethality;
  const maxShiftBonus = effectiveLethality;

  const targetDefenseInfo = resolveTargetDefense(targetActor, {
    damageType,
    defenseOverride: card.defenseOverride ?? null
  });
  const targetThresholdsInfo = resolveTargetThresholds(targetActor, defenseOptions);
  const hitInfo = calculateHit({
    attackTotal: card.attackTotal,
    targetDefense: targetDefenseInfo?.total ?? null,
    lethality: effectiveLethality,
    isNaturalCrit: Boolean(card.isNaturalCrit),
    isNaturalFumble: Boolean(card.isNaturalFumble)
  });

  const targetGuardOpenOnMiss = Boolean(
    hitInfo.hasTarget && evaluateMissGuardRestoration({
      hit: hitInfo.hit !== false,
      targetGuardHigh: targetActor.system?.guard?.high !== false,
      ignoreGuard: Boolean(targetActor.system?.guard?.ignoreGuard)
    }).podeRestaurarGuarda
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
    // Recalcula dano preservando exatamente os dados já rolados, agora incluindo Shifts limitados pela Letalidade efetiva!
    damageCalc = calculateDamage({
      weaponRollTotal: damageCalc.weaponRollTotal,
      flatDamageBonus: card.weaponFlatDamageBonus ?? damageCalc.flatDamageBonus ?? 0,
      shifts: hitInfo.shifts,
      lethality: effectiveLethality,
      manifestationDamageBonus: card.damageModsTotal ?? damageCalc.manifestationDamageBonus ?? 0,
      situationalDamageBonus: card.situationalDamageBonus ?? damageCalc.situationalDamageBonus ?? 0,
      critBonusTotal: card.critDamageTotal ?? damageCalc.critBonusTotal ?? 0
    });
    damageBreakdown = buildDamageBreakdownEntries({
      damageFormula: card.damageFormula || card.weaponDamageFormula || "1d6",
      damageCalc,
      hasTarget: true,
      shifts: hitInfo.shifts,
      effectiveLethality,
      baseLethality: lethalityMeta.baseLethality,
      lethalityBonus: lethalityMeta.lethalityBonus,
      critBonusFormula: card.critBonusFormula,
      isCriticalDamage: Boolean(card.isCriticalDamage),
      damageModsApplied: card.damageModsApplied ?? []
    });
    consequencePreview = evaluateTargetConsequencePreview(targetActor, damageCalc.total, defenseOptions);
  }

  const targetStateSnapshot = buildTargetStateSnapshot(targetActor, defenseOptions);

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
  card.maxShiftBonus = effectiveLethality;
  if (!lethalityMeta.isHistoricalCap) {
    card.effectiveLethality = effectiveLethality;
    card.baseLethality = lethalityMeta.baseLethality;
    card.lethalityBonus = lethalityMeta.lethalityBonus;
  }
  card.hitInfo = hitInfo;
  card.naturalCritMissed = false;
  card.autoHitBelowDefense = Boolean(hitInfo.autoHitBelowDefense);
  card.targetGuardOpenOnMiss = targetGuardOpenOnMiss;
  card.damageState = damageState;
  card.hasDamage = Boolean(damageCalc);
  card.damageCalc = damageCalc;
  card.damageBreakdown = damageBreakdown;
  card.consequencePreview = consequencePreview;
  card.resolvedSummary = resolvedSummary;
  card.canApplyConsequence = Boolean((damageCalc && resolvedSummary.showApplyButton) || targetGuardOpenOnMiss);
  card.isUntargetedDeferred = false;

  const sharedCard = prepareAttackCardForChat(card, targetActor);
  const updatedContent = await renderAttackCardContent(sharedCard);

  const nextFlags = foundry.utils.deepClone(flags);
  nextFlags.targetActorId = targetActor.id;
  nextFlags.targetActorUuid = targetActor.uuid;
  nextFlags.targetTokenUuid = targetToken?.uuid ?? null;
  nextFlags.hit = hitInfo.hit;
  nextFlags.shifts = hitInfo.shifts;
  nextFlags.damageState = damageState;
  nextFlags.damageTotal = damageCalc?.total ?? null;
  nextFlags.predictedTier = sharedCard.consequencePreview?.tier ?? (targetGuardOpenOnMiss ? "miss" : null);
  nextFlags.predictedSeverity = sharedCard.consequencePreview?.severity ?? (targetGuardOpenOnMiss ? "miss" : null);
  nextFlags.targetGuardOpenOnMiss = targetGuardOpenOnMiss;
  nextFlags.isCritical = Boolean(sharedCard.consequencePreview?.isRupture || sharedCard.consequencePreview?.isCritical);
  nextFlags.attackCard = sharedCard;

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
 * Coleta opções elegíveis para alocação tardia de alvo, filtrando tokens ocultos e atores sem permissão para jogadores.
 */
export function collectLateTargetPickerOptions({
  user,
  targets = [],
  placeables = [],
  actors = [],
  targetedTagLabel = ""
} = {}) {
  const isGM = user?.isGM === true;
  const isTokenSelectable = (token) => Boolean(token?.actor)
    && (isGM || (token.document?.hidden !== true && token.visible !== false));

  const options = [];
  const lookup = new Map();

  for (const token of targets) {
    if (!isTokenSelectable(token)) continue;
    const key = `tok:${token.document?.id ?? token.id}`;
    if (lookup.has(key)) continue;
    lookup.set(key, { actor: token.actor, token: token.document ?? token });
    const suffix = targetedTagLabel ? ` [${targetedTagLabel}]` : "";
    options.push({ key, label: `${token.name}${suffix}`, selected: options.length === 0 });
  }
  for (const token of placeables) {
    if (!isTokenSelectable(token)) continue;
    const key = `tok:${token.document?.id ?? token.id}`;
    if (lookup.has(key)) continue;
    lookup.set(key, { actor: token.actor, token: token.document ?? token });
    options.push({ key, label: token.name, selected: options.length === 0 });
  }
  for (const actor of actors) {
    const key = `act:${actor.id}`;
    if (Array.from(lookup.values()).some((v) => v.actor?.id === actor.id)) continue;
    if (!isGM && (typeof actor.testUserPermission !== "function" || actor.testUserPermission(user, "LIMITED") !== true)) continue;
    lookup.set(key, { actor, token: null });
    options.push({ key, label: actor.name, selected: options.length === 0 });
  }

  return { options, lookup };
}

/**
 * Abre diálogo compacto para selecionar/alocar um alvo tardiamente em um card de ataque sem alvo.
 */
export async function openLateTargetPickerDialog(attackMessage) {
  if (!attackMessage) return null;
  const { options, lookup } = collectLateTargetPickerOptions({
    user: game.user,
    targets: Array.from(game.user?.targets ?? []),
    placeables: canvas?.tokens?.placeables ?? [],
    actors: game.actors ?? [],
    targetedTagLabel: game.i18n.localize("ECHOES.Combat.targetedTag")
  });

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

/* ============================================================================
 * Hotfix — Rerrolar Ataque Errado com Determinação (1 PD) no Mesmo Card
 * ============================================================================ */

export const ATTACK_PD_REROLL_QUERY_KEY = "echoes.rerollAttackPd";

/**
 * Avalia puramente se um card de ataque errado pode exibir/executar "Rerrolar (1 PD)":
 * - Ataque errou (`hitInfo.hit === false` ou falha crítica sem alvo)
 * - Ainda não houve intervenção de PD neste ataque (`!pdUsed`)
 * - Nenhum efeito do card foi aplicado (`!consequenceApplied && damageState !== "applied"`)
 * - Usuário tem permissão (`canAct`) e o ator atacante possui >= 1 PD disponível
 *   (NPCs sem PD retornam `pdAvailable = 0` e ficam bloqueados, salvo se o GM conceder PD).
 */
export function resolveAttackForceLimitCapabilities(attackerActor, { isMissed = false } = {}) {
  const canSpendVt = hasBinaryTacticalAdvantage(attackerActor);
  const payment = getForceLimitPayment(attackerActor);
  const canSpendLucidity = Boolean(isMissed && payment.allowed);
  return { canSpendVt, canSpendLucidity, lucidityPayment: payment };
}

export function evaluateAttackPdRerollEligibility({
  attackerActor = null,
  hitInfo = null,
  pdUsed = false,
  damageState = "notRolled",
  consequenceApplied = false,
  isNaturalFumble = false,
  isLegacy2d6 = false,
  forceLimit = false,
  canAct = true,
  paymentMode = null
} = {}) {
  if (isLegacy2d6) {
    return { eligible: false, reason: "legacy2d6Blocked", pdAvailable: 0 };
  }
  const isMissed = Boolean(hitInfo?.hit === false || (!hitInfo?.hasTarget && isNaturalFumble));
  if (pdUsed) {
    return { eligible: false, reason: "alreadyUsed", pdAvailable: 0 };
  }
  if (consequenceApplied || damageState === "applied") {
    return { eligible: false, reason: "alreadyApplied", pdAvailable: 0 };
  }
  if (!canAct) {
    return { eligible: false, reason: "noPermission", pdAvailable: 0 };
  }
  if (forceLimit) {
    const { canSpendVt, canSpendLucidity, lucidityPayment } = resolveAttackForceLimitCapabilities(attackerActor, { isMissed });
    if (paymentMode === "vt") {
      return { eligible: canSpendVt, reason: canSpendVt ? null : "noVt", pdAvailable: 0 };
    }
    if (paymentMode === "lucidity") {
      return {
        eligible: canSpendLucidity,
        reason: canSpendLucidity ? null : (!isMissed ? "notMissed" : (lucidityPayment.reason ?? "insufficientLucidity")),
        pdAvailable: 0
      };
    }
    const eligible = Boolean(canSpendVt || canSpendLucidity);
    return {
      eligible,
      reason: eligible ? null : (!isMissed ? "notMissed" : (lucidityPayment.reason ?? "insufficientLucidity")),
      pdAvailable: 0
    };
  }
  if (!isMissed) {
    return { eligible: false, reason: "notMissed", pdAvailable: 0 };
  }
  const pdAvailable = Math.max(0, Math.trunc(Number(attackerActor?.system?.determination?.value ?? 0)));
  const spendCheck = spendDeterminationPoints(pdAvailable, 1);
  if (!spendCheck.allowed) {
    return { eligible: false, reason: "insufficientPD", pdAvailable };
  }
  return { eligible: true, reason: null, pdAvailable };
}

/**
 * Recalcula puramente o estado completo de um card de ataque após gastar 1 PD para rerrolar (Echoes v3.0 — M2).
 * Preserva todo o contexto original (arma, modificadores, Letalidade, alvo) e marca `pdUsed = true`.
 * - Erro → Acerto: recalcula Shifts reais, bonusShifts (limitado pela Letalidade), crítico natural 19–20
 *   (acerto automático com 0 Shifts se abaixo da Defesa + dobra dos dados elegíveis de dano),
 *   dano, LR/Golpe Debilitante/Guarda Alta e botões de aplicação.
 * - Erro → Erro: atualiza faces/total/falha crítica 2–3, bloqueia nova rerrolagem por PD e preserva
 *   Restaurar Guarda Alta quando o alvo está com Guarda Aberta.
 */
export function computeAttackPdRerollCardState({
  card,
  newAttackTotal,
  newAttackFaces = [],
  targetActor = null,
  damageRollTotal = null,
  damageFaces = [],
  damageFormulaUsed = null,
  isCriticalDamage = null,
  critDamageTotal = 0,
  critDamageFaces = [],
  damageBreakdown = null
} = {}) {
  const nextCard = structuredClone(card);
  const natEval = evaluateNatural2d10Faces(newAttackFaces);

  const targetDefenseInfo = targetActor
    ? resolveTargetDefense(targetActor, {
        damageType: nextCard.damageType || "physical",
        defenseOverride: nextCard.defenseOverride ?? null
      })
    : nextCard.targetDefenseInfo ?? null;
  const targetThresholdsInfo = targetActor
    ? resolveTargetThresholds(targetActor, getAttackDefenseOptions(nextCard))
    : nextCard.targetThresholdsInfo ?? null;

  const effectiveLethality = nextCard.effectiveLethality ?? nextCard.maxShiftBonus ?? RULES.defaultLethality;
  const hitInfo = calculateHit({
    attackTotal: newAttackTotal,
    targetDefense: targetDefenseInfo?.total ?? null,
    lethality: effectiveLethality,
    isNaturalCrit: natEval.isNaturalCrit,
    isNaturalFumble: natEval.isNaturalFumble
  });

  const targetGuardOpenOnMiss = Boolean(
    targetActor
    && hitInfo.hasTarget
    && evaluateMissGuardRestoration({
      hit: hitInfo.hit !== false,
      targetGuardHigh: targetActor.system?.guard?.high !== false,
      ignoreGuard: Boolean(targetActor.system?.guard?.ignoreGuard)
    }).podeRestaurarGuarda
  );

  const baseDamageFormula = (nextCard.weaponDamageFormula || nextCard.damageFormula || "1d6").trim();
  const dmgFormulaInfo = resolveAttackDamageFormula(baseDamageFormula, {
    isCritical: damageCriticalOrigins({ ...nextCard, ...natEval, hitInfo }).length > 0
  });

  nextCard.attackFaces = Array.isArray(newAttackFaces) ? [...newAttackFaces] : [];
  nextCard.attackTotal = Number(newAttackTotal) || 0;
  nextCard.hitInfo = hitInfo;
  nextCard.targetDefenseInfo = targetDefenseInfo;
  nextCard.targetThresholdsInfo = targetThresholdsInfo;
  nextCard.isNaturalCrit = natEval.isNaturalCrit;
  nextCard.isNaturalFumble = natEval.isNaturalFumble;
  nextCard.naturalSum = natEval.naturalSum;
  nextCard.naturalCritMissed = false;
  nextCard.autoHitBelowDefense = Boolean(hitInfo.autoHitBelowDefense);
  nextCard.critBonusFormula = null;
  nextCard.targetGuardOpenOnMiss = targetGuardOpenOnMiss;
  nextCard.pdUsed = true;
  nextCard.pdRerolled = true;
  nextCard.resolutionEngine = RULES.resolutionDice;
  nextCard.weaponDamageFormula = baseDamageFormula;

  if (targetActor) {
    nextCard.targetStateSnapshot = buildTargetStateSnapshot(targetActor, getAttackDefenseOptions(nextCard));
  }

  let damageCalc = null;
  let consequencePreview = null;
  let damageState = "notRolled";

  if (hitInfo.hit === true && damageRollTotal !== null && damageRollTotal !== undefined) {
    damageCalc = calculateDamage({
      weaponRollTotal: damageRollTotal,
      flatDamageBonus: nextCard.weaponFlatDamageBonus ?? 0,
      shifts: hitInfo.shifts,
      lethality: effectiveLethality,
      manifestationDamageBonus: nextCard.damageModsTotal ?? 0,
      situationalDamageBonus: nextCard.situationalDamageBonus ?? 0,
      critBonusTotal: 0
    });
    damageState = "damageRolled";
    if (targetActor) {
      consequencePreview = evaluateTargetConsequencePreview(targetActor, damageCalc.total, getAttackDefenseOptions(nextCard));
    }
  }

  const resolvedSummary = formatResolvedDamageSummary({
    damageTotal: damageCalc?.total ?? null,
    hasTarget: Boolean(nextCard.hasTarget),
    hit: hitInfo.hit,
    consequencePreview,
    targetGuardOpenOnMiss
  });

  nextCard.damageState = damageState;
  nextCard.hasDamage = Boolean(damageCalc);
  nextCard.damageFormula = damageFormulaUsed || dmgFormulaInfo.effectiveFormula;
  nextCard.isCriticalDamage = Boolean(
    damageCalc && (isCriticalDamage !== null ? isCriticalDamage : dmgFormulaInfo.doubledDice)
  );
  nextCard.damageFaces = damageCalc ? [...damageFaces] : [];
  nextCard.critDamageFaces = [];
  nextCard.critDamageTotal = 0;
  nextCard.damageCalc = damageCalc;
  nextCard.damageBreakdown = damageCalc ? (Array.isArray(damageBreakdown) ? damageBreakdown : []) : [];
  nextCard.consequencePreview = consequencePreview;
  nextCard.resolvedSummary = resolvedSummary;
  nextCard.isUntargetedDeferred = Boolean(!nextCard.hasTarget && !damageCalc);
  nextCard.canRollDeferredDamage = Boolean(
    !damageCalc && !natEval.isNaturalFumble && (!nextCard.hasTarget || hitInfo.hit === true)
  );
  nextCard.canApplyConsequence = Boolean(
    nextCard.hasTarget && ((damageCalc && resolvedSummary.showApplyButton) || targetGuardOpenOnMiss)
  );

  return {
    card: nextCard,
    natEval,
    hitInfo,
    damageCalc,
    consequencePreview,
    resolvedSummary,
    targetGuardOpenOnMiss
  };
}

/**
 * Registra query ponto-a-ponto Foundry v14 (CONFIG.queries) para que o dono do ator atacante
 * possa executar "Rerrolar (1 PD)" mesmo quando a mensagem exige gravação autoritativa pelo GM.
 */
export function registerAttackPdRerollQuery() {
  if (!CONFIG?.queries) return;
  CONFIG.queries[ATTACK_PD_REROLL_QUERY_KEY] = async (payload = {}, queryOptions = {}) => {
    if (!game.user?.isGM) return { ok: false, reason: "gmOnly" };
    const { messageId } = payload ?? {};
    const chatMessage = messageId ? game.messages?.get(messageId) : null;
    if (!chatMessage) return { ok: false, reason: "missingMessage" };

    const flags = chatMessage.flags?.[SYSTEM_ID] ?? {};
    let attacker = null;
    if (flags.actorUuid) {
      const doc = await fromUuid(flags.actorUuid).catch(() => null);
      attacker = doc?.actor ?? doc ?? null;
    }
    if (!attacker && flags.actorId) {
      attacker = game.actors?.get(flags.actorId) ?? null;
    }
    if (!attacker) return { ok: false, reason: "missingAttacker" };

    const auth = await authorizeQuerySender({
      payload,
      queryOptions,
      canExecute: (user) => (!flags.attackCard?.forceLimit || canReadChatRoll(chatMessage, user))
        && Boolean(user.isGM || attacker.testUserPermission?.(user, "OWNER"))
    });
    if (!auth.ok) return { ok: false, reason: auth.reason };
    if (flags.attackCard?.forceLimit && !isMentalHealthAuthority()) return { ok: false, reason: "gmOnly" };

    // Decisão D2 (M2): após autorização fail-closed, bloqueia cards históricos 2d6 sem consumir PD/VT
    if (isLegacy2d6ChatMessage(chatMessage)) return { ok: false, reason: "legacy2d6Blocked" };

    const paymentMode = payload?.paymentMode === "vt" || payload?.paymentMode === "lucidity"
      ? payload.paymentMode
      : null;

    const res = await rerollMissedAttackWithDetermination(chatMessage, { paymentMode, skipConfirm: true });
    return { ok: Boolean(res?.rerolled) };
  };
}

async function promptAttackForceLimitMode({ attacker, attackFormula, elig, requestedMode = null, interactive = false, skipConfirm = false }) {
  const mode = requestedMode === "vt" || requestedMode === "lucidity" ? requestedMode : null;
  const safeName = foundry.utils?.escapeHTML ? foundry.utils.escapeHTML(attacker.name) : String(attacker.name);
  const safeFormula = foundry.utils?.escapeHTML ? foundry.utils.escapeHTML(attackFormula) : String(attackFormula);

  if (mode === "vt") {
    if (!elig.canSpendVt) return null;
    if (skipConfirm || !interactive || typeof foundry?.applications?.api?.DialogV2?.confirm !== "function") return "vt";
    const ok = await foundry.applications.api.DialogV2.confirm({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: game.i18n.localize("ECHOES.Health.forceLimit") },
      content: `<p>${game.i18n.format("ECHOES.Health.forceLimitConfirmVt", { name: safeName, formula: safeFormula })}</p>`,
      rejectClose: false
    });
    return ok ? "vt" : null;
  }

  if (mode === "lucidity") {
    if (!elig.canSpendLucidity) return null;
    if (skipConfirm || !interactive || typeof foundry?.applications.api?.DialogV2?.confirm !== "function") return "lucidity";
    const pay = getForceLimitPayment(attacker);
    const cost = Number(pay?.cost ?? 0);
    const curLuc = Math.max(0, Math.trunc(Number(resolveActorLucidity(attacker)?.value ?? 0)));
    const nextLuc = Math.max(0, curLuc - cost);
    const msg = cost === 0
      ? game.i18n.format("ECHOES.Health.forceLimitConfirmFree", { name: safeName, formula: safeFormula })
      : game.i18n.format("ECHOES.Health.forceLimitConfirmLuc", { name: safeName, formula: safeFormula, cost, nextLuc });
    const ok = await foundry.applications.api.DialogV2.confirm({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: game.i18n.localize("ECHOES.Health.forceLimit") },
      content: `<p>${msg}</p>`,
      rejectClose: false
    });
    return ok ? "lucidity" : null;
  }

  if (elig.canSpendVt) {
    if (skipConfirm) return "vt";
    if (typeof foundry?.applications?.api?.DialogV2?.wait === "function") {
      const pay = getForceLimitPayment(attacker);
      const cost = Number(pay?.cost ?? 0);
      const buttons = [
        {
          action: "vt",
          label: game.i18n.localize("ECHOES.Health.forceLimitSpendVtBtn"),
          icon: "fa-solid fa-chess-knight",
          default: true,
          callback: () => "vt"
        }
      ];
      if (elig.canSpendLucidity) {
        buttons.push({
          action: "lucidity",
          label: cost === 0
            ? game.i18n.localize("ECHOES.Health.forceLimitSpendVirtueBtn")
            : game.i18n.format("ECHOES.Health.forceLimitSpendLucBtn", { cost }),
          icon: "fa-solid fa-brain",
          callback: () => "lucidity"
        });
      }
      buttons.push({
        action: "cancel",
        label: game.i18n.localize("ECHOES.Common.cancel"),
        callback: () => null
      });
      const choice = await foundry.applications.api.DialogV2.wait({
        classes: ["echoes-sheet", "echoes-dialog"],
        window: { title: game.i18n.localize("ECHOES.Health.forceLimit") },
        position: { width: 440 },
        content: `<p>${game.i18n.format("ECHOES.Health.forceLimitChoosePrompt", { name: safeName, formula: safeFormula })}</p>`,
        rejectClose: false,
        buttons
      });
      return choice === "vt" || choice === "lucidity" ? choice : null;
    }
    if (interactive && typeof foundry?.applications?.api?.DialogV2?.confirm === "function") {
      const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ["echoes-sheet", "echoes-dialog"],
        window: { title: game.i18n.localize("ECHOES.Health.forceLimit") },
        content: `<p>${game.i18n.format("ECHOES.Health.forceLimitConfirmVt", { name: safeName, formula: safeFormula })}</p>`,
        rejectClose: false
      });
      return ok ? "vt" : null;
    }
    return "vt";
  }

  if (!elig.canSpendLucidity) return null;
  if (interactive && !skipConfirm && typeof foundry?.applications?.api?.DialogV2?.confirm === "function") {
    const pay = getForceLimitPayment(attacker);
    const cost = Number(pay?.cost ?? 0);
    const curLuc = Math.max(0, Math.trunc(Number(resolveActorLucidity(attacker)?.value ?? 0)));
    const nextLuc = Math.max(0, curLuc - cost);
    const msg = cost === 0
      ? game.i18n.format("ECHOES.Health.forceLimitConfirmFree", { name: safeName, formula: safeFormula })
      : game.i18n.format("ECHOES.Health.forceLimitConfirmLuc", { name: safeName, formula: safeFormula, cost, nextLuc });
    const ok = await foundry.applications.api.DialogV2.confirm({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: game.i18n.localize("ECHOES.Health.forceLimit") },
      content: `<p>${msg}</p>`,
      rejectClose: false
    });
    return ok ? "lucidity" : null;
  }
  return "lucidity";
}

/**
 * Rerrola um ataque no MESMO ChatMessage (in-place) usando Vantagem Tática (0 LUC, melhor resultado),
 * Forçar o Limite (Lucidez) ou 1 PD legado, respeitando o limite máximo de 1 rerrolagem por ataque.
 */
export async function rerollMissedAttackWithDetermination(chatMessage, opts = {}) {
  if (!chatMessage) return null;
  const requestedMode = opts?.paymentMode === "vt" || opts?.paymentMode === "lucidity" ? opts.paymentMode : null;
  const interactive = Boolean(opts?.interactive);
  const skipConfirm = Boolean(opts?.skipConfirm);

  const flags = chatMessage.flags?.[SYSTEM_ID];
  if (!flags || flags.cardType !== "attack" || !flags.attackCard) return null;
  if (!isAttackNatureSupported(flags.attackCard.damageType ?? flags.damageType)) {
    ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.invalid"));
    return null;
  }

  // Decisão D2 (M2): bloquear rerrolagem de cards históricos 2d6 antes de consumir PD/VT
  if (isLegacy2d6ChatMessage(chatMessage)) {
    ui.notifications?.warn?.(game.i18n.localize("ECHOES.V3.legacy2d6RerollBlocked"));
    return null;
  }

  const lockKey = chatMessage.id;
  if (chatRollRerollLocks.has(lockKey)) return null;
  // Adquire lock sincronamente ANTES de qualquer `await` para impedir duplo consumo concorrente
  chatRollRerollLocks.add(lockKey);

  try {
    let attacker = null;
    if (flags.actorUuid) {
      try {
        const doc = await fromUuid(flags.actorUuid);
        attacker = doc?.actor ?? doc ?? null;
      } catch {
        attacker = null;
      }
    }
    if (!attacker && flags.actorId) {
      attacker = game.actors?.get(flags.actorId) ?? null;
    }
    if (!attacker || warnIfMentallyCollapsed(attacker)) return null;
    const forceLimit = flags.attackCard.forceLimit === true;

    const canAct = Boolean(game.user?.isGM || attacker.isOwner);
    const elig = evaluateAttackPdRerollEligibility({
      attackerActor: attacker,
      hitInfo: flags.attackCard.hitInfo ?? { hasTarget: Boolean(flags.attackCard.hasTarget), hit: flags.hit },
      pdUsed: Boolean(flags.pdUsed || flags.pdRerolled || flags.attackCard.pdUsed),
      damageState: flags.attackCard.damageState || flags.damageState || "notRolled",
      consequenceApplied: Boolean(flags.consequenceApplied),
      isNaturalFumble: Boolean(flags.isNaturalFumble || flags.attackCard.isNaturalFumble),
      isLegacy2d6: isLegacy2d6ChatMessage(chatMessage),
      forceLimit,
      canAct,
      paymentMode: requestedMode
    });

    if (!elig.eligible) {
      if (elig.reason === "legacy2d6Blocked") {
        ui.notifications?.warn?.(game.i18n.localize("ECHOES.V3.legacy2d6RerollBlocked"));
      } else if (elig.reason === "alreadyUsed") {
        ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.alreadyRerolledPd"));
      } else if (elig.reason === "insufficientPD") {
        ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.insufficientPd"));
      } else if (elig.reason === "noVt") {
        ui.notifications.warn(game.i18n.localize("ECHOES.TacticalAnalysis.binaryVtUnavailable"));
      } else if (elig.reason === "noPermission") {
        ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.cannotSpendOtherPd"));
      } else if (elig.reason === "alreadyApplied") {
        ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.alreadyApplied"));
      } else if (forceLimit && elig.reason !== "notMissed") {
        ui.notifications.warn(game.i18n.localize(`ECHOES.Health.${elig.reason}`));
      }
      return null;
    }

    const attackFormulaForPrompt = flags.attackCard.attackFormula || chatMessage.rolls?.[0]?.formula || RULES.resolutionDice;
    const hitInfoForCaps = flags.attackCard.hitInfo ?? { hasTarget: Boolean(flags.attackCard.hasTarget), hit: flags.hit };
    const isMissedForCaps = Boolean(hitInfoForCaps?.hit === false || (!hitInfoForCaps?.hasTarget && Boolean(flags.isNaturalFumble || flags.attackCard.isNaturalFumble)));
    const caps = resolveAttackForceLimitCapabilities(attacker, { isMissed: isMissedForCaps });
    const chosenMode = forceLimit
      ? await promptAttackForceLimitMode({
          attacker,
          attackFormula: attackFormulaForPrompt,
          elig: { ...elig, ...caps },
          requestedMode,
          interactive,
          skipConfirm
        })
      : "pd";
    if (!chosenMode) return null;

    // Se o jogador é dono do atacante mas não pode editar o ChatMessage (ou precisa autoridade de Lucidez no GM), delega via CONFIG.queries
    const needsGmAuthority = (game.users?.activeGM && !isMentalHealthAuthority())
      || (forceLimit && chosenMode === "lucidity" && !isMentalHealthAuthority())
      || (!game.user.isGM && !chatMessage.isAuthor);

    if (needsGmAuthority) {
      const activeGM = game.users?.activeGM;
      if (!activeGM) {
        ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.cannotSpendOtherPd"));
        return null;
      }
      const qRes = await activeGM.query(ATTACK_PD_REROLL_QUERY_KEY, {
        messageId: chatMessage.id,
        userId: game.user.id,
        paymentMode: chosenMode === "pd" ? null : chosenMode
      });
      return qRes?.ok ? { rerolled: true, message: chatMessage } : null;
    }

    // Revalidação atômica sob lock
    const freshFlags = chatMessage.flags?.[SYSTEM_ID] ?? {};
    const freshCard = freshFlags.attackCard;
    if (
      !freshCard
      || !isAttackNatureSupported(freshCard.damageType ?? freshFlags.damageType)
      || isLegacy2d6ChatMessage(chatMessage)
      || freshFlags.pdUsed
      || freshFlags.pdRerolled
      || freshCard.pdUsed
      || freshFlags.consequenceApplied
      || freshCard.damageState === "applied"
    ) {
      return null;
    }

    if (chosenMode === "vt") {
      if (!hasBinaryTacticalAdvantage(attacker)) {
        ui.notifications.warn(game.i18n.localize("ECHOES.TacticalAnalysis.binaryVtUnavailable"));
        return null;
      }
    } else if (chosenMode === "lucidity") {
      const pay = getForceLimitPayment(attacker);
      if (!pay.allowed) {
        ui.notifications.warn(game.i18n.localize(`ECHOES.Health.${pay.reason}`));
        return null;
      }
    } else {
      const spend = spendDeterminationPoints(attacker.system?.determination?.value ?? 0, 1);
      if (!spend.allowed) {
        ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.insufficientPd"));
        return null;
      }
    }

    // Refaz a rolagem 2d10 + modificadores preservando a fórmula original do card
    const attackFormula = freshCard.attackFormula || chatMessage.rolls?.[0]?.formula || RULES.resolutionDice;
    const newAttackRoll = new foundry.dice.Roll(attackFormula);
    await newAttackRoll.evaluate();
    const newAttackFaces = extractDieFaces(newAttackRoll);
    const natEval = evaluateNatural2d10Faces(newAttackFaces);

    // Resolve alvo original (priorizando token sintético se houver)
    let targetActor = null;
    if (freshCard.hasTarget) {
      if (freshCard.targetTokenUuid) {
        try {
          const tokenDoc = await fromUuid(freshCard.targetTokenUuid);
          targetActor = tokenDoc?.actor ?? null;
        } catch {
          targetActor = null;
        }
      }
      if (!targetActor && freshCard.targetActorUuid) {
        try {
          const doc = await fromUuid(freshCard.targetActorUuid);
          targetActor = doc?.actor ?? doc ?? null;
        } catch {
          targetActor = null;
        }
      }
      if (!targetActor && freshCard.targetActorId) {
        targetActor = game.actors?.get(freshCard.targetActorId) ?? null;
      }
    }

    const targetDefenseInfo = targetActor
      ? resolveTargetDefense(targetActor, {
          damageType: freshCard.damageType || "physical",
          defenseOverride: freshCard.defenseOverride ?? null
        })
      : freshCard.targetDefenseInfo ?? null;
    const effectiveLethality = freshCard.effectiveLethality ?? freshCard.maxShiftBonus ?? RULES.defaultLethality;

    if (chosenMode === "vt") {
      const vtRes = await consumeBinaryTacticalAdvantage(attacker, { opId: `reroll:${chatMessage.id}` });
      if (!vtRes.consumed) return null;

      const best = selectBestVtOutcome({
        original: { total: Number(freshCard.attackTotal ?? 0), naturalFaces: freshCard.attackFaces ?? [] },
        rerolled: { total: newAttackRoll.total, naturalFaces: natEval.naturalFaces },
        defense: targetDefenseInfo?.total ?? null
      });

      if (best.adopted === "original") {
        const preservedCard = foundry.utils.deepClone(freshCard);
        preservedCard.pdUsed = true;
        preservedCard.pdRerolled = true;
        preservedCard.vtUsed = true;
        preservedCard.luciditySpent = 0;
        const sharedCard = prepareAttackCardForChat(preservedCard, targetActor);
        const updatedContent = await renderAttackCardContent(sharedCard);
        const nextFlags = foundry.utils.deepClone(freshFlags);
        nextFlags.rollHistory = archiveChatRolls(chatMessage, [newAttackRoll]);
        nextFlags.pdUsed = true;
        nextFlags.pdRerolled = true;
        nextFlags.vtUsed = true;
        nextFlags.luciditySpent = 0;
        nextFlags.attackCard = sharedCard;

        await chatMessage.update({
          content: updatedContent,
          "flags.echoes": nextFlags
        });
        return {
          rerolled: true,
          vtUsed: true,
          adopted: "original",
          pdSpent: 0,
          pdRemaining: attacker.system?.determination?.value,
          luciditySpent: 0,
          hitInfo: sharedCard.hitInfo,
          damageCalc: sharedCard.damageCalc,
          message: chatMessage
        };
      }
    }

    const previewHit = calculateHit({
      attackTotal: newAttackRoll.total,
      targetDefense: targetDefenseInfo?.total ?? null,
      lethality: effectiveLethality,
      isNaturalCrit: natEval.isNaturalCrit,
      isNaturalFumble: natEval.isNaturalFumble
    });

    const nextRolls = [newAttackRoll];
    const baseDamageFormula = (freshCard.weaponDamageFormula || freshCard.damageFormula || "1d6").trim();
    const dmgFormulaInfo = resolveAttackDamageFormula(baseDamageFormula, {
      isCritical: damageCriticalOrigins({ ...freshCard, ...natEval, hitInfo: previewHit }).length > 0
    });
    let damageRoll = null;
    let damageRollTotal = null;
    let damageFaces = [];
    let damageBreakdown = [];

    if (previewHit.hit === true && freshCard.hasTarget) {
      const canReuseExistingDamage = Boolean(
        chosenMode === "vt"
        && freshCard.hasDamage
        && freshCard.damageCalc
        && dmgFormulaInfo.doubledDice === Boolean(freshCard.isCriticalDamage)
      );
      if (canReuseExistingDamage) {
        damageRollTotal = freshCard.damageCalc.weaponRollTotal;
        damageFaces = Array.isArray(freshCard.damageFaces) ? [...freshCard.damageFaces] : [];
        if (chatMessage.rolls?.[1]) nextRolls.push(chatMessage.rolls[1]);
      } else {
        damageRoll = new foundry.dice.Roll(dmgFormulaInfo.effectiveFormula);
        await damageRoll.evaluate();
        damageRollTotal = damageRoll.total;
        damageFaces = extractDieFaces(damageRoll);
        nextRolls.push(damageRoll);
      }

      const tempDamageCalc = calculateDamage({
        weaponRollTotal: damageRollTotal,
        flatDamageBonus: freshCard.weaponFlatDamageBonus ?? 0,
        shifts: previewHit.shifts,
        lethality: effectiveLethality,
        manifestationDamageBonus: freshCard.damageModsTotal ?? 0,
        situationalDamageBonus: freshCard.situationalDamageBonus ?? 0,
        critBonusTotal: 0
      });
      damageBreakdown = buildDamageBreakdownEntries({
        damageFormula: canReuseExistingDamage ? (freshCard.damageFormula || dmgFormulaInfo.effectiveFormula) : dmgFormulaInfo.effectiveFormula,
        damageCalc: tempDamageCalc,
        hasTarget: true,
        shifts: previewHit.shifts,
        effectiveLethality,
        baseLethality: freshCard.baseLethality ?? freshCard.baseShiftCap ?? RULES.defaultLethality,
        lethalityBonus: freshCard.lethalityBonus ?? freshCard.shiftCapBonus ?? 0,
        critBonusFormula: null,
        isCriticalDamage: canReuseExistingDamage ? Boolean(freshCard.isCriticalDamage) : Boolean(dmgFormulaInfo.doubledDice),
        damageModsApplied: freshCard.damageModsApplied ?? []
      });
    }

    const computed = computeAttackPdRerollCardState({
      card: freshCard,
      newAttackTotal: newAttackRoll.total,
      newAttackFaces,
      targetActor,
      damageRollTotal,
      damageFaces,
      damageFormulaUsed: dmgFormulaInfo.effectiveFormula,
      isCriticalDamage: damageRollTotal !== null
        ? Boolean(damageRoll ? dmgFormulaInfo.doubledDice : freshCard.isCriticalDamage)
        : false,
      damageBreakdown
    });

    let luciditySpent = 0;
    let pdSpent = 0;
    let pdRemaining = attacker.system?.determination?.value;
    if (chosenMode === "vt") {
      computed.card.vtUsed = true;
      computed.card.luciditySpent = 0;
    } else if (chosenMode === "lucidity") {
      const result = await applyLucidityLoss(attacker, { eventId: `reroll:${chatMessage.id}`, forceLimit: true, visibility: chatMessage });
      if (!result.applied) return null;
      luciditySpent = result.cost;
      computed.card.luciditySpent = luciditySpent;
    } else {
      const spend = spendDeterminationPoints(attacker.system?.determination?.value ?? 0, 1);
      if (!spend.allowed) return null;
      await attacker.update({ "system.determination.value": spend.next });
      pdSpent = 1;
      pdRemaining = spend.next;
    }

    const sharedCard = prepareAttackCardForChat(computed.card, targetActor);
    const updatedContent = await renderAttackCardContent(sharedCard);
    const nextFlags = foundry.utils.deepClone(freshFlags);
    if (forceLimit) nextFlags.rollHistory = archiveChatRolls(chatMessage);
    nextFlags.resolutionEngine = RULES.resolutionDice;
    nextFlags.rulesVersion = "3.0";
    nextFlags.pdUsed = true;
    nextFlags.pdRerolled = true;
    nextFlags.vtUsed = chosenMode === "vt";
    nextFlags.luciditySpent = luciditySpent;
    nextFlags.hit = computed.hitInfo.hit;
    nextFlags.shifts = computed.hitInfo.shifts;
    nextFlags.naturalFaces = computed.natEval.naturalFaces;
    nextFlags.naturalSum = computed.natEval.naturalSum;
    nextFlags.isNaturalCrit = computed.natEval.isNaturalCrit;
    nextFlags.isNaturalFumble = computed.natEval.isNaturalFumble;
    nextFlags.critBonusFormula = null;
    nextFlags.critDamageTotal = 0;
    nextFlags.isCriticalDamage = Boolean(computed.card.isCriticalDamage);
    nextFlags.damageTotal = computed.damageCalc?.total ?? null;
    nextFlags.damageState = computed.card.damageState;
    nextFlags.predictedTier = sharedCard.consequencePreview?.tier ?? (computed.targetGuardOpenOnMiss ? "miss" : null);
    nextFlags.predictedSeverity = sharedCard.consequencePreview?.severity ?? (computed.targetGuardOpenOnMiss ? "miss" : null);
    nextFlags.targetGuardOpenOnMiss = computed.targetGuardOpenOnMiss;
    nextFlags.isCritical = Boolean(sharedCard.consequencePreview?.isRupture || sharedCard.consequencePreview?.isCritical);
    nextFlags.attackCard = sharedCard;

    if (nextFlags.untargetedAttackSnapshot) {
      nextFlags.untargetedAttackSnapshot = {
        ...nextFlags.untargetedAttackSnapshot,
        state: "ATTACK_ROLLED_UNTARGETED",
        attackTotal: newAttackRoll.total,
        naturalFaces: computed.natEval.naturalFaces,
        isNaturalCrit: computed.natEval.isNaturalCrit,
        isNaturalFumble: computed.natEval.isNaturalFumble,
        critBonusFormula: null,
        damageMessageId: null
      };
    }

    await chatMessage.update({
      content: updatedContent,
      rolls: serializeRollsForChatUpdate(nextRolls),
      "flags.echoes": nextFlags
    });

    return {
      rerolled: true,
      vtUsed: chosenMode === "vt",
      adopted: "rerolled",
      pdSpent,
      pdRemaining,
      ...(forceLimit ? { luciditySpent } : {}),
      hitInfo: computed.hitInfo,
      damageCalc: computed.damageCalc,
      message: chatMessage
    };
  } finally {
    chatRollRerollLocks.delete(lockKey);
  }
}
