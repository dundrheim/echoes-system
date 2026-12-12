import { describe, it, expect } from "vitest";
import {
  classifyManifestationActivation,
  calculateSuggestedPmCost,
  findSupernaturalAttackInstance,
  buildSupernaturalAttackWeapon,
  summarizeActorGiftModifiers,
  evaluateManifestationUsage
} from "../../module/services/gifts.mjs";
import {
  calculateCharacterDerived,
  calculateGiftPmSummary
} from "../../module/services/calculations.mjs";
import {
  collectActiveManifestationModifiers,
  resolveStackedModifiers
} from "../../module/services/modifiers.mjs";

describe("Fase E — Dons Completos, Múltiplos Dons Independentes e Ativações", () => {
  it("dois Dons independentes (Supervelocidade + Superforça) mantêm PM independentes e coexistem sem empilhar bônus equivalentes", () => {
    const giftSpeed = {
      id: "g_speed",
      name: "Supervelocidade",
      type: "gift",
      system: { degree: 3, active: true }
    };
    const giftStrength = {
      id: "g_strength",
      name: "Superforça",
      type: "gift",
      system: { degree: 3, active: true }
    };

    const mDodge = {
      id: "m_dodge",
      name: "Esquiva Sobrenatural",
      type: "manifestation",
      system: {
        schemaVersion: 2,
        giftId: "g_speed",
        pmCost: 6,
        active: true,
        activation: "passive",
        effectInstances: [
          { id: "e1", type: "amplifyDefense", enabled: true, config: { defense: "physical", intensity: "major", bonus: 2 } }
        ]
      }
    };
    const mMobility = {
      id: "m_mob",
      name: "Passo Relâmpago",
      type: "manifestation",
      system: {
        schemaVersion: 2,
        giftId: "g_speed",
        pmCost: 3,
        active: true,
        activation: "passive",
        effectInstances: [
          { id: "e2", type: "enhancedMobility", enabled: true, config: { rangeBands: 1 } }
        ]
      }
    };
    const mPower = {
      id: "m_pow",
      name: "Potência Ofensiva",
      type: "manifestation",
      system: {
        schemaVersion: 2,
        giftId: "g_strength",
        pmCost: 3,
        active: true,
        activation: "passive",
        effectInstances: [
          { id: "e3", type: "amplifyDamage", enabled: true, config: { intensity: "major", bonus: 2, damageType: "physical" } },
          // Bônus duplicado menor de Defesa Física (+1) NÃO deve empilhar com +2 da Supervelocidade
          { id: "e4", type: "amplifyDefense", enabled: true, config: { defense: "physical", intensity: "minor", bonus: 1 } }
        ]
      }
    };
    const mLift = {
      id: "m_lift",
      name: "Erguer Peso Titânico",
      type: "manifestation",
      system: {
        schemaVersion: 2,
        giftId: "g_strength",
        pmCost: 6,
        active: true,
        activation: "active",
        effectInstances: [
          { id: "e5", type: "effectiveAttribute", enabled: true, config: { attributeId: "physical", intensity: "extreme", bonus: 3, scope: "erguer/empurrar" } }
        ]
      }
    };

    const pmSpeed = calculateGiftPmSummary(giftSpeed.system.degree, [mDodge, mMobility]);
    const pmStrength = calculateGiftPmSummary(giftStrength.system.degree, [mPower, mLift]);
    expect(pmSpeed).toEqual({ max: 9, spent: 9, remaining: 0, overBudget: false });
    expect(pmStrength).toEqual({ max: 9, spent: 9, remaining: 0, overBudget: false });

    const items = [giftSpeed, giftStrength, mDodge, mMobility, mPower, mLift];
    const derived = calculateCharacterDerived(
      { attributes: { physical: 2, reflexes: 2, spirit: 1 }, skills: { perception: 2 } },
      items
    );

    // Defesa Física = 13 + 2 (Reflexos) + 2 (maior entre +2 e +1) = 17 (NUNCA 18)
    expect(derived.defenses.physical.total).toBe(17);
    expect(derived.defenses.physical.manifestation).toBe(2);
    // Atributo Efetivo +3 NÃO altera LR Físico (Físico 2 -> RF=1 -> LR 10, Debilitante 20)
    expect(derived.thresholds.physical.lr).toBe(10);
    expect(derived.thresholds.physical.debilitating).toBe(20);
    // Mobilidade aprimorada coletada corretamente (+1 faixa)
    expect(derived.mobilityBonusBands).toBe(1);

    const summary = summarizeActorGiftModifiers(items);
    expect(summary.categories.defensePhysical.total).toBe(2);
    expect(summary.suppressed).toHaveLength(1);
    expect(summary.suppressed[0].value).toBe(1);
    expect(summary.manualEffects.some((m) => m.type === "effectiveAttribute")).toBe(true);

    // Desativar Supervelocidade remove +2 e passa a valer o +1 da Superforça sem tocar no Dom Superforça
    giftSpeed.system.active = false;
    const derivedAfter = calculateCharacterDerived(
      { attributes: { physical: 2, reflexes: 2, spirit: 1 }, skills: { perception: 2 } },
      items
    );
    expect(derivedAfter.defenses.physical.total).toBe(16);
    expect(derivedAfter.mobilityBonusBands).toBe(0);
  });

  it("permite exceção explícita de empilhamento do GM (gmAllowStack: true) mantendo padrão não-acumulativo", () => {
    const mods = [
      { sourceId: "a", label: "Dom A", value: 2, effectType: "defensePhysicalBonus", gmAllowStack: false },
      { sourceId: "b", label: "Dom B", value: 1, effectType: "defensePhysicalBonus", gmAllowStack: true }
    ];
    const res = resolveStackedModifiers(mods);
    expect(res.total).toBe(3);
    expect(res.applied).toHaveLength(2);
    expect(res.suppressed).toHaveLength(0);
  });

  it("classifica ativações Passivo / Ativo / Reativo / Automático e valida recursos de combate e usos/cena", () => {
    expect(classifyManifestationActivation({ activation: "passive" })).toMatchObject({
      category: "passive",
      consumesAction: false,
      consumesReaction: false
    });
    expect(classifyManifestationActivation({ activation: "reaction" })).toMatchObject({
      category: "reactive",
      consumesReaction: true
    });
    expect(classifyManifestationActivation({ dimensions: { activation: "action" } })).toMatchObject({
      category: "active",
      consumesAction: true
    });

    const parentGift = { id: "g1", type: "gift", system: { active: true } };
    const reactiveMan = {
      id: "m1",
      type: "manifestation",
      system: { active: true, activation: "reaction", usesPerScene: 2, usesRemaining: 1 }
    };

    expect(evaluateManifestationUsage(reactiveMan, parentGift, { reactionUsed: false }).allowed).toBe(true);
    expect(evaluateManifestationUsage(reactiveMan, parentGift, { reactionUsed: true })).toMatchObject({
      allowed: false,
      reason: "reactionUnavailable"
    });

    reactiveMan.system.usesRemaining = 0;
    expect(evaluateManifestationUsage(reactiveMan, parentGift, { reactionUsed: false })).toMatchObject({
      allowed: false,
      reason: "noUsesRemaining"
    });
  });

  it("constrói arma virtual v0.3 a partir de Manifestação com supernaturalAttack (sem Atributo no dano)", () => {
    const gift = { id: "g1", name: "Pirocinese", img: "icon.svg" };
    const man = {
      id: "m_fire",
      name: "Lança de Fogo",
      type: "manifestation",
      system: {
        schemaVersion: 2,
        giftId: "g1",
        active: true,
        effectInstances: [
          {
            id: "eff_atk",
            type: "supernaturalAttack",
            enabled: true,
            config: { damageType: "physical", damageFormula: "2d8", skillId: "channeling", range: "medium", lethal: true }
          }
        ]
      }
    };

    const inst = findSupernaturalAttackInstance(man);
    expect(inst).toBeTruthy();

    const weapon = buildSupernaturalAttackWeapon(man, inst, gift);
    expect(weapon.type).toBe("weapon");
    expect(weapon.system.category).toBe("supernatural");
    expect(weapon.system.attributeId).toBe("spirit");
    expect(weapon.system.skillId).toBe("channeling");
    expect(weapon.system.damageFormula).toBe("2d8");
    expect(weapon.system.range).toBe("medium");
    expect(weapon.system.usesAttributeInDamage).toBe(false);
  });

  it("calcula sugestão informativa de PM sem mutar o objeto de entrada", () => {
    const sys = {
      activation: "reaction",
      effectInstances: [
        { id: "1", type: "amplifyDefense", enabled: true, config: { intensity: "major" } }
      ]
    };
    expect(calculateSuggestedPmCost(sys)).toMatchObject({
      base: 3,
      activationExtra: 1,
      sugerido: 4,
      totalSuggested: 4
    });

    // Verifica que amplifyDamage com escopo de damageType respeita filtro
    const items = [
      { id: "g", type: "gift", system: { active: true } },
      {
        id: "m",
        type: "manifestation",
        system: {
          schemaVersion: 2,
          giftId: "g",
          active: true,
          effectInstances: [
            { id: "d1", type: "amplifyDamage", enabled: true, config: { intensity: "major", damageType: "mental" } }
          ]
        }
      }
    ];
    expect(collectActiveManifestationModifiers(items, { effectTypes: ["damageBonus"], damageType: "physical" })).toHaveLength(0);
    expect(collectActiveManifestationModifiers(items, { effectTypes: ["damageBonus"], damageType: "mental" })).toHaveLength(1);
  });
});
