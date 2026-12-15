import { RANGE_BANDS, RULES } from "../constants.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import { warnIfMentallyCollapsed } from "./mental-health.mjs";

/**
 * Serviços puros e adapters Foundry VTT v14 da Fase F — Tática e Iniciativa.
 *
 * Princípios invioláveis (SPEC §18 + revisão v0.3):
 * - Distâncias são 5 faixas abstratas (`immediate`, `short`, `medium`, `long`, `veryLong`),
 *   JAMAIS derivadas automaticamente de pixels/grid.
 * - Engajamento é EXPLÍCITO entre combatentes — JAMAIS deduzido por proximidade de tokens.
 * - Economia de Ações: 1 Principal + 1 Movimento + 1 Reação (+ ações extras de Dons quando configuradas).
 * - Corrida (Sprint) consome Ação + Movimento e desloca até 2 faixas TOTAIS (+ bônus de Mobilidade de Dom).
 * - Recuo Cuidadoso consome Ação + Movimento e rompe engajamento SEM provocar Ataque de Oportunidade.
 * - Superioridade Numérica / Flanco: +1 (2 aliados engajados), +2 (3+ aliados engajados), apenas corpo a corpo.
 * - Armazenamento por Combat / Combatant via `flags.echoes`, suportando múltiplos tokens sintéticos de NPC.
 */

export function makePairKey(idA, idB) {
  const a = String(idA ?? "").trim();
  const b = String(idB ?? "").trim();
  if (!a || !b || a === b) return null;
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function normalizeEngagementsList(raw = []) {
  const seen = new Set();
  const list = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const key = makePairKey(entry?.a, entry?.b);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const [a, b] = key.split("::");
    list.push({ a, b });
  }
  return list;
}

export function areCombatantsEngaged(engagements = [], idA, idB) {
  const key = makePairKey(idA, idB);
  if (!key) return false;
  return normalizeEngagementsList(engagements).some((e) => makePairKey(e.a, e.b) === key);
}

export function toggleEngagementPair(engagements = [], idA, idB, forceState = null) {
  const key = makePairKey(idA, idB);
  if (!key) return { engagements: normalizeEngagementsList(engagements), engaged: false, changed: false };
  const [a, b] = key.split("::");
  const list = normalizeEngagementsList(engagements);
  const existsIdx = list.findIndex((e) => makePairKey(e.a, e.b) === key);
  const currentlyEngaged = existsIdx >= 0;
  const nextEngaged = forceState === null ? !currentlyEngaged : Boolean(forceState);

  if (nextEngaged === currentlyEngaged) {
    return { engagements: list, engaged: currentlyEngaged, changed: false };
  }
  if (nextEngaged) {
    list.push({ a, b });
  } else {
    list.splice(existsIdx, 1);
  }
  return { engagements: list, engaged: nextEngaged, changed: true };
}

export function removeCombatantEngagements(engagements = [], combatantId) {
  const id = String(combatantId ?? "");
  const list = normalizeEngagementsList(engagements);
  const removedOpponents = [];
  const next = [];
  for (const e of list) {
    if (e.a === id) {
      removedOpponents.push(e.b);
    } else if (e.b === id) {
      removedOpponents.push(e.a);
    } else {
      next.push(e);
    }
  }
  return { engagements: next, removedOpponents };
}

export function getEngagedOpponents(engagements = [], combatantId) {
  const id = String(combatantId ?? "");
  const opponents = [];
  for (const e of normalizeEngagementsList(engagements)) {
    if (e.a === id) opponents.push(e.b);
    else if (e.b === id) opponents.push(e.a);
  }
  return opponents;
}

/**
 * Calcula o bônus de Superioridade Numérica / Flanco (SPEC §19):
 * - 1 aliado engajado => +0
 * - 2 aliados engajados => +1
 * - 3+ aliados engajados => +2
 * - Apenas ataques corpo a corpo (`isMelee === true`) quando o atacante está engajado com o alvo.
 * - Nunca deduzido por proximidade espacial de tokens.
 */
export function calculateFlankBonus({
  engagements = [],
  attackerId,
  targetId,
  combatantsById = {},
  isMelee = true
} = {}) {
  if (!isMelee || !attackerId || !targetId || attackerId === targetId) {
    return { bonus: 0, engagedAlliesCount: 0, allyIds: [], attackerEngagedWithTarget: false };
  }

  const attackerEngagedWithTarget = areCombatantsEngaged(engagements, attackerId, targetId);
  if (!attackerEngagedWithTarget) {
    return { bonus: 0, engagedAlliesCount: 0, allyIds: [], attackerEngagedWithTarget: false };
  }

  const attackerMeta = combatantsById[attackerId] ?? null;
  const attackerTeam = attackerMeta?.team ?? attackerMeta?.disposition ?? "friendly";

  const engagedWithTarget = getEngagedOpponents(engagements, targetId);
  const allyIds = engagedWithTarget.filter((cid) => {
    if (cid === targetId) return false;
    if (cid === attackerId) return true;
    const meta = combatantsById[cid];
    if (!meta || meta.defeated || meta.downed) return false;
    const team = meta.team ?? meta.disposition ?? "friendly";
    return team === attackerTeam;
  });

  const count = allyIds.length;
  const bonus = count >= 3 ? 2 : count === 2 ? 1 : 0;
  return {
    bonus,
    engagedAlliesCount: count,
    allyIds,
    attackerEngagedWithTarget: true
  };
}

/**
 * Calcula deslocamento em faixas abstratas (SPEC §20 #17):
 * - Movimento normal: 1 faixa (+ bônus de Mobilidade Aprimorada de Dom ativo).
 * - Corrida (Sprint): consome Ação Principal + Movimento, move até 2 faixas TOTAIS (+ bônus de Dom),
 *   NUNCA somando 2 + 1 = 3 sem Dom!
 */
export function calculateMovementAllowance({ isSprint = false, mobilityBonusBands = 0 } = {}) {
  const bonus = Math.max(0, Math.trunc(Number(mobilityBonusBands) || 0));
  const baseBands = isSprint ? 2 : 1;
  return {
    baseBands,
    mobilityBonusBands: bonus,
    totalBands: baseBands + bonus,
    consumesAction: Boolean(isSprint),
    consumesMovement: true
  };
}

export function resolveActorMainActionsTotal(actor, fallbackTotal = 1) {
  if (actor?.type === "character") {
    const level = Math.max(1, Math.trunc(Number(actor.system?.level) || 1));
    return level <= 4 ? 1 : level <= 9 ? 2 : 3;
  }
  return Math.max(1, Math.trunc(Number(fallbackTotal) || 1));
}

export function findCombatantForActor(combat, actor) {
  if (!combat?.combatants || !actor) return null;
  const combatants = Array.from(combat.combatants);
  if (actor.token?.id) {
    return combatants.find(
      (c) => c.tokenId === actor.token.id || (actor.uuid && c.actor?.uuid === actor.uuid)
    ) ?? null;
  }
  if (actor.uuid) {
    const byUuid = combatants.find((c) => c.actor?.uuid === actor.uuid);
    if (byUuid) return byUuid;
  }
  return combatants.find(
    (c) => (c.actorId === actor.id || c.actor?.id === actor.id) && c.token?.actorLink !== false
  ) ?? null;
}

export function buildCombatantTurnKey(combat, combatant) {
  if (!combat?.id || !combatant?.id) return null;
  const round = Math.max(0, Math.trunc(Number(combat.round) || 0));
  return `${combat.id}:r${round}:c${combatant.id}`;
}

export function normalizeCombatResources(raw = {}) {
  const extraTotal = Math.max(0, Math.trunc(Number(raw?.extraActionsTotal) || 0));
  const extraUsed = Math.min(extraTotal, Math.max(0, Math.trunc(Number(raw?.extraActionsUsed) || 0)));

  const hasNumericMain = raw?.mainUsed !== undefined || raw?.mainTotal !== undefined;
  const mainTotal = Math.max(1, Math.trunc(Number(raw?.mainTotal) || 1));
  const mainUsed = hasNumericMain
    ? Math.min(mainTotal, Math.max(0, Math.trunc(Number(raw?.mainUsed) || 0)))
    : (raw?.mainActionUsed ? mainTotal : 0);
  const mainActionUsed = mainUsed >= mainTotal;

  return {
    version: Math.max(1, Math.trunc(Number(raw?.version) || 1)),
    turnKey: raw?.turnKey || null,
    revision: Math.max(0, Math.trunc(Number(raw?.revision) || 0)),
    mainTotal,
    mainUsed,
    mainActionUsed,
    extraActionsTotal: extraTotal,
    extraActionsUsed: extraUsed,
    movementUsed: Boolean(raw?.movementUsed),
    reactionUsed: Boolean(raw?.reactionUsed),
    freeReloadUsed: Boolean(raw?.freeReloadUsed),
    vtAttempted: Boolean(raw?.vtAttempted),
    eligibleAttackId: raw?.eligibleAttackId ?? null,
    extraAttackUsedThisTurn: Boolean(raw?.extraAttackUsedThisTurn),
    gmAuthorizedAction: Boolean(raw?.gmAuthorizedAction)
  };
}

export function resetTurnResources(raw = {}) {
  const norm = normalizeCombatResources(raw);
  let mainTotal = norm.mainTotal;
  if (raw?.level !== undefined && raw?.level !== null) {
    const level = Math.max(1, Math.trunc(Number(raw.level) || 1));
    mainTotal = level <= 4 ? 1 : level <= 9 ? 2 : 3;
  }
  return {
    version: norm.version,
    turnKey: raw?.turnKey ?? null,
    revision: norm.revision + 1,
    mainTotal,
    mainUsed: 0,
    mainActionUsed: false,
    extraActionsTotal: norm.extraActionsTotal,
    extraActionsUsed: 0,
    movementUsed: false,
    reactionUsed: false,
    freeReloadUsed: false,
    vtAttempted: false,
    eligibleAttackId: null,
    extraAttackUsedThisTurn: false,
    gmAuthorizedAction: false
  };
}

export const MAX_TURN_EQUIVALENT_EXECUTIONS = 4;

export function getTotalTurnExecutions(rawResources = {}) {
  const cur = normalizeCombatResources(rawResources);
  return cur.mainUsed + cur.extraActionsUsed + (cur.extraAttackUsedThisTurn ? 1 : 0);
}

/**
 * Consome um recurso da economia de ações (`action` | `movement` | `reaction` | `freeReload` | `sprint` | `carefulDisengage`).
 * Suporta ações extras concedidas por Dons quando `action` principal já foi gasta.
 * Nova estrutura 3.1.2: mainTotal/mainUsed com compatibilidade para mainActionUsed (true quando esgotada).
 */
export function consumeCombatResource(rawResources = {}, kind) {
  const cur = normalizeCombatResources(rawResources);
  const next = { ...cur };

  if (kind === "action") {
    if (getTotalTurnExecutions(cur) >= MAX_TURN_EQUIVALENT_EXECUTIONS) {
      return { allowed: false, reason: "turnExecutionCapReached", next: cur };
    }
    if (cur.mainUsed < cur.mainTotal) {
      next.mainUsed = cur.mainUsed + 1;
      next.mainActionUsed = next.mainUsed >= cur.mainTotal;
      return { allowed: true, reason: null, next };
    }
    if (cur.extraActionsUsed < cur.extraActionsTotal) {
      next.extraActionsUsed = cur.extraActionsUsed + 1;
      return { allowed: true, reason: null, next };
    }
    return { allowed: false, reason: "actionUnavailable", next: cur };
  }

  if (kind === "movement") {
    if (!cur.movementUsed) {
      next.movementUsed = true;
      return { allowed: true, reason: null, next };
    }
    return { allowed: false, reason: "movementUnavailable", next: cur };
  }

  if (kind === "reaction") {
    if (!cur.reactionUsed) {
      next.reactionUsed = true;
      return { allowed: true, reason: null, next };
    }
    return { allowed: false, reason: "reactionUnavailable", next: cur };
  }

  if (kind === "freeReload") {
    if (!cur.freeReloadUsed) {
      next.freeReloadUsed = true;
      return { allowed: true, reason: null, next };
    }
    return { allowed: false, reason: "freeReloadUnavailable", next: cur };
  }

  if (kind === "sprint" || kind === "carefulDisengage") {
    if (cur.movementUsed) {
      return { allowed: false, reason: "movementUnavailable", next: cur };
    }
    const actAttempt = consumeCombatResource(cur, "action");
    if (!actAttempt.allowed) {
      return { allowed: false, reason: "actionUnavailable", next: cur };
    }
    actAttempt.next.movementUsed = true;
    return { allowed: true, reason: null, next: actAttempt.next };
  }

  throw new RangeError(`Tipo de recurso tático inválido: ${kind}`);
}

/**
 * Avalia se um Ataque de Oportunidade é válido e consome a Reação do reator.
 * Recuo Cuidadoso (`carefulDisengage`) NUNCA provoca Ataque de Oportunidade.
 */
export function evaluateOpportunityAttack({
  reactorResources = {},
  isEngaged = false,
  triggerType = "disengageCareless",
  reactorDowned = false
} = {}) {
  if (triggerType === "carefulDisengage") {
    return { allowed: false, reason: "carefulDisengageSafe", nextResources: normalizeCombatResources(reactorResources) };
  }
  if (reactorDowned) {
    return { allowed: false, reason: "reactorDowned", nextResources: normalizeCombatResources(reactorResources) };
  }
  if (!isEngaged) {
    return { allowed: false, reason: "notEngaged", nextResources: normalizeCombatResources(reactorResources) };
  }
  const res = consumeCombatResource(reactorResources, "reaction");
  if (!res.allowed) {
    return { allowed: false, reason: "reactionUnavailable", nextResources: res.next };
  }
  return { allowed: true, reason: null, nextResources: res.next };
}

export function setAbstractRangePair(rangesMap = {}, idA, idB, band) {
  const key = makePairKey(idA, idB);
  const next = { ...(rangesMap ?? {}) };
  if (!key) return next;
  if (!band) {
    delete next[key];
    return next;
  }
  if (!RANGE_BANDS.includes(band)) {
    throw new RangeError(`Faixa de distância abstrata inválida: ${band}`);
  }
  next[key] = band;
  return next;
}

export function getAbstractRangePair(rangesMap = {}, idA, idB) {
  const key = makePairKey(idA, idB);
  if (!key) return null;
  const band = rangesMap?.[key];
  return RANGE_BANDS.includes(band) ? band : null;
}

/* ============================================================================
 * Adapters Foundry VTT v14 (Combat Tracker, Combatant Flags & Tactical Cards)
 * ============================================================================ */

export function getActiveEchoesCombat(preferredCombatId = null) {
  if (preferredCombatId) {
    const byId = game.combats?.get(preferredCombatId);
    if (byId) return byId;
  }
  if (game.combats?.viewed?.combatants?.size > 0) return game.combats.viewed;
  if (game.combat?.combatants?.size > 0) return game.combat;
  if (game.combats?.active?.combatants?.size > 0) return game.combats.active;
  const withCombatants = Array.from(game.combats ?? []).reverse().find((c) => c.combatants.size > 0);
  return withCombatants ?? game.combats?.viewed ?? game.combat ?? game.combats?.active ?? null;
}

export function getCombatEngagements(combat) {
  return normalizeEngagementsList(combat?.getFlag("echoes", "engagements") ?? []);
}

export function getCombatRanges(combat) {
  return { ...(combat?.getFlag("echoes", "ranges") ?? {}) };
}

export function getCombatantResourceState(combatant) {
  const fromFlag = combatant?.getFlag("echoes", "resources");
  if (fromFlag) return normalizeCombatResources(fromFlag);
  return normalizeCombatResources(combatant?.actor?.system?.combatResources);
}

export function getCombatantTeam(combatant) {
  const disp = combatant?.token?.disposition ?? combatant?.actor?.prototypeToken?.disposition;
  if (disp === 1) return "friendly";
  if (disp === -1) return "hostile";
  if (combatant?.actor?.type === "character") return "friendly";
  return "hostile";
}

export function buildCombatantsLookup(combat) {
  const map = {};
  for (const c of combat?.combatants ?? []) {
    map[c.id] = {
      id: c.id,
      name: c.name,
      team: getCombatantTeam(c),
      defeated: Boolean(c.isDefeated),
      downed: Boolean(c.actor?.system?.downed?.active)
    };
  }
  return map;
}

/**
 * Atualiza recursos no Combatant (e sincroniza com `actor.system.combatResources` apenas do ator desse combatente).
 */
export async function updateCombatantResources(combatant, nextResources) {
  if (!combatant) return null;
  const normalized = normalizeCombatResources(nextResources);
  await combatant.setFlag("echoes", "resources", normalized);

  const actor = combatant.actor;
  if (actor && (game.user?.isGM || actor.isOwner)) {
    const upd = {
      "system.combatResources.mainUsed": normalized.mainUsed,
      "system.combatResources.mainTotal": Math.min(3, Math.max(1, normalized.mainTotal)),
      "system.combatResources.mainActionUsed": normalized.mainActionUsed,
      "system.combatResources.movementUsed": normalized.movementUsed,
      "system.combatResources.reactionUsed": normalized.reactionUsed,
      "system.combatResources.freeReloadUsed": normalized.freeReloadUsed,
      "system.combatResources.vtAttempted": normalized.vtAttempted,
      "system.combatResources.version": normalized.version,
      "system.combatResources.turnKey": normalized.turnKey ?? "",
      "system.combatResources.revision": normalized.revision
    };
    if (nextResources?.resetExtraAttackTurn) {
      upd["system.combatResources.extraAttackUsedThisTurn"] = false;
    } else {
      upd["system.combatResources.extraAttackUsedThisTurn"] = normalized.extraAttackUsedThisTurn;
    }
    await actor.update(upd);
  }
  return normalized;
}

/**
 * Hook de início de turno no Combat Tracker (somente GM ativo executa para evitar duplicações):
 * Reseta Ação Principal, Movimento, Reação e trava de turno de Ataque Adicional exclusivamente
 * do combatente cujo turno iniciou. NUNCA reseta usos por cena de Ataque Adicional!
 * Nova estrutura 3.1.2: mainTotal baseado no nível do agente (1–4: 1, 5–9: 2, 10+: 3).
 */
export async function handleCombatTurnStart(combat, combatant) {
  if (!game.user?.isGM || !combat || !combatant) return null;
  if (game.users?.activeGM && game.users.activeGM.id !== game.user.id) return null;

  const turnKey = buildCombatantTurnKey(combat, combatant);
  const current = getCombatantResourceState(combatant);
  if (turnKey && current.turnKey === turnKey) {
    return current;
  }

  const mainTotal = resolveActorMainActionsTotal(combatant.actor, current.mainTotal);
  const reset = {
    ...resetTurnResources({ ...current, mainTotal, turnKey }),
    resetExtraAttackTurn: true
  };
  return updateCombatantResources(combatant, reset);
}

/**
 * Avalia se um ator pode executar uma Ação Principal em combate respeitando turno,
 * orçamento de ações e exceções autorizadas pelo mestre (Automação sem engessamento).
 */
export function evaluateCombatMainActionAccess(
  actor,
  { combat = null, combatant = null, gmActionOverride = false, user = globalThis.game?.user } = {}
) {
  const activeCombat = combat ?? getActiveEchoesCombat();
  const liveCombatant = combatant ?? (activeCombat?.started ? findCombatantForActor(activeCombat, actor) : null);

  if (!activeCombat?.started || !liveCombatant) {
    return {
      inCombat: false,
      allowed: true,
      consumesAction: false,
      reason: null,
      combatant: null,
      resources: null,
      nextResources: null,
      gmOverrideUsed: false,
      gmGrantConsumed: false
    };
  }

  const resources = getCombatantResourceState(liveCombatant);
  const isOwnTurn = !activeCombat.combatant || activeCombat.combatant.id === liveCombatant.id;
  const isGM = Boolean(user?.isGM);
  const hasGmOverride = Boolean(gmActionOverride && isGM);
  const hasGmGrant = Boolean(resources.gmAuthorizedAction);

  if (!isOwnTurn) {
    if (hasGmOverride) {
      return {
        inCombat: true,
        allowed: true,
        consumesAction: false,
        reason: null,
        combatant: liveCombatant,
        resources,
        nextResources: null,
        gmOverrideUsed: true,
        gmGrantConsumed: false
      };
    }
    if (hasGmGrant) {
      return {
        inCombat: true,
        allowed: true,
        consumesAction: true,
        reason: null,
        combatant: liveCombatant,
        resources,
        nextResources: { ...resources, gmAuthorizedAction: false },
        gmOverrideUsed: false,
        gmGrantConsumed: true
      };
    }
    return {
      inCombat: true,
      allowed: false,
      consumesAction: false,
      reason: "notYourTurn",
      combatant: liveCombatant,
      resources,
      nextResources: null,
      gmOverrideUsed: false,
      gmGrantConsumed: false
    };
  }

  const attempt = consumeCombatResource(resources, "action");
  if (attempt.allowed) {
    return {
      inCombat: true,
      allowed: true,
      consumesAction: true,
      reason: null,
      combatant: liveCombatant,
      resources,
      nextResources: attempt.next,
      gmOverrideUsed: false,
      gmGrantConsumed: false
    };
  }

  if (hasGmOverride) {
    return {
      inCombat: true,
      allowed: true,
      consumesAction: false,
      reason: null,
      combatant: liveCombatant,
      resources,
      nextResources: null,
      gmOverrideUsed: true,
      gmGrantConsumed: false
    };
  }

  if (hasGmGrant) {
    return {
      inCombat: true,
      allowed: true,
      consumesAction: true,
      reason: null,
      combatant: liveCombatant,
      resources,
      nextResources: { ...resources, gmAuthorizedAction: false },
      gmOverrideUsed: false,
      gmGrantConsumed: true
    };
  }

  return {
    inCombat: true,
    allowed: false,
    consumesAction: false,
    reason: "actionUnavailable",
    combatant: liveCombatant,
    resources,
    nextResources: null,
    gmOverrideUsed: false,
    gmGrantConsumed: false
  };
}

export async function setCombatEngagement(combat, idA, idB, forceState = null) {
  if (!combat) return null;
  const current = getCombatEngagements(combat);
  const res = toggleEngagementPair(current, idA, idB, forceState);
  if (!res.changed) return res;
  await combat.setFlag("echoes", "engagements", res.engagements);
  return res;
}

export async function setCombatAbstractRange(combat, idA, idB, band) {
  if (!combat) return null;
  const current = getCombatRanges(combat);
  const next = setAbstractRangePair(current, idA, idB, band);
  await combat.setFlag("echoes", "ranges", next);
  return next;
}

async function postTacticalCard(actor, { title, badge, summary, details = [] }) {
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/tactical-card.hbs",
    {
      actorName: actor?.name || "Combatente",
      actorImg: actor?.img || "",
      title,
      badge,
      summary,
      details
    }
  );
  return createEchoesChatMessage(
    {
      speaker: actor ? foundry.documents.ChatMessage.getSpeaker({ actor }) : {},
      content,
      flags: {
        echoes: {
          cardType: "tactical",
          actorId: actor?.id ?? null
        }
      }
    },
    getCurrentMessageMode()
  );
}

export async function performSprintAction(combat, combatant) {
  if (!combat || !combatant || warnIfMentallyCollapsed(combatant.actor)) return null;
  const cur = getCombatantResourceState(combatant);
  const attempt = consumeCombatResource(cur, "sprint");
  if (!attempt.allowed) {
    ui.notifications.warn(game.i18n.localize(`ECHOES.PhaseF.errors.${attempt.reason}`));
    return null;
  }

  const mobilityBonus = Number(combatant.actor?.system?.derived?.mobilityBonusBands) || 0;
  const move = calculateMovementAllowance({ isSprint: true, mobilityBonusBands: mobilityBonus });
  await updateCombatantResources(combatant, attempt.next);

  await postTacticalCard(combatant.actor, {
    title: game.i18n.localize("ECHOES.PhaseF.sprintTitle"),
    badge: `${move.totalBands} ${game.i18n.localize("ECHOES.PhaseF.bandsShort")}`,
    summary: game.i18n.format("ECHOES.PhaseF.sprintSummary", {
      name: combatant.name,
      bands: move.totalBands
    }),
    details: [
      game.i18n.localize("ECHOES.PhaseF.consumesActionAndMove"),
      ...(mobilityBonus > 0
        ? [game.i18n.format("ECHOES.PhaseF.includesMobilityBonus", { bonus: mobilityBonus })]
        : [])
    ]
  });

  return { resources: attempt.next, movement: move };
}

export async function performCarefulDisengage(combat, combatant) {
  if (!combat || !combatant || warnIfMentallyCollapsed(combatant.actor)) return null;
  const cur = getCombatantResourceState(combatant);
  const attempt = consumeCombatResource(cur, "carefulDisengage");
  if (!attempt.allowed) {
    ui.notifications.warn(game.i18n.localize(`ECHOES.PhaseF.errors.${attempt.reason}`));
    return null;
  }

  const { engagements, removedOpponents } = removeCombatantEngagements(
    getCombatEngagements(combat),
    combatant.id
  );
  await updateCombatantResources(combatant, attempt.next);
  if (game.user.isGM && removedOpponents.length > 0) {
    await combat.setFlag("echoes", "engagements", engagements);
  }

  await postTacticalCard(combatant.actor, {
    title: game.i18n.localize("ECHOES.PhaseF.carefulDisengageTitle"),
    badge: game.i18n.localize("ECHOES.PhaseF.noAooBadge"),
    summary: game.i18n.format("ECHOES.PhaseF.carefulDisengageSummary", { name: combatant.name }),
    details: [game.i18n.localize("ECHOES.PhaseF.consumesActionAndMove")]
  });

  return { resources: attempt.next, removedOpponents, provokedAoo: false };
}

export async function performCarelessDisengage(combat, combatant) {
  if (!combat || !combatant || warnIfMentallyCollapsed(combatant.actor)) return null;
  const cur = getCombatantResourceState(combatant);
  const attempt = consumeCombatResource(cur, "movement");
  if (!attempt.allowed) {
    ui.notifications.warn(game.i18n.localize(`ECHOES.PhaseF.errors.${attempt.reason}`));
    return null;
  }

  const currentEng = getCombatEngagements(combat);
  const { engagements, removedOpponents } = removeCombatantEngagements(currentEng, combatant.id);
  const eligibleReactors = removedOpponents
    .map((id) => combat.combatants.get(id))
    .filter((c) => {
      if (!c || c.isDefeated || c.actor?.system?.downed?.active) return false;
      return !getCombatantResourceState(c).reactionUsed;
    });

  await updateCombatantResources(combatant, attempt.next);
  if (game.user.isGM && removedOpponents.length > 0) {
    await combat.setFlag("echoes", "engagements", engagements);
  }

  await postTacticalCard(combatant.actor, {
    title: game.i18n.localize("ECHOES.PhaseF.carelessDisengageTitle"),
    badge: eligibleReactors.length > 0
      ? game.i18n.localize("ECHOES.PhaseF.provokesAooBadge")
      : game.i18n.localize("ECHOES.PhaseF.noEligibleReactorsBadge"),
    summary: game.i18n.format("ECHOES.PhaseF.carelessDisengageSummary", { name: combatant.name }),
    details: eligibleReactors.length > 0
      ? [
          game.i18n.format("ECHOES.PhaseF.eligibleReactorsLine", {
            names: eligibleReactors.map((c) => c.name).join(", ")
          })
        ]
      : []
  });

  return {
    resources: attempt.next,
    removedOpponents,
    eligibleReactorIds: eligibleReactors.map((c) => c.id),
    provokedAoo: eligibleReactors.length > 0
  };
}

export async function performOpportunityAttack(combat, reactorCombatant, targetCombatant, { openDialog = false } = {}) {
  if (!combat || !reactorCombatant || !targetCombatant || warnIfMentallyCollapsed(reactorCombatant.actor)) return null;
  const engagements = getCombatEngagements(combat);
  const isEngaged = areCombatantsEngaged(engagements, reactorCombatant.id, targetCombatant.id);
  const curResources = getCombatantResourceState(reactorCombatant);
  const evalAoo = evaluateOpportunityAttack({
    reactorResources: curResources,
    isEngaged,
    triggerType: "disengageCareless",
    reactorDowned: Boolean(reactorCombatant.actor?.system?.downed?.active)
  });

  if (!evalAoo.allowed) {
    ui.notifications.warn(game.i18n.localize(`ECHOES.PhaseF.errors.${evalAoo.reason}`));
    return null;
  }

  await updateCombatantResources(reactorCombatant, evalAoo.nextResources);

  await postTacticalCard(reactorCombatant.actor, {
    title: game.i18n.localize("ECHOES.PhaseF.aooTitle"),
    badge: game.i18n.localize("ECHOES.PhaseF.reactionConsumedBadge"),
    summary: game.i18n.format("ECHOES.PhaseF.aooSummary", {
      reactor: reactorCombatant.name,
      target: targetCombatant.name
    }),
    details: []
  });

  if (openDialog && reactorCombatant.actor) {
    const meleeWeapon = reactorCombatant.actor.items.find(
      (i) => i.type === "weapon" && ["unarmed", "melee"].includes(i.system?.category)
    ) ?? reactorCombatant.actor.items.find((i) => i.type === "weapon");
    if (meleeWeapon) {
      const { openAttackDialog } = await import("../ui/dialogs.mjs");
      await openAttackDialog(reactorCombatant.actor, meleeWeapon, {
        preselectedTargetActor: targetCombatant.actor,
        defaultRange: "immediate",
        attackContext: "aoo"
      });
    }
  }

  return { allowed: true, nextResources: evalAoo.nextResources };
}

/**
 * Resolve contexto tático EXPLÍCITO (Engajamento, Flanco e Faixa declarada) a partir do Combat ativo
 * para pré-preencher o diálogo de ataque (JAMAIS deduzido por distância de grid).
 */
export function resolveCombatTacticalContextForAttack(attackerActor, targetActor, { isMelee = true } = {}) {
  const combat = getActiveEchoesCombat();
  if (!combat || !attackerActor) {
    return { engaged: false, flankBonus: 0, engagedAlliesCount: 0, declaredRange: null };
  }

  const findCombatant = (actor) => {
    if (!actor) return null;
    if (actor.token?.id) {
      return combat.combatants.find((c) => c.tokenId === actor.token.id) ?? null;
    }
    return combat.combatants.find((c) => c.actorId === actor.id) ?? null;
  };

  const atkC = findCombatant(attackerActor);
  if (!atkC) {
    return { engaged: false, flankBonus: 0, engagedAlliesCount: 0, declaredRange: null };
  }

  const engagements = getCombatEngagements(combat);
  const attackerOpponents = getEngagedOpponents(engagements, atkC.id);
  const engagedAny = attackerOpponents.length > 0;

  const tgtC = findCombatant(targetActor);
  if (!tgtC) {
    return { engaged: engagedAny, flankBonus: 0, engagedAlliesCount: 0, declaredRange: null };
  }

  const lookup = buildCombatantsLookup(combat);
  const flank = calculateFlankBonus({
    engagements,
    attackerId: atkC.id,
    targetId: tgtC.id,
    combatantsById: lookup,
    isMelee
  });
  const declaredRange = getAbstractRangePair(getCombatRanges(combat), atkC.id, tgtC.id);

  return {
    engaged: engagedAny,
    flankBonus: flank.bonus,
    engagedAlliesCount: flank.engagedAlliesCount,
    declaredRange
  };
}

const recoverGuardLocks = new Set();

/**
 * Avalia se um ator pode executar Recompor Guarda (CAND-GUARDA-01 / G07–G08).
 */
export function evaluateRecoverGuardEligibility({
  actor,
  combat = null,
  combatant = null,
  gmActionOverride = false,
  user = globalThis.game?.user
} = {}) {
  if (!actor) {
    return { allowed: false, reason: "invalidActor", access: null };
  }
  if (actor.system?.guard?.high !== false) {
    return { allowed: false, reason: "guardAlreadyHigh", access: null };
  }
  if (
    Boolean(actor.system?.downed?.active)
    || Boolean(actor.system?.deathSaves?.dead)
    || Boolean(actor.system?.mentalHealth?.collapsed)
  ) {
    return { allowed: false, reason: "actorIncapacitated", access: null };
  }
  const access = evaluateCombatMainActionAccess(actor, { combat, combatant, gmActionOverride, user });
  if (!access.allowed) {
    return { allowed: false, reason: access.reason, access };
  }
  return { allowed: true, reason: null, access };
}

/**
 * Executa a ação Recompor Guarda (restaura Guarda Alta sem teste/PD/LUC; consome 1 Principal em combate).
 */
export async function performRecoverGuardAction(
  actor,
  { combat = null, combatant = null, gmActionOverride = false } = {}
) {
  if (!actor || warnIfMentallyCollapsed(actor)) return null;
  const lockKey = actor.uuid || actor.id;
  if (recoverGuardLocks.has(lockKey)) return null;
  recoverGuardLocks.add(lockKey);

  try {
    const evalRes = evaluateRecoverGuardEligibility({ actor, combat, combatant, gmActionOverride });
    if (!evalRes.allowed) {
      globalThis.ui?.notifications?.warn?.(globalThis.game.i18n.localize(`ECHOES.PhaseF.errors.${evalRes.reason}`));
      return null;
    }

    if (evalRes.access?.inCombat && evalRes.access.consumesAction && evalRes.access.combatant && evalRes.access.nextResources) {
      await updateCombatantResources(evalRes.access.combatant, evalRes.access.nextResources);
    }

    await actor.update({ "system.guard.high": true });

    await postTacticalCard(actor, {
      title: globalThis.game.i18n.localize("ECHOES.PhaseF.recoverGuardTitle"),
      badge: globalThis.game.i18n.localize("ECHOES.PhaseF.recoverGuardBadge"),
      summary: globalThis.game.i18n.format("ECHOES.PhaseF.recoverGuardSummary", {
        name: actor.name
      }),
      details: []
    });

    return { recovered: true, guardHigh: true };
  } finally {
    recoverGuardLocks.delete(lockKey);
  }
}
