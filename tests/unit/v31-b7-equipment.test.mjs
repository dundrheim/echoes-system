import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFENSIVE_EQUIPMENT_PRESETS, LEGACY_ARMOR_COVERAGE_TO_TAGS } from "../../module/constants.mjs";
import {
  collectDefensiveAffinities,
  collectEquipmentDefensiveAffinities,
  getActivePhysicalArmor,
  getItemDefensiveGrants,
  hasUnbreakableGuard,
  planPhysicalArmorEquipUpdates
} from "../../module/services/affinities.mjs";
import { calculateArmorThresholdBonus, calculateCharacterDerived } from "../../module/services/calculations.mjs";
import { getBestApplicableArmor, resolveTargetThresholds } from "../../module/services/combat.mjs";
import { buildV31ArmorMigrationUpdate } from "../../module/services/migrations.mjs";
import { prepareProtectionsTabData } from "../../module/ui/health.mjs";
import ptBr from "../../lang/pt-BR.json" with { type: "json" };

const ROOT = process.cwd();

function getNestedValue(obj, dotted) {
  return dotted.split(".").reduce((acc, key) => (acc && typeof acc === "object" ? acc[key] : undefined), obj);
}

function installFoundryMock({ isGM = true } = {}) {
  globalThis.game = {
    user: { isGM },
    i18n: {
      has: (key) => typeof getNestedValue(ptBr, key) === "string",
      localize: (key) => getNestedValue(ptBr, key) ?? key
    }
  };
}

function makePcActor(items = [], overrides = {}) {
  const itemsMap = new Map(items.map((item) => [item.id, item]));
  return {
    id: "pc-b7",
    type: "character",
    limited: false,
    system: {
      attributes: { physical: 2, reflexes: 2, spirit: 2, intellect: 1 },
      skills: {},
      overrides: {},
      defensiveProfile: { unbreakableGuard: false, affinities: [] },
      ...overrides
    },
    items: itemsMap
  };
}

describe("v3.1 B7 — Equipamentos Defensivos e Armaduras", () => {
  it("define os 9 equipamentos canônicos §10 e preserva os 4 _ids legados no compêndio armors.json", () => {
    const presets = Object.values(DEFENSIVE_EQUIPMENT_PRESETS);
    expect(presets).toHaveLength(9);

    const byName = new Map(presets.map((p) => [p.name, p]));
    expect(byName.get("Vestimenta reforçada")).toMatchObject({ value: 1, damageTags: ["CT", "CO"], nature: "physical", origin: "equipment" });
    expect(byName.get("Colete balístico")).toMatchObject({ value: 2, damageTags: ["BA"], nature: "physical", origin: "equipment" });
    expect(byName.get("Colete tático com placas")).toMatchObject({ value: 4, damageTags: ["BA", "PE"], nature: "physical", origin: "equipment" });
    expect(byName.get("Armadura de placas")).toMatchObject({ value: 3, damageTags: ["CT", "CO", "PE"], nature: "physical", origin: "equipment" });
    expect(byName.get("Traje de contenção térmica")).toMatchObject({ value: 4, damageTags: ["IG", "CR"], nature: "physical", origin: "equipment" });
    expect(byName.get("Traje de contenção química")).toMatchObject({ value: 4, damageTags: ["AC", "TO"], nature: "physical", origin: "equipment" });
    expect(byName.get("Traje de isolamento elétrico")).toMatchObject({ value: 4, damageTags: ["EL"], nature: "physical", origin: "equipment" });
    expect(byName.get("Vestimenta ritualística")).toMatchObject({ value: 2, damageTags: ["ES", "NE"], nature: "both", origin: "supernatural" });
    expect(byName.get("Traje de contenção de Eco")).toMatchObject({ value: 4, damageTags: ["EC"], nature: "physical", origin: "equipment" });

    const armorsPack = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src", "armors.json"), "utf8"));
    expect(armorsPack).toHaveLength(10);
    const ids = armorsPack.map((a) => a._id);
    expect(ids).toEqual(expect.arrayContaining([
      "echArmCivilian01",
      "echArmLight00002",
      "echArmMedium0003",
      "echArmHeavy00004"
    ]));
    expect(new Set(ids).size).toBe(10);
    for (const entry of armorsPack) {
      expect(entry.type).toBe("armor");
      expect(entry._id).toMatch(/^[A-Za-z0-9]{16}$/);
      expect(entry.system.physicalThresholdBonus).toBe(0);
      expect(entry.system.physicalDefenseBonus).toBe(0);
    }
  });

  it("impõe no máximo uma armadura física equipada por vez e planeja troca automática", () => {
    const vest = {
      id: "arm-1",
      name: "Colete balístico",
      type: "armor",
      system: {
        equipped: true,
        isPhysicalArmor: true,
        defensiveAffinities: [{
          id: "ba",
          kind: "protection",
          origin: "equipment",
          nature: "physical",
          value: 2,
          damageTags: ["BA"]
        }]
      }
    };
    const plate = {
      id: "arm-2",
      name: "Colete tático com placas",
      type: "armor",
      system: {
        equipped: true,
        isPhysicalArmor: true,
        defensiveAffinities: [{
          id: "tpc",
          kind: "protection",
          origin: "equipment",
          nature: "physical",
          value: 4,
          damageTags: ["BA", "PE"]
        }]
      }
    };

    const actor = makePcActor([vest, plate]);
    expect(getActivePhysicalArmor(actor)?.id).toBe("arm-1");
    const collected = collectEquipmentDefensiveAffinities(actor);
    expect(collected).toHaveLength(1);
    expect(collected[0].sourceItemId).toBe("arm-1");
    expect(collected[0].value).toBe(2);

    const updates = planPhysicalArmorEquipUpdates(actor, "arm-2", true);
    expect(updates).toEqual([
      { _id: "arm-1", "system.equipped": false },
      { _id: "arm-2", "system.equipped": true }
    ]);
  });

  it("coexiste múltiplas Proteções complementares (armadura + acessório + natural) pelo maior valor, sem somar", () => {
    const armor = {
      id: "arm-vest",
      name: "Colete balístico",
      type: "armor",
      system: {
        equipped: true,
        isPhysicalArmor: true,
        defensiveAffinities: [{
          id: "vest-ba",
          kind: "protection",
          origin: "equipment",
          nature: "physical",
          value: 2,
          damageTags: ["BA"]
        }]
      }
    };
    const charm = {
      id: "gear-charm",
      name: "Amuleto Térmico e Balístico",
      type: "gear",
      system: {
        equipped: true,
        defensiveAffinities: [
          { id: "charm-ig", kind: "protection", origin: "equipment", nature: "physical", value: 4, damageTags: ["IG"] },
          { id: "charm-ba", kind: "protection", origin: "equipment", nature: "physical", value: 1, damageTags: ["BA"] }
        ]
      }
    };
    const actor = makePcActor([armor, charm], {
      defensiveProfile: {
        unbreakableGuard: false,
        affinities: [{
          id: "nat-ba",
          name: "Pele Blindada",
          kind: "protection",
          origin: "natural",
          nature: "physical",
          value: 3,
          damageTags: ["BA"],
          requiresProperties: [],
          exceptProperties: [],
          wholeAttack: false,
          sourceItemId: ""
        }]
      }
    });

    // Base LR Físico = 8 + 2 = 10.
    const baResult = resolveTargetThresholds(actor, {
      damageType: "physical",
      useAffinityRules: true,
      attackMode: { damageTags: ["BA"] }
    });
    // max(2, 1, 3) = 3 (nunca soma 2+1+3=6) -> 10 + 3 = 13
    expect(baResult.lr).toBe(13);

    const igResult = resolveTargetThresholds(actor, {
      damageType: "physical",
      useAffinityRules: true,
      attackMode: { damageTags: ["IG"] }
    });
    expect(igResult.lr).toBe(14);
  });

  it("respeita origem Sobrenatural e escopo Ambas em vestimenta ritualística sem atribuir Natureza pela tag", () => {
    const ritual = {
      id: "arm-ritual",
      name: "Vestimenta ritualística",
      type: "armor",
      system: {
        equipped: true,
        isPhysicalArmor: true,
        defensiveAffinities: [
          {
            id: "ritual-es-ne",
            name: "Proteção Ritual",
            kind: "protection",
            origin: "supernatural",
            nature: "both",
            value: 2,
            damageTags: ["ES", "NE"]
          },
          {
            id: "ritual-phys",
            name: "Trama Reforçada",
            kind: "protection",
            origin: "equipment",
            nature: "physical",
            value: 1,
            damageTags: ["CT"]
          }
        ]
      }
    };
    const actor = makePcActor([ritual]);

    // Ataque Mental com ES recebe +2 (base 10 -> 12) e é ignorado por penetração Sobrenatural, não por Equipamento
    const mentalEs = resolveTargetThresholds(actor, {
      damageType: "mental",
      useAffinityRules: true,
      attackMode: { damageTags: ["ES"] }
    });
    expect(mentalEs.lr).toBe(12);

    const mentalEsPenEquip = resolveTargetThresholds(actor, {
      damageType: "mental",
      useAffinityRules: true,
      attackMode: { damageTags: ["ES"], penetrationOrigins: ["equipment"] }
    });
    expect(mentalEsPenEquip.lr).toBe(12);

    const mentalEsPenSup = resolveTargetThresholds(actor, {
      damageType: "mental",
      useAffinityRules: true,
      attackMode: { damageTags: ["ES"], penetrationOrigins: ["supernatural"] }
    });
    expect(mentalEsPenSup.lr).toBe(10);

    // Natureza NÃO é inferida pela tag: CT com origin "equipment" e nature "physical" não protege ataque mental
    const mentalCt = resolveTargetThresholds(actor, {
      damageType: "mental",
      useAffinityRules: true,
      attackMode: { damageTags: ["CT"] }
    });
    expect(mentalCt.lr).toBe(10);
  });

  it("suporta Relíquia (gear) com Imunidade, bypassImmunityIds e Guarda Inquebrável", () => {
    installFoundryMock();
    const relic = {
      id: "gear-relic",
      name: "Selo do Bastiao",
      type: "gear",
      system: {
        equipped: true,
        unbreakableGuard: true,
        defensiveAffinities: [
          {
            id: "relic-imm-ne",
            name: "Imunidade Necrótica",
            kind: "immune",
            origin: "supernatural",
            nature: "both",
            damageTags: ["NE"]
          }
        ]
      }
    };
    const actor = makePcActor([relic]);
    expect(hasUnbreakableGuard(actor)).toBe(true);

    const blocked = resolveTargetThresholds(actor, {
      damageType: "physical",
      useAffinityRules: true,
      attackMode: { damageTags: ["NE"] }
    });
    expect(blocked.immune).toBe(true);

    const bypassed = resolveTargetThresholds(actor, {
      damageType: "physical",
      useAffinityRules: true,
      attackMode: { damageTags: ["NE"], bypassImmunityIds: ["relic-imm-ne"] }
    });
    expect(bypassed.immune).toBe(false);

    const tab = prepareProtectionsTabData(actor, { isGM: true, isEditable: true });
    expect(tab.immunities.some((row) => row.sourceId === "gear-relic" && row.sourceType === "equip")).toBe(true);
  });

  it("nunca duplica LR legado quando a armadura possui defensiveAffinities", () => {
    const armor = {
      id: "arm-nodup",
      name: "Colete Híbrido",
      type: "armor",
      system: {
        equipped: true,
        isPhysicalArmor: true,
        physicalThresholdBonus: 3,
        mentalThresholdBonus: 2,
        coverage: ["ballistic"],
        defensiveAffinities: [{
          id: "ba-2",
          kind: "protection",
          origin: "equipment",
          nature: "physical",
          value: 2,
          damageTags: ["BA"]
        }]
      }
    };
    const actor = makePcActor([armor]);

    expect(calculateArmorThresholdBonus([armor], "physical").bonus).toBe(0);
    expect(getBestApplicableArmor([armor], { damageType: "physical", weaponCategory: "firearm" }).bonus).toBe(0);

    const derived = calculateCharacterDerived(actor.system, [armor]);
    expect(derived.thresholds.physical.armor).toBe(0);
    expect(derived.thresholds.physical.lr).toBe(10);

    // Contra BA usa +2 (não soma +3 legado => 12, nunca 15)
    const ba = resolveTargetThresholds(actor, {
      damageType: "physical",
      useAffinityRules: true,
      attackMode: { damageTags: ["BA"] }
    });
    expect(ba.lr).toBe(12);

    // Contra CT não coberto, não vaza +3 legado
    const ct = resolveTargetThresholds(actor, {
      damageType: "physical",
      useAffinityRules: true,
      attackMode: { damageTags: ["CT"] }
    });
    expect(ct.lr).toBe(10);
  });

  it("migra armaduras legadas de forma idempotente sem duplicar LR e valida segurança fail-closed", () => {
    expect(LEGACY_ARMOR_COVERAGE_TO_TAGS.ballistic).toEqual(["BA"]);

    const legacyArmor = {
      id: "arm-legacy",
      name: "Colete Antigo",
      type: "armor",
      system: {
        schemaVersion: 2,
        equipped: true,
        physicalThresholdBonus: 2,
        mentalThresholdBonus: 1,
        coverage: ["ballistic", "impact"]
      },
      flags: { echoes: {} }
    };

    const upd1 = buildV31ArmorMigrationUpdate(legacyArmor);
    expect(upd1).toBeTruthy();
    expect(upd1["system.physicalThresholdBonus"]).toBe(0);
    expect(upd1["system.mentalThresholdBonus"]).toBe(0);
    expect(upd1["system.defensiveAffinities"]).toHaveLength(2);
    expect(upd1["system.defensiveAffinities"][0]).toMatchObject({
      origin: "equipment",
      nature: "physical",
      value: 2,
      damageTags: ["BA", "CT"]
    });
    expect(upd1["system.defensiveAffinities"][1]).toMatchObject({
      origin: "equipment",
      nature: "mental",
      value: 1,
      damageTags: ["PS"]
    });

    const migrated = {
      ...legacyArmor,
      system: {
        ...legacyArmor.system,
        physicalThresholdBonus: upd1["system.physicalThresholdBonus"],
        mentalThresholdBonus: upd1["system.mentalThresholdBonus"],
        defensiveAffinities: upd1["system.defensiveAffinities"]
      },
      flags: { echoes: { v31ArmorMigrated: true } }
    };
    expect(buildV31ArmorMigrationUpdate(migrated)).toBeNull();

    // Fail-closed: detecta grants defensivos em armor/gear, ignora alteração apenas de equipped
    expect(getItemDefensiveGrants("armor", { equipped: true, unbreakableGuard: false, defensiveAffinities: [] })).toEqual([]);
    expect(getItemDefensiveGrants("armor", { unbreakableGuard: true, defensiveAffinities: [] })).toEqual(["unbreakableGuard"]);
    expect(getItemDefensiveGrants("gear", {
      defensiveAffinities: [{ id: "g1", kind: "protection", value: 2, damageTags: ["BA"] }]
    })).toHaveLength(1);
    expect(collectDefensiveAffinities(makePcActor([migrated])).length).toBe(2);
  });
});
