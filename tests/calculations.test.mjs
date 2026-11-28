import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateDefenseBase,
  calculateThresholds,
  calculateCharacterInitiativeBonus,
  calculateGiftPmMax,
  calculateGiftPmSummary,
  calculateArmorDefenseBonus,
  calculateCharacterDerived
} from "../module/services/calculations.mjs";

test("Defesas base seguem 9 + Reflexos / 9 + Espírito", () => {
  assert.equal(calculateDefenseBase(0), 9);
  assert.equal(calculateDefenseBase(2), 11);
  assert.equal(calculateDefenseBase(3), 12);
});

test("Limiares seguem 6/9/12 + atributo", () => {
  assert.deepEqual(calculateThresholds(0), { light: 6, moderate: 9, severe: 12 });
  assert.deepEqual(calculateThresholds(2), { light: 8, moderate: 11, severe: 14 });
  assert.deepEqual(calculateThresholds(3), { light: 9, moderate: 12, severe: 15 });
});

test("Iniciativa PC soma Reflexos + Percepção", () => {
  assert.equal(calculateCharacterInitiativeBonus(2, 3), 5);
  assert.equal(calculateCharacterInitiativeBonus(0, 0), 0);
});

test("PM máximo de Dom segue 3 × Grau (1..5)", () => {
  assert.equal(calculateGiftPmMax(1), 3);
  assert.equal(calculateGiftPmMax(2), 6);
  assert.equal(calculateGiftPmMax(3), 9);
  assert.equal(calculateGiftPmMax(4), 12);
  assert.equal(calculateGiftPmMax(5), 15);
});

test("Orçamento de PM por Dom calcula gastos, livres e overBudget independentemente", () => {
  const summary = calculateGiftPmSummary(3, [
    { system: { pmCost: 3 } },
    { system: { pmCost: 3 } },
    { system: { pmCost: 3 } }
  ]);
  assert.deepEqual(summary, { max: 9, spent: 9, remaining: 0, overBudget: false });

  const over = calculateGiftPmSummary(1, [{ system: { pmCost: 4 } }]);
  assert.equal(over.overBudget, true);
  assert.equal(over.remaining, -1);
});

test("Armadura usa o maior bônus equipado sem empilhar coletes", () => {
  const items = [
    { name: "Colete Leve", type: "armor", system: { equipped: true, physicalDefenseBonus: 1, mentalDefenseBonus: 0 } },
    { name: "Colete Tático", type: "armor", system: { equipped: true, physicalDefenseBonus: 2, mentalDefenseBonus: 0 } },
    { name: "Armadura Guardada", type: "armor", system: { equipped: false, physicalDefenseBonus: 3, mentalDefenseBonus: 0 } }
  ];
  assert.deepEqual(calculateArmorDefenseBonus(items, "physical"), {
    bonus: 2,
    sourceName: "Colete Tático"
  });
});

test("calculateCharacterDerived reproduz exemplo da SPEC (Fís2, Ref2, Esp1, Perc3)", () => {
  const derived = calculateCharacterDerived(
    {
      attributes: { physical: 2, reflexes: 2, intellect: 0, presence: 0, spirit: 1 },
      skills: { perception: 3 },
      characterCreation: { attributeBudget: 7, skillBudget: 18, creationMode: false },
      overrides: {}
    },
    []
  );

  assert.equal(derived.initiativeBonus, 5);
  assert.equal(derived.defenses.physical.total, 11);
  assert.equal(derived.defenses.mental.total, 10);
  assert.deepEqual(derived.thresholds.physical, { light: 8, moderate: 11, severe: 14 });
  assert.deepEqual(derived.thresholds.mental, { light: 7, moderate: 10, severe: 13 });
});
