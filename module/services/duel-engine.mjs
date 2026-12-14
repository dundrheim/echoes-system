import { ATTRIBUTE_IDS, SKILL_IDS, DUEL_STANCES, DUEL_BIDS, RULES } from "../constants.mjs";

/**
 * Engine Pura de Duelos 2.0 (v3.0 M3 + D3–D5 + D8 — sem dependência de API Foundry).
 *
 * Invariantes confirmadas:
 * - Rolagens de Duelo em 2d10 (Crítico Natural 19–20; Falha Crítica Natural 2–3).
 * - Precedência antes da comparação numérica:
 *   1. Ambos Crítico Natural => +1 Momentum para cada (sem vencedor da troca).
 *   2. Ambas Falha Crítica => 0 Momentum para ambos (D4).
 *   3. Crítico Natural unilateral vence convencional ou Falha Crítica (margem >= 1 via D3).
 *   4. Falha Crítica unilateral perde para convencional (margem >= 1 via D3).
 *   5. Empate convencional => +1 Momentum para ambos (sem desempate por Prioridade).
 *   6. Margem convencional: 1..2 => +1 Momentum, 3..4 => +2, 5+ => +3.
 * - Momentum 0..10 (marcos: 3..4 => +1, 5..9 => +2; nunca acumula para +3).
 * - 10 Momentum simultâneos iniciam Troca de Desempate em 2d10 (D5), com precedência
 *   sobre Prioridade e Tensão; repete sem alterar Momentum/Tensão até vitória unilateral.
 * - Tensão 0..9 por padrão (D8; opção curta 6 ou inteiro positivo customizado pelo Mestre).
 * - Jokenpô: aggressive > technical > defensive > aggressive (+2 vencedor, +0 empate).
 * - Apostas: 0 (+0T/+0Init/+0Roll), 1 (+1T/+1Init/+2Roll), 2 (+2T/+2Init/+4Roll).
 * - Prioridade dá +1 APENAS na 1ª Troca; mantém critério de dupla exposição fora do 10 Momentum.
 * - Sem rolagem de dano em Trocas intermediárias; Golpe Decisivo Letal (+2 acerto / +4 dano) ou Não Letal.
 */

export function normalizeDuelTensionLimit(tensionLimit = RULES.duelTensionDefault) {
  const numeric = Math.trunc(Number(tensionLimit));
  if (!Number.isFinite(numeric) || numeric < 1) {
    return RULES.duelTensionDefault;
  }
  return numeric;
}

export function isLegacy2d6DuelState(state) {
  if (!state || typeof state !== "object") return false;
  if (state.resolutionEngine === "2d10") return false;
  if (state.resolutionEngine === "2d6") return true;
  if (typeof state.rulesVersion === "string" && state.rulesVersion.startsWith("3.")) return false;
  return Boolean(
    state.id ||
    state.actorAUuid ||
    state.actorBUuid ||
    (Array.isArray(state.history) && state.history.length > 0)
  );
}

function resolveDuelNaturalFlags(faces = [], explicitCrit, explicitFumble) {
  const validFaces = Array.isArray(faces) && faces.length >= 2
    ? faces.slice(0, 2).map((n) => Number(n))
    : [];
  const hasNumericFaces = validFaces.length === 2
    && validFaces.every((n) => Number.isInteger(n) && n >= 1 && n <= RULES.resolutionDieFaces);
  const naturalSum = hasNumericFaces ? validFaces[0] + validFaces[1] : null;

  const isCrit = explicitCrit !== undefined
    ? Boolean(explicitCrit)
    : (naturalSum !== null && naturalSum >= RULES.naturalCritMinSum);
  const isFumble = !isCrit && (explicitFumble !== undefined
    ? Boolean(explicitFumble)
    : (naturalSum !== null && naturalSum <= RULES.naturalFumbleMaxSum));

  return { isCrit, isFumble };
}

/**
 * Avalia os 9 cruzamentos canônicos 2d10 entre Duelista A e Duelista B (compartilhado por
 * resolveDuelExchange e resolveDuelTiebreaker).
 */
export function evaluateDuelOutcome2d10({
  totalA = 0,
  isNaturalCritA = false,
  isNaturalFumbleA = false,
  totalB = 0,
  isNaturalCritB = false,
  isNaturalFumbleB = false
} = {}) {
  const numA = Number(totalA) || 0;
  const numB = Number(totalB) || 0;
  const critA = Boolean(isNaturalCritA);
  const critB = Boolean(isNaturalCritB);
  const fumbleA = !critA && Boolean(isNaturalFumbleA);
  const fumbleB = !critB && Boolean(isNaturalFumbleB);

  if (critA && critB) {
    return {
      outcome: "doubleCrit",
      winnerSide: null,
      margin: 0,
      momentumGainA: 1,
      momentumGainB: 1,
      decidedByCrit: false,
      decidedByFumble: false,
      bothGainMomentum: true,
      isTie: true
    };
  }

  if (fumbleA && fumbleB) {
    return {
      outcome: "doubleFumble",
      winnerSide: null,
      margin: 0,
      momentumGainA: 0,
      momentumGainB: 0,
      decidedByCrit: false,
      decidedByFumble: false,
      bothGainMomentum: false,
      isTie: true
    };
  }

  if (critA && !critB) {
    const margin = Math.max(1, numA - numB);
    return {
      outcome: fumbleB ? "critVsFumble" : "critWin",
      winnerSide: "A",
      margin,
      momentumGainA: calculateMomentumGain(margin),
      momentumGainB: 0,
      decidedByCrit: true,
      decidedByFumble: fumbleB,
      bothGainMomentum: false,
      isTie: false
    };
  }

  if (critB && !critA) {
    const margin = Math.max(1, numB - numA);
    return {
      outcome: fumbleA ? "critVsFumble" : "critWin",
      winnerSide: "B",
      margin,
      momentumGainA: 0,
      momentumGainB: calculateMomentumGain(margin),
      decidedByCrit: true,
      decidedByFumble: fumbleA,
      bothGainMomentum: false,
      isTie: false
    };
  }

  if (fumbleB && !fumbleA) {
    const margin = Math.max(1, numA - numB);
    return {
      outcome: "fumbleLoss",
      winnerSide: "A",
      margin,
      momentumGainA: calculateMomentumGain(margin),
      momentumGainB: 0,
      decidedByCrit: false,
      decidedByFumble: true,
      bothGainMomentum: false,
      isTie: false
    };
  }

  if (fumbleA && !fumbleB) {
    const margin = Math.max(1, numB - numA);
    return {
      outcome: "fumbleLoss",
      winnerSide: "B",
      margin,
      momentumGainA: 0,
      momentumGainB: calculateMomentumGain(margin),
      decidedByCrit: false,
      decidedByFumble: true,
      bothGainMomentum: false,
      isTie: false
    };
  }

  if (numA > numB) {
    const margin = numA - numB;
    return {
      outcome: "marginWin",
      winnerSide: "A",
      margin,
      momentumGainA: calculateMomentumGain(margin),
      momentumGainB: 0,
      decidedByCrit: false,
      decidedByFumble: false,
      bothGainMomentum: false,
      isTie: false
    };
  }

  if (numB > numA) {
    const margin = numB - numA;
    return {
      outcome: "marginWin",
      winnerSide: "B",
      margin,
      momentumGainA: 0,
      momentumGainB: calculateMomentumGain(margin),
      decidedByCrit: false,
      decidedByFumble: false,
      bothGainMomentum: false,
      isTie: false
    };
  }

  return {
    outcome: "tie",
    winnerSide: null,
    margin: 0,
    momentumGainA: 1,
    momentumGainB: 1,
    decidedByCrit: false,
    decidedByFumble: false,
    bothGainMomentum: true,
    isTie: true
  };
}

export const BID_CONFIG = Object.freeze({
  0: Object.freeze({ id: "prudent", lucidityCost: 0, tensionDelta: 0, initBonus: 0, rollBonus: 0 }),
  1: Object.freeze({ id: "determined", lucidityCost: 1, tensionDelta: 1, initBonus: 1, rollBonus: 2 }),
  2: Object.freeze({ id: "reckless", lucidityCost: 2, tensionDelta: 2, initBonus: 2, rollBonus: 4 })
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
  rulesVersion = "3.1",
  tensionLimit = RULES.duelTensionDefault,
  momentumMax = RULES.duelMomentumMax
} = {}) {
  const initA = Number(baseInitiativeA) || 0;
  const initB = Number(baseInitiativeB) || 0;
  const initialPriority = initA > initB ? "A" : initB > initA ? "B" : null;
  const safeTensionLimit = normalizeDuelTensionLimit(tensionLimit);
  const safeMomentumMax = Math.max(1, Math.trunc(Number(momentumMax) || RULES.duelMomentumMax));
  const safeRulesVersion = rulesVersion === "3.0" ? "3.0" : "3.1";

  return {
    id: id || `duel_${Date.now().toString(36)}`,
    resolutionEngine: "2d10",
    rulesVersion: safeRulesVersion,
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
    tiebreakerRound: 0,
    tiebreakerHistory: [],
    lastTiebreakerResult: null,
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
 * Resolve uma Troca completa de Duelo 2.0 (2d10, M3 + D3–D5 + D8) de forma 100% pura e determinística.
 * Nunca muta o objeto `state` de entrada.
 */
export function resolveDuelExchange(
  state,
  {
    stanceA,
    bidA,
    roll2d10A,
    rollA,
    facesA = [],
    competencyBonusA = 0,
    isNaturalCritA,
    isNaturalFumbleA,
    stanceB,
    bidB,
    roll2d10B,
    rollB,
    facesB = [],
    competencyBonusB = 0,
    isNaturalCritB,
    isNaturalFumbleB,
    collapseAfflictionA = false,
    collapseAfflictionB = false
  }
) {
  if (!state || state.status !== "waiting") {
    throw new Error("resolveDuelExchange requer um duelo no estado 'waiting'.");
  }

  const isV31 = state.rulesVersion !== "3.0";
  const momentumMax = Math.max(1, Math.trunc(Number(state.momentumMax) || RULES.duelMomentumMax));
  const tensionLimit = normalizeDuelTensionLimit(state.tensionLimit);

  const bidInfoA = getBidBonuses(bidA);
  const bidInfoB = getBidBonuses(bidB);

  // 1 & 3. Em v3.1 não existe recurso isolado Tensão nem drenagem automática por troca.
  // Em v3.0 legado preserva Tensão (+1 natural + delta da aposta).
  const rawTensionA = isV31 ? 0 : (Number(state.tensionA) || 0) + 1 + bidInfoA.tensionDelta;
  const rawTensionB = isV31 ? 0 : (Number(state.tensionB) || 0) + 1 + bidInfoB.tensionDelta;
  const tensionA = isV31 ? 0 : Math.min(tensionLimit, rawTensionA);
  const tensionB = isV31 ? 0 : Math.min(tensionLimit, rawTensionB);
  const luciditySpentA = isV31 ? bidInfoA.lucidityCost : 0;
  const luciditySpentB = isV31 ? bidInfoB.lucidityCost : 0;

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

  // 5. Rolagem da Troca em 2d10 (críticos naturais não concedem dados adicionais em Duelos)
  const prevMomA = Number(state.momentumA) || 0;
  const prevMomB = Number(state.momentumB) || 0;
  const stageBonusA = getDuelMomentumStageBonus(prevMomA);
  const stageBonusB = getDuelMomentumStageBonus(prevMomB);
  const firstRoundPrioA = state.round === 1 && priority === "A" ? 1 : 0;
  const firstRoundPrioB = state.round === 1 && priority === "B" ? 1 : 0;

  const diceRollA = Number(roll2d10A ?? rollA) || 0;
  const diceRollB = Number(roll2d10B ?? rollB) || 0;

  const naturalA = resolveDuelNaturalFlags(facesA, isNaturalCritA, isNaturalFumbleA);
  const naturalB = resolveDuelNaturalFlags(facesB, isNaturalCritB, isNaturalFumbleB);

  const totalA =
    diceRollA +
    (Number(competencyBonusA) || 0) +
    bidInfoA.rollBonus +
    jokenpo.bonusA +
    stageBonusA +
    firstRoundPrioA;

  const totalB =
    diceRollB +
    (Number(competencyBonusB) || 0) +
    bidInfoB.rollBonus +
    jokenpo.bonusB +
    stageBonusB +
    firstRoundPrioB;

  // 6 & 7. Precedência de Críticos 2d10, D3 e D4
  const resolution = evaluateDuelOutcome2d10({
    totalA,
    isNaturalCritA: naturalA.isCrit,
    isNaturalFumbleA: naturalA.isFumble,
    totalB,
    isNaturalCritB: naturalB.isCrit,
    isNaturalFumbleB: naturalB.isFumble
  });

  const exchangeWinner = resolution.winnerSide;
  const margin = resolution.margin;
  const momentumGainA = resolution.momentumGainA;
  const momentumGainB = resolution.momentumGainB;
  const wonByPriorityTie = false;
  const decidedByFumble = resolution.decidedByFumble;
  const decidedByCrit = resolution.decidedByCrit;

  const momentumA = Math.min(momentumMax, prevMomA + momentumGainA);
  const momentumB = Math.min(momentumMax, prevMomB + momentumGainB);

  // 8. Marcos progressivos alcançados (aplicam a partir da PRÓXIMA Troca — nunca retroativamente!)
  const nextStageBonusA = getDuelMomentumStageBonus(momentumA);
  const nextStageBonusB = getDuelMomentumStageBonus(momentumB);
  const enteredStage1A = prevMomA < RULES.duelMomentumStage1Threshold && momentumA >= RULES.duelMomentumStage1Threshold && momentumA < RULES.duelMomentumStage2Threshold;
  const enteredStage1B = prevMomB < RULES.duelMomentumStage1Threshold && momentumB >= RULES.duelMomentumStage1Threshold && momentumB < RULES.duelMomentumStage2Threshold;
  const enteredStage2A = prevMomA < RULES.duelMomentumStage2Threshold && momentumA >= RULES.duelMomentumStage2Threshold;
  const enteredStage2B = prevMomB < RULES.duelMomentumStage2Threshold && momentumB >= RULES.duelMomentumStage2Threshold;

  // 9. Verificar vitória por 10 Momentum ANTES de punir Exposição por Tensão >= tensionLimit.
  // D5: 10 Momentum simultâneos entram SEMPRE em Troca de Desempate 2d10 (precedência sobre Prioridade e Tensão).
  let status = "waiting";
  let winnerSide = null;
  let victoryReason = null;

  if (momentumA >= momentumMax && momentumB >= momentumMax) {
    status = "tiebreaker";
    victoryReason = "simultaneousMomentum10";
  } else if (momentumA >= momentumMax) {
    status = "decisiveStrike";
    winnerSide = "A";
    victoryReason = "momentum10";
  } else if (momentumB >= momentumMax) {
    status = "decisiveStrike";
    winnerSide = "B";
    victoryReason = "momentum10";
  } else if (isV31) {
    // B8 §2.6: Ao zerar LUC em Duelo com resultado Aflição no Teste de Colapso,
    // concede Golpe Decisivo ao adversário sem aplicar Aflito/Colapso e sem restaurar LUC.
    const collA = Boolean(collapseAfflictionA);
    const collB = Boolean(collapseAfflictionB);
    if (collA && !collB) {
      status = "decisiveStrike";
      winnerSide = "B";
      victoryReason = "duelCollapseA";
    } else if (collB && !collA) {
      status = "decisiveStrike";
      winnerSide = "A";
      victoryReason = "duelCollapseB";
    } else if (collA && collB) {
      if (exchangeWinner) {
        status = "decisiveStrike";
        winnerSide = exchangeWinner;
        victoryReason = "doubleDuelCollapse";
      } else if (priority) {
        status = "decisiveStrike";
        winnerSide = priority;
        victoryReason = "doubleDuelCollapsePriority";
      } else {
        status = "tiebreaker";
        victoryReason = "doubleDuelCollapseTiebreaker";
      }
    }
  } else {
    // 10 & 11 (Legado v3.0). Verificar Exposição por Tensão >= tensionLimit (9 padrão ou variante)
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
    resolutionEngine: "2d10",
    rulesVersion: state.rulesVersion === "3.0" ? "3.0" : "3.1",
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
    roll2d10A: diceRollA,
    facesA: [...facesA],
    critBonusA: 0,
    isNaturalCritA: naturalA.isCrit,
    isNaturalFumbleA: naturalA.isFumble,
    competencyBonusA: Number(competencyBonusA) || 0,
    bidRollBonusA: bidInfoA.rollBonus,
    stageBonusA,
    advBonusA: stageBonusA,
    firstRoundPrioA,
    totalA,
    roll2d10B: diceRollB,
    facesB: [...facesB],
    critBonusB: 0,
    isNaturalCritB: naturalB.isCrit,
    isNaturalFumbleB: naturalB.isFumble,
    competencyBonusB: Number(competencyBonusB) || 0,
    bidRollBonusB: bidInfoB.rollBonus,
    stageBonusB,
    advBonusB: stageBonusB,
    firstRoundPrioB,
    totalB,
    priority,
    effInitA: prioInfo.effInitA,
    effInitB: prioInfo.effInitB,
    outcome: resolution.outcome,
    exchangeWinner,
    wonByPriorityTie,
    decidedByCrit,
    decidedByFumble,
    bothGainMomentum: resolution.bothGainMomentum,
    margin,
    momentumGainA,
    momentumGainB,
    momentumA,
    momentumB,
    nextStageBonusA,
    nextStageBonusB,
    tensionA,
    tensionB,
    luciditySpentA,
    luciditySpentB,
    collapseAfflictionA: Boolean(collapseAfflictionA),
    collapseAfflictionB: Boolean(collapseAfflictionB),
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
    luciditySpentA,
    luciditySpentB,
    collapseAfflictionA: Boolean(collapseAfflictionA),
    collapseAfflictionB: Boolean(collapseAfflictionB),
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
 * Resolve Troca de Desempate em 2d10 (D5 — 10 Momentum simultâneos ou dupla exposição empatada).
 * Repete em caso de empate convencional, duplo crítico (19–20) ou dupla falha crítica (2–3),
 * sem acumular Momentum ou Tensão adicionais.
 */
export function resolveDuelTiebreaker(
  state,
  {
    totalA,
    roll2d10A,
    competencyBonusA = 0,
    facesA = [],
    isNaturalCritA,
    isNaturalFumbleA,
    totalB,
    roll2d10B,
    competencyBonusB = 0,
    facesB = [],
    isNaturalCritB,
    isNaturalFumbleB
  } = {}
) {
  if (!state || state.status !== "tiebreaker") {
    throw new Error("resolveDuelTiebreaker requer duelo em estado 'tiebreaker'.");
  }

  const diceA = roll2d10A !== undefined ? Number(roll2d10A) || 0 : null;
  const diceB = roll2d10B !== undefined ? Number(roll2d10B) || 0 : null;
  const compA = Number(competencyBonusA) || 0;
  const compB = Number(competencyBonusB) || 0;

  const tA = totalA !== undefined ? Number(totalA) || 0 : (diceA ?? 0) + compA;
  const tB = totalB !== undefined ? Number(totalB) || 0 : (diceB ?? 0) + compB;

  const naturalA = resolveDuelNaturalFlags(facesA, isNaturalCritA, isNaturalFumbleA);
  const naturalB = resolveDuelNaturalFlags(facesB, isNaturalCritB, isNaturalFumbleB);

  const resolution = evaluateDuelOutcome2d10({
    totalA: tA,
    isNaturalCritA: naturalA.isCrit,
    isNaturalFumbleA: naturalA.isFumble,
    totalB: tB,
    isNaturalCritB: naturalB.isCrit,
    isNaturalFumbleB: naturalB.isFumble
  });

  const tiebreakerRound = (Number(state.tiebreakerRound) || 0) + 1;
  const tiebreakerEntry = {
    round: tiebreakerRound,
    resolutionEngine: "2d10",
    totalA: tA,
    totalB: tB,
    roll2d10A: diceA,
    roll2d10B: diceB,
    competencyBonusA: compA,
    competencyBonusB: compB,
    facesA: [...facesA],
    facesB: [...facesB],
    isNaturalCritA: naturalA.isCrit,
    isNaturalFumbleA: naturalA.isFumble,
    isNaturalCritB: naturalB.isCrit,
    isNaturalFumbleB: naturalB.isFumble,
    outcome: resolution.outcome,
    winnerSide: resolution.winnerSide,
    decidedByCrit: resolution.decidedByCrit,
    decidedByFumble: resolution.decidedByFumble,
    margin: resolution.margin
  };

  const tiebreakerHistory = [...(state.tiebreakerHistory ?? []), tiebreakerEntry];
  const nextStateVersion = (Number(state.stateVersion) || 0) + 1;

  if (!resolution.winnerSide) {
    return {
      resolved: false,
      outcome: resolution.outcome,
      entry: tiebreakerEntry,
      state: {
        ...state,
        status: "tiebreaker",
        tiebreakerRound,
        tiebreakerHistory,
        lastTiebreakerResult: tiebreakerEntry,
        stateVersion: nextStateVersion
      }
    };
  }

  return {
    resolved: true,
    outcome: resolution.outcome,
    winnerSide: resolution.winnerSide,
    entry: tiebreakerEntry,
    state: {
      ...state,
      status: "decisiveStrike",
      winnerSide: resolution.winnerSide,
      victoryReason: "tiebreakerWin",
      tiebreakerRound,
      tiebreakerHistory,
      lastTiebreakerResult: tiebreakerEntry,
      stateVersion: nextStateVersion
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

  if (result.outcome === "doubleCrit") {
    parts.push(
      `Troca ${result.round}: Crítico Natural simultâneo (19–20 vs 19–20, ${result.totalA} vs ${result.totalB}) entre ${nameA} (${stanceA}) e ${nameB} (${stanceB}); ambos conquistam +1 Momentum.`
    );
  } else if (result.outcome === "doubleFumble") {
    parts.push(
      `Troca ${result.round}: Falha Crítica simultânea (2–3 vs 2–3, ${result.totalA} vs ${result.totalB}) entre ${nameA} (${stanceA}) e ${nameB} (${stanceB}); 0 Momentum concedido.`
    );
  } else if (result.exchangeWinner === "A" || result.exchangeWinner === "B") {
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
    } else if (result.decidedByCrit || result.decidedByFumble) {
      parts.push(
        `${winnerName} vence automaticamente a Troca ${result.round} (${winnerTotal} vs ${loserTotal}) com postura ${winnerStance} diante da postura ${loserStance} de ${loserName}, conquistando +${momGain} Momentum.`
      );
    } else {
      parts.push(
        `${winnerName} vence a Troca ${result.round} (${winnerTotal} vs ${loserTotal}, margem +${result.margin}) com postura ${winnerStance} diante da postura ${loserStance} de ${loserName}, conquistando +${momGain} Momentum.`
      );
    }
  } else {
    parts.push(
      `Troca ${result.round} empatada (${result.totalA} vs ${result.totalB}) entre ${nameA} (${stanceA}) e ${nameB} (${stanceB}); ambos conquistam +1 Momentum.`
    );
  }

  if (result.jokenpoWinner === "A") {
    parts.push(`${nameA} obteve leitura tática superior (+${result.jokenpoBonusA || 2}).`);
  } else if (result.jokenpoWinner === "B") {
    parts.push(`${nameB} obteve leitura tática superior (+${result.jokenpoBonusB || 2}).`);
  }

  const tLim = normalizeDuelTensionLimit(result.tensionLimit);
  const mMax = Number(result.momentumMax) || RULES.duelMomentumMax;

  if (result.isNaturalCritA) {
    parts.push(`${nameA} obteve Crítico Natural (19–20).`);
  }
  if (result.isNaturalCritB) {
    parts.push(`${nameB} obteve Crítico Natural (19–20).`);
  }
  if (result.isNaturalFumbleA) {
    parts.push(`${nameA} sofreu Falha Crítica (2–3 — complicação narrativa do Mestre).`);
  }
  if (result.isNaturalFumbleB) {
    parts.push(`${nameB} sofreu Falha Crítica (2–3 — complicação narrativa do Mestre).`);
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
  } else if (result.victoryReason === "simultaneousMomentum10") {
    parts.push(`Ambos alcançaram ${mMax} Momentum simultaneamente: Troca de Desempate em 2d10 necessária!`);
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
    parts.push("Dupla Exposição empatada sem Prioridade: Troca de Desempate em 2d10 necessária!");
  } else if (result.victoryReason === "duelCollapseA") {
    parts.push(`${nameA} cedeu ao Colapso durante a Troca — ${nameB} conquista o Golpe Decisivo!`);
  } else if (result.victoryReason === "duelCollapseB") {
    parts.push(`${nameB} cedeu ao Colapso durante a Troca — ${nameA} conquista o Golpe Decisivo!`);
  } else if (
    result.victoryReason === "doubleDuelCollapse" ||
    result.victoryReason === "doubleDuelCollapsePriority"
  ) {
    const champ = result.winnerSide === "A" ? nameA : nameB;
    parts.push(`Colapso simultâneo em Duelo: ${champ} conquista o Golpe Decisivo!`);
  } else if (result.victoryReason === "doubleDuelCollapseTiebreaker") {
    parts.push("Colapso simultâneo empatado sem Prioridade: Troca de Desempate em 2d10 necessária!");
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
  momentumMax = RULES.duelMomentumMax,
  rulesVersion = "3.1"
} = {}) {
  const safeTensionLimit = normalizeDuelTensionLimit(tensionLimit);
  const safeMomentumMax = Math.max(1, Math.trunc(Number(momentumMax) || RULES.duelMomentumMax));
  const isV31 = rulesVersion !== "3.0";

  return {
    rulesVersion: isV31 ? "3.1" : "3.0",
    isV31,
    stanceWinBonus: RULES.duelStanceBonus,
    bids: DUEL_BIDS.map((bidValue) => {
      const cfg = BID_CONFIG[bidValue];
      return {
        value: bidValue,
        id: cfg.id,
        lucidityCost: cfg.lucidityCost,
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
      defaultLimit: RULES.duelTensionDefault,
      shortLimit: RULES.duelTensionShort,
      isShort: safeTensionLimit < RULES.duelTensionDefault,
      isNonDefault: safeTensionLimit !== RULES.duelTensionDefault,
      isExperimental: false,
      decisiveAttackBonus: RULES.duelDecisiveAttackBonus,
      decisiveDamageBonus: RULES.duelDecisiveDamageBonus
    }
  };
}

/**
 * Migração idempotente de estado ativo de Duelo v3.0 (com Tensão) para v3.1 (sem Tensão).
 * Preserva participantes, rodada, Momentum, Prioridade e histórico.
 */
export function migrateLegacyDuelState(state) {
  if (!state || typeof state !== "object") return null;
  if (state.rulesVersion === "3.1" && Number(state.tensionA) === 0 && Number(state.tensionB) === 0) {
    return state;
  }
  return {
    ...state,
    rulesVersion: "3.1",
    tensionA: 0,
    tensionB: 0
  };
}
