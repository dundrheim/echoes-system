import { DUEL_STANCES, DUEL_BIDS, RULES } from "../constants.mjs";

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
  publishExchangeCards = true
} = {}) {
  const initA = Number(baseInitiativeA) || 0;
  const initB = Number(baseInitiativeB) || 0;
  const initialPriority = initA > initB ? "A" : initB > initA ? "B" : null;

  return {
    id: id || `duel_${Date.now().toString(36)}`,
    status: "waiting", // waiting | decisiveStrike | tiebreaker | finished | cancelled
    round: 1,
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
    stanceB,
    bidB,
    roll2d6B,
    facesB = [],
    competencyBonusB = 0
  }
) {
  if (!state || state.status !== "waiting") {
    throw new Error("resolveDuelExchange requer um duelo no estado 'waiting'.");
  }

  const bidInfoA = getBidBonuses(bidA);
  const bidInfoB = getBidBonuses(bidB);

  // 1 & 3. Tensão natural (+1 por troca) + Tensão da aposta
  const tensionA = Math.min(RULES.duelTensionMax, (Number(state.tensionA) || 0) + 1 + bidInfoA.tensionDelta);
  const tensionB = Math.min(RULES.duelTensionMax, (Number(state.tensionB) || 0) + 1 + bidInfoB.tensionDelta);
  const rawTensionA = (Number(state.tensionA) || 0) + 1 + bidInfoA.tensionDelta;
  const rawTensionB = (Number(state.tensionB) || 0) + 1 + bidInfoB.tensionDelta;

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

  // 5. Rolagem da Troca:
  // 2d6 + Competência + bônusAposta + bônusPostura + vantagemPendente (+2) + Prioridade 1ª Troca (+1)
  const advBonusA = state.advantagePendingA ? RULES.duelMomentumAdvantageBonus : 0;
  const advBonusB = state.advantagePendingB ? RULES.duelMomentumAdvantageBonus : 0;
  const firstRoundPrioA = state.round === 1 && priority === "A" ? 1 : 0;
  const firstRoundPrioB = state.round === 1 && priority === "B" ? 1 : 0;

  const totalA =
    (Number(roll2d6A) || 0) +
    (Number(competencyBonusA) || 0) +
    bidInfoA.rollBonus +
    jokenpo.bonusA +
    advBonusA +
    firstRoundPrioA;

  const totalB =
    (Number(roll2d6B) || 0) +
    (Number(competencyBonusB) || 0) +
    bidInfoB.rollBonus +
    jokenpo.bonusB +
    advBonusB +
    firstRoundPrioB;

  // 6 & 7. Comparação e ganho de Momentum
  let exchangeWinner = null;
  let margin = 0;
  let momentumGainA = 0;
  let momentumGainB = 0;
  let wonByPriorityTie = false;

  if (totalA > totalB) {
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

  const momentumA = Math.min(RULES.duelMomentumMax, (Number(state.momentumA) || 0) + momentumGainA);
  const momentumB = Math.min(RULES.duelMomentumMax, (Number(state.momentumB) || 0) + momentumGainB);

  // 8. Marco de 3 Momentum (uma única vez; agenda +2 para a PRÓXIMA Troca — nunca na mesma!)
  let advantageGrantedA = Boolean(state.advantageGrantedA);
  let advantageGrantedB = Boolean(state.advantageGrantedB);
  let advantagePendingA = false; // vantagem usada nesta Troca é consumida
  let advantagePendingB = false;

  let triggeredMilestoneA = false;
  let triggeredMilestoneB = false;

  if (!advantageGrantedA && momentumA >= RULES.duelMomentumAdvantageThreshold) {
    advantageGrantedA = true;
    advantagePendingA = true;
    triggeredMilestoneA = true;
  }
  if (!advantageGrantedB && momentumB >= RULES.duelMomentumAdvantageThreshold) {
    advantageGrantedB = true;
    advantagePendingB = true;
    triggeredMilestoneB = true;
  }

  // 9. Verificar vitória por 5 Momentum ANTES de punir Tensão >= 6 (SPEC §16.5.9)
  let status = "waiting";
  let winnerSide = null;
  let victoryReason = null;

  if (momentumA >= RULES.duelMomentumMax && momentumB >= RULES.duelMomentumMax) {
    // Cenário excepcional (ex.: edição manual): resolve por Prioridade ou tiebreaker
    if (priority) {
      status = "decisiveStrike";
      winnerSide = priority;
      victoryReason = "momentum5";
    } else {
      status = "tiebreaker";
      victoryReason = "simultaneousMomentum5";
    }
  } else if (momentumA >= RULES.duelMomentumMax) {
    status = "decisiveStrike";
    winnerSide = "A";
    victoryReason = "momentum5";
  } else if (momentumB >= RULES.duelMomentumMax) {
    status = "decisiveStrike";
    winnerSide = "B";
    victoryReason = "momentum5";
  } else {
    // 10 & 11. Verificar Exposição por Tensão >= 6
    const exposedA = rawTensionA >= RULES.duelTensionMax;
    const exposedB = rawTensionB >= RULES.duelTensionMax;

    if (exposedA && !exposedB) {
      status = "decisiveStrike";
      winnerSide = "B";
      victoryReason = "tensionExposureA";
    } else if (exposedB && !exposedA) {
      status = "decisiveStrike";
      winnerSide = "A";
      victoryReason = "tensionExposureB";
    } else if (exposedA && exposedB) {
      // Dupla exposição: vencedor da Troca -> Prioridade -> rolagem final de desempate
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
    stanceA,
    bidA: Math.trunc(Number(bidA)),
    stanceB,
    bidB: Math.trunc(Number(bidB)),
    jokenpoWinner: jokenpo.winner,
    jokenpoBonusA: jokenpo.bonusA,
    jokenpoBonusB: jokenpo.bonusB,
    roll2d6A: Number(roll2d6A) || 0,
    facesA: [...facesA],
    competencyBonusA: Number(competencyBonusA) || 0,
    bidRollBonusA: bidInfoA.rollBonus,
    advBonusA,
    firstRoundPrioA,
    totalA,
    roll2d6B: Number(roll2d6B) || 0,
    facesB: [...facesB],
    competencyBonusB: Number(competencyBonusB) || 0,
    bidRollBonusB: bidInfoB.rollBonus,
    advBonusB,
    firstRoundPrioB,
    totalB,
    priority,
    effInitA: prioInfo.effInitA,
    effInitB: prioInfo.effInitB,
    exchangeWinner,
    wonByPriorityTie,
    margin,
    momentumGainA,
    momentumGainB,
    momentumA,
    momentumB,
    tensionA,
    tensionB,
    triggeredMilestoneA,
    triggeredMilestoneB,
    winnerSide,
    victoryReason
  };

  const nextState = {
    ...state,
    status,
    round: status === "waiting" ? state.round + 1 : state.round,
    momentumA,
    momentumB,
    tensionA,
    tensionB,
    advantagePendingA,
    advantagePendingB,
    advantageGrantedA,
    advantageGrantedB,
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

  if (result.triggeredMilestoneA) {
    parts.push(`${nameA} atingiu o marco de 3 Momentum (+2 na próxima Troca).`);
  }
  if (result.triggeredMilestoneB) {
    parts.push(`${nameB} atingiu o marco de 3 Momentum (+2 na próxima Troca).`);
  }

  if (result.victoryReason === "momentum5" && result.winnerSide) {
    const champ = result.winnerSide === "A" ? nameA : nameB;
    parts.push(`${champ} alcançou 5 Momentum e conquistou o Golpe Decisivo!`);
  } else if (result.victoryReason === "tensionExposureA") {
    parts.push(`${nameA} atingiu Tensão 6 e ficou Exposto — ${nameB} conquista o Golpe Decisivo!`);
  } else if (result.victoryReason === "tensionExposureB") {
    parts.push(`${nameB} atingiu Tensão 6 e ficou Exposto — ${nameA} conquista o Golpe Decisivo!`);
  } else if (
    result.victoryReason === "doubleExposure" ||
    result.victoryReason === "doubleExposurePriority"
  ) {
    const champ = result.winnerSide === "A" ? nameA : nameB;
    parts.push(`Dupla Exposição (ambos em Tensão 6): ${champ} conquista o Golpe Decisivo!`);
  } else if (result.victoryReason === "doubleExposureTiebreaker") {
    parts.push("Dupla Exposição empatada sem Prioridade: rolagem final de desempate necessária!");
  }

  return parts.join(" ");
}
