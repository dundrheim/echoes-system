import { describe, it, expect } from "vitest";
import { evaluateRange, getWeaponPresetData } from "../../module/services/ranges.mjs";
import {
  isArmorApplicableToAttack,
  resolveTargetDefense,
  calculateHit,
  calculateDamage,
  classifyConsequence,
  evaluateTargetConsequencePreview,
  computeWeaponPreview
} from "../../module/services/combat.mjs";

describe("Armas, Alcance Abstrato, Armaduras e Dano", () => {
  it("avalia faixas de distância abstrata (0 / -2 / inviável 2+ sem override GM)", () => {
    expect(evaluateRange("medium", "immediate")).toMatchObject({ penalty: 0, feasible: true, bandsBeyond: 0 });
    expect(evaluateRange("medium", "medium")).toMatchObject({ penalty: 0, feasible: true });
    expect(evaluateRange("medium", "long")).toMatchObject({ penalty: -2, feasible: true, bandsBeyond: 1 });
    expect(evaluateRange("short", "long")).toMatchObject({ penalty: null, feasible: false, requiresGmOverride: true });
    expect(evaluateRange("short", "long", { gmOverride: true })).toMatchObject({ penalty: -4, feasible: true });
  });

  it("aplica armadura somente na Defesa conforme cobertura, sem empilhar e sem reduzir dano", () => {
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

    expect(isArmorApplicableToAttack(ballisticVest, { damageType: "physical", weaponCategory: "firearm" })).toBe(true);
    expect(isArmorApplicableToAttack(ballisticVest, { damageType: "physical", weaponCategory: "melee" })).toBe(false);
    expect(isArmorApplicableToAttack(ballisticVest, { damageType: "mental", weaponCategory: "supernatural" })).toBe(false);

    const targetPc = {
      type: "character",
      system: { attributes: { reflexes: 2, spirit: 1 }, overrides: {} },
      items: [ballisticVest, lightVest]
    };

    expect(resolveTargetDefense(targetPc, { damageType: "physical", weaponCategory: "firearm" })).toMatchObject({
      base: 11,
      armorBonus: 2,
      total: 13
    });
    expect(resolveTargetDefense(targetPc, { damageType: "physical", weaponCategory: "melee" })).toMatchObject({
      armorBonus: 1,
      total: 12
    });
    expect(resolveTargetDefense(targetPc, { damageType: "mental", weaponCategory: "supernatural" })).toMatchObject({
      base: 10,
      armorBonus: 0,
      total: 10
    });
    expect(
      resolveTargetDefense(targetPc, { damageType: "physical", weaponCategory: "firearm", armorApplicable: false })
    ).toMatchObject({ armorBonus: 0, total: 11 });
  });

  it("calcula acerto, shifts e teto +3 de bônus de dano por shifts", () => {
    expect(calculateHit({ attackTotal: 11, targetDefense: 11 })).toEqual({
      hasTarget: true,
      hit: true,
      targetDefense: 11,
      shifts: 0,
      shiftDamageBonus: 0
    });
    expect(calculateHit({ attackTotal: 10, targetDefense: 11 })).toMatchObject({ hit: false, shiftDamageBonus: 0 });

    for (const [shifts, expected] of [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 3],
      [10, 3]
    ]) {
      expect(calculateHit({ attackTotal: 10 + shifts, targetDefense: 10 }).shiftDamageBonus).toBe(expected);
    }
  });

  it("calcula dano com Surpresa (+4 apenas no dano) e impede Físico/Reflexos em dano mental", () => {
    const normal = calculateDamage({
      weaponRollTotal: 5,
      offensiveAttributeValue: 2,
      usesAttributeInDamage: true,
      damageType: "physical",
      attributeId: "reflexes",
      shifts: 4,
      surprise: false
    });
    expect(normal.total).toBe(10);

    const surprised = calculateDamage({
      weaponRollTotal: 5,
      offensiveAttributeValue: 2,
      usesAttributeInDamage: true,
      damageType: "physical",
      attributeId: "reflexes",
      shifts: 4,
      surprise: true
    });
    expect(surprised.surpriseBonus).toBe(4);
    expect(surprised.total).toBe(14);

    const mental = calculateDamage({
      weaponRollTotal: 6,
      offensiveAttributeValue: 3,
      usesAttributeInDamage: true,
      damageType: "mental",
      attributeId: "reflexes",
      shifts: 1
    });
    expect(mental.attributeBonus).toBe(0);
    expect(mental.total).toBe(7);
  });

  it("classifica consequência pelos limiares e aplica regra de Figurante NPC", () => {
    const thresholds = { light: 8, moderate: 11, severe: 14 };
    expect(classifyConsequence(7, thresholds)).toBeNull();
    expect(classifyConsequence(8, thresholds)).toBe("light");
    expect(classifyConsequence(11, thresholds)).toBe("moderate");
    expect(classifyConsequence(14, thresholds)).toBe("severe");
    expect(classifyConsequence(999, thresholds)).toBe("severe");

    const extraNpc = {
      type: "npc",
      system: {
        npc: { category: "extra", resistance: "moderate" },
        thresholds: { physical: { light: 6, moderate: 9, severe: 12 } }
      }
    };
    expect(evaluateTargetConsequencePreview(extraNpc, 7, "physical")).toMatchObject({
      severity: "light",
      incapacitatesExtra: false
    });
    expect(evaluateTargetConsequencePreview(extraNpc, 9, "physical")).toMatchObject({
      severity: "moderate",
      incapacitatesExtra: true
    });
  });

  it("calcula bônus de arma para PC vs NPC (sem duplicar atributo) e respeita preset alternativo", () => {
    const pc = {
      type: "character",
      system: { attributes: { reflexes: 2 }, skills: { ranged: 3 } }
    };
    const pistol = {
      system: {
        attributeId: "reflexes",
        skillId: "ranged",
        damageFormula: "2d4",
        flatDamageBonus: 0,
        usesAttributeInDamage: true,
        damageType: "physical"
      }
    };
    expect(computeWeaponPreview(pc, pistol)).toMatchObject({
      attackBonus: 5,
      attackFormula: "2d6 + 5",
      damagePreview: "2d4 + 2"
    });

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
    expect(computeWeaponPreview(npc, claw)).toMatchObject({
      attackBonus: 4,
      usesAttributeInDamage: false,
      damagePreview: "2d4 + 2"
    });

    expect(getWeaponPresetData("servicePistol", { altWeaponPreset: false }).system.flatDamageBonus).toBe(0);
    expect(getWeaponPresetData("servicePistol", { altWeaponPreset: true }).system.flatDamageBonus).toBe(1);
  });
});
