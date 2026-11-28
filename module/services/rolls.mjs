import { ATTRIBUTE_IDS, SKILL_IDS, RULES } from "../constants.mjs";
import { ECHOES_CONFIG } from "../config.mjs";
import {
  collectActiveManifestationModifiers,
  resolveStackedModifiers,
  getConsequencePenalty
} from "./modifiers.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";

/**
 * Serviço de rolagens 2d6, dificuldades, regras de criação 7/18 e cards de chat.
 * Funções puras na metade superior (testáveis fora do Foundry) e adapters Foundry v13 abaixo.
 */

export function validateAttributeValue(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < RULES.attributeMin || num > RULES.attributeMax) {
    throw new RangeError(
      `Valor de atributo inválido (${value}): deve ser inteiro entre ${RULES.attributeMin} e ${RULES.attributeMax}.`
    );
  }
  return num;
}

export function validateSkillValue(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < RULES.skillMin || num > RULES.skillMax) {
    throw new RangeError(
      `Valor de Skill inválido (${value}): deve ser inteiro entre ${RULES.skillMin} e ${RULES.skillMax}.`
    );
  }
  return num;
}

/**
 * Valida regras de criação de personagem (protótipo: 7 Atributos, 18 Skills, máx. 1 Skill em 4, sem Skill 5).
 */
export function validateCreationRules(
  attributes = {},
  skills = {},
  {
    attributeBudget = RULES.creationAttributeBudget,
    skillBudget = RULES.creationSkillBudget
  } = {}
) {
  const spentAttributes = ATTRIBUTE_IDS.reduce((sum, id) => sum + (Number(attributes[id]) || 0), 0);
  const spentSkills = SKILL_IDS.reduce((sum, id) => sum + (Number(skills[id]) || 0), 0);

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

  if (spentSkills > skillBudget) {
    errors.push({ code: "skillOverBudget", spent: spentSkills, budget: skillBudget });
  } else if (remainingSkills > 0) {
    warnings.push({ code: "skillsRemaining", remaining: remainingSkills });
  }

  if (skillsAtFour.length > RULES.creationMaxSkillsAtFour) {
    errors.push({
      code: "tooManySkillsAtFour",
      count: skillsAtFour.length,
      max: RULES.creationMaxSkillsAtFour,
      skills: skillsAtFour
    });
  }

  if (skillsAtFive.length > 0) {
    errors.push({
      code: "skillFiveNotAllowed",
      skills: skillsAtFive
    });
  }

  return {
    spentAttributes,
    attributeBudget,
    remainingAttributes,
    spentSkills,
    skillBudget,
    remainingSkills,
    skillsAtFourCount: skillsAtFour.length,
    maxSkillsAtFour: RULES.creationMaxSkillsAtFour,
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

  // Reduzir ou manter sempre permitido
  if (nextValue <= currentValue) {
    return { allowed: true, code: null };
  }

  if (kind === "skill" && nextValue > RULES.creationMaxSkill) {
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

/**
 * Classifica o grau de dificuldade conforme tabela do protótipo Alpha.
 */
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

/**
 * Monta fórmula limpa para o motor `Roll` do Foundry (ex.: "2d6 + 2 + 3 - 1").
 */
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
 * Avalia sucesso e shifts de um teste 2d6 conforme seção 8 da SPEC.
 * Sem críticos arbitrários em 2 ou 12.
 */
export function evaluateCheckResult(total, difficulty) {
  const numericTotal = Number(total) || 0;
  if (difficulty === null || difficulty === undefined || difficulty === "") {
    return {
      total: numericTotal,
      difficulty: null,
      hasDifficulty: false,
      success: null,
      shifts: 0,
      margin: 0
    };
  }

  const numericDiff = Number(difficulty);
  const success = numericTotal >= numericDiff;
  const shifts = success ? Math.max(0, numericTotal - numericDiff) : 0;

  return {
    total: numericTotal,
    difficulty: numericDiff,
    hasDifficulty: true,
    success,
    shifts,
    margin: numericTotal - numericDiff
  };
}

/**
 * Formata bônus com sinal explícito (+2 / -1 / +0).
 */
export function formatSigned(value) {
  const num = Number(value) || 0;
  return num >= 0 ? `+${num}` : `${num}`;
}

/**
 * Constrói lista discriminada de bônus/penalidades para o card de chat.
 */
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

/**
 * Executa um teste de Personagem Jogador usando `foundry.dice.Roll` do Foundry v14
 * e publica o card formatado no chat preservando o modo de visibilidade (`messageMode`).
 */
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

  // Manifestações aplicáveis (maior bônus por categoria)
  const items = Array.from(actor.items ?? []);
  const rawMods = includeManifestations
    ? collectActiveManifestationModifiers(items, {
        effectTypes: ["testBonus", "effectiveAttribute"],
        attributeId,
        skillId
      })
    : [];
  const stacked = resolveStackedModifiers(rawMods);

  // Penalidade contextual de consequências (máx. -2)
  const woundData = getConsequencePenalty(actor.system.wounds, skillId);
  const consequencePenalty = applyConsequencePenalty ? woundData.penalty : 0;

  const sitBonus = Number.isFinite(Number(situationalBonus)) ? Math.trunc(Number(situationalBonus)) : 0;
  const formula = buildCheckFormula([attrValue, skillValue, stacked.total, consequencePenalty, sitBonus]);

  const roll = new foundry.dice.Roll(formula);
  await roll.evaluate();

  const faces = extractDieFaces(roll);
  const evaluation = evaluateCheckResult(roll.total, difficulty);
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
    consequenceLabel: game.i18n.localize("ECHOES.Header.consequences"),
    situationalBonus: sitBonus,
    situationalLabel: game.i18n.localize("ECHOES.Rolls.situationalBonus")
  });

  const activeMessageMode = messageMode || rollMode || getCurrentMessageMode();
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/roll-card.hbs",
    {
      actorName: actor.name,
      actorImg: actor.img,
      checkTitle,
      subtitle: game.i18n.localize("ECHOES.Rolls.testCardSubtitle"),
      formula,
      faces,
      total: roll.total,
      breakdown,
      suppressedModifiers: stacked.suppressed,
      hasDifficulty: evaluation.hasDifficulty,
      difficulty: evaluation.difficulty,
      difficultyLabel: game.i18n.localize(diffMeta.labelKey),
      success: evaluation.success,
      shifts: evaluation.shifts
    }
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: [roll],
      content,
      flags: {
        echoes: {
          cardType: "check",
          actorId: actor.id,
          attributeId,
          skillId,
          difficulty: evaluation.difficulty,
          total: roll.total,
          success: evaluation.success,
          shifts: evaluation.shifts
        }
      }
    },
    activeMessageMode
  );

  return { roll, evaluation, message };
}

/**
 * Executa um teste notável de NPC usando bônus pronto (`2d6 + bonusPronto + mods`).
 */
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
  const evaluation = evaluateCheckResult(roll.total, difficulty);
  const diffMeta = getDifficultyMeta(evaluation.difficulty);
  const checkTitle = label || game.i18n.localize("ECHOES.Npc.bonusChecks");

  const breakdown = buildBreakdownEntries({
    flatLabel: checkTitle,
    flatBonus,
    situationalBonus: sitBonus,
    situationalLabel: game.i18n.localize("ECHOES.Rolls.situationalBonus")
  });

  const activeMessageMode = messageMode || rollMode || getCurrentMessageMode();
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/roll-card.hbs",
    {
      actorName: actor.name,
      actorImg: actor.img,
      checkTitle,
      subtitle: game.i18n.localize("ECHOES.Rolls.npcCheckSubtitle"),
      formula,
      faces,
      total: roll.total,
      breakdown,
      suppressedModifiers: [],
      hasDifficulty: evaluation.hasDifficulty,
      difficulty: evaluation.difficulty,
      difficultyLabel: game.i18n.localize(diffMeta.labelKey),
      success: evaluation.success,
      shifts: evaluation.shifts
    }
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: [roll],
      content,
      flags: {
        echoes: {
          cardType: "npcCheck",
          actorId: actor.id,
          difficulty: evaluation.difficulty,
          total: roll.total,
          success: evaluation.success,
          shifts: evaluation.shifts
        }
      }
    },
    activeMessageMode
  );

  return { roll, evaluation, message };
}

/**
 * Rola iniciativa do ator:
 * - Se houver Combat ativo com o ator/token participante, integra com o Combat Tracker v14.
 * - Caso contrário, rola 2d6 + initiativeBonus com `foundry.dice.Roll` e envia card ao chat.
 */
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
        }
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
