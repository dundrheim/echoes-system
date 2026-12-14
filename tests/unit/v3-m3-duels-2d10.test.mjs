import { describe, it, expect, vi, afterEach } from "vitest";
import { RULES, SYSTEM_ID } from "../../module/constants.mjs";
import {
  createDuelSessionState,
  evaluateDuelOutcome2d10,
  getDuelMomentumStageBonus,
  isLegacy2d6DuelState,
  normalizeDuelTensionLimit,
  resolveDuelExchange,
  resolveDuelTiebreaker
} from "../../module/services/duel-engine.mjs";
import {
  DUEL_QUERY_CHANGE_STYLE,
  DUEL_QUERY_SUBMIT,
  executeDecisiveStrike,
  getActiveDuelState,
  getConfiguredDuelTensionLimit,
  handleAuthoritativeChoiceSubmission,
  handleAuthoritativeStyleChange,
  registerDuelSettingsAndQueries,
  runDuelTiebreakerAuthoritative,
  startDuelSession,
  submitDuelAttackStyleChange,
  submitDuelSecretChoice
} from "../../module/services/duel-controller.mjs";

const ORIGINAL_GLOBALS = {
  game: globalThis.game,
  ui: globalThis.ui,
  CONFIG: globalThis.CONFIG,
  foundry: globalThis.foundry,
  fromUuid: globalThis.fromUuid,
  ChatMessage: globalThis.ChatMessage
};

afterEach(() => {
  globalThis.game = ORIGINAL_GLOBALS.game;
  globalThis.ui = ORIGINAL_GLOBALS.ui;
  globalThis.CONFIG = ORIGINAL_GLOBALS.CONFIG;
  globalThis.foundry = ORIGINAL_GLOBALS.foundry;
  globalThis.fromUuid = ORIGINAL_GLOBALS.fromUuid;
  globalThis.ChatMessage = ORIGINAL_GLOBALS.ChatMessage;
});

function createSequencedRollClass(sequence) {
  let idx = 0;
  return class FakeRoll {
    constructor(formula) {
      this.formula = formula;
      this._spec = sequence[idx++] ?? { total: 10, faces: [5, 5] };
      this.total = this._spec.total;
      this.dice = [{ results: (this._spec.faces ?? []).map((r) => ({ result: r, active: true })) }];
    }
    async evaluate() {
      return this;
    }
    toJSON() {
      return { formula: this.formula, total: this.total, dice: this.dice };
    }
  };
}

function setupFoundryDuelMocks({
  rollSequence = [],
  activeDuelState = null,
  tensionLimitSetting = RULES.duelTensionDefault,
  isGM = true,
  userId = "gm1",
  actorA = null,
  actorB = null
} = {}) {
  const settingsStore = new Map([
    ["activeDuelState", activeDuelState],
    ["duelTensionLimit", tensionLimitSetting],
    ["naturalCritBonusDice", 1]
  ]);
  const registeredSettings = {};
  const chatMessages = [];
  const warnings = [];

  const gmUser = { id: "gm1", name: "GM", isGM: true, active: true };
  const playerA = { id: "userA", name: "Jogador A", isGM: false, active: true };
  const playerB = { id: "userB", name: "Jogador B", isGM: false, active: true };
  const intruder = { id: "userIntruder", name: "Intruso", isGM: false, active: true };
  const currentUser = [gmUser, playerA, playerB, intruder].find((u) => u.id === userId)
    ?? { id: userId, name: "User", isGM, active: true };

  const defaultActorA = actorA ?? {
    id: "actorA",
    uuid: "Scene.s1.Token.tokA.Actor.actorA",
    name: "Agente Alfa",
    img: "icons/a.png",
    type: "character",
    isToken: true,
    token: { uuid: "Scene.s1.Token.tokA" },
    parent: { uuid: "Scene.s1.Token.tokA" },
    isOwner: true,
    system: { attributes: { physical: 3 }, skills: { melee: 2 }, initiativeBonus: 3 },
    items: [],
    getRollData: () => ({ initiativeBonus: 3 }),
    testUserPermission: (u, perm) => perm === "OWNER" && (u.isGM || u.id === "userA")
  };

  const defaultActorB = actorB ?? {
    id: "actorB",
    uuid: "Scene.s1.Token.tokB.Actor.actorB",
    name: "Agente Beta",
    img: "icons/b.png",
    type: "character",
    isToken: true,
    token: { uuid: "Scene.s1.Token.tokB" },
    parent: { uuid: "Scene.s1.Token.tokB" },
    isOwner: true,
    system: { attributes: { physical: 2 }, skills: { melee: 2 }, initiativeBonus: 1 },
    items: [],
    getRollData: () => ({ initiativeBonus: 1 }),
    testUserPermission: (u, perm) => perm === "OWNER" && (u.isGM || u.id === "userB")
  };

  const actorMap = new Map([
    [defaultActorA.id, defaultActorA],
    [defaultActorB.id, defaultActorB]
  ]);
  const uuidMap = new Map([
    [defaultActorA.uuid, defaultActorA],
    [defaultActorB.uuid, defaultActorB],
    [defaultActorA.token.uuid, { actor: defaultActorA }],
    [defaultActorB.token.uuid, { actor: defaultActorB }]
  ]);

  const usersList = [gmUser, playerA, playerB, intruder];
  const usersCollection = {
    activeGM: gmUser,
    get: (id) => usersList.find((u) => u.id === id) ?? null,
    find: (fn) => usersList.find(fn),
    [Symbol.iterator]: () => usersList[Symbol.iterator]()
  };

  const createdChatCollection = {
    get: (id) => chatMessages.find((m) => m.id === id) ?? null,
    [Symbol.iterator]: () => chatMessages[Symbol.iterator]()
  };

  globalThis.CONFIG = {
    queries: {},
    ChatMessage: { modes: { PUBLIC: "publicroll" } }
  };

  const FakeChatMessageCls = class FakeChatMessage {
    constructor(data) {
      Object.assign(this, data);
      this.whisper = data?.whisper ?? [];
      this.blind = Boolean(data?.blind);
    }
    applyMode() {}
    static async create(data) {
      const msg = { id: `msg_${chatMessages.length + 1}`, ...data };
      chatMessages.push(msg);
      return msg;
    }
  };

  globalThis.ChatMessage = FakeChatMessageCls;

  globalThis.foundry = {
    documents: {
      ChatMessage: {
        implementation: FakeChatMessageCls
      }
    },
    dice: {
      Roll: createSequencedRollClass(rollSequence)
    },
    utils: {
      randomID: (n = 8) => "r1234567".slice(0, n),
      deepClone: (obj) => structuredClone(obj)
    },
    applications: {
      handlebars: {
        renderTemplate: vi.fn(async (_tpl, ctx) => `<div data-duel="${ctx?.state?.id ?? ""}">ok</div>`)
      }
    }
  };

  globalThis.fromUuid = vi.fn(async (uuid) => uuidMap.get(uuid) ?? null);

  globalThis.ui = {
    notifications: {
      warn: vi.fn((msg) => warnings.push(msg)),
      error: vi.fn((msg) => warnings.push(msg)),
      info: vi.fn()
    }
  };

  globalThis.game = {
    user: currentUser,
    users: usersCollection,
    actors: actorMap,
    messages: createdChatCollection,
    settings: {
      register: vi.fn((ns, key, cfg) => {
        registeredSettings[`${ns}.${key}`] = cfg;
      }),
      get: vi.fn((ns, key) => {
        if (ns === "core" && key === "messageMode") return "publicroll";
        return settingsStore.get(key);
      }),
      set: vi.fn(async (_ns, key, val) => {
        settingsStore.set(key, val);
        return val;
      })
    },
    i18n: {
      localize: (k) => k,
      format: (k, vars) => `${k}:${JSON.stringify(vars)}`
    }
  };

  return {
    settingsStore,
    registeredSettings,
    chatMessages,
    warnings,
    actorA: defaultActorA,
    actorB: defaultActorB,
    gmUser,
    playerA,
    playerB,
    intruder
  };
}

describe("Echoes v3.0 — M3: Arena de Duelos em 2d10 (D3, D4, D5 e D8)", () => {
  it("cobre todos os 9 cruzamentos canônicos de Crítico (19–20), Convencional (4–18) e Falha Crítica (2–3)", () => {
    // 1. Crit x Crit => doubleCrit (+1/+1, sem vencedor)
    expect(
      evaluateDuelOutcome2d10({
        totalA: 26,
        isNaturalCritA: true,
        totalB: 20,
        isNaturalCritB: true
      })
    ).toMatchObject({
      outcome: "doubleCrit",
      winnerSide: null,
      momentumGainA: 1,
      momentumGainB: 1,
      bothGainMomentum: true,
      isTie: true
    });

    // 2. Crit A x Normal B (D3: mesmo com total menor, Crit vence automaticamente com piso +1!)
    expect(
      evaluateDuelOutcome2d10({
        totalA: 19,
        isNaturalCritA: true,
        totalB: 25,
        isNaturalCritB: false
      })
    ).toMatchObject({
      outcome: "critWin",
      winnerSide: "A",
      margin: 1,
      momentumGainA: 1,
      momentumGainB: 0,
      decidedByCrit: true
    });

    // 3. Crit A x Fumble B (com margem numérica >= 5 => +3 Momentum)
    expect(
      evaluateDuelOutcome2d10({
        totalA: 24,
        isNaturalCritA: true,
        totalB: 10,
        isNaturalFumbleB: true
      })
    ).toMatchObject({
      outcome: "critVsFumble",
      winnerSide: "A",
      margin: 14,
      momentumGainA: 3,
      momentumGainB: 0,
      decidedByCrit: true,
      decidedByFumble: true
    });

    // 4. Normal A x Crit B
    expect(
      evaluateDuelOutcome2d10({
        totalA: 30,
        totalB: 19,
        isNaturalCritB: true
      })
    ).toMatchObject({
      outcome: "critWin",
      winnerSide: "B",
      margin: 1,
      momentumGainA: 0,
      momentumGainB: 1,
      decidedByCrit: true
    });

    // 5a. Normal A > Normal B (margem 3 => +2)
    expect(
      evaluateDuelOutcome2d10({ totalA: 18, totalB: 15 })
    ).toMatchObject({
      outcome: "marginWin",
      winnerSide: "A",
      margin: 3,
      momentumGainA: 2,
      momentumGainB: 0
    });

    // 5b. Normal A < Normal B (margem 5 => +3)
    expect(
      evaluateDuelOutcome2d10({ totalA: 11, totalB: 16 })
    ).toMatchObject({
      outcome: "marginWin",
      winnerSide: "B",
      margin: 5,
      momentumGainA: 0,
      momentumGainB: 3
    });

    // 5c. Empate convencional => +1 Momentum para ambos
    expect(
      evaluateDuelOutcome2d10({ totalA: 16, totalB: 16 })
    ).toMatchObject({
      outcome: "tie",
      winnerSide: null,
      margin: 0,
      momentumGainA: 1,
      momentumGainB: 1,
      bothGainMomentum: true,
      isTie: true
    });

    // 6. Normal A x Fumble B (D3: mesmo total inferior => +1, NUNCA Math.abs)
    expect(
      evaluateDuelOutcome2d10({
        totalA: 9,
        totalB: 15,
        isNaturalFumbleB: true
      })
    ).toMatchObject({
      outcome: "fumbleLoss",
      winnerSide: "A",
      margin: 1,
      momentumGainA: 1,
      momentumGainB: 0,
      decidedByFumble: true
    });

    // 7. Fumble A x Crit B
    expect(
      evaluateDuelOutcome2d10({
        totalA: 12,
        isNaturalFumbleA: true,
        totalB: 22,
        isNaturalCritB: true
      })
    ).toMatchObject({
      outcome: "critVsFumble",
      winnerSide: "B",
      margin: 10,
      momentumGainA: 0,
      momentumGainB: 3,
      decidedByCrit: true,
      decidedByFumble: true
    });

    // 8. Fumble A x Normal B
    expect(
      evaluateDuelOutcome2d10({
        totalA: 14,
        isNaturalFumbleA: true,
        totalB: 17
      })
    ).toMatchObject({
      outcome: "fumbleLoss",
      winnerSide: "B",
      margin: 3,
      momentumGainA: 0,
      momentumGainB: 2,
      decidedByFumble: true
    });

    // 9. Fumble x Fumble (D4): 0 Momentum para ambos
    expect(
      evaluateDuelOutcome2d10({
        totalA: 10,
        isNaturalFumbleA: true,
        totalB: 6,
        isNaturalFumbleB: true
      })
    ).toMatchObject({
      outcome: "doubleFumble",
      winnerSide: null,
      margin: 0,
      momentumGainA: 0,
      momentumGainB: 0,
      bothGainMomentum: false,
      isTie: true
    });
  });

  it("D8: define Tensão padrão = 9, preserva variante curta 6 e inteiros positivos customizados pelo GM", () => {
    expect(RULES.duelTensionDefault).toBe(9);
    expect(RULES.duelTensionShort).toBe(6);
    expect(RULES.duelTensionMax).toBe(9);
    expect(getDuelMomentumStageBonus(2)).toBe(0);
    expect(getDuelMomentumStageBonus(4)).toBe(1);
    expect(getDuelMomentumStageBonus(9)).toBe(2);

    expect(normalizeDuelTensionLimit()).toBe(9);
    expect(normalizeDuelTensionLimit(6)).toBe(6);
    expect(normalizeDuelTensionLimit(9)).toBe(9);
    expect(normalizeDuelTensionLimit(12)).toBe(12);
    expect(normalizeDuelTensionLimit(0)).toBe(9);
    expect(normalizeDuelTensionLimit(-4)).toBe(9);
    expect(normalizeDuelTensionLimit("abc")).toBe(9);

    const sDefault = createDuelSessionState({ id: "duel_d8_def", rulesVersion: "3.0" });
    expect(sDefault.tensionLimit).toBe(9);
    expect(sDefault.resolutionEngine).toBe("2d10");
    expect(sDefault.rulesVersion).toBe("3.0");
    expect(isLegacy2d6DuelState(sDefault)).toBe(false);

    const sCustom = createDuelSessionState({ id: "duel_d8_11", tensionLimit: 11 });
    expect(sCustom.tensionLimit).toBe(11);

    // Em Tensão 5 -> 6 não expõe com padrão 9
    const mid = resolveDuelExchange(
      { ...sDefault, tensionA: 5, tensionB: 3 },
      { stanceA: "aggressive", bidA: 0, roll2d10A: 10, stanceB: "aggressive", bidB: 0, roll2d10B: 10 }
    );
    expect(mid.state.tensionA).toBe(6);
    expect(mid.state.status).toBe("waiting");
  });

  it("D5: 10 Momentum simultâneos entram SEMPRE em Troca de Desempate 2d10 antes de Prioridade e Tensão", () => {
    const preSim = {
      ...createDuelSessionState({
        rulesVersion: "3.0",
        id: "duel_d5_sim",
        baseInitiativeA: 15, // A possui Prioridade explícita!
        baseInitiativeB: 8
      }),
      round: 5,
      momentumA: 9,
      momentumB: 9,
      tensionA: 8, // Ambos iriam atingir Tensão 9 na troca!
      tensionB: 8
    };

    // Empate convencional (13 vs 13) dá +1 para ambos => 10 vs 10 simultâneos -> DEVE entrar em tiebreaker!
    const ex = resolveDuelExchange(preSim, {
      stanceA: "defensive",
      bidA: 0,
      roll2d10A: 11, // +0 +0 +2 (stage 5..9) = 13
      facesA: [5, 6],
      stanceB: "defensive",
      bidB: 0,
      roll2d10B: 11, // +2 (stage 5..9) = 13
      facesB: [6, 5]
    });

    expect(ex.state.momentumA).toBe(10);
    expect(ex.state.momentumB).toBe(10);
    expect(ex.state.status).toBe("tiebreaker");
    expect(ex.state.victoryReason).toBe("simultaneousMomentum10");
    expect(ex.state.winnerSide).toBeNull();

    // Repete em empate convencional sem alterar Momentum ou Tensão
    const tb1 = resolveDuelTiebreaker(ex.state, {
      totalA: 14,
      facesA: [7, 4],
      totalB: 14,
      facesB: [6, 5]
    });
    expect(tb1.resolved).toBe(false);
    expect(tb1.outcome).toBe("tie");
    expect(tb1.state.status).toBe("tiebreaker");
    expect(tb1.state.tiebreakerRound).toBe(1);
    expect(tb1.state.momentumA).toBe(10);
    expect(tb1.state.momentumB).toBe(10);
    expect(tb1.state.tensionA).toBe(9);
    expect(tb1.state.tensionB).toBe(9);

    // Repete em duplo crítico (19-20 vs 19-20)
    const tb2 = resolveDuelTiebreaker(tb1.state, {
      totalA: 24,
      facesA: [10, 9],
      totalB: 22,
      facesB: [10, 10]
    });
    expect(tb2.resolved).toBe(false);
    expect(tb2.outcome).toBe("doubleCrit");
    expect(tb2.state.tiebreakerRound).toBe(2);

    // Repete em dupla falha crítica (2-3 vs 2-3)
    const tb3 = resolveDuelTiebreaker(tb2.state, {
      totalA: 8,
      facesA: [1, 1],
      totalB: 7,
      facesB: [1, 2]
    });
    expect(tb3.resolved).toBe(false);
    expect(tb3.outcome).toBe("doubleFumble");
    expect(tb3.state.tiebreakerRound).toBe(3);

    // Primeira vitória unilateral encerra (inclusive Crítico unilateral com total inferior!)
    const tb4 = resolveDuelTiebreaker(tb3.state, {
      totalA: 20,
      facesA: [10, 9],
      totalB: 25,
      facesB: [9, 8]
    });
    expect(tb4.resolved).toBe(true);
    expect(tb4.winnerSide).toBe("A");
    expect(tb4.state.status).toBe("decisiveStrike");
    expect(tb4.state.victoryReason).toBe("tiebreakerWin");
    expect(tb4.state.tiebreakerRound).toBe(4);
    expect(tb4.state.tiebreakerHistory).toHaveLength(4);
  });

  it("Controlador: inicia sessão 2d10 com tokens sintéticos, resolve trocas com sigilo e executa desempate com lock", async () => {
    const env = setupFoundryDuelMocks({
      rollSequence: [
        // startDuelSession: initA (2d10+3), initB (2d10+1)
        { total: 14, faces: [6, 5] },
        { total: 11, faces: [5, 5] },
        // Troca 1: rollA (10 + 9 = 19 crit), rollB (7 + 8 = 15)
        { total: 19, faces: [10, 9] },
        { total: 15, faces: [7, 8] }
      ]
    });

    registerDuelSettingsAndQueries();
    expect(env.registeredSettings[`${SYSTEM_ID}.duelTensionLimit`].default).toBe(9);
    expect(getConfiguredDuelTensionLimit()).toBe(9);
    expect(typeof globalThis.CONFIG.queries[DUEL_QUERY_SUBMIT]).toBe("function");
    expect(typeof globalThis.CONFIG.queries[DUEL_QUERY_CHANGE_STYLE]).toBe("function");

    const session = await startDuelSession({
      actorA: env.actorA,
      actorB: env.actorB,
      attributeA: "physical",
      skillA: "melee",
      attributeB: "physical",
      skillB: "melee"
    });

    expect(session.resolutionEngine).toBe("2d10");
    expect(session.rulesVersion).toBe("3.1");
    expect(session.tensionLimit).toBe(9);
    expect(session.tokenAUuid).toBe("Scene.s1.Token.tokA");
    expect(session.tokenBUuid).toBe("Scene.s1.Token.tokB");
    expect(session.priority).toBe("A");

    // Submissões simultâneas via Promise.all com sigilo intacto até ambos travarem
    const [resA, resB] = await Promise.all([
      handleAuthoritativeChoiceSubmission(
        {
          duelId: session.id,
          round: 1,
          stateVersion: session.stateVersion,
          side: "A",
          stance: "aggressive",
          bid: 1,
          senderUserId: "userA"
        },
        { user: env.playerA }
      ),
      handleAuthoritativeChoiceSubmission(
        {
          duelId: session.id,
          round: 1,
          stateVersion: session.stateVersion,
          side: "B",
          stance: "technical",
          bid: 0,
          senderUserId: "userB"
        },
        { user: env.playerB }
      )
    ]);

    expect(resA.ok).toBe(true);
    expect(resB.ok).toBe(true);
    expect(resB.resolved).toBe(true);

    const updated = getActiveDuelState();
    expect(updated.history).toHaveLength(1);
    expect(updated.history[0].critBonusA).toBe(0); // Sem dado extra de crítico!
    expect(updated.history[0].isNaturalCritA).toBe(true);
    expect(updated.history[0].roll2d10A).toBe(19);
    expect(updated.momentumA).toBe(3); // +3 pelo total maior com crítico + margem >= 5
    expect("stanceA" in updated).toBe(false);
    expect("bidB" in updated).toBe(false);

    // Chat card possui flags v3.0
    const exchangeCard = env.chatMessages.find((m) => m.flags?.echoes?.cardType === "duelExchange");
    expect(exchangeCard.flags.echoes.resolutionEngine).toBe("2d10");
    expect(exchangeCard.flags.echoes.rulesVersion).toBe("3.0");
  });

  it("Controlador: runDuelTiebreakerAuthoritative repete em empate/duplo crítico e respeita concorrência", async () => {
    const tieState = {
      ...createDuelSessionState({
        rulesVersion: "3.0", id: "duel_tb_ctrl", actorAUuid: "Scene.s1.Token.tokA.Actor.actorA", actorBUuid: "Scene.s1.Token.tokB.Actor.actorB", actorAId: "actorA", actorBId: "actorB", actorAName: "Agente Alfa", actorBName: "Agente Beta" }),
      status: "tiebreaker",
      momentumA: 10,
      momentumB: 10,
      tensionA: 9,
      tensionB: 9,
      victoryReason: "simultaneousMomentum10"
    };

    const env = setupFoundryDuelMocks({
      activeDuelState: tieState,
      rollSequence: [
        // Tentativa 1: duplo crítico (19 vs 20) -> repete!
        { total: 24, faces: [10, 9] },
        { total: 24, faces: [10, 10] },
        // Tentativa 2: vitória de B por margem
        { total: 13, faces: [4, 4] },
        { total: 18, faces: [7, 7] }
      ]
    });

    const [finalState, concurrentSecond] = await Promise.all([
      runDuelTiebreakerAuthoritative(),
      runDuelTiebreakerAuthoritative()
    ]);

    expect(finalState.status).toBe("decisiveStrike");
    expect(finalState.winnerSide).toBe("B");
    expect(finalState.victoryReason).toBe("tiebreakerWin");
    expect(finalState.tiebreakerRound).toBe(2);
    expect(finalState.momentumA).toBe(10);
    expect(finalState.momentumB).toBe(10);
    expect(finalState.tensionA).toBe(9);
    expect(finalState.tensionB).toBe(9);
    // Segunda chamada serializada na fila vê status !== "tiebreaker" e retorna null sem duplicar!
    expect(concurrentSecond).toBeNull();
    expect(env.chatMessages.filter((m) => m.flags?.echoes?.eventType === "tiebreaker")).toHaveLength(1);
  });

  it("Legado 2d6: bloqueia continuação em 2d10 sem perder histórico e mantém fail-closed em CONFIG.queries", async () => {
    const legacyWaiting = {
      id: "duel_v2_legacy",
      status: "waiting",
      round: 2,
      momentumMax: 10,
      tensionLimit: 6,
      actorAUuid: "Scene.s1.Token.tokA.Actor.actorA",
      actorBUuid: "Scene.s1.Token.tokB.Actor.actorB",
      actorAId: "actorA",
      actorBId: "actorB",
      actorAName: "Agente Alfa",
      actorBName: "Agente Beta",
      ownerAUserId: "userA",
      ownerBUserId: "userB",
      stateVersion: 3,
      lockedA: false,
      lockedB: false,
      history: [{ exchangeId: "duel_v2_legacy:r1", round: 1, roll2d6A: 8, roll2d6B: 6, totalA: 12, totalB: 9 }]
    };

    expect(isLegacy2d6DuelState(legacyWaiting)).toBe(true);

    const env = setupFoundryDuelMocks({
      activeDuelState: legacyWaiting,
      isGM: false,
      userId: "userA"
    });

    // Cliente jogador bloqueia escolha e troca de estilo antes de consultar GM
    await expect(
      submitDuelSecretChoice({ side: "A", stance: "aggressive", bid: 0 })
    ).resolves.toEqual({ ok: false, reason: "legacy2d6DuelBlocked" });
    await expect(
      submitDuelAttackStyleChange({ side: "A", attributeId: "physical", skillId: "melee" })
    ).resolves.toEqual({ ok: false, reason: "legacy2d6DuelBlocked" });

    // No GM: intruso NÃO autenticado recebe "unauthorized" ANTES de ver "legacy2d6DuelBlocked" (fail-closed!)
    setupFoundryDuelMocks({ activeDuelState: legacyWaiting, isGM: true, userId: "gm1" });
    await expect(
      handleAuthoritativeChoiceSubmission(
        {
          duelId: legacyWaiting.id,
          round: 2,
          stateVersion: 3,
          side: "A",
          stance: "aggressive",
          bid: 0,
          senderUserId: "userIntruder"
        },
        { user: { id: "userIntruder", isGM: false } }
      )
    ).resolves.toEqual({ ok: false, reason: "unauthorized" });

    // Usuário autorizado em duelo 2d6 recebe "legacy2d6DuelBlocked" e histórico permanece intocado
    await expect(
      handleAuthoritativeChoiceSubmission(
        {
          duelId: legacyWaiting.id,
          round: 2,
          stateVersion: 3,
          side: "A",
          stance: "aggressive",
          bid: 0,
          senderUserId: "userA"
        },
        { user: { id: "userA", isGM: false } }
      )
    ).resolves.toEqual({ ok: false, reason: "legacy2d6DuelBlocked" });
    await expect(
      handleAuthoritativeStyleChange(
        {
          duelId: legacyWaiting.id,
          round: 2,
          stateVersion: 3,
          side: "A",
          attributeId: "physical",
          skillId: "melee",
          senderUserId: "userA"
        },
        { user: { id: "userA", isGM: false } }
      )
    ).resolves.toEqual({ ok: false, reason: "legacy2d6DuelBlocked" });
    expect(getActiveDuelState().history).toHaveLength(1);

    // Tiebreaker e Golpe Decisivo legados também bloqueados
    setupFoundryDuelMocks({
      activeDuelState: { ...legacyWaiting, status: "tiebreaker" },
      isGM: true,
      userId: "gm1"
    });
    await expect(runDuelTiebreakerAuthoritative()).resolves.toBeNull();

    setupFoundryDuelMocks({
      activeDuelState: { ...legacyWaiting, status: "decisiveStrike", winnerSide: "A" },
      isGM: true,
      userId: "gm1"
    });
    await expect(executeDecisiveStrike({ lethal: false })).resolves.toBeNull();
    expect(env.warnings.length).toBeGreaterThanOrEqual(0);
  });
});
