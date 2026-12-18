import { describe, it, expect } from "vitest";
import {
  computeAttackPdRerollCardState,
  evaluateAttackPdRerollEligibility
} from "../../module/services/combat.mjs";
import { spendDeterminationPoints } from "../../module/services/determination.mjs";

function makeMissedAttackCard(overrides = {}) {
  return {
    actorId: "pc1",
    actorUuid: "Actor.pc1",
    weaponId: "wpn1",
    weaponName: "Pistola 9mm",
    weaponCategory: "firearm",
    weaponDamageFormula: "2d6",
    weaponFlatDamageBonus: 1,
    damageModsTotal: 1,
    damageModsApplied: [{ label: "Poder", value: 1 }],
    situationalDamageBonus: 0,
    armorApplicable: true,
    defenseOverride: null,
    effectiveLethality: 3,
    baseLethality: 3,
    lethalityBonus: 0,
    maxShiftBonus: 3,
    damageType: "physical",
    hasTarget: true,
    targetActorId: "npc1",
    targetActorUuid: "Actor.npc1",
    targetTokenUuid: null,
    attackFormula: "2d10 + 2 + 3",
    resolutionEngine: "2d10",
    attackFaces: [1, 2],
    attackTotal: 8,
    hitInfo: {
      hasTarget: true,
      hit: false,
      targetDefense: 15,
      shifts: 0,
      shiftDamageBonus: 0,
      effectiveLethality: 3,
      isNaturalFumble: false
    },
    targetDefenseInfo: { total: 15, base: 15, armorBonus: 0, manifestationBonus: 0, isOverridden: false },
    isNaturalCrit: false,
    isNaturalFumble: false,
    critBonusFormula: null,
    damageState: "notRolled",
    hasDamage: false,
    damageCalc: null,
    consequencePreview: null,
    targetGuardOpenOnMiss: false,
    pdUsed: false,
    ...overrides
  };
}

function makeTargetActor({ guardHigh = true, lr = 10, defense = 11, hp = 5 } = {}) {
  return {
    id: "npc1",
    type: "npc",
    system: {
      defenses: { physical: defense, mental: 9 },
      thresholds: { physical: { lr }, mental: { lr: 9 } },
      hp: { base: hp, value: hp, modifier: 0 },
      guard: { high: guardHigh, ignoreGuard: false },
      npc: { supernaturalResilience: false }
    },
    items: []
  };
}

describe("Hotfix — Botão 'Rerrolar (1 PD)' em Card de Ataque Errado", () => {
  it("1. habilita o botão em ataque errado com >= 1 PD e !pdUsed; bloqueia com 0 PD, NPC sem PD, pdUsed=true, aplicado ou sem permissão", () => {
    const pcWithPd = { type: "character", system: { determination: { value: 2, max: 3 } } };
    const pcNoPd = { type: "character", system: { determination: { value: 0, max: 3 } } };
    const npcNoPd = { type: "npc", system: {} };
    const npcGmPd = { type: "npc", system: { determination: { value: 1, max: 1 } } };
    const missedHit = { hasTarget: true, hit: false };
    const landedHit = { hasTarget: true, hit: true };

    // Elegível: PC com >= 1 PD, erro, !pdUsed, não aplicado, dono/GM
    expect(evaluateAttackPdRerollEligibility({ attackerActor: pcWithPd, hitInfo: missedHit })).toEqual({
      eligible: true,
      reason: null,
      pdAvailable: 2
    });

    // Compatibilidade com card histórico sem campo pdUsed (undefined)
    expect(
      evaluateAttackPdRerollEligibility({ attackerActor: pcWithPd, hitInfo: missedHit, pdUsed: undefined }).eligible
    ).toBe(true);

    // NPC sem PD bloqueado; NPC com PD concedido pelo GM habilitado
    expect(evaluateAttackPdRerollEligibility({ attackerActor: npcNoPd, hitInfo: missedHit })).toEqual({
      eligible: false,
      reason: "insufficientPD",
      pdAvailable: 0
    });
    expect(evaluateAttackPdRerollEligibility({ attackerActor: npcGmPd, hitInfo: missedHit }).eligible).toBe(true);

    // Bloqueios obrigatórios
    expect(evaluateAttackPdRerollEligibility({ attackerActor: pcNoPd, hitInfo: missedHit }).reason).toBe("insufficientPD");
    expect(evaluateAttackPdRerollEligibility({ attackerActor: pcWithPd, hitInfo: missedHit, pdUsed: true }).reason).toBe("alreadyUsed");
    expect(evaluateAttackPdRerollEligibility({ attackerActor: pcWithPd, hitInfo: missedHit, consequenceApplied: true }).reason).toBe("alreadyApplied");
    expect(evaluateAttackPdRerollEligibility({ attackerActor: pcWithPd, hitInfo: missedHit, damageState: "applied" }).reason).toBe("alreadyApplied");
    expect(evaluateAttackPdRerollEligibility({ attackerActor: pcWithPd, hitInfo: missedHit, canAct: false }).reason).toBe("noPermission");
    expect(evaluateAttackPdRerollEligibility({ attackerActor: pcWithPd, hitInfo: landedHit }).reason).toBe("notMissed");
  });

  it("2. consome 1 PD via determination.mjs, marca pdUsed=true e recalcula transição Erro -> Acerto (Shifts, Letalidade, Crítico 19–20 e dano dobrado)", () => {
    const spend = spendDeterminationPoints(2, 1);
    expect(spend).toEqual({ allowed: true, previous: 2, next: 1, spent: 1, reason: null });

    const card = makeMissedAttackCard({ effectiveLethality: 3, weaponFlatDamageBonus: 1, damageModsTotal: 1 });
    const target = makeTargetActor({ guardHigh: true, lr: 10, defense: 15, hp: 5 });

    // Nova rolagem 9,10 (soma 19 + 5 mods = 24 vs Defesa 15 => 9 Shifts reais, limitados pela Letalidade 3 => +3 no dano; dados dobrados 4d6 = 12)
    const res = computeAttackPdRerollCardState({
      card,
      newAttackTotal: 24,
      newAttackFaces: [9, 10],
      targetActor: target,
      damageRollTotal: 12,
      damageFaces: [4, 3, 2, 3],
      damageFormulaUsed: "4d6",
      isCriticalDamage: true
    });

    expect(res.card.pdUsed).toBe(true);
    expect(res.card.pdRerolled).toBe(true);
    expect(res.hitInfo.hit).toBe(true);
    expect(res.hitInfo.shifts).toBe(9);
    expect(res.hitInfo.shiftDamageBonus).toBe(3); // limitado pela Letalidade 3
    expect(res.natEval.isNaturalCrit).toBe(true);
    expect(res.card.isCriticalDamage).toBe(true);
    expect(res.card.damageFormula).toBe("4d6");
    expect(res.card.weaponDamageFormula).toBe("2d6");
    expect(res.card.hasDamage).toBe(true);
    expect(res.card.damageState).toBe("damageRolled");
    // Dano = 12 (dados dobrados) + 1 (flat não dobra) + 1 (Dom não dobra) + 3 (shifts capped) = 17 (LR 10 -> 1 + floor(7/3) = 3 PV)
    expect(res.damageCalc.total).toBe(17);
    expect(res.consequencePreview.pvLossPreview).toBe(3);
    expect(res.resolvedSummary.showApplyButton).toBe(true);
    expect(res.card.canApplyConsequence).toBe(true);
    expect(res.targetGuardOpenOnMiss).toBe(false);
    // Preserva contexto original da arma e alvo
    expect(res.card.attackFormula).toBe("2d10 + 2 + 3");
    expect(res.card.targetActorUuid).toBe("Actor.npc1");
  });

  it("3. transição Erro -> Erro marca pdUsed=true (impedindo 2º uso), atualiza falha crítica 1,1 e mantém Restaurar Guarda Alta apenas se alvo tem Guarda Aberta", () => {
    const card = makeMissedAttackCard();
    const targetGuardOpen = makeTargetActor({ guardHigh: false, defense: 11 });
    const targetGuardHigh = makeTargetActor({ guardHigh: true, defense: 11 });

    // Erro -> Erro (1,1) contra alvo com Guarda Aberta
    const resOpen = computeAttackPdRerollCardState({
      card,
      newAttackTotal: 7,
      newAttackFaces: [1, 1],
      targetActor: targetGuardOpen
    });
    expect(resOpen.card.pdUsed).toBe(true);
    expect(resOpen.hitInfo.hit).toBe(false);
    expect(resOpen.card.isNaturalFumble).toBe(true);
    expect(resOpen.card.hasDamage).toBe(false);
    expect(resOpen.targetGuardOpenOnMiss).toBe(false);
    expect(resOpen.resolvedSummary.showApplyButton).toBe(false);

    // 2ª rerrolagem por PD é bloqueada
    const secondTry = evaluateAttackPdRerollEligibility({
      attackerActor: { type: "character", system: { determination: { value: 2 } } },
      hitInfo: resOpen.hitInfo,
      pdUsed: resOpen.card.pdUsed,
      damageState: resOpen.card.damageState
    });
    expect(secondTry.eligible).toBe(false);
    expect(secondTry.reason).toBe("alreadyUsed");

    // Erro -> Erro contra alvo já com Guarda Alta: botão de guarda NÃO aparece
    const resHigh = computeAttackPdRerollCardState({
      card,
      newAttackTotal: 9,
      newAttackFaces: [2, 2],
      targetActor: targetGuardHigh
    });
    expect(resHigh.card.pdUsed).toBe(true);
    expect(resHigh.hitInfo.hit).toBe(false);
    expect(resHigh.targetGuardOpenOnMiss).toBe(false);
    expect(resHigh.resolvedSummary.showApplyButton).toBe(false);
  });
});

it("Surpresa acompanha o ataque rerrolado, preserva Guarda, LET e bônus sem criar crítico natural", () => {
  const card = makeMissedAttackCard({ surpriseCritical: true });
  for (const guardHigh of [true, false]) {
    const targetActor = makeTargetActor({ guardHigh, defense: 15 });
    const hit = computeAttackPdRerollCardState({
      card, targetActor, newAttackTotal: 21, newAttackFaces: [8, 8], damageRollTotal: 12
    });
    expect(hit.card).toMatchObject({ damageFormula: "4d6", isCriticalDamage: true, isNaturalCrit: false });
    expect(hit.damageCalc).toMatchObject({ shiftBonus: 3, total: 17 });
    const miss = computeAttackPdRerollCardState({
      card, targetActor, newAttackTotal: 9, newAttackFaces: [2, 2]
    });
    expect(miss.card).toMatchObject({ hasDamage: false, isCriticalDamage: false });
    expect(targetActor.system.guard.high).toBe(guardHigh);
  }
});
