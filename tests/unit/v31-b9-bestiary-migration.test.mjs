import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, vi } from "vitest";

vi.hoisted(() => {
  class Field {
    constructor(options) { this.options = options; }
  }
  class SchemaField extends Field {
    constructor(fields, options) {
      super(options);
      this.fields = fields;
    }
  }
  globalThis.foundry = {
    abstract: { TypeDataModel: class {} },
    applications: {
      api: { HandlebarsApplicationMixin: (b) => b, ApplicationV2: class {}, DialogV2: class {} },
      sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} }
    },
    data: {
      fields: {
        SchemaField,
        NumberField: Field,
        BooleanField: Field,
        StringField: Field,
        ArrayField: Field,
        HTMLField: Field
      }
    }
  };
});

import { NpcData } from "../../module/data/actor-npc.mjs";
import { EchoesNpcSheet } from "../../module/sheets/npc-sheet.mjs";
import { buildLrSubthresholdPills } from "../../module/ui/health.mjs";
import {
  auditWorldV31Migration,
  buildV31ManifestationAuditUpdate,
  buildV31NpcBestiaryMigrationUpdate,
  migrateWorldToV31
} from "../../module/services/migrations.mjs";
import { SCHEMA_VERSION, SYSTEM_ID, SYSTEM_VERSION } from "../../module/constants.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const ptBR = JSON.parse(fs.readFileSync(path.join(ROOT, "lang", "pt-BR.json"), "utf8"));

function lookupI18n(key) {
  const parts = String(key).split(".");
  let cur = ptBR;
  for (const p of parts) {
    cur = cur?.[p];
    if (cur === undefined) return key;
  }
  return typeof cur === "string" ? cur : key;
}

function makeMockDoc(base) {
  const { items, ...serializable } = base;
  const doc = {
    ...base,
    _source: structuredClone(serializable),
    async update(patch) {
      for (const [k, v] of Object.entries(patch)) {
        const parts = k.split(".");
        let cur = doc;
        let curSrc = doc._source;
        for (let i = 0; i < parts.length - 1; i += 1) {
          if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
          if (!curSrc[parts[i]] || typeof curSrc[parts[i]] !== "object") curSrc[parts[i]] = {};
          cur = cur[parts[i]];
          curSrc = curSrc[parts[i]];
        }
        const last = parts[parts.length - 1];
        cur[last] = structuredClone(v);
        curSrc[last] = structuredClone(v);
      }
      doc._updateCalls = (doc._updateCalls || 0) + 1;
      return doc;
    }
  };
  return doc;
}

describe("B9 — Bestiário, Ficha de NPC v3.1 e Reconciliação Global", () => {
  beforeEach(() => {
    globalThis.game = {
      user: { isGM: true },
      i18n: {
        has: (k) => lookupI18n(k) !== k,
        localize: lookupI18n,
        format: (k, data) => {
          let s = lookupI18n(k);
          for (const [dk, dv] of Object.entries(data ?? {})) {
            s = s.replace(`{${dk}}`, String(dv));
          }
          return s;
        }
      },
      actors: [],
      items: [],
      scenes: [],
      packs: new Map(),
      settings: {
        _store: new Map([[`${SYSTEM_ID}.systemMigrationVersion`, "0.0.0"]]),
        get(ns, key) {
          return this._store.get(`${ns}.${key}`);
        },
        async set(ns, key, val) {
          this._store.set(`${ns}.${key}`, val);
        }
      }
    };
  });

  it("NpcData declara campos aditivos de bestiário preservando valores diretos", () => {
    const schema = NpcData.defineSchema();
    const npcFields = schema.npc.fields;
    expect(npcFields.classification).toBeDefined();
    expect(npcFields.size).toBeDefined();
    expect(npcFields.destructionCondition).toBeDefined();
    expect(npcFields.genericCheckBonus).toBeDefined();
    expect(npcFields.specialCapacities).toBeDefined();
    expect(npcFields.traits).toBeDefined();
    expect(npcFields.supernaturalResilience).toBeDefined();
    expect(schema.defenses).toBeDefined();
    expect(schema.thresholds).toBeDefined();
    expect(schema.hp).toBeDefined();
    expect(schema.lucidity).toBeDefined();
  });

  it("buildLrSubthresholdPills gera compactDisplay ('Ø', 'Ø*', números) mantendo display completo para PC", () => {
    const npcActor = {
      type: "npc",
      limited: false,
      system: {
        thresholds: { physical: { lr: 12 }, mental: { lr: 9 } },
        defensiveProfile: {
          unbreakableGuard: false,
          affinities: [
            { id: "a1", name: "Carapaça", kind: "protection", origin: "natural", nature: "physical", value: 3, damageTags: ["CT", "PE"] },
            { id: "a2", name: "Fogo", kind: "extreme", origin: "natural", nature: "physical", damageTags: ["IG"] },
            { id: "a3", name: "Mente", kind: "vulnerable", origin: "natural", nature: "mental", damageTags: ["PS"] },
            { id: "a4", name: "Veneno", kind: "immune", origin: "natural", nature: "mental", damageTags: ["TO"] }
          ]
        }
      },
      items: []
    };

    const pills = buildLrSubthresholdPills(npcActor);
    expect(pills.hasAny).toBe(true);
    const ct = pills.physical.find((p) => p.code === "CT");
    const ig = pills.physical.find((p) => p.code === "IG");
    const ps = pills.mental.find((p) => p.code === "PS");
    const to = pills.mental.find((p) => p.code === "TO");

    expect(ct.compactDisplay).toBe("15");
    expect(ig.compactDisplay).toBe("8×2");
    expect(ps.compactDisplay).toBe("7");
    expect(to.compactDisplay).toBe("Ø");
    expect(to.display).toBe("Imune");
  });

  it("EchoesNpcSheet e templates/actor/npc.hbs implementam 5 abas, layout v3.1, LIMITED seguro e testids preservados", () => {
    expect(typeof EchoesNpcSheet).toBe("function");
    const npcSheetSrc = fs.readFileSync(path.join(ROOT, "module/sheets/npc-sheet.mjs"), "utf8");
    const npcHbs = fs.readFileSync(path.join(ROOT, "templates/actor/npc.hbs"), "utf8");

    expect(npcSheetSrc).toContain('["main", "gifts", "protections", "inventory", "description"]');
    expect(npcSheetSrc).toContain("async _onRender(");
    expect(npcSheetSrc).toContain("buildLrSubthresholdPills");
    expect(npcSheetSrc).toContain("prepareProtectionsTabData");
    expect(npcSheetSrc).toContain("resolveActorLucidity");
    expect(npcSheetSrc).toContain("openEffectPickerDialog");

    // Contratos v3.1 redesenhados (sem aba Saúde, sem mapa humanoide, Dons em aba própria, Cicatrizes na Descrição)
    expect(npcHbs).not.toContain('{{> "systems/echoes/templates/actor/parts/health.hbs"}}');
    expect(npcHbs).not.toContain("system.npc.humanoid");
    expect(npcHbs).not.toContain('data-testid="npc-hp-base"');
    expect(npcHbs).toContain('data-testid="npc-panel-gifts"');
    expect(npcHbs).toContain('data-action="openManifestationLibrary"');
    expect(npcHbs).toContain('data-action="editBonusCheck"');
    expect(npcHbs).toContain('data-testid="permanent-scars-textarea"');

    // 5 abas + seções da referência visual
    expect(npcHbs).toContain('data-testid="npc-tab-{{tab.id}}"');
    expect(npcHbs).toContain("ECHOES.Npc.specialCapacities");
    expect(npcHbs).toContain("ECHOES.Npc.traits");
    expect(npcHbs).toContain("ECHOES.Npc.genericChecks");

    // Proteção LIMITED
    expect(npcHbs).toContain("{{#unless isLimited}}");
    expect(npcHbs).toContain('data-testid="npc-name-input"');
    expect(npcHbs).toContain('data-testid="npc-phys-lr"');
    expect(npcHbs).toContain('data-testid="npc-ment-lr"');
    expect(npcHbs).toContain('data-testid="hp-box"');
    expect(npcHbs).toContain('data-testid="lucidity"');
    expect(npcHbs).toContain('data-testid="roll-affliction-manual"');
  });

  it("buildV31ManifestationAuditUpdate marca efeitos depreciados sem apagar nem reprecificar e é idempotente", async () => {
    const man = makeMockDoc({
      id: "man1",
      name: "Pele Blindada",
      type: "manifestation",
      system: {
        schemaVersion: SCHEMA_VERSION,
        pmCost: 6,
        effectInstances: [
          { id: "e1", type: "strengthenThresholds", config: { intensity: "major" } }
        ]
      },
      flags: {}
    });

    const first = buildV31ManifestationAuditUpdate(man);
    expect(first.deprecatedTypes).toEqual(["strengthenThresholds"]);
    expect(first.update["flags.echoes.v31DeprecatedEffectReview"]).toBeDefined();
    expect(first.update["system.pmCost"]).toBeUndefined();
    expect(first.update["system.effectInstances"]).toBeUndefined();

    await man.update(first.update);
    const second = buildV31ManifestationAuditUpdate(man);
    expect(second.update).toBeNull();
    expect(second.deprecatedTypes).toEqual(["strengthenThresholds"]);
  });

  it("buildV31NpcBestiaryMigrationUpdate é aditivo, preserva valores existentes e é idempotente", async () => {
    const npc = makeMockDoc({
      id: "npc1",
      name: "Predador",
      type: "npc",
      system: {
        npc: { category: "extra", creatureType: "Insectoide", classification: "Ruptura" },
        hp: { base: 6, value: 4, modifier: 0 },
        lucidity: { value: 3, max: 5 }
      },
      flags: {}
    });

    const first = buildV31NpcBestiaryMigrationUpdate(npc);
    expect(first["flags.echoes.v31BestiaryMigrated"]).toBe(true);
    expect(first["system.npc.classification"]).toBeUndefined(); // preservado
    expect(first["system.npc.size"]).toBe("medium");
    expect(first["system.npc.genericCheckBonus"]).toBe(0);

    await npc.update(first);
    expect(buildV31NpcBestiaryMigrationUpdate(npc)).toBeNull();
  });

  it("migrateWorldToV31 e auditWorldV31Migration reconciliam atores, tokens sintéticos, itens e duelo legado com idempotência e fail-closed", async () => {
    const man = makeMockDoc({
      id: "m1",
      name: "Imunidade Legada",
      type: "manifestation",
      system: {
        schemaVersion: SCHEMA_VERSION,
        dimensions: { intensity: "minor" },
        effectInstances: [{ id: "i1", type: "immunity", config: {} }]
      },
      flags: {}
    });
    const npc = makeMockDoc({
      id: "n1",
      name: "Criatura",
      type: "npc",
      system: {
        schemaVersion: SCHEMA_VERSION,
        npc: { category: "relevant", supernaturalResilience: false },
        thresholds: { physical: { lr: 10 }, mental: { lr: 9 } },
        hp: { base: 5, value: 5, modifier: 0 },
        guard: { high: true },
        sequelas: []
      },
      items: [man],
      flags: {}
    });
    const tokenNpc = makeMockDoc({
      id: "t1",
      name: "Token Sintético",
      type: "npc",
      system: {
        schemaVersion: SCHEMA_VERSION,
        npc: { category: "extra", supernaturalResilience: false },
        thresholds: { physical: { lr: 9 }, mental: { lr: 9 } },
        hp: { base: 3, value: 3, modifier: 0 },
        guard: { high: true },
        sequelas: []
      },
      items: [],
      flags: {}
    });

    globalThis.game.actors = [npc];
    globalThis.game.scenes = [{ tokens: [{ actorLink: false, name: "T1", actor: tokenNpc }] }];
    await globalThis.game.settings.set(SYSTEM_ID, "activeDuelState", {
      rulesVersion: "3.0",
      phase: "active",
      tension: 2
    });

    // Dry-run antes da migração
    const preAudit = auditWorldV31Migration();
    expect(preAudit.actorsPending.length).toBe(1);
    expect(preAudit.tokensPending.length).toBe(1);
    expect(preAudit.deprecatedManifestations.length).toBe(1);
    expect(preAudit.duelPending).toBe(true);
    expect(npc._updateCalls ?? 0).toBe(0);

    // Não-GM é bloqueado (fail-closed)
    globalThis.game.user.isGM = false;
    const blocked = await migrateWorldToV31({ force: true });
    expect(blocked.executed).toBe(false);
    expect(npc._updateCalls ?? 0).toBe(0);

    // GM executa 1ª vez
    globalThis.game.user.isGM = true;
    const report1 = await migrateWorldToV31({ force: true });
    expect(report1.executed).toBe(true);
    expect(report1.migratedActors).toBe(1);
    expect(report1.migratedTokens).toBe(1);
    expect(report1.migratedItems).toBe(1);
    expect(report1.migratedDuels).toBe(1);
    expect(report1.deprecatedManifestations.length).toBe(1);
    expect(globalThis.game.settings.get(SYSTEM_ID, "systemMigrationVersion")).toBe(SYSTEM_VERSION);

    // Dry-run pós-migração: 0 pendências (exceto lista informativa de manifestações depreciadas preservadas)
    const postAudit = auditWorldV31Migration();
    expect(postAudit.actorsPending.length).toBe(0);
    expect(postAudit.tokensPending.length).toBe(0);
    expect(postAudit.itemsPending.length).toBe(0);
    expect(postAudit.duelPending).toBe(false);

    // 2ª execução com force=true: 0 mutações (idempotência)
    const report2 = await migrateWorldToV31({ force: true });
    expect(report2.migratedActors).toBe(0);
    expect(report2.migratedTokens).toBe(0);
    expect(report2.migratedItems).toBe(0);
    expect(report2.migratedDuels).toBe(0);
  });
});
