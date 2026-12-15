import { evaluateNatural2d10Faces } from "./rolls.mjs";

export const RESOLUTION_PHASES = Object.freeze({
  OPEN: "open",
  RESERVED: "reserved",
  FINALIZED: "finalized"
});

const VT_BLOCKED_TYPES = new Set([
  "vtGeneration",
  "initiative",
  "damageManual",
  "collapse",
  "deathSave",
  "duelExchange",
  "consequence"
]);

const FORCE_LIMIT_BLOCKED_TYPES = new Set([
  "initiative",
  "damageManual",
  "collapse",
  "deathSave",
  "duelExchange",
  "consequence"
]);

const resolutionLocks = new Set();

/**
 * Classifica o resultado de uma rolagem 2d10 em ordem estrita de desempate para VT:
 * Crítico Natural (4) > Sucesso (3) > Falha / Teste Aberto (2) > Falha Crítica (1).
 */
export function classifyOutcomeRank({ total, naturalFaces = [], difficulty = null, defense = null } = {}) {
  const numTotal = Number(total) || 0;
  const nat = evaluateNatural2d10Faces(naturalFaces);
  const threshold = difficulty ?? defense;

  if (nat.isNaturalCrit) {
    return { rank: 4, category: "critSuccess", total: numTotal };
  }
  if (nat.isNaturalFumble) {
    return { rank: 1, category: "critFailure", total: numTotal };
  }
  if (threshold !== null && threshold !== undefined && Number.isFinite(Number(threshold))) {
    return numTotal >= Number(threshold)
      ? { rank: 3, category: "success", total: numTotal }
      : { rank: 2, category: "failure", total: numTotal };
  }
  return { rank: 2, category: "open", total: numTotal };
}

/**
 * Seleciona o melhor resultado entre original e rerrolagem por Vantagem Tática (V06–V08, V19).
 * Em empate exato de categoria e total, conserva o resultado original.
 */
export function selectBestVtOutcome({ original, rerolled, difficulty = null, defense = null } = {}) {
  const originalRank = classifyOutcomeRank({
    total: original?.total,
    naturalFaces: original?.naturalFaces,
    difficulty,
    defense
  });
  const rerolledRank = classifyOutcomeRank({
    total: rerolled?.total,
    naturalFaces: rerolled?.naturalFaces,
    difficulty,
    defense
  });

  const rerolledWins = rerolledRank.rank > originalRank.rank
    || (rerolledRank.rank === originalRank.rank && rerolledRank.total > originalRank.total);

  return {
    adopted: rerolledWins ? "rerolled" : "original",
    chosen: rerolledWins ? rerolled : original,
    originalRank,
    rerolledRank
  };
}

/**
 * Forçar o Limite sempre adota o novo resultado, mesmo que seja pior (V09).
 */
export function selectForceLimitOutcome({ original, rerolled } = {}) {
  void original;
  return {
    adopted: "rerolled",
    chosen: rerolled
  };
}

/**
 * Avalia opções disponíveis na janela de escolha do card antes da finalização (M5.4).
 */
export function evaluateResolutionOptions({
  cardType = "check",
  isNatural2d10 = true,
  hasVt = false,
  lucidityPayment = null,
  isHit = null,
  isVtGeneration = false,
  resolution = null
} = {}) {
  if (resolution && resolution.phase !== RESOLUTION_PHASES.OPEN) {
    return {
      canKeep: false,
      canVt: false,
      canForceLimit: false,
      vtReason: "alreadyResolved",
      forceLimitReason: "alreadyResolved"
    };
  }

  if (!isNatural2d10) {
    return {
      canKeep: false,
      canVt: false,
      canForceLimit: false,
      vtReason: "unsupportedDice",
      forceLimitReason: "unsupportedDice"
    };
  }

  const vtBlocked = isVtGeneration || VT_BLOCKED_TYPES.has(cardType);
  const canVt = Boolean(hasVt && !vtBlocked);
  const vtReason = canVt ? null : (vtBlocked ? "blockedContext" : "noVt");

  let forceBlockedReason = null;
  if (FORCE_LIMIT_BLOCKED_TYPES.has(cardType)) {
    forceBlockedReason = "blockedContext";
  } else if (cardType === "attack" && isHit !== false) {
    forceBlockedReason = "attackAlreadyHit";
  } else if (!lucidityPayment?.allowed) {
    forceBlockedReason = lucidityPayment?.reason || "insufficientLucidity";
  }

  const canForceLimit = forceBlockedReason === null;
  const canKeep = Boolean(canVt || canForceLimit);

  return {
    canKeep,
    canVt,
    canForceLimit,
    vtReason,
    forceLimitReason: forceBlockedReason
  };
}

/**
 * Cria o estado inicial persistível da janela de resolução em `flags.echoes.resolution`.
 */
export function createResolutionState({
  logicalId,
  cardType,
  original,
  difficulty = null,
  defense = null,
  canVt = false,
  canForceLimit = false
} = {}) {
  const hasChoice = Boolean(canVt || canForceLimit);
  return {
    version: 1,
    logicalId: String(logicalId ?? ""),
    cardType: String(cardType ?? "check"),
    phase: hasChoice ? RESOLUTION_PHASES.OPEN : RESOLUTION_PHASES.FINALIZED,
    revision: 1,
    difficulty,
    defense,
    choice: null,
    modality: null,
    costPaid: null,
    original,
    rerolled: null,
    adopted: hasChoice ? null : original
  };
}

/**
 * Aplica uma única escolha (`keep` | `vt` | `forceLimit`) fechando a janela de resolução.
 */
export function applyResolutionChoice(
  resolution,
  { choice, rerolled = null, costPaid = null, difficulty = null, defense = null } = {}
) {
  if (!resolution || resolution.phase !== RESOLUTION_PHASES.OPEN) {
    return { ok: false, reason: "alreadyResolved", next: resolution };
  }

  const effDifficulty = difficulty ?? resolution.difficulty ?? null;
  const effDefense = defense ?? resolution.defense ?? null;

  if (choice === "keep") {
    return {
      ok: true,
      reason: null,
      next: {
        ...resolution,
        phase: RESOLUTION_PHASES.FINALIZED,
        revision: resolution.revision + 1,
        choice: "keep",
        modality: "original",
        costPaid: costPaid ?? 0,
        rerolled: null,
        adopted: resolution.original
      }
    };
  }

  if (choice === "vt") {
    const sel = selectBestVtOutcome({
      original: resolution.original,
      rerolled,
      difficulty: effDifficulty,
      defense: effDefense
    });
    return {
      ok: true,
      reason: null,
      next: {
        ...resolution,
        phase: RESOLUTION_PHASES.FINALIZED,
        revision: resolution.revision + 1,
        choice: "vt",
        modality: "vt",
        costPaid: costPaid ?? 1,
        rerolled,
        adopted: sel.chosen
      }
    };
  }

  if (choice === "forceLimit") {
    const sel = selectForceLimitOutcome({
      original: resolution.original,
      rerolled
    });
    return {
      ok: true,
      reason: null,
      next: {
        ...resolution,
        phase: RESOLUTION_PHASES.FINALIZED,
        revision: resolution.revision + 1,
        choice: "forceLimit",
        modality: "forceLimit",
        costPaid: costPaid ?? 2,
        rerolled,
        adopted: sel.chosen
      }
    };
  }

  return { ok: false, reason: "invalidChoice", next: resolution };
}

/**
 * Serializa operações concorrentes sobre o mesmo ID lógico de rolagem (V10).
 */
export async function withResolutionLock(logicalId, fn) {
  const key = String(logicalId ?? "").trim();
  if (!key || resolutionLocks.has(key)) {
    return { ok: false, locked: true, reason: "concurrentOperation" };
  }
  resolutionLocks.add(key);
  try {
    return await fn();
  } finally {
    resolutionLocks.delete(key);
  }
}
