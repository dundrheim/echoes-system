import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { AGENT_LEVEL_TABLE, RULES } from "../../module/constants.mjs";
import {
  calculateCharacterDerived,
  getAgentLevelBudgets,
  getConventionalStatCaps
} from "../../module/services/calculations.mjs";
import {
  enforceStatChangePolicy,
  validateCreationRules
} from "../../module/services/rolls.mjs";

describe("Echoes v3.0 — M4: Progressão de Personagens (Níveis 1–10, Orçamentos e Tetos)", () => {
  it("calcula orçamentos exatos para todos os 10 níveis: Atributos 12 + floor(L/2) e Skills 18 + 2*(L-1)", () => {
    for (let level = 1; level <= 10; level++) {
      const expectedAttr = 12 + Math.floor(level / 2);
      const expectedSkill = 18 + 2 * (level - 1);
      const b = getAgentLevelBudgets(level);

      expect(b.level).toBe(level);
      expect(b.attributeBudget).toBe(expectedAttr);
      expect(b.skillBudget).toBe(expectedSkill);
      expect(AGENT_LEVEL_TABLE[level].attributeBudget).toBe(expectedAttr);
      expect(AGENT_LEVEL_TABLE[level].skillBudget).toBe(expectedSkill);
    }
  });

  it("aplica tetos convencionais por faixa: L1–3 (4/4), L4–5 (4/5), L6–10 (5/5)", () => {
    for (const lvl of [1, 2, 3]) {
      expect(getConventionalStatCaps(lvl)).toMatchObject({
        maxAttribute: 4,
        maxSkill: 4,
        allowAttributeFive: false,
        allowSkillFive: false
      });
    }
    for (const lvl of [4, 5]) {
      expect(getConventionalStatCaps(lvl)).toMatchObject({
        maxAttribute: 4,
        maxSkill: 5,
        allowAttributeFive: false,
        allowSkillFive: true
      });
    }
    for (const lvl of [6, 7, 8, 9, 10]) {
      expect(getConventionalStatCaps(lvl)).toMatchObject({
        maxAttribute: 5,
        maxSkill: 5,
        allowAttributeFive: true,
        allowSkillFive: true
      });
    }

    // Desbloqueio de Skill 5 no Nível 4 e Atributo 5 no Nível 6 para jogadores
    expect(
      enforceStatChangePolicy({
        currentValue: 4,
        nextValue: 5,
        kind: "skill",
        statId: "melee",
        isGM: false,
        budgets: { level: 3 }
      })
    ).toMatchObject({ allowed: false, code: "skillFiveNotAllowed", sanitizedValue: 4, conventionalMax: 4 });

    expect(
      enforceStatChangePolicy({
        currentValue: 4,
        nextValue: 5,
        kind: "skill",
        statId: "melee",
        isGM: false,
        budgets: { level: 4 }
      })
    ).toMatchObject({ allowed: true, sanitizedValue: 5 });

    expect(
      enforceStatChangePolicy({
        currentValue: 4,
        nextValue: 5,
        kind: "attribute",
        statId: "physical",
        isGM: false,
        budgets: { level: 5 }
      })
    ).toMatchObject({ allowed: false, code: "attributeFiveNotAllowed", sanitizedValue: 4, conventionalMax: 4 });

    expect(
      enforceStatChangePolicy({
        currentValue: 4,
        nextValue: 5,
        kind: "attribute",
        statId: "physical",
        isGM: false,
        budgets: { level: 6 }
      })
    ).toMatchObject({ allowed: true, sanitizedValue: 5 });
  });

  it("contabiliza pontos utilizados, orçamento e valores negativos quando excedido sem clamps destrutivos", () => {
    const system = {
      level: 3, // Orçamento: 13 Atr / 22 Skl; teto 4/4
      attributes: { physical: 5, reflexes: 4, intellect: 3, presence: 2, spirit: 2 }, // soma 16 (+3 excesso)
      skills: { melee: 6, ranged: 5, athletics: 5, perception: 5, investigation: 4 } // soma 25 (+3 excesso)
    };
    const derived = calculateCharacterDerived(system, []);
    expect(derived.progression.spentAttributePoints).toBe(16);
    expect(derived.progression.attributeBudget).toBe(13);
    expect(derived.progression.remainingAttributePoints).toBe(-3);
    expect(derived.progression.overAttributeBudget).toBe(true);
    expect(derived.progression.exceededAttributePoints).toBe(3);

    expect(derived.progression.spentSkillPoints).toBe(25);
    expect(derived.progression.skillBudget).toBe(22);
    expect(derived.progression.remainingSkillPoints).toBe(-3);
    expect(derived.progression.overSkillBudget).toBe(true);
    expect(derived.progression.exceededSkillPoints).toBe(3);

    // Jogador pode preservar valor existente acima do teto do nível ou reduzir, mas não aumentar
    expect(
      enforceStatChangePolicy({
        currentValue: 5,
        nextValue: 5,
        kind: "attribute",
        statId: "physical",
        isGM: false,
        budgets: { level: 3 }
      })
    ).toMatchObject({ allowed: true, sanitizedValue: 5 });

    expect(
      enforceStatChangePolicy({
        currentValue: 6,
        nextValue: 5,
        kind: "skill",
        statId: "melee",
        isGM: false,
        budgets: { level: 3 }
      })
    ).toMatchObject({ allowed: true, sanitizedValue: 5 });

    // GM pode editar livremente acima dos tetos e orçamentos
    expect(
      enforceStatChangePolicy({
        currentValue: 5,
        nextValue: 7,
        kind: "attribute",
        statId: "physical",
        isGM: true,
        budgets: { level: 3 }
      })
    ).toMatchObject({ allowed: true, sanitizedValue: 7 });
  });

  it("alterar o nível para cima ou para baixo recalcula orçamentos/limites sem alterar PV, PD, Guarda, Sequelas, ranks ou Dons", () => {
    const baseSystem = {
      level: 8,
      attributes: { physical: 5, reflexes: 4, intellect: 3, presence: 2, spirit: 2 },
      skills: { melee: 5, ranged: 5, perception: 4, investigation: 4, stealth: 4, athletics: 4, medicine: 4, technology: 2 },
      hp: { base: 4, value: 3, modifier: 0 },
      determination: { value: 1, max: 3 },
      guard: { high: false, ignoreGuard: false },
      sequelas: [{ id: "seq1", name: "Corte", active: true, affectedAttribute: "physical", penalty: -1 }],
      giftDegreeBudget: 4
    };
    const items = [
      { id: "g1", type: "gift", name: "Chama", system: { degree: 3, active: true } },
      { id: "m1", type: "manifestation", name: "Faísca", system: { giftId: "g1", active: true, pmCost: 4 } }
    ];

    const d8 = calculateCharacterDerived(baseSystem, items);
    const d2 = calculateCharacterDerived({ ...baseSystem, level: 2 }, items);

    // Orçamentos e tetos recalculados reativamente
    expect(d8.progression.attributeBudget).toBe(16);
    expect(d8.progression.skillBudget).toBe(32);
    expect(d8.progression.maxAttribute).toBe(5);
    expect(d8.progression.maxSkill).toBe(5);

    expect(d2.progression.attributeBudget).toBe(13);
    expect(d2.progression.skillBudget).toBe(20);
    expect(d2.progression.maxAttribute).toBe(4);
    expect(d2.progression.maxSkill).toBe(4);
    expect(d2.progression.remainingAttributePoints).toBe(-3);
    expect(d2.progression.remainingSkillPoints).toBe(-12);

    // PV, Guarda, Sequelas, Defesas, Iniciativa e Dons permanecem intactos ao mudar o nível
    expect(d2.hp).toEqual(d8.hp);
    expect(d2.guard).toEqual(d8.guard);
    expect(d2.sequelas).toEqual(d8.sequelas);
    expect(d2.defenses).toEqual(d8.defenses);
    expect(d2.initiativeBonus).toBe(d8.initiativeBonus);
    expect(items[0].system.degree).toBe(3);
    expect(items[1].system.pmCost).toBe(4);
    expect(baseSystem.determination.value).toBe(1);
    expect(baseSystem.giftDegreeBudget).toBe(4);
  });

  it("Nível 1 preserva restrição de no máx. 1 Skill em 4, mas Níveis 2–3 liberam múltiplas Skills em 4", () => {
    const attrs = { physical: 3, reflexes: 3, intellect: 2, presence: 2, spirit: 2 };
    const twoFours = { melee: 4, ranged: 4, athletics: 3, perception: 3, stealth: 4 };

    const v1 = validateCreationRules(attrs, twoFours, { attributeBudget: 12, skillBudget: 18, level: 1 });
    expect(v1.isValid).toBe(false);
    expect(v1.errors.some((e) => e.code === "tooManySkillsAtFour")).toBe(true);

    const v2 = validateCreationRules(attrs, twoFours, { attributeBudget: 13, skillBudget: 20, level: 2 });
    expect(v2.isValid).toBe(true);
  });

  it("Template e contratos garantem controle de nível exclusivo do GM e exibição de limites/avisos", () => {
    const hbs = fs.readFileSync(
      path.resolve("templates/actor/parts/character-stats.hbs"),
      "utf8"
    );
    expect(hbs).toContain("{{#if isGM}}");
    expect(hbs).toContain('data-testid="pc-level-readonly"');
    expect(hbs).toContain('data-testid="pc-level-caps"');
    expect(hbs).toContain('data-testid="pc-budget-exceeded-alert"');

    const actorSrc = fs.readFileSync(
      path.resolve("module/documents/echoes-actor.mjs"),
      "utf8"
    );
    expect(actorSrc).toContain('if ("level" in changed.system)');
    expect(actorSrc).toContain("delete changed.system.level");
    expect(RULES.attributeFiveUnlockLevel).toBe(6);
    expect(RULES.skillFiveUnlockLevel).toBe(4);
  });
});
