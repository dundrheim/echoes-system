import { ATTRIBUTE_IDS, SKILL_IDS, RULES, SYSTEM_ID } from "../constants.mjs";
import { ECHOES_CONFIG } from "../config.mjs";
import {
  collectActiveManifestationModifiers,
  resolveStackedModifiers,
  getConsequencePenalty
} from "./modifiers.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";

/**
 * Serviço de rolagens 2d6, dificuldades, regras de criação 7/18, validação de stats
 * extraordinários (GM) e cards de chat (Foundry VTT v14 — Echoes v0.3.0).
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
  const conventionalMax = kind === "attribute" ? RULES.attributeMax : RULES.skillMax;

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

  // Não-GM não pode elevar acima do limite convencional nem elevar valor já extraordinário
  if (parsed > conventionalMax && parsed > cur) {
    return {
      allowed: false,
      code: cur > conventionalMax ? "extraordinaryGmOnly" : "exceedsConventionalMax",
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
  const allowAttributeFive = safeLevel >= 2;
  const allowSkillFive = safeLevel >= 2;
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

  if (!allowSkillFive && skillsAtFour.length > RULES.creationMaxSkillsAtFour) {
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
    maxSkillsAtFour: allowSkillFive ? null : RULES.creationMaxSkillsAtFour,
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
  if (kind === "attribute" && safeLevel <= 1 && nextValue > RULES.creationMaxAttribute) {
    return { allowed: false, code: "attributeFiveNotAllowed" };
  }
  if (kind === "skill" && safeLevel <= 1 && nextValue > RULES.creationMaxSkill) {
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
  const parts = ["2d6"];
  for (const raw of terms) {
    const val = Number(raw) || 0;
    if (val === 0) continue;
    parts.push(val > 0 ? `+ ${val}` : `- ${Math.abs(val)}`);
  }
  return parts.join(" ");
}

/**
 * Lê a quantidade configurada de dados bônus para Crítico Natural (6,6): 1 (+1d6 padrão) ou 2 (+2d6 experimental).
 */
export function getConfiguredNaturalCritBonusDice() {
  try {
    const val = game?.settings?.get(SYSTEM_ID, "naturalCritBonusDice");
    const num = Math.trunc(Number(val));
    if (num === 1 || num === 2) return num;
  } catch {
    // fallback fora do Foundry
  }
  return RULES.naturalCritBonusDiceDefault;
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
 * Avalia estritamente os 2 dados naturais originais de uma rolagem 2d6 (Echoes v1.0 — Seção 6):
 * - `[6, 6]` => Crítico Natural (`isNaturalCrit: true`, `+1d6` padrão ou `+2d6` experimental, nunca explode).
 * - `[1, 1]` => Falha Crítica Natural (`isNaturalFumble: true`, falha automática + complicação narrativa do GM).
 * - Nunca dispara por soma modificada (ex.: 5 + 5 + 2 = 12 não é 6,6) nem em Death Save (1d20).
 */
export function evaluateNatural2d6Faces(faces = [], { bonusDice = RULES.naturalCritBonusDiceDefault } = {}) {
  const arr = Array.isArray(faces) ? faces.slice(0, 2).map((f) => Math.trunc(Number(f))) : [];
  if (arr.length < 2 || arr.some((n) => !Number.isFinite(n))) {
    return {
      isNaturalCrit: false,
      isNaturalFumble: false,
      naturalFaces: arr,
      bonusDice: 0,
      bonusFormula: null
    };
  }
  const [d1, d2] = arr;
  if (d1 === 6 && d2 === 6) {
    const count = Math.max(1, Math.min(2, Math.trunc(Number(bonusDice) || RULES.naturalCritBonusDiceDefault)));
    return {
      isNaturalCrit: true,
      isNaturalFumble: false,
      naturalFaces: [d1, d2],
      bonusDice: count,
      bonusFormula: `${count}d6`
    };
  }
  if (d1 === 1 && d2 === 1) {
    return {
      isNaturalCrit: false,
      isNaturalFumble: true,
      naturalFaces: [d1, d2],
      bonusDice: 0,
      bonusFormula: null
    };
  }
  return {
    isNaturalCrit: false,
    isNaturalFumble: false,
    naturalFaces: [d1, d2],
    bonusDice: 0,
    bonusFormula: null
  };
}

export function evaluateCheckResult(total, difficulty, { isNaturalFumble = false } = {}) {
  const numericTotal = Number(total) || 0;
  if (difficulty === null || difficulty === undefined || difficulty === "") {
    return {
      total: numericTotal,
      difficulty: null,
      hasDifficulty: false,
      success: isNaturalFumble ? false : null,
      shifts: 0,
      margin: 0,
      isNaturalFumble: Boolean(isNaturalFumble)
    };
  }

  const numericDiff = Number(difficulty);
  const success = isNaturalFumble ? false : numericTotal >= numericDiff;
  const shifts = success ? Math.max(0, numericTotal - numericDiff) : 0;

  return {
    total: numericTotal,
    difficulty: numericDiff,
    hasDifficulty: true,
    success,
    shifts,
    margin: numericTotal - numericDiff,
    isNaturalFumble: Boolean(isNaturalFumble)
  };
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
    attributeId = null,
    skillId = null,
    difficulty = 10,
    situationalBonus = 0,
    applyConsequencePenalty = false,
    includeManifestations = true,
    messageMode = null,
    rollMode = null
  } = {}
) {
  if (!actor || actor.type !== "character") {
    throw new Error("rollCharacterCheck requer um Actor do tipo 'character'.");
  }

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

  const activeSequelas = Array.isArray(actor.system.sequelas)
    ? actor.system.sequelas.filter((s) => s && s.active !== false)
    : [];
  const woundData = activeSequelas.length > 0
    ? getConsequencePenalty(activeSequelas, skillId, { attributeId })
    : getConsequencePenalty(actor.system.wounds, skillId, { attributeId });
  const consequencePenalty = applyConsequencePenalty ? woundData.penalty : 0;

  const sitBonus = Number.isFinite(Number(situationalBonus)) ? Math.trunc(Number(situationalBonus)) : 0;
  const formula = buildCheckFormula([attrValue, skillValue, stacked.total, consequencePenalty, sitBonus]);

  const roll = new foundry.dice.Roll(formula);
  await roll.evaluate();

  const faces = extractDieFaces(roll);
  const critDiceSetting = getConfiguredNaturalCritBonusDice();
  const natEval = evaluateNatural2d6Faces(faces, { bonusDice: critDiceSetting });

  let critBonusRoll = null;
  let critBonusFaces = [];
  let critBonusTotal = 0;
  if (natEval.isNaturalCrit && natEval.bonusFormula) {
    critBonusRoll = new foundry.dice.Roll(natEval.bonusFormula);
    await critBonusRoll.evaluate();
    critBonusFaces = extractDieFaces(critBonusRoll);
    critBonusTotal = Number(critBonusRoll.total) || 0;
  }

  const finalTotal = roll.total + critBonusTotal;
  const evaluation = evaluateCheckResult(finalTotal, difficulty, {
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
    situationalBonus: sitBonus,
    situationalLabel: game.i18n.localize("ECHOES.Rolls.situationalBonus")
  });
  if (natEval.isNaturalCrit && critBonusTotal > 0) {
    breakdown.push({
      label: `${game.i18n.localize("ECHOES.V1.naturalCritLabel")} (+${natEval.bonusFormula})`,
      value: critBonusTotal,
      signed: formatSigned(critBonusTotal),
      isGift: true,
      isCritBonus: true
    });
  }

  const activeMessageMode = messageMode || rollMode || getCurrentMessageMode();
  const checkCardState = {
    actorName: actor.name,
    actorImg: actor.img,
    checkTitle,
    subtitle: game.i18n.localize("ECHOES.Rolls.testCardSubtitle"),
    formula,
    faces,
    critBonusFaces,
    isNaturalCrit: natEval.isNaturalCrit,
    isNaturalFumble: natEval.isNaturalFumble,
    critBonusFormula: natEval.bonusFormula,
    critBonusTotal,
    total: finalTotal,
    baseBreakdown: breakdown.filter((b) => !b.isCritBonus),
    breakdown,
    suppressedModifiers: stacked.suppressed,
    hasDifficulty: evaluation.hasDifficulty,
    difficulty: evaluation.difficulty,
    difficultyLabel: game.i18n.localize(diffMeta.labelKey),
    success: evaluation.success,
    shifts: evaluation.shifts,
    canRerollWithPd: true,
    hasGmReroll: false
  };
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/roll-card.hbs",
    checkCardState
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: critBonusRoll ? [roll, critBonusRoll] : [roll],
      content,
      flags: {
        echoes: {
          cardType: "check",
          actorId: actor.id,
          actorUuid: actor.uuid,
          attributeId,
          skillId,
          difficulty: evaluation.difficulty,
          baseTotal: roll.total,
          critBonusTotal,
          total: finalTotal,
          naturalFaces: natEval.naturalFaces,
          isNaturalCrit: natEval.isNaturalCrit,
          isNaturalFumble: natEval.isNaturalFumble,
          critBonusFormula: natEval.bonusFormula,
          success: evaluation.success,
          shifts: evaluation.shifts,
          checkCard: checkCardState
        }
      }
    },
    activeMessageMode
  );

  return { roll, critBonusRoll, naturalCrit: natEval, evaluation, message };
}

export async function rollNpcBonusCheck(
  actor,
  {
    label = "",
    bonus = 0,
    difficulty = 10,
    situationalBonus = 0,
    messageMode = null,
    rollMode = null
  } = {}
) {
  if (!actor || actor.type !== "npc") {
    throw new Error("rollNpcBonusCheck requer um Actor do tipo 'npc'.");
  }

  const flatBonus = Math.trunc(Number(bonus) || 0);
  const sitBonus = Math.trunc(Number(situationalBonus) || 0);
  const formula = buildCheckFormula([flatBonus, sitBonus]);

  const roll = new foundry.dice.Roll(formula);
  await roll.evaluate();

  const faces = extractDieFaces(roll);
  const natEval = evaluateNatural2d6Faces(faces, { bonusDice: getConfiguredNaturalCritBonusDice() });
  let critBonusRoll = null;
  let critBonusFaces = [];
  let critBonusTotal = 0;
  if (natEval.isNaturalCrit && natEval.bonusFormula) {
    critBonusRoll = new foundry.dice.Roll(natEval.bonusFormula);
    await critBonusRoll.evaluate();
    critBonusFaces = extractDieFaces(critBonusRoll);
    critBonusTotal = Number(critBonusRoll.total) || 0;
  }

  const finalTotal = roll.total + critBonusTotal;
  const evaluation = evaluateCheckResult(finalTotal, difficulty, {
    isNaturalFumble: natEval.isNaturalFumble
  });
  const diffMeta = getDifficultyMeta(evaluation.difficulty);
  const checkTitle = label || game.i18n.localize("ECHOES.Npc.bonusChecks");

  const breakdown = buildBreakdownEntries({
    flatLabel: checkTitle,
    flatBonus,
    situationalBonus: sitBonus,
    situationalLabel: game.i18n.localize("ECHOES.Rolls.situationalBonus")
  });
  if (natEval.isNaturalCrit && critBonusTotal > 0) {
    breakdown.push({
      label: `${game.i18n.localize("ECHOES.V1.naturalCritLabel")} (+${natEval.bonusFormula})`,
      value: critBonusTotal,
      signed: formatSigned(critBonusTotal),
      isGift: true,
      isCritBonus: true
    });
  }

  const activeMessageMode = messageMode || rollMode || getCurrentMessageMode();
  const checkCardState = {
    actorName: actor.name,
    actorImg: actor.img,
    checkTitle,
    subtitle: game.i18n.localize("ECHOES.Rolls.npcCheckSubtitle"),
    formula,
    faces,
    critBonusFaces,
    isNaturalCrit: natEval.isNaturalCrit,
    isNaturalFumble: natEval.isNaturalFumble,
    critBonusFormula: natEval.bonusFormula,
    critBonusTotal,
    total: finalTotal,
    baseBreakdown: breakdown.filter((b) => !b.isCritBonus),
    breakdown,
    suppressedModifiers: [],
    hasDifficulty: evaluation.hasDifficulty,
    difficulty: evaluation.difficulty,
    difficultyLabel: game.i18n.localize(diffMeta.labelKey),
    success: evaluation.success,
    shifts: evaluation.shifts,
    hasGmReroll: false
  };
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/roll-card.hbs",
    checkCardState
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: critBonusRoll ? [roll, critBonusRoll] : [roll],
      content,
      flags: {
        echoes: {
          cardType: "npcCheck",
          actorId: actor.id,
          difficulty: evaluation.difficulty,
          baseTotal: roll.total,
          critBonusTotal,
          total: finalTotal,
          naturalFaces: natEval.naturalFaces,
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

  return { roll, critBonusRoll, naturalCrit: natEval, evaluation, message };
}

export async function rollActorInitiative(actor) {
  if (!actor) return null;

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
          label: game.i18n.localize("ECHOES.Skills.perception"),
          value: Number(actor.system.skills.perception) || 0,
          signed: formatSigned(actor.system.skills.perception)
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
          actorId: actor.id,
          total: roll.total
        }
      }
    },
    activeMessageMode
  );

  return { roll, message };
}
