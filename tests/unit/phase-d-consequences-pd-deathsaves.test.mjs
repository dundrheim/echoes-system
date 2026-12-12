import { describe, it, expect } from "vitest";
import {
  mitigateSeverityByOneStep,
  applyConsequencePlan,
  buildRecoverSlotUpdate
} from "../../module/services/consequences.mjs";
import {
  evaluateDeathSaveDie,
  applyDeathSaveOutcome,
  evaluateMedicineStabilize
} from "../../module/services/death-saves.mjs";
import {
  spendDeterminationPoints,
  grantDeterminationPoints
} from "../../module/services/determination.mjs";

function emptyWounds() {
  return {
    light: { occupied: false, kind: "physical", description: "", archivedDescription: "", source: "" },
    moderate: { occupied: false, kind: "physical", description: "", archivedDescription: "", source: "" },
    severe: { occupied: false, kind: "physical", description: "", archivedDescription: "", source: "" }
  };
}

describe("Fase D — Consequências, Agravamento em Cadeia, Downed e Recuperação", () => {
  it("SPEC §12.1: todos vazios + Moderada -> ocupa Moderada", () => {
    const plan = applyConsequencePlan({
      wounds: emptyWounds(),
      severity: "moderate",
      newConsequence: { kind: "physical", description: "Corte no ombro", source: "Faca" }
    });

    expect(plan.placedSlot).toBe("moderate");
    expect(plan.escalations).toEqual([]);
    expect(plan.freedSlots).toEqual([]);
    expect(plan.slots.moderate.occupied).toBe(true);
    expect(plan.slots.moderate.description).toBe("Corte no ombro");
    expect(plan.slots.light.occupied).toBe(false);
    expect(plan.slots.severe.occupied).toBe(false);
    expect(plan.triggeredDowned).toBe(false);
  });

  it("SPEC §12.2: Moderada ocupada + Moderada -> agrava para Severa e libera Moderada sem criar ferimento duplicado", () => {
    const wounds = emptyWounds();
    wounds.moderate = {
      id: "w1",
      occupied: true,
      kind: "physical",
      description: "Costela trincada",
      source: "Bastão"
    };

    const plan = applyConsequencePlan({
      wounds,
      severity: "moderate",
      newConsequence: { kind: "physical", description: "Novo golpe", source: "Soco" }
    });

    expect(plan.escalations).toHaveLength(1);
    expect(plan.escalations[0]).toMatchObject({ from: "moderate", to: "severe", kind: "physical" });
    expect(plan.freedSlots).toEqual(["moderate"]);
    expect(plan.placedSlot).toBeNull();
    expect(plan.slots.severe.occupied).toBe(true);
    expect(plan.slots.severe.id).toBe("w1");
    expect(plan.slots.severe.description).toBe("Costela trincada");
    expect(plan.slots.moderate.occupied).toBe(false);
    expect(plan.slots.light.occupied).toBe(false);
    expect(plan.triggeredDowned).toBe(false);
  });

  it("SPEC §12.3: Leve + Moderada ocupadas + Leve -> cadeia Moderada->Severa, Leve->Moderada e libera Leve", () => {
    const wounds = emptyWounds();
    wounds.light = { id: "wL", occupied: true, kind: "physical", description: "Escoriação", source: "Vidro" };
    wounds.moderate = { id: "wM", occupied: true, kind: "mental", description: "Vertigem", source: "Eco" };

    const plan = applyConsequencePlan({
      wounds,
      severity: "light",
      newConsequence: { kind: "physical", description: "Arranhão" }
    });

    expect(plan.escalations.map((e) => `${e.from}->${e.to}`)).toEqual([
      "moderate->severe",
      "light->moderate"
    ]);
    expect(plan.freedSlots).toEqual(["light"]);
    expect(plan.slots.severe.id).toBe("wM");
    expect(plan.slots.severe.kind).toBe("mental");
    expect(plan.slots.severe.description).toBe("Vertigem");
    expect(plan.slots.moderate.id).toBe("wL");
    expect(plan.slots.moderate.kind).toBe("physical");
    expect(plan.slots.moderate.description).toBe("Escoriação");
    expect(plan.slots.light.occupied).toBe(false);
    expect(plan.triggeredDowned).toBe(false);
  });

  it("SPEC §12.4: Severa ocupada + Severa -> Downed por overflow SEM mutação parcial dos slots", () => {
    const wounds = emptyWounds();
    wounds.severe = { id: "wS", occupied: true, kind: "physical", description: "Hemorragia" };

    const plan = applyConsequencePlan({
      wounds,
      severity: "severe",
      lethal: true
    });

    expect(plan.triggeredDowned).toBe(true);
    expect(plan.downedReason).toBe("overflow");
    expect(plan.downed).toEqual({ active: true, lethal: true, reason: "overflow" });
    expect(plan.slots.severe.id).toBe("wS");
    expect(plan.slots.severe.occupied).toBe(true);
    expect(plan.slots.light.occupied).toBe(false);
    expect(plan.slots.moderate.occupied).toBe(false);
  });

  it("SPEC §12.5: Leve + Severa ocupadas + Moderada -> todos os 3 slots ocupados disparam Downed (allSlots)", () => {
    const wounds = emptyWounds();
    wounds.light = { id: "wL", occupied: true, kind: "physical", description: "Corte" };
    wounds.severe = { id: "wS", occupied: true, kind: "physical", description: "Fratura" };

    const plan = applyConsequencePlan({
      wounds,
      severity: "moderate",
      lethal: false,
      newConsequence: { kind: "mental", description: "Choque" }
    });

    expect(plan.slots.light.occupied).toBe(true);
    expect(plan.slots.moderate.occupied).toBe(true);
    expect(plan.slots.moderate.kind).toBe("mental");
    expect(plan.slots.severe.occupied).toBe(true);
    expect(plan.triggeredDowned).toBe(true);
    expect(plan.downedReason).toBe("allSlots");
    expect(plan.downed).toEqual({ active: true, lethal: false, reason: "allSlots" });
  });

  it("SPEC §12.6: Consequências Físicas e Mentais compartilham os 3 slots preservando kind", () => {
    const wounds = emptyWounds();
    wounds.light = { id: "m1", occupied: true, kind: "mental", description: "Abalo psíquico" };

    const plan = applyConsequencePlan({
      wounds,
      severity: "light",
      newConsequence: { kind: "physical", description: "Impacto" }
    });

    expect(plan.slots.moderate.occupied).toBe(true);
    expect(plan.slots.moderate.kind).toBe("mental");
    expect(plan.slots.moderate.description).toBe("Abalo psíquico");
    expect(plan.slots.light.occupied).toBe(false);
  });

  it("v0.3 Crítico: dispara Downed imediato, ocupa Severa se livre, preserva se ocupada e gera pendência idempotente", () => {
    const first = applyConsequencePlan({
      wounds: emptyWounds(),
      severity: "critical",
      damage: 18,
      attackId: "atk-99",
      lethal: true,
      newConsequence: { kind: "physical", source: "Rifle", description: "Perfuração torácica" }
    });

    expect(first.triggeredDowned).toBe(true);
    expect(first.downedReason).toBe("critical");
    expect(first.slots.severe.occupied).toBe(true);
    expect(first.slots.severe.description).toBe("Perfuração torácica");
    expect(first.criticalInjuriesPending).toHaveLength(1);
    expect(first.criticalInjuriesPending[0].attackId).toBe("atk-99");

    // Reaplicação com mesmo attackId não duplica pendência e preserva Severa existente
    const second = applyConsequencePlan({
      wounds: first.slots,
      criticalInjuriesPending: first.criticalInjuriesPending,
      severity: "critical",
      damage: 18,
      attackId: "atk-99"
    });
    expect(second.criticalInjuriesPending).toHaveLength(1);
    expect(second.placedSlot).toBeNull();
    expect(second.slots.severe.description).toBe("Perfuração torácica");
  });

  it("Figurante NPC: resistência Moderada resiste a Leve, mas cai com Moderada ou Crítico", () => {
    const resisted = applyConsequencePlan({
      severity: "light",
      isExtraNpc: true,
      extraResistance: "moderate"
    });
    expect(resisted.extraIncapacitated).toBe(false);
    expect(resisted.triggeredDowned).toBe(false);

    const knocked = applyConsequencePlan({
      severity: "moderate",
      isExtraNpc: true,
      extraResistance: "moderate"
    });
    expect(knocked.extraIncapacitated).toBe(true);
    expect(knocked.triggeredDowned).toBe(true);
    expect(knocked.downedReason).toBe("extraIncapacitated");

    const crit = applyConsequencePlan({
      severity: "critical",
      isExtraNpc: true,
      extraResistance: "severe"
    });
    expect(crit.extraIncapacitated).toBe(true);
  });

  it("Mitigação com 2 PD reduz 1 grau antes de aplicar (Crítico->Severa->Moderada->Leve->Nenhuma) e falha sem PD", () => {
    expect(mitigateSeverityByOneStep("critical")).toBe("severe");
    expect(mitigateSeverityByOneStep("severe")).toBe("moderate");
    expect(mitigateSeverityByOneStep("moderate")).toBe("light");
    expect(mitigateSeverityByOneStep("light")).toBeNull();

    const mitigatedCrit = applyConsequencePlan({
      wounds: emptyWounds(),
      determination: { value: 3, max: 3 },
      severity: "critical",
      mitigateWithPd: true,
      newConsequence: { kind: "physical", description: "Salvo pelo instinto" }
    });
    expect(mitigatedCrit.mitigated).toBe(true);
    expect(mitigatedCrit.effectiveSeverity).toBe("severe");
    expect(mitigatedCrit.pdSpent).toBe(2);
    expect(mitigatedCrit.nextPd).toBe(1);
    expect(mitigatedCrit.triggeredDowned).toBe(false);
    expect(mitigatedCrit.slots.severe.occupied).toBe(true);

    const mitigatedLight = applyConsequencePlan({
      wounds: emptyWounds(),
      determination: { value: 2, max: 3 },
      severity: "light",
      mitigateWithPd: true
    });
    expect(mitigatedLight.effectiveSeverity).toBeNull();
    expect(mitigatedLight.nextPd).toBe(0);
    expect(mitigatedLight.slots.light.occupied).toBe(false);

    expect(() =>
      applyConsequencePlan({
        wounds: emptyWounds(),
        determination: { value: 1, max: 3 },
        severity: "moderate",
        mitigateWithPd: true
      })
    ).toThrow(RangeError);
  });

  it("Recuperação narrativa arquiva descrição e novo ferimento não herda texto antigo", () => {
    const update = buildRecoverSlotUpdate("light", {
      occupied: true,
      description: "Corte cicatrizado",
      archivedDescription: ""
    });
    expect(update["system.wounds.light.occupied"]).toBe(false);
    expect(update["system.wounds.light.archivedDescription"]).toBe("Corte cicatrizado");

    const wounds = emptyWounds();
    wounds.light = {
      occupied: false,
      description: "Corte cicatrizado",
      archivedDescription: "Corte cicatrizado"
    };
    const next = applyConsequencePlan({
      wounds,
      severity: "light",
      newConsequence: { kind: "physical", description: "" }
    });
    expect(next.slots.light.occupied).toBe(true);
    expect(next.slots.light.description).toBe("");
    expect(next.slots.light.archivedDescription).toBe("Corte cicatrizado");
  });
});

describe("Fase D — Death Saves (1d20), Medicina (Dif. 14) e Pontos de Determinação (PD)", () => {
  it("avalia corretamente todas as faixas de 1d20 (1, 2..10, 11..19, 20)", () => {
    expect(evaluateDeathSaveDie(1)).toEqual({ die: 1, successesDelta: 0, failuresDelta: 2, outcome: "critFailure" });
    expect(evaluateDeathSaveDie(2)).toEqual({ die: 2, successesDelta: 0, failuresDelta: 1, outcome: "failure" });
    expect(evaluateDeathSaveDie(10)).toEqual({ die: 10, successesDelta: 0, failuresDelta: 1, outcome: "failure" });
    expect(evaluateDeathSaveDie(11)).toEqual({ die: 11, successesDelta: 1, failuresDelta: 0, outcome: "success" });
    expect(evaluateDeathSaveDie(19)).toEqual({ die: 19, successesDelta: 1, failuresDelta: 0, outcome: "success" });
    expect(evaluateDeathSaveDie(20)).toEqual({ die: 20, successesDelta: 2, failuresDelta: 0, outcome: "critSuccess" });
    expect(() => evaluateDeathSaveDie(0)).toThrow(RangeError);
    expect(() => evaluateDeathSaveDie(21)).toThrow(RangeError);
  });

  it("acumula marcas com clamp em 3, detecta estabilização/morte e ignora rolagens pós-término", () => {
    const r1 = applyDeathSaveOutcome({ successes: 2, failures: 1 }, 20);
    expect(r1.applied).toBe(true);
    expect(r1.next).toEqual({ successes: 3, failures: 1, stabilized: true, dead: false });

    const rAfterStabilized = applyDeathSaveOutcome(r1.next, 1);
    expect(rAfterStabilized.applied).toBe(false);
    expect(rAfterStabilized.next.stabilized).toBe(true);

    const rFatal = applyDeathSaveOutcome({ successes: 1, failures: 2 }, 1);
    expect(rFatal.next).toEqual({ successes: 1, failures: 3, stabilized: false, dead: true });

    const rAfterDead = applyDeathSaveOutcome(rFatal.next, 20);
    expect(rAfterDead.applied).toBe(false);
    expect(rAfterDead.next.dead).toBe(true);
  });

  it("Medicina estabiliza em >= 18 (v3.0 D1) e falha nunca adiciona marca automática de falha", () => {
    const ok = evaluateMedicineStabilize({ total: 18 });
    expect(ok.stabilized).toBe(true);
    expect(ok.shifts).toBe(0);
    expect(ok.addsFailureOnMiss).toBe(false);

    const fail = evaluateMedicineStabilize({ total: 17 });
    expect(fail.stabilized).toBe(false);
    expect(fail.addsFailureOnMiss).toBe(false);
  });

  it("PD nunca fica negativo ao gastar e respeita teto ao conceder", () => {
    expect(spendDeterminationPoints(3, 1)).toEqual({
      allowed: true,
      previous: 3,
      next: 2,
      spent: 1,
      reason: null
    });
    expect(spendDeterminationPoints(1, 2)).toEqual({
      allowed: false,
      previous: 1,
      next: 1,
      spent: 0,
      reason: "insufficientPD"
    });
    expect(() => spendDeterminationPoints(3, 0)).toThrow(RangeError);

    expect(grantDeterminationPoints(2, 1, 3)).toEqual({ previous: 2, next: 3, added: 1, atCap: false });
    expect(grantDeterminationPoints(3, 1, 3)).toEqual({ previous: 3, next: 3, added: 0, atCap: true });
  });
});
