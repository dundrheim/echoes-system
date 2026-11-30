import { describe, it, expect } from "vitest";
import {
  createDuelSessionState,
  getDuelMomentumStageBonus,
  resolveDuelExchange
} from "../../module/services/duel-engine.mjs";

function makeSeededRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function roll2d6Seeded(rng) {
  const d1 = 1 + Math.floor(rng() * 6);
  const d2 = 1 + Math.floor(rng() * 6);
  return { total: d1 + d2, faces: [d1, d2] };
}

function simulateDuels({ tensionLimit, trials = 400, seed = 2026 }) {
  const rng = makeSeededRng(seed);
  const stances = ["aggressive", "defensive", "technical"];
  let totalRounds = 0;
  let byMomentum = 0;
  let byTension = 0;

  for (let i = 0; i < trials; i++) {
    let state = createDuelSessionState({
      id: `sim_${tensionLimit}_${i}`,
      baseInitiativeA: 10,
      baseInitiativeB: 9,
      tensionLimit,
      momentumMax: 10
    });

    while (state.status === "waiting" && state.round <= 30) {
      const rA = roll2d6Seeded(rng);
      const rB = roll2d6Seeded(rng);
      const isCritA = rA.faces[0] === 6 && rA.faces[1] === 6;
      const isCritB = rB.faces[0] === 6 && rB.faces[1] === 6;
      const isFumbleA = rA.faces[0] === 1 && rA.faces[1] === 1;
      const isFumbleB = rB.faces[0] === 1 && rB.faces[1] === 1;
      const critBonusA = isCritA ? (1 + Math.floor(rng() * 6)) : 0;
      const critBonusB = isCritB ? (1 + Math.floor(rng() * 6)) : 0;
      const stanceA = stances[Math.floor(rng() * 3)];
      const stanceB = stances[Math.floor(rng() * 3)];
      const bidA = state.tensionA <= tensionLimit - 3 ? Math.floor(rng() * 3) : 0;
      const bidB = state.tensionB <= tensionLimit - 3 ? Math.floor(rng() * 3) : 0;

      const step = resolveDuelExchange(state, {
        stanceA,
        bidA,
        roll2d6A: rA.total,
        facesA: rA.faces,
        competencyBonusA: 3,
        critBonusA,
        isNaturalCritA: isCritA,
        isNaturalFumbleA: isFumbleA,
        stanceB,
        bidB,
        roll2d6B: rB.total,
        facesB: rB.faces,
        competencyBonusB: 3,
        critBonusB,
        isNaturalCritB: isCritB,
        isNaturalFumbleB: isFumbleB
      });
      state = step.state;
    }

    totalRounds += state.history.length;
    if (state.victoryReason === "momentum10" || state.victoryReason === "simultaneousMomentum10") {
      byMomentum += 1;
    } else {
      byTension += 1;
    }
  }

  return {
    tensionLimit,
    trials,
    avgRounds: Number((totalRounds / trials).toFixed(2)),
    momentumWinPct: Number(((byMomentum / trials) * 100).toFixed(1)),
    tensionEndPct: Number(((byTension / trials) * 100).toFixed(1))
  };
}

describe("Echoes v1.0 — Gate G4: Duelo 10 Momentum, +1/+2 Progressivo, 6,6/1,1 e Tensão 6 vs 9", () => {
  it("H1–H2: bônus progressivo contínuo 0..2=+0, 3..4=+1, 5..9=+2 (substitui +1, NUNCA +3) e vitória somente em 10 Momentum", () => {
    expect(getDuelMomentumStageBonus(0)).toBe(0);
    expect(getDuelMomentumStageBonus(2)).toBe(0);
    expect(getDuelMomentumStageBonus(3)).toBe(1);
    expect(getDuelMomentumStageBonus(4)).toBe(1);
    expect(getDuelMomentumStageBonus(5)).toBe(2);
    expect(getDuelMomentumStageBonus(9)).toBe(2);

    // 5 Momentum NÃO encerra mais o duelo — entra no estágio +2 para a próxima Troca!
    const s1 = {
      ...createDuelSessionState({ id: "g4-prog", baseInitiativeA: 10, baseInitiativeB: 8 }),
      round: 2,
      momentumA: 4,
      tensionA: 1,
      tensionB: 1
    };
    const r2 = resolveDuelExchange(s1, {
      stanceA: "defensive",
      bidA: 0,
      roll2d6A: 9, // +3 comp + 1(stage 3..4) = 13
      competencyBonusA: 3,
      stanceB: "defensive",
      bidB: 0,
      roll2d6B: 7, // +3 comp = 10 -> margem 3 => +2 Mom (4 -> 6)
      competencyBonusB: 3
    });
    expect(r2.result.stageBonusA).toBe(1);
    expect(r2.state.momentumA).toBe(6);
    expect(r2.state.status).toBe("waiting"); // Não encerra em 5/6!
    expect(r2.result.enteredStage2A).toBe(true);

    // Troca 3 com Momentum 6: recebe exatamente +2 (substitui +1 — JAMAIS +3!)
    const r3 = resolveDuelExchange(r2.state, {
      stanceA: "defensive",
      bidA: 0,
      roll2d6A: 7, // +3 comp + 2(stage 5..9) = 12
      competencyBonusA: 3,
      stanceB: "defensive",
      bidB: 0,
      roll2d6B: 7, // +3 comp = 10 -> margem 2 => +1 Mom (6 -> 7)
      competencyBonusB: 3
    });
    expect(r3.result.stageBonusA).toBe(2);
    expect(r3.result.totalA).toBe(12);
    expect(r3.state.momentumA).toBe(7);
    expect(r3.state.status).toBe("waiting");

    // 9 -> 10 Momentum dispara Golpe Decisivo!
    const s9 = { ...r3.state, momentumA: 9, tensionA: 2, tensionB: 2 };
    const rWin = resolveDuelExchange(s9, {
      stanceA: "aggressive",
      bidA: 0,
      roll2d6A: 9,
      competencyBonusA: 3,
      stanceB: "technical",
      bidB: 0,
      roll2d6B: 7,
      competencyBonusB: 3
    });
    expect(rWin.state.momentumA).toBe(10);
    expect(rWin.state.status).toBe("decisiveStrike");
    expect(rWin.state.winnerSide).toBe("A");
    expect(rWin.state.victoryReason).toBe("momentum10");
  });

  it("H3–H4: Tensão 6 (padrão) vs Tensão 9 (experimental) snapshottada por duelo e integração 6,6 (+1d6) / 1,1 (derrota automática)", () => {
    // Tensão 9 experimental não expõe em Tensão 6!
    const duel9 = {
      ...createDuelSessionState({ id: "g4-t9", tensionLimit: 9 }),
      round: 5,
      tensionA: 5,
      tensionB: 5
    };
    const r6 = resolveDuelExchange(duel9, {
      stanceA: "defensive",
      bidA: 0,
      roll2d6A: 8,
      competencyBonusA: 2,
      stanceB: "defensive",
      bidB: 0,
      roll2d6B: 7,
      competencyBonusB: 2
    });
    expect(r6.state.tensionA).toBe(6);
    expect(r6.state.status).toBe("waiting"); // Ainda não chegou em 9!

    // Em Tensão 8 -> 9 expõe normalmente
    const near9 = { ...r6.state, tensionA: 8, tensionB: 4 };
    const r9 = resolveDuelExchange(near9, {
      stanceA: "defensive",
      bidA: 0,
      roll2d6A: 7,
      competencyBonusA: 2,
      stanceB: "defensive",
      bidB: 0,
      roll2d6B: 7,
      competencyBonusB: 2
    });
    expect(r9.state.tensionA).toBe(9);
    expect(r9.state.status).toBe("decisiveStrike");
    expect(r9.state.winnerSide).toBe("B");
    expect(r9.state.victoryReason).toBe("tensionExposureA");

    // 6,6 soma +1d6 na Troca de Duelo; 1,1 perde a Troca automaticamente mesmo com bônus maior
    const baseCrit = createDuelSessionState({ id: "g4-crit", baseInitiativeA: 10, baseInitiativeB: 9 });
    const critRes = resolveDuelExchange(baseCrit, {
      stanceA: "defensive",
      bidA: 0,
      roll2d6A: 12,
      facesA: [6, 6],
      critBonusA: 5,
      isNaturalCritA: true,
      competencyBonusA: 2,
      stanceB: "defensive",
      bidB: 0,
      roll2d6B: 10,
      facesB: [5, 5],
      competencyBonusB: 2
    });
    expect(critRes.result.critBonusA).toBe(5);
    expect(critRes.result.totalA).toBe(12 + 5 + 2 + 1); // +1 prio R1 = 20

    const fumbleRes = resolveDuelExchange(baseCrit, {
      stanceA: "aggressive",
      bidA: 2,
      roll2d6A: 2,
      facesA: [1, 1],
      isNaturalFumbleA: true,
      competencyBonusA: 10,
      stanceB: "technical",
      bidB: 0,
      roll2d6B: 5,
      facesB: [2, 3],
      competencyBonusB: 0
    });
    expect(fumbleRes.result.exchangeWinner).toBe("B");
    expect(fumbleRes.result.decidedByFumble).toBe(true);
  });

  it("Comparativo determinístico de duração e forma de término: Tensão 6 (padrão) vs Tensão 9 (experimental) com 10 Momentum", () => {
    const stats6 = simulateDuels({ tensionLimit: 6, trials: 400, seed: 2026 });
    const stats9 = simulateDuels({ tensionLimit: 9, trials: 400, seed: 2026 });

    expect(stats6.avgRounds).toBeGreaterThan(2);
    expect(stats9.avgRounds).toBeGreaterThan(stats6.avgRounds);
    expect(stats9.momentumWinPct).toBeGreaterThan(stats6.momentumWinPct);
    console.info("[Echoes v1.0 G4 Simulation] Tension 6:", stats6, "| Tension 9:", stats9);
  });
});
