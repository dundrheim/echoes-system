import { describe, it, expect } from "vitest";
import {
  validateAttributeValue,
  validateSkillValue,
  validateCreationRules,
  canChangeStatInCreation,
  getDifficultyMeta,
  buildCheckFormula,
  evaluateCheckResult,
  formatSigned,
  buildBreakdownEntries
} from "../../module/services/rolls.mjs";
import {
  collectActiveManifestationModifiers,
  resolveStackedModifiers,
  getConsequencePenalty
} from "../../module/services/modifiers.mjs";

describe("Motor 2d6 + Atributo + Skill, Dificuldades e Shifts", () => {
  it("valida limites canônicos de Atributos (0..3) e Skills (0..5)", () => {
    expect(validateAttributeValue(0)).toBe(0);
    expect(validateAttributeValue(3)).toBe(3);
    expect(() => validateAttributeValue(-1)).toThrow(RangeError);
    expect(() => validateAttributeValue(4)).toThrow(RangeError);
    expect(() => validateAttributeValue(1.5)).toThrow(RangeError);

    expect(validateSkillValue(0)).toBe(0);
    expect(validateSkillValue(5)).toBe(5);
    expect(() => validateSkillValue(-1)).toThrow(RangeError);
    expect(() => validateSkillValue(6)).toThrow(RangeError);
    expect(() => validateSkillValue(2.5)).toThrow(RangeError);
  });

  it("monta fórmula 2d6 limpa omitindo termos zero e preservando sinais", () => {
    expect(buildCheckFormula([0, 0])).toBe("2d6");
    expect(buildCheckFormula([2, 3, 0, -1, 2])).toBe("2d6 + 2 + 3 - 1 + 2");
    expect(formatSigned(0)).toBe("+0");
    expect(formatSigned(3)).toBe("+3");
    expect(formatSigned(-2)).toBe("-2");
  });

  it("calcula sucesso, falha e Shifts corretamente (empate = sucesso com 0 shifts)", () => {
    expect(evaluateCheckResult(10, 10)).toEqual({
      total: 10,
      difficulty: 10,
      hasDifficulty: true,
      success: true,
      shifts: 0,
      margin: 0
    });

    expect(evaluateCheckResult(9, 10)).toEqual({
      total: 9,
      difficulty: 10,
      hasDifficulty: true,
      success: false,
      shifts: 0,
      margin: -1
    });

    expect(evaluateCheckResult(15, 10)).toEqual({
      total: 15,
      difficulty: 10,
      hasDifficulty: true,
      success: true,
      shifts: 5,
      margin: 5
    });

    const open = evaluateCheckResult(11, null);
    expect(open.hasDifficulty).toBe(false);
    expect(open.success).toBeNull();
    expect(open.shifts).toBe(0);
  });

  it("classifica dificuldades protótipo (7/10/13/16/19/22), customizada e aberta", () => {
    expect(getDifficultyMeta(7).id).toBe("easy");
    expect(getDifficultyMeta(10).id).toBe("standard");
    expect(getDifficultyMeta(13).id).toBe("hard");
    expect(getDifficultyMeta(16).id).toBe("extreme");
    expect(getDifficultyMeta(19).id).toBe("legendary");
    expect(getDifficultyMeta(22).id).toBe("supernatural");
    expect(getDifficultyMeta(15).id).toBe("custom");
    expect(getDifficultyMeta(null).id).toBe("none");
  });

  it("constrói breakdown discriminado de bônus e penalidades", () => {
    const entries = buildBreakdownEntries({
      attributeLabel: "Reflexos",
      attributeValue: 2,
      skillLabel: "Pontaria",
      skillValue: 3,
      appliedModifiers: [{ label: "Foco Sobrenatural", value: 2, giftName: "Dom X" }],
      consequencePenalty: -1,
      situationalBonus: 1
    });
    expect(entries).toHaveLength(5);
    expect(entries[0]).toMatchObject({ label: "Reflexos", signed: "+2" });
    expect(entries[2]).toMatchObject({ label: "Foco Sobrenatural (Dom X)", signed: "+2", isGift: true });
    expect(entries[3]).toMatchObject({ signed: "-1", isPenalty: true });
  });
});

describe("Modo Criação 7/18 e Modificadores", () => {
  it("aceita distribuição válida 7/18 com exatamente uma Skill em 4", () => {
    const attrs = { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 };
    const skills = { ranged: 4, perception: 3, athletics: 3, stealth: 3, investigation: 3, medicine: 2 };
    const res = validateCreationRules(attrs, skills);
    expect(res.isValid).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.warnings).toEqual([]);
    expect(res.skillsAtFourCount).toBe(1);
  });

  it("bloqueia excesso de orçamento, duas Skills em 4 e Skill 5, permitindo sempre reduzir", () => {
    const overAttrs = { physical: 3, reflexes: 3, intellect: 2, presence: 0, spirit: 0 };
    expect(validateCreationRules(overAttrs, {}).errors[0].code).toBe("attributeOverBudget");
    expect(validateCreationRules({}, { ranged: 4, melee: 4 }).errors.some((e) => e.code === "tooManySkillsAtFour")).toBe(true);
    expect(validateCreationRules({}, { ranged: 5 }).errors.some((e) => e.code === "skillFiveNotAllowed")).toBe(true);

    expect(canChangeStatInCreation(overAttrs, {}, "attribute", "physical", 2).allowed).toBe(true);
    expect(canChangeStatInCreation({}, { ranged: 4, melee: 3 }, "skill", "melee", 4).allowed).toBe(false);
    expect(canChangeStatInCreation({}, { ranged: 4 }, "skill", "ranged", 5).allowed).toBe(false);
  });

  it("resolve Manifestações ativas sem empilhar mesma categoria e respeitando escopo e Dom ativo", () => {
    const items = [
      { id: "g1", type: "gift", name: "Supervelocidade", system: { active: true } },
      { id: "g2", type: "gift", name: "Inativo", system: { active: false } },
      { id: "m1", type: "manifestation", name: "Menor", system: { giftId: "g1", active: true, effectType: "testBonus", bonus: 1, attributeScope: "reflexes", skillScope: [] } },
      { id: "m2", type: "manifestation", name: "Maior", system: { giftId: "g1", active: true, effectType: "testBonus", bonus: 2, attributeScope: "reflexes", skillScope: [] } },
      { id: "m3", type: "manifestation", name: "Dom Off", system: { giftId: "g2", active: true, effectType: "testBonus", bonus: 3, attributeScope: "reflexes", skillScope: [] } },
      { id: "m4", type: "manifestation", name: "Outra Skill", system: { giftId: "g1", active: true, effectType: "testBonus", bonus: 3, attributeScope: "", skillScope: ["medicine"] } }
    ];

    const active = collectActiveManifestationModifiers(items, { attributeId: "reflexes", skillId: "ranged" });
    expect(active).toHaveLength(2);
    const stacked = resolveStackedModifiers(active);
    expect(stacked.total).toBe(2);
    expect(stacked.applied[0].sourceId).toBe("m2");
    expect(stacked.suppressed[0].sourceId).toBe("m1");
  });

  it("limita penalidade contextual de Consequências a -2", () => {
    const wounds = {
      light: { occupied: true, label: "Leve", appliesTo: [] },
      moderate: { occupied: true, label: "Moderada", appliesTo: ["melee"] },
      severe: { occupied: true, label: "Severa", appliesTo: [] }
    };
    expect(getConsequencePenalty(wounds, "melee")).toMatchObject({ penalty: -2, autoRecommended: true });
    expect(getConsequencePenalty(wounds, "ranged")).toMatchObject({ penalty: -2, autoRecommended: false });
  });
});
