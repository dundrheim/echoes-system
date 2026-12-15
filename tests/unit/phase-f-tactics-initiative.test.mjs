import { describe, it, expect } from "vitest";
import {
  toggleEngagementPair,
  removeCombatantEngagements,
  areCombatantsEngaged,
  calculateFlankBonus,
  calculateMovementAllowance,
  consumeCombatResource,
  resetTurnResources,
  evaluateOpportunityAttack,
  setAbstractRangePair,
  getAbstractRangePair
} from "../../module/services/tactics.mjs";

describe("Fase F — Tática, Economia de Ações, Engajamento, Flanco, Corrida, Recuo e AoO", () => {
  it("Flanco / Superioridade Numérica: 1 aliado = +0, 2 aliados = +1, 3+ aliados = +2 apenas melee engajado", () => {
    const combatantsById = {
      pc1: { id: "pc1", team: "friendly", defeated: false, downed: false },
      pc2: { id: "pc2", team: "friendly", defeated: false, downed: false },
      pc3: { id: "pc3", team: "friendly", defeated: false, downed: false },
      boss: { id: "boss", team: "hostile", defeated: false, downed: false }
    };

    // Sem engajamento explícito -> +0
    expect(calculateFlankBonus({ engagements: [], attackerId: "pc1", targetId: "boss", combatantsById, isMelee: true }).bonus).toBe(0);

    // 1 aliado engajado -> +0
    let eng = toggleEngagementPair([], "pc1", "boss", true).engagements;
    expect(calculateFlankBonus({ engagements: eng, attackerId: "pc1", targetId: "boss", combatantsById, isMelee: true })).toMatchObject({
      bonus: 0,
      engagedAlliesCount: 1
    });

    // 2 aliados engajados -> +1
    eng = toggleEngagementPair(eng, "pc2", "boss", true).engagements;
    expect(calculateFlankBonus({ engagements: eng, attackerId: "pc1", targetId: "boss", combatantsById, isMelee: true })).toMatchObject({
      bonus: 1,
      engagedAlliesCount: 2
    });

    // 3 aliados engajados -> +2
    eng = toggleEngagementPair(eng, "pc3", "boss", true).engagements;
    expect(calculateFlankBonus({ engagements: eng, attackerId: "pc1", targetId: "boss", combatantsById, isMelee: true })).toMatchObject({
      bonus: 2,
      engagedAlliesCount: 3
    });

    // Ataque à distância NÃO recebe bônus de flanco
    expect(calculateFlankBonus({ engagements: eng, attackerId: "pc1", targetId: "boss", combatantsById, isMelee: false }).bonus).toBe(0);

    // Remover 1 aliado volta para +1
    eng = toggleEngagementPair(eng, "pc3", "boss", false).engagements;
    expect(calculateFlankBonus({ engagements: eng, attackerId: "pc1", targetId: "boss", combatantsById, isMelee: true }).bonus).toBe(1);
  });

  it("Corrida (Sprint) move até 2 faixas TOTAIS (+ bônus de Mobilidade de Dom) sem extrapolar movimento normal", () => {
    expect(calculateMovementAllowance({ isSprint: false, mobilityBonusBands: 0 })).toEqual({
      baseBands: 1,
      mobilityBonusBands: 0,
      totalBands: 1,
      consumesAction: false,
      consumesMovement: true
    });

    expect(calculateMovementAllowance({ isSprint: true, mobilityBonusBands: 0 })).toEqual({
      baseBands: 2,
      mobilityBonusBands: 0,
      totalBands: 2,
      consumesAction: true,
      consumesMovement: true
    });

    expect(calculateMovementAllowance({ isSprint: true, mobilityBonusBands: 1 }).totalBands).toBe(3);
  });

  it("Economia de ações (1 Principal, 1 Movimento, 1 Reação + ações extras de Dons) e reset de turno", () => {
    const start = resetTurnResources({ extraActionsTotal: 1 });
    expect(start).toMatchObject({
      mainActionUsed: false,
      movementUsed: false,
      reactionUsed: false,
      extraActionsTotal: 1,
      extraActionsUsed: 0
    });

    const a1 = consumeCombatResource(start, "action");
    expect(a1.allowed).toBe(true);
    expect(a1.next.mainActionUsed).toBe(true);

    // Segunda ação usa ação extra de Dom
    const a2 = consumeCombatResource(a1.next, "action");
    expect(a2.allowed).toBe(true);
    expect(a2.next.extraActionsUsed).toBe(1);

    // Terceira ação bloqueada
    const a3 = consumeCombatResource(a2.next, "action");
    expect(a3.allowed).toBe(false);
    expect(a3.reason).toBe("actionUnavailable");

    // Reset no próximo turno restaura tudo mantendo extraActionsTotal
    const reset = resetTurnResources(a2.next);
    expect(reset.mainActionUsed).toBe(false);
    expect(reset.extraActionsUsed).toBe(0);
    expect(reset.extraActionsTotal).toBe(1);
  });

  it("Ataque de Oportunidade consome Reação, bloqueia 2º AoO na mesma rodada e Recuo Cuidadoso nunca provoca AoO", () => {
    const first = evaluateOpportunityAttack({
      reactorResources: { reactionUsed: false },
      isEngaged: true,
      triggerType: "disengageCareless"
    });
    expect(first.allowed).toBe(true);
    expect(first.nextResources.reactionUsed).toBe(true);

    const second = evaluateOpportunityAttack({
      reactorResources: first.nextResources,
      isEngaged: true,
      triggerType: "disengageCareless"
    });
    expect(second.allowed).toBe(false);
    expect(second.reason).toBe("reactionUnavailable");

    const careful = evaluateOpportunityAttack({
      reactorResources: { reactionUsed: false },
      isEngaged: true,
      triggerType: "carefulDisengage"
    });
    expect(careful.allowed).toBe(false);
    expect(careful.reason).toBe("carefulDisengageSafe");
  });

  it("Gerencia pares simétricos de Engajamento e 5 faixas abstratas declaradas sem depender de grid", () => {
    let eng = toggleEngagementPair([], "c1", "boss", true).engagements;
    expect(areCombatantsEngaged(eng, "boss", "c1")).toBe(true);
    const removed = removeCombatantEngagements(eng, "c1");
    expect(removed.removedOpponents).toEqual(["boss"]);
    expect(removed.engagements).toEqual([]);

    const ranges = setAbstractRangePair({}, "c1", "boss", "medium");
    expect(getAbstractRangePair(ranges, "boss", "c1")).toBe("medium");
    expect(() => setAbstractRangePair({}, "c1", "boss", "pixels500")).toThrow(RangeError);
  });
});
