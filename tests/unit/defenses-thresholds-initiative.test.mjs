import { describe, it, expect } from "vitest";
import {
  clampNumber,
  calculateDefenseBase,
  calculateThresholds,
  calculateCharacterInitiativeBonus,
  calculateSpentPoints,
  calculateGiftPmMax,
  calculateGiftPmSummary,
  calculateArmorThresholdBonus,
  calculateArmorDefenseBonus,
  calculateCharacterDerived
} from "../../module/services/calculations.mjs";

describe("Defesas, Limiares (L/M/S/C), Armadura v0.3 e Valores Extraordinários GM", () => {
  it("calcula Defesa Física (9 + Reflexos) e Defesa Mental (9 + Espírito) sem armadura", () => {
    expect(calculateDefenseBase(0)).toBe(9);
    expect(calculateDefenseBase(2)).toBe(11);
    expect(calculateDefenseBase(6)).toBe(15);
    expect(calculateDefenseBase(10)).toBe(19);
    expect(calculateArmorDefenseBonus().bonus).toBe(0);
  });

  it("calcula 4 Limiares (6/9/12/15 + Atributo) inclusive para valores extraordinários do GM", () => {
    expect(calculateThresholds(2)).toEqual({ light: 8, moderate: 11, severe: 14, critical: 17 });
    expect(calculateThresholds(1)).toEqual({ light: 7, moderate: 10, severe: 13, critical: 16 });
    // GM extraordinário: Físico 7 -> 13/16/19/22
    expect(calculateThresholds(7)).toEqual({ light: 13, moderate: 16, severe: 19, critical: 22 });
    // GM extraordinário: Espírito 10 -> 16/19/22/25
    expect(calculateThresholds(10)).toEqual({ light: 16, moderate: 19, severe: 22, critical: 25 });
  });

  it("v0.3: armadura equipada aumenta os 4 Limiares Físicos, NUNCA a Defesa, sem empilhar coletes", () => {
    const items = [
      { type: "armor", name: "Jaqueta Reforçada", system: { equipped: true, physicalThresholdBonus: 1, mentalThresholdBonus: 0 } },
      { type: "armor", name: "Blindagem Pesada", system: { equipped: true, physicalThresholdBonus: 3, mentalThresholdBonus: 0 } },
      { type: "armor", name: "Colete na Mochila", system: { equipped: false, physicalThresholdBonus: 5, mentalThresholdBonus: 0 } }
    ];

    expect(calculateArmorThresholdBonus(items, "physical")).toEqual({
      bonus: 3,
      sourceName: "Blindagem Pesada"
    });

    const derived = calculateCharacterDerived(
      {
        attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
        skills: { perception: 3 }
      },
      items
    );

    // Defesa Física permanece 11 mesmo com armadura +3!
    expect(derived.defenses.physical.total).toBe(11);
    expect(derived.defenses.physical.armor).toBe(0);
    // Limiares Físicos sobem +3 (8/11/14/17 -> 11/14/17/20)
    expect(derived.thresholds.physical.light).toBe(11);
    expect(derived.thresholds.physical.moderate).toBe(14);
    expect(derived.thresholds.physical.severe).toBe(17);
    expect(derived.thresholds.physical.critical).toBe(20);
    // Mentais intocados (7/10/13/16)
    expect(derived.thresholds.mental.light).toBe(7);
    expect(derived.thresholds.mental.critical).toBe(16);
  });

  it("v0.3 exemplo canônico: Físico 2 + armadura leve +1 resulta em limiares 9 / 12 / 15 / 18", () => {
    const derived = calculateCharacterDerived(
      {
        attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
        skills: { perception: 3 }
      },
      [{ type: "armor", name: "Colete Leve", system: { equipped: true, physicalThresholdBonus: 1, mentalThresholdBonus: 0 } }]
    );

    expect(derived.defenses.physical.total).toBe(11);
    expect(derived.defenses.mental.total).toBe(10);
    expect(derived.thresholds.physical.light).toBe(9);
    expect(derived.thresholds.physical.moderate).toBe(12);
    expect(derived.thresholds.physical.severe).toBe(15);
    expect(derived.thresholds.physical.critical).toBe(18);
    expect(derived.initiativeBonus).toBe(5);
  });

  it("separa corretamente Manifestações: amplifyDefense só altera Defesa; strengthenThresholds só altera Limiares", () => {
    const items = [
      { id: "g1", type: "gift", name: "Égide", system: { active: true } },
      {
        id: "m1",
        type: "manifestation",
        name: "Desvio Etéreo",
        system: {
          schemaVersion: 2,
          giftId: "g1",
          active: true,
          effectInstances: [
            { id: "e1", type: "amplifyDefense", enabled: true, config: { defense: "physical", intensity: "major", bonus: 2 } },
            { id: "e2", type: "strengthenThresholds", enabled: true, config: { thresholdKind: "mental", intensity: "minor", bonus: 1 } },
            { id: "e3", type: "amplifyInitiative", enabled: true, config: { intensity: "major", bonus: 2 } }
          ]
        }
      }
    ];

    const derived = calculateCharacterDerived(
      {
        attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
        skills: { perception: 3 }
      },
      items
    );

    // amplifyDefense (+2 físico) -> Defesa Física 11+2=13, Limiares Físicos intocados (8/11/14/17)
    expect(derived.defenses.physical.total).toBe(13);
    expect(derived.thresholds.physical.light).toBe(8);
    expect(derived.thresholds.physical.critical).toBe(17);

    // strengthenThresholds (+1 mental) -> Limiares Mentais 8/11/14/17, Defesa Mental intocada (10)
    expect(derived.defenses.mental.total).toBe(10);
    expect(derived.thresholds.mental.light).toBe(8);
    expect(derived.thresholds.mental.critical).toBe(17);

    // amplifyInitiative (+2) -> 2 + 3 + 2 = 7
    expect(derived.initiativeBonus).toBe(7);
  });

  it("calcula Iniciativa (Reflexos + Percepção) e PM máximo por Dom (3 × Grau)", () => {
    expect(calculateCharacterInitiativeBonus(2, 3)).toBe(5);
    expect(calculateCharacterInitiativeBonus(6, 8)).toBe(14);
    expect(calculateGiftPmMax(1)).toBe(3);
    expect(calculateGiftPmMax(3)).toBe(9);
    expect(calculateGiftPmMax(5)).toBe(15);

    const summary = calculateGiftPmSummary(2, [{ system: { pmCost: 4 } }, { system: { pmCost: 3 } }]);
    expect(summary).toEqual({ max: 6, spent: 7, remaining: -1, overBudget: true });
  });

  it("normaliza clampNumber e calculateSpentPoints com entradas defensivas", () => {
    expect(clampNumber(10, 0, 5)).toBe(5);
    expect(clampNumber(-3, 0, 5)).toBe(0);
    expect(clampNumber("abc", 1, 5)).toBe(1);
    expect(calculateSpentPoints({ a: 2, b: 3, ignored: 99 }, ["a", "b"])).toBe(5);
  });
});
