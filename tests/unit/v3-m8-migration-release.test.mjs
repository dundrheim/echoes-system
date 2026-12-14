import { describe, it, expect, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  RULES,
  RULES_SCHEMA_VERSION,
  SCHEMA_VERSION,
  SYSTEM_ID,
  SYSTEM_VERSION
} from "../../module/constants.mjs";
import { isLegacy2d6ChatMessage } from "../../module/services/rolls.mjs";
import { isLegacy2d6DuelState } from "../../module/services/duel-engine.mjs";
import {
  buildV2WeaponMigrationUpdate,
  buildV3ActorMigrationUpdate,
  migrateWorldToV3
} from "../../module/services/migrations.mjs";

const ORIGINAL_GAME = globalThis.game;
const ORIGINAL_FOUNDRY = globalThis.foundry;
const ROOT = path.resolve(import.meta.dirname, "..", "..");

afterEach(() => {
  globalThis.game = ORIGINAL_GAME;
  globalThis.foundry = ORIGINAL_FOUNDRY;
});

function applyDotPatch(target, patch) {
  for (const [dotKey, val] of Object.entries(patch ?? {})) {
    const parts = dotKey.split(".");
    let cursor = target;
    for (let i = 0; i < parts.length - 1; i++) {
      cursor[parts[i]] ??= {};
      cursor = cursor[parts[i]];
    }
    cursor[parts[parts.length - 1]] = val;
  }
}

function makeMutableDoc(spec) {
  const doc = structuredClone(spec);
  doc.update = async (patch) => {
    applyDotPatch(doc, patch);
    if (doc._source) applyDotPatch(doc._source, patch);
    return doc;
  };
  return doc;
}

describe("Echoes v3.0.0 — M8: Migração v2 → v3, Idempotência e Paridade de Release", () => {
  it("migra PCs v2.1.0 (schemaVersion 5) para v3.0.0 preservando stats, PV ferido, Dons e inicializando orçamento/VT sem sobrescrever", () => {
    const legacyPc = {
      type: "character",
      system: {
        schemaVersion: 5,
        level: 6,
        pvGmBonus: 1,
        attributes: { physical: 7, reflexes: 4, intellect: 3, presence: 2, spirit: 3 },
        skills: { investigation: 5 },
        hp: { base: 7, value: 2, modifier: 0 }, // ferido: max = 4 + floor((7+3)/3) + 1 = 8 -> preserva 2!
        guard: { high: false, ignoreGuard: false, lastEventId: "evt-9" },
        sequelas: [{ id: "s1", description: "Costela trincada", affectedAttribute: "physical", active: true }],
        giftDegreeBudget: null
      },
      items: [
        { type: "gift", system: { degree: 2 } },
        { type: "gift", system: { degree: 3 } }
      ],
      flags: { echoes: { customNote: "preservar" } }
    };

    const upd = buildV3ActorMigrationUpdate(legacyPc);
    expect(upd["system.schemaVersion"]).toBe(6);
    expect(upd["system.giftDegreeBudget"]).toBe(5); // 2 + 3
    expect(upd["system.tacticalAdvantage"]).toBe(0);
    expect(upd["system.tacticalAnalysisLastTurnKey"]).toBe("");
    // Não cura PV perdido nem clampa stats extraordinários nem altera nível
    expect(upd["system.hp.value"]).toBeUndefined();
    expect(upd["system.attributes.physical"]).toBeUndefined();
    expect(upd["system.level"]).toBeUndefined();

    // Preserva orçamento explícito 0 e VT já definido sem sobrescrever
    const pcWithZeroBudget = {
      type: "character",
      system: {
        schemaVersion: 5,
        pvGmBonus: 0,
        giftDegreeBudget: 0,
        tacticalAdvantage: 2,
        tacticalAnalysisLastTurnKey: "cmb:r1:t0:a1",
        hp: { base: 4, value: 4, modifier: 0 },
        guard: { high: true },
        sequelas: []
      },
      items: [{ type: "gift", system: { degree: 4 } }]
    };
    const updZero = buildV3ActorMigrationUpdate(pcWithZeroBudget);
    expect(updZero["system.schemaVersion"]).toBe(6);
    expect(updZero["system.giftDegreeBudget"]).toBeUndefined();
    expect(updZero["system.tacticalAdvantage"]).toBeUndefined();
    expect(updZero["system.tacticalAnalysisLastTurnKey"]).toBeUndefined();

    // Segunda passada após aplicar update é estritamente idempotente (null)
    const migratedPc = makeMutableDoc(legacyPc);
    applyDotPatch(migratedPc, upd);
    expect(buildV3ActorMigrationUpdate(migratedPc)).toBeNull();
  });

  it("converte Defesas armazenadas de NPCs em +4 uma única vez, preservando LR, PV e bonusChecks", () => {
    const npcV2 = {
      type: "npc",
      system: {
        schemaVersion: 5,
        npc: { category: "boss", supernaturalResilience: true },
        initiativeBonus: 6,
        defenses: { physical: 12, mental: 10 },
        thresholds: { physical: { lr: 14 }, mental: { lr: 11 } },
        hp: { base: 12, value: 8, modifier: 0 },
        guard: { high: true, ignoreGuard: false, lastEventId: "" },
        sequelas: [],
        bonusChecks: [{ id: "b1", label: "Ataque Pesado", bonus: 7 }]
      },
      flags: {}
    };

    const upd = buildV3ActorMigrationUpdate(npcV2);
    expect(upd["system.schemaVersion"]).toBe(6);
    expect(upd["system.defenses.physical"]).toBe(16);
    expect(upd["system.defenses.mental"]).toBe(14);
    expect(upd["flags.echoes.v3DefenseMigrated"]).toBe(true);
    expect(upd["system.thresholds.physical.lr"]).toBeUndefined();
    expect(upd["system.hp.base"]).toBeUndefined();
    expect(upd["system.hp.value"]).toBeUndefined();

    // Segunda passada retorna null
    const migratedNpc = makeMutableDoc(npcV2);
    applyDotPatch(migratedNpc, upd);
    expect(buildV3ActorMigrationUpdate(migratedNpc)).toBeNull();

    // Mesmo se schemaVersion < 6 com v3DefenseMigrated = true, NUNCA reaplica +4!
    const partialRetryNpc = {
      ...migratedNpc,
      system: { ...migratedNpc.system, schemaVersion: 5 }
    };
    const retryUpd = buildV3ActorMigrationUpdate(partialRetryNpc);
    expect(retryUpd["system.defenses.physical"]).toBeUndefined();
    expect(retryUpd["system.defenses.mental"]).toBeUndefined();

    // NPC legado sem defesas explícitas usa base legada 9 -> 13 (+4)
    const missingDefNpc = {
      type: "npc",
      system: {
        schemaVersion: 4,
        npc: { category: "relevant", supernaturalResilience: false },
        thresholds: { physical: { lr: 9 }, mental: { lr: 9 } },
        hp: { base: 4, value: 4, modifier: 0 },
        guard: { high: true },
        sequelas: []
      },
      flags: {}
    };
    const missingUpd = buildV3ActorMigrationUpdate(missingDefNpc);
    expect(missingUpd["system.defenses.physical"]).toBe(13);
    expect(missingDefNpc.system.defenses).toBeUndefined();
    expect(missingUpd["system.defenses.mental"]).toBe(13);
  });

  it("avança armas v2 para schemaVersion 6 sem sobrescrever fórmulas custom ou v2 já migradas", () => {
    const v2OfficialWeapon = makeMutableDoc({
      id: "wpn-1",
      type: "weapon",
      system: {
        schemaVersion: 5,
        presetId: "heavyPistol",
        category: "firearm",
        range: "medium",
        damageFormula: "2d8",
        flatDamageBonus: 2,
        lethality: 5
      },
      flags: { echoes: { v2WeaponMigrated: true, catalogId: "heavyPistol" } }
    });

    const res = buildV2WeaponMigrationUpdate(v2OfficialWeapon);
    expect(res.update).toEqual({
      "system.schemaVersion": 6,
      "flags.echoes.v2WeaponMigrated": true
    });
    expect(res.update["system.damageFormula"]).toBeUndefined();
    expect(res.update["system.lethality"]).toBeUndefined();

    applyDotPatch(v2OfficialWeapon, res.update);
    expect(buildV2WeaponMigrationUpdate(v2OfficialWeapon).update).toBeNull();
  });

  it("executa migrateWorldToV3() em Actors, Items e Tokens sintéticos com idempotência total (incl. force: true)", async () => {
    const worldPc = makeMutableDoc({
      id: "pc-1",
      name: "Helena",
      type: "character",
      system: {
        schemaVersion: 5,
        pvGmBonus: 0,
        attributes: { physical: 3, spirit: 3 },
        hp: { base: 6, value: 4, modifier: 0 },
        guard: { high: true },
        sequelas: [],
        giftDegreeBudget: null
      },
      items: [{ id: "g1", name: "Eco", type: "gift", system: { degree: 4 } }],
      flags: {}
    });

    const worldNpc = makeMutableDoc({
      id: "npc-1",
      name: "Vigilante",
      type: "npc",
      system: {
        schemaVersion: 5,
        npc: { category: "relevant", supernaturalResilience: false },
        defenses: { physical: 11, mental: 10 },
        thresholds: { physical: { lr: 11 }, mental: { lr: 10 } },
        hp: { base: 5, value: 5, modifier: 0 },
        guard: { high: true },
        sequelas: []
      },
      items: [],
      flags: {}
    });

    const synthTokenActor = makeMutableDoc({
      id: "tok-actor-1",
      name: "Capanga da Cena",
      type: "npc",
      system: {
        schemaVersion: 5,
        npc: { category: "extra", supernaturalResilience: false },
        defenses: { physical: 9, mental: 9 },
        thresholds: { physical: { lr: 9 }, mental: { lr: 9 } },
        hp: { base: 3, value: 3, modifier: 0 },
        guard: { high: true },
        sequelas: []
      },
      items: [],
      flags: {}
    });

    const looseWeapon = makeMutableDoc({
      id: "wpn-loose",
      name: "Faca",
      type: "weapon",
      system: { schemaVersion: 5, lethality: 4, damageFormula: "1d6", flatDamageBonus: 2 },
      flags: { echoes: { v2WeaponMigrated: true } }
    });

    const worldSettings = new Map([
      [`${SYSTEM_ID}.systemMigrationVersion`, "2.1.0"],
      [`${SYSTEM_ID}.maxShiftDamageBonus`, 5]
    ]);

    globalThis.foundry = {
      utils: {
        isNewerVersion: () => false
      }
    };
    globalThis.game = {
      user: { isGM: true },
      settings: {
        get: (ns, key) => worldSettings.get(`${ns}.${key}`),
        set: async (ns, key, val) => { worldSettings.set(`${ns}.${key}`, val); }
      },
      packs: { get: () => null },
      actors: [worldPc, worldNpc],
      items: [looseWeapon],
      scenes: [
        {
          tokens: [
            { id: "t-linked", name: "Helena Token", actorLink: true, actor: worldPc },
            { id: "t-synth", name: "Capanga", actorLink: false, actor: synthTokenActor }
          ]
        }
      ]
    };

    const report1 = await migrateWorldToV3();
    expect(report1.executed).toBe(true);
    expect(report1.version).toBe(SYSTEM_VERSION);
    expect(report1.schemaVersion).toBe(6);
    expect(report1.migratedActors).toBe(2);
    expect(report1.migratedTokens).toBe(1);
    expect(report1.migratedItems).toBe(1);
    expect(report1.errors).toEqual([]);
    expect(worldSettings.get(`${SYSTEM_ID}.systemMigrationVersion`)).toBe(SYSTEM_VERSION);

    expect(worldPc.system.giftDegreeBudget).toBe(4);
    expect(worldPc.system.tacticalAdvantage).toBe(0);
    expect(worldNpc.system.defenses).toEqual({ physical: 15, mental: 14 });
    expect(synthTokenActor.system.defenses).toEqual({ physical: 13, mental: 13 });

    // 2ª execução normal pula pois systemMigrationVersion corresponde à versão corrente
    const report2 = await migrateWorldToV3();
    expect(report2.executed).toBe(false);

    // Reexecução forçada não aplica +4 de novo
    const reportForced = await migrateWorldToV3({ force: true });
    expect(reportForced.executed).toBe(true);
    expect(reportForced.migratedActors).toBe(0);
    expect(reportForced.migratedTokens).toBe(0);
    expect(reportForced.migratedItems).toBe(0);
    expect(worldNpc.system.defenses).toEqual({ physical: 15, mental: 14 });
    expect(synthTokenActor.system.defenses).toEqual({ physical: 13, mental: 13 });
  });

  it("mantém proteção D2 para cards/duelos históricos v2 e paridade completa da versão corrente", () => {
    expect(isLegacy2d6ChatMessage({ rolls: [{ formula: "2d6 + 3" }], flags: { echoes: { cardType: "check" } } })).toBe(true);
    expect(isLegacy2d6ChatMessage({ rolls: [{ formula: "2d10 + 3" }], flags: { echoes: { cardType: "check", resolutionEngine: "2d10", rulesVersion: "3.0" } } })).toBe(false);
    expect(isLegacy2d6DuelState({ id: "d1", status: "waiting", history: [{ round: 1, roll2d6A: 7 }] })).toBe(true);
    expect(isLegacy2d6DuelState({ id: "d2", status: "waiting", resolutionEngine: "2d10", history: [] })).toBe(false);

    expect(SYSTEM_VERSION).toBe("3.1.1");
    expect(SCHEMA_VERSION).toBe(6);
    expect(RULES_SCHEMA_VERSION).toBe(300);
    expect(RULES.resolutionDice).toBe("2d10");
    expect(RULES.defenseBase).toBe(13);

    const sysJson = JSON.parse(fs.readFileSync(path.join(ROOT, "system.json"), "utf8"));
    const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
    const changelog = fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8");

    expect(sysJson.version).toBe(SYSTEM_VERSION);
    expect(sysJson.initiative).toBe("2d10 + @initiativeBonus");
    expect(sysJson.download).toContain(`echoes-v${SYSTEM_VERSION}.zip`);
    expect(pkgJson.version).toBe(SYSTEM_VERSION);
    expect(changelog).toContain("## [3.0.0]");
  });
});
