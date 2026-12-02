import { ATTRIBUTE_IDS, SKILL_IDS, DUEL_STANCES, DUEL_BIDS, RULES } from "../constants.mjs";

/**
 * Engine Pura de Duelos 1.0 (SPEC §16 — sem dependência de API Foundry).
 *
 * Invariantes confirmadas:
 * - Momentum 0..5 (5 = vitória; marco 3 concede +2 uma única vez na Troca SEGUINTE).
 * - Tensão 0..6 (+1 natural no início de cada Troca + aposta 0/1/2).
 * - Jokenpô: aggressive > technical > defensive > aggressive (+2 vencedor, +0 empate).
 * - Apostas: 0 (+0T/+0Init/+0Roll), 1 (+1T/+1Init/+2Roll), 2 (+2T/+2Init/+4Roll).
 * - Prioridade dá +1 APENAS na 1ª Troca; nas demais serve para desempates.
 * - Margem: 1..2 => +1 Momentum, 3..4 => +2, 5+ => +3; empate => +1 para quem tem Prioridade.
 * - Vitória por 5 Momentum é verificada ANTES de punir Tensão >= 6.
 * - Sem rolagem de dano em Trocas intermediárias; Golpe Decisivo Letal (+2 acerto / +4 dano) ou Não Letal.
 */

export const BID_CONFIG = Object.freeze({
  0: Object.freeze({ id: "prudent", tensionDelta: 0, initBonus: 0, rollBonus: 0 }),
  1: Object.freeze({ id: "determined", tensionDelta: 1, initBonus: 1, rollBonus: 2 }),
  2: Object.freeze({ id: "reckless", tensionDelta: 2, initBonus: 2, rollBonus: 4 })
});

export function evaluateJokenpo(stanceA, stanceB) {
  if (!DUEL_STANCES.includes(stanceA) || !DUEL_STANCES.includes(stanceB)) {
    throw new RangeError(`Postura de duelo inválida: ${stanceA} vs ${stanceB}`);
  }
  if (stanceA === stanceB) {
    return { winner: null, bonusA: 0, bonusB: 0 };
  }
  const aWins =
    (stanceA === "aggressive" && stanceB === "technical") ||
    (stanceA === "technical" && stanceB === "defensive") ||
    (stanceA === "defensive" && stanceB === "aggressive");

  return aWins
    ? { winner: "A", bonusA: RULES.duelStanceBonus, bonusB: 0 }
    : { winner: "B", bonusA: 0, bonusB: RULES.duelStanceBonus };
}

export function getBidBonuses(bid) {
  const num = Math.trunc(Number(bid));
  if (!DUEL_BIDS.includes(num)) {
    throw new RangeError(`Aposta de duelo inválida: ${bid}`);
  }
  return BID_CONFIG[num];
}

export function calculateMomentumGain(margin) {
  const m = Math.trunc(Number(margin) || 0);
  if (m <= 0) return 0;
  if (m <= 2) return 1;
  if (m <= 4) return 2;
  return 3;
}

/**
 * Bônus progressivo contínuo de Momentum (Echoes v1.0 — Seção 13):
 * - 0..2 Momentum => +0
 * - 3..4 Momentum => +1
 * - 5..9 Momentum => +2 (substitui +1 — NUNCA soma +3!)
 * Avaliado sempre pelo Momentum existente ANTES da Troca iniciar (passa a valer na Troca seguinte).
 */
export function getDuelMomentumStageBonus(momentum) {
  const m = Math.max(0, Math.trunc(Number(momentum) || 0));
  if (m >= RULES.duelMomentumStage2Threshold) return RULES.duelMomentumStage2Bonus;
  if (m >= RULES.duelMomentumStage1Threshold) return RULES.duelMomentumStage1Bonus;
  return 0;
}

export function resolveExchangePriority(baseInitiativeA, bidA, baseInitiativeB, bidB, previousPriority = null) {
  const effA = (Number(baseInitiativeA) || 0) + getBidBonuses(bidA).initBonus;
  const effB = (Number(baseInitiativeB) || 0) + getBidBonuses(bidB).initBonus;
  if (effA > effB) return { priority: "A", effInitA: effA, effInitB: effB };
  if (effB > effA) return { priority: "B", effInitA: effA, effInitB: effB };
  return { priority: previousPriority, effInitA: effA, effInitB: effB };
}

/**
 * Cria o estado público inicial de uma sessão de Duelo (NUNCA contém stance/bid pendentes).
 */
export function createDuelSessionState({
  id,
  actorAUuid,
  actorBUuid,
  actorAId = "",
  actorBId = "",
  actorAName = "Duelista A",
  actorBName = "Duelista B",
  actorAImg = "",
  actorBImg = "",
  tokenAUuid = null,
  tokenBUuid = null,
  ownerAUserId = "",
  ownerBUserId = "",
  baseInitiativeA = 0,
  baseInitiativeB = 0,
  competencyA = { attributeId: "physical", skillId: "melee", label: "Físico + Armas Brancas", bonus: 0 },
  competencyB = { attributeId: "physical", skillId: "melee", label: "Físico + Armas Brancas", bonus: 0 },
  showToAll = false,
  publishExchangeCards = true,
  tensionLimit = RULES.duelTensionDefault,
  momentumMax = RULES.duelMomentumMax
} = {}) {
  const initA = Number(baseInitiativeA) || 0;
  const initB = Number(baseInitiativeB) || 0;
  const initialPriority = initA > initB ? "A" : initB > initA ? "B" : null;
  const safeTensionLimit = Number(tensionLimit) === RULES.duelTensionExperimental
    ? RULES.duelTensionExperimental
    : RULES.duelTensionDefault;
  const safeMomentumMax = Math.max(1, Math.trunc(Number(momentumMax) || RULES.duelMomentumMax));

  return {
    id: id || `duel_${Date.now().toString(36)}`,
    status: "waiting", // waiting | decisiveStrike | tiebreaker | finished | cancelled
    round: 1,
    momentumMax: safeMomentumMax,
    tensionLimit: safeTensionLimit,
    showToAll: Boolean(showToAll),
    publishExchangeCards: publishExchangeCards !== false,
    actorAUuid: String(actorAUuid || ""),
    actorBUuid: String(actorBUuid || ""),
    actorAId: String(actorAId || ""),
    actorBId: String(actorBId || ""),
    actorAName: String(actorAName || "Duelista A"),
    actorBName: String(actorBName || "Duelista B"),
    actorAImg: String(actorAImg || ""),
    actorBImg: String(actorBImg || ""),
    tokenAUuid: tokenAUuid || null,
    tokenBUuid: tokenBUuid || null,
    ownerAUserId: String(ownerAUserId || ""),
    ownerBUserId: String(ownerBUserId || ""),
    competencyA: { ...competencyA },
    competencyB: { ...competencyB },
    baseInitiativeA: initA,
    baseInitiativeB: initB,
    momentumA: 0,
    momentumB: 0,
    tensionA: 0,
    tensionB: 0,
    advantagePendingA: false,
    advantagePendingB: false,
    advantageGrantedA: false,
    advantageGrantedB: false,
    priority: initialPriority,
    lockedA: false,
    lockedB: false,
    stateVersion: 1,
    winnerSide: null,
    victoryReason: null,
    decisiveMode: null,
    lastResult: null,
    history: []
  };
}

/**
 * Valida se uma submissão de escolha secreta pertence à versão/rodada atual do duelo.
 */
export function validateChoiceSubmission(state, { duelId, round, stateVersion, side, stance, bid }) {
  if (!state || state.status !== "waiting") {
    return { valid: false, reason: "duelNotWaiting" };
  }
  if (duelId && duelId !== state.id) {
    return { valid: false, reason: "sessionMismatch" };
  }
  if (Number(round) !== state.round) {
    return { valid: false, reason: "roundMismatch" };
  }
  if (stateVersion !== undefined && Number(stateVersion) !== state.stateVersion) {
    return { valid: false, reason: "staleStateVersion" };
  }
  if (side !== "A" && side !== "B") {
    return { valid: false, reason: "invalidSide" };
  }
  if (side === "A" && state.lockedA) {
    return { valid: false, reason: "alreadyLocked" };
  }
  if (side === "B" && state.lockedB) {
    return { valid: false, reason: "alreadyLocked" };
  }
  if (!DUEL_STANCES.includes(stance)) {
    return { valid: false, reason: "invalidStance" };
  }
  if (!DUEL_BIDS.includes(Math.trunc(Number(bid)))) {
    return { valid: false, reason: "invalidBid" };
  }
  return { valid: true, reason: null };
}

/**
 * Resolve uma Troca completa de Duelo 1.0 de forma 100% pura e determinística (SPEC §16.5).
 * Nunca muta o objeto `state` de entrada.
 */
export function resolveDuelExchange(
  state,
  {
    stanceA,
    bidA,
    roll2d6A,
    facesA = [],
    competencyBonusA = 0,
    critBonusA = 0,
    isNaturalCritA = false,
    isNaturalFumbleA = false,
    stanceB,
    bidB,
    roll2d6B,
    facesB = [],
    competencyBonusB = 0,
    critBonusB = 0,
    isNaturalCritB = false,
    isNaturalFumbleB = false
  }
) {
  if (!state || state.status !== "waiting") {
    throw new Error("resolveDuelExchange requer um duelo no estado 'waiting'.");
  }

  const momentumMax = Math.max(1, Math.trunc(Number(state.momentumMax) || RULES.duelMomentumMax));
  const tensionLimit = Number(state.tensionLimit) === RULES.duelTensionExperimental
    ? RULES.duelTensionExperimental
    : RULES.duelTensionDefault;

  const bidInfoA = getBidBonuses(bidA);
  const bidInfoB = getBidBonuses(bidB);

  // 1 & 3. Tensão natural (+1 por troca) + Tensão da aposta (respeita snapshot tensionLimit 6 ou 9)
  const rawTensionA = (Number(state.tensionA) || 0) + 1 + bidInfoA.tensionDelta;
  const rawTensionB = (Number(state.tensionB) || 0) + 1 + bidInfoB.tensionDelta;
  const tensionA = Math.min(tensionLimit, rawTensionA);
  const tensionB = Math.min(tensionLimit, rawTensionB);

  // 3. Prioridade da Troca (Iniciativa-base + aposta)
  const prioInfo = resolveExchangePriority(
    state.baseInitiativeA,
    bidA,
    state.baseInitiativeB,
    bidB,
    state.priority
  );
  const priority = prioInfo.priority;

  // 4. Jokenpô
  const jokenpo = evaluateJokenpo(stanceA, stanceB);

  // 5. Rolagem da Troca (Echoes v1.0 — Seção 13):
  // Bônus progressivo avaliado ANTES da Troca (0..2 => +0, 3..4 => +1, 5..9 => +2; nunca +3!)
  // + Crítico Natural 6,6 (+1d6/+2d6 na Troca) + Prioridade 1ª Troca (+1)
  const prevMomA = Number(state.momentumA) || 0;
  const prevMomB = Number(state.momentumB) || 0;
  const stageBonusA = getDuelMomentumStageBonus(prevMomA);
  const stageBonusB = getDuelMomentumStageBonus(prevMomB);
  const firstRoundPrioA = state.round === 1 && priority === "A" ? 1 : 0;
  const firstRoundPrioB = state.round === 1 && priority === "B" ? 1 : 0;
  const safeCritBonusA = isNaturalCritA ? Math.max(0, Number(critBonusA) || 0) : 0;
  const safeCritBonusB = isNaturalCritB ? Math.max(0, Number(critBonusB) || 0) : 0;

  const totalA =
    (Number(roll2d6A) || 0) +
    safeCritBonusA +
    (Number(competencyBonusA) || 0) +
    bidInfoA.rollBonus +
    jokenpo.bonusA +
    stageBonusA +
    firstRoundPrioA;

  const totalB =
    (Number(roll2d6B) || 0) +
    safeCritBonusB +
    (Number(competencyBonusB) || 0) +
    bidInfoB.rollBonus +
    jokenpo.bonusB +
    stageBonusB +
    firstRoundPrioB;

  // 6 & 7. Comparação e ganho de Momentum (1,1 natural perde automaticamente a Troca, salvo duplo 1,1)
  let exchangeWinner = null;
  let margin = 0;
  let momentumGainA = 0;
  let momentumGainB = 0;
  let wonByPriorityTie = false;
  let decidedByFumble = false;

  if (isNaturalFumbleA && !isNaturalFumbleB) {
    exchangeWinner = "B";
    margin = Math.max(1, totalB - totalA);
    momentumGainB = calculateMomentumGain(margin);
    decidedByFumble = true;
  } else if (isNaturalFumbleB && !isNaturalFumbleA) {
    exchangeWinner = "A";
    margin = Math.max(1, totalA - totalB);
    momentumGainA = calculateMomentumGain(margin);
    decidedByFumble = true;
  } else if (totalA > totalB) {
    exchangeWinner = "A";
    margin = totalA - totalB;
    momentumGainA = calculateMomentumGain(margin);
  } else if (totalB > totalA) {
    exchangeWinner = "B";
    margin = totalB - totalA;
    momentumGainB = calculateMomentumGain(margin);
  } else if (priority === "A") {
    exchangeWinner = "A";
    momentumGainA = 1;
    wonByPriorityTie = true;
  } else if (priority === "B") {
    exchangeWinner = "B";
    momentumGainB = 1;
    wonByPriorityTie = true;
  }

  const momentumA = Math.min(momentumMax, prevMomA + momentumGainA);
  const momentumB = Math.min(momentumMax, prevMomB + momentumGainB);

  // 8. Marcos progressivos alcançados (aplicam a partir da PRÓXIMA Troca — nunca retroativamente!)
  const nextStageBonusA = getDuelMomentumStageBonus(momentumA);
  const nextStageBonusB = getDuelMomentumStageBonus(momentumB);
  const enteredStage1A = prevMomA < RULES.duelMomentumStage1Threshold && momentumA >= RULES.duelMomentumStage1Threshold && momentumA < RULES.duelMomentumStage2Threshold;
  const enteredStage1B = prevMomB < RULES.duelMomentumStage1Threshold && momentumB >= RULES.duelMomentumStage1Threshold && momentumB < RULES.duelMomentumStage2Threshold;
  const enteredStage2A = prevMomA < RULES.duelMomentumStage2Threshold && momentumA >= RULES.duelMomentumStage2Threshold;
  const enteredStage2B = prevMomB < RULES.duelMomentumStage2Threshold && momentumB >= RULES.duelMomentumStage2Threshold;

  // 9. Verificar vitória por 10 Momentum ANTES de punir Exposição por Tensão >= tensionLimit
  let status = "waiting";
  let winnerSide = null;
  let victoryReason = null;

  if (momentumA >= momentumMax && momentumB >= momentumMax) {
    if (priority) {
      status = "decisiveStrike";
      winnerSide = priority;
      victoryReason = "momentum10";
    } else {
      status = "tiebreaker";
      victoryReason = "simultaneousMomentum10";
    }
  } else if (momentumA >= momentumMax) {
    status = "decisiveStrike";
    winnerSide = "A";
    victoryReason = "momentum10";
  } else if (momentumB >= momentumMax) {
    status = "decisiveStrike";
    winnerSide = "B";
    victoryReason = "momentum10";
  } else {
    // 10 & 11. Verificar Exposição por Tensão >= tensionLimit (6 padrão ou 9 experimental)
    const exposedA = rawTensionA >= tensionLimit;
    const exposedB = rawTensionB >= tensionLimit;

    if (exposedA && !exposedB) {
      status = "decisiveStrike";
      winnerSide = "B";
      victoryReason = "tensionExposureA";
    } else if (exposedB && !exposedA) {
      status = "decisiveStrike";
      winnerSide = "A";
      victoryReason = "tensionExposureB";
    } else if (exposedA && exposedB) {
      if (exchangeWinner) {
        status = "decisiveStrike";
        winnerSide = exchangeWinner;
        victoryReason = "doubleExposure";
      } else if (priority) {
        status = "decisiveStrike";
        winnerSide = priority;
        victoryReason = "doubleExposurePriority";
      } else {
        status = "tiebreaker";
        victoryReason = "doubleExposureTiebreaker";
      }
    }
  }

  const exchangeResult = {
    exchangeId: `${state.id}:r${state.round}`,
    round: state.round,
    momentumMax,
    tensionLimit,
    stanceA,
    bidA: Math.trunc(Number(bidA)),
    stanceB,
    bidB: Math.trunc(Number(bidB)),
    jokenpoWinner: jokenpo.winner,
    jokenpoBonusA: jokenpo.bonusA,
    jokenpoBonusB: jokenpo.bonusB,
    roll2d6A: Number(roll2d6A) || 0,
    facesA: [...facesA],
    critBonusA: safeCritBonusA,
    isNaturalCritA: Boolean(isNaturalCritA),
    isNaturalFumbleA: Boolean(isNaturalFumbleA),
    competencyBonusA: Number(competencyBonusA) || 0,
    bidRollBonusA: bidInfoA.rollBonus,
    stageBonusA,
    advBonusA: stageBonusA,
    firstRoundPrioA,
    totalA,
    roll2d6B: Number(roll2d6B) || 0,
    facesB: [...facesB],
    critBonusB: safeCritBonusB,
    isNaturalCritB: Boolean(isNaturalCritB),
    isNaturalFumbleB: Boolean(isNaturalFumbleB),
    competencyBonusB: Number(competencyBonusB) || 0,
    bidRollBonusB: bidInfoB.rollBonus,
    stageBonusB,
    advBonusB: stageBonusB,
    firstRoundPrioB,
    totalB,
    priority,
    effInitA: prioInfo.effInitA,
    effInitB: prioInfo.effInitB,
    exchangeWinner,
    wonByPriorityTie,
    decidedByFumble,
    margin,
    momentumGainA,
    momentumGainB,
    momentumA,
    momentumB,
    nextStageBonusA,
    nextStageBonusB,
    tensionA,
    tensionB,
    enteredStage1A,
    enteredStage1B,
    enteredStage2A,
    enteredStage2B,
    triggeredMilestoneA: enteredStage1A || enteredStage2A,
    triggeredMilestoneB: enteredStage1B || enteredStage2B,
    winnerSide,
    victoryReason
  };

  const nextState = {
    ...state,
    status,
    round: status === "waiting" ? state.round + 1 : state.round,
    momentumMax,
    tensionLimit,
    momentumA,
    momentumB,
    tensionA,
    tensionB,
    advantagePendingA: false,
    advantagePendingB: false,
    advantageGrantedA: false,
    advantageGrantedB: false,
    priority,
    lockedA: false,
    lockedB: false,
    stateVersion: (Number(state.stateVersion) || 0) + 1,
    winnerSide,
    victoryReason,
    lastResult: exchangeResult,
    history: [...(state.history ?? []), exchangeResult]
  };

  return { state: nextState, result: exchangeResult };
}

/**
 * Resolve rolagem final de desempate em caso de dupla exposição sem prioridade definida.
 */
export function resolveDuelTiebreaker(state, { totalA, totalB }) {
  if (!state || state.status !== "tiebreaker") {
    throw new Error("resolveDuelTiebreaker requer duelo em estado 'tiebreaker'.");
  }
  const tA = Number(totalA) || 0;
  const tB = Number(totalB) || 0;
  if (tA === tB) {
    return {
      resolved: false,
      state: { ...state, stateVersion: state.stateVersion + 1 }
    };
  }
  const winnerSide = tA > tB ? "A" : "B";
  return {
    resolved: true,
    state: {
      ...state,
      status: "decisiveStrike",
      winnerSide,
      victoryReason: "tiebreakerWin",
      stateVersion: state.stateVersion + 1
    }
  };
}

const DEFAULT_STANCE_LABELS_PT = Object.freeze({
  aggressive: "Agressiva",
  defensive: "Defensiva",
  technical: "Técnica"
});

/**
 * Gera resumo narrativo determinístico em português para uma Troca de Duelo (Fase H3.4).
 * Função pura testável fora do Foundry, cobrindo vitória por margem, empate com prioridade,
 * empate puro, leitura de Jokenpô, marco de 3 Momentum, Exposição, Dupla Exposição e 5 Momentum.
 */
export function buildExchangeNarrativeSummary(
  result,
  {
    nameA = "Duelista A",
    nameB = "Duelista B",
    stanceLabels = DEFAULT_STANCE_LABELS_PT
  } = {}
) {
  if (!result) return "";
  const stanceA = stanceLabels[result.stanceA] ?? result.stanceA;
  const stanceB = stanceLabels[result.stanceB] ?? result.stanceB;
  const parts = [];

  if (result.exchangeWinner === "A" || result.exchangeWinner === "B") {
    const isA = result.exchangeWinner === "A";
    const winnerName = isA ? nameA : nameB;
    const loserName = isA ? nameB : nameA;
    const winnerTotal = isA ? result.totalA : result.totalB;
    const loserTotal = isA ? result.totalB : result.totalA;
    const winnerStance = isA ? stanceA : stanceB;
    const loserStance = isA ? stanceB : stanceA;
    const momGain = isA ? result.momentumGainA : result.momentumGainB;

    if (result.wonByPriorityTie) {
      parts.push(
        `Empate numérico (${result.totalA} vs ${result.totalB}) na Troca ${result.round}: ${winnerName} prevalece pela Prioridade e garante +${momGain} Momentum.`
      );
    } else {
      parts.push(
        `${winnerName} vence a Troca ${result.round} (${winnerTotal} vs ${loserTotal}, margem +${result.margin}) com postura ${winnerStance} diante da postura ${loserStance} de ${loserName}, conquistando +${momGain} Momentum.`
      );
    }
  } else {
    parts.push(
      `Troca ${result.round} empatada (${result.totalA} vs ${result.totalB}) entre ${nameA} (${stanceA}) e ${nameB} (${stanceB}); ninguém conquista Momentum.`
    );
  }

  if (result.jokenpoWinner === "A") {
    parts.push(`${nameA} obteve leitura tática superior (+${result.jokenpoBonusA || 2}).`);
  } else if (result.jokenpoWinner === "B") {
    parts.push(`${nameB} obteve leitura tática superior (+${result.jokenpoBonusB || 2}).`);
  }

  const tLim = Number(result.tensionLimit) || RULES.duelTensionDefault;
  const mMax = Number(result.momentumMax) || RULES.duelMomentumMax;

  if (result.isNaturalCritA) {
    parts.push(`${nameA} obteve Crítico Natural (6,6: +${result.critBonusA || 0}).`);
  }
  if (result.isNaturalCritB) {
    parts.push(`${nameB} obteve Crítico Natural (6,6: +${result.critBonusB || 0}).`);
  }
  if (result.isNaturalFumbleA) {
    parts.push(`${nameA} sofreu Falha Crítica (1,1 — complicação narrativa do Mestre).`);
  }
  if (result.isNaturalFumbleB) {
    parts.push(`${nameB} sofreu Falha Crítica (1,1 — complicação narrativa do Mestre).`);
  }

  if (result.enteredStage2A) {
    parts.push(`${nameA} atingiu 5+ Momentum (+2 a partir da próxima Troca).`);
  } else if (result.enteredStage1A) {
    parts.push(`${nameA} atingiu 3+ Momentum (+1 a partir da próxima Troca).`);
  }
  if (result.enteredStage2B) {
    parts.push(`${nameB} atingiu 5+ Momentum (+2 a partir da próxima Troca).`);
  } else if (result.enteredStage1B) {
    parts.push(`${nameB} atingiu 3+ Momentum (+1 a partir da próxima Troca).`);
  }

  if ((result.victoryReason === "momentum10" || result.victoryReason === "momentum5") && result.winnerSide) {
    const champ = result.winnerSide === "A" ? nameA : nameB;
    parts.push(`${champ} alcançou ${mMax} Momentum e conquistou o Golpe Decisivo!`);
  } else if (result.victoryReason === "tensionExposureA") {
    parts.push(`${nameA} atingiu Tensão ${tLim} e ficou Exposto — ${nameB} conquista o Golpe Decisivo!`);
  } else if (result.victoryReason === "tensionExposureB") {
    parts.push(`${nameB} atingiu Tensão ${tLim} e ficou Exposto — ${nameA} conquista o Golpe Decisivo!`);
  } else if (
    result.victoryReason === "doubleExposure" ||
    result.victoryReason === "doubleExposurePriority"
  ) {
    const champ = result.winnerSide === "A" ? nameA : nameB;
    parts.push(`Dupla Exposição (ambos em Tensão ${tLim}): ${champ} conquista o Golpe Decisivo!`);
  } else if (result.victoryReason === "doubleExposureTiebreaker") {
    parts.push("Dupla Exposição empatada sem Prioridade: rolagem final de desempate necessária!");
  }

  return parts.join(" ");
}

/**
 * Valida alteração de estilo de ataque (Atributo + Skill) entre Trocas,
 * antes da confirmação da escolha secreta do participante (jamais retroativo).
 */
export function validateCompetencyChange(
  state,
  { duelId, round, stateVersion, side, attributeId, skillId } = {}
) {
  if (!state) return { valid: false, reason: "noActiveDuel" };
  if (state.status !== "waiting") return { valid: false, reason: "duelNotWaiting" };
  if (duelId && state.id !== duelId) return { valid: false, reason: "sessionMismatch" };
  if (round !== undefined && Number(round) !== state.round) return { valid: false, reason: "roundMismatch" };
  if (stateVersion !== undefined && Number(stateVersion) !== state.stateVersion) {
    return { valid: false, reason: "staleStateVersion" };
  }
  if (side !== "A" && side !== "B") return { valid: false, reason: "invalidSide" };
  if ((side === "A" && state.lockedA) || (side === "B" && state.lockedB)) {
    return { valid: false, reason: "alreadyLocked" };
  }
  if (!ATTRIBUTE_IDS.includes(attributeId)) return { valid: false, reason: "invalidAttribute" };
  if (!SKILL_IDS.includes(skillId)) return { valid: false, reason: "invalidSkill" };
  return { valid: true };
}

/**
 * Monta os dados públicos do Guia Rápido de Duelos diretamente das constantes e da
 * configuração ativa (sem duplicar números fixos nem expor escolhas secretas).
 */
export function buildDuelQuickGuideData({
  tensionLimit = RULES.duelTensionDefault,
  momentumMax = RULES.duelMomentumMax
} = {}) {
  const safeTensionLimit = Number(tensionLimit) === RULES.duelTensionExperimental
    ? RULES.duelTensionExperimental
    : RULES.duelTensionDefault;
  const safeMomentumMax = Math.max(1, Math.trunc(Number(momentumMax) || RULES.duelMomentumMax));

  return {
    stanceWinBonus: RULES.duelStanceBonus,
    bids: DUEL_BIDS.map((bidValue) => {
      const cfg = BID_CONFIG[bidValue];
      return {
        value: bidValue,
        id: cfg.id,
        tensionDelta: cfg.tensionDelta,
        initBonus: cfg.initBonus,
        rollBonus: cfg.rollBonus
      };
    }),
    momentum: {
      margin1to2: calculateMomentumGain(1),
      margin3to4: calculateMomentumGain(3),
      margin5Plus: calculateMomentumGain(5),
      stage1Threshold: RULES.duelMomentumStage1Threshold,
      stage1Bonus: RULES.duelMomentumStage1Bonus,
      stage2Threshold: RULES.duelMomentumStage2Threshold,
      stage2Bonus: RULES.duelMomentumStage2Bonus,
      victoryTarget: safeMomentumMax
    },
    tension: {
      naturalPerExchange: 1,
      limit: safeTensionLimit,
      isExperimental: safeTensionLimit === RULES.duelTensionExperimental,
      decisiveAttackBonus: RULES.duelDecisiveAttackBonus,
      decisiveDamageBonus: RULES.duelDecisiveDamageBonus
    }
  };
}
