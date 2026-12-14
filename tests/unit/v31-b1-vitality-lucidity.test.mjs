import { afterEach, describe, expect, it, vi } from "vitest";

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
    documents: { Actor: class {
      async _preCreate() {}
      async _preUpdate() {}
    } },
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

import { CharacterData } from "../../module/data/actor-character.mjs";
import { NpcData } from "../../module/data/actor-npc.mjs";
import { EchoesActor } from "../../module/documents/echoes-actor.mjs";
import { calculateCharacterDerived, calculateMaxLucidity, calculateMaxPV, normalizeLucidity, resolveActorLucidity } from "../../module/services/calculations.mjs";
import { FORCE_LIMIT_COST } from "../../module/constants.mjs";
import { applyAttackConsequenceDirect } from "../../module/services/consequences.mjs";
import { configureLucidity } from "../../module/ui/dialogs.mjs";

const gm = { id: "gm", isGM: true };
const player = { id: "player", isGM: false };

function createActor(type, system) {
  return Object.assign(new EchoesActor(), {
    type,
    _source: { system: structuredClone(system) },
    system: structuredClone(system),
    isOwner: true,
    update: vi.fn(),
    updateSource: vi.fn()
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("B1.2 — Vitalidade e Lucidez", () => {
  it("usa o mesmo schema opcional de Lucidez para PCs e NPCs", () => {
    for (const model of [CharacterData, NpcData]) {
      const schema = model.defineSchema();
      expect(schema.hp.fields.value.options.min).toBe(0);
      expect(schema.lucidity.options).toMatchObject({ initial: null, nullable: true });
      expect(schema.lucidity.fields.value.options).toMatchObject({ min: 0, integer: true });
      expect(schema.lucidity.fields.max.options).not.toHaveProperty("max");
    }
  });

  it("preserva HP, ajustes do GM e saldos importados sem inicializar Lucidez legada", async () => {
    const system = {
      schemaVersion: 6,
      attributes: { physical: 3, spirit: 3 },
      hp: { base: 6, value: 2, modifier: 1 },
      pvGmBonus: 3
    };
    const legacy = createActor("character", system);
    const data = { type: "character", prototypeToken: { actorLink: true }, img: "actor.webp", system };
    await legacy._preCreate(data, {}, gm);
    const changes = legacy.updateSource.mock.calls[0][0];
    expect(changes).not.toHaveProperty(["system.hp.value"]);
    expect(changes).not.toHaveProperty(["system.lucidity"]);
    expect(calculateCharacterDerived(system).hp).toMatchObject({ value: 2, max: 10 });
    expect(system).toEqual(legacy._source.system);

    const wounded = { ...system, lucidity: { max: 12, value: 0 } };
    await legacy._preCreate({ ...data, system: wounded }, {}, gm);
    expect(legacy.updateSource.mock.lastCall[0]["system.lucidity"]).toEqual({ max: 12, value: 0 });
    expect(await legacy._preCreate({ ...data, system: { ...system, lucidity: { max: 12 } } }, {}, gm)).toBe(false);
  });

  it("inicializa novos NPCs com Lucidez padrão 3/3 sem aplicar fórmula de PC", async () => {
    const npc = createActor("npc", {});
    await npc._preCreate({ type: "npc", img: "npc.webp", system: {} }, {}, gm);
    expect(npc.updateSource.mock.lastCall[0]["system.lucidity"]).toEqual({ value: 3, max: 3 });

    const legacyNpc = createActor("npc", { schemaVersion: 6, lucidity: null });
    await legacyNpc._preCreate({ type: "npc", img: "npc.webp", system: { schemaVersion: 6, lucidity: null } }, {}, gm);
    expect(legacyNpc.updateSource).not.toHaveBeenCalled();
  });

  it("inicia uma nova reserva cheia quando o GM fornece somente seu máximo na criação", async () => {
    const actor = createActor("character", {});
    const data = {
      type: "character", img: "actor.webp", prototypeToken: { actorLink: true },
      system: { attributes: { physical: 3, spirit: 3 }, lucidity: { max: 12 } }
    };
    expect(await actor._preCreate(data, {}, player)).toBe(false);
    expect(actor.updateSource).not.toHaveBeenCalled();
    await actor._preCreate(data, {}, gm);
    expect(actor.updateSource).toHaveBeenCalledWith({
      "system.hp.value": 6,
      "system.hp.base": 6,
      "system.giftDegreeBudget": expect.any(Number),
      "system.lucidity": { max: 12, value: 12 }
    });
  });

  it("exige saldo e máximo explícitos para configurar uma reserva legada", async () => {
    const legacy = createActor("npc", { hp: { base: 5, value: 2 }, lucidity: null, guard: { high: false } });
    for (const invalid of [{ max: 12 }, { value: 4 }, { max: -1, value: 0 }, { max: 9.5, value: 4 }, null]) {
      expect(await legacy._preUpdate({ system: { lucidity: invalid } }, {}, gm)).toBe(false);
    }
    const changes = { system: { lucidity: { max: 12, value: 7 } } };
    expect(await legacy._preUpdate(changes, {}, player)).toBe(false);
    expect(await legacy._preUpdate(changes, {}, {})).toBe(false);
    expect(await legacy._preUpdate({ system: { "-=lucidity": null } }, {}, player)).toBe(false);
    await legacy._preUpdate(changes, {}, gm);
    expect(changes.system).toEqual({ lucidity: { max: 12, value: 7 } });
    expect(legacy._source.system.lucidity).toBeNull();
  });

  it("reduz o saldo ao novo máximo e conserva o saldo quando o máximo sobe", async () => {
    const actor = createActor("npc", { hp: { base: 4, value: 2 }, lucidity: { max: 12, value: 6 } });
    const reduced = { system: { lucidity: { max: 3 } } };
    const raised = { system: { lucidity: { max: 20 } } };
    const depleted = { system: { lucidity: { value: 0 } } };
    await actor._preUpdate(reduced, {}, gm);
    await actor._preUpdate(raised, {}, gm);
    await actor._preUpdate(depleted, {}, gm);
    expect(reduced.system).toEqual({ lucidity: { max: 3, value: 3 } });
    expect(raised.system).toEqual({ lucidity: { max: 20, value: 6 } });
    expect(depleted.system).toEqual({ lucidity: { max: 12, value: 0 } });
    expect(normalizeLucidity({ value: -5, max: 12 })).toEqual({ max: 12, value: 0 });
    expect(actor._source.system.hp.value).toBe(2);
  });

  it.each(["physical", "mental"])("aplica dano convencional %s somente à Vitalidade", async (damageType) => {
    vi.stubGlobal("game", { user: gm, i18n: { localize: (key) => key } });
    const update = vi.fn();
    vi.stubGlobal("foundry", {
      utils: { deepClone: structuredClone },
      applications: { handlebars: { renderTemplate: vi.fn() } },
      documents: { ChatMessage: class {
        static getSpeaker() { return {}; }
        static async create(data) { return data; }
      } }
    });
    const targetActor = {
      id: "token",
      uuid: "Scene.test.Token.token.Actor.token",
      type: "npc",
      name: "Alvo",
      testUserPermission: () => true,
      system: {
        hp: { base: 5, value: 4 },
        lucidity: { max: 12, value: 7 },
        guard: { high: true },
        thresholds: { physical: { lr: 12 }, mental: { lr: 12 } }
      },
      update
    };
    const { plan } = await applyAttackConsequenceDirect({ targetActor, damageType, damageTotal: 12, attackId: damageType });
    expect(plan.hpAfter).toBe(3);
    expect(update).toHaveBeenCalledTimes(1);
    const [changes] = update.mock.lastCall;
    expect(changes["system.hp.value"]).toBe(3);
    expect(Object.keys(changes).some((path) => path.startsWith("system.lucidity"))).toBe(false);
    expect(targetActor.system.lucidity).toEqual({ max: 12, value: 7 });
  });

  it("usa o ator da ficha, inclusive sintético, e mantém a configuração restrita ao GM", async () => {
    const prompt = vi.fn().mockResolvedValue({ max: 12, value: 7 });
    vi.stubGlobal("foundry", { applications: { api: { DialogV2: { prompt } } } });
    vi.stubGlobal("game", { user: player, i18n: { localize: (key) => key } });
    const actor = createActor("npc", { lucidity: null });
    actor.isToken = true;
    const sheet = { isEditable: true, document: actor };
    await configureLucidity.call(sheet);
    game.user = gm;
    actor.limited = true;
    await configureLucidity.call(sheet);
    expect(prompt).not.toHaveBeenCalled();
    expect(actor.update).not.toHaveBeenCalled();
    actor.limited = false;
    await configureLucidity.call(sheet);
    expect(actor.update).toHaveBeenCalledWith({ system: { lucidity: { max: 12, value: 7 } } });
    prompt.mockResolvedValue(null);
    await configureLucidity.call(sheet);
    expect(actor.update).toHaveBeenCalledTimes(1);
  });

  it("calcula Lucidez Máxima Natural pela fórmula 2 + Nível + Espírito sem teto de 10 LUC, preservando saldo atual e regras vigentes", async () => {
    expect(calculateMaxLucidity({ level: 1, espirito: 0 }).baseAuto).toBe(3);
    expect(calculateMaxLucidity({ level: 1, espirito: 3 }).baseAuto).toBe(6);
    expect(calculateMaxLucidity({ level: 4, espirito: 2 }).baseAuto).toBe(8);
    // Valores superiores a 10 LUC sem teto arbitrário
    expect(calculateMaxLucidity({ level: 7, espirito: 5 })).toMatchObject({ baseAuto: 14, max: 14, hasOverride: false });
    expect(calculateMaxLucidity({ level: 10, espirito: 5 })).toMatchObject({ baseAuto: 17, max: 17, hasOverride: false });
    expect(calculateMaxLucidity({ level: 7, espirito: 5, bonusDons: 3 })).toMatchObject({ baseAuto: 14, bonusDons: 3, max: 17 });
    expect(calculateMaxLucidity({ level: 7, espirito: 5, gmOverrideMax: 20 })).toMatchObject({ baseAuto: 14, max: 20, hasOverride: true });

    // PC novo sem system.lucidity inicializa cheio com 2 + Nível + Espírito
    const freshPc = createActor("character", {});
    await freshPc._preCreate({
      type: "character",
      img: "actor.webp",
      prototypeToken: { actorLink: true },
      system: { level: 7, attributes: { physical: 2, spirit: 5 } }
    }, {}, player);
    expect(freshPc.updateSource).toHaveBeenCalledWith(expect.objectContaining({
      "system.lucidity": { value: 14, max: 14 }
    }));

    // PC sem system.lucidity configurado resolve para 2 + Nível + Espírito; NPC preserva null até configuração GM
    const legacyPcSystem = { schemaVersion: 6, level: 4, attributes: { physical: 2, spirit: 2 }, lucidity: null };
    expect(resolveActorLucidity(legacyPcSystem, { type: "character" })).toEqual({ value: 8, max: 8 });
    expect(calculateCharacterDerived(legacyPcSystem).lucidity).toEqual({ baseAuto: 8, value: 8, max: 8 });
    expect(resolveActorLucidity({ lucidity: null }, { type: "npc" })).toBeNull();

    // Alterar Nível (subindo acima de 10 LUC) preserva reserva atual sem restaurar automaticamente
    const pcLevelUp = createActor("character", { level: 6, attributes: { spirit: 4 }, lucidity: { value: 5, max: 12 } });
    const levelUpPatch = { system: { level: 8 } };
    await pcLevelUp._preUpdate(levelUpPatch, {}, gm);
    expect(levelUpPatch.system.lucidity).toEqual({ value: 5, max: 14 });

    // Alterar Espírito (subindo) preserva reserva atual; reduzir Espírito ajusta apenas o excesso
    const pcSpiritUp = createActor("character", { level: 5, attributes: { spirit: 3 }, lucidity: { value: 4, max: 10 } });
    const spiritUpPatch = { system: { attributes: { spirit: 5 } } };
    await pcSpiritUp._preUpdate(spiritUpPatch, {}, gm);
    expect(spiritUpPatch.system.lucidity).toEqual({ value: 4, max: 12 });

    const pcDrop = createActor("character", { level: 6, attributes: { spirit: 4 }, lucidity: { value: 11, max: 12 } });
    const dropPatch = { system: { attributes: { spirit: 1 } } };
    await pcDrop._preUpdate(dropPatch, {}, gm);
    expect(dropPatch.system.lucidity).toEqual({ value: 9, max: 9 });

    // Override explícito do GM (max diferente da fórmula natural) é preservado ao alterar Nível/ESP
    const pcOverride = createActor("character", { level: 2, attributes: { spirit: 2 }, lucidity: { value: 11, max: 14 } });
    const overridePatch = { system: { attributes: { spirit: 3 } } };
    await pcOverride._preUpdate(overridePatch, {}, gm);
    expect(overridePatch.system.lucidity).toBeUndefined();

    // Preserva custo de 2 LUC por rerrolagem e progressão vigente de Vitalidade
    expect(FORCE_LIMIT_COST).toBe(2);
    expect(calculateMaxPV({ fisico: 5, espirito: 4 })).toMatchObject({ baseAuto: 7, max: 7 });
  });
});
