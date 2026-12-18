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

import { lucidityMigrationPatch } from "../../module/services/migrations.mjs";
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
      "flags.echoes.lucidityManual": true,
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

  it("não oferece Colapso quando o GM reduz o máximo a zero", async () => {
    const prompt = vi.fn().mockResolvedValue({ max: 0, value: 0 });
    vi.stubGlobal("foundry", { applications: { api: { DialogV2: { prompt } } } });
    vi.stubGlobal("game", { user: gm, i18n: { localize: key => key } });
    const actor = createActor("character", { lucidity: { max: 7, value: 5 } });
    await configureLucidity.call({ isEditable: true, document: actor });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(actor.update).toHaveBeenCalledWith({ system: { lucidity: { max: 0, value: 0 } } });
  });

  const cases = [3, 3, 4, 4, 5, 5, 6, 6, 7, 7].flatMap((base, index) =>
    Array.from({ length: index < 5 ? 5 : 6 }, (_, spirit) => [index + 1, spirit, base + spirit]));
  it.each(cases)("nível %i, ESP %i → %i LUC", (level, espirito, max) => {
    expect(calculateMaxLucidity({ level, espirito })).toMatchObject({ baseAuto: max, max });
  });

  it.each([[15, 12], [8, 8], [0, 0]])("migra saldo %i uma vez, sem evento de perda", async (value, expected) => {
    const actor = createActor("character", { level: 10, attributes: { spirit: 5 }, lucidity: { value, max: 17 } });
    actor.id = "pc";
    const patch = lucidityMigrationPatch(actor);
    expect(patch).toEqual({ _id: "pc", "flags.echoes.lucidityManual": false,
      "system.lucidity": { max: 12, value: expected } });
    const changes = { system: { lucidity: patch["system.lucidity"] }, flags: { echoes: { lucidityManual: false } } };
    await actor._preUpdate(changes, {}, gm);
    expect(changes.system).toEqual({ lucidity: { max: 12, value: expected } });
    Object.assign(actor._source, changes);
    expect(lucidityMigrationPatch(actor)).toBeNull();
    expect(resolveActorLucidity(actor._source.system, { type: "character" })).toEqual({ max: 12, value: expected });
  });

  it("mantém o saldo coberto por um bônus ativo durante a migração", async () => {
    const actor = createActor("character", { level: 10, attributes: { spirit: 5 }, lucidity: { value: 15, max: 17 } });
    actor.system.lucidity.max = 19;
    const changes = { system: { lucidity: lucidityMigrationPatch(actor)["system.lucidity"] } };
    await actor._preUpdate(changes, { echoesLucidityMigration: true }, gm);
    expect(changes.system.lucidity).toEqual({ value: 14, max: 12 });
  });

  it("preserva NPC e máximo manual coincidente com a nova curva", async () => {
    const system = { level: 9, attributes: { spirit: 5 }, lucidity: { value: 7, max: 12 } };
    expect(lucidityMigrationPatch(createActor("npc", system))).toBeNull();
    const actor = createActor("character", system);
    expect(lucidityMigrationPatch(actor)).toEqual({ _id: actor.id, "flags.echoes.lucidityManual": true });
    actor._source.flags = { echoes: { lucidityManual: true } };
    const changes = { system: { level: 7 } };
    await actor._preUpdate(changes, {}, gm);
    expect(changes.system.lucidity).toBeUndefined();
  });

  it("preserva bônus, máximo manual e saldo ao recalcular", async () => {
    expect(calculateMaxLucidity({ level: 10, espirito: 5, bonusDons: 2 })).toMatchObject({ baseAuto: 12, max: 14 });
    expect(calculateMaxLucidity({ level: 7, espirito: 5, gmOverrideMax: 20 })).toMatchObject({ baseAuto: 11, max: 20, hasOverride: true });

    // PC novo sem system.lucidity inicializa cheio com o máximo natural
    const freshPc = createActor("character", {});
    await freshPc._preCreate({
      type: "character",
      img: "actor.webp",
      prototypeToken: { actorLink: true },
      system: { level: 7, attributes: { physical: 2, spirit: 5 } }
    }, {}, player);
    expect(freshPc.updateSource).toHaveBeenCalledWith(expect.objectContaining({
      "system.lucidity": { value: 11, max: 11 }
    }));

    // PC sem system.lucidity configurado resolve para o máximo natural; NPC preserva null até configuração GM
    const legacyPcSystem = { schemaVersion: 6, level: 4, attributes: { physical: 2, spirit: 2 }, lucidity: null };
    expect(resolveActorLucidity(legacyPcSystem, { type: "character" })).toEqual({ value: 6, max: 6 });
    expect(calculateCharacterDerived(legacyPcSystem).lucidity).toEqual({ baseAuto: 6, value: 6, max: 6 });
    expect(resolveActorLucidity({ lucidity: null }, { type: "npc" })).toBeNull();

    // Alterar Nível preserva reserva atual sem restaurar automaticamente
    const pcLevelUp = createActor("character", { level: 4, attributes: { spirit: 4 }, lucidity: { value: 5, max: 8 } });
    const levelUpPatch = { system: { level: 5 } };
    await pcLevelUp._preUpdate(levelUpPatch, {}, gm);
    expect(levelUpPatch.system.lucidity).toEqual({ value: 5, max: 9 });

    // Alterar Espírito (subindo) preserva reserva atual; reduzir Espírito ajusta apenas o excesso
    const pcSpiritUp = createActor("character", { level: 5, attributes: { spirit: 3 }, lucidity: { value: 4, max: 8 } });
    const spiritUpPatch = { system: { attributes: { spirit: 5 } } };
    await pcSpiritUp._preUpdate(spiritUpPatch, {}, gm);
    expect(spiritUpPatch.system.lucidity).toEqual({ value: 4, max: 10 });

    const pcDrop = createActor("character", { level: 6, attributes: { spirit: 4 }, lucidity: { value: 9, max: 9 } });
    const dropPatch = { system: { attributes: { spirit: 1 } } };
    await pcDrop._preUpdate(dropPatch, {}, gm);
    expect(dropPatch.system.lucidity).toEqual({ value: 6, max: 6 });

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
