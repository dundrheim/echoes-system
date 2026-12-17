import { ATTRIBUTE_IDS, SKILL_IDS } from "../../constants.mjs";
import { resolveActorLucidity } from "../calculations.mjs";
import { getActorHealthPenalty } from "../modifiers.mjs";

export function buildLabFighterFromActor(actorData, initiativeTotal) {
  const { system, type } = actorData;
  const lucidity = resolveActorLucidity(actorData);
  return {
    id: actorData.uuid ?? actorData.id ?? actorData._id,
    name: actorData.name,
    kind: type === "npc" && system.npc?.category === "extra" ? "figurante" : type,
    initiative: initiativeTotal,
    luc: lucidity?.value,
    maxLuc: lucidity?.max,
    afflicted: system.mentalHealth?.affliction != null,
    collapsed: system.mentalHealth?.collapsed === true,
    virtue: system.mentalHealth?.virtue === true
  };
}

export function resolveLabCompetencyAndModifier(input) {
  const { actorData, attributeId, skillId, npcBonus, manifestationModTotal = 0,
    healthPenaltyBreakdown = getActorHealthPenalty(actorData, { attributeId, skillId }) } = input;
  if (["vt", "forceLimit", "extraAttack"].some(key => Object.hasOwn(input, key))) {
    throw new Error("Recurso proibido em Duelo");
  }
  const { system, type } = actorData;
  let competence = npcBonus; // Somente o valor autorizado pela autoridade do duelo.
  if (type === "character") {
    if (!ATTRIBUTE_IDS.includes(attributeId) || !SKILL_IDS.includes(skillId)) throw new Error("Abordagem inválida");
    competence = system.attributes[attributeId] + system.skills[skillId];
  } else if (type !== "npc" || system.npc?.category === "extra") {
    throw new Error("Duelista inválido");
  }
  const afflictionPenalty = system.mentalHealth?.affliction != null ? -2 : 0;
  const modifier = manifestationModTotal + healthPenaltyBreakdown.penalty - afflictionPenalty;
  if (![competence, manifestationModTotal, healthPenaltyBreakdown.penalty, modifier].every(Number.isSafeInteger)) {
    throw new Error("Competência ou modificador inválido");
  }
  return { competence, modifier };
}

export function planLabMentalTransitions({ duelId, beforeState, afterState, lastHistoryEntry, actorUuidsBySide }) {
  if (lastHistoryEntry.type !== "exchange") return [];
  return ["A", "B"].filter(side => lastHistoryEntry.choices[side].bet > 0).map(side => {
    const collapse = lastHistoryEntry.collapse[side];
    const actorUuid = actorUuidsBySide[side];
    if (!duelId || !actorUuid) throw new Error("Identificação de transição ausente");
    return {
      side, actorUuid, eventId: `duel-lab:${duelId}:rev${beforeState.revision}:${side}`,
      betCost: lastHistoryEntry.choices[side].bet, newLuc: afterState.fighters[side].luc,
      collapseRoll: collapse?.roll ?? null, collapseResult: collapse?.result ?? null,
      virtuePolicy: afterState.config.virtuePolicy, needsAfflictionTable: collapse?.result === "aflição"
    };
  });
}

export function filterDuelLabSnapshotForUser(envelope, viewer) {
  if (!envelope) return null;
  const { schema, experimental, duelId, meta, engineState, ready } = envelope;
  if (!viewer.isGM && !viewer.canControlA && !viewer.canControlB && !meta.showToAll) return null;
  const snapshot = structuredClone({ schema, experimental, duelId, meta, engineState,
    ready: { A: ready.A === true, B: ready.B === true } });
  const state = snapshot.engineState;
  delete state.pending;
  delete snapshot.meta.pending;
  for (const side of ["A", "B"]) {
    if (viewer.isGM || viewer[`canControl${side}`] || !viewer[`isActor${side}PrivateNpc`]) continue;
    const { name } = state.fighters[side];
    state.fighters[side] = { name };
    for (const key of [`actor${side}Uuid`, `actor${side}Id`, `token${side}Uuid`, `owner${side}UserId`]) {
      delete snapshot.meta[key];
    }
    for (const rec of state.history) {
      if (rec.type !== "exchange") continue;
      for (const key of ["lucAfter", "collapse", "choices", "rolls"]) delete rec[key][side];
    }
  }
  return snapshot;
}

export function buildDuelLabViewModel(envelope, viewer) {
  const { isGM = false, canControlA = false, canControlB = false } = viewer;
  const base = { hasDuel: Boolean(envelope), experimental: true, isGM, canControlA, canControlB };
  if (!envelope) return base;
  const { engineState: state, ready, duelId } = envelope;
  const { revision, status, momentum, regularRounds, tiebreakRounds, fighters, history, outcome, winner, reason } = state;
  const controls = side => isGM || viewer[`canControl${side}`] === true;
  const active = status === "active";
  return { ...base, duelId, revision, status, momentum, regularRounds, tiebreakRounds, fighters,
    history, outcome, winner, reason, ready, threshold: state.config.threshold, maxRounds: state.config.maxRounds,
    canSubmit: active && ["A", "B"].some(side => controls(side) && !ready[side]),
    canConcede: active && (isGM || canControlA || canControlB),
    canRecordOutcome: status === "won" && outcome === null && controls(winner) };
}
