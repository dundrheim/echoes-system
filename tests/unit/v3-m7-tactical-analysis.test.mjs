import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.hoisted(() => {
  const makeField = (type) => class {
    constructor(opts = {}) { Object.assign(this, { type }, opts); }
  };
  const BaseActor = class BaseActor {
    async _preUpdate() {}
  };
  globalThis.Actor ??= BaseActor;
  globalThis.foundry ??= {};
  globalThis.foundry.documents ??= { Actor: BaseActor };
  globalThis.foundry.abstract ??= { TypeDataModel: class BaseTypeDataModel {} };
  globalThis.foundry.data ??= {
    fields: {
      SchemaField: makeField("SchemaField"),
      NumberField: makeField("NumberField"),
      BooleanField: makeField("BooleanField"),
      StringField: makeField("StringField"),
      ArrayField: makeField("ArrayField"),
      HTMLField: makeField("HTMLField")
    }
  };
});

import { RULES } from "../../module/constants.mjs";
import { CharacterData } from "../../module/data/actor-character.mjs";
import { EchoesActor } from "../../module/documents/echoes-actor.mjs";
import {
  buildCombatTurnKey,
  calculateCharacterDerived,
  consumeTacticalAdvantageAtomic,
  evaluateTacticalAnalysisOutcome,
  isTacticalAnalysisAvailableThisTurn,
  resolveNextTacticalAdvantage,
  resolveTacticalAdvantageForRoll
} from "../../module/services/calculations.mjs";
import { buildV1ActorMigrationUpdate } from "../../module/services/migrations.mjs";
import {
  clearSceneTacticalAdvantages,
  executeTacticalAnalysisAuthoritative,
  grantBinaryTacticalAdvantage,
  hasBinaryTacticalAdvantage,
  performTacticalAnalysis,
  registerTacticalAnalysisQuery,
  setActorTacticalAdvantageGM,
  TACTICAL_ANALYSIS_QUERY_KEY
} from "../../module/services/tactical-analysis.mjs";
import { rollCharacterCheck } from "../../module/services/rolls.mjs";
import {
  rerollMissedAttackWithDetermination,
  rollWeaponAttack
} from "../../module/services/combat.mjs";
import { rerollCheckWithDetermination } from "../../module/services/determination.mjs";

const ORIGINAL_GLOBALS = {
  game: globalThis.game,
  CONFIG: globalThis.CONFIG,
  foundry: globalThis.foundry,
  ChatMessage: globalThis.ChatMessage,
  fromUuid: globalThis.fromUuid,
  canvas: globalThis.canvas,
  ui: globalThis.ui
};

afterEach(() => {
  globalThis.game = ORIGINAL_GLOBALS.game;
  globalThis.CONFIG = ORIGINAL_GLOBALS.CONFIG;
  globalThis.foundry = ORIGINAL_GLOBALS.foundry;
  globalThis.ChatMessage = ORIGINAL_GLOBALS.ChatMessage;
  globalThis.fromUuid = ORIGINAL_GLOBALS.fromUuid;
  globalThis.canvas = ORIGINAL_GLOBALS.canvas;
  globalThis.ui = ORIGINAL_GLOBALS.ui;
  vi.restoreAllMocks();
});

function createMockActor({
  id = "actor-1",
  name = "Agente Teste",
  type = "character",
  ownerIds = ["player-1"],
  intellect = 3,
  reflexes = 3,
  skills = { investigation: 3, perception: 2, ranged: 3 },
  pd = 5,
  tacticalAdvantage = 0,
  lastTurnKey = "",
  items = [],
  isToken = false,
  tokenUuid = null
} = {}) {
  const actor = {
    id,
    uuid: tokenUuid || `Actor.${id}`,
    name,
    type,
    isToken,
    token: tokenUuid ? { uuid: tokenUuid, id: `${id}-tok`, name } : null,
    items,
    ownership: Object.fromEntries(ownerIds.map((uid) => [uid, 3])),
    system: {
      level: 4,
      giftDegreeBudget: 5,
      attributes: { physical: 2, reflexes, intellect, presence: 2, spirit: 2 },
      skills: { ...skills },
      determination: { value: pd, max: 5 },
      hp: { value: 20, max: 20, base: 14 },
      guard: { high: true, ignoreGuard: false },
      wounds: { light: { count: 0 }, moderate: { count: 0 }, severe: { count: 0 } },
      sequelas: [],
      tacticalAdvantage,
      tacticalAnalysisLastTurnKey: lastTurnKey,
      derived: {
        defense: { physical: 13 + reflexes, mental: 15 },
        thresholds: { lr: 10, debilitating: 20, rupture: 40 },
        armorPhysical: 0,
        armorMental: 0,
        armorVsFirearms: 0,
        lethalityBonus: 0,
        initiativeBase: reflexes + intellect,
        initiativeBonus: reflexes + intellect
      }
    },
    testUserPermission(user, level) {
      if (user?.isGM) return true;
      if (level === "OWNER") return ownerIds.includes(user?.id);
      return true;
    },
    async update(patch) {
      for (const [k, v] of Object.entries(patch)) {
        if (k === "system") {
          Object.assign(actor.system, v);
          continue;
        }
        const parts = k.split(".");
        let cursor = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          cursor[parts[i]] ??= {};
          cursor = cursor[parts[i]];
        }
        cursor[parts[parts.length - 1]] = v;
      }
      return actor;
    },
    async rollInitiative() {
      return actor;
    }
  };
  return actor;
}

function setupFoundryTestEnv({
  currentUser = { id: "gm-1", isGM: true },
  users = [],
  actors = [],
  combat = null,
  facesQueue = [[5, 6]],
  updateDelayMs = 0
} = {}) {
  const actorMap = new Map();
  for (const a of actors) {
    actorMap.set(a.uuid, a);
    actorMap.set(a.id, a);
    if (updateDelayMs > 0) {
      const origUpdate = a.update.bind(a);
      a.update = async (patch) => {
        await new Promise((r) => setTimeout(r, updateDelayMs));
        return origUpdate(patch);
      };
    }
  }

  let rollCursor = 0;
  const createdMessages = [];

  class FakeChatMessage {
    constructor(data) { Object.assign(this, data); }
    applyMode() {}
    static async create(data) {
      const msg = {
        id: `msg-${createdMessages.length + 1}`,
        ...data,
        author: currentUser,
        getFlag(scope, key) {
          return msg.flags?.[scope]?.[key];
        },
        async setFlag(scope, key, value) {
          msg.flags ??= {};
          msg.flags[scope] ??= {};
          msg.flags[scope][key] = value;
          return msg;
        },
        async update(patch) {
          for (const [k, v] of Object.entries(patch)) {
            if (k.startsWith("flags.")) {
              const parts = k.split(".");
              let cur = msg;
              for (let i = 0; i < parts.length - 1; i++) {
                cur[parts[i]] ??= {};
                cur = cur[parts[i]];
              }
              cur[parts[parts.length - 1]] = v;
            } else {
              msg[k] = v;
            }
          }
          return msg;
        }
      };
      createdMessages.push(msg);
      return msg;
    }
  }

  class FakeRoll {
    constructor(formula) {
      this.formula = String(formula);
      this.dice = [];
      this.total = 0;
    }
    async evaluate() {
      const idx = Math.min(rollCursor, facesQueue.length - 1);
      const faces = facesQueue[idx] ?? [5, 5];
      rollCursor += 1;

      const diceSum = faces.reduce((s, v) => s + v, 0);
      // Evaluates simple "NdX + M - K" deterministically
      const rest = this.formula.replace(/^\s*\d+d\d+/i, "").trim();
      let flat = 0;
      const matches = rest.matchAll(/([+-])\s*(\d+)/g);
      for (const m of matches) {
        const sign = m[1] === "-" ? -1 : 1;
        flat += sign * Number(m[2]);
      }

      this.dice = [{ faces: 10, results: faces.map((r) => ({ result: r, active: true })) }];
      this.total = diceSum + flat;
      return this;
    }
    toJSON() {
      return { formula: this.formula, total: this.total, dice: this.dice };
    }
  }

  globalThis.CONFIG = {
    ChatMessage: { modes: { PUBLIC: "publicroll" } },
    queries: {}
  };
  globalThis.ChatMessage = FakeChatMessage;
  globalThis.ui = {
    notifications: {
      warn: vi.fn(),
      info: vi.fn(),
      error: vi.fn()
    }
  };
  globalThis.canvas = { tokens: { placeables: [] } };
  globalThis.fromUuid = async (uuid) => actorMap.get(uuid) ?? null;

  const userList = users.length > 0 ? users : [currentUser];
  const gmUser = userList.find((u) => u.isGM) ?? null;
  globalThis.game = {
    user: currentUser,
    combat,
    settings: { get: () => "publicroll" },
    i18n: {
      has: () => true,
      localize: (k) => k,
      format: (k, data) => `${k}:${JSON.stringify(data)}`
    },
    users: {
      contents: userList,
      activeGM: gmUser,
      get: (id) => userList.find((u) => u.id === id) ?? null,
      find: (fn) => userList.find(fn) ?? null
    },
    actors: {
      contents: actors.filter((a) => !a.isToken),
      get: (id) => actorMap.get(id) ?? null,
      [Symbol.iterator]: () => actors.filter((a) => !a.isToken).values()
    }
  };
  globalThis.foundry = {
    ...(globalThis.foundry ?? {}),
    documents: {
      ...(globalThis.foundry?.documents ?? {}),
      ChatMessage: {
        implementation: FakeChatMessage,
        getSpeaker: ({ actor }) => ({ alias: actor?.name ?? "Agente" })
      }
    },
    dice: { Roll: FakeRoll },
    applications: {
      handlebars: {
        renderTemplate: vi.fn(async (_tpl, ctx) => JSON.stringify(ctx))
      },
      api: {
        DialogV2: {
          confirm: vi.fn(async () => true)
        }
      }
    },
    utils: {
      deepClone: (obj) => structuredClone(obj),
      escapeHTML: (s) => String(s),
      randomID: () => "rnd12345"
    }
  };

  return { createdMessages };
}

describe("Echoes v3.0 — M7: Análise Tática e Vantagem Tática (+2/+3)", () => {
  it("calcula resultados puros (+0 / +2 / +3), crítico 19–20 abaixo da CD -> +2 e não-acumulação mantendo maior", () => {
    expect(evaluateTacticalAnalysisOutcome({ success: false, shifts: 0 })).toEqual({
      grantedBonus: 0,
      tier: "failure"
    });
    expect(evaluateTacticalAnalysisOutcome({ success: true, shifts: 0, autoSuccessBelowDifficulty: true })).toEqual({
      grantedBonus: 2,
      tier: "success"
    });
    expect(evaluateTacticalAnalysisOutcome({ success: true, shifts: 3 })).toEqual({
      grantedBonus: 2,
      tier: "success"
    });
    expect(evaluateTacticalAnalysisOutcome({ success: true, shifts: 4 })).toEqual({
      grantedBonus: 3,
      tier: "highSuccess"
    });

    // Não acumula e nunca sobrescreve valor maior nem limpa na falha
    expect(resolveNextTacticalAdvantage(0, 2)).toBe(2);
    expect(resolveNextTacticalAdvantage(2, 3)).toBe(3);
    expect(resolveNextTacticalAdvantage(3, 2)).toBe(3);
    expect(resolveNextTacticalAdvantage(5, 3)).toBe(5);
    expect(resolveNextTacticalAdvantage(2, 0)).toBe(2);

    const combat = { id: "cbt-1", started: true, round: 2, turn: 1 };
    const key = buildCombatTurnKey({ actor: { uuid: "Actor.a1" }, combat });
    expect(key).toBe("cbt-1:r2:t1:Actor.a1");
    expect(isTacticalAnalysisAvailableThisTurn({ actor: { uuid: "Actor.a1", system: { tacticalAnalysisLastTurnKey: key } }, combat }).usedThisTurn).toBe(true);
    expect(isTacticalAnalysisAvailableThisTurn({ actor: { uuid: "Actor.a1", system: { tacticalAnalysisLastTurnKey: "cbt-1:r2:t0:Actor.a1" } }, combat }).usedThisTurn).toBe(false);
  });

  it("executa Análise Tática com 2d10 + INT + Skill (+ Manifestações), exclui VT da fórmula, gasta 1 PD e respeita 1/turno", async () => {
    const analyst = createMockActor({
      id: "analyst-1",
      intellect: 3,
      skills: { investigation: 4 },
      pd: 3,
      tacticalAdvantage: 3, // já possui +3 VT; NÃO deve entrar na própria Análise!
      items: [
        { id: "g1", type: "gift", name: "Olho Tático", system: { active: true } },
        {
          id: "m1",
          type: "manifestation",
          name: "Leitura de Campo",
          system: {
            schemaVersion: 2,
            giftId: "g1",
            active: true,
            effectInstances: [
              { id: "e1", type: "amplifyTest", enabled: true, config: { intensity: "minor", bonus: 1, skillId: "investigation" } }
            ]
          }
        }
      ]
    });
    const combat = { id: "cmb-1", started: true, round: 1, turn: 0 };
    setupFoundryTestEnv({
      currentUser: { id: "player-1", isGM: false },
      users: [{ id: "player-1", isGM: false }, { id: "gm-1", isGM: true, query: async (k, p) => globalThis.CONFIG.queries[k](p, { user: { id: "player-1", isGM: false } }) }],
      actors: [analyst],
      combat,
      // Total esperado = (6+6)=12 + INT(3) + Skill(4) + Man(1) = 20 vs CD 14 -> 6 Shifts -> +3 VT
      // (Se VT +3 tivesse entrado, seria 23)
      facesQueue: [[6, 6], [2, 2]]
    });
    // Sobrescreve query do GM ativo para simular handler autorizado no GM
    globalThis.game.users.activeGM.query = async (k, p) => {
      const prev = globalThis.game.user;
      globalThis.game.user = globalThis.game.users.activeGM;
      try {
        return await globalThis.CONFIG.queries[k](p, { user: prev });
      } finally {
        globalThis.game.user = prev;
      }
    };
    registerTacticalAnalysisQuery();

    const first = await performTacticalAnalysis(analyst, {
      skillId: "investigation",
      difficulty: 14
    });
    expect(first).toMatchObject({ ok: true });
    expect(first.roll.formula).toBe("2d10 + 3 + 4 + 1");
    expect(first.roll.total).toBe(20);
    expect(first.outcome.grantedBonus).toBe(0);
    expect(first.outcome.grantedVt).toBe(true);
    expect(hasBinaryTacticalAdvantage(analyst)).toBe(true);
    expect(analyst.system.determination.value).toBe(2);
    expect(analyst.system.tacticalAnalysisLastTurnKey).toBe("cmb-1:r1:t0:Actor.analyst-1");

    // Segunda tentativa no mesmo turno é bloqueada sem gastar PD
    const second = await performTacticalAnalysis(analyst, {
      skillId: "investigation",
      difficulty: 14
    });
    expect(second.ok).toBe(false);
    expect(second.reason).toBe("alreadyUsedThisTurn");
    expect(analyst.system.determination.value).toBe(2);

    // No turno seguinte libera novamente; falha gasta 1 PD mas NÃO apaga VT binária existente
    combat.turn = 1;
    const third = await performTacticalAnalysis(analyst, {
      skillId: "investigation",
      difficulty: 18
    });
    expect(third.ok).toBe(true);
    expect(third.outcome.grantedVt).toBe(false);
    expect(analyst.system.determination.value).toBe(1);
    expect(hasBinaryTacticalAdvantage(analyst)).toBe(true);
  });

  it("aplica crítico 19–20 abaixo da CD (+2 sem Shifts extras) e permite conceder VT a aliado/token sintético via CONFIG.queries com segurança fail-closed", async () => {
    const analyst = createMockActor({
      id: "analyst-pc",
      intellect: 1,
      skills: { perception: 1 },
      pd: 2,
      ownerIds: ["player-1"]
    });
    const allyTokenActor = createMockActor({
      id: "ally-token",
      name: "Aliado Sintético",
      ownerIds: ["player-2"], // jogador analista NÃO é dono do aliado!
      tacticalAdvantage: 0,
      isToken: true,
      tokenUuid: "Scene.s1.Token.t2.Actor.ally-token"
    });
    const combat = { id: "cmb-2", started: true, round: 1, turn: 2 };
    const player1 = { id: "player-1", isGM: false };
    const gmUser = { id: "gm-1", isGM: true };

    setupFoundryTestEnv({
      currentUser: gmUser,
      users: [player1, gmUser],
      actors: [analyst, allyTokenActor],
      combat,
      // Natural 19 (9+10) + 1 + 1 = 21 < CD 24 -> sucesso crítico abaixo da CD => 0 Shifts => +2 VT
      facesQueue: [[9, 10]]
    });
    registerTacticalAnalysisQuery();

    // Spoofing senderUserId deve falhar
    const spoofed = await globalThis.CONFIG.queries[TACTICAL_ANALYSIS_QUERY_KEY](
      {
        analystActorUuid: analyst.uuid,
        beneficiaryActorUuid: allyTokenActor.uuid,
        skillId: "perception",
        difficulty: 24,
        senderUserId: "other-user"
      },
      { user: player1 }
    );
    expect(spoofed.ok).toBe(false);
    expect(spoofed.reason).toBe("senderMismatch");
    expect(analyst.system.determination.value).toBe(2);

    // Chamada legítima do jogador para aliado sem ownership funciona via handler autoritativo no GM
    const granted = await globalThis.CONFIG.queries[TACTICAL_ANALYSIS_QUERY_KEY](
      {
        analystActorUuid: analyst.uuid,
        beneficiaryActorUuid: allyTokenActor.uuid,
        skillId: "perception",
        difficulty: 24,
        senderUserId: "player-1"
      },
      { user: player1 }
    );
    expect(granted.ok).toBe(true);
    expect(granted.evaluation.autoSuccessBelowDifficulty).toBe(true);
    expect(granted.evaluation.shifts).toBe(0);
    expect(granted.outcome.grantedBonus).toBe(0);
    expect(granted.outcome.grantedVt).toBe(true);
    expect(hasBinaryTacticalAdvantage(allyTokenActor)).toBe(true);
    expect(analyst.system.determination.value).toBe(1);

    // Fora de combate: jogador NÃO consegue executar mesmo tentando enviar flags no payload
    globalThis.game.combat = null;
    const oocBlocked = await globalThis.CONFIG.queries[TACTICAL_ANALYSIS_QUERY_KEY](
      {
        analystActorUuid: analyst.uuid,
        beneficiaryActorUuid: allyTokenActor.uuid,
        skillId: "perception",
        difficulty: 14,
        gmAuthorizedOutOfCombat: true,
        senderUserId: "player-1"
      },
      { user: player1 }
    );
    expect(oocBlocked.ok).toBe(false);
    expect(oocBlocked.reason).toBe("outOfCombatGmRequired");
    expect(analyst.system.determination.value).toBe(1);

    // Fora de combate pelo GM: permitido e mantém VT binária (não acumula)
    globalThis.foundry.dice.Roll = class HighCritRoll {
      constructor(f) { this.formula = f; this.dice = [{ results: [{ result: 9, active: true }, { result: 9, active: true }] }]; this.total = 20; }
      async evaluate() { return this; }
    };
    const oocGm = await executeTacticalAnalysisAuthoritative(
      {
        analystActor: analyst,
        beneficiaryActor: allyTokenActor,
        skillId: "perception",
        difficulty: 14
      },
      { user: gmUser }
    );
    expect(oocGm.ok).toBe(true);
    expect(oocGm.outcome.grantedVt).toBe(true);
    expect(oocGm.outcome.alreadyHadVt).toBe(true);
    expect(oocGm.outcome.count).toBe(2);
    expect(hasBinaryTacticalAdvantage(allyTokenActor)).toBe(true);
  });

  it("evita condição de corrida em cliques concorrentes de Análise Tática e consumo atômico de VT", async () => {
    const analyst = createMockActor({ id: "race-1", pd: 3, tacticalAdvantage: 3 });
    setupFoundryTestEnv({
      currentUser: { id: "gm-1", isGM: true },
      actors: [analyst],
      combat: { id: "cmb-race", started: true, round: 1, turn: 0 },
      facesQueue: [[7, 7], [7, 7]],
      updateDelayMs: 15
    });

    const [a, b] = await Promise.all([
      executeTacticalAnalysisAuthoritative({ analystActor: analyst, skillId: "investigation", difficulty: 14 }, { user: globalThis.game.user }),
      executeTacticalAnalysisAuthoritative({ analystActor: analyst, skillId: "investigation", difficulty: 14 }, { user: globalThis.game.user })
    ]);
    expect([a.ok, b.ok].filter(Boolean).length).toBe(1);
    expect([a.reason, b.reason].includes("inProgress")).toBe(true);
    expect(analyst.system.determination.value).toBe(2);

    // Consumo atômico concorrente de Vantagem Tática só concede o bônus uma vez
    const [c1, c2] = await Promise.all([
      consumeTacticalAdvantageAtomic(analyst),
      consumeTacticalAdvantageAtomic(analyst)
    ]);
    expect(c1.bonus + c2.bonus).toBe(3);
    expect([c1.consumed, c2.consumed].filter(Boolean).length).toBe(1);
    expect(analyst.system.tacticalAdvantage).toBe(0);
  });

  it("CAND-VT-01: não soma bônus numérico pré-rolagem e permite gastar VT no Forçar o Limite (0 LUC, melhor resultado, máx. 1 reroll)", async () => {
    const pc = createMockActor({
      id: "pc-roll",
      intellect: 3,
      reflexes: 3,
      skills: { investigation: 2, ranged: 3 },
      pd: 4,
      tacticalAdvantage: 0
    });
    pc.system.lucidity = { value: 0, max: 10 }; // 0 LUC, mas com VT deve poder Forçar o Limite!
    const weapon = {
      id: "w1",
      name: "Pistola Tática",
      type: "weapon",
      system: {
        category: "firearm",
        attributeId: "reflexes",
        skillId: "ranged",
        attackBonus: 0,
        lethality: 4,
        damageFormula: "1d10",
        damageBonus: 2,
        damageType: "physical",
        range: "medium",
        firearmSize: "short",
        equipped: true
      }
    };

    const target = createMockActor({ id: "npc-1", type: "npc", reflexes: 4 });
    setupFoundryTestEnv({
      currentUser: { id: "gm-1", isGM: true },
      actors: [pc, target],
      // 1) check sem bônus numérico: (4+4)=8+3+2=13 (< CD 15, falha)
      // 2) reroll VT no check: (2+2)=4+3+2=9 (pior que 13 -> VT mantém 13!)
      // 3) ataque sem bônus numérico que erra: (2+4)=6+3+3=12 (< Def 17)
      // 4) reroll VT no ataque: (8+8)=16+3+3=22 (melhor -> adota acerto!) + dano (5)
      facesQueue: [[4, 4], [2, 2], [2, 4], [8, 8], [5]]
    });

    await grantBinaryTacticalAdvantage(pc);
    expect(hasBinaryTacticalAdvantage(pc)).toBe(true);

    // 1. Check NÃO soma bônus numérico mesmo com useTacticalAdvantage: true
    const resCheck = await rollCharacterCheck(pc, {
      attributeId: "intellect",
      skillId: "investigation",
      difficulty: 15,
      useTacticalAdvantage: true
    });
    expect(resCheck.roll.formula).toBe("2d10 + 3 + 2");
    expect(resCheck.roll.total).toBe(13);
    expect(hasBinaryTacticalAdvantage(pc)).toBe(true); // não consumiu pré-rolagem

    // 2. Forçar o Limite no card do teste usando VT (0 LUC): segunda rolagem é pior (9 vs 13) -> mantém 13, consome VT, bloqueia 2º reroll
    const rerollCheck = await rerollCheckWithDetermination(resCheck.message, { paymentMode: "vt", skipConfirm: true });
    expect(rerollCheck.vtUsed).toBe(true);
    expect(rerollCheck.luciditySpent).toBe(0);
    expect(rerollCheck.adopted).toBe("original");
    expect(rerollCheck.roll.total).toBe(13);
    expect(hasBinaryTacticalAdvantage(pc)).toBe(false);
    expect(resCheck.message.flags.echoes.pdRerolled).toBe(true);
    expect(await rerollCheckWithDetermination(resCheck.message, { paymentMode: "vt", skipConfirm: true })).toBeNull();

    // 3. Concede nova VT para testar reroll no card de ataque
    await grantBinaryTacticalAdvantage(pc);
    const missAtk = await rollWeaponAttack(pc, weapon, {
      targetActor: target,
      useTacticalAdvantage: true
    });
    expect(missAtk.hitInfo.hit).toBe(false);
    expect(missAtk.attackRoll.formula).toBe("2d10 + 3 + 3");
    expect(hasBinaryTacticalAdvantage(pc)).toBe(true);

    const rerollAtk = await rerollMissedAttackWithDetermination(missAtk.message, { paymentMode: "vt", skipConfirm: true });
    expect(rerollAtk.rerolled).toBe(true);
    expect(rerollAtk.vtUsed).toBe(true);
    expect(rerollAtk.luciditySpent).toBe(0);
    expect(rerollAtk.hitInfo.hit).toBe(true);
    expect(hasBinaryTacticalAdvantage(pc)).toBe(false);
    // Limite de 1 rerrolagem por ataque
    expect(await rerollMissedAttackWithDetermination(missAtk.message, { paymentMode: "vt", skipConfirm: true })).toBeNull();
  });

  it("Forçar o Limite reutiliza os cards de teste e ataque e cada card debita Lucidez uma vez", async () => {
    const pc = createMockActor({ id: "pc-force", pd: 3 });
    pc.system.lucidity = { value: 7, max: 10 };
    const target = createMockActor({ id: "npc-force", type: "npc", reflexes: 4 });
    const weapon = {
      id: "force-weapon",
      type: "weapon",
      name: "Lâmina",
      system: {
        category: "melee", attributeId: "physical", skillId: "melee",
        range: "immediate", damageType: "physical", damageFormula: "1d6"
      }
    };
    setupFoundryTestEnv({
      actors: [pc, target],
      facesQueue: [[3, 3], [8, 8], [2, 4], [4, 5]]
    });
    const check = await rollCharacterCheck(pc, { attributeId: "physical", difficulty: 16 });
    check.message.whisper = ["gm-1"];
    expect(check.message.flags.echoes.forceLimit).toBe(true);
    const rerolledCheck = await rerollCheckWithDetermination(check.message);
    expect(rerolledCheck.message.whisper).toEqual(["gm-1"]);
    expect(rerolledCheck.roll.formula).toBe(check.roll.formula);
    expect(await rerollCheckWithDetermination(check.message)).toBeNull();
    expect(pc.system.lucidity.value).toBe(5);

    const attack = await rollWeaponAttack(pc, weapon, { targetActor: target });
    expect(attack.hitInfo.hit).toBe(false);
    expect(attack.message.flags.echoes.attackCard.forceLimit).toBe(true);
    const rerolledAttack = await rerollMissedAttackWithDetermination(attack.message);
    expect(rerolledAttack).toMatchObject({ luciditySpent: 2, pdSpent: 0 });
    expect(rerolledAttack.message).toBe(attack.message);
    expect(rerolledAttack.message.flags.echoes.attackCard.attackFormula).toBe(attack.attackRoll.formula);
    expect(await rerollMissedAttackWithDetermination(attack.message)).toBeNull();
    expect(pc.system.lucidity.value).toBe(3);
    expect(pc.system.determination.value).toBe(3);
  });

  it("rerolagem por Determinação de card de Análise Tática atualiza vantagem sem burlar 1/turno nem reduzir vantagem maior", async () => {
    const analyst = createMockActor({ id: "reroll-ana", intellect: 3, skills: { investigation: 2 }, pd: 4 });
    const ally = createMockActor({ id: "reroll-ally", tacticalAdvantage: 0 });
    const combat = { id: "cmb-rr", started: true, round: 1, turn: 0 };

    setupFoundryTestEnv({
      currentUser: { id: "gm-1", isGM: true },
      actors: [analyst, ally],
      combat,
      // 1) Falha inicial: (2+3)=5 + 3 + 2 = 10 < CD 14 -> 0 VT
      // 2) Reroll PD: (9+8)=17 + 3 + 2 = 22 vs CD 14 -> 8 Shifts -> +3 VT!
      facesQueue: [[2, 3], [9, 8]]
    });

    const initial = await executeTacticalAnalysisAuthoritative(
      { analystActor: analyst, beneficiaryActor: ally, skillId: "investigation", difficulty: 14 },
      { user: globalThis.game.user }
    );
    expect(initial.ok).toBe(true);
    expect(initial.outcome.grantedBonus).toBe(0);
    expect(ally.system.tacticalAdvantage).toBe(0);

    const rerolled = await rerollCheckWithDetermination(initial.message, analyst, { skipConfirm: true, paymentMode: "lucidity" });
    expect(rerolled.evaluation.shifts).toBe(8);
    expect(hasBinaryTacticalAdvantage(ally)).toBe(true);
    expect(analyst.system.tacticalAnalysisLastTurnKey).toBe("cmb-rr:r1:t0:Actor.reroll-ana");

    // Proibição: card de geração de VT não pode gastar VT para se rerrolar
    await grantBinaryTacticalAdvantage(analyst);
    expect(await rerollCheckWithDetermination(initial.message, { paymentMode: "vt", skipConfirm: true })).toBeNull();
  });

  it("impõe governança do GM no schema/documento, limpeza de fim de cena, migração M8 e coerência Checkpoint Beta (M4–M7)", async () => {
    // 1. Schema defaults
    const schema = CharacterData.defineSchema();
    expect(schema.tacticalAdvantage.initial).toBe(0);
    expect(schema.tacticalAdvantage.min).toBe(0);
    expect(schema.tacticalAnalysisLastTurnKey.initial).toBe("");

    // 2. Migração M8 inicializa tacticalAdvantage = 0 sem sobrescrever existente
    expect(buildV1ActorMigrationUpdate({ type: "character", system: { hp: { value: 10 } } })).toMatchObject({
      "system.tacticalAdvantage": 0
    });
    expect(buildV1ActorMigrationUpdate({ type: "character", system: { tacticalAdvantage: 3 } })).not.toHaveProperty("system.tacticalAdvantage");

    // 3. _preUpdate bloqueia elevação de tacticalAdvantage e limpeza de tacticalAnalysisLastTurnKey por não-GM
    setupFoundryTestEnv({ currentUser: { id: "player-1", isGM: false } });
    const fakeDoc = Object.create(EchoesActor.prototype);
    fakeDoc.type = "character";
    fakeDoc._source = {
      system: {
        hp: { base: 14 },
        level: 3,
        giftDegreeBudget: 4,
        attributes: { physical: 2, reflexes: 2, intellect: 2, presence: 2, spirit: 2 },
        skills: { athletics: 0 },
        characterCreation: { creationMode: false },
        tacticalAdvantage: 2,
        tacticalAnalysisLastTurnKey: "cmb:r1:t0:Actor.1"
      }
    };
    const changed = {
      system: {
        tacticalAdvantage: 5,
        tacticalAnalysisLastTurnKey: ""
      }
    };
    await EchoesActor.prototype._preUpdate.call(fakeDoc, changed, {}, { id: "player-1", isGM: false });
    expect("tacticalAdvantage" in changed.system).toBe(false);
    expect("tacticalAnalysisLastTurnKey" in changed.system).toBe(false);

    // 4. GM ajusta valor irrestrito e limpa fim de cena
    const pcA = createMockActor({ id: "pc-a", tacticalAdvantage: 2 });
    const pcB = createMockActor({ id: "pc-b", tacticalAdvantage: 4 });
    setupFoundryTestEnv({ currentUser: { id: "gm-1", isGM: true }, actors: [pcA, pcB] });
    await setActorTacticalAdvantageGM(pcA, 6);
    expect(pcA.system.tacticalAdvantage).toBe(6);
    expect(resolveTacticalAdvantageForRoll({ requested: true, available: pcA.system.tacticalAdvantage }).bonus).toBe(6);

    const cleared = await clearSceneTacticalAdvantages();
    expect(cleared).toEqual({ clearedCount: 2 });
    expect(pcA.system.tacticalAdvantage).toBe(0);
    expect(pcB.system.tacticalAdvantage).toBe(0);

    // 5. Coerência M4–M7 (Checkpoint Beta): Level + Orçamentos + Dons + Iniciativa REF+INT + Passivas + VT
    const derived = calculateCharacterDerived({
      level: 6,
      giftDegreeBudget: 8,
      attributes: { physical: 3, reflexes: 4, intellect: 5, presence: 3, spirit: 2 },
      skills: { influence: 4, knowledge: 5, perception: 3 }
    }, []);
    expect(derived.progression.attributeBudget).toBe(15); // 12 + floor(6/2)
    expect(derived.progression.skillBudget).toBe(28); // 18 + 2*(6-1)
    expect(derived.initiativeBase).toBe(9); // REF 4 + INT 5
    expect(derived.passiveCompetencies.poise.value).toBe(7); // PRE 3 + INF 4
    expect(derived.passiveCompetencies.erudition.value).toBe(10); // INT 5 + CON 5
    expect(derived.passiveCompetencies.awareness.value).toBe(7); // REF 4 + PER 3
    expect(RULES.tacticalAnalysisPdCost).toBe(1);

    // 6. Templates UI possuem controles M7 esperados (sem checkbox pré-marcado em diálogos)
    const root = path.resolve(process.cwd());
    const rollTpl = fs.readFileSync(path.join(root, "templates/dialogs/roll-test.hbs"), "utf8");
    const atkTpl = fs.readFileSync(path.join(root, "templates/dialogs/attack.hbs"), "utf8");
    const anaTpl = fs.readFileSync(path.join(root, "templates/dialogs/tactical-analysis.hbs"), "utf8");
    const headerTpl = fs.readFileSync(path.join(root, "templates/actor/parts/character-header.hbs"), "utf8");
    expect(rollTpl).toContain('name="useTacticalAdvantage"');
    expect(rollTpl).not.toMatch(/name="useTacticalAdvantage"[^>]*checked/);
    expect(atkTpl).toContain('name="useTacticalAdvantage"');
    expect(atkTpl).not.toMatch(/name="useTacticalAdvantage"[^>]*checked/);
    expect(anaTpl).toContain('data-testid="tactical-analysis-dialog"');
    expect(headerTpl).toContain('data-testid="pc-tactical-advantage-card"');
  });
});
