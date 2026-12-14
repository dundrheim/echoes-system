import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COMMON_DAMAGE_TAG_CODES,
  EXOTIC_DAMAGE_TAG_CODES
} from "../../module/constants.mjs";
import {
  DEPRECATED_EFFECT_IDS,
  EFFECT_CATALOG,
  createEffectInstance,
  getEffectDefinition,
  getIntensityLabel,
  resolveEffectPmCost,
  resolveInstanceAutomationStatus,
  resolveProtectionBonus
} from "../../module/services/effects-catalog.mjs";
import { calculateSuggestedPMCost } from "../../module/services/gifts.mjs";
import {
  collectDefensiveAffinities,
  collectManifestationDefensiveAffinities,
  computeRegenerationTick,
  hasUnbreakableGuard,
  resolveActorRegeneration
} from "../../module/services/affinities.mjs";
import {
  applyOffensiveManifestationEffectsToAttackMode,
  collectOffensiveManifestationGrants,
  getAttackGrants
} from "../../module/services/attack-modes.mjs";
import {
  evaluateTargetConsequencePreview,
  resolveTargetThresholds
} from "../../module/services/combat.mjs";
import {
  buildLrSubthresholdPills,
  prepareProtectionsTabData
} from "../../module/ui/health.mjs";

function makeGift(id, name = "Dom", active = true) {
  return { id, type: "gift", name, system: { active, degree: 5 } };
}

function makeManifestation(id, name, effectInstances, { active = true, giftId = "" } = {}) {
  return {
    id,
    type: "manifestation",
    name,
    system: {
      active,
      giftId,
      pmCost: 3,
      effectInstances
    }
  };
}

function makeActor({ items = [], defensiveProfile = {}, hp = { base: 4, value: 4, max: 4 }, lucidity = { value: 6, max: 6 }, thresholds = { physical: { lr: 12 }, mental: { lr: 14 } }, status = {}, conditions = {} } = {}) {
  const itemList = [...items];
  itemList.get = (id) => itemList.find((i) => i.id === id) ?? null;
  return {
    id: "actor-1",
    type: "npc",
    name: "Sujeito Teste",
    items: itemList,
    system: {
      hp,
      derived: { hp: { value: hp.value, max: hp.max ?? hp.base ?? 4 } },
      lucidity,
      thresholds,
      guard: { high: true },
      defensiveProfile,
      sequelas: [{ id: "seq-1", active: true, kind: "physical", description: "Costela trincada" }],
      status,
      conditions
    }
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("B4.1 — Catálogo, Custos de PM e Depreciação (§§6.1–6.3)", () => {
  it("calcula PM por tipo × quantidade deduplicada para Proteção Comum e Exótica conforme §6.1", () => {
    // Exemplos literais de §6.1:
    // +4 CO/PE = 12 PM (6 * 2)
    expect(resolveEffectPmCost("amplifyProtectionCommon", "extreme", {
      config: { damageTags: ["CO", "PE", "CO"] }
    }).cost).toBe(12);

    // +2 contra os quatro comuns = 12 PM (3 * 4)
    expect(resolveEffectPmCost("amplifyProtectionCommon", "major", {
      config: { damageTags: [...COMMON_DAMAGE_TAG_CODES] }
    }).cost).toBe(12);

    // +4 contra os quatro comuns = 24 PM (6 * 4)
    expect(resolveEffectPmCost("amplifyProtectionCommon", "extreme", {
      config: { damageTags: [...COMMON_DAMAGE_TAG_CODES] }
    }).cost).toBe(24);

    // +4 PS (exótica) = 4 PM (4 * 1)
    expect(resolveEffectPmCost("amplifyProtectionExotic", "extreme", {
      config: { damageTags: ["PS"] }
    }).cost).toBe(4);

    // Proteção Comum ignora tags exóticas na contagem e vice-versa
    expect(resolveEffectPmCost("amplifyProtectionCommon", "minor", {
      config: { damageTags: ["CT", "IG"] }
    }).cost).toBe(2);
    expect(resolveEffectPmCost("amplifyProtectionExotic", "major", {
      config: { damageTags: ["IG", "EL", "CO"] }
    }).cost).toBe(4);

    // Extrema de Proteção = +4 e label Extrema (+4)
    expect(resolveProtectionBonus({ intensity: "extreme" })).toBe(4);
    expect(getIntensityLabel("extreme", ["amplifyProtectionCommon"])).toBe("Extrema (+4)");
    expect(createEffectInstance("amplifyProtectionCommon", { config: { intensity: "extreme" } }).config.bonus).toBe(4);
  });

  it("calcula PM de Imunidade, Penetração (1/2/3 origens), Superar Imunidade, Regeneração e Vulnerabilidade", () => {
    expect(resolveEffectPmCost("immunityCommon", "minor", { config: { damageTags: ["BA", "CO"] } }).cost).toBe(24);
    expect(resolveEffectPmCost("immunityExotic", "minor", { config: { damageTags: ["IG", "EL"] } }).cost).toBe(16);

    expect(resolveEffectPmCost("penetration", "minor", { config: { penetrationOrigins: ["equipment"] } }).cost).toBe(4);
    expect(resolveEffectPmCost("penetration", "minor", { config: { penetrationOrigins: ["equipment", "natural"] } }).cost).toBe(8);
    expect(resolveEffectPmCost("penetration", "minor", { config: { penetrationOrigins: ["equipment", "natural", "supernatural"] } }).cost).toBe(12);

    expect(resolveEffectPmCost("bypassImmunity", "minor", { config: { bypassImmunityIds: ["fireWard"] } }).cost).toBe(8);

    // Regeneração já embute ativação passiva (+0 extra na calculadora mesmo com ativação passive)
    const regenCalc = calculateSuggestedPMCost({
      dimensions: { activation: "passive" },
      effectInstances: [
        createEffectInstance("regeneration", { config: { frequency: "scene" } })
      ]
    });
    expect(regenCalc.base).toBe(3);
    expect(regenCalc.activationExtra).toBe(0);
    expect(regenCalc.sugerido).toBe(3);

    expect(resolveEffectPmCost("regeneration", "minor", { config: { frequency: "every3Turns" } }).cost).toBe(6);
    expect(resolveEffectPmCost("regeneration", "minor", { config: { frequency: "perTurn" } }).cost).toBe(12);

    // Vulnerabilidade nunca concede reembolso automático de PM
    expect(resolveEffectPmCost("vulnerability", "minor", { config: { severity: "extreme", damageTags: ["IG"] } })).toMatchObject({
      cost: 0,
      hasRule: true
    });
  });

  it("marca efeitos legados como depreciados sem quebrar Dons existentes nem falsificar automação", () => {
    expect(DEPRECATED_EFFECT_IDS).toEqual(["strengthenThresholds", "specialResistance", "immunity"]);
    for (const id of DEPRECATED_EFFECT_IDS) {
      const def = getEffectDefinition(id);
      expect(def?.deprecated).toBe(true);
      expect(Array.isArray(def?.replacedBy)).toBe(true);
    }

    expect(resolveInstanceAutomationStatus(createEffectInstance("amplifyProtectionCommon"))).toBe("manual");
    expect(resolveInstanceAutomationStatus(
      createEffectInstance("amplifyProtectionCommon", { config: { damageTags: ["CO"], intensity: "major" } })
    )).toBe("automated");
    expect(resolveInstanceAutomationStatus(createEffectInstance("unbreakableGuard"))).toBe("automated");
    expect(resolveInstanceAutomationStatus(createEffectInstance("penetration"))).toBe("manual");
    expect(resolveInstanceAutomationStatus(
      createEffectInstance("penetration", { config: { penetrationOrigins: ["natural"] } })
    )).toBe("automated");
  });
});

describe("B4.1 — Proteções, Imunidades, Penetração, Multitag e Guarda Inquebrável", () => {
  it("aplica o máximo e não soma entre múltiplos Dons, equipamentos e natural, respeitando restrição Common/Exotic e escopo", () => {
    const giftActive = makeGift("g1", "Dom Ativo", true);
    const giftInactive = makeGift("g2", "Dom Inativo", false);

    const man1 = makeManifestation("m1", "Pele Férrea", [
      createEffectInstance("amplifyProtectionCommon", {
        id: "p1",
        config: { intensity: "major", damageTags: ["CO", "IG"], origin: "supernatural", nature: "physical" } // IG ignorada em Comum
      })
    ], { giftId: "g1" });

    const man2 = makeManifestation("m2", "Escama Mística", [
      createEffectInstance("amplifyProtectionCommon", {
        id: "p2",
        config: { intensity: "extreme", damageTags: ["CO"], origin: "supernatural", nature: "physical" } // +4
      }),
      createEffectInstance("amplifyProtectionExotic", {
        id: "p3",
        config: { intensity: "major", damageTags: ["IG"], origin: "supernatural", nature: "both", requiresProperties: ["supernatural"] }
      })
    ], { giftId: "g1" });

    const manDisabled = makeManifestation("m3", "Dom Desligado", [
      createEffectInstance("amplifyProtectionCommon", {
        id: "p4",
        config: { intensity: "extreme", damageTags: ["CO", "BA"], origin: "supernatural" }
      })
    ], { giftId: "g2" });

    const actor = makeActor({
      items: [giftActive, giftInactive, man1, man2, manDisabled],
      defensiveProfile: {
        affinities: [
          { id: "nat-co", name: "Couro", kind: "protection", origin: "natural", nature: "physical", damageTags: ["CO"], value: 2 }
        ]
      }
    });

    const projected = collectManifestationDefensiveAffinities(actor);
    expect(projected).toHaveLength(3);
    expect(projected.find((e) => e.id === "man:m1:p1")?.damageTags).toEqual(["CO"]);

    // Máximo (+4) e não soma (4 + 2 + 2)
    expect(resolveTargetThresholds(actor, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: { damageTags: ["CO"] }
    }).lr).toBe(16);

    // Escopo de natureza: physical não aplica contra dano mental
    expect(resolveTargetThresholds(actor, {
      useAffinityRules: true,
      damageType: "mental",
      attackMode: { damageTags: ["CO"] }
    }).lr).toBe(14);

    // Condição requiresProperties: IG só protege contra propriedade supernatural
    expect(resolveTargetThresholds(actor, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: { damageTags: ["IG"], properties: [] }
    }).lr).toBe(12);
    expect(resolveTargetThresholds(actor, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: { damageTags: ["IG"], properties: ["supernatural"] }
    }).lr).toBe(14);

    // Empate / multitag: ataque ["CO", "IG"] sem supernatural -> maior proteção aplicável é CO (+4)
    expect(resolveTargetThresholds(actor, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: { damageTags: ["CO", "IG"], properties: [] }
    }).lr).toBe(16);
  });

  it("recalcula o máximo após Penetração por origem, exige efeito explícito para Antimagia e aplica piso LR 2", () => {
    const man = makeManifestation("m1", "Manto Etéreo", [
      createEffectInstance("amplifyProtectionCommon", {
        id: "p1",
        config: { intensity: "extreme", damageTags: ["BA"], origin: "supernatural" } // +4
      }),
      createEffectInstance("vulnerability", {
        id: "v1",
        config: { severity: "severe", damageTags: ["IG"] } // -4
      })
    ]);
    const actor = makeActor({
      items: [man],
      thresholds: { physical: { lr: 3 }, mental: { lr: 10 } },
      defensiveProfile: {
        affinities: [
          { id: "nat-ba", kind: "protection", origin: "natural", nature: "physical", damageTags: ["BA"], value: 2 }
        ]
      }
    });

    // Antimagia sozinha não penetra proteção sobrenatural sem efeito de penetração explícito
    expect(resolveTargetThresholds(actor, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: { damageTags: ["BA"], properties: ["antimagic"] }
    }).lr).toBe(7);

    // Penetração sobrenatural exclui apenas a origem supernatural (+4), mantendo natural (+2) -> 3 + 2 = 5
    expect(resolveTargetThresholds(actor, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: { damageTags: ["BA"], penetrationOrigins: ["supernatural"] }
    }).lr).toBe(5);

    // Piso LR = 2 em ataque classificado com vulnerabilidade severa (3 - 4 -> 2)
    expect(resolveTargetThresholds(actor, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: { damageTags: ["IG"] }
    }).lr).toBe(2);
  });

  it("projeta imunidade parcial/total, Superar Imunidade, Imbuir Ataque e Alterar Tipo de Dano sem duplicar", () => {
    const defender = makeActor({
      items: [
        makeManifestation("m-imm", "Corpo Ígneo", [
          createEffectInstance("immunityExotic", {
            id: "i1",
            config: { damageTags: ["IG"], immunityId: "fireWard", origin: "supernatural" }
          }),
          createEffectInstance("immunityCommon", {
            id: "i2",
            config: { damageTags: ["CO"], wholeAttack: true, immunityId: "bladeWhole", origin: "supernatural" }
          })
        ])
      ]
    });

    const attacker = makeActor({
      items: [
        makeGift("g-atk", "Lâmina Arcana", true),
        makeManifestation("m-off", "Encantar Golpe", [
          createEffectInstance("alterDamageType", {
            id: "alt1",
            config: { damageTags: ["IG"], weaponCategory: "melee" }
          }),
          createEffectInstance("imbueAttack", {
            id: "imb1",
            config: { damageTags: ["EL"], properties: ["supernatural"], weaponCategory: "melee" }
          }),
          createEffectInstance("penetration", {
            id: "pen1",
            config: { penetrationOrigins: ["equipment"], weaponCategory: "melee" }
          }),
          createEffectInstance("bypassImmunity", {
            id: "byp1",
            config: { bypassImmunityIds: ["fireWard"], weaponCategory: "melee" }
          })
        ], { giftId: "g-atk" })
      ]
    });

    const weapon = { id: "w1", type: "weapon", system: { category: "melee", damageType: "physical", giftId: "g-atk" } };
    const grants = collectOffensiveManifestationGrants(attacker, weapon);
    expect(grants).toEqual({
      alterDamageTags: ["IG"],
      imbueDamageTags: ["EL"],
      imbueProperties: ["supernatural"],
      penetrationOrigins: ["equipment"],
      bypassImmunityIds: ["fireWard"]
    });

    const baseSnapshot = { id: "slash", label: "Corte", damageTags: ["CO"], properties: [] };
    const enriched = applyOffensiveManifestationEffectsToAttackMode(attacker, weapon, baseSnapshot);
    expect(enriched).toEqual({
      id: "slash",
      label: "Corte",
      damageTags: ["IG", "EL"],
      properties: ["supernatural"],
      penetrationOrigins: ["equipment"],
      bypassImmunityIds: ["fireWard"]
    });
    expect(baseSnapshot.damageTags).toEqual(["CO"]); // não muta o original

    // Imunidade parcial contra IG + EL (IG é superada por fireWard, mas EL não é imune) -> não é imune
    expect(resolveTargetThresholds(defender, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: enriched
    }).immune).toBe(false);

    // Imunidade sem bypass continua anulando IG
    expect(resolveTargetThresholds(defender, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: { damageTags: ["IG"] }
    }).immune).toBe(true);

    // Imunidade integral (wholeAttack) anula ataque multitag mesmo com tag não imune
    expect(resolveTargetThresholds(defender, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: { damageTags: ["CO", "BA"] }
    }).immune).toBe(true);
  });

  it("ativa Guarda Inquebrável via Manifestação e não soma duplamente com strengthenThresholds legado", () => {
    const actor = makeActor({
      items: [
        makeManifestation("m-guard", "Postura Imutável", [
          createEffectInstance("unbreakableGuard", { id: "ug1" }),
          createEffectInstance("amplifyProtectionCommon", {
            id: "pc1",
            config: { intensity: "extreme", damageTags: ["BA"], origin: "supernatural" } // +4
          }),
          createEffectInstance("strengthenThresholds", {
            id: "leg1",
            config: { thresholdKind: "physical", intensity: "major", bonus: 2 } // +2 legado
          })
        ])
      ],
      thresholds: { physical: { lr: 12 }, mental: { lr: 12 } }
    });

    expect(hasUnbreakableGuard(actor)).toBe(true);
    // Classificado: não soma +4 e +2 -> max(4, 2) = 4 -> LR 16
    expect(resolveTargetThresholds(actor, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: { damageTags: ["BA"] }
    }).lr).toBe(16);
    // Não classificado (legado): preserva +2 de strengthenThresholds -> LR 14
    expect(resolveTargetThresholds(actor, {
      useAffinityRules: false,
      damageType: "physical"
    }).lr).toBe(14);

    // Golpe abaixo do LR (15 < 16) não abre Guarda Alta quando unbreakableGuard está ativo
    const preview = evaluateTargetConsequencePreview(actor, 15, {
      useAffinityRules: true,
      damageType: "physical",
      attackMode: { damageTags: ["BA"] }
    });
    expect(preview.guardOpens).toBe(false);
    expect(preview.pvLossPreview).toBe(0);
  });
});

describe("B4.1 — Regeneração, Segurança Fail-Closed e Integração com Ficha", () => {
  it("resolve Regeneração sem empilhar instâncias e bloqueia em Downed/Morto/VIT máxima sem tocar Sequelas ou LUC", () => {
    const actor = makeActor({
      hp: { base: 5, value: 3, max: 5 },
      lucidity: { value: 4, max: 6 },
      items: [
        makeManifestation("m-r1", "Regeneração Menor", [
          createEffectInstance("regeneration", { id: "r1", config: { frequency: "scene" } })
        ]),
        makeManifestation("m-r2", "Regeneração Maior", [
          createEffectInstance("regeneration", { id: "r2", config: { frequency: "perTurn" } })
        ])
      ]
    });

    expect(resolveActorRegeneration(actor)).toMatchObject({
      active: true,
      frequency: "perTurn",
      allowWhileDowned: false,
      instanceCount: 2
    });
    expect(computeRegenerationTick(actor)).toMatchObject({
      applied: true,
      hpBefore: 3,
      hpAfter: 4,
      healed: 1
    });
    // Sequelas e Lucidez permanecem intactas
    expect(actor.system.sequelas[0].active).toBe(true);
    expect(actor.system.lucidity.value).toBe(4);

    // Em Downed (0 VIT) sem allowWhileDowned -> bloqueado
    const downedActor = makeActor({
      hp: { base: 5, value: 0, max: 5 },
      conditions: { downed: true },
      items: actor.items
    });
    expect(computeRegenerationTick(downedActor)).toMatchObject({ applied: false, reason: "downed", healed: 0 });

    // Com allowWhileDowned, recupera +1 em Downed, mas nunca se morto
    const downedAllowed = makeActor({
      hp: { base: 5, value: 0, max: 5 },
      conditions: { downed: true },
      items: [
        makeManifestation("m-rd", "Fênix", [
          createEffectInstance("regeneration", { id: "rd1", config: { frequency: "perTurn", allowWhileDowned: true } })
        ])
      ]
    });
    expect(computeRegenerationTick(downedAllowed)).toMatchObject({ applied: true, hpAfter: 1, healed: 1 });

    downedAllowed.system.status = { dead: true };
    expect(computeRegenerationTick(downedAllowed)).toMatchObject({ applied: false, reason: "dead", healed: 0 });
  });

  it("bloqueia criação ou alteração de concessões privilegiadas em Manifestação por não-GM (fail-closed)", async () => {
    vi.stubGlobal("foundry", {
      documents: {
        Actor: class { async _preUpdate() {} },
        Item: class {
          async _preCreate() {}
          async _preUpdate() {}
        }
      }
    });
    const { EchoesItem } = await import("../../module/documents/echoes-item.mjs");
    const privSystem = {
      effectInstances: [
        createEffectInstance("amplifyProtectionCommon", { id: "p1", config: { intensity: "major", damageTags: ["CO"] } })
      ]
    };
    expect(getAttackGrants("manifestation", privSystem).length).toBeGreaterThan(0);

    const createdItem = Object.assign(new EchoesItem(), { type: "manifestation", updateSource: vi.fn() });
    expect(await createdItem._preCreate({ type: "manifestation", system: privSystem }, {}, { isGM: false })).toBe(false);
    expect(await createdItem._preCreate({ type: "manifestation", system: privSystem }, {}, { isGM: true })).toBeUndefined();

    const existing = Object.assign(new EchoesItem(), {
      type: "manifestation",
      _source: { system: { effectInstances: [] } },
      system: { effectInstances: [] }
    });
    expect(await existing._preUpdate({ system: privSystem }, {}, { isGM: false })).toBe(false);
    expect(await existing._preUpdate({ system: privSystem }, {}, { isGM: true })).toBeUndefined();
  });

  it("exibe Proteções e Sub-limiares vindos de Manifestações na aba Proteções e pílulas LR", () => {
    vi.stubGlobal("game", { i18n: { has: () => false, localize: (k) => k } });
    const actor = makeActor({
      items: [
        makeManifestation("m-ui", "Égide", [
          createEffectInstance("amplifyProtectionCommon", {
            id: "u1",
            config: { intensity: "major", damageTags: ["BA"], origin: "supernatural", nature: "physical" }
          }),
          createEffectInstance("immunityExotic", {
            id: "u2",
            config: { damageTags: ["IG"], origin: "supernatural", nature: "both" }
          })
        ])
      ]
    });

    const tabData = prepareProtectionsTabData(actor, { isGM: true, isEditable: true });
    expect(tabData.protections).toHaveLength(1);
    expect(tabData.protections[0]).toMatchObject({
      sourceType: "man",
      sourceName: "Égide",
      active: true,
      isManual: false
    });
    expect(tabData.immunities).toHaveLength(1);

    const pills = buildLrSubthresholdPills(actor);
    expect(pills.hasAny).toBe(true);
    expect(pills.physical.some((p) => p.code === "BA" && p.display === "14")).toBe(true);
    expect(pills.physical.some((p) => p.code === "IG" && p.isImmune)).toBe(true);
  });
});
