import { describe, it, expect } from "vitest";
import { applyV1DamagePlan } from "../../module/services/consequences.mjs";
import {
  calculateDamage,
  calculateHit,
  resolveRecklessAttackChoice
} from "../../module/services/combat.mjs";
import {
  evaluateCheckResult,
  evaluateNatural2d10Faces
} from "../../module/services/rolls.mjs";
import { evaluateDeathSaveDie } from "../../module/services/death-saves.mjs";
import { resetTurnResources } from "../../module/services/tactics.mjs";

describe("Echoes v1.0/v3.0 — Gate G2: Guarda Alta Universal, Ataque Inconsequente e Críticos Naturais 2d10", () => {
  it("B1–B4: Guarda Alta switch exato (Alta->Aberta->Garante Maior/Restaura; Erro restaura; Severa prevalece; múltiplos atacantes; turno nunca reseta)", () => {
    // 1. Alta + acerto abaixo de Maior -> abre Guarda (0 PV)
    const hit1 = applyV1DamagePlan({
      hp: { base: 3, value: 3, max: 3 },
      guard: { high: true },
      tier: "belowMajor",
      hit: true,
      attackId: "atk-A"
    });
    expect(hit1.pvLost).toBe(0);
    expect(hit1.hpAfter).toBe(3);
    expect(hit1.guardOpened).toBe(true);
    expect(hit1.guardAfter).toBe(false);

    // 2. Atacante B (múltiplos atacantes) acerta abaixo de Maior contra Guarda Aberta -> garante Maior (-1 PV) e restaura Guarda!
    const hit2 = applyV1DamagePlan({
      hp: { base: 3, value: hit1.hpAfter, max: 3 },
      guard: hit1.nextGuard,
      tier: "belowMajor",
      hit: true,
      attackId: "atk-B"
    });
    expect(hit2.effectiveTier).toBe("major");
    expect(hit2.guardGuaranteedMajor).toBe(true);
    expect(hit2.pvLost).toBe(1);
    expect(hit2.hpAfter).toBe(2);
    expect(hit2.guardRestored).toBe(true);
    expect(hit2.guardAfter).toBe(true);

    // 3. Atacante C acerta abaixo de Maior -> encontra Guarda Alta novamente (abre Guarda, 0 PV)
    const hit3 = applyV1DamagePlan({
      hp: { base: 3, value: hit2.hpAfter, max: 3 },
      guard: hit2.nextGuard,
      tier: "belowMajor",
      hit: true,
      attackId: "atk-C"
    });
    expect(hit3.pvLost).toBe(0);
    expect(hit3.guardAfter).toBe(false);

    // 4. Guarda Aberta + ERRO -> CAND-GUARDA-01: erro conserva a Guarda Aberta com 0 PV!
    const miss4 = applyV1DamagePlan({
      hp: { base: 3, value: hit3.hpAfter, max: 3 },
      guard: hit3.nextGuard,
      tier: "belowMajor",
      hit: false,
      attackId: "atk-D"
    });
    expect(miss4.pvLost).toBe(0);
    expect(miss4.hpAfter).toBe(2);
    expect(miss4.guardRestored).toBe(false);
    expect(miss4.guardAfter).toBe(false);

    // 5. Guarda Aberta + acerto Severa -> aplica Severa (-2 PV + Sequela, mais grave prevalece) e restaura Guarda!
    const severeOnOpen = applyV1DamagePlan({
      hp: { base: 3, value: 3, max: 3 },
      guard: { high: false },
      tier: "severe",
      hit: true,
      description: "Laceração profunda",
      attackId: "atk-E"
    });
    expect(severeOnOpen.effectiveTier).toBe("severe");
    expect(severeOnOpen.pvLost).toBe(2);
    expect(severeOnOpen.hpAfter).toBe(1);
    expect(severeOnOpen.createdSequela?.description).toBe("Laceração profunda");
    expect(severeOnOpen.guardRestored).toBe(true);
    expect(severeOnOpen.guardAfter).toBe(true);

    // 6. Início de turno reseta APENAS Ação/Movimento/Reação — jamais mexe na Guarda!
    const turnReset = resetTurnResources({ mainActionUsed: true, movementUsed: true, reactionUsed: true });
    expect(turnReset).toMatchObject({ mainActionUsed: false, movementUsed: false, reactionUsed: false });
    expect("guard" in turnReset).toBe(false);
  });

  it("B5: Ataque Inconsequente exige Guarda Alta, aplica bônus configurável SOMENTE no ataque e bloqueia com Guarda Aberta", () => {
    const allowed = resolveRecklessAttackChoice({
      requested: true,
      attackerGuardHigh: true,
      bonus: 2
    });
    expect(allowed.applied).toBe(true);
    expect(allowed.attackBonus).toBe(2);
    expect(allowed.opensAttackerGuard).toBe(true);

    // Bônus experimental configurável (ex.: +3)
    const customBonus = resolveRecklessAttackChoice({
      requested: true,
      attackerGuardHigh: true,
      bonus: 3
    });
    expect(customBonus.attackBonus).toBe(3);

    // Bloqueado se Guarda já estiver Aberta (não acumula na mesma ação ou em estado Aberto)
    const blocked = resolveRecklessAttackChoice({
      requested: true,
      attackerGuardHigh: false,
      bonus: 2
    });
    expect(blocked.applied).toBe(false);
    expect(blocked.attackBonus).toBe(0);
    expect(blocked.opensAttackerGuard).toBe(false);
    expect(blocked.blockedReason).toBe("guardAlreadyOpen");
  });

  it("C1–C4: Críticos Naturais 2d10 (19–20 = crítico sem dado bônus; 2–3 = falha automática; 9+9+mod não é crit; 1d20 Death Save intacto)", () => {
    // 19–20 natural -> Crítico Natural sem dado extra na v3.0 (D6)
    const crit1 = evaluateNatural2d10Faces([10, 9]);
    expect(crit1.isNaturalCrit).toBe(true);
    expect(crit1.isNaturalFumble).toBe(false);
    expect(crit1.bonusFormula).toBeNull();

    const crit2 = evaluateNatural2d10Faces([10, 10]);
    expect(crit2.isNaturalCrit).toBe(true);
    expect(crit2.bonusFormula).toBeNull();

    // 9 + 9 = 18 (+ modificador) NÃO dispara crítico natural
    const nonCrit = evaluateNatural2d10Faces([9, 9]);
    expect(nonCrit.isNaturalCrit).toBe(false);
    expect(nonCrit.isNaturalFumble).toBe(false);

    // 2–3 dispara falha automática mesmo com total >= dificuldade ou ataque >= defesa
    const fumble = evaluateNatural2d10Faces([1, 2]);
    expect(fumble.isNaturalFumble).toBe(true);
    expect(fumble.isNaturalCrit).toBe(false);

    const checkFumble = evaluateCheckResult(18, 10, { isNaturalFumble: true });
    expect(checkFumble.success).toBe(false);
    expect(checkFumble.shifts).toBe(0);

    const hitFumble = calculateHit({ attackTotal: 20, targetDefense: 10, isNaturalFumble: true });
    expect(hitFumble.hit).toBe(false);
    expect(hitFumble.shifts).toBe(0);

    // 19–20 no ataque converte erro numérico em acerto automático com 0 Shifts (M2)
    const critAutoHit = calculateHit({ attackTotal: 12, targetDefense: 14, isNaturalCrit: true });
    expect(critAutoHit.hit).toBe(true);
    expect(critAutoHit.shifts).toBe(0);

    const normalMiss = calculateHit({ attackTotal: 12, targetDefense: 14, isNaturalCrit: false, isNaturalFumble: false });
    expect(normalMiss.hit).toBe(false);

    // Sem dado extra legado em critBonusTotal quando dano crítico já foi dobrado na fórmula
    const dmg = calculateDamage({
      weaponRollTotal: 11,
      flatDamageBonus: 2,
      shifts: 1,
      critBonusTotal: 0
    });
    expect(dmg.critBonusTotal).toBe(0);
    expect(dmg.total).toBe(14);

    // Death Save 1d20 continua obedecendo exatamente 1 / 2-10 / 11-19 / 20
    expect(evaluateDeathSaveDie(1).outcome).toBe("critFailure");
    expect(evaluateDeathSaveDie(20).outcome).toBe("critSuccess");
  });
});
