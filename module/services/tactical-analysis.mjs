import { RULES, SKILL_IDS, SYSTEM_ID } from "../constants.mjs";
import {
  evaluateCombatMainActionAccess,
  findCombatantForActor,
  getActiveEchoesCombat,
  getCombatantResourceState,
  updateCombatantResources
} from "./tactics.mjs";
import {
  buildCombatTurnKey,
  consumeTacticalAdvantageAtomic,
  evaluateTacticalAnalysisOutcome,
  isTacticalAnalysisAvailableThisTurn,
  resolveNextTacticalAdvantage,
  resolveTacticalAdvantageForRoll
} from "./calculations.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import { spendDeterminationPoints } from "./determination.mjs";
import {
  collectActiveManifestationModifiers,
  getActorHealthPenalty,
  resolveStackedModifiers
} from "./modifiers.mjs";
import { authorizeQuerySender } from "./query-auth.mjs";
import {
  buildBreakdownEntries,
  buildCheckFormula,
  evaluateCheckResult,
  evaluateNatural2d10Faces,
  formatSigned,
  getDifficultyMeta,
  validateAttributeValue,
  validateSkillValue
} from "./rolls.mjs";

export {
  buildCombatTurnKey,
  consumeTacticalAdvantageAtomic,
  evaluateTacticalAnalysisOutcome,
  isTacticalAnalysisAvailableThisTurn,
  resolveNextTacticalAdvantage,
  resolveTacticalAdvantageForRoll
};

export const TACTICAL_ANALYSIS_QUERY_KEY = `${SYSTEM_ID}.tacticalAnalysis`;

/** @type {Set<string>} Travas síncronas anti-corrida por analista para Análise Tática */
const tacticalAnalysisLocks = new Set();

function getActorLockKey(actor) {
  return String(actor?.uuid || actor?.token?.uuid || actor?.id || "");
}

async function resolveActorByUuidOrId(uuid, id) {
  if (uuid && typeof globalThis.fromUuid === "function") {
    try {
      const doc = await globalThis.fromUuid(uuid);
      if (doc?.actor) return doc.actor;
      if (doc) return doc;
    } catch {
      // fallback abaixo
    }
  }
  if (id && globalThis.game?.actors?.get) {
    return globalThis.game.actors.get(id) ?? null;
  }
  return null;
}

function extractDieFaces(roll) {
  const faces = [];
  for (const die of roll?.dice ?? []) {
    for (const r of die?.results ?? []) {
      if (r.active !== false) faces.push(r.result);
    }
  }
  return faces;
}

/**
 * Executa Análise Tática de forma autoritativa (GM local ou via CONFIG.queries):
 * - Valida remetente fail-closed via `authorizeQuerySender`.
 * - Valida propriedade do analista, elegibilidade do beneficiário, limite 1/turno e saldo de 1 PD.
 * - Exclui Vantagem Tática da própria fórmula.
 * - Consome 1 PD e marca o turno ao efetivar (sucesso ou falha), nunca em rejeição.
 * - Concede +2 ou +3 ao beneficiário mantendo o maior valor sem acumular.
 */
export async function executeTacticalAnalysisAuthoritative(payload = {}, queryOptions = null) {
  const analystActor = payload.analystActor
    ?? await resolveActorByUuidOrId(payload.analystActorUuid, payload.analystActorId);
  if (!analystActor || analystActor.type !== "character") {
    return { ok: false, reason: "invalidAnalyst" };
  }

  const auth = await authorizeQuerySender({
    payload,
    queryOptions,
    canExecute: (user) => Boolean(user.isGM || analystActor.testUserPermission?.(user, "OWNER"))
  });
  if (!auth.ok) {
    return { ok: false, reason: auth.reason === "noPermission" ? "unauthorized" : auth.reason };
  }

  if (analystActor.system?.mentalHealth?.collapsed === true) return { ok: false, reason: "mentalCollapse" };

  const lockKey = getActorLockKey(analystActor);
  if (tacticalAnalysisLocks.has(lockKey)) {
    return { ok: false, reason: "inProgress" };
  }
  tacticalAnalysisLocks.add(lockKey);

  try {
    const beneficiaryActor = payload.beneficiaryActor
      ?? (payload.beneficiaryActorUuid || payload.beneficiaryActorId
        ? await resolveActorByUuidOrId(payload.beneficiaryActorUuid, payload.beneficiaryActorId)
        : analystActor);
    if (!beneficiaryActor || beneficiaryActor.type !== "character") {
      return { ok: false, reason: "invalidBeneficiary" };
    }

    const skillId = typeof payload.skillId === "string" && SKILL_IDS.includes(payload.skillId)
      ? payload.skillId
      : null;
    if (!skillId) {
      return { ok: false, reason: "invalidSkill" };
    }

    const turnState = isTacticalAnalysisAvailableThisTurn({
      actor: analystActor,
      combat: payload.combat ?? globalThis.game?.combat ?? null
    });

    if (!turnState.inCombat && !auth.user.isGM) {
      return { ok: false, reason: "outOfCombatGmRequired" };
    }
    if (turnState.inCombat && turnState.usedThisTurn) {
      return { ok: false, reason: "alreadyUsedThisTurn" };
    }

    const pdSpend = spendDeterminationPoints(
      analystActor.system?.determination?.value ?? 0,
      RULES.tacticalAnalysisPdCost
    );
    if (!pdSpend.allowed) {
      return { ok: false, reason: "insufficientPd" };
    }

    const attrValue = validateAttributeValue(analystActor.system?.attributes?.intellect ?? 0);
    const skillValue = validateSkillValue(analystActor.system?.skills?.[skillId] ?? 0);

    const items = Array.from(analystActor.items ?? []);
    const includeManifestations = payload.includeManifestations !== false;
    const rawMods = includeManifestations
      ? collectActiveManifestationModifiers(items, {
          effectTypes: ["testBonus", "effectiveAttribute"],
          attributeId: "intellect",
          skillId
        })
      : [];
    const stacked = resolveStackedModifiers(rawMods);

    const { penalty: consequencePenalty } = getActorHealthPenalty(analystActor, {
      attributeId: "intellect", skillId, includeContextual: payload.applyConsequencePenalty
    });

    const sitBonus = Number.isFinite(Number(payload.situationalBonus))
      ? Math.max(-20, Math.min(20, Math.trunc(Number(payload.situationalBonus))))
      : 0;

    // Vantagem Tática NUNCA entra na fórmula de outra Análise Tática!
    const formula = buildCheckFormula([attrValue, skillValue, stacked.total, consequencePenalty, sitBonus]);
    const difficulty = Number.isFinite(Number(payload.difficulty))
      ? Math.max(1, Math.trunc(Number(payload.difficulty)))
      : RULES.defaultDifficulty;

    const roll = new foundry.dice.Roll(formula);
    await roll.evaluate();
    const faces = extractDieFaces(roll);
    const natEval = evaluateNatural2d10Faces(faces);
    const evaluation = evaluateCheckResult(roll.total, difficulty, {
      isNaturalCrit: natEval.isNaturalCrit,
      isNaturalFumble: natEval.isNaturalFumble
    });
    const outcome = evaluateTacticalAnalysisOutcome(evaluation);

    // Efetiva consumo de 1 PD e registra chave de turno de combate no analista
    const analystUpdate = { "system.determination.value": pdSpend.next };
    if (turnState.inCombat && turnState.turnKey) {
      analystUpdate["system.tacticalAnalysisLastTurnKey"] = turnState.turnKey;
    }
    await analystActor.update(analystUpdate);

    // Aplica Vantagem Tática ao beneficiário (mantendo maior valor; falha preserva valor anterior)
    const prevAdvantage = Math.max(0, Math.trunc(Number(beneficiaryActor.system?.tacticalAdvantage ?? 0) || 0));
    const nextAdvantage = resolveNextTacticalAdvantage(prevAdvantage, outcome.grantedBonus);
    if (outcome.grantedBonus > 0 && nextAdvantage !== prevAdvantage) {
      await beneficiaryActor.update({ "system.tacticalAdvantage": nextAdvantage });
    }

    const attributeLabel = game.i18n.localize("ECHOES.Attributes.intellect.label");
    const skillLabel = game.i18n.localize(`ECHOES.Skills.${skillId}`);
    const diffMeta = getDifficultyMeta(evaluation.difficulty);
    const breakdown = buildBreakdownEntries({
      attributeLabel,
      attributeValue: attrValue,
      skillLabel,
      skillValue,
      appliedModifiers: stacked.applied,
      consequencePenalty,
      consequenceLabel: game.i18n.localize("ECHOES.V1.sequelasTitle"),
      situationalBonus: sitBonus,
      situationalLabel: game.i18n.localize("ECHOES.Rolls.situationalBonus")
    });

    const outcomeText = outcome.grantedBonus > 0
      ? game.i18n.format("ECHOES.TacticalAnalysis.chatGranted", {
          beneficiary: beneficiaryActor.name,
          bonus: formatSigned(outcome.grantedBonus),
          final: formatSigned(nextAdvantage)
        })
      : game.i18n.localize("ECHOES.TacticalAnalysis.chatFailed");

    const checkCardState = {
      actorName: analystActor.name,
      actorImg: analystActor.img,
      checkTitle: `${game.i18n.localize("ECHOES.TacticalAnalysis.title")} (${attributeLabel} + ${skillLabel})`,
      subtitle: game.i18n.format("ECHOES.TacticalAnalysis.chatSubtitle", {
        beneficiary: beneficiaryActor.name
      }),
      formula,
      faces,
      naturalSum: natEval.naturalSum,
      critBonusFaces: [],
      isNaturalCrit: natEval.isNaturalCrit,
      isNaturalFumble: natEval.isNaturalFumble,
      autoSuccessBelowDifficulty: evaluation.autoSuccessBelowDifficulty,
      critBonusFormula: null,
      critBonusTotal: 0,
      total: roll.total,
      baseBreakdown: breakdown,
      breakdown,
      suppressedModifiers: stacked.suppressed,
      hasDifficulty: true,
      difficulty: evaluation.difficulty,
      difficultyLabel: game.i18n.localize(diffMeta.labelKey),
      success: evaluation.success,
      shifts: evaluation.shifts,
      canRerollWithPd: true,
      forceLimit: true,
      hasGmReroll: false,
      resolutionEngine: RULES.resolutionDice,
      tacticalAnalysisNote: outcomeText
    };

    const content = await foundry.applications.handlebars.renderTemplate(
      "systems/echoes/templates/chat/roll-card.hbs",
      checkCardState
    );

    const activeMessageMode = payload.messageMode || getCurrentMessageMode();
    const message = await createEchoesChatMessage(
      {
        speaker: foundry.documents.ChatMessage.getSpeaker({ actor: analystActor }),
        rolls: [roll],
        content,
        flags: {
          echoes: {
            cardType: "check",
            forceLimit: true,
            resolutionEngine: RULES.resolutionDice,
            rulesVersion: "3.0",
            isTacticalAnalysis: true,
            tacticalAnalysis: {
              analystActorUuid: analystActor.uuid || null,
              analystActorId: analystActor.id || null,
              beneficiaryActorUuid: beneficiaryActor.uuid || null,
              beneficiaryActorId: beneficiaryActor.id || null,
              beneficiaryName: beneficiaryActor.name,
              grantedBonus: outcome.grantedBonus,
              appliedAdvantage: nextAdvantage,
              turnKey: turnState.turnKey
            },
            actorId: analystActor.id,
            actorUuid: analystActor.uuid,
            attributeId: "intellect",
            skillId,
            difficulty: evaluation.difficulty,
            baseTotal: roll.total,
            critBonusTotal: 0,
            total: roll.total,
            naturalFaces: natEval.naturalFaces,
            naturalSum: natEval.naturalSum,
            isNaturalCrit: natEval.isNaturalCrit,
            isNaturalFumble: natEval.isNaturalFumble,
            critBonusFormula: null,
            success: evaluation.success,
            shifts: evaluation.shifts,
            checkCard: checkCardState
          }
        }
      },
      activeMessageMode
    );

    return {
      ok: true,
      roll,
      naturalCrit: natEval,
      evaluation,
      outcome,
      previousAdvantage: prevAdvantage,
      nextAdvantage,
      remainingPd: pdSpend.next,
      turnKey: turnState.turnKey,
      message
    };
  } finally {
    tacticalAnalysisLocks.delete(lockKey);
  }
}

/**
 * Registra o handler ponto-a-ponto `CONFIG.queries["echoes.tacticalAnalysis"]` no Foundry v14.
 */
export function registerTacticalAnalysisQuery() {
  if (!globalThis.CONFIG?.queries) return;
  globalThis.CONFIG.queries[TACTICAL_ANALYSIS_QUERY_KEY] = async (queryData, queryOptions = {}) => {
    if (!game.user?.isGM) {
      return { ok: false, reason: "notGM" };
    }
    return executeTacticalAnalysisAuthoritative(queryData, queryOptions);
  };
}

/**
 * Ponto de entrada do cliente para efetivar Análise Tática (roteia ao GM via CONFIG.queries para jogadores).
 */
export async function performTacticalAnalysis(analystActor, opts = {}) {
  if (!analystActor || analystActor.type !== "character") {
    return { ok: false, reason: "invalidAnalyst" };
  }

  const beneficiary = opts.beneficiaryActor ?? analystActor;
  const payload = {
    analystActorUuid: analystActor.uuid ?? null,
    analystActorId: analystActor.id ?? null,
    beneficiaryActorUuid: beneficiary?.uuid ?? null,
    beneficiaryActorId: beneficiary?.id ?? null,
    skillId: opts.skillId ?? "investigation",
    difficulty: opts.difficulty ?? RULES.defaultDifficulty,
    situationalBonus: opts.situationalBonus ?? 0,
    applyConsequencePenalty: Boolean(opts.applyConsequencePenalty),
    includeManifestations: opts.includeManifestations !== false,
    messageMode: opts.messageMode || getCurrentMessageMode(),
    senderUserId: globalThis.game?.user?.id ?? ""
  };

  let res;
  if (globalThis.game?.user?.isGM) {
    res = await executeTacticalAnalysisAuthoritative(
      { ...payload, analystActor, beneficiaryActor: beneficiary },
      { user: globalThis.game.user }
    );
  } else {
    const activeGM = globalThis.game?.users?.activeGM;
    if (!activeGM) {
      globalThis.ui?.notifications?.error?.(globalThis.game?.i18n?.localize?.("ECHOES.TacticalAnalysis.errors.noActiveGM") ?? "noActiveGM");
      return { ok: false, reason: "noActiveGM" };
    }
    res = await activeGM.query(TACTICAL_ANALYSIS_QUERY_KEY, payload);
  }

  if (res && !res.ok && res.reason) {
    const errKey = `ECHOES.TacticalAnalysis.errors.${res.reason}`;
    const msg = globalThis.game?.i18n?.has?.(errKey) ? globalThis.game.i18n.localize(errKey) : res.reason;
    globalThis.ui?.notifications?.warn?.(msg);
  }
  return res;
}

/**
 * Ajuste manual exclusivo do GM de Vantagem Tática (qualquer inteiro >= 0).
 */
export async function setActorTacticalAdvantageGM(actor, value) {
  if (!game.user?.isGM || !actor || actor.type !== "character") return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return null;
  return actor.update({ "system.tacticalAdvantage": parsed });
}

export function getTacticalSceneState() {
  try {
    const val = globalThis.game?.settings?.get?.(SYSTEM_ID, "tacticalScene");
    if (val && typeof val === "object" && val.sceneId) {
      return {
        sceneId: String(val.sceneId),
        revision: Math.max(1, Math.trunc(Number(val.revision) || 1)),
        phase: val.phase === "closing" ? "closing" : "open"
      };
    }
  } catch {
    // fallback quando setting não está registrado em testes unitários isolados
  }
  return { sceneId: "scene-1", revision: 1, phase: "open" };
}

export function hasBinaryTacticalAdvantage(actor, sceneId = null) {
  if (!actor) return false;
  const flag = actor.getFlag?.(SYSTEM_ID, "tacticalBenefit") ?? actor.flags?.[SYSTEM_ID]?.tacticalBenefit;
  if (!flag || flag.available !== true) return false;
  const targetSceneId = sceneId ?? getTacticalSceneState().sceneId;
  if (flag.sceneId && targetSceneId && flag.sceneId !== targetSceneId) return false;
  return true;
}

export async function grantBinaryTacticalAdvantage(actor, { sceneId = null, opId = null } = {}) {
  if (!actor) return { granted: false, reason: "invalidBeneficiary" };
  const activeSceneId = sceneId ?? getTacticalSceneState().sceneId;
  const current = actor.getFlag?.(SYSTEM_ID, "tacticalBenefit") ?? actor.flags?.[SYSTEM_ID]?.tacticalBenefit ?? null;
  if (current?.available === true && current.sceneId === activeSceneId) {
    return { granted: false, alreadyHasVt: true, state: current };
  }
  const next = {
    version: 1,
    sceneId: activeSceneId,
    available: true,
    grantedAt: new Date().toISOString(),
    consumedAt: null,
    lastOpId: opId ?? null
  };
  if (typeof actor.setFlag === "function") {
    await actor.setFlag(SYSTEM_ID, "tacticalBenefit", next);
  } else {
    await actor.update?.({ [`flags.${SYSTEM_ID}.tacticalBenefit`]: next });
  }
  return { granted: true, alreadyHasVt: false, state: next };
}

export async function consumeBinaryTacticalAdvantage(actor, { sceneId = null, opId = null } = {}) {
  if (!hasBinaryTacticalAdvantage(actor, sceneId)) {
    return { consumed: false, reason: "noVt" };
  }
  const current = actor.getFlag?.(SYSTEM_ID, "tacticalBenefit") ?? actor.flags?.[SYSTEM_ID]?.tacticalBenefit ?? {};
  const next = {
    version: 1,
    sceneId: sceneId ?? current.sceneId ?? getTacticalSceneState().sceneId,
    available: false,
    grantedAt: current.grantedAt ?? null,
    consumedAt: new Date().toISOString(),
    lastOpId: opId ?? current.lastOpId ?? null
  };
  if (typeof actor.setFlag === "function") {
    await actor.setFlag(SYSTEM_ID, "tacticalBenefit", next);
  } else {
    await actor.update?.({ [`flags.${SYSTEM_ID}.tacticalBenefit`]: next });
  }
  return { consumed: true, state: next };
}

export function evaluateVtGenerationMode({
  mode = "free",
  actor,
  combat = null,
  combatant = null,
  user = globalThis.game?.user
} = {}) {
  if (!actor) return { allowed: false, reason: "invalidAnalyst" };
  if (mode !== "free" && mode !== "action") {
    return { allowed: false, reason: "invalidMode" };
  }

  const activeCombat = combat ?? getActiveEchoesCombat();
  const liveCombatant = combatant ?? (activeCombat?.started ? findCombatantForActor(activeCombat, actor) : null);

  if (activeCombat?.started && liveCombatant) {
    const res = getCombatantResourceState(liveCombatant);
    if (res.vtAttempted) {
      return { allowed: false, reason: "vtAlreadyAttemptedThisTurn", combatant: liveCombatant, resources: res };
    }
    if (mode === "action") {
      const access = evaluateCombatMainActionAccess(actor, { combat: activeCombat, combatant: liveCombatant, user });
      if (!access.allowed) {
        return { allowed: false, reason: access.reason, combatant: liveCombatant, resources: res };
      }
      return {
        allowed: true,
        mode,
        pdCost: 0,
        combatant: liveCombatant,
        nextResources: { ...access.nextResources, vtAttempted: true }
      };
    }
    const isOwnTurn = !activeCombat.combatant || activeCombat.combatant.id === liveCombatant.id;
    if (!isOwnTurn && !user?.isGM) {
      return { allowed: false, reason: "notYourTurn", combatant: liveCombatant, resources: res };
    }
    const pd = Math.max(0, Math.trunc(Number(actor.system?.determination?.value ?? 0) || 0));
    if (pd < RULES.tacticalAnalysisPdCost) {
      return { allowed: false, reason: "insufficientDetermination", combatant: liveCombatant, resources: res };
    }
    return {
      allowed: true,
      mode,
      pdCost: RULES.tacticalAnalysisPdCost,
      combatant: liveCombatant,
      nextResources: { ...res, vtAttempted: true }
    };
  }

  if (mode === "free") {
    const pd = Math.max(0, Math.trunc(Number(actor.system?.determination?.value ?? 0) || 0));
    if (pd < RULES.tacticalAnalysisPdCost) {
      return { allowed: false, reason: "insufficientDetermination" };
    }
    return { allowed: true, mode, pdCost: RULES.tacticalAnalysisPdCost, combatant: null, nextResources: null };
  }
  return { allowed: true, mode, pdCost: 0, combatant: null, nextResources: null };
}

export async function advanceTacticalScene(actors = null) {
  if (!globalThis.game?.user?.isGM) return { clearedCount: 0, sceneState: getTacticalSceneState() };
  const cur = getTacticalSceneState();
  const nextScene = {
    sceneId: `scene-${cur.revision + 1}`,
    revision: cur.revision + 1,
    phase: "open"
  };
  const list = Array.isArray(actors) ? actors : Array.from(globalThis.game.actors ?? []);
  let clearedCount = 0;
  for (const actor of list) {
    if (!actor || (actor.type !== "character" && actor.type !== "npc")) continue;
    let changed = false;
    const legacy = Math.max(0, Math.trunc(Number(actor.system?.tacticalAdvantage ?? 0) || 0));
    if (legacy > 0 && actor.type === "character") {
      await actor.update({ "system.tacticalAdvantage": 0 });
      changed = true;
    }
    const bin = actor.getFlag?.(SYSTEM_ID, "tacticalBenefit") ?? actor.flags?.[SYSTEM_ID]?.tacticalBenefit;
    if (bin?.available) {
      const cleared = { ...bin, available: false, consumedAt: new Date().toISOString() };
      if (typeof actor.setFlag === "function") {
        await actor.setFlag(SYSTEM_ID, "tacticalBenefit", cleared);
      } else {
        await actor.update?.({ [`flags.${SYSTEM_ID}.tacticalBenefit`]: cleared });
      }
      changed = true;
    }
    if (changed) clearedCount += 1;
  }
  try {
    await globalThis.game?.settings?.set?.(SYSTEM_ID, "tacticalScene", nextScene);
  } catch {
    // ignora se setting não registrado em testes unitários
  }
  return { clearedCount, sceneState: nextScene };
}

/**
 * Encerramento manual de cena narrativa pelo GM: zera Vantagem Tática (legada e binária)
 * e avança a ocorrência da cena narrativa (nunca confundido com mudança de mapa).
 */
export async function clearSceneTacticalAdvantages(actors = null) {
  const res = await advanceTacticalScene(actors);
  return { clearedCount: res.clearedCount };
}
