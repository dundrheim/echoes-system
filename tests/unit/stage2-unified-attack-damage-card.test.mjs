import { describe, it, expect } from "vitest";
import {
  buildTargetStateSnapshot,
  detectTargetStateDrift,
  formatResolvedDamageSummary,
  serializeRollsForChatUpdate
} from "../../module/services/combat.mjs";

describe("Etapa 2 — Card Único de Ataque/Dano Resolvido e Detecção de Drift", () => {
  it("formatResolvedDamageSummary elimina 'Efeito previsto' e exibe PV/Guarda/Sequela/Ruptura explicitamente", () => {
    const severe = formatResolvedDamageSummary({
      damageTotal: 16,
      hasTarget: true,
      hit: true,
      consequencePreview: { isSevere: true, isRupture: false, isMajor: false, guardOpens: false, pvLossPreview: 2 }
    });
    expect(severe.headline).toBe("Dano: 16 • Severa • −2 PV • Sequela");
    expect(severe.headline).not.toContain("Efeito previsto");
    expect(severe.requiresSequelaPrompt).toBe(true);
    expect(severe.pvLoss).toBe(2);
    expect(severe.showApplyButton).toBe(true);

    const guardOpen = formatResolvedDamageSummary({
      damageTotal: 8,
      hasTarget: true,
      hit: true,
      consequencePreview: { isSevere: false, isRupture: false, isMajor: false, guardOpens: true, pvLossPreview: 0 }
    });
    expect(guardOpen.headline).toBe("Dano: 8 • Guarda aberta • −0 PV");
    expect(guardOpen.applyButtonLabel).toBe("Abrir Guarda (−0 PV)");
    expect(guardOpen.showApplyButton).toBe(true);

    const guardGuaranteedMajor = formatResolvedDamageSummary({
      damageTotal: 8,
      hasTarget: true,
      hit: true,
      consequencePreview: { isSevere: false, isRupture: false, isMajor: true, guardGuaranteedMajor: true, pvLossPreview: 1 }
    });
    expect(guardGuaranteedMajor.headline).toBe("Dano: 8 • Maior (Guarda aberta) • −1 PV");
    expect(guardGuaranteedMajor.pvLoss).toBe(1);

    const rupture = formatResolvedDamageSummary({
      damageTotal: 19,
      hasTarget: true,
      hit: true,
      consequencePreview: { isRupture: true, isSevere: false, isMajor: false, pvLossPreview: 3 }
    });
    expect(rupture.headline).toBe("Dano: 19 • Ruptura • Downed imediato");

    const untargeted = formatResolvedDamageSummary({
      damageTotal: 12,
      hasTarget: false,
      hit: null,
      consequencePreview: null
    });
    expect(untargeted.headline).toBe("Dano: 12 • Perda de PV não determinada (sem alvo)");
    expect(untargeted.showApplyButton).toBe(false);

    const missGuardOpen = formatResolvedDamageSummary({
      damageTotal: null,
      hasTarget: true,
      hit: false,
      targetGuardOpenOnMiss: true
    });
    expect(missGuardOpen.showApplyButton).toBe(true);
    expect(missGuardOpen.applyButtonLabel).toBe("Restaurar Guarda");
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
    expect(drift.changes.join(" | ")).toContain("PV");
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
