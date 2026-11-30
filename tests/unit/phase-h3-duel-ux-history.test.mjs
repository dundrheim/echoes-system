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

  it("gera narrativa determinística para empate resolvido por Prioridade e empate puro sem Prioridade", () => {
    // Empate numérico com Prioridade A
    const withPrio = createDuelSessionState({
      id: "duel_narr_prio",
      actorAName: "Kira",
      actorBName: "Nox",
      baseInitiativeA: 12,
      baseInitiativeB: 8
    });
    const rPrio = resolveDuelExchange(withPrio, {
      stanceA: "defensive",
      bidA: 0,
      roll2d6A: 7,
      competencyBonusA: 3, // +1 prio R1 = 11
      stanceB: "defensive",
      bidB: 0,
      roll2d6B: 8,
      competencyBonusB: 3 // 11
    });
    const textPrio = buildExchangeNarrativeSummary(rPrio.result, { nameA: "Kira", nameB: "Nox" });
    expect(textPrio).toContain("Empate numérico (11 vs 11)");
    expect(textPrio).toContain("Kira prevalece pela Prioridade");
    expect(textPrio).toContain("+1 Momentum");

    // Empate puro sem Prioridade
    const noPrio = createDuelSessionState({
      id: "duel_narr_tie",
      actorAName: "Kira",
      actorBName: "Nox",
      baseInitiativeA: 10,
      baseInitiativeB: 10
    });
    const rTie = resolveDuelExchange(noPrio, {
      stanceA: "technical",
      bidA: 0,
      roll2d6A: 7,
      competencyBonusA: 4,
      stanceB: "technical",
      bidB: 0,
      roll2d6B: 7,
      competencyBonusB: 4
    });
    const textTie = buildExchangeNarrativeSummary(rTie.result, { nameA: "Kira", nameB: "Nox" });
    expect(textTie).toContain("Troca 1 empatada (11 vs 11)");
    expect(textTie).toContain("ninguém conquista Momentum");
  });

  it("gera narrativa determinística para Exposição por Tensão 6 e Dupla Exposição", () => {
    const base = {
      ...createDuelSessionState({
        id: "duel_narr_exp",
        actorAName: "Agente A",
        actorBName: "Agente B",
        baseInitiativeA: 10,
        baseInitiativeB: 9
      }),
      round: 2,
      tensionA: 4,
      tensionB: 2
    };

    const singleExp = resolveDuelExchange(base, {
      stanceA: "aggressive",
      bidA: 1, // 4 + 1 + 1 = 6 (exposto)
      roll2d6A: 7,
      competencyBonusA: 3,
      stanceB: "aggressive",
      bidB: 0, // 2 + 1 = 3
      roll2d6B: 6,
      competencyBonusB: 3
    });
    const textExp = buildExchangeNarrativeSummary(singleExp.result, { nameA: "Agente A", nameB: "Agente B" });
    expect(textExp).toContain("Agente A atingiu Tensão 6 e ficou Exposto");
    expect(textExp).toContain("Agente B conquista o Golpe Decisivo");

    const doubleBase = { ...base, tensionA: 4, tensionB: 4 };
    const doubleExp = resolveDuelExchange(doubleBase, {
      stanceA: "aggressive",
      bidA: 1,
      roll2d6A: 9,
      competencyBonusA: 3,
      stanceB: "defensive",
      bidB: 1,
      roll2d6B: 6,
      competencyBonusB: 2
    });
    const textDouble = buildExchangeNarrativeSummary(doubleExp.result, { nameA: "Agente A", nameB: "Agente B" });
    expect(textDouble).toContain("Dupla Exposição");
    expect(textDouble).toContain("Golpe Decisivo");
  });
});
