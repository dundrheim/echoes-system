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
import { calculateCharacterDerived, normalizeLucidity } from "../../module/services/calculations.mjs";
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
});
