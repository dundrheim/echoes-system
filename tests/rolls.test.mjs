import test from "node:test";
import assert from "node:assert/strict";
import {
  validateAttributeValue,
  validateSkillValue,
  validateCreationRules,
  canChangeStatInCreation,
  getDifficultyMeta,
  buildCheckFormula,
  evaluateCheckResult
} from "../module/services/rolls.mjs";
import {
  collectActiveManifestationModifiers,
  resolveStackedModifiers,
  getConsequencePenalty
} from "../module/services/modifiers.mjs";

test("Validação de limites de Atributos (0..3) e Skills (0..5)", () => {
  assert.equal(validateAttributeValue(0), 0);
  assert.equal(validateAttributeValue(3), 3);
  assert.throws(() => validateAttributeValue(-1), RangeError);
  assert.throws(() => validateAttributeValue(4), RangeError);
  assert.throws(() => validateAttributeValue(1.5), RangeError);

  assert.equal(validateSkillValue(0), 0);
  assert.equal(validateSkillValue(5), 5);
  assert.throws(() => validateSkillValue(-1), RangeError);
  assert.throws(() => validateSkillValue(6), RangeError);
  assert.throws(() => validateSkillValue(2.2), RangeError);
});

test("Avaliação de teste 2d6: empate acerta com 0 shifts, falha não gera shifts", () => {
  assert.deepEqual(evaluateCheckResult(10, 10), {
    total: 10,
    difficulty: 10,
    hasDifficulty: true,
    success: true,
    shifts: 0,
    margin: 0
  });

  assert.deepEqual(evaluateCheckResult(9, 10), {
    total: 9,
    difficulty: 10,
    hasDifficulty: true,
    success: false,
    shifts: 0,
    margin: -1
  });

  assert.deepEqual(evaluateCheckResult(14, 10), {
    total: 14,
    difficulty: 10,
    hasDifficulty: true,
    success: true,
    shifts: 4,
    margin: 4
  });

  const open = evaluateCheckResult(11, null);
  assert.equal(open.hasDifficulty, false);
  assert.equal(open.success, null);
  assert.equal(open.shifts, 0);
});

test("Dificuldades protótipo (7/10/13/16/19/22) e customizada", () => {
  assert.equal(getDifficultyMeta(7).id, "easy");
  assert.equal(getDifficultyMeta(10).id, "standard");
  assert.equal(getDifficultyMeta(13).id, "hard");
  assert.equal(getDifficultyMeta(16).id, "extreme");
  assert.equal(getDifficultyMeta(19).id, "legendary");
  assert.equal(getDifficultyMeta(22).id, "supernatural");
  assert.equal(getDifficultyMeta(15).id, "custom");
  assert.equal(getDifficultyMeta(null).id, "none");
});

test("buildCheckFormula formata termos positivos, negativos e omite zeros", () => {
  assert.equal(buildCheckFormula([0, 0]), "2d6");
  assert.equal(buildCheckFormula([2, 3, 0, -1, 2]), "2d6 + 2 + 3 - 1 + 2");
});

test("Regras de criação 7/18: aceita distribuição válida com uma Skill em 4", () => {
  const attrs = { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 };
  const skills = {
    ranged: 4,
    perception: 3,
    athletics: 3,
    stealth: 3,
    investigation: 3,
    medicine: 2
  };
  const res = validateCreationRules(attrs, skills);
  assert.equal(res.isValid, true);
  assert.equal(res.errors.length, 0);
  assert.equal(res.warnings.length, 0);
  assert.equal(res.skillsAtFourCount, 1);
});

test("Regras de criação 7/18: rejeita orçamento excedido, duas Skills em 4 e Skill 5", () => {
  const overAttrs = { physical: 3, reflexes: 3, intellect: 2, presence: 0, spirit: 0 };
  assert.equal(validateCreationRules(overAttrs, {}).errors[0].code, "attributeOverBudget");

  const twoFours = { ranged: 4, melee: 4 };
  assert.ok(validateCreationRules({}, twoFours).errors.some((e) => e.code === "tooManySkillsAtFour"));

  const skillFive = { ranged: 5 };
  assert.ok(validateCreationRules({}, skillFive).errors.some((e) => e.code === "skillFiveNotAllowed"));

  // canChangeStatInCreation permite reduzir mesmo se inválido, mas bloqueia subir acima do limite
  assert.equal(canChangeStatInCreation(overAttrs, {}, "attribute", "physical", 2).allowed, true);
  assert.equal(canChangeStatInCreation({}, { ranged: 4, melee: 3 }, "skill", "melee", 4).allowed, false);
  assert.equal(canChangeStatInCreation({}, { ranged: 4 }, "skill", "ranged", 5).allowed, false);
});

test("Modificadores de Manifestações: respeita Dom ativo, escopo e não empilha mesma categoria", () => {
  const items = [
    { id: "g1", type: "gift", name: "Supervelocidade", system: { active: true } },
    { id: "g2", type: "gift", name: "Dom Desligado", system: { active: false } },
    {
      id: "m1",
      type: "manifestation",
      name: "Reflexo Menor",
      system: { giftId: "g1", active: true, effectType: "testBonus", bonus: 1, attributeScope: "reflexes", skillScope: [] }
    },
    {
      id: "m2",
      type: "manifestation",
      name: "Reflexo Maior",
      system: { giftId: "g1", active: true, effectType: "testBonus", bonus: 2, attributeScope: "reflexes", skillScope: [] }
    },
    {
      id: "m3",
      type: "manifestation",
      name: "Bônus de Dom Inativo",
      system: { giftId: "g2", active: true, effectType: "testBonus", bonus: 3, attributeScope: "reflexes", skillScope: [] }
    },
    {
      id: "m4",
      type: "manifestation",
      name: "Escopo Outra Skill",
      system: { giftId: "g1", active: true, effectType: "testBonus", bonus: 3, attributeScope: "", skillScope: ["medicine"] }
    }
  ];

  const active = collectActiveManifestationModifiers(items, { attributeId: "reflexes", skillId: "ranged" });
  assert.equal(active.length, 2);

  const resolved = resolveStackedModifiers(active);
  assert.equal(resolved.total, 2);
  assert.equal(resolved.applied.length, 1);
  assert.equal(resolved.applied[0].sourceId, "m2");
  assert.equal(resolved.suppressed.length, 1);
  assert.equal(resolved.suppressed[0].sourceId, "m1");
});

test("Penalidade contextual de consequências respeita teto de -2", () => {
  const wounds = {
    light: { occupied: true, label: "Corte leve", appliesTo: [] },
    moderate: { occupied: true, label: "Braço ferido", appliesTo: ["melee"] },
    severe: { occupied: true, label: "Trauma severo", appliesTo: [] }
  };

  const meleePen = getConsequencePenalty(wounds, "melee");
  assert.equal(meleePen.penalty, -2);
  assert.equal(meleePen.autoRecommended, true);

  const rangedPen = getConsequencePenalty(wounds, "ranged");
  assert.equal(rangedPen.penalty, -2);
  assert.equal(rangedPen.autoRecommended, false);
});
