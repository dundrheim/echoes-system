import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveDamageImpact, evaluateMissGuardRestoration, renderAttackCardContent } from "../../module/services/combat.mjs";
import { applyAttackConsequenceDirect, applyV1DamagePlan } from "../../module/services/consequences.mjs";
import {
  evaluateRecoverGuardEligibility,
  handleCombatTurnStart,
  performRecoverGuardAction
} from "../../module/services/tactics.mjs";

function makeCollection(entries = []) {
  const map = new Map(entries);
  map[Symbol.iterator] = () => map.values();
  return map;
}

function makeActor({ id = "pc-1", level = 5, guardHigh = false, downed = false, collapsed = false } = {}) {
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name: `Agente ${id}`,
    img: "icons/svg/mystery-man.svg",
    type: "character",
    isOwner: true,
    items: new Map(),
    system: {
      level,
      guard: { high: guardHigh },
      downed: { active: downed },
      deathSaves: { dead: false },
      mentalHealth: { collapsed },
      hp: { base: 6, value: 6, max: 6 },
      combatResources: {
        mainTotal: 2,
        mainUsed: 0,
        mainActionUsed: false,
        movementUsed: false,
        reactionUsed: false,
        extraActionsTotal: 0,
        extraActionsUsed: 0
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

function installMocks(activeCombat = null, isGM = false) {
  const user = { id: isGM ? "gm-1" : "p-1", isGM };
  globalThis.game = {
    user,
    users: { activeGM: { id: "gm-1", isGM: true }, get: (id) => (id === user.id ? user : null) },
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

describe("Echoes 3.1.2 — M4: Guarda Persistente e Recompor (G01–G10)", () => {
  beforeEach(() => {
    installMocks();
  });

  it("G01/G02: erro não restaura Guarda Aberta nem altera VIT; sequência Alta -> Aberta -> Erro -> Acerto -> Alta/5", () => {
    const hit1 = resolveDamageImpact({ damage: 8, lr: 11, guardHigh: true, hit: true, currentHp: 6 });
    expect(hit1.nextGuardHigh).toBe(false);
    expect(hit1.hpAfter).toBe(6);

    const miss = resolveDamageImpact({ damage: 8, lr: 11, guardHigh: hit1.nextGuardHigh, hit: false, currentHp: hit1.hpAfter });
    expect(miss.nextGuardHigh).toBe(false);
    expect(miss.guardRestores).toBe(false);
    expect(miss.hpAfter).toBe(6);

    const evalMiss = evaluateMissGuardRestoration({ hit: false, targetGuardHigh: false });
    expect(evalMiss.podeRestaurarGuarda).toBe(false);
    expect(evalMiss.proximaGuarda).toBe(false);

    const hit2 = resolveDamageImpact({ damage: 8, lr: 11, guardHigh: miss.nextGuardHigh, hit: true, currentHp: miss.hpAfter });
    expect(hit2.pvLost).toBe(1);
    expect(hit2.hpAfter).toBe(5);
    expect(hit2.nextGuardHigh).toBe(true);

    const planMiss = applyV1DamagePlan({ hp: { base: 6, value: 6, max: 6 }, guard: { high: false }, hit: false, attackId: "miss-1" });
    expect(planMiss.guardRestored).toBe(false);
    expect(planMiss.guardAfter).toBe(false);
  });

  it("G03/G04: Guarda Inquebrável mantém Alta sem perda; Extrema aplicável perde 1 uma única vez", () => {
    const unbreakable = resolveDamageImpact({ damage: 8, lr: 11, guardHigh: true, unbreakableGuard: true, hit: true, currentHp: 6 });
    expect(unbreakable.nextGuardHigh).toBe(true);
    expect(unbreakable.pvLost).toBe(0);

    const extreme = resolveDamageImpact({ damage: 8, lr: 11, guardHigh: true, extreme: true, hit: true, currentHp: 6 });
    expect(extreme.pvLost).toBe(1);
    expect(extreme.hpAfter).toBe(5);
    expect(extreme.nextGuardHigh).toBe(true);
  });

  it("G07/G08: Recompor exige Guarda Aberta, funcional e Principal disponível; restaura Alta e consome 1 Principal", async () => {
    const actor = makeActor({ id: "pc-g7", level: 5, guardHigh: false });
    const combatant = makeCombatant("c-g7", actor);
    const combat = { id: "comb-g7", round: 1, started: true, combatant, combatants: makeCollection([[combatant.id, combatant]]) };
    installMocks(combat, true);
    await handleCombatTurnStart(combat, combatant);
    installMocks(combat, false);

    // Recompor bem-sucedido
    const res = await performRecoverGuardAction(actor);
    expect(res).toEqual({ recovered: true, guardHigh: true });
    expect(actor.system.guard.high).toBe(true);
    expect(combatant.getFlag("echoes", "resources").mainUsed).toBe(1);

    // Segunda tentativa com Guarda já Alta -> bloqueia sem gastar segunda Principal
    const blockedHigh = await performRecoverGuardAction(actor);
    expect(blockedHigh).toBeNull();
    expect(combatant.getFlag("echoes", "resources").mainUsed).toBe(1);

    // Incapacitado -> bloqueia
    const downedActor = makeActor({ id: "pc-down", level: 5, guardHigh: false, downed: true });
    expect(evaluateRecoverGuardEligibility({ actor: downedActor }).reason).toBe("actorIncapacitated");
  });

  it("CAND-GRD-01: erro contra alvo com Guarda Aberta nunca renderiza Restaurar Guarda Alta nem aplica restauração", async () => {
    let renderedContext = null;
    globalThis.foundry.applications.handlebars.renderTemplate = vi.fn(async (_tpl, ctx) => {
      renderedContext = ctx;
      return "<div>attack-card</div>";
    });

    await renderAttackCardContent({
      hasTarget: true,
      hitInfo: { hasTarget: true, hit: false },
      targetStateSnapshot: { guardHigh: false, ignoreGuard: false },
      targetGuardOpenOnMiss: true,
      hasDamage: false,
      damageState: "notRolled",
      forceLimit: true
    });

    expect(renderedContext.targetGuardOpenOnMiss).toBe(false);
    expect(renderedContext.showApplyAction).toBe(false);
    expect(renderedContext.resolvedSummary?.showApplyButton).toBe(false);

    const target = makeActor({ id: "npc-open", guardHigh: false });
    const res = await applyAttackConsequenceDirect({
      targetActor: target,
      hit: false,
      attackMessage: { flags: { echoes: { hit: false, attackCard: { hitInfo: { hit: false } } } } }
    });
    expect(res).toBeNull();
    expect(target.system.guard.high).toBe(false);
  });
});
