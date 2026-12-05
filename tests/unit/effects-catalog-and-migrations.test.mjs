import { describe, it, expect } from "vitest";
import {
  EFFECT_CATEGORIES,
  EFFECT_CATALOG,
  CANONICAL_EFFECT_IDS,
  searchEffectCatalog,
  createEffectInstance,
  resolveInstanceAutomationStatus
} from "../../module/services/effects-catalog.mjs";
import {
  buildArmorMigrationUpdate,
  buildWeaponMigrationUpdate,
  buildNpcMigrationUpdate,
  buildCharacterMigrationUpdate,
  buildManifestationMigrationUpdate
} from "../../module/services/migrations.mjs";
import {
  collectActiveManifestationModifiers,
  resolveStackedModifiers
} from "../../module/services/modifiers.mjs";

describe("Biblioteca Modular de 33 Efeitos (v1.1: +offensivePotential) e Dimensões", () => {
  it("contém exatamente 33 tipos canônicos únicos distribuídos em 4 categorias (9 + 10 + 6 + 8)", () => {
    expect(EFFECT_CATALOG).toHaveLength(33);
    expect(new Set(CANONICAL_EFFECT_IDS).size).toBe(33);
    expect(CANONICAL_EFFECT_IDS).toContain("increaseMaxHP");
    expect(CANONICAL_EFFECT_IDS).toContain("extraAttack");
    expect(CANONICAL_EFFECT_IDS).toContain("offensivePotential");
    expect(EFFECT_CATEGORIES).toHaveLength(4);

    for (const cat of EFFECT_CATEGORIES) {
      const count = EFFECT_CATALOG.filter((e) => e.category === cat.id).length;
      expect(count).toBe(cat.expectedCount);
    }
  });

  it("pesquisa com tolerância a acentos e caixa", () => {
    const imob = searchEffectCatalog("imobilizacao");
    expect(imob.some((e) => e.id === "immobilization")).toBe(true);

    const ilus = searchEffectCatalog("ILUSAO");
    expect(ilus.some((e) => e.id === "illusion")).toBe(true);

    const voo = searchEffectCatalog("voo");
    expect(voo.some((e) => e.id === "flight")).toBe(true);
  });

  it("gera IDs distintos para múltiplas instâncias do mesmo tipo e suporta aplicação custom manual", () => {
    const a = createEffectInstance("amplifyDefense", { config: { defense: "physical", intensity: "minor" } });
    const b = createEffectInstance("amplifyDefense", { config: { defense: "mental", intensity: "major" } });
    expect(a.id).not.toBe(b.id);
    expect(a.config.bonus).toBe(1);
    expect(b.config.bonus).toBe(2);

    const custom = createEffectInstance("custom", { customName: "Selo Arcano", config: { notes: "Narrativo" } });
    expect(custom.type).toBe("custom");
    expect(resolveInstanceAutomationStatus(custom)).toBe("manual");
  });

  it("reporta status de automação real (nunca finge automação em efeitos narrativos nem sem escopo)", () => {
    expect(resolveInstanceAutomationStatus(createEffectInstance("amplifyDefense"))).toBe("automated");
    expect(resolveInstanceAutomationStatus(createEffectInstance("strengthenThresholds"))).toBe("automated");
    expect(resolveInstanceAutomationStatus(createEffectInstance("amplifyInitiative"))).toBe("automated");
    expect(resolveInstanceAutomationStatus(createEffectInstance("amplifyDamage"))).toBe("automated");

    // amplifyTest sem escopo -> manual; com skillId -> automated
    expect(resolveInstanceAutomationStatus(createEffectInstance("amplifyTest"))).toBe("manual");
    expect(
      resolveInstanceAutomationStatus(createEffectInstance("amplifyTest", { config: { skillId: "ranged" } }))
    ).toBe("automated");

    // Narrativos complexos -> manual
    for (const manualType of ["flight", "teleportation", "illusion", "summoning", "creation", "intangibility"]) {
      expect(resolveInstanceAutomationStatus(createEffectInstance(manualType))).toBe("manual");
    }
  });
});

describe("Migrações Idempotentes v0.3.0 (Parte I §3 e Parte II §15)", () => {
  it("migra Armadura legada Defense -> Threshold uma única vez sem somar antigo + novo", () => {
    const legacyArmor = {
      _source: { system: { schemaVersion: 1, physicalDefenseBonus: 2, mentalDefenseBonus: 0 } }
    };
    const upd1 = buildArmorMigrationUpdate(legacyArmor);
    expect(upd1).toEqual({
      "system.schemaVersion": 2,
      "system.physicalThresholdBonus": 2,
      "system.mentalThresholdBonus": 0,
      "system.physicalDefenseBonus": 0,
      "system.mentalDefenseBonus": 0
    });

    const migratedArmor = {
      _source: {
        system: {
          schemaVersion: 2,
          physicalThresholdBonus: 2,
          mentalThresholdBonus: 0,
          physicalDefenseBonus: 0,
          mentalDefenseBonus: 0
        }
      }
    };
    expect(buildArmorMigrationUpdate(migratedArmor)).toBeNull();
  });

  it("preserva armas homebrew sem sobrescrever fórmula e atualiza apenas presets oficiais", () => {
    const homebrew = {
      _source: {
        system: {
          schemaVersion: 1,
          category: "firearm",
          damageFormula: "2d10",
          flatDamageBonus: 3,
          usesAttributeInDamage: true,
          traits: ["sidearm"]
        }
      }
    };
    const res1 = buildWeaponMigrationUpdate(homebrew);
    expect(res1.manualReviewCandidate).toBe(true);
    expect(res1.update["system.usesAttributeInDamage"]).toBe(false);
    expect(res1.update["system.firearmSize"]).toBe("short");
    expect(res1.update["system.damageFormula"]).toBeUndefined();
    expect(res1.update["system.flatDamageBonus"]).toBeUndefined();

    // Segunda execução é no-op
    const migratedHomebrew = {
      _source: { system: { ...homebrew._source.system, schemaVersion: 2, usesAttributeInDamage: false } }
    };
    expect(buildWeaponMigrationUpdate(migratedHomebrew)).toBeNull();

    // Preset oficial atualiza para v1.1 (Escopeta 3d6+1)
    const presetShotgun = {
      _source: { system: { schemaVersion: 1, presetId: "shotgun", damageFormula: "3d4", flatDamageBonus: 0, usesAttributeInDamage: true } }
    };
    const res2 = buildWeaponMigrationUpdate(presetShotgun);
    expect(res2.manualReviewCandidate).toBe(false);
    expect(res2.update["system.damageFormula"]).toBe("3d6");
    expect(res2.update["system.flatDamageBonus"]).toBe(1);
    expect(res2.update["system.firearmSize"]).toBe("long");
  });

  it("migra NPC (critical = severe + 3), PC (sem clamp) e Manifestação (sem duplicação de bônus)", () => {
    const legacyNpc = {
      _source: {
        system: {
          schemaVersion: 1,
          thresholds: {
            physical: { light: 7, moderate: 10, severe: 14 },
            mental: { light: 6, moderate: 9, severe: 12 }
          }
        }
      }
    };
    const npcUpd = buildNpcMigrationUpdate(legacyNpc);
    expect(npcUpd["system.thresholds.physical.critical"]).toBe(17);
    expect(npcUpd["system.thresholds.mental.critical"]).toBe(15);
    expect(
      buildNpcMigrationUpdate({
        _source: {
          system: {
            schemaVersion: 2,
            thresholds: {
              physical: { light: 7, moderate: 10, severe: 14, critical: 17 },
              mental: { light: 6, moderate: 9, severe: 12, critical: 15 }
            }
          }
        }
      })
    ).toBeNull();

    // Character com atributo extraordinário 7 jamais é truncado
    const legacyPc = {
      _source: { system: { schemaVersion: 1, attributes: { physical: 7 }, wounds: { light: { occupied: true } } } }
    };
    const pcUpd = buildCharacterMigrationUpdate(legacyPc);
    expect(pcUpd["system.attributes.physical"]).toBeUndefined();
    expect(pcUpd["system.wounds.light.description"]).toBe("");

    // Manifestação legada -> 1 instância + zero duplicação na coleta
    const legacyMan = {
      id: "m1",
      type: "manifestation",
      name: "Escudo Cinético",
      _source: {
        system: {
          schemaVersion: 1,
          giftId: "g1",
          active: true,
          effectType: "defensePhysicalBonus",
          bonus: 2,
          intensity: "major",
          range: "personal"
        }
      }
    };
    const manUpd = buildManifestationMigrationUpdate(legacyMan);
    expect(manUpd["system.effectInstances"]).toHaveLength(1);
    expect(manUpd["system.effectInstances"][0].type).toBe("amplifyDefense");
    expect(manUpd["system.dimensions"].range).toBe("personal");

    // Após migrar, legacy `effectType` e `effectInstances` coexistentes NÃO somam +4 (somente +2!)
    const migratedMan = {
      id: "m1",
      type: "manifestation",
      name: "Escudo Cinético",
      system: {
        ...legacyMan._source.system,
        schemaVersion: 2,
        effectInstances: manUpd["system.effectInstances"],
        dimensions: manUpd["system.dimensions"]
      }
    };
    const stacked = resolveStackedModifiers(
      collectActiveManifestationModifiers([migratedMan], { effectTypes: ["defensePhysicalBonus"] })
    );
    expect(stacked.total).toBe(2);
    expect(buildManifestationMigrationUpdate({ _source: { system: migratedMan.system } })).toBeNull();
  });
});
