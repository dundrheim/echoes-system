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
    expect(EFFECT_CATALOG).toHaveLength(33);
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

  it("resolve capacidade por intensidade (Menor 1/cena, Maior 2/cena, Extrema 1/turno) e NÃO empilha 2 Dons", () => {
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

    // 1 Dom Menor -> 1/cena, máx. 1/turno
    const capMinor = resolveActorExtraAttackCapability([giftA, manMinor]);
    expect(capMinor).toMatchObject({ hasCapability: true, tier: "minor", sceneCap: 1, perTurnCap: 1, hitPenalty: -2 });

    // 2 Dons diferentes (Menor + Maior) -> prevalece Maior (2/cena, NUNCA 3/cena e NUNCA 2/turno!)
    const capBoth = resolveActorExtraAttackCapability([giftA, giftB, manMinor, manMajor]);
    expect(capBoth).toMatchObject({ hasCapability: true, tier: "major", sceneCap: 2, perTurnCap: 1, hitPenalty: -2, sourceCount: 2 });

    // Dom pai inativo -> sem capacidade
    const inactiveGift = { ...giftA, system: { active: false } };
    expect(resolveActorExtraAttackCapability([inactiveGift, manMinor]).hasCapability).toBe(false);
  });

  it("impõe máx. 1/turno, limites por cena, bloqueio em AoO/Reação/Duelo/Área e exceção GM apenas para monstros", () => {
    const capMinor = { hasCapability: true, tier: "minor", sceneCap: 1, perTurnCap: 1, hitPenalty: -2 };
    const capMajor = { hasCapability: true, tier: "major", sceneCap: 2, perTurnCap: 1, hitPenalty: -2 };
    const capExtreme = { hasCapability: true, tier: "extreme", sceneCap: null, perTurnCap: 1, hitPenalty: -2 };

    // Menor: 1º uso na cena liberado (-2), 2º no mesmo turno bloqueado, turno seguinte mas mesma cena bloqueado!
    expect(evaluateExtraAttackAvailability({ capability: capMinor, state: { extraAttackUsedThisTurn: false, extraAttackSceneUsesSpent: 0 } }))
      .toMatchObject({ available: true, hitPenalty: -2, usesRemainingInScene: 1 });
    expect(evaluateExtraAttackAvailability({ capability: capMinor, state: { extraAttackUsedThisTurn: true, extraAttackSceneUsesSpent: 1 } }))
      .toMatchObject({ available: false, reason: "usedThisTurn" });
    expect(evaluateExtraAttackAvailability({ capability: capMinor, state: { extraAttackUsedThisTurn: false, extraAttackSceneUsesSpent: 1 } }))
      .toMatchObject({ available: false, reason: "sceneUsesExhausted" });

    // Maior: 2 usos na cena (1 por turno); após 2 usos, bloqueado até Nova Cena
    expect(evaluateExtraAttackAvailability({ capability: capMajor, state: { extraAttackUsedThisTurn: false, extraAttackSceneUsesSpent: 1 } }))
      .toMatchObject({ available: true, usesRemainingInScene: 1 });
    expect(evaluateExtraAttackAvailability({ capability: capMajor, state: { extraAttackUsedThisTurn: false, extraAttackSceneUsesSpent: 2 } }))
      .toMatchObject({ available: false, reason: "sceneUsesExhausted" });

    // Extrema: 1/turno ilimitado na cena (mesmo com 10 usos gastos, disponível em novo turno; bloqueado no mesmo turno!)
    expect(evaluateExtraAttackAvailability({ capability: capExtreme, state: { extraAttackUsedThisTurn: false, extraAttackSceneUsesSpent: 10 } }))
      .toMatchObject({ available: true, usesRemainingInScene: null });
    expect(evaluateExtraAttackAvailability({ capability: capExtreme, state: { extraAttackUsedThisTurn: true, extraAttackSceneUsesSpent: 10 } }))
      .toMatchObject({ available: false, reason: "usedThisTurn" });

    // Bloqueio absoluto em AoO, Reação, Duelo e Ataque em Área (mesmo com Extrema!)
    for (const ctx of ["aoo", "reaction", "duel", "areaAttack"]) {
      expect(evaluateExtraAttackAvailability({ capability: capExtreme, state: {}, context: ctx }))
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
