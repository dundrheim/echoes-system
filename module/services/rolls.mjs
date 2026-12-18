import { ATTRIBUTE_IDS, SKILL_IDS, RULES, SYSTEM_ID } from "../constants.mjs";
import { warnIfMentallyCollapsed } from "./mental-health.mjs";
import { ECHOES_CONFIG } from "../config.mjs";
import {
  collectActiveManifestationModifiers,
  resolveStackedModifiers,
  getActorHealthPenalty
} from "./modifiers.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import { consumeTacticalAdvantageAtomic, getConventionalStatCaps, resolveActorLucidity } from "./calculations.mjs";

/**
 * Serviço de rolagens 2d10, dificuldades, regras de criação 12/18, validação de stats
 * extraordinários (GM) e cards de chat (Foundry VTT v14 — Echoes v3.0.0).
 */

/**
 * Valida inteiro finito não negativo para Atributos.
 * Na v0.3.0, valores excepcionais do GM (> 3) são válidos por padrão (`allowExtraordinary = true`).
 */
export function validateAttributeValue(value, { allowExtraordinary = true } = {}) {
  if (value === "" || value === null || value === undefined || typeof value === "boolean") {
    throw new RangeError(`Valor de atributo inválido (${value}): deve ser inteiro >= ${RULES.attributeMin}.`);
  }
  const num = Number(value);
  if (!Number.isSafeInteger(num) || num < RULES.attributeMin) {
    throw new RangeError(
      `Valor de atributo inválido (${value}): deve ser inteiro finito >= ${RULES.attributeMin}.`
    );
  }
  if (!allowExtraordinary && num > RULES.attributeMax) {
    throw new RangeError(
      `Valor de atributo acima do limite convencional (${value}): máximo convencional ${RULES.attributeMax}.`
    );
  }
  return num;
}

/**
 * Valida inteiro finito não negativo para Skills.
 * Na v0.3.0, valores excepcionais do GM (> 5) são válidos por padrão (`allowExtraordinary = true`).
 */
export function validateSkillValue(value, { allowExtraordinary = true } = {}) {
  if (value === "" || value === null || value === undefined || typeof value === "boolean") {
    throw new RangeError(`Valor de Skill inválido (${value}): deve ser inteiro >= ${RULES.skillMin}.`);
  }
  const num = Number(value);
  if (!Number.isSafeInteger(num) || num < RULES.skillMin) {
    throw new RangeError(
      `Valor de Skill inválido (${value}): deve ser inteiro finito >= ${RULES.skillMin}.`
    );
  }
  if (!allowExtraordinary && num > RULES.skillMax) {
    throw new RangeError(
      `Valor de Skill acima do limite convencional (${value}): máximo convencional ${RULES.skillMax}.`
    );
  }
  return num;
}

export function isExtraordinaryStat(kind, value) {
  const num = Number(value) || 0;
  if (kind === "attribute") return num > RULES.attributeMax;
  if (kind === "skill") return num > RULES.skillMax;
  return false;
}

/**
 * Política unificada de edição de Atributos/Skills (Parte II, seção 8):
 * - Rejeita NaN, Infinity, decimais e negativos para todos.
 * - GM pode salvar qualquer inteiro finito >= 0 sem teto arbitrário.
 * - Não-GM pode visualizar/preservar valores excepcionais preexistentes sem clamp,
 *   mas não pode elevar nenhum stat acima do limite convencional (3/5) pela UI.
 */
export function enforceStatChangePolicy({
  currentValue = 0,
  nextValue,
  kind,
  statId = "",
  isGM = false,
  creationMode = false,
  attributes = {},
  skills = {},
  budgets = {}
}) {
  const min = kind === "attribute" ? RULES.attributeMin : RULES.skillMin;
  const globalMax = kind === "attribute" ? RULES.attributeMax : RULES.skillMax;
  const hasExplicitLevel = budgets?.level !== undefined && budgets?.level !== null;
  const caps = hasExplicitLevel ? getConventionalStatCaps(budgets.level) : null;
  const conventionalMax = caps ? (kind === "attribute" ? caps.maxAttribute : caps.maxSkill) : globalMax;

  if (nextValue === "" || nextValue === null || nextValue === undefined || typeof nextValue === "boolean") {
    return { allowed: false, code: "invalidInteger", sanitizedValue: currentValue };
  }

  const parsed = Number(nextValue);
  if (!Number.isSafeInteger(parsed) || parsed < min) {
    return { allowed: false, code: "invalidInteger", sanitizedValue: currentValue };
  }

  const cur = Number.isSafeInteger(Number(currentValue)) ? Number(currentValue) : 0;

  // Valor inalterado sempre permitido — garante preservação de valores excepcionais do GM ao salvar outros campos
  if (parsed === cur) {
    return { allowed: true, code: null, sanitizedValue: parsed };
  }

  // GM tem liberdade total sobre inteiros >= 0
  if (isGM) {
    return { allowed: true, code: null, sanitizedValue: parsed };
  }

  // Não-GM não pode elevar acima do limite convencional do nível nem elevar valor já extraordinário
  if (parsed > conventionalMax && parsed > cur) {
    const code = cur > globalMax
      ? "extraordinaryGmOnly"
      : (conventionalMax < globalMax
        ? (kind === "attribute" ? "attributeFiveNotAllowed" : "skillFiveNotAllowed")
        : "exceedsConventionalMax");
    return {
      allowed: false,
      code,
      sanitizedValue: cur,
      conventionalMax
    };
  }

  // Em Modo Criação, aplicar regras de orçamento 7/18 (apenas para aumentos)
  if (creationMode && parsed > cur) {
    const check = canChangeStatInCreation(attributes, skills, kind, statId, parsed, budgets);
    if (!check.allowed) {
      return { allowed: false, code: check.code, sanitizedValue: cur, conventionalMax };
    }
  }

  return { allowed: true, code: null, sanitizedValue: parsed };
}

/**
 * Valida regras de criação de personagem (v1.1: 12 Atributos até rank 4 no nível 1,
 * 18 Skills, máx. 1 Skill em 4, sem Skill 5 no nível 1; nível 2+ libera rank 5).
 */
export function validateCreationRules(
  attributes = {},
  skills = {},
  {
    attributeBudget = RULES.creationAttributeBudget,
    skillBudget = RULES.creationSkillBudget,
    level = 1
  } = {}
) {
  const safeLevel = Math.max(1, Math.trunc(Number(level) || 1));
  const caps = getConventionalStatCaps(safeLevel);
  const allowAttributeFive = caps.allowAttributeFive;
  const allowSkillFive = caps.allowSkillFive;
  const spentAttributes = ATTRIBUTE_IDS.reduce((sum, id) => sum + (Number(attributes[id]) || 0), 0);
  const spentSkills = SKILL_IDS.reduce((sum, id) => sum + (Number(skills[id]) || 0), 0);

  const attributesAtFive = ATTRIBUTE_IDS.filter((id) => (Number(attributes[id]) || 0) >= 5);
  const skillsAtFour = SKILL_IDS.filter((id) => (Number(skills[id]) || 0) === 4);
  const skillsAtFive = SKILL_IDS.filter((id) => (Number(skills[id]) || 0) >= 5);

  const remainingAttributes = attributeBudget - spentAttributes;
  const remainingSkills = skillBudget - spentSkills;

  const errors = [];
  const warnings = [];

  if (spentAttributes > attributeBudget) {
    errors.push({ code: "attributeOverBudget", spent: spentAttributes, budget: attributeBudget });
  } else if (remainingAttributes > 0) {
    warnings.push({ code: "attributesRemaining", remaining: remainingAttributes });
  }

  if (!allowAttributeFive && attributesAtFive.length > 0) {
    errors.push({
      code: "attributeFiveNotAllowed",
      attributes: attributesAtFive
    });
  }

  if (spentSkills > skillBudget) {
    errors.push({ code: "skillOverBudget", spent: spentSkills, budget: skillBudget });
  } else if (remainingSkills > 0) {
    warnings.push({ code: "skillsRemaining", remaining: remainingSkills });
  }

  if (safeLevel <= 1 && skillsAtFour.length > RULES.creationMaxSkillsAtFour) {
    errors.push({
      code: "tooManySkillsAtFour",
      count: skillsAtFour.length,
      max: RULES.creationMaxSkillsAtFour,
      skills: skillsAtFour
    });
  }

  if (!allowSkillFive && skillsAtFive.length > 0) {
    errors.push({
      code: "skillFiveNotAllowed",
      skills: skillsAtFive
    });
  }

  return {
    level: safeLevel,
    maxAttribute: caps.maxAttribute,
    maxSkill: caps.maxSkill,
    allowAttributeFive,
    allowSkillFive,
    spentAttributes,
    attributeBudget,
    remainingAttributes,
    spentSkills,
    skillBudget,
    remainingSkills,
    hasAttributeFive: attributesAtFive.length > 0,
    skillsAtFourCount: skillsAtFour.length,
    maxSkillsAtFour: safeLevel <= 1 ? RULES.creationMaxSkillsAtFour : null,
    hasSkillFive: skillsAtFive.length > 0,
    errors,
    warnings,
    isValid: errors.length === 0
  };
}

/**
 * Verifica se uma alteração de Atributo ou Skill é permitida no Modo Criação (para não-GMs).
 * Reduzir um valor é sempre permitido (inclusive para corrigir estados excedidos).
 */
export function canChangeStatInCreation(
  attributes,
  skills,
  kind,
  statId,
  nextValue,
  budgets = {}
) {
  const currentValue = kind === "attribute"
    ? (Number(attributes?.[statId]) || 0)
    : (Number(skills?.[statId]) || 0);

  if (kind === "attribute") {
    if (nextValue < RULES.attributeMin || nextValue > RULES.attributeMax) {
      return { allowed: false, code: "outOfBounds" };
    }
  } else if (kind === "skill") {
    if (nextValue < RULES.skillMin || nextValue > RULES.skillMax) {
      return { allowed: false, code: "outOfBounds" };
    }
  } else {
    return { allowed: false, code: "invalidKind" };
  }

  if (nextValue <= currentValue) {
    return { allowed: true, code: null };
  }

  const safeLevel = Math.max(1, Math.trunc(Number(budgets.level) || 1));
  const caps = getConventionalStatCaps(safeLevel);
  if (kind === "attribute" && !caps.allowAttributeFive && nextValue > caps.maxAttribute) {
    return { allowed: false, code: "attributeFiveNotAllowed" };
  }
  if (kind === "skill" && !caps.allowSkillFive && nextValue > caps.maxSkill) {
    return { allowed: false, code: "skillFiveNotAllowed" };
  }

  const simulatedAttributes = { ...attributes };
  const simulatedSkills = { ...skills };
  if (kind === "attribute") simulatedAttributes[statId] = nextValue;
  else simulatedSkills[statId] = nextValue;

  const validation = validateCreationRules(simulatedAttributes, simulatedSkills, budgets);
  if (!validation.isValid) {
    return { allowed: false, code: validation.errors[0].code };
  }

  return { allowed: true, code: null };
}

export function getDifficultyMeta(difficulty) {
  if (difficulty === null || difficulty === undefined || difficulty === "") {
    return { value: null, id: "none", labelKey: "ECHOES.Difficulties.none" };
  }
  const num = Number(difficulty);
  const preset = ECHOES_CONFIG.difficulties.find((d) => d.value === num);
  if (preset) {
    return { value: preset.value, id: preset.id, labelKey: preset.label };
  }
  return { value: num, id: "custom", labelKey: "ECHOES.Difficulties.custom" };
}

export function buildCheckFormula(terms = []) {
  const parts = [RULES.resolutionDice];
  for (const raw of terms) {
    const val = Number(raw) || 0;
    if (val === 0) continue;
    parts.push(val > 0 ? `+ ${val}` : `- ${Math.abs(val)}`);
  }
  return parts.join(" ");
}

/**
 * @deprecated Depreciado na v3.0 (Decisão D6): `naturalCritBonusDice` não possui
 * efeito operacional na v3.0 (testes não ofensivos não somam dado extra; ataques críticos
 * dobram apenas os dados de dano elegíveis em M2).
 */
export function getConfiguredNaturalCritBonusDice() {
  return 0;
}

/**
 * Lê o bônus experimental configurável do Ataque Inconsequente (padrão +2 no ataque).
 */
export function getConfiguredRecklessAttackBonus() {
  try {
    const val = game?.settings?.get(SYSTEM_ID, "recklessAttackBonus");
    if (Number.isFinite(Number(val))) {
      return Math.max(0, Math.min(6, Math.trunc(Number(val))));
    }
  } catch {
    // fallback fora do Foundry
  }
  return RULES.recklessAttackBonusDefault;
}

/**
 * Avalia estritamente a soma natural dos 2d10 de resolução (Echoes v3.0 — M1.2):
 * - Soma natural 2–3 (1+1, 1+2, 2+1 => 3%): Falha Crítica (falha automática).
 * - Soma natural 19–20 (9+10, 10+9, 10+10 => 3%): Sucesso Crítico (sucesso automático, sem dado extra).
 * - Soma natural 4–18 (94%): resolução convencional.
 * Jamais dispara por soma modificada ou por rolagens fora do motor 2d10 (ex.: Death Save 1d20).
 */
export function evaluateNatural2d10Faces(faces = []) {
  const arr = Array.isArray(faces) ? faces.slice(0, 2).map((f) => Number(f)) : [];
  const valid = arr.length === 2
    && arr.every((n) => Number.isInteger(n) && n >= 1 && n <= RULES.resolutionDieFaces);

  if (!valid) {
    return {
      isNaturalCrit: false,
      isNaturalFumble: false,
      naturalFaces: arr.filter((n) => Number.isFinite(n)).map((n) => Math.trunc(n)),
      naturalSum: null,
      category: "invalid",
      bonusDice: 0,
      bonusFormula: null
    };
  }

  const [d1, d2] = arr;
  const naturalSum = d1 + d2;

  if (naturalSum <= RULES.naturalFumbleMaxSum) {
    return {
      isNaturalCrit: false,
      isNaturalFumble: true,
      naturalFaces: [d1, d2],
      naturalSum,
      category: "fumble",
      bonusDice: 0,
      bonusFormula: null
    };
  }

  if (naturalSum >= RULES.naturalCritMinSum) {
    return {
      isNaturalCrit: true,
      isNaturalFumble: false,
      naturalFaces: [d1, d2],
      naturalSum,
      category: "crit",
      bonusDice: 0,
      bonusFormula: null
    };
  }

  return {
    isNaturalCrit: false,
    isNaturalFumble: false,
    naturalFaces: [d1, d2],
    naturalSum,
    category: "normal",
    bonusDice: 0,
    bonusFormula: null
  };
}

const LEGACY_2D6_GUARDED_CARD_TYPES = new Set([
  "check",
  "npcCheck",
  "attack",
  "initiative",
  "medicineStabilize"
]);

/**
 * Identifica cards históricos originados no motor 2d6 da v2 (Decisão D2 / M1.5).
 * Nunca marca Death Saves (1d20) nem rolagens manuais de dano (`damageManual`, ex.: 2d6 de espada).
 */
export function isLegacy2d6ChatMessage(message) {
  if (!message) return false;
  const flags = message.flags?.[SYSTEM_ID];
  if (!flags || !flags.cardType) return false;
  if (!LEGACY_2D6_GUARDED_CARD_TYPES.has(flags.cardType)) return false;

  if (flags.resolutionEngine === RULES.resolutionDice) return false;
  if (flags.rulesVersion === "3.0" || Number(flags.rulesVersion) >= 3) return false;

  const primaryRoll = Array.isArray(message.rolls) ? message.rolls[0] : null;
  const formula = String(
    primaryRoll?.formula
    || flags.checkCard?.formula
    || flags.attackCard?.attackFormula
    || ""
  );

  if (/\b2d10\b/i.test(formula)) return false;
  if (/\b2d6\b/i.test(formula)) return true;

  const firstDie = Array.isArray(primaryRoll?.dice) ? primaryRoll.dice[0] : null;
  if (firstDie && Number(firstDie.number) === 2 && Number(firstDie.faces) === 6) {
    return true;
  }

  return false;
}

export function evaluateCheckResult(
  total,
  difficulty,
  { isNaturalCrit = false, isNaturalFumble = false } = {}
) {
  const numericTotal = Number(total) || 0;
  const crit = Boolean(isNaturalCrit) && !isNaturalFumble;
  const fumble = Boolean(isNaturalFumble);

  if (difficulty === null || difficulty === undefined || difficulty === "") {
    return {
      total: numericTotal,
      difficulty: null,
      hasDifficulty: false,
      success: fumble ? false : crit ? true : null,
      shifts: 0,
      margin: 0,
      isNaturalCrit: crit,
      isNaturalFumble: fumble,
      autoSuccessBelowDifficulty: false,
      autoFailAboveDifficulty: false
    };
  }

  const numericDiff = Number(difficulty);
  const margin = numericTotal - numericDiff;
  const success = fumble ? false : crit ? true : numericTotal >= numericDiff;
  // M1.3: Em sucessos automáticos abaixo da CD, utilizar 0 Shifts (nunca inventar Shifts extras).
  const shifts = success ? Math.max(0, margin) : 0;

  return {
    total: numericTotal,
    difficulty: numericDiff,
    hasDifficulty: true,
    success,
    shifts,
    margin,
    isNaturalCrit: crit,
    isNaturalFumble: fumble,
    autoSuccessBelowDifficulty: Boolean(crit && numericTotal < numericDiff),
    autoFailAboveDifficulty: Boolean(fumble && numericTotal >= numericDiff)
  };
}

/** A margem e os Shifts também permitem reconstruir a CD do observador. */
export function concealObserverDifficulty(evaluation) {
  return { ...evaluation, difficulty: null, shifts: null, margin: null,
    autoSuccessBelowDifficulty: false, autoFailAboveDifficulty: false };
}

export function formatSigned(value) {
  const num = Number(value) || 0;
  return num >= 0 ? `+${num}` : `${num}`;
}

export function buildBreakdownEntries({
  attributeLabel = null,
  attributeValue = 0,
  skillLabel = null,
  skillValue = 0,
  flatLabel = null,
  flatBonus = 0,
  appliedModifiers = [],
  consequencePenalty = 0,
  consequenceLabel = "Consequências",
  tacticalAdvantageBonus = 0,
  tacticalAdvantageLabel = "Vantagem Tática",
  situationalBonus = 0,
  situationalLabel = "Circunstancial"
} = {}) {
  const entries = [];

  if (attributeLabel) {
    entries.push({ label: attributeLabel, value: Number(attributeValue) || 0, signed: formatSigned(attributeValue) });
  }
  if (skillLabel) {
    entries.push({ label: skillLabel, value: Number(skillValue) || 0, signed: formatSigned(skillValue) });
  }
  if (flatLabel) {
    entries.push({ label: flatLabel, value: Number(flatBonus) || 0, signed: formatSigned(flatBonus) });
  }
  for (const mod of appliedModifiers) {
    entries.push({
      label: mod.giftName ? `${mod.label} (${mod.giftName})` : mod.label,
      value: mod.value,
      signed: formatSigned(mod.value),
      isGift: true
    });
  }
  if (Number(consequencePenalty) !== 0) {
    entries.push({
      label: consequenceLabel,
      value: Number(consequencePenalty),
      signed: formatSigned(consequencePenalty),
      isPenalty: true
    });
  }
  if (Number(tacticalAdvantageBonus) > 0) {
    entries.push({
      label: tacticalAdvantageLabel,
      value: Number(tacticalAdvantageBonus),
      signed: formatSigned(tacticalAdvantageBonus),
      isGift: true
    });
  }
  if (Number(situationalBonus) !== 0) {
    entries.push({
      label: situationalLabel,
      value: Number(situationalBonus),
      signed: formatSigned(situationalBonus)
    });
  }

  return entries;
}

/* ============================================================================
 * Adapters Foundry VTT v14 (foundry.dice.Roll + ChatMessage#applyMode)
 * ============================================================================ */

function extractDieFaces(roll) {
  const faces = [];
  for (const die of roll.dice ?? []) {
    for (const res of die.results ?? []) {
      if (res.active !== false) {
        faces.push(res.result);
      }
    }
  }
  return faces;
}

export async function rollCharacterCheck(
  actor,
  {
    observer = null,
    visibility = null,
    attributeId = null,
    skillId = null,
    difficulty = RULES.defaultDifficulty,
    situationalBonus = 0,
    applyConsequencePenalty = false,
    includeManifestations = true,
    useTacticalAdvantage = false,
    messageMode = null,
    rollMode = null
  } = {}
) {
  if (!actor || actor.type !== "character") {
    throw new Error("rollCharacterCheck requer um Actor do tipo 'character'.");
  }
  if (observer && !game.user.isGM) return null;
  if (warnIfMentallyCollapsed(actor)) return null;
  const forceLimit = resolveActorLucidity(actor) != null;

  const attrValue = attributeId ? validateAttributeValue(actor.system.attributes[attributeId] ?? 0) : 0;
  const skillValue = skillId ? validateSkillValue(actor.system.skills[skillId] ?? 0) : 0;

  const attributeLabel = attributeId
    ? game.i18n.localize(`ECHOES.Attributes.${attributeId}.label`)
    : null;
  const skillLabel = skillId
    ? game.i18n.localize(`ECHOES.Skills.${skillId}`)
    : null;

  const items = Array.from(actor.items ?? []);
  const rawMods = includeManifestations
    ? collectActiveManifestationModifiers(items, {
        effectTypes: ["testBonus", "effectiveAttribute"],
        attributeId,
        skillId
      })
    : [];
  const stacked = resolveStackedModifiers(rawMods);

  const { penalty: consequencePenalty } = getActorHealthPenalty(actor, {
    attributeId, skillId, includeContextual: applyConsequencePenalty
  });

  const sitBonus = Number.isFinite(Number(situationalBonus)) ? Math.trunc(Number(situationalBonus)) : 0;
  const tacticalAdvantageBonus = 0;
  const formula = buildCheckFormula([attrValue, skillValue, stacked.total, consequencePenalty, tacticalAdvantageBonus, sitBonus]);

  const roll = new foundry.dice.Roll(formula);
  await roll.evaluate();

  const faces = extractDieFaces(roll);
  const natEval = evaluateNatural2d10Faces(faces);
  const finalTotal = roll.total;
  let evaluation = evaluateCheckResult(finalTotal, difficulty, {
    isNaturalCrit: natEval.isNaturalCrit,
    isNaturalFumble: natEval.isNaturalFumble
  });
  const diffMeta = getDifficultyMeta(evaluation.difficulty);

  const titleParts = [attributeLabel, skillLabel].filter(Boolean);
  const checkTitle = titleParts.length > 0
    ? titleParts.join(" + ")
    : game.i18n.localize("ECHOES.Rolls.genericCheck");

  const breakdown = buildBreakdownEntries({
    attributeLabel,
    attributeValue: attrValue,
    skillLabel,
    skillValue,
    appliedModifiers: stacked.applied,
    consequencePenalty,
    consequenceLabel: game.i18n.localize("ECHOES.V1.sequelasTitle"),
    tacticalAdvantageBonus,
    tacticalAdvantageLabel: game.i18n.localize("ECHOES.TacticalAnalysis.advantageLabel"),
    situationalBonus: sitBonus,
    situationalLabel: game.i18n.localize("ECHOES.Rolls.situationalBonus")
  });

  const activeMessageMode = messageMode || rollMode || getCurrentMessageMode();
  if (observer) evaluation = concealObserverDifficulty(evaluation);
  const checkCardState = {
    stealth: skillId === "stealth",
    observer,
    actorName: actor.name,
    actorImg: actor.img,
    checkTitle,
    subtitle: game.i18n.localize("ECHOES.Rolls.testCardSubtitle"),
    formula,
    faces,
    naturalSum: natEval.naturalSum,
    critBonusFaces: [],
    isNaturalCrit: natEval.isNaturalCrit,
    isNaturalFumble: natEval.isNaturalFumble,
    autoSuccessBelowDifficulty: evaluation.autoSuccessBelowDifficulty,
    critBonusFormula: null,
    critBonusTotal: 0,
    tacticalAdvantageBonus,
    total: finalTotal,
    baseBreakdown: breakdown,
    breakdown,
    suppressedModifiers: stacked.suppressed,
    hasDifficulty: evaluation.hasDifficulty,
    difficulty: evaluation.difficulty,
    difficultyLabel: observer ? "" : game.i18n.localize(diffMeta.labelKey),
    success: evaluation.success,
    shifts: evaluation.shifts,
    canRerollWithPd: true,
    forceLimit,
    hasGmReroll: false,
    resolutionEngine: RULES.resolutionDice
  };
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/roll-card.hbs",
    checkCardState
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: [roll],
      content,
      flags: {
        echoes: {
          cardType: "check",
          forceLimit,
          resolutionEngine: RULES.resolutionDice,
          rulesVersion: "3.0",
          actorId: actor.id,
          actorUuid: actor.uuid,
          attributeId,
          skillId,
          difficulty: evaluation.difficulty,
          baseTotal: roll.total,
          critBonusTotal: 0,
          total: finalTotal,
          naturalFaces: natEval.naturalFaces,
          naturalSum: natEval.naturalSum,
          isNaturalCrit: natEval.isNaturalCrit,
          isNaturalFumble: natEval.isNaturalFumble,
          critBonusFormula: null,
          tacticalAdvantageBonus,
          success: evaluation.success,
          shifts: evaluation.shifts,
          checkCard: checkCardState
        }
      }
    },
    activeMessageMode, visibility
  );

  return { roll, critBonusRoll: null, naturalCrit: natEval, evaluation, message };
}

export async function rollNpcBonusCheck(
  actor,
  {
    label = "",
    bonus = 0,
    difficulty = RULES.defaultDifficulty,
    situationalBonus = 0,
    applyConsequencePenalty = false,
    messageMode = null,
    rollMode = null
  } = {}
) {
  if (!actor || actor.type !== "npc") {
    throw new Error("rollNpcBonusCheck requer um Actor do tipo 'npc'.");
  }
  if (warnIfMentallyCollapsed(actor)) return null;

  const flatBonus = Math.trunc(Number(bonus) || 0);
  const sitBonus = Math.trunc(Number(situationalBonus) || 0);
  const { penalty: consequencePenalty } = getActorHealthPenalty(actor, { includeContextual: applyConsequencePenalty });
  const formula = buildCheckFormula([flatBonus, consequencePenalty, sitBonus]);

  const roll = new foundry.dice.Roll(formula);
  await roll.evaluate();

  const faces = extractDieFaces(roll);
  const natEval = evaluateNatural2d10Faces(faces);
  const finalTotal = roll.total;
  const evaluation = evaluateCheckResult(finalTotal, difficulty, {
    isNaturalCrit: natEval.isNaturalCrit,
    isNaturalFumble: natEval.isNaturalFumble
  });
  const diffMeta = getDifficultyMeta(evaluation.difficulty);
  const checkTitle = label || game.i18n.localize("ECHOES.Npc.bonusChecks");

  const breakdown = buildBreakdownEntries({
    flatLabel: checkTitle,
    flatBonus,
    consequencePenalty,
    consequenceLabel: game.i18n.localize("ECHOES.Health.label"),
    situationalBonus: sitBonus,
    situationalLabel: game.i18n.localize("ECHOES.Rolls.situationalBonus")
  });

  const activeMessageMode = messageMode || rollMode || getCurrentMessageMode();
  const checkCardState = {
    actorName: actor.name,
    actorImg: actor.img,
    checkTitle,
    subtitle: game.i18n.localize("ECHOES.Rolls.npcCheckSubtitle"),
    formula,
    faces,
    naturalSum: natEval.naturalSum,
    critBonusFaces: [],
    isNaturalCrit: natEval.isNaturalCrit,
    isNaturalFumble: natEval.isNaturalFumble,
    autoSuccessBelowDifficulty: evaluation.autoSuccessBelowDifficulty,
    critBonusFormula: null,
    critBonusTotal: 0,
    total: finalTotal,
    baseBreakdown: breakdown,
    breakdown,
    suppressedModifiers: [],
    hasDifficulty: evaluation.hasDifficulty,
    difficulty: evaluation.difficulty,
    difficultyLabel: game.i18n.localize(diffMeta.labelKey),
    success: evaluation.success,
    shifts: evaluation.shifts,
    hasGmReroll: false,
    resolutionEngine: RULES.resolutionDice
  };
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/roll-card.hbs",
    checkCardState
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: [roll],
      content,
      flags: {
        echoes: {
          cardType: "npcCheck",
          resolutionEngine: RULES.resolutionDice,
          rulesVersion: "3.0",
          actorId: actor.id,
          difficulty: evaluation.difficulty,
          baseTotal: roll.total,
          critBonusTotal: 0,
          total: finalTotal,
          naturalFaces: natEval.naturalFaces,
          naturalSum: natEval.naturalSum,
          isNaturalCrit: natEval.isNaturalCrit,
          isNaturalFumble: natEval.isNaturalFumble,
          success: evaluation.success,
          shifts: evaluation.shifts,
          checkCard: checkCardState
        }
      }
    },
    activeMessageMode
  );

  return { roll, critBonusRoll: null, naturalCrit: natEval, evaluation, message };
}

export async function rollActorInitiative(actor) {
  if (!actor || warnIfMentallyCollapsed(actor)) return null;

  const combat = game.combat;
  if (combat) {
    const tokenId = actor.token?.id ?? null;
    const combatant = combat.combatants.find((c) =>
      tokenId ? c.tokenId === tokenId : c.actorId === actor.id
    );
    if (combatant) {
      await combat.rollInitiative([combatant.id]);
      return { combatant };
    }
  }

  const initBonus = Number(actor.getRollData()?.initiativeBonus) || 0;
  const formula = buildCheckFormula([initBonus]);
  const roll = new foundry.dice.Roll(formula);
  await roll.evaluate();

  const faces = extractDieFaces(roll);
  const breakdown = actor.type === "character"
    ? [
        {
          label: game.i18n.localize("ECHOES.Attributes.reflexes.label"),
          value: Number(actor.system.attributes.reflexes) || 0,
          signed: formatSigned(actor.system.attributes.reflexes)
        },
        {
          label: game.i18n.localize("ECHOES.Attributes.intellect.label"),
          value: Number(actor.system.attributes.intellect) || 0,
          signed: formatSigned(actor.system.attributes.intellect)
        },
        ...(Number(actor.system.derived?.initiativeManifestation)
          ? [
              {
                label: game.i18n.localize("ECHOES.Effects.Items.amplifyInitiative.label"),
                value: Number(actor.system.derived.initiativeManifestation),
                signed: formatSigned(actor.system.derived.initiativeManifestation),
                isGift: true
              }
            ]
          : [])
      ]
    : [
        {
          label: game.i18n.localize("ECHOES.Header.initiative"),
          value: initBonus,
          signed: formatSigned(initBonus)
        }
      ];

  const activeMessageMode = getCurrentMessageMode();
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/roll-card.hbs",
    {
      actorName: actor.name,
      actorImg: actor.img,
      checkTitle: game.i18n.localize("ECHOES.Header.initiative"),
      subtitle: game.i18n.localize("ECHOES.Rolls.initiativeSubtitle"),
      formula,
      faces,
      total: roll.total,
      breakdown,
      suppressedModifiers: [],
      hasDifficulty: false,
      difficulty: null,
      difficultyLabel: "",
      success: null,
      shifts: 0
    }
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: [roll],
      content,
      flags: {
        echoes: {
          cardType: "initiative",
          resolutionEngine: RULES.resolutionDice,
          rulesVersion: "3.0",
          actorId: actor.id,
          total: roll.total
        }
      }
    },
    activeMessageMode
  );

  return { roll, message };
}
