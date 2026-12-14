import { describe, it, expect } from "vitest";
import {
  createDuelSessionState,
  resolveDuelExchange,
  buildExchangeNarrativeSummary
} from "../../module/services/duel-engine.mjs";

describe("Fase H3 — Duelos: Configurações GM, ExchangeId Idempotente e Histórico Narrativo Determinístico", () => {
  it("inicializa showToAll=false e publishExchangeCards=true por padrão e gera exchangeId único por Troca", () => {
    const state = createDuelSessionState({
      id: "duel_h3_test",
      actorAName: "Agente Helena",
      actorBName: "Sombra Alfa",
      baseInitiativeA: 12,
      baseInitiativeB: 9
    });

    expect(state.showToAll).toBe(false);
    expect(state.publishExchangeCards).toBe(true);

    const r1 = resolveDuelExchange(state, {
      stanceA: "aggressive",
      bidA: 1,
      roll2d6A: 8,
      competencyBonusA: 5,
      stanceB: "technical",
      bidB: 0,
      roll2d6B: 7,
      competencyBonusB: 4
    });

    expect(r1.result.exchangeId).toBe("duel_h3_test:r1");
    expect(r1.state.history[0].exchangeId).toBe("duel_h3_test:r1");
    // Nenhum campo de escolha secreta pendente vaza no estado público
    expect(r1.state.stanceA).toBeUndefined();
    expect(r1.state.stanceB).toBeUndefined();
    expect(r1.state.bidA).toBeUndefined();
    expect(r1.state.bidB).toBeUndefined();
  });

  it("gera narrativa determinística cobrindo vitória por margem, Jokenpô e marco de 3 Momentum", () => {
    const state = createDuelSessionState({
      id: "duel_narr_1",
      actorAName: "Helena",
      actorBName: "Vesper",
      baseInitiativeA: 11,
      baseInitiativeB: 9
    });

    const { result } = resolveDuelExchange(state, {
      stanceA: "aggressive",
      bidA: 1,
      roll2d6A: 10,
      competencyBonusA: 4,
      stanceB: "technical",
      bidB: 0,
      roll2d6B: 6,
      competencyBonusB: 3
    });

    const text = buildExchangeNarrativeSummary(result, { nameA: "Helena", nameB: "Vesper" });
    expect(text).toContain("Helena vence a Troca 1");
    expect(text).toContain("Agressiva");
    expect(text).toContain("Técnica");
    expect(text).toContain("+3 Momentum");
    expect(text).toContain("leitura tática superior (+2)");
    expect(text).toContain("3+ Momentum (+1 a partir da próxima Troca)");
  });

  it("gera narrativa determinística para empate (+1 ambos), crítico mútuo (+1 ambos) e dupla falha crítica (0 Momentum)", () => {
    // Empate convencional em 2d10 (mesmo com Prioridade A definida): ambos ganham +1 Momentum!
    const withPrio = createDuelSessionState({
      id: "duel_narr_prio",
      actorAName: "Kira",
      actorBName: "Nox",
      baseInitiativeA: 12,
      baseInitiativeB: 8
    });
    const rTie = resolveDuelExchange(withPrio, {
      stanceA: "defensive",
      bidA: 0,
      roll2d10A: 9,
      competencyBonusA: 3, // +1 prio R1 = 13
      stanceB: "defensive",
      bidB: 0,
      roll2d10B: 10,
      competencyBonusB: 3 // 13
    });
    const textTie = buildExchangeNarrativeSummary(rTie.result, { nameA: "Kira", nameB: "Nox" });
    expect(textTie).toContain("Troca 1 empatada (13 vs 13)");
    expect(textTie).toContain("ambos conquistam +1 Momentum");
    expect(rTie.state.momentumA).toBe(1);
    expect(rTie.state.momentumB).toBe(1);

    // Duplo Crítico Natural (19–20 vs 19–20): +1 Momentum para ambos
    const rDoubleCrit = resolveDuelExchange(withPrio, {
      stanceA: "technical",
      bidA: 0,
      roll2d10A: 19,
      facesA: [10, 9],
      competencyBonusA: 4,
      stanceB: "technical",
      bidB: 0,
      roll2d10B: 20,
      facesB: [10, 10],
      competencyBonusB: 4
    });
    const textDoubleCrit = buildExchangeNarrativeSummary(rDoubleCrit.result, { nameA: "Kira", nameB: "Nox" });
    expect(textDoubleCrit).toContain("Crítico Natural simultâneo (19–20 vs 19–20");
    expect(textDoubleCrit).toContain("ambos conquistam +1 Momentum");

    // Dupla Falha Crítica (2–3 vs 2–3, Decisão D4): 0 Momentum concedido
    const rDoubleFumble = resolveDuelExchange(withPrio, {
      stanceA: "technical",
      bidA: 0,
      roll2d10A: 2,
      facesA: [1, 1],
      competencyBonusA: 4,
      stanceB: "technical",
      bidB: 0,
      roll2d10B: 3,
      facesB: [1, 2],
      competencyBonusB: 4
    });
    const textDoubleFumble = buildExchangeNarrativeSummary(rDoubleFumble.result, { nameA: "Kira", nameB: "Nox" });
    expect(textDoubleFumble).toContain("Falha Crítica simultânea (2–3 vs 2–3");
    expect(textDoubleFumble).toContain("0 Momentum concedido");
  });

  it("gera narrativa determinística para Exposição por Tensão 9 (padrão D8) e Dupla Exposição", () => {
    const base = {
      ...createDuelSessionState({
        id: "duel_narr_exp",
        rulesVersion: "3.0",
        actorAName: "Agente A",
        actorBName: "Agente B",
        baseInitiativeA: 10,
        baseInitiativeB: 9
      }),
      round: 5,
      tensionA: 7,
      tensionB: 2
    };

    const singleExp = resolveDuelExchange(base, {
      stanceA: "aggressive",
      bidA: 1, // 7 + 1 + 1 = 9 (exposto)
      roll2d10A: 11,
      competencyBonusA: 3,
      stanceB: "aggressive",
      bidB: 0, // 2 + 1 = 3
      roll2d10B: 9,
      competencyBonusB: 3
    });
    const textExp = buildExchangeNarrativeSummary(singleExp.result, { nameA: "Agente A", nameB: "Agente B" });
    expect(textExp).toContain("Agente A atingiu Tensão 9 e ficou Exposto");
    expect(textExp).toContain("Agente B conquista o Golpe Decisivo");

    const doubleBase = { ...base, tensionA: 7, tensionB: 7 };
    const doubleExp = resolveDuelExchange(doubleBase, {
      stanceA: "aggressive",
      bidA: 1,
      roll2d10A: 14,
      competencyBonusA: 3,
      stanceB: "defensive",
      bidB: 1,
      roll2d10B: 9,
      competencyBonusB: 2
    });
    const textDouble = buildExchangeNarrativeSummary(doubleExp.result, { nameA: "Agente A", nameB: "Agente B" });
    expect(textDouble).toContain("Dupla Exposição");
    expect(textDouble).toContain("Golpe Decisivo");
  });
});
