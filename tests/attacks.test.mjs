import test from "node:test";
import assert from "node:assert/strict";
import { evaluateRange, getWeaponPresetData } from "../module/services/ranges.mjs";
import {
  isArmorApplicableToAttack,
  resolveTargetDefense,
  calculateHit,
  calculateDamage,
  classifyConsequence,
  evaluateTargetConsequencePreview,
  computeWeaponPreview
} from "../module/services/combat.mjs";

test("Alcance abstrato: mesma/menor faixa = 0, 1 faixa além = -2, 2+ faixas inviável sem override GM", () => {
  assert.deepEqual(evaluateRange("medium", "immediate"), {
    weaponRange: "medium",
    targetRange: "immediate",
    bandsBeyond: 0,
    penalty: 0,
    feasible: true,
    requiresGmOverride: false
  });

  assert.equal(evaluateRange("medium", "medium").penalty, 0);

  const oneBeyond = evaluateRange("medium", "long");
  assert.equal(oneBeyond.penalty, -2);
  assert.equal(oneBeyond.feasible, true);

  const twoBeyond = evaluateRange("short", "long");
  assert.equal(twoBeyond.feasible, false);
  assert.equal(twoBeyond.requiresGmOverride, true);
  assert.equal(twoBeyond.penalty, null);

  const gmApproved = evaluateRange("short", "long", { gmOverride: true });
  assert.equal(gmApproved.feasible, true);
  assert.equal(gmApproved.penalty, -4);
});

test("Armadura aumenta Defesa apenas quando aplicável e nunca empilha coletes", () => {
  const ballisticVest = {
    name: "Colete Balístico +2",
    type: "armor",
    system: { equipped: true, physicalDefenseBonus: 2, mentalDefenseBonus: 0, coverage: ["ballistic"] }
  };
  const lightVest = {
    name: "Colete Leve +1",
    type: "armor",
    system: { equipped: true, physicalDefenseBonus: 1, mentalDefenseBonus: 0, coverage: ["ballistic", "melee"] }
  };

  assert.equal(isArmorApplicableToAttack(ballisticVest, { damageType: "physical", weaponCategory: "firearm" }), true);
  assert.equal(isArmorApplicableToAttack(ballisticVest, { damageType: "physical", weaponCategory: "melee" }), false);
  assert.equal(isArmorApplicableToAttack(ballisticVest, { damageType: "mental", weaponCategory: "supernatural" }), false);

  const targetPc = {
    type: "character",
    system: { attributes: { reflexes: 2, spirit: 1 }, overrides: {} },
    items: [ballisticVest, lightVest]
  };

  // Contra arma de fogo: pega o maior (+2), não empilha +2+1
  const defVsGun = resolveTargetDefense(targetPc, { damageType: "physical", weaponCategory: "firearm" });
  assert.equal(defVsGun.base, 11);
  assert.equal(defVsGun.armorBonus, 2);
  assert.equal(defVsGun.total, 13);

  // Contra corpo a corpo: colete balístico não aplica, aplica colete leve (+1)
  const defVsMelee = resolveTargetDefense(targetPc, { damageType: "physical", weaponCategory: "melee" });
  assert.equal(defVsMelee.armorBonus, 1);
  assert.equal(defVsMelee.total, 12);

  // Contra ataque mental: colete balístico não se soma à Defesa Mental
  const defVsMental = resolveTargetDefense(targetPc, { damageType: "mental", weaponCategory: "supernatural" });
  assert.equal(defVsMental.base, 10);
  assert.equal(defVsMental.armorBonus, 0);
  assert.equal(defVsMental.total, 10);

  // GM desativando aplicabilidade de armadura
  const defNoArmor = resolveTargetDefense(targetPc, {
    damageType: "physical",
    weaponCategory: "firearm",
    armorApplicable: false
  });
  assert.equal(defNoArmor.armorBonus, 0);
  assert.equal(defNoArmor.total, 11);
});

test("Acerto e bônus de dano por Shifts respeitam empate = 0 e teto +3", () => {
  assert.deepEqual(calculateHit({ attackTotal: 11, targetDefense: 11 }), {
    hasTarget: true,
    hit: true,
    targetDefense: 11,
    shifts: 0,
    shiftDamageBonus: 0
  });

  assert.equal(calculateHit({ attackTotal: 10, targetDefense: 11 }).hit, false);
  assert.equal(calculateHit({ attackTotal: 10, targetDefense: 11 }).shiftDamageBonus, 0);

  for (const [shifts, expected] of [
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 3],
    [10, 3]
  ]) {
    assert.equal(calculateHit({ attackTotal: 10 + shifts, targetDefense: 10 }).shiftDamageBonus, expected);
  }
});

test("Cálculo de dano: Surpresa soma +4 no dano, armadura não reduz dano, dano mental ignora Físico/Reflexos", () => {
  const normal = calculateDamage({
    weaponRollTotal: 5,
    offensiveAttributeValue: 2,
    usesAttributeInDamage: true,
    damageType: "physical",
    attributeId: "reflexes",
    shifts: 4,
    surprise: false
  });
  assert.equal(normal.total, 5 + 2 + 3);
  assert.equal(normal.surpriseBonus, 0);

  const surprised = calculateDamage({
    weaponRollTotal: 5,
    offensiveAttributeValue: 2,
    usesAttributeInDamage: true,
    damageType: "physical",
    attributeId: "reflexes",
    shifts: 4,
    surprise: true
  });
  assert.equal(surprised.surpriseBonus, 4);
  assert.equal(surprised.total, normal.total + 4);

  // Dano mental não recebe automaticamente physical/reflexes (SPEC seção 11)
  const mental = calculateDamage({
    weaponRollTotal: 6,
    offensiveAttributeValue: 3,
    usesAttributeInDamage: true,
    damageType: "mental",
    attributeId: "reflexes",
    shifts: 1
  });
  assert.equal(mental.attributeBonus, 0);
  assert.equal(mental.total, 7);
});

test("Classificação de consequência e regra de Figurante NPC", () => {
  const thresholds = { light: 8, moderate: 11, severe: 14 };
  assert.equal(classifyConsequence(7, thresholds), null);
  assert.equal(classifyConsequence(8, thresholds), "light");
  assert.equal(classifyConsequence(10, thresholds), "light");
  assert.equal(classifyConsequence(11, thresholds), "moderate");
  assert.equal(classifyConsequence(14, thresholds), "severe");
  assert.equal(classifyConsequence(999, thresholds), "severe");

  const extraNpc = {
    type: "npc",
    system: {
      npc: { category: "extra", resistance: "moderate" },
      thresholds: { physical: { light: 6, moderate: 9, severe: 12 } }
    }
  };

  // Figurante resistente Moderada atingido por Leve continua; atingido por Moderada incapacita
  const lightHit = evaluateTargetConsequencePreview(extraNpc, 7, "physical");
  assert.equal(lightHit.severity, "light");
  assert.equal(lightHit.incapacitatesExtra, false);

  const modHit = evaluateTargetConsequencePreview(extraNpc, 9, "physical");
  assert.equal(modHit.severity, "moderate");
  assert.equal(modHit.incapacitatesExtra, true);
});

test("NPC usa bônus pronto de ataque e dano sem duplicar atributo; preset alternativo respeita flag", () => {
  const npc = { type: "npc", system: { defenses: { physical: 11, mental: 10 } } };
  const claw = {
    system: {
      attackBonus: 4,
      damageFormula: "2d4",
      flatDamageBonus: 2,
      usesAttributeInDamage: true,
      damageType: "physical"
    }
  };
  const preview = computeWeaponPreview(npc, claw);
  assert.equal(preview.attackBonus, 4);
  assert.equal(preview.usesAttributeInDamage, false);
  assert.equal(preview.damagePreview, "2d4 + 2");

  assert.equal(getWeaponPresetData("servicePistol", { altWeaponPreset: false }).system.flatDamageBonus, 0);
  assert.equal(getWeaponPresetData("servicePistol", { altWeaponPreset: true }).system.flatDamageBonus, 1);
});
