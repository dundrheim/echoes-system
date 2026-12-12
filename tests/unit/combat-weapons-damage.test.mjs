import { describe, it, expect } from "vitest";
import {
  DEFAULT_WEAPON_PRESETS,
  evaluateRange,
  getWeaponPresetData
} from "../../module/services/ranges.mjs";
import {
  isArmorApplicableToAttack,
  getBestApplicableArmor,
  resolveTargetDefense,
  resolveTargetThresholds,
  getEngagedFirearmPenalty,
  calculateHit,
  calculateDamage,
  classifyConsequence,
  evaluateTargetConsequencePreview,
  evaluateCriticalOutcome,
  computeWeaponPreview
} from "../../module/services/combat.mjs";

describe("Armas v0.3, Alcance Abstrato, Engajamento, Armaduras nos Limiares, Dano e Crítico", () => {
  it("valida a tabela oficial de 15 presets de armas v2.0 sem Atributo no dano e com Letalidade", () => {
    expect(Object.keys(DEFAULT_WEAPON_PRESETS)).toHaveLength(15);

    const expected = [
      ["unarmedStrike", "1d6", 4, 3, "immediate", null],
      ["brassKnuckles", "2d4", 4, 3, "immediate", null],
      ["combatKnife", "2d4", 3, 4, "immediate", null],
      ["tacticalBaton", "1d8", 4, 3, "immediate", null],
      ["longsword", "2d6", 3, 4, "immediate", null],
      ["twoHandedWeapon", "2d6", 4, 4, "immediate", null],
      ["compoundBow", "2d6", 3, 5, "medium", "long"],
      ["compactPistol", "2d6", 2, 5, "short", "short"],
      ["servicePistol", "2d8", 1, 5, "medium", "short"],
      ["magnumPistol", "2d8", 2, 5, "medium", "short"],
      ["submachineGun", "2d8", 2, 6, "medium", "long"],
      ["shotgun", "3d6", 2, 4, "short", "long"],
      ["assaultRifle", "3d6", 1, 6, "long", "long"],
      ["sniperRifle", "3d6", 3, 7, "veryLong", "long"],
      ["antimaterielRifle", "4d6", 3, 8, "veryLong", "long"]
    ];

    for (const [id, formula, flat, lethality, range, size] of expected) {
      const preset = getWeaponPresetData(id);
      expect(preset.system.presetId).toBe(id);
      expect(preset.system.damageFormula).toBe(formula);
      expect(preset.system.flatDamageBonus).toBe(flat);
      expect(preset.system.lethality).toBe(lethality);
      expect(preset.system.range).toBe(range);
      expect(preset.system.firearmSize).toBe(size);
      expect(preset.system.usesAttributeInDamage).toBe(false);
    }
  });

  it("avalia faixas de distância abstrata (0 / -2 / inviável 2+ sem override GM)", () => {
    expect(evaluateRange("medium", "immediate")).toMatchObject({ penalty: 0, feasible: true });
    expect(evaluateRange("medium", "medium")).toMatchObject({ penalty: 0, feasible: true });
    expect(evaluateRange("medium", "long")).toMatchObject({ penalty: -2, feasible: true });
    expect(evaluateRange("short", "long")).toMatchObject({ feasible: false, requiresGmOverride: true });
    expect(evaluateRange("short", "long", { gmOverride: true })).toMatchObject({ feasible: true, penalty: -4 });
  });

  it("aplica penalidade de disparo Engajado (-1 curta / -2 longa), nunca disparada automaticamente por distância Imediata", () => {
    const pistol = getWeaponPresetData("servicePistol");
    const shotgun = getWeaponPresetData("shotgun");
    const knife = getWeaponPresetData("combatKnife");

    // Sem Engajamento (mesmo em distância Imediata) -> 0
    expect(getEngagedFirearmPenalty(pistol, { engaged: false })).toBe(0);
    expect(getEngagedFirearmPenalty(shotgun, { engaged: false })).toBe(0);

    // Com Engajamento explícito
    expect(getEngagedFirearmPenalty(pistol, { engaged: true })).toBe(-1);
    expect(getEngagedFirearmPenalty(shotgun, { engaged: true })).toBe(-2);
    expect(getEngagedFirearmPenalty(knife, { engaged: true })).toBe(0);
  });

  it("aplica armadura somente nos Limiares conforme cobertura (nunca na Defesa e nunca reduzindo dano)", () => {
    const ballisticVest = {
      type: "armor",
      name: "Colete Balístico",
      system: { equipped: true, physicalThresholdBonus: 2, mentalThresholdBonus: 0, coverage: ["ballistic"] }
    };
    const heavyVest = {
      type: "armor",
      name: "Blindagem Tática",
      system: { equipped: true, physicalThresholdBonus: 3, mentalThresholdBonus: 0, coverage: ["ballistic", "melee"] }
    };

    expect(isArmorApplicableToAttack(ballisticVest, { damageType: "physical", weaponCategory: "firearm" })).toBe(true);
    expect(isArmorApplicableToAttack(ballisticVest, { damageType: "physical", weaponCategory: "melee" })).toBe(false);
    expect(isArmorApplicableToAttack(ballisticVest, { damageType: "mental", weaponCategory: "supernatural" })).toBe(false);

    expect(getBestApplicableArmor([ballisticVest, heavyVest], { damageType: "physical", weaponCategory: "firearm" })).toEqual({
      bonus: 3,
      sourceName: "Blindagem Tática"
    });

    const targetPc = {
      type: "character",
      system: { attributes: { physical: 2, reflexes: 2, spirit: 1 }, overrides: {} },
      items: [heavyVest]
    };

    // Defesa NÃO inclui armadura (v3.0: 13 + 2 = 15)
    expect(resolveTargetDefense(targetPc, { damageType: "physical" }).total).toBe(15);
    // v2.0: Físico 2 -> RF = round(2 * 0.6) = 1; LR = 9 + 1 + armadura 3 = 13; Debilitante = 26
    const thr = resolveTargetThresholds(targetPc, { damageType: "physical", weaponCategory: "firearm", armorApplicable: true });
    expect(thr).toMatchObject({ lr: 13, debilitating: 26, major: 13, rupture: 26, armorBonus: 3 });
  });

  it("calcula dano v1.1 SEM Atributo e SEM Surpresa (+4 de Surpresa atua só no acerto), shifts máx. +5", () => {
    const hit = calculateHit({ attackTotal: 16, targetDefense: 11 });
    expect(hit).toMatchObject({ hit: true, shifts: 5, shiftDamageBonus: 5 });

    // Mesmo passando campos legados, Atributo e Surpresa NÃO alteram o dano
    const dmg = calculateDamage({
      weaponRollTotal: 10,
      offensiveAttributeValue: 7,
      usesAttributeInDamage: true,
      flatDamageBonus: 2,
      shifts: 5,
      surprise: true,
      manifestationDamageBonus: 1
    });

    expect(dmg.attributeBonus).toBe(0);
    expect(dmg.shiftBonus).toBe(5);
    expect(dmg.surpriseBonus).toBe(0);
    expect(dmg.total).toBe(18); // 10 + 2 + 5 + 0 + 1 (ZERO de atributo e ZERO de surpresa no dano!)
  });

  it("classifica os 4 graus (Leve/Moderada/Severa/Crítico) e aplica regra de Figurante NPC", () => {
    // PC Físico 2 + armadura leve +1 -> 9 / 12 / 15 / 18
    const thr = { light: 9, moderate: 12, severe: 15, critical: 18 };
    expect(classifyConsequence(8, thr)).toBeNull();
    expect(classifyConsequence(9, thr)).toBe("light");
    expect(classifyConsequence(12, thr)).toBe("moderate");
    expect(classifyConsequence(17, thr)).toBe("severe");
    expect(classifyConsequence(18, thr)).toBe("critical");

    const extraNpc = {
      type: "npc",
      system: {
        npc: { category: "extra", resistance: "moderate" },
        hp: { base: 1, value: 1, modifier: 0 },
        guard: { high: true, ignoreGuard: false },
        thresholds: { physical: { major: 9, severe: 12, rupture: 15, moderate: 9, critical: 15 } }
      },
      items: []
    };
    expect(evaluateTargetConsequencePreview(extraNpc, 7, { damageType: "physical" }).incapacitatesExtra).toBe(false);
    expect(evaluateTargetConsequencePreview(extraNpc, 9, { damageType: "physical" }).incapacitatesExtra).toBe(true);
    expect(evaluateTargetConsequencePreview(extraNpc, 15, { damageType: "physical" }).incapacitatesExtra).toBe(true);
  });

  it("resolve Crítico -> Downed, mitigação atômica por 2 PD, letal/não-letal e idempotência por attackId", () => {
    const baseState = {
      determination: { value: 3, max: 3 },
      wounds: {
        light: { occupied: false, kind: "physical", description: "" },
        moderate: { occupied: false, kind: "physical", description: "" },
        severe: { occupied: false, kind: "physical", description: "" }
      },
      downed: { active: false, lethal: false, reason: "" },
      criticalInjuriesPending: [],
      appliedAttackIds: []
    };

    // 1. Crítico letal sem mitigação
    const lethalCrit = evaluateCriticalOutcome({
      actorState: baseState,
      damageType: "physical",
      lethal: true,
      source: "Escopeta",
      damage: 19,
      attackId: "atk_001",
      useDetermination: false
    });
    expect(lethalCrit.state.downed).toEqual({ active: true, lethal: true, reason: "critical" });
    expect(lethalCrit.deathSavesEnabled).toBe(true);
    expect(lethalCrit.state.wounds.severe.occupied).toBe(true);
    expect(lethalCrit.state.wounds.light.occupied).toBe(false);
    expect(lethalCrit.state.wounds.moderate.occupied).toBe(false);
    expect(lethalCrit.state.criticalInjuriesPending).toHaveLength(1);
    expect(lethalCrit.state.criticalInjuriesPending[0].resolved).toBe(false);

    // 2. Idempotência: reaplicar mesmo attackId não duplica nada
    const dup = evaluateCriticalOutcome({
      actorState: lethalCrit.state,
      damageType: "physical",
      lethal: true,
      source: "Escopeta",
      damage: 19,
      attackId: "atk_001"
    });
    expect(dup.duplicate).toBe(true);
    expect(dup.state.criticalInjuriesPending).toHaveLength(1);

    // 3. Crítico não letal
    const nonLethal = evaluateCriticalOutcome({
      actorState: baseState,
      damageType: "physical",
      lethal: false,
      source: "Cassetete",
      damage: 18,
      attackId: "atk_002"
    });
    expect(nonLethal.state.downed).toEqual({ active: true, lethal: false, reason: "critical" });
    expect(nonLethal.deathSavesEnabled).toBe(false);

    // 4. Mitigação com 2 PD: reduz Crítico -> Severa atomicamente
    const mitigated = evaluateCriticalOutcome({
      actorState: baseState,
      damageType: "physical",
      lethal: true,
      source: "Rifle",
      damage: 20,
      attackId: "atk_003",
      useDetermination: true
    });
    expect(mitigated.mitigatedToSevere).toBe(true);
    expect(mitigated.pdSpent).toBe(2);
    expect(mitigated.state.determination.value).toBe(1);
    expect(mitigated.state.downed.active).toBe(false);
    expect(mitigated.state.wounds.severe.occupied).toBe(true);
    expect(mitigated.state.criticalInjuriesPending).toHaveLength(0);
  });

  it("gera prévia de arma PC vs NPC sem somar Atributo no dano e sem duplicar bônus fixo", () => {
    const pc = { type: "character", system: { attributes: { physical: 7, reflexes: 2 }, skills: { melee: 8, ranged: 3 } } };
    const knife = getWeaponPresetData("combatKnife");
    const pcPreview = computeWeaponPreview(pc, knife);
    expect(pcPreview.attackBonus).toBe(15); // 7 + 8 (valores extraordinários GM!)
    expect(pcPreview.damagePreview).toBe("2d4 + 3"); // v2.0 Faca 2d4+3, NUNCA soma Físico 7 nem duplica +3!
    expect(pcPreview.lethality).toBe(4);

    const npc = { type: "npc", system: {} };
    const npcClaw = {
      type: "weapon",
      system: { attackBonus: 5, damageFormula: "2d6", flatDamageBonus: 2 }
    };
    const npcPreview = computeWeaponPreview(npc, npcClaw);
    expect(npcPreview.attackBonus).toBe(5);
    expect(npcPreview.damagePreview).toBe("2d6 + 2");
  });
});
