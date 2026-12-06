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
    attackFormula: "2d6 + 2 + 3",
    attackFaces: [1, 2],
    attackTotal: 8,
    hitInfo: {
      hasTarget: true,
      hit: false,
      targetDefense: 11,
      shifts: 0,
      shiftDamageBonus: 0,
      effectiveLethality: 3,
      isNaturalFumble: false
    },
    targetDefenseInfo: { total: 11, base: 11, armorBonus: 0, manifestationBonus: 0, isOverridden: false },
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

  it("2. consome 1 PD via determination.mjs, marca pdUsed=true e recalcula transição Erro -> Acerto (Shifts, Letalidade, Crítico 6,6 e dano)", () => {
    const spend = spendDeterminationPoints(2, 1);
    expect(spend).toEqual({ allowed: true, previous: 2, next: 1, spent: 1, reason: null });

    const card = makeMissedAttackCard({ effectiveLethality: 3, weaponFlatDamageBonus: 1, damageModsTotal: 1 });
    const target = makeTargetActor({ guardHigh: true, lr: 10, defense: 11, hp: 5 });

    // Nova rolagem 6,6 (+5 mods = 17 vs Defesa 11 => 6 Shifts reais, limitados pela Letalidade 3 => +3 no dano; +4 do dado crítico)
    const res = computeAttackPdRerollCardState({
      card,
      newAttackTotal: 17,
      newAttackFaces: [6, 6],
      targetActor: target,
      damageRollTotal: 8,
      damageFaces: [5, 3],
      critDamageTotal: 4,
      critDamageFaces: [4],
      bonusDice: 1
    });

    expect(res.card.pdUsed).toBe(true);
    expect(res.card.pdRerolled).toBe(true);
    expect(res.hitInfo.hit).toBe(true);
    expect(res.hitInfo.shifts).toBe(6);
    expect(res.hitInfo.shiftDamageBonus).toBe(3); // limitado pela Letalidade 3
    expect(res.natEval.isNaturalCrit).toBe(true);
    expect(res.card.hasDamage).toBe(true);
    expect(res.card.damageState).toBe("damageRolled");
    // Dano = 8 (dados) + 1 (flat) + 1 (Dom) + 3 (shifts capped) + 4 (crit) = 17 (LR 10 -> 1 + floor(7/3) = 3 PV)
    expect(res.damageCalc.total).toBe(17);
    expect(res.consequencePreview.pvLossPreview).toBe(3);
    expect(res.resolvedSummary.showApplyButton).toBe(true);
    expect(res.card.canApplyConsequence).toBe(true);
    expect(res.targetGuardOpenOnMiss).toBe(false);
    // Preserva contexto original da arma e alvo
    expect(res.card.attackFormula).toBe("2d6 + 2 + 3");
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
    expect(resOpen.targetGuardOpenOnMiss).toBe(true);
    expect(resOpen.resolvedSummary.showApplyButton).toBe(true);
    expect(resOpen.resolvedSummary.applyButtonLabel).toBe("Restaurar Guarda Alta");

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
