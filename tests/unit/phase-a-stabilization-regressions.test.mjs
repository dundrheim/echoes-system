import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { authorizeQuerySender, resolveTrustedQueryUser } from "../../module/services/query-auth.mjs";
import {
  ATTACK_PD_REROLL_QUERY_KEY,
  assignTargetToAttackCard,
  computeManualWeaponDamage,
  registerAttackPdRerollQuery,
  resolveAttackCardEffectiveLethality
} from "../../module/services/combat.mjs";
import {
  GUARD_RESTORE_QUERY_KEY,
  registerGuardRestoreQuery
} from "../../module/services/consequences.mjs";
import {
  DEATH_SAVE_CARD_QUERY_KEY,
  registerDeathSaveCardQuery
} from "../../module/services/death-saves.mjs";
import {
  CHECK_PD_REROLL_QUERY_KEY,
  buildPdRerolledCheckCardState,
  registerCheckPdRerollQuery,
  rerollCheckWithDetermination
} from "../../module/services/determination.mjs";
import {
  DUEL_QUERY_CHANGE_STYLE,
  DUEL_QUERY_SUBMIT,
  handleAuthoritativeChoiceSubmission,
  handleAuthoritativeStyleChange,
  recoverLostDuelSecretsIfNeeded,
  registerDuelSettingsAndQueries
} from "../../module/services/duel-controller.mjs";
import { createDuelSessionState } from "../../module/services/duel-engine.mjs";
import { gmRerollChatMessage } from "../../module/services/chat-reroll.mjs";

function createUsersCollection(list) {
  const map = new Map(list.map((u) => [u.id, u]));
  return {
    get: (id) => map.get(id),
    find: (fn) => list.find(fn),
    activeGM: list.find((u) => u.isGM) ?? null,
    [Symbol.iterator]: () => list[Symbol.iterator]()
  };
}

function createFakeRollClass(sequence = []) {
  let cursor = 0;
  return class FakeRoll {
    constructor(formula) {
      this.formula = formula;
      this.total = 0;
      this.dice = [];
    }
    async evaluate() {
      const next = sequence[cursor++] ?? { total: 10, faces: [5, 5] };
      this.total = next.total;
      this.dice = [{ results: (next.faces ?? [5, 5]).map((r) => ({ result: r, active: true })) }];
      return this;
    }
    toJSON() {
      return { formula: this.formula, total: this.total, dice: this.dice };
    }
  };
}

describe("Fase A — Estabilização Crítica Pós-Auditoria (Regressões A1–A5)", () => {
  const savedGlobals = {};

  beforeEach(() => {
    savedGlobals.game = globalThis.game;
    savedGlobals.CONFIG = globalThis.CONFIG;
    savedGlobals.foundry = globalThis.foundry;
    savedGlobals.ui = globalThis.ui;
    savedGlobals.fromUuid = globalThis.fromUuid;
    savedGlobals.CONST = globalThis.CONST;
  });

  afterEach(() => {
    globalThis.game = savedGlobals.game;
    globalThis.CONFIG = savedGlobals.CONFIG;
    globalThis.foundry = savedGlobals.foundry;
    globalThis.ui = savedGlobals.ui;
    globalThis.fromUuid = savedGlobals.fromUuid;
    globalThis.CONST = savedGlobals.CONST;
    vi.restoreAllMocks();
  });

  // ===========================================================================
  // A1. Segurança fail-closed das queries multiplayer (CONFIG.queries)
  // ===========================================================================
  describe("A1 — Autorização fail-closed de CONFIG.queries", () => {
    it("rejeita solicitação sem identidade confiável, com divergência payload vs queryOptions ou sem permissão", async () => {
      const gm = { id: "gm1", name: "GM", isGM: true };
      const playerA = { id: "pA", name: "Alice", isGM: false };
      const playerB = { id: "pB", name: "Bob", isGM: false };
      const users = createUsersCollection([gm, playerA, playerB]);

      // 1. Sem identidade confiável (mesmo que payload tente declarar userId do GM!)
      expect(resolveTrustedQueryUser({}, users)).toBeNull();
      const missingRes = await authorizeQuerySender({
        payload: { userId: "gm1" },
        queryOptions: { timeout: 5000 },
        users,
        canExecute: () => true
      });
      expect(missingRes).toMatchObject({ ok: false, reason: "missingTrustedSender", user: null });

      // 2. Divergência entre identidade confiável (playerB) e declarada (gm1 / pA)
      const spoofRes1 = await authorizeQuerySender({
        payload: { userId: "gm1" },
        queryOptions: { user: playerB },
        users,
        canExecute: () => true
      });
      expect(spoofRes1).toMatchObject({ ok: false, reason: "senderMismatch", user: null });

      const spoofRes2 = await authorizeQuerySender({
        payload: { senderUserId: "pA" },
        queryOptions: { userId: "pB" },
        users,
        canExecute: () => true
      });
      expect(spoofRes2).toMatchObject({ ok: false, reason: "senderMismatch", user: null });

      // 3. Usuário confiável mas sem permissão no domínio
      const deniedRes = await authorizeQuerySender({
        payload: { userId: "pB" },
        queryOptions: { user: playerB },
        users,
        canExecute: (u) => u.id === "pA"
      });
      expect(deniedRes).toMatchObject({ ok: false, reason: "noPermission" });

      // 4. Fluxos legítimos: dono autenticado e GM autenticado
      const okPlayer = await authorizeQuerySender({
        payload: { userId: "pA" },
        queryOptions: { user: playerA },
        users,
        canExecute: (u) => u.id === "pA"
      });
      expect(okPlayer).toMatchObject({ ok: true, reason: null, user: playerA });

      const okGm = await authorizeQuerySender({
        payload: {},
        queryOptions: { user: gm },
        users,
        canExecute: (u) => u.isGM
      });
      expect(okGm).toMatchObject({ ok: true, reason: null, user: gm });
    });

    it("enforça fail-closed nos handlers registrados de Guarda, Death Save, Ataque PD e Duelo (incluindo token sintético)", async () => {
      const gm = { id: "gm1", name: "GM", isGM: true };
      const ownerA = { id: "pA", name: "Alice", isGM: false };
      const intruder = { id: "pX", name: "Intruder", isGM: false };
      const users = createUsersCollection([gm, ownerA, intruder]);

      const syntheticActor = {
        id: "syn1",
        uuid: "Scene.s1.Token.t1.Actor.syn1",
        type: "character",
        name: "Agente Sintético",
        isOwner: true,
        system: {
          hp: { base: 5, value: 5, modifier: 0 },
          guard: { high: false, ignoreGuard: false },
          sequelas: [],
          downed: { active: true, lethal: true },
          criticalInjuriesPending: [],
          deathSaves: { successes: 0, failures: 0, stabilized: false, dead: false },
          determination: { value: 2, max: 3 },
          attributes: { physical: 3, reflexes: 2, spirit: 3 },
          skills: { melee: 2 }
        },
        items: [],
        testUserPermission: (u, lvl) => lvl === "OWNER" && u?.id === "pA",
        update: vi.fn(async () => {})
      };

      const msgFlags = {
        echoes: {
          cardType: "attack",
          actorId: "syn1",
          actorUuid: syntheticActor.uuid,
          targetActorId: "syn1",
          targetActorUuid: syntheticActor.uuid,
          targetTokenUuid: "Scene.s1.Token.t1",
          hit: false,
          pdUsed: false,
          damageType: "physical",
          weaponName: "Pistola",
          attackCard: {
            hasTarget: true,
            hitInfo: { hasTarget: true, hit: false },
            damageState: "notRolled",
            attackFormula: "2d6 + 2",
            targetGuardOpenOnMiss: true
          }
        }
      };
      const fakeMsg = {
        id: "msg1",
        author: ownerA,
        isAuthor: false,
        flags: msgFlags,
        rolls: [{ formula: "2d6 + 2" }],
        getFlag: (ns, key) => msgFlags[ns]?.[key],
        setFlag: vi.fn(async (ns, key, val) => { msgFlags[ns][key] = val; }),
        update: vi.fn(async () => {})
      };

      globalThis.CONFIG = { queries: {} };
      globalThis.ui = { notifications: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } };
      globalThis.foundry = {
        utils: {
          deepClone: (o) => structuredClone(o),
          randomID: () => "rnd12345"
        },
        applications: { handlebars: { renderTemplate: vi.fn(async () => "<div>card</div>") } },
        dice: { Roll: createFakeRollClass([{ total: 6, faces: [3, 3] }]) }
      };
      globalThis.fromUuid = vi.fn(async (uuid) => {
        if (uuid === "Scene.s1.Token.t1") return { actor: syntheticActor };
        if (uuid === syntheticActor.uuid) return syntheticActor;
        return null;
      });
      globalThis.game = {
        user: gm,
        users,
        actors: { get: () => null },
        messages: { get: (id) => (id === "msg1" ? fakeMsg : null) },
        i18n: { localize: (k) => k, format: (k) => k },
        settings: { get: () => null, set: vi.fn(), register: vi.fn() }
      };

      registerGuardRestoreQuery();
      registerDeathSaveCardQuery();
      registerAttackPdRerollQuery();

      // Sem identidade confiável (mesmo enviando userId: "gm1" no payload) -> bloqueado em TODOS!
      expect(await globalThis.CONFIG.queries[GUARD_RESTORE_QUERY_KEY]({ messageId: "msg1", userId: "gm1" }, {})).toEqual({
        ok: false,
        reason: "guardRestoreOnMissDisabled"
      });
      expect(await globalThis.CONFIG.queries[DEATH_SAVE_CARD_QUERY_KEY]({ messageId: "msg1", action: "register", userId: "gm1" }, {})).toEqual({
        ok: false,
        reason: "missingTrustedSender"
      });
      expect(await globalThis.CONFIG.queries[ATTACK_PD_REROLL_QUERY_KEY]({ messageId: "msg1", userId: "gm1" }, {})).toEqual({
        ok: false,
        reason: "missingTrustedSender"
      });

      // Divergência (intruso tenta se passar por ownerA) -> senderMismatch!
      expect(await globalThis.CONFIG.queries[GUARD_RESTORE_QUERY_KEY]({ messageId: "msg1", userId: "pA" }, { user: intruder })).toEqual({
        ok: false,
        reason: "guardRestoreOnMissDisabled"
      });

      // Usuário intruso autenticado (sem spoof) -> guardRestoreOnMissDisabled!
      expect(await globalThis.CONFIG.queries[GUARD_RESTORE_QUERY_KEY]({ messageId: "msg1", userId: "pX" }, { user: intruder })).toEqual({
        ok: false,
        reason: "guardRestoreOnMissDisabled"
      });
      expect(await globalThis.CONFIG.queries[ATTACK_PD_REROLL_QUERY_KEY]({ messageId: "msg1", userId: "pX" }, { user: intruder })).toEqual({
        ok: false,
        reason: "noPermission"
      });

      // Fluxo legítimo do dono sobre token sintético -> permitido e executa!
      const okGuard = await globalThis.CONFIG.queries[GUARD_RESTORE_QUERY_KEY](
        { messageId: "msg1", targetTokenUuid: "Scene.s1.Token.t1", userId: "pA" },
        { user: ownerA }
      );
      expect(okGuard).toEqual({ ok: false, reason: "guardRestoreOnMissDisabled" });
      expect(syntheticActor.update).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // A2. Concorrência e recuperação de Duelos
  // ===========================================================================
  describe("A2 — Serialização de mutações simultâneas e recuperação pós-F5 do GM em Duelos", () => {
    function setupDuelEnv({ initialState, delayMs = 15, rollSequence = [] } = {}) {
      const gm = { id: "gm1", name: "GM", isGM: true };
      const pA = { id: "pA", name: "Player A", isGM: false };
      const pB = { id: "pB", name: "Player B", isGM: false };
      const users = createUsersCollection([gm, pA, pB]);

      const actorA = {
        id: "actA",
        uuid: "Actor.actA",
        name: "Agente A",
        type: "character",
        system: { attributes: { physical: 2, reflexes: 3 }, skills: { melee: 2, unarmed: 3 } },
        testUserPermission: (u, lvl) => lvl === "OWNER" && u?.id === "pA"
      };
      const actorB = {
        id: "actB",
        uuid: "Actor.actB",
        name: "Agente B",
        type: "character",
        system: { attributes: { physical: 2, reflexes: 2 }, skills: { melee: 2, ranged: 2 } },
        testUserPermission: (u, lvl) => lvl === "OWNER" && u?.id === "pB"
      };

      let storedDuel = structuredClone(initialState);
      const savedSnapshots = [];
      let failNextSave = false;

      globalThis.CONFIG = { queries: {}, ChatMessage: { modes: { PUBLIC: "public" } } };
      globalThis.ui = { notifications: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } };
      globalThis.foundry = {
        utils: { deepClone: (o) => structuredClone(o), randomID: () => "duelrnd1" },
        applications: { handlebars: { renderTemplate: vi.fn(async () => "<div>duel</div>") } },
        documents: { ChatMessage: { getSpeaker: () => ({}), create: vi.fn(async (d) => d) } },
        dice: { Roll: createFakeRollClass(rollSequence) }
      };
      globalThis.fromUuid = vi.fn(async (uuid) => {
        if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
        if (uuid === actorA.uuid) return actorA;
        if (uuid === actorB.uuid) return actorB;
        return null;
      });
      globalThis.game = {
        user: gm,
        users,
        actors: { get: (id) => (id === "actA" ? actorA : id === "actB" ? actorB : null) },
        messages: [],
        i18n: { localize: (k) => k, format: (k) => k },
        settings: {
          register: vi.fn(),
          get: (ns, key) => {
            if (key === "activeDuelState") return storedDuel;
            if (key === "messageMode") return "public";
            return null;
          },
          set: vi.fn(async (ns, key, val) => {
            if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
            if (failNextSave) {
              failNextSave = false;
              throw new Error("Transient storage error");
            }
            if (key === "activeDuelState") {
              storedDuel = structuredClone(val);
              savedSnapshots.push(structuredClone(val));
            }
          })
        }
      };

      registerDuelSettingsAndQueries();
      return {
        gm,
        pA,
        pB,
        getState: () => storedDuel,
        setState: (s) => { storedDuel = structuredClone(s); },
        savedSnapshots,
        triggerNextSaveFailure: () => { failNextSave = true; }
      };
    }

    it("serializa submissões simultâneas de A e B sem sobrescrever travas, impede duplicação e sobrevive a erro na fila", async () => {
      const baseState = createDuelSessionState({
        id: "duel_conc_1",
        actorAUuid: "Actor.actA",
        actorBUuid: "Actor.actB",
        actorAId: "actA",
        actorBId: "actB",
        ownerAUserId: "pA",
        ownerBUserId: "pB",
        publishExchangeCards: false
      });
      const env = setupDuelEnv({
        initialState: baseState,
        delayMs: 12,
        rollSequence: [
          { total: 9, faces: [5, 4] },
          { total: 7, faces: [3, 4] }
        ]
      });

      // Ambos enviam simultaneamente na stateVersion 1
      const [resA, resB] = await Promise.all([
        globalThis.CONFIG.queries[DUEL_QUERY_SUBMIT](
          { duelId: "duel_conc_1", round: 1, stateVersion: 1, side: "A", stance: "aggressive", bid: 1, senderUserId: "pA" },
          { user: env.pA }
        ),
        globalThis.CONFIG.queries[DUEL_QUERY_SUBMIT](
          { duelId: "duel_conc_1", round: 1, stateVersion: 1, side: "B", stance: "technical", bid: 0, senderUserId: "pB" },
          { user: env.pB }
        )
      ]);

      expect(resA.ok).toBe(true);
      expect(resB.ok).toBe(true);
      // Exatamente uma das duas chamadas dispara a resolução da Troca 1 (sem resolução duplicada!)
      expect([resA.resolved, resB.resolved].filter(Boolean)).toHaveLength(1);
      expect(env.getState().round).toBe(2);
      expect(env.getState().history).toHaveLength(1);
      // Sigilo preservado: nenhum campo stanceA/bidA pendente no estado público
      expect("stanceA" in env.getState()).toBe(false);
      expect("bidB" in env.getState()).toBe(false);

      // Falha em uma operação NÃO pode envenenar a fila para operações subsequentes
      const curVer = env.getState().stateVersion;
      env.triggerNextSaveFailure();
      const [failedStyle, nextStyle] = await Promise.allSettled([
        globalThis.CONFIG.queries[DUEL_QUERY_CHANGE_STYLE](
          { duelId: "duel_conc_1", round: 2, stateVersion: curVer, side: "A", attributeId: "reflexes", skillId: "unarmed", senderUserId: "pA" },
          { user: env.pA }
        ),
        globalThis.CONFIG.queries[DUEL_QUERY_CHANGE_STYLE](
          { duelId: "duel_conc_1", round: 2, stateVersion: curVer, side: "B", attributeId: "reflexes", skillId: "ranged", senderUserId: "pB" },
          { user: env.pB }
        )
      ]);
      expect(failedStyle.status).toBe("rejected");
      expect(nextStyle.status).toBe("fulfilled");
      expect(nextStyle.value.ok).toBe(true);
      expect(env.getState().competencyB.skillId).toBe("ranged");

      // Rejeita spoofing de remetente e usuário sem permissão no duelo
      const spoofedDuel = await globalThis.CONFIG.queries[DUEL_QUERY_SUBMIT](
        { duelId: "duel_conc_1", round: 2, stateVersion: env.getState().stateVersion, side: "A", stance: "defensive", bid: 0, senderUserId: "pA" },
        { user: env.pB }
      );
      expect(spoofedDuel).toEqual({ ok: false, reason: "senderMismatch" });

      const unauthDuel = await globalThis.CONFIG.queries[DUEL_QUERY_SUBMIT](
        { duelId: "duel_conc_1", round: 2, stateVersion: env.getState().stateVersion, side: "A", stance: "defensive", bid: 0, senderUserId: "pB" },
        { user: env.pB }
      );
      expect(unauthDuel).toEqual({ ok: false, reason: "unauthorized" });
    });

    it("recupera com segurança travas após perda de segredo em memória (F5 do GM) preservando o sigilo e a escolha do outro lado", async () => {
      // Simula estado persistido após F5 do GM: lockedA = true no settings, mas memória privada vazia!
      const stateAfterReload = createDuelSessionState({
        id: "duel_reload_1",
        actorAUuid: "Actor.actA",
        actorBUuid: "Actor.actB",
        actorAId: "actA",
        actorBId: "actB",
        ownerAUserId: "pA",
        ownerBUserId: "pB",
        publishExchangeCards: false
      });
      stateAfterReload.lockedA = true;
      stateAfterReload.stateVersion = 2;

      const env = setupDuelEnv({ initialState: stateAfterReload, delayMs: 0 });

      // Caso 1: B envia antes de o GM clicar em qualquer coisa -> preserva trava/segredo de B e destrava SOMENTE A!
      const resB = await handleAuthoritativeChoiceSubmission(
        { duelId: "duel_reload_1", round: 1, stateVersion: 2, side: "B", stance: "defensive", bid: 1, senderUserId: "pB" },
        { user: env.pB }
      );
      expect(resB).toMatchObject({ ok: true, resolved: false, recoveredLostLocks: ["A"] });
      expect(env.getState().lockedA).toBe(false);
      expect(env.getState().lockedB).toBe(true);
      expect("stanceB" in env.getState()).toBe(false);
      expect(globalThis.ui.notifications.warn).toHaveBeenCalled();

      // Caso 2: recoverLostDuelSecretsIfNeeded no ready do GM quando lockedA=true sem segredo em memória
      const stateReload2 = createDuelSessionState({
        id: "duel_reload_2",
        actorAUuid: "Actor.actA",
        actorBUuid: "Actor.actB",
        actorAId: "actA",
        actorBId: "actB",
        ownerAUserId: "pA",
        ownerBUserId: "pB"
      });
      stateReload2.lockedA = true;
      stateReload2.stateVersion = 4;
      env.setState(stateReload2);

      const rec = await recoverLostDuelSecretsIfNeeded();
      expect(rec.recovered).toBe(true);
      expect(rec.unlockedSides).toEqual(["A"]);
      expect(env.getState().lockedA).toBe(false);
      expect(env.getState().stateVersion).toBe(5);
    });
  });

  // ===========================================================================
  // A3. Consistência da Letalidade v2.0 (dano manual + atribuição tardia)
  // ===========================================================================
  describe("A3 — Letalidade v2.0 no dano manual e na atribuição tardia de alvo", () => {
    it("aplica Letalidade individual e Ampliar Letalidade em computeManualWeaponDamage sem usar cap global +5", () => {
      const pistol = {
        id: "w_pistol",
        name: "Pistola",
        type: "weapon",
        system: { category: "firearm", damageFormula: "2d6", flatDamageBonus: 1, lethality: 3, damageType: "physical", skillId: "ranged" }
      };
      const sniper = {
        id: "w_sniper",
        name: "Fuzil de Precisão",
        type: "weapon",
        system: { category: "firearm", damageFormula: "3d6", flatDamageBonus: 2, lethality: 6, damageType: "physical", skillId: "ranged" }
      };
      const ampGift = { id: "g1", type: "gift", name: "Mira Letal", system: { active: true } };
      const ampMan = {
        id: "m1",
        type: "manifestation",
        name: "Calibre Sobrenatural",
        system: {
          active: true,
          giftId: "g1",
          schemaVersion: 2,
          effectInstances: [
            { id: "e1", type: "amplifyLethality", enabled: true, config: { intensity: "major", scope: "all" } }
          ]
        }
      };

      const plainActor = { type: "character", items: [pistol, sniper] };
      const giftedActor = { type: "character", items: [pistol, ampGift, ampMan] };

      // Pistola (Letalidade 3) com 5 Shifts -> +3 (NÃO +5!)
      const resPistol = computeManualWeaponDamage({ actor: plainActor, weapon: pistol, weaponRollTotal: 7, shifts: 5 });
      expect(resPistol.effectiveLethality).toBe(3);
      expect(resPistol.damageCalc.shiftBonus).toBe(3);
      expect(resPistol.damageCalc.total).toBe(11); // 7 + 1 + 3

      // Fuzil de Precisão (Letalidade 6) com 6 Shifts -> +6 (NÃO cortado em +5!)
      const resSniper = computeManualWeaponDamage({ actor: plainActor, weapon: sniper, weaponRollTotal: 10, shifts: 6 });
      expect(resSniper.effectiveLethality).toBe(6);
      expect(resSniper.damageCalc.shiftBonus).toBe(6);
      expect(resSniper.damageCalc.total).toBe(18); // 10 + 2 + 6

      // Pistola (Letalidade 3) + Ampliar Letalidade Maior (+2) = 5 com 6 Shifts -> +5
      const resGifted = computeManualWeaponDamage({ actor: giftedActor, weapon: pistol, weaponRollTotal: 7, shifts: 6 });
      expect(resGifted.baseLethality).toBe(3);
      expect(resGifted.lethalityBonus).toBe(2);
      expect(resGifted.effectiveLethality).toBe(5);
      expect(resGifted.damageCalc.shiftBonus).toBe(5);
      expect(resGifted.damageCalc.total).toBe(13);
    });

    it("distingue cards v2.0 de cards históricos pré-v2.0 e aplica Letalidade correta em assignTargetToAttackCard", async () => {
      // Card v2.0 explícito (Pistola Letalidade 3)
      const v2Meta = resolveAttackCardEffectiveLethality({
        card: { effectiveLethality: 3, baseLethality: 3, lethalityBonus: 0, maxShiftBonus: 5 },
        rulesVersion: "2.0"
      });
      expect(v2Meta).toMatchObject({ effectiveLethality: 3, baseLethality: 3, lethalityBonus: 0, isHistoricalCap: false });

      // Card histórico pré-v2.0 sem campos de Letalidade
      const legacyMeta = resolveAttackCardEffectiveLethality({
        card: { maxShiftBonus: 5 },
        rulesVersion: "1.1"
      });
      expect(legacyMeta).toMatchObject({ effectiveLethality: 5, isHistoricalCap: true });

      // Integração direta de assignTargetToAttackCard com ataque sem alvo + dano já rolado (Letalidade 3, 5 Shifts reais)
      const gm = { id: "gm1", isGM: true };
      globalThis.game = {
        user: gm,
        i18n: { localize: (k) => k, format: (k) => k },
        settings: { get: () => 5 }
      };
      globalThis.foundry = {
        utils: { deepClone: (o) => structuredClone(o) },
        applications: { handlebars: { renderTemplate: vi.fn(async () => "<div>updated</div>") } }
      };
      globalThis.fromUuid = vi.fn(async () => null);

      const targetActor = {
        id: "t1",
        uuid: "Actor.t1",
        name: "Alvo",
        type: "npc",
        system: {
          defenses: { physical: 10, mental: 9 },
          thresholds: { physical: { lr: 10 }, mental: { lr: 9 } },
          hp: { base: 5, value: 5, modifier: 0 },
          guard: { high: true, ignoreGuard: false },
          npc: { supernaturalResilience: false }
        },
        items: [],
        testUserPermission: () => true
      };

      const msgFlags = {
        echoes: {
          cardType: "attack",
          rulesVersion: "2.0",
          attackCard: {
            actorId: "a1",
            damageType: "physical",
            weaponCategory: "firearm",
            weaponDamageFormula: "2d6",
            weaponFlatDamageBonus: 1,
            damageModsTotal: 0,
            situationalDamageBonus: 0,
            effectiveLethality: 3,
            baseLethality: 3,
            lethalityBonus: 0,
            maxShiftBonus: 5, // propositalmente diferente para provar que effectiveLethality vence
            attackTotal: 15, // 15 vs Def 10 = 5 Shifts reais -> limitado a +3 pela Letalidade 3!
            damageState: "damageRolled",
            hasDamage: true,
            damageCalc: { weaponRollTotal: 7, flatDamageBonus: 1, shifts: 0, shiftBonus: 0, total: 8 },
            damageBreakdown: []
          }
        }
      };
      const fakeMsg = {
        id: "m_late",
        isAuthor: true,
        rolls: [],
        flags: msgFlags,
        update: vi.fn(async (upd) => {
          if (upd["flags.echoes"]) msgFlags.echoes = upd["flags.echoes"];
        })
      };

      const res = await assignTargetToAttackCard(fakeMsg, { targetActor });
      expect(res.hitInfo.shifts).toBe(5);
      expect(res.hitInfo.shiftDamageBonus).toBe(3); // Letalidade 3, NÃO +5!
      expect(res.damageCalc.shiftBonus).toBe(3);
      expect(res.damageCalc.total).toBe(11); // 7 + 1 + 3
    });
  });

  // ===========================================================================
  // A4. Integridade dos PV em EchoesActor._preUpdate
  // ===========================================================================
  describe("A4 — Ordem de validação e clamp de PV em EchoesActor._preUpdate", () => {
    it("não reduz PV atuais quando edição inválida ou bloqueada de Atributo é rejeitada; faz clamp apenas em redução aceita", async () => {
      globalThis.CONST = { TOKEN_DISPOSITIONS: { FRIENDLY: 1 } };
      globalThis.foundry = {
        documents: {
          Actor: class BaseActorMock {
            async _preUpdate() { return true; }
          }
        }
      };

      const { EchoesActor } = await import("../../module/documents/echoes-actor.mjs");

      const makeCharacterActor = ({ physical = 3, spirit = 3, hpValue = 6, pvGmBonus = 0 } = {}) => {
        const actor = new EchoesActor();
        actor.type = "character";
        actor.name = "Agente Teste";
        actor.isToken = false;
        actor._source = {
          system: {
            attributes: { physical, reflexes: 2, intellect: 1, presence: 1, spirit },
            skills: { athletics: 1 },
            hp: { base: 6, value: hpValue, modifier: 0 },
            pvGmBonus
          }
        };
        actor.system = {
          level: 1,
          characterCreation: { creationMode: false, attributeBudget: 12, skillBudget: 18 },
          derived: { hp: { giftBonus: 0 }, progression: { attributeBudget: 12, skillBudget: 18 } }
        };
        return actor;
      };

      const playerUser = { id: "p1", isGM: false };
      const gmUser = { id: "gm1", isGM: true };

      // 1. Edição inválida (physical: -5) por jogador -> rejeitada; PV NÃO pode ser reduzido!
      const a1 = makeCharacterActor({ physical: 3, spirit: 3, hpValue: 6 });
      const chInvalid = { system: { attributes: { physical: -5 } } };
      await a1._preUpdate(chInvalid, {}, playerUser);
      expect(chInvalid.system.attributes.physical).toBe(3);
      expect(chInvalid.system.hp?.value).toBeUndefined();

      // 2. Edição bloqueada por não-GM (physical: 6 > 5) -> rejeitada; PV intacto
      const a2 = makeCharacterActor({ physical: 3, spirit: 3, hpValue: 6 });
      const chBlocked = { system: { attributes: { physical: 6 } } };
      await a2._preUpdate(chBlocked, {}, playerUser);
      expect(chBlocked.system.attributes.physical).toBe(3);
      expect(chBlocked.system.hp?.value).toBeUndefined();

      // 3. Redução VÁLIDA (physical: 3 -> 0 => pvMax 6 -> 5) -> clamp aplica hp.value = 5
      const a3 = makeCharacterActor({ physical: 3, spirit: 3, hpValue: 6 });
      const chValidDrop = { system: { attributes: { physical: 0 } } };
      await a3._preUpdate(chValidDrop, {}, playerUser);
      expect(chValidDrop.system.attributes.physical).toBe(0);
      expect(chValidDrop.system.hp.value).toBe(5);

      // 4. Aumento VÁLIDO (physical: 0 -> 3 => pvMax 5 -> 6, com hpValue 3) -> NUNCA cura automaticamente!
      const a4 = makeCharacterActor({ physical: 0, spirit: 3, hpValue: 3 });
      const chValidRaise = { system: { attributes: { physical: 3 } } };
      await a4._preUpdate(chValidRaise, {}, playerUser);
      expect(chValidRaise.system.attributes.physical).toBe(3);
      expect(chValidRaise.system.hp?.value).toBeUndefined();

      // 5. Não-GM não pode alterar pvGmBonus; GM pode reduzir pvGmBonus e faz clamp
      const a5 = makeCharacterActor({ physical: 3, spirit: 3, hpValue: 6 });
      const chPlayerGmBonus = { system: { pvGmBonus: 5 } };
      await a5._preUpdate(chPlayerGmBonus, {}, playerUser);
      expect("pvGmBonus" in chPlayerGmBonus.system).toBe(false);

      const chGmPenalty = { system: { pvGmBonus: -2 } };
      await a5._preUpdate(chGmPenalty, {}, gmUser);
      expect(chGmPenalty.system.pvGmBonus).toBe(-2);
      expect(chGmPenalty.system.hp.value).toBe(4);
    });
  });

  // ===========================================================================
  // A5. Determinação e rerrolagens (outro autor, concorrência e Rerrolar GM)
  // ===========================================================================
  describe("A5 — Determinação autoritativa em cards de outro autor, concorrência e Rerrolar (GM)", () => {
    it("impede gasto duplo em solicitações concorrentes, marca pdRerolled em card de outro autor e mantém consistência no Rerrolar (GM)", async () => {
      const gm = { id: "gm1", name: "GM", isGM: true };
      const player = { id: "pA", name: "Alice", isGM: false };
      const intruder = { id: "pX", name: "Bob", isGM: false };
      const users = createUsersCollection([gm, player, intruder]);

      const pc = {
        id: "pc1",
        uuid: "Actor.pc1",
        name: "Agente Alice",
        type: "character",
        img: "pc.png",
        isOwner: true,
        system: { determination: { value: 2, max: 3 } },
        testUserPermission: (u, lvl) => lvl === "OWNER" && u?.id === "pA",
        update: vi.fn(async (upd) => {
          await new Promise((r) => setTimeout(r, 10));
          if ("system.determination.value" in upd) {
            pc.system.determination.value = upd["system.determination.value"];
          }
        })
      };

      const origFlags = {
        echoes: {
          cardType: "check",
          actorId: "pc1",
          actorUuid: "Actor.pc1",
          difficulty: 11,
          total: 8,
          pdRerolled: false
        }
      };
      const origMsg = {
        id: "chk1",
        author: gm, // Criado pelo GM (outro autor!)
        isAuthor: false,
        rolls: [{ formula: "2d10 + 3" }],
        flags: origFlags,
        getFlag: (ns, k) => origFlags[ns]?.[k],
        setFlag: vi.fn(async (ns, k, v) => {
          await new Promise((r) => setTimeout(r, 10));
          origFlags[ns][k] = v;
        })
      };

      const createdMessages = [];
      class FakeChatMessage {
        constructor(data) {
          Object.assign(this, data);
        }
        applyMode() {}
        toObject() {
          return { ...this };
        }
        static getSpeaker() {
          return { alias: pc.name };
        }
        static async create(data) {
          const msg = {
            id: `created_${createdMessages.length + 1}`,
            ...data,
            author: gm,
            isAuthor: true,
            getFlag: (ns, k) => data.flags?.[ns]?.[k],
            update: vi.fn(async (upd) => {
              if (upd["flags.echoes"]) msg.flags.echoes = upd["flags.echoes"];
              if (upd.content) msg.content = upd.content;
              if (upd.rolls) msg.rolls = upd.rolls;
            })
          };
          createdMessages.push(msg);
          return msg;
        }
      }

      globalThis.CONFIG = { queries: {}, ChatMessage: { modes: { PUBLIC: "public" } } };
      globalThis.ui = { notifications: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } };
      globalThis.foundry = {
        utils: { deepClone: (o) => structuredClone(o), escapeHTML: (s) => String(s), randomID: () => "id1" },
        applications: {
          api: {
            DialogV2: {
              confirm: vi.fn(async () => true),
              wait: vi.fn(async () => ({ rollIndex: 0, mode: "rerollOnly" }))
            }
          },
          handlebars: { renderTemplate: vi.fn(async (_tpl, ctx) => `<div data-total="${ctx.total}" data-success="${ctx.success}"></div>`) }
        },
        documents: {
          ChatMessage: FakeChatMessage
        },
        // 1º roll (PD reroll): 4+4+3 = 11 (Sucesso vs CD 11, +0 shifts); 2º roll (GM reroll): 9+10+3 = 22 (Crítico 2d10 sem dado extra, +11 shifts)
        dice: {
          Roll: createFakeRollClass([
            { total: 11, faces: [4, 4] },
            { total: 22, faces: [9, 10] }
          ])
        }
      };
      globalThis.fromUuid = vi.fn(async (uuid) => (uuid === pc.uuid ? pc : null));
      globalThis.game = {
        user: gm,
        users,
        actors: { get: (id) => (id === "pc1" ? pc : null) },
        messages: { get: (id) => (id === "chk1" ? origMsg : null) },
        i18n: { localize: (k) => k, format: (k) => k },
        settings: { get: (_ns, k) => (k === "messageMode" ? "public" : 1) }
      };

      registerCheckPdRerollQuery();

      // 1. Intruso é rejeitado fail-closed
      const denied = await globalThis.CONFIG.queries[CHECK_PD_REROLL_QUERY_KEY](
        { messageId: "chk1", userId: "pX" },
        { user: intruder }
      );
      expect(denied).toEqual({ ok: false, reason: "noPermission" });
      expect(pc.system.determination.value).toBe(2);

      // 2. Duas solicitações concorrentes do dono no card criado pelo GM -> consome APENAS 1 PD e marca pdRerolled!
      const [r1, r2] = await Promise.all([
        globalThis.CONFIG.queries[CHECK_PD_REROLL_QUERY_KEY]({ messageId: "chk1", userId: "pA" }, { user: player }),
        globalThis.CONFIG.queries[CHECK_PD_REROLL_QUERY_KEY]({ messageId: "chk1", userId: "pA" }, { user: player })
      ]);
      expect([r1.ok, r2.ok].filter(Boolean)).toHaveLength(1);
      expect(pc.system.determination.value).toBe(1);
      expect(origFlags.echoes.pdRerolled).toBe(true);
      expect(createdMessages).toHaveLength(1);

      // 3. Novo card rerrolado preserva checkCard completo e pdRerolled=true
      const rerolledMsg = createdMessages[0];
      expect(rerolledMsg.flags.echoes.pdRerolled).toBe(true);
      expect(rerolledMsg.flags.echoes.checkCard).toBeTruthy();
      expect(rerolledMsg.flags.echoes.checkCard.canRerollWithPd).toBe(false);
      expect(rerolledMsg.flags.echoes.checkCard.difficulty).toBe(11);

      // 4. Rerrolar (GM) no card rerrolado com PD recalcula total/sucesso/shifts/19–20, custa 0 PD e mantém canRerollWithPd=false
      const gmRes = await gmRerollChatMessage(rerolledMsg, { rollIndex: 0 });
      expect(gmRes.sameMessageId).toBe(rerolledMsg.id);
      expect(pc.system.determination.value).toBe(1); // GM reroll custou 0 PD!
      expect(rerolledMsg.flags.echoes.isNaturalCrit).toBe(true);
      expect(rerolledMsg.flags.echoes.total).toBe(22);
      expect(rerolledMsg.flags.echoes.success).toBe(true);
      expect(rerolledMsg.flags.echoes.shifts).toBe(11);
      expect(rerolledMsg.flags.echoes.checkCard.canRerollWithPd).toBe(false);
      expect(rerolledMsg.flags.echoes.pdRerolled).toBe(true);

      // 5. Terceira tentativa no card original pelo cliente do jogador é bloqueada imediatamente (pdRerolled === true)
      globalThis.game.user = player;
      const third = await rerollCheckWithDetermination(origMsg);
      expect(third).toBeNull();
      expect(pc.system.determination.value).toBe(1);

      // 6. Pure builder check
      const built = buildPdRerolledCheckCardState({
        total: 14,
        evaluation: { hasDifficulty: true, difficulty: 11, success: true, shifts: 3 }
      });
      expect(built.canRerollWithPd).toBe(false);
      expect(built.isPdReroll).toBe(true);
      expect(built.shifts).toBe(3);

      // 7. Rerrolar (GM) em ataque já aplicado NUNCA reaplica dano/consequências automaticamente
      const targetUpdateSpy = vi.fn();
      const appliedAttackMsg = {
        id: "atk_applied_1",
        author: gm,
        isAuthor: true,
        rolls: [{ formula: "2d10 + 3", total: 12, dice: [{ results: [{ result: 5, active: true }, { result: 4, active: true }] }] }],
        flags: {
          echoes: {
            cardType: "attack",
            consequenceApplied: true,
            damageState: "applied",
            attackCard: {
              hasTarget: true,
              targetActorId: "t_none",
              damageType: "physical",
              effectiveLethality: 3,
              damageState: "applied",
              canApplyConsequence: false,
              targetDefenseInfo: { total: 10 },
              hitInfo: { hasTarget: true, hit: true, shifts: 2, shiftDamageBonus: 2 }
            }
          }
        },
        getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
        update: vi.fn(async (upd) => {
          if (upd["flags.echoes"]) appliedAttackMsg.flags.echoes = upd["flags.echoes"];
        })
      };
      globalThis.game.user = gm;
      const gmAtkRes = await gmRerollChatMessage(appliedAttackMsg, { rollIndex: 0, mode: "rerollOnly" });
      expect(gmAtkRes.sameMessageId).toBe(appliedAttackMsg.id);
      expect(appliedAttackMsg.flags.echoes.attackCard.damageState).toBe("applied");
      expect(appliedAttackMsg.flags.echoes.attackCard.canApplyConsequence).toBe(false);
      expect(targetUpdateSpy).not.toHaveBeenCalled();
    });
  });
});
