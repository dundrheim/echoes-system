import { SYSTEM_ID, RULES, DUEL_STANCES, DUEL_BIDS } from "../constants.mjs";
import { ECHOES_CONFIG } from "../config.mjs";
import {
  BID_CONFIG,
  buildExchangeNarrativeSummary,
  createDuelSessionState,
  isLegacy2d6DuelState,
  normalizeDuelTensionLimit,
  resolveDuelExchange,
  resolveDuelTiebreaker,
  validateChoiceSubmission,
  validateCompetencyChange
} from "./duel-engine.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import { resolveActorLucidity } from "./calculations.mjs";
import { applyLucidityLoss } from "./mental-health.mjs";
import { authorizeQuerySender } from "./query-auth.mjs";
import { resolveLiveActorSync, resolveLiveDisplayName } from "./rename-sync.mjs";
import { buildCheckFormula, evaluateNatural2d10Faces } from "./rolls.mjs";

/**
 * Controlador Autoritativo Multiplayer de Duelos 2.0 (Foundry VTT v14 / Echoes v3.0).
 *
 * Arquitetura de Segurança (SPEC §16.1 & §16.8):
 * - Estado público (`activeDuelState` em game.settings world-scoped) JAMAIS contém
 *   `stance` ou `bid` pendentes antes da revelação simultânea!
 * - Escolhas secretas dos jogadores são enviadas ponto-a-ponto ao GM ativo via
 *   `activeGM.query("echoes.duelSubmitChoice", payload)` (API nativa v14 `CONFIG.queries`).
 *   Nenhum outro jogador recebe o pacote de escolha do adversário.
 * - O GM mantém as escolhas pendentes exclusivamente em memória privada (`gmSecretChoices`),
 *   valida permissão real do usuário + `stateVersion`, recomputa bônus a partir dos Actors
 *   reais no GM, rola `foundry.dice.Roll("2d10")` e grava o resultado atômico.
 * - Suporta reconexão/F5 (reidratação automática do estado público) e controles GM de
 *   recuperação/ajuste/cancelamento caso um participante desconecte.
 */

const DUEL_SETTING_KEY = "activeDuelState";
export const DUEL_QUERY_SUBMIT = `${SYSTEM_ID}.duelSubmitChoice`;
export const DUEL_QUERY_CHANGE_STYLE = `${SYSTEM_ID}.duelChangeAttackStyle`;

/** @type {Map<string, { A?: object, B?: object }>} Memória estritamente privada do cliente GM */
const gmSecretChoices = new Map();

/** @type {Set<string>} Trava anti-duplicação de resolução de rodada no GM */
const gmResolvingLocks = new Set();

/** @type {Map<string, Promise<void>>} Fila serializada por duelo para evitar corridas check-then-write no GM */
const gmDuelQueues = new Map();

/** @type {Map<string, number>} Última stateVersion de reset/ajuste GM por duelo (invalida submissões anteriores) */
const gmResetVersionByDuel = new Map();

/**
 * Serializa mutações autoritativas do mesmo duelo no cliente GM.
 * Falhas em uma tarefa nunca envenenam a fila de tarefas subsequentes.
 */
function enqueueDuelMutation(duelId, task) {
  const key = String(duelId || "__active__");
  const prev = gmDuelQueues.get(key) ?? Promise.resolve();
  const run = prev.catch(() => {}).then(() => task());
  const tail = run.catch(() => {});
  gmDuelQueues.set(key, tail);
  tail.finally(() => {
    if (gmDuelQueues.get(key) === tail) {
      gmDuelQueues.delete(key);
    }
  });
  return run;
}

/** @type {Set<string>} Idempotência de cards de Troca publicados no chat (duelId:rN) */
const gmPostedExchangeIds = new Set();

/** @type {Set<string>} Sessões que o cliente fechou manualmente (evita reabrir sem novo toggle) */
const clientDismissedBroadcastIds = new Set();

let broadcastOpenHandler = null;
let lastObservedShowToAll = false;

export function registerDuelBroadcastOpenHandler(fn) {
  broadcastOpenHandler = typeof fn === "function" ? fn : null;
}

export function markDuelBroadcastDismissed(duelId) {
  if (duelId) clientDismissedBroadcastIds.add(String(duelId));
}

function maybeOpenArenaForBroadcast(state, { forceOnToggle = false } = {}) {
  const show = Boolean(state?.showToAll) && state.status !== "cancelled";
  const toggledOn = show && !lastObservedShowToAll;
  lastObservedShowToAll = show;

  if (!show || !broadcastOpenHandler) return;
  if (toggledOn || forceOnToggle) {
    clientDismissedBroadcastIds.delete(String(state.id));
  }
  if (!clientDismissedBroadcastIds.has(String(state.id))) {
    try {
      broadcastOpenHandler(state);
    } catch (err) {
      console.error("Echoes | Erro ao abrir Arena de Duelo em modo broadcast:", err);
    }
  }
}

export function checkBroadcastDuelOnReady() {
  if (game.user?.isGM) {
    void recoverLostDuelSecretsIfNeeded();
  }
  const state = getActiveDuelState();
  if (state?.showToAll && state.status !== "cancelled") {
    maybeOpenArenaForBroadcast(state, { forceOnToggle: false });
  }
}

const listeners = new Set();

export function onDuelStateChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function notifyDuelStateListeners(state) {
  for (const cb of listeners) {
    try {
      cb(state);
    } catch (err) {
      console.error("Echoes | Erro em listener de duelo:", err);
    }
  }
}

export function getActiveDuelState() {
  try {
    return game.settings.get(SYSTEM_ID, DUEL_SETTING_KEY) ?? null;
  } catch {
    return null;
  }
}

async function saveActiveDuelState(state) {
  if (!game.user?.isGM) {
    throw new Error("Apenas o GM pode persistir o estado autoritativo do Duelo.");
  }
  const cloned = state ? foundry.utils.deepClone(state) : null;
  await game.settings.set(SYSTEM_ID, DUEL_SETTING_KEY, cloned);
  notifyDuelStateListeners(cloned);
  return cloned;
}

export function getConfiguredDuelTensionLimit() {
  try {
    const val = game?.settings?.get(SYSTEM_ID, "duelTensionLimit");
    return normalizeDuelTensionLimit(val);
  } catch {
    // fallback fora do Foundry
  }
  return RULES.duelTensionDefault;
}

export function registerDuelSettingsAndQueries() {
  game.settings.register(SYSTEM_ID, "duelTensionLimit", {
    name: "ECHOES.Settings.duelTensionLimit.name",
    hint: "ECHOES.Settings.duelTensionLimit.hint",
    scope: "world",
    config: false,
    type: Number,
    default: RULES.duelTensionDefault,
    choices: {
      [RULES.duelTensionDefault]: "ECHOES.Settings.duelTensionLimit.standard",
      [RULES.duelTensionShort]: "ECHOES.Settings.duelTensionLimit.short"
    }
  });

  game.settings.register(SYSTEM_ID, DUEL_SETTING_KEY, {
    name: "Estado Ativo do Duelo Echoes",
    scope: "world",
    config: false,
    type: Object,
    default: null,
    onChange: (value) => {
      const next = value ?? null;
      notifyDuelStateListeners(next);
      maybeOpenArenaForBroadcast(next);
    }
  });

  // Ponto-a-ponto v14: jogador envia escolha secreta diretamente para o GM ativo (sem broadcast!)
  CONFIG.queries[DUEL_QUERY_SUBMIT] = async (queryData, queryOptions = {}) => {
    if (!game.user?.isGM) {
      return { ok: false, reason: "notGM" };
    }
    return handleAuthoritativeChoiceSubmission(queryData, queryOptions);
  };

  // Ponto-a-ponto v14: jogador altera estilo de ataque (Atributo + Skill) antes de travar a Troca
  CONFIG.queries[DUEL_QUERY_CHANGE_STYLE] = async (queryData, queryOptions = {}) => {
    if (!game.user?.isGM) {
      return { ok: false, reason: "notGM" };
    }
    return handleAuthoritativeStyleChange(queryData, queryOptions);
  };
}

/**
 * Resolve o Actor real a partir de UUID ou ID.
 */
async function resolveActor(uuid, fallbackId) {
  if (uuid) {
    try {
      const doc = await fromUuid(uuid);
      if (doc?.actor) return doc.actor;
      if (doc) return doc;
    } catch {
      // fallback
    }
  }
  return fallbackId ? game.actors.get(fallbackId) ?? null : null;
}

/**
 * Calcula bônus real de competência diretamente a partir do Actor no GM (jamais confia no cliente).
 */
export function computeDuelCompetencyBonus(actor, { attributeId = "physical", skillId = "melee", npcBonus = null } = {}) {
  if (!actor) return { bonus: 0, label: "—" };
  if (actor.type === "npc") {
    const firstWeapon = actor.items.find((i) => i.type === "weapon");
    const bonus = npcBonus !== null && npcBonus !== undefined
      ? Math.trunc(Number(npcBonus) || 0)
      : Math.trunc(Number(firstWeapon?.system?.attackBonus ?? actor.system.initiativeBonus ?? 2));
    return {
      bonus,
      label: game.i18n.format("ECHOES.PhaseG.npcCompetencyLabel", { bonus: bonus >= 0 ? `+${bonus}` : `${bonus}` })
    };
  }
  const attrVal = Number(actor.system?.attributes?.[attributeId]) || 0;
  const skillVal = Number(actor.system?.skills?.[skillId]) || 0;
  const attrLbl = game.i18n.localize(`ECHOES.Attributes.${attributeId}.short`);
  const skillLbl = game.i18n.localize(`ECHOES.Skills.${skillId}`);
  return {
    bonus: attrVal + skillVal,
    label: `${attrLbl} (${attrVal}) + ${skillLbl} (${skillVal})`
  };
}

function getSecretBucketKey(duelId, round) {
  return `${duelId}::r${round}`;
}

function extractDieFaces(roll) {
  const faces = [];
  for (const die of roll.dice ?? []) {
    for (const r of die.results ?? []) {
      if (r.active !== false) faces.push(r.result);
    }
  }
  return faces;
}

/**
 * Verifica se um usuário tem permissão legítima para controlar um lado (`A` ou `B`) do duelo.
 */
export async function canUserControlDuelSide(user, state, side) {
  if (!user || !state) return false;
  if (user.isGM) return true;
  const ownerId = side === "A" ? state.ownerAUserId : state.ownerBUserId;
  if (ownerId && ownerId === user.id) return true;
  const actorUuid = side === "A" ? state.actorAUuid : state.actorBUuid;
  const actorId = side === "A" ? state.actorAId : state.actorBId;
  const actor = await resolveActor(actorUuid, actorId);
  if (!actor) return false;
  return actor.testUserPermission(user, "OWNER");
}

/**
 * Inicia um novo Duelo (somente GM inicia sessão autoritativa).
 * Rola Iniciativa-base uma única vez no início do duelo para ambos participantes.
 */
export async function startDuelSession({
  actorA,
  actorB,
  attributeA = "physical",
  skillA = "melee",
  attributeB = "physical",
  skillB = "melee",
  ownerAUserId = "",
  ownerBUserId = "",
  showToAll = false,
  publishExchangeCards = true
} = {}) {
  if (!game.user?.isGM) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseG.errors.gmOnlyStart"));
    return null;
  }
  if (!actorA || !actorB || actorA.uuid === actorB.uuid) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseG.errors.needTwoActors"));
    return null;
  }

  // Rola Iniciativa-base 1x no início do duelo em 2d10
  const initBonusA = Number(actorA.getRollData?.()?.initiativeBonus) || 0;
  const initBonusB = Number(actorB.getRollData?.()?.initiativeBonus) || 0;
  const initRollA = new foundry.dice.Roll(buildCheckFormula([initBonusA]));
  const initRollB = new foundry.dice.Roll(buildCheckFormula([initBonusB]));
  await initRollA.evaluate();
  await initRollB.evaluate();

  const compA = computeDuelCompetencyBonus(actorA, { attributeId: attributeA, skillId: skillA });
  const compB = computeDuelCompetencyBonus(actorB, { attributeId: attributeB, skillId: skillB });

  // Detecta proprietário jogador padrão (se não informado explicitamente)
  const detectPlayerOwner = (actor) => {
    const player = Array.from(game.users ?? []).find(
      (u) => !u.isGM && actor.testUserPermission(u, "OWNER")
    );
    return player?.id ?? "";
  };

  const session = createDuelSessionState({
    id: `duel_${foundry.utils.randomID(8)}`,
    actorAUuid: actorA.uuid,
    actorBUuid: actorB.uuid,
    actorAId: actorA.id,
    actorBId: actorB.id,
    actorAName: actorA.name,
    actorBName: actorB.name,
    actorAImg: actorA.img,
    actorBImg: actorB.img,
    tokenAUuid: actorA.token?.uuid ?? (actorA.isToken ? actorA.parent?.uuid : null) ?? null,
    tokenBUuid: actorB.token?.uuid ?? (actorB.isToken ? actorB.parent?.uuid : null) ?? null,
    ownerAUserId: ownerAUserId || detectPlayerOwner(actorA),
    ownerBUserId: ownerBUserId || detectPlayerOwner(actorB),
    baseInitiativeA: initRollA.total,
    baseInitiativeB: initRollB.total,
    competencyA: { attributeId: attributeA, skillId: skillA, ...compA },
    competencyB: { attributeId: attributeB, skillId: skillB, ...compB },
    showToAll: Boolean(showToAll),
    publishExchangeCards: publishExchangeCards !== false,
    rulesVersion: "3.1",
    tensionLimit: getConfiguredDuelTensionLimit(),
    momentumMax: RULES.duelMomentumMax
  });

  gmSecretChoices.clear();
  gmResolvingLocks.clear();
  gmPostedExchangeIds.clear();
  gmResetVersionByDuel.set(session.id, session.stateVersion);
  await saveActiveDuelState(session);

  await postDuelSummaryChat(session, {
    eventType: "started",
    headline: game.i18n.format("ECHOES.PhaseG.chatStarted", {
      a: actorA.name,
      b: actorB.name
    })
  });

  return session;
}

/**
 * Envia escolha secreta de postura + aposta para o GM autoritativo:
 * - Se for o próprio GM, processa localmente em memória privada.
 * - Se for um Jogador, envia via query ponto-a-ponto v14 (`activeGM.query`) — SEM broadcast!
 */
export async function submitDuelSecretChoice({ side, stance, bid }) {
  const state = getActiveDuelState();
  if (!state) return { ok: false, reason: "noActiveDuel" };
  if (isLegacy2d6DuelState(state)) {
    ui?.notifications?.warn?.(game.i18n.localize("ECHOES.PhaseG.errors.legacy2d6DuelBlocked"));
    return { ok: false, reason: "legacy2d6DuelBlocked" };
  }

  const payload = {
    duelId: state.id,
    round: state.round,
    stateVersion: state.stateVersion,
    side,
    stance,
    bid: Math.trunc(Number(bid)),
    senderUserId: game.user.id
  };

  if (game.user.isGM) {
    return handleAuthoritativeChoiceSubmission(payload, { user: game.user });
  }

  const activeGM = game.users.activeGM;
  if (!activeGM) {
    ui.notifications.error(game.i18n.localize("ECHOES.PhaseG.errors.noActiveGM"));
    return { ok: false, reason: "noActiveGM" };
  }

  return activeGM.query(DUEL_QUERY_SUBMIT, payload);
}

/**
 * Solicita alteração de estilo de ataque (Atributo + Skill) para a próxima Troca / Troca aberta,
 * respeitando permissões e bloqueando alterações retroativas após travar escolha.
 */
export async function submitDuelAttackStyleChange({ side, attributeId, skillId }) {
  const state = getActiveDuelState();
  if (!state) return { ok: false, reason: "noActiveDuel" };
  if (isLegacy2d6DuelState(state)) {
    ui?.notifications?.warn?.(game.i18n.localize("ECHOES.PhaseG.errors.legacy2d6DuelBlocked"));
    return { ok: false, reason: "legacy2d6DuelBlocked" };
  }

  const payload = {
    duelId: state.id,
    round: state.round,
    stateVersion: state.stateVersion,
    side,
    attributeId,
    skillId,
    senderUserId: game.user.id
  };

  if (game.user.isGM) {
    return handleAuthoritativeStyleChange(payload, { user: game.user });
  }

  const activeGM = game.users.activeGM;
  if (!activeGM) {
    ui.notifications.error(game.i18n.localize("ECHOES.PhaseG.errors.noActiveGM"));
    return { ok: false, reason: "noActiveGM" };
  }

  return activeGM.query(DUEL_QUERY_CHANGE_STYLE, payload);
}

/**
 * Recuperação segura após recarregamento do cliente GM (F5):
 * detecta travas marcadas em `activeDuelState` sem escolha secreta correspondente em memória
 * e reabre APENAS as travas afetadas, preservando qualquer escolha ainda em memória e o sigilo.
 */
export async function recoverLostDuelSecretsIfNeeded() {
  if (!game.user?.isGM) return { recovered: false, unlockedSides: [] };
  const initial = getActiveDuelState();
  if (!initial || initial.status !== "waiting") {
    return { recovered: false, unlockedSides: [] };
  }

  return enqueueDuelMutation(initial.id, async () => {
    const state = getActiveDuelState();
    if (!state || state.status !== "waiting") {
      return { recovered: false, unlockedSides: [] };
    }

    const key = getSecretBucketKey(state.id, state.round);
    const bucket = gmSecretChoices.get(key) ?? {};
    const unlockedSides = [];
    if (state.lockedA && !bucket.A) unlockedSides.push("A");
    if (state.lockedB && !bucket.B) unlockedSides.push("B");

    if (unlockedSides.length === 0) {
      return { recovered: false, unlockedSides: [] };
    }

    const nextState = {
      ...state,
      lockedA: Boolean(state.lockedA && bucket.A),
      lockedB: Boolean(state.lockedB && bucket.B),
      stateVersion: state.stateVersion + 1
    };
    gmResetVersionByDuel.set(state.id, nextState.stateVersion);
    await saveActiveDuelState(nextState);
    ui.notifications?.warn?.(game.i18n.localize("ECHOES.PhaseG.errors.recoveredLostLocks"));
    return { recovered: true, unlockedSides, state: nextState };
  });
}

function buildEffectivePayloadForQueuedMutation(state, payload, wasFreshOnArrival) {
  if (!wasFreshOnArrival || !state || !payload) return payload;
  if (state.status !== "waiting" || state.id !== payload.duelId || Number(payload.round) !== state.round) {
    return payload;
  }
  const resetFloor = gmResetVersionByDuel.get(state.id) ?? 0;
  if (payload.stateVersion !== undefined && Number(payload.stateVersion) < resetFloor) {
    return payload;
  }
  return { ...payload, stateVersion: state.stateVersion };
}

export async function handleAuthoritativeStyleChange(payload = {}, queryOptions = {}) {
  if (!game.user?.isGM) return { ok: false, reason: "notGM" };

  const preQueueState = getActiveDuelState();
  const duelKey = payload?.duelId || preQueueState?.id || "__active__";
  const wasFreshOnArrival = Boolean(
    preQueueState
    && preQueueState.status === "waiting"
    && (!payload?.duelId || payload.duelId === preQueueState.id)
    && Number(payload?.round) === preQueueState.round
    && (payload?.stateVersion === undefined || Number(payload.stateVersion) === preQueueState.stateVersion)
  );

  return enqueueDuelMutation(duelKey, async () => {
    const state = getActiveDuelState();
    const effectivePayload = buildEffectivePayloadForQueuedMutation(state, payload, wasFreshOnArrival);
    const check = validateCompetencyChange(state, effectivePayload);
    if (!check.valid) {
      return { ok: false, reason: check.reason };
    }

    const auth = await authorizeQuerySender({
      payload,
      queryOptions,
      canExecute: (user) => canUserControlDuelSide(user, state, payload.side)
    });
    if (!auth.ok) {
      return { ok: false, reason: auth.reason === "noPermission" ? "unauthorized" : auth.reason };
    }
    if (isLegacy2d6DuelState(state)) {
      return { ok: false, reason: "legacy2d6DuelBlocked" };
    }

    const actor = await resolveActor(
      payload.side === "A" ? state.actorAUuid : state.actorBUuid,
      payload.side === "A" ? state.actorAId : state.actorBId
    );
    if (!actor) return { ok: false, reason: "noActiveDuel" };

    const comp = computeDuelCompetencyBonus(actor, {
      attributeId: payload.attributeId,
      skillId: payload.skillId
    });
    const nextCompetency = {
      attributeId: payload.attributeId,
      skillId: payload.skillId,
      ...comp
    };

    const nextState = {
      ...state,
      ...(payload.side === "A" ? { competencyA: nextCompetency } : { competencyB: nextCompetency }),
      stateVersion: state.stateVersion + 1
    };
    await saveActiveDuelState(nextState);
    return { ok: true, competency: nextCompetency };
  });
}

/**
 * Processamento autoritativo EXCLUSIVO no cliente GM:
 * serializa mutações por duelo, relê o estado vigente dentro da seção crítica, valida identidade
 * confiável + permissão + versão, guarda escolha em memória privada, trata perda de segredo após F5
 * e resolve automaticamente quando ambos travarem.
 */
export async function handleAuthoritativeChoiceSubmission(payload = {}, queryOptions = {}) {
  if (!game.user?.isGM) return { ok: false, reason: "notGM" };

  const preQueueState = getActiveDuelState();
  const duelKey = payload?.duelId || preQueueState?.id || "__active__";
  const wasFreshOnArrival = Boolean(
    preQueueState
    && preQueueState.status === "waiting"
    && (!payload?.duelId || payload.duelId === preQueueState.id)
    && Number(payload?.round) === preQueueState.round
    && (payload?.stateVersion === undefined || Number(payload.stateVersion) === preQueueState.stateVersion)
  );

  return enqueueDuelMutation(duelKey, async () => {
    const state = getActiveDuelState();
    const effectivePayload = buildEffectivePayloadForQueuedMutation(state, payload, wasFreshOnArrival);
    const check = validateChoiceSubmission(state, effectivePayload);
    if (!check.valid) {
      return { ok: false, reason: check.reason };
    }

    const auth = await authorizeQuerySender({
      payload,
      queryOptions,
      canExecute: (user) => canUserControlDuelSide(user, state, payload.side)
    });
    if (!auth.ok) {
      return { ok: false, reason: auth.reason === "noPermission" ? "unauthorized" : auth.reason };
    }
    if (isLegacy2d6DuelState(state)) {
      return { ok: false, reason: "legacy2d6DuelBlocked" };
    }

    const key = getSecretBucketKey(state.id, state.round);
    if (!gmSecretChoices.has(key)) {
      gmSecretChoices.set(key, {});
    }
    const bucket = gmSecretChoices.get(key);
    bucket[payload.side] = {
      stance: payload.stance,
      bid: Math.trunc(Number(payload.bid)),
      userId: auth.user.id
    };

    const otherSide = payload.side === "A" ? "B" : "A";
    const otherWasLocked = otherSide === "A" ? Boolean(state.lockedA) : Boolean(state.lockedB);
    const otherSecretLost = otherWasLocked && !bucket[otherSide];

    const nextLockedA = payload.side === "A" ? true : Boolean(state.lockedA && bucket.A);
    const nextLockedB = payload.side === "B" ? true : Boolean(state.lockedB && bucket.B);

    // Atualiza SOMENTE flags booleanas `lockedA` / `lockedB` (NUNCA stance/bid!)
    const lockedState = {
      ...state,
      lockedA: nextLockedA,
      lockedB: nextLockedB,
      stateVersion: state.stateVersion + 1
    };
    if (otherSecretLost) {
      gmResetVersionByDuel.set(state.id, lockedState.stateVersion);
    }
    await saveActiveDuelState(lockedState);

    if (otherSecretLost) {
      ui.notifications?.warn?.(game.i18n.localize("ECHOES.PhaseG.errors.recoveredLostLocks"));
      return { ok: true, resolved: false, recoveredLostLocks: [otherSide] };
    }

    // Se ambos travaram com escolhas íntegras, resolve simultaneamente com trava anti-corrida!
    if (nextLockedA && nextLockedB && bucket.A && bucket.B) {
      if (gmResolvingLocks.has(key)) {
        return { ok: true, resolved: false };
      }
      gmResolvingLocks.add(key);
      try {
        await resolveCurrentDuelRoundAuthoritative(lockedState, bucket.A, bucket.B);
        gmSecretChoices.delete(key);
      } finally {
        gmResolvingLocks.delete(key);
      }
      return { ok: true, resolved: true };
    }

    return { ok: true, resolved: false };
  });
}

async function resolveCurrentDuelRoundAuthoritative(state, choiceA, choiceB) {
  if (isLegacy2d6DuelState(state)) {
    return { state, result: null, blocked: true };
  }

  const actorA = await resolveActor(state.actorAUuid, state.actorAId);
  const actorB = await resolveActor(state.actorBUuid, state.actorBId);

  // Recomputa competência real no GM (jamais confia em cliente)
  const compA = computeDuelCompetencyBonus(actorA, state.competencyA);
  const compB = computeDuelCompetencyBonus(actorB, state.competencyB);

  const isV31 = state.rulesVersion !== "3.0";
  let effectiveBidA = Math.trunc(Number(choiceA.bid) || 0);
  let effectiveBidB = Math.trunc(Number(choiceB.bid) || 0);
  let collapseAfflictionA = false;
  let collapseAfflictionB = false;

  if (isV31) {
    const resolveVoluntaryDuelSpend = async (actor, bid, side) => {
      const cfg = BID_CONFIG[bid] ?? BID_CONFIG[0];
      const cost = cfg.lucidityCost;
      if (cost <= 0) return { effectiveBid: 0, collapseAffliction: false };
      const luc = resolveActorLucidity(actor);
      if (!luc || luc.value < cost || typeof actor?.update !== "function") {
        return { effectiveBid: 0, collapseAffliction: false };
      }
      const lossRes = await applyLucidityLoss(actor, {
        eventId: `duel:${state.id}:r${state.round}:${side}`,
        amount: cost,
        involuntary: false,
        duelContext: true
      });
      if (!lossRes?.applied) {
        return { effectiveBid: 0, collapseAffliction: false };
      }
      return {
        effectiveBid: bid,
        collapseAffliction: lossRes.outcome === "duelAffliction"
      };
    };

    const spendA = await resolveVoluntaryDuelSpend(actorA, effectiveBidA, "A");
    const spendB = await resolveVoluntaryDuelSpend(actorB, effectiveBidB, "B");
    effectiveBidA = spendA.effectiveBid;
    effectiveBidB = spendB.effectiveBid;
    collapseAfflictionA = spendA.collapseAffliction;
    collapseAfflictionB = spendB.collapseAffliction;
  }

  const rollA = new foundry.dice.Roll(RULES.resolutionDice);
  const rollB = new foundry.dice.Roll(RULES.resolutionDice);
  await rollA.evaluate();
  await rollB.evaluate();

  const facesA = extractDieFaces(rollA);
  const facesB = extractDieFaces(rollB);
  const natA = evaluateNatural2d10Faces(facesA);
  const natB = evaluateNatural2d10Faces(facesB);

  const rollsForChat = [rollA, rollB];

  const { state: resolvedState, result } = resolveDuelExchange(state, {
    stanceA: choiceA.stance,
    bidA: effectiveBidA,
    roll2d10A: rollA.total,
    facesA,
    competencyBonusA: compA.bonus,
    isNaturalCritA: natA.isNaturalCrit,
    isNaturalFumbleA: natA.isNaturalFumble,
    stanceB: choiceB.stance,
    bidB: effectiveBidB,
    roll2d10B: rollB.total,
    facesB,
    competencyBonusB: compB.bonus,
    isNaturalCritB: natB.isNaturalCrit,
    isNaturalFumbleB: natB.isNaturalFumble,
    collapseAfflictionA,
    collapseAfflictionB
  });

  await saveActiveDuelState(resolvedState);
  await postDuelExchangeChat(resolvedState, result, rollsForChat);
  return { state: resolvedState, result };
}

/**
 * Resolve Troca de Desempate em 2d10 (D5 — 10 Momentum simultâneos ou dupla exposição empatada).
 */
export async function runDuelTiebreakerAuthoritative() {
  if (!game.user?.isGM) return null;
  const initial = getActiveDuelState();
  if (!initial || initial.status !== "tiebreaker") return null;

  return enqueueDuelMutation(initial.id, async () => {
    const lockKey = `${initial.id}::tiebreaker`;
    if (gmResolvingLocks.has(lockKey)) return null;
    gmResolvingLocks.add(lockKey);

    try {
      const state = getActiveDuelState();
      if (!state || state.status !== "tiebreaker") return null;
      if (isLegacy2d6DuelState(state)) {
        ui?.notifications?.warn?.(game.i18n.localize("ECHOES.PhaseG.errors.legacy2d6DuelBlocked"));
        return null;
      }

      const actorA = await resolveActor(state.actorAUuid, state.actorAId);
      const actorB = await resolveActor(state.actorBUuid, state.actorBId);
      const compA = computeDuelCompetencyBonus(actorA, state.competencyA);
      const compB = computeDuelCompetencyBonus(actorB, state.competencyB);

      let currentTieState = state;
      let rollA;
      let rollB;
      let res;
      let attempts = 0;

      do {
        rollA = new foundry.dice.Roll(buildCheckFormula([compA.bonus]));
        rollB = new foundry.dice.Roll(buildCheckFormula([compB.bonus]));
        await rollA.evaluate();
        await rollB.evaluate();

        const facesA = extractDieFaces(rollA);
        const facesB = extractDieFaces(rollB);
        const natA = evaluateNatural2d10Faces(facesA);
        const natB = evaluateNatural2d10Faces(facesB);
        const diceSumA = facesA.reduce((acc, n) => acc + (Number(n) || 0), 0);
        const diceSumB = facesB.reduce((acc, n) => acc + (Number(n) || 0), 0);

        res = resolveDuelTiebreaker(currentTieState, {
          totalA: rollA.total,
          roll2d10A: facesA.length >= 2 ? diceSumA : (Number(rollA.total) || 0) - compA.bonus,
          competencyBonusA: compA.bonus,
          facesA,
          isNaturalCritA: natA.isNaturalCrit,
          isNaturalFumbleA: natA.isNaturalFumble,
          totalB: rollB.total,
          roll2d10B: facesB.length >= 2 ? diceSumB : (Number(rollB.total) || 0) - compB.bonus,
          competencyBonusB: compB.bonus,
          facesB,
          isNaturalCritB: natB.isNaturalCrit,
          isNaturalFumbleB: natB.isNaturalFumble
        });
        currentTieState = res.state;
        attempts += 1;
      } while (!res.resolved && attempts < 50);

      await saveActiveDuelState(res.state);
      if (res.resolved) {
        const { nameA, nameB } = resolveDuelLiveNames(res.state);
        await postDuelSummaryChat(res.state, {
          eventType: "tiebreaker",
          rolls: [rollA, rollB],
          headline: game.i18n.format("ECHOES.PhaseG.chatTiebreakerWinner", {
            winner: res.state.winnerSide === "A" ? nameA : nameB,
            a: rollA.total,
            b: rollB.total
          })
        });
      }
      return res.state;
    } finally {
      gmResolvingLocks.delete(lockKey);
    }
  });
}

/**
 * Conclui o Golpe Decisivo:
 * - Não Letal: registra vitória narrativa e encerra o duelo sem dano obrigatório.
 * - Letal: abre diálogo convencional de ataque v0.3 (+2 acerto / +4 dano) e marca duelo finalizado.
 */
export async function executeDecisiveStrike({ lethal = false } = {}) {
  const state = getActiveDuelState();
  if (!state || state.status !== "decisiveStrike" || !state.winnerSide) return null;
  if (isLegacy2d6DuelState(state)) {
    ui?.notifications?.warn?.(game.i18n.localize("ECHOES.PhaseG.errors.legacy2d6DuelBlocked"));
    return null;
  }

  const winnerSide = state.winnerSide;
  const loserSide = winnerSide === "A" ? "B" : "A";
  const winnerActor = await resolveActor(
    winnerSide === "A" ? state.actorAUuid : state.actorBUuid,
    winnerSide === "A" ? state.actorAId : state.actorBId
  );
  const loserActor = await resolveActor(
    loserSide === "A" ? state.actorAUuid : state.actorBUuid,
    loserSide === "A" ? state.actorAId : state.actorBId
  );

  if (!game.user.isGM && !winnerActor?.isOwner) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseG.errors.onlyWinnerOrGM"));
    return null;
  }

  if (lethal && winnerActor) {
    const weapon = winnerActor.items.find((i) => i.type === "weapon") ?? {
      id: "duel_unarmed",
      name: game.i18n.localize("ECHOES.WeaponCategories.unarmed"),
      img: winnerActor.img,
      type: "weapon",
      system: {
        category: "unarmed",
        firearmSize: null,
        range: "immediate",
        attributeId: "physical",
        skillId: "unarmed",
        damageFormula: "1d6",
        flatDamageBonus: 1,
        damageType: "physical",
        attackBonus: 0,
        usesAttributeInDamage: false
      }
    };

    const { openAttackDialog } = await import("../ui/dialogs.mjs");
    await openAttackDialog(winnerActor, weapon, {
      preselectedTargetActor: loserActor,
      defaultRange: "immediate",
      defaultSituationalAttackBonus: RULES.duelDecisiveAttackBonus,
      defaultSituationalDamageBonus: RULES.duelDecisiveDamageBonus,
      attackContext: "decisiveBlow"
    });
  }

  if (game.user.isGM) {
    const finished = {
      ...state,
      status: "finished",
      decisiveMode: lethal ? "lethal" : "nonLethal",
      stateVersion: state.stateVersion + 1
    };
    await saveActiveDuelState(finished);
    await postDuelSummaryChat(finished, {
      eventType: "finished",
      headline: game.i18n.format(
        lethal ? "ECHOES.PhaseG.chatFinishedLethal" : "ECHOES.PhaseG.chatFinishedNonLethal",
        {
          winner: winnerSide === "A" ? state.actorAName : state.actorBName,
          loser: loserSide === "A" ? state.actorAName : state.actorBName
        }
      )
    });
    return finished;
  }

  return state;
}

/**
 * Controles de recuperação GM: ajustar pontos, resetar travas ou cancelar/encerrar duelo travado.
 */
export async function gmAdjustDuelState(patch = {}) {
  if (!game.user?.isGM) return null;
  const initial = getActiveDuelState();
  if (!initial) return null;
  return enqueueDuelMutation(initial.id, async () => {
    const state = getActiveDuelState();
    if (!state) return null;
    const mMax = Number(state.momentumMax) || RULES.duelMomentumMax;
    const tLim = normalizeDuelTensionLimit(patch.tensionLimit ?? state.tensionLimit);
    const next = {
      ...state,
      ...patch,
      tensionLimit: tLim,
      momentumA: Math.max(0, Math.min(mMax, Math.trunc(Number(patch.momentumA ?? state.momentumA) || 0))),
      momentumB: Math.max(0, Math.min(mMax, Math.trunc(Number(patch.momentumB ?? state.momentumB) || 0))),
      tensionA: Math.max(0, Math.min(tLim, Math.trunc(Number(patch.tensionA ?? state.tensionA) || 0))),
      tensionB: Math.max(0, Math.min(tLim, Math.trunc(Number(patch.tensionB ?? state.tensionB) || 0))),
      stateVersion: state.stateVersion + 1
    };
    gmResetVersionByDuel.set(state.id, next.stateVersion);
    return saveActiveDuelState(next);
  });
}

export async function gmSetDuelOptions({ showToAll, publishExchangeCards } = {}) {
  if (!game.user?.isGM) return null;
  const initial = getActiveDuelState();
  if (!initial) return null;
  return enqueueDuelMutation(initial.id, async () => {
    const state = getActiveDuelState();
    if (!state) return null;
    const next = {
      ...state,
      showToAll: showToAll !== undefined ? Boolean(showToAll) : Boolean(state.showToAll),
      publishExchangeCards:
        publishExchangeCards !== undefined ? Boolean(publishExchangeCards) : state.publishExchangeCards !== false,
      stateVersion: state.stateVersion + 1
    };
    return saveActiveDuelState(next);
  });
}

export async function gmResetRoundLocks() {
  if (!game.user?.isGM) return null;
  const initial = getActiveDuelState();
  if (!initial) return null;
  return enqueueDuelMutation(initial.id, async () => {
    const state = getActiveDuelState();
    if (!state) return null;
    gmSecretChoices.delete(getSecretBucketKey(state.id, state.round));
    const next = {
      ...state,
      lockedA: false,
      lockedB: false,
      stateVersion: state.stateVersion + 1
    };
    gmResetVersionByDuel.set(state.id, next.stateVersion);
    return saveActiveDuelState(next);
  });
}

export async function gmCancelOrCloseDuel({ clear = false } = {}) {
  if (!game.user?.isGM) return null;
  const initial = getActiveDuelState();
  return enqueueDuelMutation(initial?.id || "__active__", async () => {
    const state = getActiveDuelState();
    gmSecretChoices.clear();
    gmResolvingLocks.clear();
    if (clear || !state) {
      if (state?.id) gmResetVersionByDuel.delete(state.id);
      return saveActiveDuelState(null);
    }
    const cancelled = {
      ...state,
      status: "cancelled",
      lockedA: false,
      lockedB: false,
      stateVersion: state.stateVersion + 1
    };
    gmResetVersionByDuel.set(state.id, cancelled.stateVersion);
    await saveActiveDuelState(cancelled);
    await postDuelSummaryChat(cancelled, {
      eventType: "cancelled",
      headline: game.i18n.format("ECHOES.PhaseG.chatCancelled", {
        a: state.actorAName,
        b: state.actorBName
      })
    });
    return cancelled;
  });
}

export async function exportDuelHistoryToChat() {
  const state = getActiveDuelState();
  if (!state) return null;
  return postDuelSummaryChat(state, {
    eventType: "historyExport",
    headline: game.i18n.format("ECHOES.PhaseG.chatHistoryExport", {
      a: state.actorAName,
      b: state.actorBName,
      count: state.history?.length ?? 0
    })
  });
}

function resolveDuelLiveNames(state) {
  const liveA = resolveLiveActorSync({ actorId: state.actorAId, actorUuid: state.actorAUuid, tokenUuid: state.tokenAUuid });
  const liveB = resolveLiveActorSync({ actorId: state.actorBId, actorUuid: state.actorBUuid, tokenUuid: state.tokenBUuid });
  return {
    nameA: resolveLiveDisplayName({ actor: liveA.actor, token: liveA.token, fallback: state.actorAName }),
    nameB: resolveLiveDisplayName({ actor: liveB.actor, token: liveB.token, fallback: state.actorBName })
  };
}

async function postDuelExchangeChat(state, result, rolls = []) {
  if (!game.user?.isGM) return null;
  if (state.publishExchangeCards === false) return null;

  const exchangeId = result.exchangeId || `${state.id}:r${result.round}`;
  if (gmPostedExchangeIds.has(exchangeId)) return null;

  // Idempotência verificada também contra o histórico real de ChatMessages do mundo
  const alreadyInChat = Array.from(game.messages ?? []).some(
    (m) =>
      m.flags?.echoes?.cardType === "duelExchange" &&
      (m.flags?.echoes?.exchangeId === exchangeId ||
        (m.flags?.echoes?.duelId === state.id && Number(m.flags?.echoes?.round) === Number(result.round)))
  );
  if (alreadyInChat) {
    gmPostedExchangeIds.add(exchangeId);
    return null;
  }
  gmPostedExchangeIds.add(exchangeId);

  const { nameA, nameB } = resolveDuelLiveNames(state);
  const liveState = { ...state, actorAName: nameA, actorBName: nameB };
  const stanceLabels = {
    aggressive: game.i18n.localize("ECHOES.PhaseG.stances.aggressive"),
    defensive: game.i18n.localize("ECHOES.PhaseG.stances.defensive"),
    technical: game.i18n.localize("ECHOES.PhaseG.stances.technical")
  };
  const narrativeSummary = buildExchangeNarrativeSummary(result, {
    nameA,
    nameB,
    stanceLabels
  });

  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/duel-card.hbs",
    {
      isExchange: true,
      isV31: state.rulesVersion !== "3.0",
      state: liveState,
      result,
      isDoubleCrit: result.outcome === "doubleCrit",
      isDoubleFumble: result.outcome === "doubleFumble",
      stanceALabel: stanceLabels[result.stanceA] ?? result.stanceA,
      stanceBLabel: stanceLabels[result.stanceB] ?? result.stanceB,
      bidALabel: game.i18n.localize(`ECHOES.PhaseG.bids.${result.bidA}`),
      bidBLabel: game.i18n.localize(`ECHOES.PhaseG.bids.${result.bidB}`),
      winnerName: result.exchangeWinner === "A"
        ? nameA
        : result.exchangeWinner === "B"
          ? nameB
          : null,
      decisiveWinnerName: state.winnerSide === "A"
        ? nameA
        : state.winnerSide === "B"
          ? nameB
          : null,
      victoryReasonLabel: state.victoryReason
        ? game.i18n.localize(`ECHOES.PhaseG.victoryReasons.${state.victoryReason}`)
        : "",
      narrativeSummary
    }
  );
  return createEchoesChatMessage(
    {
      rolls,
      content,
      flags: {
        echoes: {
          cardType: "duelExchange",
          resolutionEngine: "2d10",
          rulesVersion: "3.0",
          duelId: state.id,
          exchangeId,
          round: result.round
        }
      }
    },
    getCurrentMessageMode()
  );
}

async function postDuelSummaryChat(state, { eventType, headline, rolls = [] }) {
  const { nameA, nameB } = resolveDuelLiveNames(state);
  const liveState = { ...state, actorAName: nameA, actorBName: nameB };
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/duel-card.hbs",
    {
      isExchange: false,
      state: liveState,
      eventType,
      headline
    }
  );
  return createEchoesChatMessage(
    {
      ...(Array.isArray(rolls) && rolls.length ? { rolls } : {}),
      content,
      flags: {
        echoes: {
          cardType: "duelSummary",
          resolutionEngine: "2d10",
          rulesVersion: "3.0",
          duelId: state.id,
          eventType
        }
      }
    },
    getCurrentMessageMode()
  );
}
