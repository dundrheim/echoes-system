import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach } from "vitest";
import { SKILL_IDS } from "../../module/constants.mjs";
import {
  sortLocalizedEntries,
  resolveLiveDisplayName,
  syncPrototypeTokenNameOnRename
} from "../../module/services/rename-sync.mjs";
import {
  getCurrentMessageMode,
  createEchoesChatMessage
} from "../../module/services/chat.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const ptBR = JSON.parse(fs.readFileSync(path.join(ROOT, "lang", "pt-BR.json"), "utf8"));

describe("Fase H1 — Compêndios oficiais (packs-src & system.json)", () => {
  const systemJson = JSON.parse(fs.readFileSync(path.join(ROOT, "system.json"), "utf8"));
  const arsenal = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src", "arsenal.json"), "utf8"));
  const armors = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src", "armors.json"), "utf8"));
  const gear = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src", "gear.json"), "utf8"));

  it("declara os 3 compêndios oficiais no system.json com pasta Echoes", () => {
    const packNames = (systemJson.packs ?? []).map((p) => p.name);
    expect(packNames).toEqual(["arsenal", "armors", "gear"]);
    for (const pack of systemJson.packs) {
      expect(pack.type).toBe("Item");
      expect(pack.system).toBe("echoes");
      expect(pack.path).toBe(`packs/${pack.name}`);
      expect(fs.existsSync(path.join(ROOT, pack.path, "CURRENT"))).toBe(true);
    }
  });

  it("contém todas as 52 entradas oficiais v3.1 com fórmulas, Letalidade e faixas canônicas e IDs estáveis de 16 caracteres", () => {
    expect(arsenal).toHaveLength(52);
    const byName = Object.fromEntries(arsenal.map((w) => [w.name, w]));

    expect(byName["Soco / Chute"].system).toMatchObject({
      damageFormula: "1d6",
      flatDamageBonus: 4,
      lethality: 3,
      range: "immediate",
      usesAttributeInDamage: false,
      firearmSize: null
    });
    expect(byName["Faca / Adaga"].system).toMatchObject({
      damageFormula: "1d6",
      flatDamageBonus: 5,
      lethality: 4,
      range: "immediate",
      usesAttributeInDamage: false
    });
    expect(byName["Espada / Machete"].system).toMatchObject({
      damageFormula: "2d6",
      flatDamageBonus: 3,
      lethality: 4,
      range: "immediate",
      usesAttributeInDamage: false
    });
    expect(byName["Pistola de Serviço"].system).toMatchObject({
      damageFormula: "2d8",
      flatDamageBonus: 1,
      lethality: 5,
      range: "medium",
      firearmSize: "short",
      usesAttributeInDamage: false
    });
    expect(byName["Rifle de Assalto"].system).toMatchObject({
      damageFormula: "3d6",
      flatDamageBonus: 1,
      lethality: 6,
      range: "long",
      firearmSize: "long",
      usesAttributeInDamage: false
    });
    expect(byName["Escopeta Convencional"].system).toMatchObject({
      damageFormula: "3d6",
      flatDamageBonus: 2,
      lethality: 4,
      range: "short",
      firearmSize: "long",
      usesAttributeInDamage: false
    });
    expect(byName["Rifle Antimaterial"].system).toMatchObject({
      damageFormula: "4d6",
      flatDamageBonus: 3,
      lethality: 8,
      range: "veryLong",
      firearmSize: "long",
      usesAttributeInDamage: false
    });

    const ids = new Set(arsenal.map((w) => w._id));
    expect(ids.size).toBe(52);
    for (const id of ids) {
      expect(id).toMatch(/^[A-Za-z0-9]{16}$/);
    }
  });

  it("contém 10 armaduras v3.1 (preservando os 4 _ids legados, com defensiveAffinities e sem bônus de Defesa)", () => {
    expect(armors).toHaveLength(10);
    const ids = new Set(armors.map((a) => a._id));
    expect(ids.size).toBe(10);
    for (const legacyId of ["echArmCivilian01", "echArmLight00002", "echArmMedium0003", "echArmHeavy00004"]) {
      expect(ids.has(legacyId)).toBe(true);
    }
    const withAffinities = armors.filter((a) => Array.isArray(a.system.defensiveAffinities) && a.system.defensiveAffinities.length > 0);
    expect(withAffinities).toHaveLength(9);
    const civilian = armors.find((a) => a._id === "echArmCivilian01");
    expect(civilian?.system?.defensiveAffinities).toEqual([]);
    for (const a of armors) {
      expect(a.type).toBe("armor");
      expect(a._id).toMatch(/^[A-Za-z0-9]{16}$/);
      expect(a.system.defenseBonus).toBeUndefined();
      expect(a.system.physicalDefenseBonus).toBe(0);
      expect(a.system.physicalThresholdBonus).toBe(0);
    }
  });

  it("contém equipamentos narrativos válidos com IDs únicos de 16 caracteres", () => {
    expect(gear.length).toBeGreaterThanOrEqual(6);
    const ids = new Set(gear.map((g) => g._id));
    expect(ids.size).toBe(gear.length);
    for (const g of gear) {
      expect(g.type).toBe("gear");
      expect(g._id).toMatch(/^[A-Za-z0-9]{16}$/);
    }
  });
});

describe("Fase H1 — Ordenação alfabética das 15 Skills em pt-BR", () => {
  it("ordena corretamente todas as 15 Skills em pt-BR com acentuação sem alterar IDs internos", () => {
    const entries = SKILL_IDS.map((id) => ({
      id,
      label: ptBR.ECHOES.Skills[id]
    }));

    const sorted = sortLocalizedEntries(entries, "pt-BR");

    // Array original SKILL_IDS permanece imutável
    expect(SKILL_IDS[0]).toBe("athletics");
    expect(sorted).toHaveLength(15);

    const sortedLabels = sorted.map((s) => s.label);
    expect(sortedLabels).toEqual([
      "Armas Brancas",
      "Atletismo",
      "Canalização",
      "Combate Desarmado",
      "Conhecimento",
      "Furtividade",
      "Influência",
      "Investigação",
      "Medicina",
      "Percepção",
      "Pilotagem",
      "Pontaria",
      "Sobrevivência",
      "Subterfúgio",
      "Tecnologia"
    ]);

    // IDs internos preservados corretamente
    expect(sorted.find((s) => s.label === "Armas Brancas")?.id).toBe("melee");
    expect(sorted.find((s) => s.label === "Canalização")?.id).toBe("channeling");
    expect(sorted.find((s) => s.label === "Pontaria")?.id).toBe("ranged");
    expect(sorted.find((s) => s.label === "Tecnologia")?.id).toBe("technology");
  });
});

describe("Fase H1 — Modo de rolagem nativo do chat v14 (core.messageMode)", () => {
  let currentCoreMode;
  let capturedCreates;
  let appliedModes;

  beforeEach(() => {
    currentCoreMode = "public";
    capturedCreates = [];
    appliedModes = [];

    globalThis.game = {
      user: { id: "user-gm-1" },
      settings: {
        get: (ns, key) => (ns === "core" && key === "messageMode" ? currentCoreMode : undefined)
      }
    };

    class MockChatMessage {
      constructor(data) {
        this._data = { ...data };
        this.whisper = [];
        this.blind = false;
      }
      applyMode(mode) {
        appliedModes.push(mode);
        if (mode === "gm" || mode === "blind") this.whisper = ["gm-1"];
        if (mode === "self") this.whisper = ["user-gm-1"];
        if (mode === "blind") this.blind = true;
      }
      static async create(payload) {
        capturedCreates.push(payload);
        return payload;
      }
    }

    globalThis.foundry = {
      documents: {
        ChatMessage: MockChatMessage
      }
    };
  });

  it("obedece ao core.messageMode nativo nos 4 modos (public, gm, blind, self)", async () => {
    for (const mode of ["public", "gm", "blind", "self"]) {
      currentCoreMode = mode;
      expect(getCurrentMessageMode()).toBe(mode);
      await createEchoesChatMessage({ content: `msg-${mode}` });
    }

    expect(appliedModes).toEqual(["public", "gm", "blind", "self"]);
    expect(capturedCreates[0]).toMatchObject({ whisper: [], blind: false });
    expect(capturedCreates[1]).toMatchObject({ whisper: ["gm-1"], blind: false });
    expect(capturedCreates[2]).toMatchObject({ whisper: ["gm-1"], blind: true });
    expect(capturedCreates[3]).toMatchObject({ whisper: ["user-gm-1"], blind: false });
    expect(capturedCreates.every((c) => c.author === "user-gm-1")).toBe(true);
  });
});

describe("Fase H1 — Resolução de nome vivo para propagação de renomeação", () => {
  it("prioriza o nome do Token sintético quando presente, senão Actor, senão fallback", () => {
    expect(
      resolveLiveDisplayName({
        actor: { name: "Agente Alfa" },
        token: { name: "Alfa Disfarçado" },
        fallback: "Antigo"
      })
    ).toBe("Alfa Disfarçado");

    expect(
      resolveLiveDisplayName({
        actor: { name: "Agente Beta" },
        token: null,
        fallback: "Antigo"
      })
    ).toBe("Agente Beta");

    expect(
      resolveLiveDisplayName({
        actor: null,
        token: null,
        fallback: "Fallback"
      })
    ).toBe("Fallback");
  });

  it("sincroniza prototypeToken.name ao renomear Actor do mundo sem afetar tokens sintéticos nem overrides explícitos", () => {
    const changed = { name: "Agente Ômega" };
    expect(syncPrototypeTokenNameOnRename(changed, { currentName: "Agente Alfa", isToken: false })).toBe(true);
    expect(changed.prototypeToken?.name).toBe("Agente Ômega");

    // Token sintético na cena NÃO deve ter prototypeToken alterado
    const syntheticChange = { name: "Guarda Ferido" };
    expect(syncPrototypeTokenNameOnRename(syntheticChange, { currentName: "Guarda", isToken: true })).toBe(false);
    expect(syntheticChange.prototypeToken).toBeUndefined();

    // Alteração explícita de prototypeToken.name no mesmo update é preservada
    const explicit = { name: "Agente Ômega", prototypeToken: { name: "Codinome X" } };
    expect(syncPrototypeTokenNameOnRename(explicit, { currentName: "Agente Alfa", isToken: false })).toBe(false);
    expect(explicit.prototypeToken.name).toBe("Codinome X");
  });
});
