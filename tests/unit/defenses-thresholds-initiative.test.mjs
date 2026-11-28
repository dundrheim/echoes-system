import { describe, it, expect } from "vitest";
import {
  clampNumber,
  calculateDefenseBase,
  calculateThresholds,
  calculateCharacterInitiativeBonus,
  calculateSpentPoints,
  calculateGiftPmMax,
  calculateGiftPmSummary,
  calculateArmorDefenseBonus,
  calculateCharacterDerived
} from "../../module/services/calculations.mjs";

describe("Defesas, Limiares, Iniciativa e Derivados do Personagem", () => {
  it("calcula Defesa Física (9 + Reflexos) e Defesa Mental (9 + Espírito)", () => {
    expect(calculateDefenseBase(0)).toBe(9);
    expect(calculateDefenseBase(2)).toBe(11);
    expect(calculateDefenseBase(3)).toBe(12);
  });

  it("calcula Limiares de Consequência (6/9/12 + Físico ou Espírito)", () => {
    expect(calculateThresholds(0)).toEqual({ light: 6, moderate: 9, severe: 12 });
    expect(calculateThresholds(2)).toEqual({ light: 8, moderate: 11, severe: 14 });
    expect(calculateThresholds(3)).toEqual({ light: 9, moderate: 12, severe: 15 });
  });

  it("calcula Iniciativa do PC como Reflexos + Percepção", () => {
    expect(calculateCharacterInitiativeBonus(0, 0)).toBe(0);
    expect(calculateCharacterInitiativeBonus(2, 3)).toBe(5);
    expect(calculateCharacterInitiativeBonus(3, 5)).toBe(8);
  });

  it("calcula PM máximo por Dom (3 × Grau) e orçamento independente", () => {
    expect([1, 2, 3, 4, 5].map(calculateGiftPmMax)).toEqual([3, 6, 9, 12, 15]);

    expect(
      calculateGiftPmSummary(3, [{ system: { pmCost: 3 } }, { system: { pmCost: 3 } }, { system: { pmCost: 3 } }])
    ).toEqual({ max: 9, spent: 9, remaining: 0, overBudget: false });

    const over = calculateGiftPmSummary(1, [{ system: { pmCost: 4 } }]);
    expect(over.overBudget).toBe(true);
    expect(over.remaining).toBe(-1);
  });

  it("seleciona maior bônus de armadura equipada sem empilhar múltiplos coletes", () => {
    const items = [
      { name: "Colete Leve", type: "armor", system: { equipped: true, physicalDefenseBonus: 1, mentalDefenseBonus: 0 } },
      { name: "Colete Tático", type: "armor", system: { equipped: true, physicalDefenseBonus: 2, mentalDefenseBonus: 0 } },
      { name: "Armadura Guardada", type: "armor", system: { equipped: false, physicalDefenseBonus: 3, mentalDefenseBonus: 0 } }
    ];
    expect(calculateArmorDefenseBonus(items, "physical")).toEqual({
      bonus: 2,
      sourceName: "Colete Tático"
    });
  });

  it("reproduz o exemplo canônico da SPEC (Fís2, Ref2, Esp1, Perc3) e suporta overrides", () => {
    const derived = calculateCharacterDerived(
      {
        attributes: { physical: 2, reflexes: 2, intellect: 0, presence: 0, spirit: 1 },
        skills: { perception: 3 },
        characterCreation: { attributeBudget: 7, skillBudget: 18, creationMode: false },
        overrides: {}
      },
      [{ name: "Colete +2", type: "armor", system: { equipped: true, physicalDefenseBonus: 2, mentalDefenseBonus: 0 } }]
    );

    expect(derived.initiativeBonus).toBe(5);
    expect(derived.defenses.physical.base).toBe(11);
    expect(derived.defenses.physical.armor).toBe(2);
    expect(derived.defenses.physical.total).toBe(13);
    expect(derived.defenses.mental.total).toBe(10);
    expect(derived.thresholds.physical).toEqual({ light: 8, moderate: 11, severe: 14 });
    expect(derived.thresholds.mental).toEqual({ light: 7, moderate: 10, severe: 13 });

    const overridden = calculateCharacterDerived(
      {
        attributes: { physical: 1, reflexes: 1, spirit: 1 },
        skills: { perception: 1 },
        overrides: {
          physicalDefense: 14,
          physicalThresholds: { light: 9, moderate: null, severe: 16 }
        }
      },
      []
    );
    expect(overridden.defenses.physical.total).toBe(14);
    expect(overridden.defenses.physical.isOverridden).toBe(true);
    expect(overridden.thresholds.physical).toEqual({ light: 9, moderate: 10, severe: 16 });
  });

  it("normaliza clampNumber e calculateSpentPoints com entradas defensivas", () => {
    expect(clampNumber("abc", 0, 5)).toBe(0);
    expect(clampNumber(99, 0, 3)).toBe(3);
    expect(clampNumber(-5, 0, 3)).toBe(0);
    expect(calculateSpentPoints(null, ["physical"])).toBe(0);
    expect(calculateSpentPoints({ physical: 2, reflexes: "1", extra: 99 }, ["physical", "reflexes"])).toBe(3);
  });
});
