import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { registerWeaponReloadQuery } from "../../module/services/ammunition.mjs";
import {
  registerGuardRestoreQuery,
  GUARD_RESTORE_QUERY_KEY
} from "../../module/services/consequences.mjs";
import {
  registerMentalHealthQueries,
  MANUAL_COLLAPSE_QUERY_KEY
} from "../../module/services/mental-health.mjs";
import { computeRegenerationTick } from "../../module/services/affinities.mjs";

const savedGlobals = {};

function stubGlobals(overrides) {
  for (const [k, v] of Object.entries(overrides)) {
    if (!(k in savedGlobals)) savedGlobals[k] = globalThis[k];
    globalThis[k] = v;
  }
}

function restoreGlobals() {
  for (const [k, v] of Object.entries(savedGlobals)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
    delete savedGlobals[k];
  }
}

describe("Onda 0 — Regressões de Segurança e Autoridade (ECH-01 a ECH-04)", () => {
  beforeEach(() => {
    stubGlobals({
      CONFIG: { queries: {} },
      ui: { notifications: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }
    });
  });

  afterEach(() => {
    restoreGlobals();
    vi.restoreAllMocks();
  });

  describe("ECH-01 — echoes.reloadWeapon bloqueia manifestedOptionId forjado por não-GM", () => {
    function makeActorAndWeapon() {
      const weapon = {
        id: "w1",
        uuid: "Actor.a1.Item.w1",
        type: "weapon",
        name: "Pistola",
        system: {
          weaponCategory: "firearm",
          ammo: {
            enabled: true,
            current: 0,
            cap: 6,
            caliber: "9mm",
            loadedSnapshot: null
          }
        },
        update: vi.fn(async (data) => {
          if (data["system.ammo.current"] !== undefined) {
            weapon.system.ammo.current = data["system.ammo.current"];
          }
        })
      };
      const itemsMap = new Map([[weapon.id, weapon]]);
      itemsMap[Symbol.iterator] = () => itemsMap.values();
      const actor = {
        id: "a1",
        uuid: "Actor.a1",
        type: "character",
        items: itemsMap,
        testUserPermission: (user, level) => level === "OWNER" && (user.id === "player1" || user.isGM)
      };
      return { actor, weapon };
    }

    it("rejeita jogador não-GM enviando manifestedOptionId inexistente mesmo rodando no cliente do GM", async () => {
      const { actor, weapon } = makeActorAndWeapon();
      const gmUser = { id: "gm1", isGM: true };
      const playerUser = { id: "player1", isGM: false };
      const usersMap = new Map([["gm1", gmUser], ["player1", playerUser]]);
      usersMap.activeGM = gmUser;

      stubGlobals({
        game: {
          user: gmUser,
          users: usersMap,
          combat: null,
          i18n: { has: () => false, localize: (k) => k }
        },
        fromUuid: vi.fn(async (uuid) => (uuid === actor.uuid ? actor : null))
      });

      registerWeaponReloadQuery();
      const handler = globalThis.CONFIG.queries["echoes.reloadWeapon"];
      const res = await handler(
        {
          actorUuid: actor.uuid,
          weaponId: weapon.id,
          manifestedOptionId: "forged-manifested-id",
          expected: { current: 0, loadedAt: null }
        },
        { user: playerUser }
      );

      expect(res.reloaded).toBe(false);
      expect(res.reason).toBe("noManifestedAmmo");
      expect(weapon.system.ammo.current).toBe(0);
      expect(weapon.update).not.toHaveBeenCalled();
    });
  });

  describe("ECH-02 — echoes.applyAttackGuardRestore ignora alvo forjado no payload", () => {
    it("rejeita card sem alvo em msgFlags mesmo quando payload traz targetActorUuid", async () => {
      const victim = {
        id: "victim1",
        uuid: "Actor.victim1",
        type: "character",
        system: { guard: { state: "open" } },
        testUserPermission: () => false,
        update: vi.fn()
      };
      const gmUser = { id: "gm1", isGM: true };
      const attackerUser = { id: "player1", isGM: false };
      const msg = {
        id: "msg1",
        author: attackerUser,
        flags: {
          echoes: {
            hit: false,
            attackCard: { hitInfo: { hit: false } }
          }
        }
      };

      stubGlobals({
        game: {
          user: gmUser,
          users: new Map([["gm1", gmUser], ["player1", attackerUser]]),
          messages: new Map([["msg1", msg]]),
          actors: new Map([["victim1", victim]])
        },
        fromUuid: vi.fn(async (uuid) => (uuid === victim.uuid ? victim : null))
      });

      registerGuardRestoreQuery();
      const handler = globalThis.CONFIG.queries[GUARD_RESTORE_QUERY_KEY];
      const res = await handler(
        { messageId: "msg1", targetActorUuid: victim.uuid },
        { user: attackerUser }
      );

      expect(res.ok).toBe(false);
      expect(res.reason).toBe("guardRestoreOnMissDisabled");
      expect(victim.update).not.toHaveBeenCalled();
    });

    it("rejeita autor do ataque tentando restaurar guarda de ator do qual não é OWNER", async () => {
      const target = {
        id: "target1",
        uuid: "Actor.target1",
        type: "character",
        system: { guard: { state: "open" } },
        testUserPermission: (user, level) => level === "OWNER" && user.id === "owner2",
        update: vi.fn()
      };
      const gmUser = { id: "gm1", isGM: true };
      const attackerUser = { id: "player1", isGM: false };
      const msg = {
        id: "msg2",
        author: attackerUser,
        flags: {
          echoes: {
            hit: false,
            targetActorId: "target1",
            attackCard: { hitInfo: { hit: false } }
          }
        }
      };

      stubGlobals({
        game: {
          user: gmUser,
          users: new Map([["gm1", gmUser], ["player1", attackerUser]]),
          messages: new Map([["msg2", msg]]),
          actors: new Map([["target1", target]])
        },
        fromUuid: vi.fn(async () => null)
      });

      registerGuardRestoreQuery();
      const handler = globalThis.CONFIG.queries[GUARD_RESTORE_QUERY_KEY];
      const res = await handler({ messageId: "msg2" }, { user: attackerUser });

      expect(res.ok).toBe(false);
      expect(res.reason).toBe("guardRestoreOnMissDisabled");
      expect(target.update).not.toHaveBeenCalled();
    });
  });

  describe("ECH-03 — EchoesActor._preUpdate protege campos privilegiados e lotes de stats", () => {
    it("remove hp.modifier, overrides e characterCreation para não-GM e bloqueia estouro de orçamento em lote", async () => {
      // Stub mínimo de Actor global antes de importar EchoesActor
      class MockActor {
        async _preUpdate() {}
      }
      stubGlobals({
        foundry: { documents: { Actor: MockActor } },
        game: { user: { id: "p1", isGM: false } }
      });
      const { EchoesActor } = await import("../../module/documents/echoes-actor.mjs");

      const actor = new EchoesActor();
      actor.type = "character";
      actor.name = "Agente";
      actor.isToken = false;
      actor._source = {
        system: {
          level: 1,
          attributes: { physical: 2, reflexes: 2, intellect: 2, presence: 2, spirit: 2 },
          skills: {
            athletics: 0, unarmed: 0, melee: 0, ranged: 0, stealth: 0,
            perception: 0, investigation: 0, technology: 0, medicine: 0, knowledge: 0,
            influence: 0, deception: 0, channeling: 0, survival: 0, piloting: 0
          },
          hp: { value: 5, max: 5, base: 5, modifier: 0 },
          pvGmBonus: 0,
          tacticalAdvantage: 0,
          characterCreation: { creationMode: true, attributeBudget: 12, skillBudget: 18 }
        }
      };
      actor.system = {
        characterCreation: { creationMode: true, attributeBudget: 12, skillBudget: 18 },
        derived: { progression: { attributeBudget: 12, skillBudget: 18 } }
      };

      const changed = {
        system: {
          hp: { modifier: 99 },
          overrides: { physicalDefense: 50 },
          characterCreation: { creationMode: true, attributeBudget: 999 },
          // Soma atual = 10, orçamento = 12 -> +2 permitido; tentar +2 em physical E +2 em reflexes (+4 total) deve barrar o excesso
          attributes: { physical: 4, reflexes: 4 },
          // Tentar colocar 2 skills em 4 no mesmo update deve barrar a segunda (maxSkillsAtFour = 1)
          skills: { athletics: 4, melee: 4 }
        }
      };

      await actor._preUpdate(changed, {}, { id: "p1", isGM: false });

      expect("modifier" in changed.system.hp).toBe(false);
      expect("overrides" in changed.system).toBe(false);
      expect("characterCreation" in changed.system).toBe(false);
      // physical sobe para 4 (soma = 12), reflexes não pode subir para 4 (estouraria 12)
      expect(changed.system.attributes.physical).toBe(4);
      expect(changed.system.attributes.reflexes).toBe(2);
      // athletics sobe para 4 (1 skill em 4), melee é barrada por maxSkillsAtFour
      expect(changed.system.skills.athletics).toBe(4);
      expect(changed.system.skills.melee).toBe(0);
    });
  });

  describe("ECH-04 — echoes.rollManualCollapse exige elegibilidade para não-GM", () => {
    it("rejeita não-GM OWNER quando LUC > 0 ou ator já está em collapsed", async () => {
      const gmUser = { id: "gm1", isGM: true };
      const playerUser = { id: "p1", isGM: false };
      const actorLucPos = {
        id: "a1",
        uuid: "Actor.a1",
        type: "character",
        system: {
          level: 1,
          attributes: { spirit: 2 },
          lucidity: { value: 3, max: 5 },
          mentalHealth: { affliction: null, virtue: false, collapsed: false }
        },
        testUserPermission: (u, lvl) => lvl === "OWNER" && u.id === "p1",
        update: vi.fn()
      };
      const actorCollapsed = {
        id: "a2",
        uuid: "Actor.a2",
        type: "character",
        system: {
          level: 1,
          attributes: { spirit: 2 },
          lucidity: { value: 0, max: 5 },
          mentalHealth: { affliction: 1, virtue: false, collapsed: true }
        },
        testUserPermission: (u, lvl) => lvl === "OWNER" && u.id === "p1",
        update: vi.fn()
      };

      stubGlobals({
        game: {
          user: gmUser,
          users: new Map([["gm1", gmUser], ["p1", playerUser]])
        },
        fromUuid: vi.fn(async (uuid) => (uuid === "Actor.a1" ? actorLucPos : uuid === "Actor.a2" ? actorCollapsed : null))
      });

      registerMentalHealthQueries();
      const handler = globalThis.CONFIG.queries[MANUAL_COLLAPSE_QUERY_KEY];

      const res1 = await handler({ actorUuid: "Actor.a1", mode: "collapse" }, { user: playerUser });
      expect(res1.ok).toBe(false);
      expect(res1.reason).toBe("ineligibleCollapse");
      expect(actorLucPos.update).not.toHaveBeenCalled();

      const res2 = await handler({ actorUuid: "Actor.a2", mode: "collapse" }, { user: playerUser });
      expect(res2.ok).toBe(false);
      expect(res2.reason).toBe("ineligibleCollapse");
      expect(actorCollapsed.update).not.toHaveBeenCalled();
    });
  });

  describe("ECH-05 — computeRegenerationTick respeita deathSaves.dead e downed.active", () => {
    function makeRegenActor(overrides = {}) {
      const gift = { id: "g1", type: "gift", system: { active: true } };
      const manif = {
        id: "m1",
        type: "manifestation",
        system: {
          giftId: "g1",
          active: true,
          effectInstances: [{ type: "regeneration", enabled: true, config: { frequency: "perTurn", allowWhileDowned: false } }]
        }
      };
      return {
        type: "character",
        items: [gift, manif],
        system: {
          hp: { value: 3, max: 6 },
          deathSaves: { dead: false },
          downed: { active: false },
          ...overrides
        }
      };
    }

    it("bloqueia regeneração quando deathSaves.dead === true", () => {
      const res = computeRegenerationTick(makeRegenActor({ deathSaves: { dead: true } }));
      expect(res.applied).toBe(false);
      expect(res.reason).toBe("dead");
    });

    it("bloqueia regeneração quando downed.active === true (sem allowWhileDowned)", () => {
      const res = computeRegenerationTick(makeRegenActor({ downed: { active: true } }));
      expect(res.applied).toBe(false);
      expect(res.reason).toBe("downed");
    });
  });
});
