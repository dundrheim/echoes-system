import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEffectInstance } from "../../module/services/effects-catalog.mjs";
import { evaluateExtraAttackAvailability, resolveActorExtraAttackCapability } from "../../module/services/modifiers.mjs";
import {
  consumeCombatResource,
  getTotalTurnExecutions,
  handleCombatTurnStart,
  resetTurnResources
} from "../../module/services/tactics.mjs";
import { rollWeaponAttack } from "../../module/services/combat.mjs";

function makeCollection(entries = []) {
  const map = new Map(entries);
  map[Symbol.iterator] = () => map.values();
  return map;
}

function makeActor({ id = "pc-1", level = 10, items = [] } = {}) {
  const itemCol = makeCollection(items.map((it) => [it.id, it]));
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name: `Agente ${id}`,
    img: "icons/svg/mystery-man.svg",
    type: "character",
    isOwner: true,
    items: itemCol,
    system: {
      level,
      attributes: { physical: 3, reflexes: 3, intellect: 2, presence: 1, spirit: 2 },
      skills: { melee: 3, ranged: 3, channeling: 2 },
      guard: { high: true },
      hp: { base: 6, value: 6, max: 6 },
      determination: { value: 3, max: 3 },
      combatResources: {
        mainTotal: 1,
        mainUsed: 0,
        mainActionUsed: false,
        movementUsed: false,
        reactionUsed: false,
        extraActionsTotal: 0,
        extraActionsUsed: 0,
        extraAttackUsedThisTurn: false
      }
    },
    update: vi.fn(async (patch) => {
      for (const [k, v] of Object.entries(patch)) {
        const parts = k.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
    })
  };
  return actor;
}

function makeWeapon({ id = "wpn-1", usesAmmo = false, current = 1, max = 1 } = {}) {
  return {
    id,
    name: "Pistola",
    type: "weapon",
    img: "icons/svg/sword.svg",
    system: {
      category: "firearm",
      firearmSize: "short",
      range: "short",
      attributeId: "reflexes",
      skillId: "ranged",
      damageFormula: "2d6",
      flatDamageBonus: 0,
      damageType: "physical",
      attackBonus: 0,
      lethality: 5,
      usesAttributeInDamage: false,
      ammo: usesAmmo
        ? { usesAmmo: true, category: "pistol", current, max, loadedSnapshot: { name: "9mm", specialType: "conventional" } }
        : { usesAmmo: false }
    },
    update: vi.fn(async function (patch) {
      for (const [k, v] of Object.entries(patch)) {
        const parts = k.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
    })
  };
}

function makeExtraAttackItems(giftId = "g-1", manId = "m-1", active = true) {
  return [
    { id: giftId, type: "gift", name: "Velocidade", system: { active: true } },
    {
      id: manId,
      type: "manifestation",
      name: "Golpe Rápido",
      system: {
        giftId,
        active,
        effectInstances: [createEffectInstance("extraAttack", { config: { intensity: "minor" } })]
      }
    }
  ];
}

function makeCombatant(id, actor) {
  const flags = {};
  return {
    id,
    name: actor.name,
    actorId: actor.id,
    tokenId: null,
    token: { id: null, actorLink: true },
    actor,
    getFlag: vi.fn((scope, key) => (scope === "echoes" ? flags[key] : undefined)),
    setFlag: vi.fn(async (scope, key, val) => {
      if (scope === "echoes") flags[key] = val;
    })
  };
}

function installMocks(activeCombat = null) {
  const gm = { id: "gm-1", isGM: true };
  globalThis.game = {
    user: gm,
    users: { activeGM: gm, get: (id) => (id === "gm-1" ? gm : null) },
    combats: activeCombat
      ? { viewed: activeCombat, active: activeCombat, get: () => activeCombat, [Symbol.iterator]: () => [activeCombat][Symbol.iterator]() }
      : { viewed: null, active: null, get: () => null, [Symbol.iterator]: () => [][Symbol.iterator]() },
    combat: activeCombat,
    i18n: { localize: (k) => k, format: (k) => k, has: () => true },
    settings: { get: () => "publicroll" }
  };
  globalThis.ui = { notifications: { warn: vi.fn(), info: vi.fn() } };
  globalThis.CONFIG = { ChatMessage: { modes: { PUBLIC: "publicroll" } } };
  globalThis.foundry = {
    utils: { escapeHTML: (s) => String(s ?? "") },
    dice: {
      Roll: class MockRoll {
        constructor(formula) {
          this.formula = formula;
          this.total = 12;
          this.dice = [{ results: [{ active: true, result: 6 }, { active: true, result: 6 }] }];
        }
        async evaluate() { return this; }
        toJSON() { return { formula: this.formula, total: this.total }; }
      }
    },
    applications: { handlebars: { renderTemplate: vi.fn(async () => "<div>card</div>") } },
    documents: {
      ChatMessage: class MockChatMessage {
        constructor(d = {}) { Object.assign(this, d); }
        applyMode() {}
        static getSpeaker() { return {}; }
        static create = vi.fn(async (d) => ({ id: "msg-1", ...d }));
      }
    }
  };
}

describe("Echoes 3.1.2 — M3: Ataque Adicional por Agente (X01–X10)", () => {
  beforeEach(() => {
    installMocks();
  });

  it("X01/X04/X05: L1/L5/L10 atingem máximos 2/3/4 com -2 só no adicional; ataque convencional (mesmo erro) habilita e encadeamento bloqueia", async () => {
    for (const [level, expectedMax] of [[1, 2], [5, 3], [10, 4]]) {
      const weapon = makeWeapon();
      const actor = makeActor({ id: `pc-l${level}`, level, items: [weapon, ...makeExtraAttackItems()] });
      const combatant = makeCombatant(`c-l${level}`, actor);
      const combat = {
        id: `comb-${level}`,
        round: 1,
        started: true,
        combatant,
        combatants: makeCollection([[combatant.id, combatant]])
      };
      installMocks(combat);
      await handleCombatTurnStart(combat, combatant);

      // X03: Sem ataque convencional anterior -> adicional bloqueado
      const premature = await rollWeaponAttack(actor, weapon, { targetRange: "short", extraAttack: true });
      expect(premature).toBeNull();

      // Executa todas as Principais naturais
      const mainCount = level <= 4 ? 1 : level <= 9 ? 2 : 3;
      for (let i = 0; i < mainCount; i++) {
        const res = await rollWeaponAttack(actor, weapon, { targetRange: "short" });
        expect(res).not.toBeNull();
        expect(res.extraAttackPenalty).toBe(0);
      }

      // Adicional após ataque convencional confirmado -> permitido com -2
      const eaRes = await rollWeaponAttack(actor, weapon, { targetRange: "short", extraAttack: true });
      expect(eaRes).not.toBeNull();
      expect(eaRes.extraAttackApplied).toBe(true);
      expect(eaRes.extraAttackPenalty).toBe(-2);

      // X05: Segundo adicional bloqueado
      const chained = await rollWeaponAttack(actor, weapon, { targetRange: "short", extraAttack: true });
      expect(chained).toBeNull();

      const finalState = combatant.getFlag("echoes", "resources");
      expect(getTotalTurnExecutions(finalState)).toBe(expectedMax);
    }
  });

  it("X02/X09: duas fontes ativas compartilham 1 adicional por turno e desativar/reativar não renova limite", async () => {
    const weapon = makeWeapon();
    const items = [
      weapon,
      ...makeExtraAttackItems("g-1", "m-1", true),
      ...makeExtraAttackItems("g-2", "m-2", true)
    ];
    const actor = makeActor({ id: "pc-dual", level: 5, items });
    const combatant = makeCombatant("c-dual", actor);
    const combat = { id: "comb-dual", round: 1, started: true, combatant, combatants: makeCollection([[combatant.id, combatant]]) };
    installMocks(combat);
    await handleCombatTurnStart(combat, combatant);

    const mainRes = await rollWeaponAttack(actor, weapon, { targetRange: "short" });
    expect(mainRes).not.toBeNull();

    const ea1 = await rollWeaponAttack(actor, weapon, { targetRange: "short", extraAttack: true });
    expect(ea1).not.toBeNull();

    // Tentar usar segunda fonte ou após reativar -> continua bloqueado no turno
    const man2 = actor.items.get("m-2");
    man2.system.active = false;
    man2.system.active = true;
    const ea2 = await rollWeaponAttack(actor, weapon, { targetRange: "short", extraAttack: true });
    expect(ea2).toBeNull();
  });

  it("X07: teto de 4 execuções bloqueia 5ª ação equivalente sem impedir Movimento nem Reação legítimos", () => {
    const cap = resolveActorExtraAttackCapability(makeExtraAttackItems());
    const atCap = {
      ...resetTurnResources({ level: 10, extraActionsTotal: 1 }),
      mainUsed: 3,
      extraActionsUsed: 0,
      eligibleAttackId: "wpn-1",
      extraAttackUsedThisTurn: true
    };
    expect(getTotalTurnExecutions(atCap)).toBe(4);

    // 5ª ação equivalente (via concessão extra de Dom) bloqueada pelo teto
    const fifthAction = consumeCombatResource(atCap, "action");
    expect(fifthAction.allowed).toBe(false);
    expect(fifthAction.reason).toBe("turnExecutionCapReached");

    // 5º ataque via Ataque Adicional também bloqueado
    const fifthEa = evaluateExtraAttackAvailability({ capability: cap, state: atCap });
    expect(fifthEa.available).toBe(false);

    // Movimento e Reação legítimos não são bloqueados pelo teto de 4
    expect(consumeCombatResource(atCap, "movement").allowed).toBe(true);
    expect(consumeCombatResource(atCap, "reaction").allowed).toBe(true);
  });

  it("X08: adicional com CAP 1 consome 1 carga na confirmação", async () => {
    const weapon = makeWeapon({ usesAmmo: true, current: 1, max: 1 });
    const actor = makeActor({ id: "pc-cap", level: 5, items: [weapon, ...makeExtraAttackItems()] });
    const combatant = makeCombatant("c-cap", actor);
    const combat = { id: "comb-cap", round: 1, started: true, combatant, combatants: makeCollection([[combatant.id, combatant]]) };
    installMocks(combat);
    await handleCombatTurnStart(combat, combatant);

    // Habilita turno com ataque desarmado/outro e dispara arma CAP 1 como adicional
    await combatant.setFlag("echoes", "resources", {
      ...combatant.getFlag("echoes", "resources"),
      eligibleAttackId: "unarmed"
    });
    const eaRes = await rollWeaponAttack(actor, weapon, { targetRange: "short", extraAttack: true });
    expect(eaRes).not.toBeNull();
    expect(weapon.system.ammo.current).toBe(0);
    expect(eaRes.ammoConsumed.spent).toBe(true);
  });
});
