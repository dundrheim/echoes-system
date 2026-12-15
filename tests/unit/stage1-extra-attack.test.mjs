import { describe, it, expect } from "vitest";
import { RULES } from "../../module/constants.mjs";
import {
  EFFECT_CATALOG,
  createEffectInstance,
  getEffectDefinition,
  resolveInstanceAutomationStatus,
  searchEffectCatalog
} from "../../module/services/effects-catalog.mjs";
import {
  calculateSuggestedPmCost,
  evaluateExtraAttackAvailability,
  resolveActorExtraAttackCapability
} from "../../module/services/gifts.mjs";

describe("Etapa 1 — 32º Efeito: Ataque Adicional (extraAttack)", () => {
  it("existe na categoria Ofensiva e Controle com custos 3/6/9 PM (já incluindo passividade, sem taxa duplicada)", () => {
    expect(EFFECT_CATALOG).toHaveLength(46);
    const def = getEffectDefinition("extraAttack");
    expect(def).not.toBeNull();
    expect(def.category).toBe("offensiveControl");
    expect(def.includesPassiveCost).toBe(true);
    expect(searchEffectCatalog("ataque adicional").some((e) => e.id === "extraAttack")).toBe(true);

    expect(RULES.extraAttackHitPenalty).toBe(-2);
    expect(RULES.extraAttackPmCosts).toMatchObject({ minor: 3, major: 6, extreme: 9 });

    // Verifica que ativação Passiva NÃO cobra +3 PM extras sobre 3/6/9 PM!
    for (const [intensity, expectedPm] of [["minor", 3], ["major", 6], ["extreme", 9]]) {
      const inst = createEffectInstance("extraAttack", { config: { intensity } });
      expect(resolveInstanceAutomationStatus(inst)).toBe("automated");
      const suggested = calculateSuggestedPmCost({
        activation: "passive",
        dimensions: { activation: "passive" },
        effectInstances: [inst]
      });
      expect(suggested.base).toBe(expectedPm);
      expect(suggested.activationExtra).toBe(0);
      expect(suggested.totalSuggested).toBe(expectedPm);
    }
  });

  it("resolve capacidade por intensidade sem empilhar Dons e sem limitar usos por cena/turno na ficha (D2)", () => {
    const giftA = { id: "gA", type: "gift", name: "Velocidade", system: { active: true } };
    const giftB = { id: "gB", type: "gift", name: "Fúria", system: { active: true } };
    const manMinor = {
      id: "m1",
      type: "manifestation",
      name: "Golpe Duplo",
      system: {
        giftId: "gA",
        active: true,
        effectInstances: [createEffectInstance("extraAttack", { config: { intensity: "minor" } })]
      }
    };
    const manMajor = {
      id: "m2",
      type: "manifestation",
      name: "Rajada",
      system: {
        giftId: "gB",
        active: true,
        effectInstances: [createEffectInstance("extraAttack", { config: { intensity: "major" } })]
      }
    };

    // 1 Dom Menor -> 1/turno próprio sem teto por cena, mantendo -2 no acerto
    const capMinor = resolveActorExtraAttackCapability([giftA, manMinor]);
    expect(capMinor).toMatchObject({ hasCapability: true, tier: "minor", sceneCap: null, perTurnCap: 1, hitPenalty: -2 });

    // 2 Dons diferentes (Menor + Maior) -> prevalece Maior (sem empilhar penalidade/capacidade)
    const capBoth = resolveActorExtraAttackCapability([giftA, giftB, manMinor, manMajor]);
    expect(capBoth).toMatchObject({ hasCapability: true, tier: "major", sceneCap: null, perTurnCap: 1, hitPenalty: -2, sourceCount: 2 });

    // Dom pai inativo -> sem capacidade
    const inactiveGift = { ...giftA, system: { active: false } };
    expect(resolveActorExtraAttackCapability([inactiveGift, manMinor]).hasCapability).toBe(false);
  });

  it("permite 1 Ataque Adicional por turno próprio após ataque elegível, bloqueia encadeamento/contextos/teto 4 e preserva exceção GM", () => {
    const capMinor = { hasCapability: true, tier: "minor", sceneCap: null, perTurnCap: 1, hitPenalty: -2 };
    const capExtreme = { hasCapability: true, tier: "extreme", sceneCap: null, perTurnCap: 1, hitPenalty: -2 };

    // Sem ataque convencional elegível -> bloqueado
    expect(evaluateExtraAttackAvailability({ capability: capMinor, state: { extraAttackUsedThisTurn: false } }))
      .toMatchObject({ available: false, reason: "requiresEligibleAttack" });

    // Com ataque convencional elegível e sem uso no turno -> disponível com -2
    expect(evaluateExtraAttackAvailability({ capability: capMinor, state: { eligibleAttackId: "w1", extraAttackUsedThisTurn: false } }))
      .toMatchObject({ available: true, hitPenalty: -2, reason: null });

    // Já usado neste turno -> bloqueado (independentemente de intensidade)
    expect(evaluateExtraAttackAvailability({ capability: capExtreme, state: { eligibleAttackId: "w1", extraAttackUsedThisTurn: true } }))
      .toMatchObject({ available: false, reason: "usedThisTurn" });

    // Teto de 4 execuções atingido -> bloqueado
    expect(evaluateExtraAttackAvailability({ capability: capExtreme, state: { eligibleAttackId: "w1", mainUsed: 3, extraActionsUsed: 1, extraAttackUsedThisTurn: false } }))
      .toMatchObject({ available: false, reason: "turnExecutionCapReached" });

    // Sem capacidade -> bloqueado (exceto override GM)
    expect(evaluateExtraAttackAvailability({ capability: { hasCapability: false }, state: {} }))
      .toMatchObject({ available: false, reason: "noCapability" });

    // Bloqueio absoluto em AoO, Reação, Duelo, Golpe Decisivo e Ataque em Área
    for (const ctx of ["aoo", "reaction", "duel", "decisiveBlow", "areaAttack"]) {
      expect(evaluateExtraAttackAvailability({ capability: capExtreme, state: { eligibleAttackId: "w1" }, context: ctx }))
        .toMatchObject({ available: false, reason: "blockedContext" });
    }

    // Exceção explícita do GM para monstros
    expect(evaluateExtraAttackAvailability({
      capability: { hasCapability: false },
      state: {},
      context: "mainAttack",
      isMonsterGmOverride: true
    })).toMatchObject({ available: true, hitPenalty: -2, isGmOverride: true });
  });
});
