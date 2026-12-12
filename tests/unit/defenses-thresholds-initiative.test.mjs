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
  it("calcula Defesa Física (13 + Reflexos) e Defesa Mental (13 + Espírito) sem armadura (v3.0 M2)", () => {
    expect(calculateDefenseBase(0)).toBe(13);
    expect(calculateDefenseBase(2)).toBe(15);
    expect(calculateDefenseBase(6)).toBe(19);
    expect(calculateDefenseBase(10)).toBe(23);
    expect(calculateArmorDefenseBonus().bonus).toBe(0);
  });

  it("calcula LR único v2.0 (9 + RF/RM) e Golpe Debilitante (2 × LR) inclusive para valores extraordinários do GM", () => {
    // Físico 2 -> R=1 -> LR 10 / Debilitante 20
    expect(calculateThresholds(2)).toMatchObject({ resistance: 1, lr: 10, debilitating: 20, major: 10, rupture: 20 });
    // Físico 1 -> R=1 -> LR 10 / Debilitante 20
    expect(calculateThresholds(1)).toMatchObject({ resistance: 1, lr: 10, debilitating: 20, major: 10, rupture: 20 });
    // GM extraordinário: Físico 7 -> R=4 -> LR 13 / Debilitante 26
    expect(calculateThresholds(7)).toMatchObject({ resistance: 4, lr: 13, debilitating: 26, major: 13, rupture: 26 });
    // GM extraordinário: Espírito 10 -> R=6 -> LR 15 / Debilitante 30
    expect(calculateThresholds(10)).toMatchObject({ resistance: 6, lr: 15, debilitating: 30, major: 15, rupture: 30 });
  });

  it("v2.0: armadura equipada aumenta o LR Físico diretamente (e 2×LR acompanha), NUNCA a Defesa, sem empilhar coletes", () => {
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

    // Defesa Física permanece 15 (13 + 2) mesmo com armadura +3!
    expect(derived.defenses.physical.total).toBe(15);
    expect(derived.defenses.physical.armor).toBe(0);
    // Físico 2 -> RF=1 -> LR 10 + armadura 3 = 13; Debilitante = 26
    expect(derived.lr.physical).toBe(13);
    expect(derived.debilitating.physical).toBe(26);
    expect(derived.thresholds.physical.lr).toBe(13);
    expect(derived.thresholds.physical.debilitating).toBe(26);
    // Mental intocado (Espírito 1 -> RM=1 -> LR 10, Debilitante 20)
    expect(derived.lr.mental).toBe(10);
    expect(derived.debilitating.mental).toBe(20);
  });

  it("v2.0 exemplo canônico: Físico 2 (RF=1) + armadura leve +1 resulta em LR 11 e Debilitante 22", () => {
    const derived = calculateCharacterDerived(
      {
        attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
        skills: { perception: 3 }
      },
      [{ type: "armor", name: "Colete Leve", system: { equipped: true, physicalThresholdBonus: 1, mentalThresholdBonus: 0 } }]
    );

    expect(derived.defenses.physical.total).toBe(15);
    expect(derived.defenses.mental.total).toBe(14);
    expect(derived.thresholds.physical.lr).toBe(11);
    expect(derived.thresholds.physical.debilitating).toBe(22);
    // v3.0 M6: Iniciativa = Reflexos (2) + Intelecto (1) = 3
    expect(derived.initiativeBonus).toBe(3);
  });

  it("separa corretamente Manifestações: amplifyDefense só altera Defesa; strengthenThresholds só altera LR (e 2×LR)", () => {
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

    // amplifyDefense (+2 físico) -> Defesa Física 15+2=17, LR Físico intocado (RF=1 -> LR 10, Debilitante 20)
    expect(derived.defenses.physical.total).toBe(17);
    expect(derived.thresholds.physical.lr).toBe(10);
    expect(derived.thresholds.physical.debilitating).toBe(20);

    // strengthenThresholds (+1 mental direto) -> LR Mental (RM=1 -> 10+1=11, Debilitante 22), Defesa Mental intocada (14)
    expect(derived.defenses.mental.total).toBe(14);
    expect(derived.thresholds.mental.lr).toBe(11);
    expect(derived.thresholds.mental.debilitating).toBe(22);

    // amplifyInitiative (+2) -> Reflexos (2) + Intelecto (1) + 2 = 5
    expect(derived.initiativeBonus).toBe(5);
  });

  it("calcula Iniciativa (Reflexos + Intelecto) e PM máximo por Dom (3 × Grau)", () => {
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
