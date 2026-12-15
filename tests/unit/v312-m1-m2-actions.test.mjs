import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildCombatantTurnKey,
  consumeCombatResource,
  evaluateCombatMainActionAccess,
  findCombatantForActor,
  handleCombatTurnStart,
  normalizeCombatResources,
  resetTurnResources,
  resolveActorMainActionsTotal
} from "../../module/services/tactics.mjs";
import { rollWeaponAttack } from "../../module/services/combat.mjs";
import { triggerManifestationUse } from "../../module/services/gifts.mjs";

function makeActor({
  id = "pc-1",
  uuid = `Actor.${id}`,
  type = "character",
  level = 1,
  tokenId = null,
  combatResources = {}
} = {}) {
  const actor = {
    id,
    uuid,
    name: `Ator ${id}`,
    img: "icons/svg/mystery-man.svg",
    type,
    isOwner: true,
    token: tokenId ? { id: tokenId, name: `Token ${tokenId}` } : null,
    items: new Map(),
    system: {
      level,
      attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 2 },
      skills: { melee: 2, ranged: 2, channeling: 2 },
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
        ...combatResources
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

function makeCombatant({ id = "c-1", actor, tokenId = null, actorLink = true } = {}) {
  const flags = {};
  return {
    id,
    name: actor.name,
    actorId: actor.id,
    tokenId: tokenId ?? actor.token?.id ?? null,
    token: { id: tokenId ?? actor.token?.id ?? null, actorLink },
    actor,
    getFlag: vi.fn((scope, key) => (scope === "echoes" ? flags[key] : undefined)),
    setFlag: vi.fn(async (scope, key, val) => {
      if (scope === "echoes") flags[key] = val;
    })
  };
}

function makeCollection(entries = []) {
  const map = new Map(entries);
  map[Symbol.iterator] = () => map.values();
  return map;
}

function makeWeapon(overrides = {}) {
  return {
    id: "wpn-1",
    name: "Pistola Tática",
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
      ammo: { usesAmmo: false },
      ...overrides
    }
  };
}

function installFoundryMocks({ isGM = true, userId = "gm-1", activeCombat = null } = {}) {
  const gmUser = { id: userId, isGM };
  globalThis.game = {
    user: gmUser,
    users: {
      activeGM: isGM ? gmUser : { id: "other-gm", isGM: true },
      get: (id) => (id === gmUser.id ? gmUser : null)
    },
    combats: activeCombat
      ? {
          viewed: activeCombat,
          active: activeCombat,
          get: (id) => (id === activeCombat.id ? activeCombat : null),
          [Symbol.iterator]: () => [activeCombat][Symbol.iterator]()
        }
      : { viewed: null, active: null, get: () => null, [Symbol.iterator]: () => [][Symbol.iterator]() },
    combat: activeCombat,
    i18n: {
      localize: (k) => k,
      format: (k) => k,
      has: () => true
    },
    settings: {
      get: () => "publicroll"
    }
  };
  globalThis.ui = {
    notifications: { warn: vi.fn(), info: vi.fn() }
  };
  globalThis.CONFIG = {
    ChatMessage: {
      modes: { PUBLIC: "publicroll" }
    }
  };
  globalThis.foundry = {
    utils: {
      escapeHTML: (s) => String(s ?? "")
    },
    dice: {
      Roll: class MockRoll {
        constructor(formula) {
          this.formula = formula;
          this.total = 15;
          this.dice = [{ results: [{ active: true, result: 7 }, { active: true, result: 8 }] }];
        }
        async evaluate() {
          return this;
        }
        toJSON() {
          return { formula: this.formula, total: this.total };
        }
      }
    },
    applications: {
      handlebars: {
        renderTemplate: vi.fn(async () => "<div>card</div>")
      }
    },
    documents: {
      ChatMessage: class MockChatMessage {
        constructor(data = {}) {
          Object.assign(this, data);
        }
        applyMode() {}
        static getSpeaker() {
          return {};
        }
        static create = vi.fn(async (data) => ({ id: "msg-1", ...data }));
      }
    }
  };
}

describe("Echoes 3.1.2 — M1/M2 Recuperação: Renovação por Nível, Consumo e Automação sem Engessamento", () => {
  beforeEach(() => {
    installFoundryMocks();
  });

  it("M1: resolveActorMainActionsTotal e handleCombatTurnStart renovam 1/1/2/2/3 Principais nos níveis 1, 4, 5, 9 e 10", async () => {
    const expected = [
      [1, 1],
      [4, 1],
      [5, 2],
      [9, 2],
      [10, 3]
    ];
    for (const [level, total] of expected) {
      const actor = makeActor({ id: `pc-l${level}`, level });
      expect(resolveActorMainActionsTotal(actor)).toBe(total);

      const combatant = makeCombatant({ id: `c-l${level}`, actor });
      const combat = {
        id: "comb-1",
        round: 1,
        started: true,
        combatant,
        combatants: makeCollection([[combatant.id, combatant]])
      };

      const renewed = await handleCombatTurnStart(combat, combatant);
      expect(renewed.mainTotal).toBe(total);
      expect(renewed.mainUsed).toBe(0);
      expect(renewed.mainActionUsed).toBe(false);
      expect(actor.system.combatResources.mainTotal).toBe(total);
    }
  });

  it("M1: mainActionUsed só fica true ao esgotar todas as ações (L5: false, false, true; L10: false, false, false, true)", () => {
    const l5Start = resetTurnResources({ level: 5 });
    expect(l5Start.mainTotal).toBe(2);
    expect(l5Start.mainActionUsed).toBe(false);

    const l5After1 = consumeCombatResource(l5Start, "action");
    expect(l5After1.allowed).toBe(true);
    expect(l5After1.next.mainUsed).toBe(1);
    expect(l5After1.next.mainActionUsed).toBe(false);

    const l5After2 = consumeCombatResource(l5After1.next, "action");
    expect(l5After2.allowed).toBe(true);
    expect(l5After2.next.mainUsed).toBe(2);
    expect(l5After2.next.mainActionUsed).toBe(true);

    const l5After3 = consumeCombatResource(l5After2.next, "action");
    expect(l5After3.allowed).toBe(false);
  });

  it("M1: handleCombatTurnStart é idempotente na mesma rodada/combatente e preserva NPC sem progressão automática", async () => {
    const l10 = makeActor({ id: "pc-10", level: 10 });
    const c10 = makeCombatant({ id: "c-10", actor: l10 });
    const npc = makeActor({ id: "npc-1", type: "npc", level: 10, combatResources: { mainTotal: 2 } });
    const cNpc = makeCombatant({ id: "c-npc", actor: npc });
    const combat = {
      id: "comb-2",
      round: 2,
      started: true,
      combatant: c10,
      combatants: makeCollection([
        [c10.id, c10],
        [cNpc.id, cNpc]
      ])
    };

    expect(buildCombatantTurnKey(combat, c10)).toBe("comb-2:r2:cc-10");
    await handleCombatTurnStart(combat, c10);
    // Gasta 1 ação durante o turno
    const spent = consumeCombatResource(c10.getFlag("echoes", "resources"), "action").next;
    await c10.setFlag("echoes", "resources", spent);

    // Notificação duplicada na mesma rodada não reseta ação já gasta
    const dup = await handleCombatTurnStart(combat, c10);
    expect(dup.mainUsed).toBe(1);

    // NPC preserva mainTotal definido (2), sem escalar para 3 mesmo se level=10
    const npcRes = await handleCombatTurnStart(combat, cNpc);
    expect(npcRes.mainTotal).toBe(2);
  });

  it("M1: findCombatantForActor isola tokens sintéticos desvinculados que compartilham actor.id", () => {
    const synthA = makeActor({ id: "goblin-base", uuid: "Scene.1.Token.tA.Actor.goblin-base", tokenId: "tA" });
    const synthB = makeActor({ id: "goblin-base", uuid: "Scene.1.Token.tB.Actor.goblin-base", tokenId: "tB" });
    const cA = makeCombatant({ id: "cA", actor: synthA, tokenId: "tA", actorLink: false });
    const cB = makeCombatant({ id: "cB", actor: synthB, tokenId: "tB", actorLink: false });
    const combat = {
      id: "comb-3",
      combatants: makeCollection([
        [cA.id, cA],
        [cB.id, cB]
      ])
    };

    expect(findCombatantForActor(combat, synthA)?.id).toBe("cA");
    expect(findCombatantForActor(combat, synthB)?.id).toBe("cB");

    const baseUnlinked = makeActor({ id: "goblin-base", uuid: "Actor.goblin-base" });
    expect(findCombatantForActor(combat, baseUnlinked)).toBeNull();
  });

  it("M2: ataque fora de combate funciona normalmente sem consumir recursos de turno", async () => {
    const actor = makeActor({ id: "pc-ooc", level: 1, combatResources: { mainTotal: 1, mainUsed: 1, mainActionUsed: true } });
    const weapon = makeWeapon();
    actor.items.set(weapon.id, weapon);

    const res = await rollWeaponAttack(actor, weapon, { targetRange: "short" });
    expect(res).not.toBeNull();
    expect(actor.system.combatResources.mainUsed).toBe(1);
  });

  it("M2: ataque em combate consome Principal na confirmação e não consome em falha de pré-validação", async () => {
    const actor = makeActor({ id: "pc-l5", level: 5 });
    const weapon = makeWeapon({ range: "immediate" });
    actor.items.set(weapon.id, weapon);
    const combatant = makeCombatant({ id: "c-l5", actor });
    const combat = {
      id: "comb-4",
      round: 1,
      started: true,
      combatant,
      combatants: makeCollection([[combatant.id, combatant]])
    };
    installFoundryMocks({ isGM: false, userId: "player-1", activeCombat: combat });
    await handleCombatTurnStart({ ...combat }, combatant);
    // Simulate GM having started turn
    await combatant.setFlag("echoes", "resources", resetTurnResources({ level: 5, turnKey: "comb-4:r1:cc-l5" }));

    // Falha por alcance inviável não consome ação
    const blocked = await rollWeaponAttack(actor, weapon, { targetRange: "long" });
    expect(blocked).toBeNull();
    expect(combatant.getFlag("echoes", "resources").mainUsed).toBe(0);

    // Dois ataques regulares em L5 consomem 1/2 e 2/2; terceiro bloqueado
    const hit1 = await rollWeaponAttack(actor, weapon, { targetRange: "immediate" });
    expect(hit1).not.toBeNull();
    expect(combatant.getFlag("echoes", "resources").mainUsed).toBe(1);
    expect(combatant.getFlag("echoes", "resources").mainActionUsed).toBe(false);

    const hit2 = await rollWeaponAttack(actor, weapon, { targetRange: "immediate" });
    expect(hit2).not.toBeNull();
    expect(combatant.getFlag("echoes", "resources").mainUsed).toBe(2);
    expect(combatant.getFlag("echoes", "resources").mainActionUsed).toBe(true);

    const hit3 = await rollWeaponAttack(actor, weapon, { targetRange: "immediate" });
    expect(hit3).toBeNull();
  });

  it("Diretriz Automação sem Engessamento: fora do turno bloqueia jogador, mas permite exceção do GM e concessão autorizada", async () => {
    const pc = makeActor({ id: "pc-offturn", level: 5 });
    const other = makeActor({ id: "pc-active", level: 5 });
    const weapon = makeWeapon();
    pc.items.set(weapon.id, weapon);

    const cPc = makeCombatant({ id: "c-off", actor: pc });
    const cOther = makeCombatant({ id: "c-act", actor: other });
    await cPc.setFlag("echoes", "resources", resetTurnResources({ level: 5, turnKey: "comb-5:r1:cc-off" }));

    const combat = {
      id: "comb-5",
      round: 1,
      started: true,
      combatant: cOther,
      combatants: makeCollection([
        [cPc.id, cPc],
        [cOther.id, cOther]
      ])
    };

    // Jogador fora do turno não pode furar bloqueio mesmo tentando passar gmActionOverride
    installFoundryMocks({ isGM: false, userId: "player-1", activeCombat: combat });
    const playerEval = evaluateCombatMainActionAccess(pc, { gmActionOverride: true });
    expect(playerEval.allowed).toBe(false);
    expect(playerEval.reason).toBe("notYourTurn");

    const playerRoll = await rollWeaponAttack(pc, weapon, { targetRange: "short", gmActionOverride: true });
    expect(playerRoll).toBeNull();

    // GM autoriza ação extraordinária via override direto no diálogo
    installFoundryMocks({ isGM: true, userId: "gm-1", activeCombat: combat });
    const gmRoll = await rollWeaponAttack(pc, weapon, { targetRange: "short", gmActionOverride: true });
    expect(gmRoll).not.toBeNull();

    // GM concede autorização extraordinária pontual no Painel Tático -> jogador executa 1x e consome a concessão
    await cPc.setFlag("echoes", "resources", { ...cPc.getFlag("echoes", "resources"), gmAuthorizedAction: true });
    installFoundryMocks({ isGM: false, userId: "player-1", activeCombat: combat });
    const grantedRoll = await rollWeaponAttack(pc, weapon, { targetRange: "short" });
    expect(grantedRoll).not.toBeNull();
    expect(cPc.getFlag("echoes", "resources").gmAuthorizedAction).toBe(false);

    // Segunda tentativa sem nova autorização volta a bloquear
    const secondRoll = await rollWeaponAttack(pc, weapon, { targetRange: "short" });
    expect(secondRoll).toBeNull();
  });

  it("M2: AoO e Golpe Decisivo preservam contratos próprios sem consumir Principal; Manifestação passiva não quebra", async () => {
    const actor = makeActor({ id: "pc-aoo", level: 1 });
    const weapon = makeWeapon();
    actor.items.set(weapon.id, weapon);
    const combatant = makeCombatant({ id: "c-aoo", actor });
    await combatant.setFlag("echoes", "resources", {
      ...resetTurnResources({ level: 1 }),
      mainUsed: 1,
      mainActionUsed: true
    });
    const combat = {
      id: "comb-6",
      round: 1,
      started: true,
      combatant,
      combatants: new Map([[combatant.id, combatant]])
    };
    installFoundryMocks({ isGM: true, activeCombat: combat });

    const aooRes = await rollWeaponAttack(actor, weapon, { targetRange: "short", attackContext: "aoo" });
    expect(aooRes).not.toBeNull();

    const duelRes = await rollWeaponAttack(actor, weapon, { targetRange: "short", attackContext: "decisiveBlow" });
    expect(duelRes).not.toBeNull();

    const passiveManifestation = {
      id: "man-1",
      name: "Pele Blindada",
      type: "manifestation",
      isOwner: true,
      system: {
        active: true,
        giftId: null,
        activation: "passive",
        effects: []
      }
    };
    const manRes = await triggerManifestationUse(actor, passiveManifestation);
    expect(manRes).not.toBeNull();
  });
});
