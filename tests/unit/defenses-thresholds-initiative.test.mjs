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

  it("calcula Limiares v1.1 (Maior 9 / Severa 12 / Ruptura 15 + Resistência = round(attr * 0.6)) inclusive para valores extraordinários do GM", () => {
    // Físico 2 -> R=1 -> 10/13/16
    expect(calculateThresholds(2)).toMatchObject({ resistance: 1, major: 10, severe: 13, rupture: 16 });
    // Físico 1 -> R=1 -> 10/13/16
    expect(calculateThresholds(1)).toMatchObject({ resistance: 1, major: 10, severe: 13, rupture: 16 });
    // GM extraordinário: Físico 7 -> R=4 -> 13/16/19
    expect(calculateThresholds(7)).toMatchObject({ resistance: 4, major: 13, severe: 16, rupture: 19 });
    // GM extraordinário: Espírito 10 -> R=6 -> 15/18/21
    expect(calculateThresholds(10)).toMatchObject({ resistance: 6, major: 15, severe: 18, rupture: 21 });
  });

  it("v1.1: armadura equipada aumenta os Limiares Físicos diretamente (sem multiplicar por 0.6), NUNCA a Defesa, sem empilhar coletes", () => {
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
    // Físico 2 -> R=1 -> base 7/10/13/16 + armadura +3 -> 10/13/16/19
    expect(derived.thresholds.physical.light).toBe(10);
    expect(derived.thresholds.physical.moderate).toBe(13);
    expect(derived.thresholds.physical.severe).toBe(16);
    expect(derived.thresholds.physical.critical).toBe(19);
    // Mentais intocados (Espírito 1 -> R=1 -> 7/10/13/16)
    expect(derived.thresholds.mental.light).toBe(7);
    expect(derived.thresholds.mental.critical).toBe(16);
  });

  it("v1.1 exemplo canônico: Físico 2 (R=1) + armadura leve +1 resulta em limiares 8 / 11 / 14 / 17", () => {
    const derived = calculateCharacterDerived(
      {
        attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
        skills: { perception: 3 }
      },
      [{ type: "armor", name: "Colete Leve", system: { equipped: true, physicalThresholdBonus: 1, mentalThresholdBonus: 0 } }]
    );

    expect(derived.defenses.physical.total).toBe(11);
    expect(derived.defenses.mental.total).toBe(10);
    expect(derived.thresholds.physical.light).toBe(8);
    expect(derived.thresholds.physical.moderate).toBe(11);
    expect(derived.thresholds.physical.severe).toBe(14);
    expect(derived.thresholds.physical.critical).toBe(17);
    expect(derived.initiativeBonus).toBe(5);
  });

  it("separa corretamente Manifestações: amplifyDefense só altera Defesa; strengthenThresholds só altera Limiares (bônus direto)", () => {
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

    // amplifyDefense (+2 físico) -> Defesa Física 11+2=13, Limiares Físicos intocados (R=1 -> 7/10/13/16)
    expect(derived.defenses.physical.total).toBe(13);
    expect(derived.thresholds.physical.light).toBe(7);
    expect(derived.thresholds.physical.critical).toBe(16);

    // strengthenThresholds (+1 mental direto) -> Limiares Mentais (R=1 -> 7/10/13/16 +1 -> 8/11/14/17), Defesa Mental intocada (10)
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
