import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveWeaponAttackMode } from "../../module/services/attack-modes.mjs";
import {
  assignTargetToAttackCard,
  rerollMissedAttackWithDetermination,
  rollAttackCardDamageInPlace,
  rollWeaponAttack
} from "../../module/services/combat.mjs";
import { buildSupernaturalAttackWeapon } from "../../module/services/gifts.mjs";

function createWeapon() {
  return {
    id: "weapon-1",
    name: "Lâmina de Eco",
    type: "weapon",
    system: {
      category: "melee",
      damageType: "physical",
      damageFormula: "2d6",
      flatDamageBonus: 3,
      attributeId: "physical",
      skillId: "melee",
      range: "immediate",
      lethality: 4,
      attackModes: [
        {
          id: "blade",
          label: "Lâmina",
          damageTags: ["CO", "CO"],
          properties: ["silver"],
          optionalDamageTags: ["IG"],
          optionalProperties: ["consecrated"]
        },
        {
          id: "echo",
          label: "Projeção de Eco",
          damageType: "mental",
          damageTags: ["EC"],
          damageFormula: "2d8",
          flatDamageBonus: 0,
          lethality: 2,
          range: "medium",
          attributeId: "spirit",
          skillId: "channeling"
        }
      ]
    }
  };
}

function stubFoundry() {
  const formulas = [];
  vi.stubGlobal("game", {
    user: { id: "gm", isGM: true },
    i18n: { localize: (key) => key, format: (key) => key },
    settings: { get: () => "public" }
  });
  vi.stubGlobal("ui", { notifications: { warn: vi.fn() } });
  vi.stubGlobal("foundry", {
    utils: { deepClone: structuredClone },
    applications: { handlebars: { renderTemplate: vi.fn(async () => "") } },
    documents: { ChatMessage: class {
      static getSpeaker() { return {}; }
      static async create(data) { return data; }
    } },
    dice: { Roll: class {
      static validate(formula) { return /^\d+d\d+$/.test(formula); }
      constructor(formula) {
        formulas.push(formula);
        this.total = formula.startsWith("2d10") ? 17 : 16;
        const faces = formula.startsWith("2d10") ? [7, 8] : [8, 8];
        this.dice = [{ results: faces.map((result) => ({ result, active: true })) }];
      }
      async evaluate() { return this; }
    } }
  });
  return formulas;
}

function createActor() {
  return {
    id: "pc",
    uuid: "Actor.pc",
    type: "character",
    name: "Agente",
    isOwner: true,
    items: new Map(),
    system: { attributes: { physical: 3, spirit: 1 }, skills: { melee: 5, channeling: 1 } },
    update: vi.fn()
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("B1.1 — classificação e modos de ataque", () => {
  it("combina tags da arma sem importar atributos ou privilégios de outros perfis", async () => {
    const formulas = stubFoundry();
    const weapon = createWeapon();
    const { message } = await rollWeaponAttack(createActor(), weapon, {
      attackSelection: { damageTags: ["CO", "EC", "IG"] }
    });
    expect(formulas).toEqual(["2d10 + 3 + 5"]);
    expect(message.flags.echoes.attackCard).toMatchObject({
      damageType: "physical", weaponDamageFormula: "2d6", effectiveLethality: 4,
      attackMode: { damageTags: ["CO", "EC", "IG"], properties: [] }
    });
  });

  it("revalida tags livres e rejeita seleção vazia ou retirada da fonte", () => {
    const weapon = createWeapon();
    const selection = { damageTags: ["EC"] };
    expect(resolveWeaponAttackMode(weapon, selection).snapshot.damageTags).toEqual(["EC"]);
    weapon.system.attackModes.pop();
    expect(resolveWeaponAttackMode(weapon, selection)).toBeNull();
    expect(resolveWeaponAttackMode(weapon, { damageTags: [] })).toBeNull();
    expect(resolveWeaponAttackMode(weapon, { damageTags: ["IG"] }).snapshot.properties).toEqual(["silver"]);
  });

  it("deduplica tags e mantém propriedades intrínsecas ao selecionar as opcionais", () => {
    const weapon = createWeapon();
    const resolved = resolveWeaponAttackMode(weapon, {
      modeId: "blade",
      optionalDamageTags: ["IG", "IG"],
      optionalProperties: ["consecrated"],
      damageType: "mental"
    });
    expect(resolved.snapshot).toEqual({
      id: "blade", label: "Lâmina", damageTags: ["CO", "IG"], properties: ["silver", "consecrated"]
    });
    expect(resolved.weapon.system.damageType).toBe("physical");
    expect(resolveWeaponAttackMode(weapon).snapshot).toMatchObject({ damageTags: ["CO"], properties: ["silver"] });
    expect(weapon.system.attackModes[0].damageTags).toEqual(["CO", "CO"]);
  });

  it("rejeita modo desconhecido, tipos e propriedades alheios à escolha e IDs ambíguos", () => {
    const weapon = createWeapon();
    expect(resolveWeaponAttackMode(weapon, { modeId: "other" })).toBeNull();
    expect(resolveWeaponAttackMode(weapon, { modeId: "echo", optionalDamageTags: ["IG"] })).toBeNull();
    expect(resolveWeaponAttackMode(weapon, { modeId: "blade", optionalProperties: ["antimagic"] })).toBeNull();
    weapon.system.attackModes[1].id = "blade";
    expect(resolveWeaponAttackMode(weapon)).toBeNull();
  });

  it("preserva o ataque legado neutro e exige pelo menos uma tag em modo classificado", () => {
    const weapon = createWeapon();
    const [blade] = weapon.system.attackModes;
    weapon.system.attackModes = null;
    expect(resolveWeaponAttackMode(weapon)).toEqual({ weapon, snapshot: null });
    expect(resolveWeaponAttackMode(weapon, { optionalDamageTags: ["CT"] })).toBeNull();
    weapon.system.attackModes = [];
    expect(resolveWeaponAttackMode(weapon)).toBeNull();
    weapon.system.attackModes = [{ ...blade, damageTags: [] }];
    expect(resolveWeaponAttackMode(weapon)).toBeNull();
    expect(resolveWeaponAttackMode(weapon, { optionalDamageTags: ["IG"] }).snapshot.damageTags).toEqual(["IG"]);
  });

  it("inicializa armas em branco e preserva o marcador de classificação em atualizações", async () => {
    stubFoundry();
    foundry.documents.Item = class {
      async _preCreate() {}
      async _preUpdate() {}
    };
    const { EchoesItem } = await import("../../module/documents/echoes-item.mjs");
    const item = new EchoesItem();
    item.type = "weapon";
    item.system = { attackModes: [] };
    item.updateSource = vi.fn();
    await item._preCreate({ type: "weapon" });
    expect(item.updateSource).toHaveBeenCalledWith({ "system.attackModes": [] });
    item.updateSource.mockClear();
    await item._preCreate({ type: "weapon", img: "bastao.svg", system: { presetId: "tacticalBaton" } });
    expect(item.updateSource).not.toHaveBeenCalled();
    expect(await item._preUpdate({ system: { attackModes: null } })).toBe(false);
    expect(await item._preUpdate({ system: { "-=attackModes": null } })).toBe(false);
    expect(await item._preUpdate({ system: { attackModes: createWeapon().system.attackModes } })).toBeUndefined();
  });

  it("bloqueia naturezas removidas e valores inválidos de modo sem reclassificar a fonte", () => {
    const weapon = createWeapon();
    weapon.system.attackModes[1].damageType = "hybrid";
    expect(resolveWeaponAttackMode(weapon, { modeId: "echo" })).toBeNull();
    expect(weapon.system.attackModes[1].damageType).toBe("hybrid");
    weapon.system.attackModes[1].damageType = "mental";
    weapon.system.attackModes[1].lethality = -1;
    expect(resolveWeaponAttackMode(weapon, { modeId: "echo" })).toBeNull();
    const virtual = buildSupernaturalAttackWeapon({ id: "m1", system: {} }, { config: { damageType: "hybrid" } });
    expect(virtual.system.damageType).toBe("hybrid");
    expect(resolveWeaponAttackMode(virtual)).toBeNull();
  });

  it("usa uma DEF, um LR e um único dano no fluxo normal do modo Mental", async () => {
    const formulas = stubFoundry();
    const actor = createActor();
    const weapon = createWeapon();
    const targetActor = {
      id: "npc",
      uuid: "Actor.npc",
      name: "Alvo",
      type: "npc",
      ownership: { default: 2 },
      system: {
        defenses: { physical: 15, mental: 17 },
        thresholds: { physical: { lr: 12 }, mental: { lr: 16 } },
        hp: { base: 4, value: 4 },
        guard: { high: true }
      }
    };
    const result = await rollWeaponAttack(actor, weapon, { targetActor, attackSelection: { modeId: "echo" } });
    expect(formulas).toEqual(["2d10 + 1 + 1", "2d8"]);
    expect(result.message.flags.echoes.attackCard).toMatchObject({
      damageType: "mental",
      hitInfo: { hit: true, shifts: 0, targetDefense: 17 },
      targetThresholdsInfo: { lr: 16 },
      weaponDamageFormula: "2d8",
      effectiveLethality: 2,
      attackMode: { id: "echo", damageTags: ["EC"] }
    });
  });

  it("grava a escolha no ataque sem alvo e no snapshot sem depender de alterações futuras da arma", async () => {
    const formulas = stubFoundry();
    const weapon = createWeapon();
    const { message } = await rollWeaponAttack(createActor(), weapon, {
      attackSelection: { modeId: "blade", optionalDamageTags: ["IG"], optionalProperties: ["consecrated"] }
    });
    weapon.system.attackModes[0].damageTags = ["CT"];
    expect(formulas).toEqual(["2d10 + 3 + 5"]);
    const { attackCard, untargetedAttackSnapshot } = message.flags.echoes;
    expect(attackCard.attackMode).toEqual(untargetedAttackSnapshot.attackMode);
    expect(untargetedAttackSnapshot.attackMode).toMatchObject({
      id: "blade", damageTags: ["CO", "IG"], properties: ["silver", "consecrated"]
    });
    expect(untargetedAttackSnapshot.damageType).toBe("physical");
  });

  it("bloqueia modo removido, documento de outro ator e fórmula inválida antes de rolar ou gastar", async () => {
    const formulas = stubFoundry();
    const actor = createActor();
    const weapon = { ...createWeapon(), actor };
    const current = createWeapon();
    current.system.attackModes.pop();
    current.system.attackModes[0].damageFormula = "fórmula inválida";
    actor.items.set(weapon.id, current);
    expect(await rollWeaponAttack(actor, weapon, { attackSelection: { modeId: "echo" } })).toBeNull();
    expect(await rollWeaponAttack(actor, weapon, { useTacticalAdvantage: true })).toBeNull();
    expect(await rollWeaponAttack({ ...actor, uuid: "Actor.outro" }, weapon)).toBeNull();
    expect(actor.update).not.toHaveBeenCalled();
    expect(formulas).toEqual([]);
  });

  it("preserva card histórico de natureza removida e bloqueia novas operações", async () => {
    const formulas = stubFoundry();
    const message = {
      id: "historico",
      flags: { echoes: { cardType: "attack", attackCard: { damageType: "hybrid" } } },
      update: vi.fn()
    };
    const saved = structuredClone(message.flags);
    expect(await rollAttackCardDamageInPlace(message)).toBeNull();
    expect(await assignTargetToAttackCard(message, { targetActor: {} })).toBeNull();
    expect(await rerollMissedAttackWithDetermination(message)).toBeNull();
    expect(message.flags).toEqual(saved);
    expect(message.update).not.toHaveBeenCalled();
    expect(formulas).toEqual([]);
  });
});
