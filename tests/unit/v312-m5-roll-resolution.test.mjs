import { describe, expect, it } from "vitest";
import {
  RESOLUTION_PHASES,
  applyResolutionChoice,
  classifyOutcomeRank,
  createResolutionState,
  evaluateResolutionOptions,
  selectBestVtOutcome,
  selectForceLimitOutcome,
  withResolutionLock
} from "../../module/services/roll-resolution.mjs";

describe("Echoes 3.1.2 — M5: Janela de Escolha, VT (melhor resultado) e Forçar o Limite (V06–V11, V15–V17, V19, V20)", () => {
  it("V06: VT transforma falha em sucesso com fórmula +5 contra CD 16 (naturais 10 e 12)", () => {
    const res = selectBestVtOutcome({
      original: { total: 15, naturalFaces: [4, 6] },
      rerolled: { total: 17, naturalFaces: [5, 7] },
      difficulty: 16
    });
    expect(res.adopted).toBe("rerolled");
    expect(res.chosen.total).toBe(17);
  });

  it("V07: VT após sucesso com rerrolagem pior (15 vs 2) mantém o melhor resultado sem falha crítica", () => {
    const res = selectBestVtOutcome({
      original: { total: 20, naturalFaces: [8, 7] },
      rerolled: { total: 7, naturalFaces: [1, 1] },
      difficulty: 16
    });
    expect(res.adopted).toBe("original");
    expect(res.chosen.total).toBe(20);
    expect(res.originalRank.category).toBe("success");
    expect(res.rerolledRank.category).toBe("critFailure");
  });

  it("V08: ataque com naturais 18 e 19 no mesmo modo seleciona o Crítico Natural (19)", () => {
    const res = selectBestVtOutcome({
      original: { total: 22, naturalFaces: [9, 9] },
      rerolled: { total: 23, naturalFaces: [10, 9] },
      defense: 15
    });
    expect(res.adopted).toBe("rerolled");
    expect(res.rerolledRank.category).toBe("critSuccess");
  });

  it("V19: empate exato entre original e rerrolagem por VT conserva o resultado original", () => {
    const res = selectBestVtOutcome({
      original: { total: 18, naturalFaces: [7, 6] },
      rerolled: { total: 18, naturalFaces: [8, 5] },
      difficulty: 16
    });
    expect(res.adopted).toBe("original");
    expect(res.chosen.naturalFaces).toEqual([7, 6]);
  });

  it("V09/V10/V17: Forçar o Limite adota novo resultado obrigatório (sucesso→falha) e encerra escolha contra segunda opção", () => {
    const original = { total: 18, naturalFaces: [6, 7] };
    const state = createResolutionState({
      logicalId: "roll-v09",
      cardType: "check",
      original,
      difficulty: 16,
      canVt: true,
      canForceLimit: true
    });
    expect(state.phase).toBe(RESOLUTION_PHASES.OPEN);

    const forced = selectForceLimitOutcome({
      original,
      rerolled: { total: 10, naturalFaces: [2, 3] }
    });
    expect(forced.adopted).toBe("rerolled");
    expect(forced.chosen.total).toBe(10);

    const applied = applyResolutionChoice(state, {
      choice: "forceLimit",
      rerolled: forced.chosen,
      costPaid: 2
    });
    expect(applied.ok).toBe(true);
    expect(applied.next.phase).toBe(RESOLUTION_PHASES.FINALIZED);
    expect(applied.next.adopted.total).toBe(10);

    // Tentativa de acionar VT após card finalizado é bloqueada (V10/V17)
    const secondTry = applyResolutionChoice(applied.next, {
      choice: "vt",
      rerolled: { total: 22, naturalFaces: [10, 10] }
    });
    expect(secondTry.ok).toBe(false);
    expect(secondTry.reason).toBe("alreadyResolved");

    const optsAfter = evaluateResolutionOptions({
      cardType: "check",
      hasVt: true,
      lucidityPayment: { allowed: true, cost: 2 },
      resolution: applied.next
    });
    expect(optsAfter.canKeep).toBe(false);
    expect(optsAfter.canVt).toBe(false);
    expect(optsAfter.canForceLimit).toBe(false);
  });

  it("V11/V15/V20: VT bloqueada em geração de VT/morte/dano/iniciativa/colapso/duelo; Virtude 0 LUC permite Forçar; 0 LUC sem Virtude bloqueia Forçar", () => {
    for (const blockedType of ["vtGeneration", "initiative", "damageManual", "collapse", "deathSave", "duelExchange"]) {
      const opts = evaluateResolutionOptions({
        cardType: blockedType,
        hasVt: true,
        lucidityPayment: { allowed: true, cost: 2 }
      });
      expect(opts.canVt).toBe(false);
    }

    // V15: Virtude com 0 LUC permite Forçar gratuitamente
    const virtueOpts = evaluateResolutionOptions({
      cardType: "check",
      hasVt: true,
      lucidityPayment: { allowed: true, cost: 0, freeByVirtue: true }
    });
    expect(virtueOpts.canForceLimit).toBe(true);
    expect(virtueOpts.canVt).toBe(true);

    // V20: 0 LUC sem Virtude bloqueia Forçar mas mantém VT
    const noLucOpts = evaluateResolutionOptions({
      cardType: "check",
      hasVt: true,
      lucidityPayment: { allowed: false, reason: "insufficientLucidity" }
    });
    expect(noLucOpts.canVt).toBe(true);
    expect(noLucOpts.canForceLimit).toBe(false);
    expect(noLucOpts.forceLimitReason).toBe("insufficientLucidity");
  });

  it("V10: withResolutionLock serializa solicitações concorrentes pelo mesmo ID lógico", async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    const first = withResolutionLock("logical-1", async () => {
      await gate;
      return { ok: true };
    });
    const concurrent = await withResolutionLock("logical-1", async () => ({ ok: true }));
    expect(concurrent).toEqual({ ok: false, locked: true, reason: "concurrentOperation" });
    release();
    expect(await first).toEqual({ ok: true });
    expect(classifyOutcomeRank({ total: 15, naturalFaces: [7, 8] }).category).toBe("open");
  });
});
