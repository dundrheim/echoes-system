import { describe, it, expect } from "vitest";
import {
  validateAttributeValue,
  validateSkillValue,
  isExtraordinaryStat,
  enforceStatChangePolicy,
  validateCreationRules,
  canChangeStatInCreation,
  getDifficultyMeta,
  buildCheckFormula,
  evaluateCheckResult,
  buildBreakdownEntries
} from "../../module/services/rolls.mjs";
import {
  collectActiveManifestationModifiers,
  resolveStackedModifiers,
  getConsequencePenalty
} from "../../module/services/modifiers.mjs";

describe("Motor 2d6 + Atributo + Skill, Dificuldades, Probabilidades e Shifts", () => {
  it("valida inteiros não negativos (incluindo extraordinários GM) e rejeita NaN, negativos e decimais", () => {
    expect(validateAttributeValue(0)).toBe(0);
    expect(validateAttributeValue(5)).toBe(5);
    expect(validateAttributeValue(7)).toBe(7);
    expect(validateSkillValue(0)).toBe(0);
    expect(validateSkillValue(5)).toBe(5);
    expect(validateSkillValue(10)).toBe(10);

    expect(() => validateAttributeValue(-1)).toThrow(RangeError);
    expect(() => validateAttributeValue(2.5)).toThrow(RangeError);
    expect(() => validateAttributeValue(Number.NaN)).toThrow(RangeError);
    expect(() => validateAttributeValue(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(validateAttributeValue(4, { allowExtraordinary: false })).toBe(4);
    expect(validateAttributeValue(5, { allowExtraordinary: false })).toBe(5);
    expect(() => validateAttributeValue(6, { allowExtraordinary: false })).toThrow(RangeError);
    expect(() => validateSkillValue(6, { allowExtraordinary: false })).toThrow(RangeError);
    expect(() => validateSkillValue(-1)).toThrow(RangeError);
  });

  it("verifica distribuição exata de 2d6+5: acerta Defesa 11 em 26/36 e Defesa 12 em 21/36", () => {
    let hits11 = 0;
    let hits12 = 0;
    for (let d1 = 1; d1 <= 6; d1++) {
      for (let d2 = 1; d2 <= 6; d2++) {
        const total = d1 + d2 + 5;
        if (evaluateCheckResult(total, 11).success) hits11 += 1;
        if (evaluateCheckResult(total, 12).success) hits12 += 1;
      }
    }
    expect(hits11).toBe(26);
    expect(hits12).toBe(21);
  });

  it("monta fórmula 2d10 limpa omitindo termos zero e preservando sinais", () => {
    expect(buildCheckFormula([0, 0])).toBe("2d10");
    expect(buildCheckFormula([2, 3])).toBe("2d10 + 2 + 3");
    expect(buildCheckFormula([7, 8, -2])).toBe("2d10 + 7 + 8 - 2");
  });

  it("calcula sucesso, falha e Shifts corretamente (empate = sucesso com 0 shifts)", () => {
    const tie = evaluateCheckResult(13, 13);
    expect(tie.success).toBe(true);
    expect(tie.shifts).toBe(0);

    const win = evaluateCheckResult(16, 13);
    expect(win.success).toBe(true);
    expect(win.shifts).toBe(3);

    const fail = evaluateCheckResult(9, 10);
    expect(fail.success).toBe(false);
    expect(fail.shifts).toBe(0);

    const open = evaluateCheckResult(11, null);
    expect(open.hasDifficulty).toBe(false);
    expect(open.success).toBeNull();
  });

  it("classifica dificuldades padrão v3.0 (8..30), customizada e aberta", () => {
    expect(getDifficultyMeta(8).id).toBe("trivial");
    expect(getDifficultyMeta(10).id).toBe("easy");
    expect(getDifficultyMeta(12).id).toBe("simple");
    expect(getDifficultyMeta(14).id).toBe("moderate");
    expect(getDifficultyMeta(16).id).toBe("challenging");
    expect(getDifficultyMeta(18).id).toBe("hard");
    expect(getDifficultyMeta(20).id).toBe("veryHard");
    expect(getDifficultyMeta(22).id).toBe("extreme");
    expect(getDifficultyMeta(24).id).toBe("extraordinary");
    expect(getDifficultyMeta(26).id).toBe("supernatural");
    expect(getDifficultyMeta(30).id).toBe("legendary");
    expect(getDifficultyMeta(15).id).toBe("custom");
    expect(getDifficultyMeta(null).id).toBe("none");
  });

  it("constrói breakdown discriminado de bônus e penalidades", () => {
    const breakdown = buildBreakdownEntries({
      attributeLabel: "Reflexos",
      attributeValue: 2,
      skillLabel: "Pontaria",
      skillValue: 3,
      appliedModifiers: [{ label: "Visão Térmica", giftName: "Pacto Cinza", value: 2 }],
      consequencePenalty: -1,
      situationalBonus: 1
    });
    expect(breakdown).toHaveLength(5);
    expect(breakdown[2].label).toBe("Visão Térmica (Pacto Cinza)");
    expect(breakdown[3].signed).toBe("-1");
  });
});

describe("Liberdade Excepcional do GM (Parte II, seção 8)", () => {
  it("permite ao GM salvar Físico 7, Espírito 10 e Armas Brancas 8 sem clamp", () => {
    expect(isExtraordinaryStat("attribute", 7)).toBe(true);
    expect(isExtraordinaryStat("attribute", 3)).toBe(false);
    expect(isExtraordinaryStat("skill", 8)).toBe(true);
    expect(isExtraordinaryStat("skill", 5)).toBe(false);

    const gmAttr = enforceStatChangePolicy({ currentValue: 2, nextValue: 7, kind: "attribute", isGM: true });
    expect(gmAttr).toEqual({ allowed: true, code: null, sanitizedValue: 7 });

    const gmSkill = enforceStatChangePolicy({ currentValue: 3, nextValue: 8, kind: "skill", isGM: true });
    expect(gmSkill).toEqual({ allowed: true, code: null, sanitizedValue: 8 });
  });

  it("impede não-GM de elevar acima do limite convencional, mas preserva valor extraordinário existente", () => {
    // Não-GM abrindo PC com Físico 7 e salvando outro campo (valor inalterado 7 -> preservado!)
    const keepExtra = enforceStatChangePolicy({ currentValue: 7, nextValue: 7, kind: "attribute", isGM: false });
    expect(keepExtra).toEqual({ allowed: true, code: null, sanitizedValue: 7 });

    // Não-GM tenta elevar 7 -> 8
    const raiseExtra = enforceStatChangePolicy({ currentValue: 7, nextValue: 8, kind: "attribute", isGM: false });
    expect(raiseExtra.allowed).toBe(false);
    expect(raiseExtra.code).toBe("extraordinaryGmOnly");
    expect(raiseExtra.sanitizedValue).toBe(7);

    // Não-GM tenta elevar Skill 5 -> 6
    const raiseSkill = enforceStatChangePolicy({ currentValue: 5, nextValue: 6, kind: "skill", isGM: false });
    expect(raiseSkill.allowed).toBe(false);
    expect(raiseSkill.code).toBe("exceedsConventionalMax");
    expect(raiseSkill.sanitizedValue).toBe(5);

    // Valores inválidos rejeitados para ambos
    for (const bad of [Number.NaN, -1, 2.5, Number.POSITIVE_INFINITY, ""]) {
      const res = enforceStatChangePolicy({ currentValue: 3, nextValue: bad, kind: "attribute", isGM: true });
      expect(res.allowed).toBe(false);
      expect(res.code).toBe("invalidInteger");
      expect(res.sanitizedValue).toBe(3);
    }
  });
});

describe("Modo Criação 12/18 (v1.1) e Modificadores", () => {
  it("aceita distribuição válida 12/18 com Atributos até 4 e exatamente uma Skill em 4", () => {
    const attrs = { physical: 3, reflexes: 3, intellect: 2, presence: 2, spirit: 2 };
    const skills = {
      athletics: 2, unarmed: 0, melee: 2, ranged: 4, stealth: 2,
      perception: 3, investigation: 2, technology: 1, medicine: 0, knowledge: 1,
      influence: 1, deception: 0, channeling: 0, survival: 0, piloting: 0
    };
    const res = validateCreationRules(attrs, skills);
    expect(res.isValid).toBe(true);
    expect(res.spentAttributes).toBe(12);
    expect(res.spentSkills).toBe(18);
  });

  it("bloqueia excesso de orçamento, Atributo 5 no Nível 1, duas Skills em 4 e Skill 5, permitindo sempre reduzir", () => {
    const attrs = { physical: 4, reflexes: 3, intellect: 2, presence: 2, spirit: 1 };
    const skills = {
      athletics: 0, unarmed: 0, melee: 3, ranged: 4, stealth: 2,
      perception: 3, investigation: 2, technology: 0, medicine: 0, knowledge: 0,
      influence: 0, deception: 0, channeling: 0, survival: 0, piloting: 0
    };
    expect(canChangeStatInCreation(attrs, skills, "attribute", "reflexes", 4).allowed).toBe(false);
    expect(canChangeStatInCreation({ physical: 4, reflexes: 2, intellect: 2, presence: 1, spirit: 1 }, skills, "attribute", "physical", 5).code).toBe("attributeFiveNotAllowed");
    expect(canChangeStatInCreation(attrs, skills, "skill", "melee", 4).code).toBe("tooManySkillsAtFour");
    expect(canChangeStatInCreation(attrs, skills, "skill", "ranged", 5).code).toBe("skillFiveNotAllowed");
    expect(canChangeStatInCreation(attrs, skills, "skill", "ranged", 3).allowed).toBe(true);
  });

  it("resolve Manifestações ativas sem empilhar mesma categoria e respeitando escopo e Dom ativo", () => {
    const items = [
      { id: "g1", type: "gift", name: "Chama", system: { active: true } },
      { id: "g2", type: "gift", name: "Sombra", system: { active: false } },
      {
        id: "m1",
        type: "manifestation",
        name: "Impulso Menor",
        system: {
          schemaVersion: 2,
          giftId: "g1",
          active: true,
          effectInstances: [
            { id: "e1", type: "amplifyTest", enabled: true, config: { intensity: "minor", bonus: 1, skillId: "ranged" } }
          ]
        }
      },
      {
        id: "m2",
        type: "manifestation",
        name: "Foco Maior",
        system: {
          schemaVersion: 2,
          giftId: "g1",
          active: true,
          effectInstances: [
            { id: "e2", type: "amplifyTest", enabled: true, config: { intensity: "major", bonus: 2, skillId: "ranged" } }
          ]
        }
      },
      {
        id: "m3",
        type: "manifestation",
        name: "Sem Escopo (Manual)",
        system: {
          schemaVersion: 2,
          giftId: "g1",
          active: true,
          effectInstances: [
            { id: "e3", type: "amplifyTest", enabled: true, config: { intensity: "extreme", bonus: 3 } }
          ]
        }
      },
      {
        id: "m4",
        type: "manifestation",
        name: "Dom Inativo",
        system: {
          schemaVersion: 2,
          giftId: "g2",
          active: true,
          effectInstances: [
            { id: "e4", type: "amplifyTest", enabled: true, config: { intensity: "extreme", bonus: 3, skillId: "ranged" } }
          ]
        }
      }
    ];

    const mods = collectActiveManifestationModifiers(items, {
      effectTypes: ["testBonus"],
      attributeId: "reflexes",
      skillId: "ranged"
    });
    const stacked = resolveStackedModifiers(mods);
    expect(stacked.total).toBe(2);
    expect(stacked.applied).toHaveLength(1);
    expect(stacked.applied[0].label).toBe("Foco Maior");
    expect(stacked.suppressed).toHaveLength(1);
  });

  it("aplica apenas a penalidade mais grave de Consequências (teto -2)", () => {
    const res = getConsequencePenalty(
      {
        light: { occupied: true, description: "Arranhão", appliesTo: [] },
        moderate: { occupied: true, description: "Corte no braço", appliesTo: ["ranged"] },
        severe: { occupied: true, description: "Fratura", appliesTo: ["melee"] }
      },
      "ranged"
    );
    expect(res.penalty).toBe(-2);
    expect(res.autoRecommended).toBe(true);
  });
});
