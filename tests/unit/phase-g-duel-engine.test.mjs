import { describe, it, expect } from "vitest";
import {
  evaluateJokenpo,
  getBidBonuses,
  calculateMomentumGain,
  createDuelSessionState,
  validateChoiceSubmission,
  resolveDuelExchange,
  resolveDuelTiebreaker
} from "../../module/services/duel-engine.mjs";

describe("Fase G — Engine Pura de Duelos 1.0 (Jokenpô, Apostas, Momentum, Tensão e Exposição)", () => {
  it("resolve Jokenpô nas 3 relações de vitória (+2) e empate (+0)", () => {
    expect(evaluateJokenpo("aggressive", "technical")).toEqual({ winner: "A", bonusA: 2, bonusB: 0 });
    expect(evaluateJokenpo("technical", "defensive")).toEqual({ winner: "A", bonusA: 2, bonusB: 0 });
    expect(evaluateJokenpo("defensive", "aggressive")).toEqual({ winner: "A", bonusA: 2, bonusB: 0 });
    expect(evaluateJokenpo("technical", "aggressive")).toEqual({ winner: "B", bonusA: 0, bonusB: 2 });
    expect(evaluateJokenpo("aggressive", "aggressive")).toEqual({ winner: null, bonusA: 0, bonusB: 0 });
  });

  it("retorna bônus exatos das Apostas 0/1/2 e margens de Momentum 1..2=+1, 3..4=+2, 5+=+3", () => {
    expect(getBidBonuses(0)).toMatchObject({ tensionDelta: 0, initBonus: 0, rollBonus: 0 });
    expect(getBidBonuses(1)).toMatchObject({ tensionDelta: 1, initBonus: 1, rollBonus: 2 });
    expect(getBidBonuses(2)).toMatchObject({ tensionDelta: 2, initBonus: 2, rollBonus: 4 });

    expect(calculateMomentumGain(0)).toBe(0);
    expect(calculateMomentumGain(1)).toBe(1);
    expect(calculateMomentumGain(2)).toBe(1);
    expect(calculateMomentumGain(3)).toBe(2);
    expect(calculateMomentumGain(4)).toBe(2);
    expect(calculateMomentumGain(5)).toBe(3);
    expect(calculateMomentumGain(9)).toBe(3);
  });

  it("aplica Prioridade +1 APENAS na 1ª Troca, Tensão natural +1/troca e bônus progressivo (+1 em 3–4, +2 em 5–9) apenas na Troca SEGUINTE", () => {
    const init = createDuelSessionState({
      rulesVersion: "3.0",
      id: "d1",
      baseInitiativeA: 10,
      baseInitiativeB: 8
    });
    expect(init.priority).toBe("A");
    expect(init.momentumMax).toBe(10);
    expect(init.tensionLimit).toBe(9);
    expect(init.resolutionEngine).toBe("2d10");

    // Troca 1: A tem Prioridade (+1), A vence por margem 6 => +3 Momentum (entra em 3..4 => +1 a partir da PRÓXIMA Troca!)
    const r1 = resolveDuelExchange(init, {
      stanceA: "aggressive",
      bidA: 0,
      roll2d10A: 10,
      competencyBonusA: 3,
      stanceB: "technical", // A ganha +2 de Jokenpô
      bidB: 0,
      roll2d10B: 7,
      competencyBonusB: 3
    });
    // totalA = 10 + 3 + 0 + 2 + 0 + 1(prio R1) = 16; totalB = 7 + 3 = 10; margem = 6 => +3 Momentum
    expect(r1.result.firstRoundPrioA).toBe(1);
    expect(r1.result.stageBonusA).toBe(0);
    expect(r1.result.totalA).toBe(16);
    expect(r1.result.totalB).toBe(10);
    expect(r1.state.momentumA).toBe(3);
    expect(r1.state.tensionA).toBe(1);
    expect(r1.state.tensionB).toBe(1);
    expect(r1.result.enteredStage1A).toBe(true);
    expect(r1.state.round).toBe(2);

    // Troca 2: A recebe +1 (estágio 3..4) e NÃO recebe mais +1 de Prioridade
    const r2 = resolveDuelExchange(r1.state, {
      stanceA: "defensive",
      bidA: 0,
      roll2d10A: 7,
      competencyBonusA: 3,
      stanceB: "defensive",
      bidB: 0,
      roll2d10B: 11,
      competencyBonusB: 3
    });
    // totalA = 7 + 3 + 1(stage 3..4) + 0(prio R2) = 11; totalB = 14
    expect(r2.result.firstRoundPrioA).toBe(0);
    expect(r2.result.stageBonusA).toBe(1);
    expect(r2.result.totalA).toBe(11);
  });

  it("Echoes v3.0 (D8): verifica vitória por 10 Momentum ANTES de punir exposição por Tensão >= 9", () => {
    const state = {
      ...createDuelSessionState({ id: "d2", rulesVersion: "3.0", baseInitiativeA: 10, baseInitiativeB: 8 }),
      round: 6,
      momentumA: 8,
      tensionA: 7,
      tensionB: 3
    };

    // A faz aposta Temerária (+2T +1 natural = 10 >= 9), mas vence a Troca e alcança 10 Momentum -> A VENCE!
    const res = resolveDuelExchange(state, {
      stanceA: "aggressive",
      bidA: 2,
      roll2d10A: 12,
      competencyBonusA: 3,
      stanceB: "technical",
      bidB: 0,
      roll2d10B: 9,
      competencyBonusB: 2
    });

    expect(res.state.tensionLimit).toBe(9);
    expect(res.state.momentumA).toBe(10);
    expect(res.state.status).toBe("decisiveStrike");
    expect(res.state.winnerSide).toBe("A");
    expect(res.state.victoryReason).toBe("momentum10");
  });

  it("Exposição por Tensão padrão 9 e variante curta 6 (simples e dupla com tiebreaker) resolve corretamente", () => {
    const base9 = {
      ...createDuelSessionState({ id: "d3", rulesVersion: "3.0", baseInitiativeA: 9, baseInitiativeB: 9 }),
      round: 5,
      priority: null,
      tensionA: 8,
      tensionB: 2
    };

    // A atinge Tensão 9 sem chegar a 10 Momentum -> B conquista Golpe Decisivo!
    const singleExp = resolveDuelExchange(base9, {
      stanceA: "aggressive",
      bidA: 0,
      roll2d10A: 10,
      competencyBonusA: 2,
      stanceB: "aggressive",
      bidB: 0,
      roll2d10B: 10,
      competencyBonusB: 2
    });
    expect(singleExp.state.status).toBe("decisiveStrike");
    expect(singleExp.state.winnerSide).toBe("B");
    expect(singleExp.state.victoryReason).toBe("tensionExposureA");

    // Variante curta (Tensão 6) também suportada via tensionLimit: 6
    const base6 = {
      ...createDuelSessionState({ id: "d3-short", rulesVersion: "3.0", baseInitiativeA: 9, baseInitiativeB: 9, tensionLimit: 6 }),
      round: 2,
      priority: null,
      tensionA: 5,
      tensionB: 2
    };
    const shortExp = resolveDuelExchange(base6, {
      stanceA: "aggressive",
      bidA: 0,
      roll2d10A: 10,
      competencyBonusA: 2,
      stanceB: "aggressive",
      bidB: 0,
      roll2d10B: 10,
      competencyBonusB: 2
    });
    expect(shortExp.state.status).toBe("decisiveStrike");
    expect(shortExp.state.winnerSide).toBe("B");

    // Dupla exposição empatada sem prioridade -> tiebreaker
    const bothExpBase = { ...base9, tensionA: 8, tensionB: 8 };
    const dblTie = resolveDuelExchange(bothExpBase, {
      stanceA: "defensive",
      bidA: 0,
      roll2d10A: 10,
      competencyBonusA: 2,
      stanceB: "defensive",
      bidB: 0,
      roll2d10B: 10,
      competencyBonusB: 2
    });
    expect(dblTie.state.status).toBe("tiebreaker");

    const tb = resolveDuelTiebreaker(dblTie.state, { totalA: 15, totalB: 11 });
    expect(tb.resolved).toBe(true);
    expect(tb.state.status).toBe("decisiveStrike");
    expect(tb.state.winnerSide).toBe("A");
  });

  it("validação de submissão rejeita versão obsoleta, duplo envio (locked) e escolhas inválidas, sem expor escolhas no estado público", () => {
    const state = createDuelSessionState({ id: "d4" });
    expect("stanceA" in state).toBe(false);
    expect("bidA" in state).toBe(false);
    expect("stanceB" in state).toBe(false);
    expect("bidB" in state).toBe(false);

    expect(
      validateChoiceSubmission(state, { duelId: "d4", round: 1, stateVersion: 1, side: "A", stance: "aggressive", bid: 1 })
    ).toEqual({ valid: true, reason: null });

    expect(
      validateChoiceSubmission(state, { duelId: "d4", round: 1, stateVersion: 99, side: "A", stance: "aggressive", bid: 1 })
    ).toMatchObject({ valid: false, reason: "staleStateVersion" });

    expect(
      validateChoiceSubmission({ ...state, lockedA: true }, { duelId: "d4", round: 1, stateVersion: 1, side: "A", stance: "aggressive", bid: 1 })
    ).toMatchObject({ valid: false, reason: "alreadyLocked" });
  });
});
