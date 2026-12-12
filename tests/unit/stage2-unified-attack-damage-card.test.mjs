import { describe, it, expect } from "vitest";
import {
  buildTargetStateSnapshot,
  detectTargetStateDrift,
  formatResolvedDamageSummary,
  serializeRollsForChatUpdate
} from "../../module/services/combat.mjs";

describe("Etapa 2 — Card Único de Ataque/Dano Resolvido e Detecção de Drift", () => {
  it("formatResolvedDamageSummary elimina 'Efeito previsto' e exibe PV/Guarda/Sequela/Golpe Debilitante explicitamente", () => {
    const heavy = formatResolvedDamageSummary({
      damageTotal: 18,
      hasTarget: true,
      hit: true,
      consequencePreview: { isDebilitating: false, triggersSequela: true, guardOpens: false, pvLossPreview: 3 }
    });
    expect(heavy.headline).toBe("Dano: 18 • −3 VIT • Sequela");
    expect(heavy.headline).not.toContain("Efeito previsto");
    expect(heavy.requiresSequelaPrompt).toBe(true);
    expect(heavy.pvLoss).toBe(3);
    expect(heavy.showApplyButton).toBe(true);

    const guardOpen = formatResolvedDamageSummary({
      damageTotal: 8,
      hasTarget: true,
      hit: true,
      consequencePreview: { isDebilitating: false, guardOpens: true, pvLossPreview: 0 }
    });
    expect(guardOpen.headline).toBe("Dano: 8 • Abaixo do LR • Abrir Guarda (−0 VIT)");
    expect(guardOpen.applyButtonLabel).toBe("Abrir Guarda (−0 VIT)");
    expect(guardOpen.showApplyButton).toBe(true);

    const guardGuaranteedHit = formatResolvedDamageSummary({
      damageTotal: 8,
      hasTarget: true,
      hit: true,
      consequencePreview: { isDebilitating: false, guardGuaranteedHit: true, pvLossPreview: 1 }
    });
    expect(guardGuaranteedHit.headline).toBe("Dano: 8 • Abaixo do LR (Guarda aberta) • −1 VIT");
    expect(guardGuaranteedHit.pvLoss).toBe(1);

    const debilitating = formatResolvedDamageSummary({
      damageTotal: 24,
      hasTarget: true,
      hit: true,
      consequencePreview: { isDebilitating: true, debilitatingThreshold: 24, pvLossPreview: 5 }
    });
    expect(debilitating.headline).toBe("Dano: 24 • Golpe Debilitante (≥ 24) • Incapacitado imediato");

    const untargeted = formatResolvedDamageSummary({
      damageTotal: 12,
      hasTarget: false,
      hit: null,
      consequencePreview: null
    });
    expect(untargeted.headline).toBe("Dano: 12 • Perda de VIT não determinada (sem alvo)");
    expect(untargeted.showApplyButton).toBe(false);

    const missGuardOpen = formatResolvedDamageSummary({
      damageTotal: null,
      hasTarget: true,
      hit: false,
      targetGuardOpenOnMiss: true
    });
    expect(missGuardOpen.showApplyButton).toBe(true);
    expect(missGuardOpen.applyButtonLabel).toBe("Restaurar Guarda Alta");

    const missGuardHigh = formatResolvedDamageSummary({
      damageTotal: null,
      hasTarget: true,
      hit: false,
      targetGuardOpenOnMiss: false
    });
    expect(missGuardHigh.showApplyButton).toBe(false);
  });

  it("detectTargetStateDrift detecta mudança fora de ordem de Guarda, PV ou Limiares antes de aplicar", () => {
    const target = {
      type: "character",
      system: {
        attributes: { physical: 2, reflexes: 2, spirit: 1 },
        hp: { base: 3, value: 3, modifier: 0 },
        guard: { high: true, ignoreGuard: false },
        overrides: {}
      },
      items: []
    };

    const snap = buildTargetStateSnapshot(target, { damageType: "physical" });
    expect(detectTargetStateDrift({ snapshot: snap, liveTargetActor: target, damageType: "physical" }).drifted).toBe(false);

    // Alvo sofreu outro ataque antes (Guarda abriu e PV caiu para 2)
    target.system.guard.high = false;
    target.system.hp.value = 2;
    const drift = detectTargetStateDrift({ snapshot: snap, liveTargetActor: target, damageType: "physical" });
    expect(drift.drifted).toBe(true);
    expect(drift.changes.join(" | ")).toContain("Guarda");
    expect(drift.changes.join(" | ")).toContain("VIT");
  });

  it("serializeRollsForChatUpdate preserva objetos Roll e strings JSON para ChatMessage#update v14", () => {
    const serialized = serializeRollsForChatUpdate([
      { toJSON: () => ({ formula: "2d6 + 3", total: 11 }) },
      '{"formula":"2d6","total":7}'
    ]);
    expect(serialized).toHaveLength(2);
    expect(JSON.parse(serialized[0]).total).toBe(11);
    expect(JSON.parse(serialized[1]).total).toBe(7);
  });
});
