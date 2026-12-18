import { originalDifficulty } from "./stealth.mjs";
import { RULES, SYSTEM_ID } from "../constants.mjs";
import {
  evaluateTacticalAnalysisOutcome,
  resolveActorLucidity,
  resolveNextTacticalAdvantage
} from "./calculations.mjs";
import { archiveChatRolls, canReadChatRoll, chatRollRerollLocks, createEchoesChatMessage, getCurrentMessageMode, serializeRollsForChatUpdate } from "./chat.mjs";
import { applyLucidityLoss, getForceLimitPayment, isMentalHealthAuthority, warnIfMentallyCollapsed } from "./mental-health.mjs";
import { authorizeQuerySender } from "./query-auth.mjs";
import { selectBestVtOutcome } from "./roll-resolution.mjs";
import {
  concealObserverDifficulty,
  evaluateCheckResult,
  evaluateNatural2d10Faces,
  formatSigned,
  getDifficultyMeta,
  isLegacy2d6ChatMessage
} from "./rolls.mjs";
import { consumeBinaryTacticalAdvantage, grantBinaryTacticalAdvantage, hasBinaryTacticalAdvantage } from "./tactical-analysis.mjs";
import { bindDialogRenameHooks, resolveLiveDisplayName } from "./rename-sync.mjs";

/**
 * Serviços puros e adapters Foundry VTT v14 de Pontos de Determinação (PD) — Fase D (SPEC §14).
 *
 * Gastos padrão:
 * - 1 PD: Rerrolar teste próprio 2d10 (usa o novo resultado; máx. 1x por teste).
 * - 1 PD: Rerrolar Death Save antes de gravar marcas (em death-saves.mjs).
 * - 1 PD: Sugerir detalhe narrativo plausível favorável (sujeito ao GM).
 * - 2 PD: Reduzir consequência iminente em 1 grau antes de alterar slots (em consequences.mjs).
 *
 * Restauração:
 * - GM pode conceder +1 PD por complicação narrativa (respeitando teto).
 * - GM pode restaurar 3 PD em todos os PCs via "Nova Sessão" com confirmação.
 */

export function spendDeterminationPoints(currentValue, cost) {
  const cur = Math.trunc(Number(currentValue) || 0);
  const spend = Math.trunc(Number(cost) || 0);
  if (spend <= 0) {
    throw new RangeError(`Custo de PD inválido: ${cost}`);
  }
  if (cur < spend) {
    return {
      allowed: false,
      previous: cur,
      next: cur,
      spent: 0,
      reason: "insufficientPD"
    };
  }
  return {
    allowed: true,
    previous: cur,
    next: cur - spend,
    spent: spend,
    reason: null
  };
}

export function grantDeterminationPoints(currentValue, amount = 1, max = RULES.determinationMax) {
  const cur = Math.trunc(Number(currentValue) || 0);
  const add = Math.max(0, Math.trunc(Number(amount) || 0));
  const cap = Math.max(0, Math.trunc(Number(max) || RULES.determinationMax));
  const next = Math.min(cap, cur + add);
  return {
    previous: cur,
    next,
    added: next - cur,
    atCap: cur >= cap
  };
}

/* ============================================================================
 * Adapters Foundry VTT v14 (Painel PD, Reroll 2d10, Detalhe Narrativo, Nova Sessão)
 * ============================================================================ */

async function postDeterminationLog(actor, { cost = 0, added = 0, reason = "", detail = "", balance = 0, max = 3 }) {
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/determination-card.hbs",
    {
      actorName: actor.name,
      actorImg: actor.img,
      cost,
      added,
      reason,
      detail,
      balance,
      max
    }
  );
  return createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      content,
      flags: {
        echoes: {
          cardType: "determination",
          actorId: actor.id,
          cost,
          added,
          balance
        }
      }
    },
    getCurrentMessageMode()
  );
}

export const CHECK_PD_REROLL_QUERY_KEY = `${SYSTEM_ID}.rerollCheckPd`;

export function resolveCheckForceLimitCapabilities(actor, flags = {}) {
  const forceLimit = flags?.forceLimit === true;
  const isVtGeneration = Boolean(flags?.isTacticalAnalysis || flags?.isVtGeneration);
  const canSpendVt = Boolean(forceLimit && !isVtGeneration && hasBinaryTacticalAdvantage(actor));
  const luciditySpend = forceLimit
    ? getForceLimitPayment(actor)
    : spendDeterminationPoints(actor?.system?.determination?.value ?? 0, 1);
  const canSpendLucidity = Boolean(luciditySpend?.allowed);
  return { forceLimit, isVtGeneration, canSpendVt, canSpendLucidity, luciditySpend };
}

function buildCheckRerollConfirmDialogData({ actor, originalFormula, forceLimit, checkSpend, paymentMode = "lucidity" }) {
  const safeName = foundry.utils.escapeHTML(actor.name);
  const safeFormula = foundry.utils.escapeHTML(originalFormula);
  if (forceLimit && paymentMode === "vt") {
    return {
      title: game.i18n.localize("ECHOES.Health.forceLimit"),
      content: `<p>${game.i18n.format("ECHOES.Health.forceLimitConfirmVt", { name: safeName, formula: safeFormula })}</p>`
    };
  }
  if (forceLimit) {
    const cost = Number(checkSpend?.cost ?? 0);
    const curLuc = Math.max(0, Math.trunc(Number(resolveActorLucidity(actor)?.value ?? 0)));
    const nextLuc = Math.max(0, curLuc - cost);
    const content = cost === 0
      ? game.i18n.format("ECHOES.Health.forceLimitConfirmFree", { name: safeName, formula: safeFormula })
      : game.i18n.format("ECHOES.Health.forceLimitConfirmLuc", { name: safeName, formula: safeFormula, cost, nextLuc });
    return {
      title: game.i18n.localize("ECHOES.Health.forceLimit"),
      content: `<p>${content}</p>`
    };
  }
  return {
    title: game.i18n.localize("ECHOES.PhaseD.rerollCheckTitle"),
    content: `<p>${game.i18n.format("ECHOES.PhaseD.rerollCheckConfirm", {
      name: safeName,
      formula: safeFormula,
      nextPd: checkSpend.next
    })}</p>`
  };
}

async function promptCheckForceLimitMode({ actor, originalFormula, caps, requestedMode = null, skipConfirm = false }) {
  const mode = requestedMode === "vt" || requestedMode === "lucidity" ? requestedMode : null;
  if (mode === "vt") {
    if (!caps.canSpendVt) return null;
    if (skipConfirm) return "vt";
    const dialogData = buildCheckRerollConfirmDialogData({ actor, originalFormula, forceLimit: true, checkSpend: caps.luciditySpend, paymentMode: "vt" });
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: dialogData.title },
      content: dialogData.content,
      rejectClose: false
    });
    return confirmed ? "vt" : null;
  }
  if (mode === "lucidity") {
    if (!caps.canSpendLucidity) return null;
    if (skipConfirm) return "lucidity";
    const dialogData = buildCheckRerollConfirmDialogData({ actor, originalFormula, forceLimit: caps.forceLimit, checkSpend: caps.luciditySpend, paymentMode: "lucidity" });
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: dialogData.title },
      content: dialogData.content,
      rejectClose: false
    });
    return confirmed ? "lucidity" : null;
  }

  if (caps.forceLimit && caps.canSpendVt) {
    if (skipConfirm) return "vt";
    if (typeof foundry.applications.api?.DialogV2?.wait === "function") {
      const safeName = foundry.utils.escapeHTML(actor.name);
      const safeFormula = foundry.utils.escapeHTML(originalFormula);
      const cost = Number(caps.luciditySpend?.cost ?? 0);
      const buttons = [
        {
          action: "vt",
          label: game.i18n.localize("ECHOES.Health.forceLimitSpendVtBtn"),
          icon: "fa-solid fa-chess-knight",
          default: true,
          callback: () => "vt"
        }
      ];
      if (caps.canSpendLucidity) {
        buttons.push({
          action: "lucidity",
          label: cost === 0
            ? game.i18n.localize("ECHOES.Health.forceLimitSpendVirtueBtn")
            : game.i18n.format("ECHOES.Health.forceLimitSpendLucBtn", { cost }),
          icon: "fa-solid fa-brain",
          callback: () => "lucidity"
        });
      }
      buttons.push({
        action: "cancel",
        label: game.i18n.localize("ECHOES.Common.cancel"),
        callback: () => null
      });
      const choice = await foundry.applications.api.DialogV2.wait({
        classes: ["echoes-sheet", "echoes-dialog"],
        window: { title: game.i18n.localize("ECHOES.Health.forceLimit") },
        position: { width: 440 },
        content: `<p>${game.i18n.format("ECHOES.Health.forceLimitChoosePrompt", { name: safeName, formula: safeFormula })}</p>`,
        rejectClose: false,
        buttons
      });
      return choice === "vt" || choice === "lucidity" ? choice : null;
    }
    const dialogData = buildCheckRerollConfirmDialogData({ actor, originalFormula, forceLimit: true, checkSpend: caps.luciditySpend, paymentMode: "vt" });
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: dialogData.title },
      content: dialogData.content,
      rejectClose: false
    });
    return confirmed ? "vt" : null;
  }

  if (!caps.canSpendLucidity) return null;
  if (skipConfirm) return "lucidity";
  const dialogData = buildCheckRerollConfirmDialogData({ actor, originalFormula, forceLimit: caps.forceLimit, checkSpend: caps.luciditySpend, paymentMode: "lucidity" });
  const confirmed = await foundry.applications.api.DialogV2.confirm({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: dialogData.title },
    content: dialogData.content,
    rejectClose: false
  });
  return confirmed ? "lucidity" : null;
}

/**
 * Constrói o estado completo `checkCard` para um card de teste 2d10 rerrolado com 1 PD,
 * garantindo compatibilidade integral com `Rerrolar (GM)` in-place (total, sucesso, shifts, 19–20/2–3 e bloqueio de novo PD).
 */
export function buildPdRerolledCheckCardState({
  actorName = "",
  actorImg = "",
  checkTitle = "",
  subtitle = "",
  formula = RULES.resolutionDice,
  faces = [],
  critBonusFaces = [],
  natEval = { isNaturalCrit: false, isNaturalFumble: false, naturalSum: null, bonusFormula: null },
  critBonusTotal = 0,
  total = 0,
  previousTotal = "—",
  previousRollLabel = "Rolagem anterior",
  critLabel = "Crítico natural",
  evaluation = { hasDifficulty: false, difficulty: null, success: null, shifts: 0, autoSuccessBelowDifficulty: false },
  difficultyLabel = ""
} = {}) {
  const baseBreakdown = [
    {
      label: previousRollLabel,
      signed: String(previousTotal ?? "—")
    }
  ];
  const breakdown = [...baseBreakdown];

  return {
    actorName,
    actorImg,
    checkTitle,
    subtitle,
    formula,
    faces: Array.isArray(faces) ? [...faces] : [],
    naturalSum: natEval.naturalSum ?? null,
    critBonusFaces: Array.isArray(critBonusFaces) ? [...critBonusFaces] : [],
    isNaturalCrit: Boolean(natEval.isNaturalCrit),
    isNaturalFumble: Boolean(natEval.isNaturalFumble),
    autoSuccessBelowDifficulty: Boolean(evaluation.autoSuccessBelowDifficulty),
    critBonusFormula: null,
    critBonusTotal: 0,
    total: Number(total) || 0,
    baseBreakdown,
    breakdown,
    suppressedModifiers: [],
    hasDifficulty: Boolean(evaluation.hasDifficulty),
    difficulty: evaluation.difficulty ?? null,
    difficultyLabel,
    success: evaluation.success ?? null,
    shifts: Number(evaluation.shifts) || 0,
    canRerollWithPd: false,
    hasGmReroll: false,
    isPdReroll: true,
    resolutionEngine: RULES.resolutionDice
  };
}

async function resolveCheckActorFromFlags(flags) {
  if (!flags) return null;
  let actor = null;
  if (flags.actorUuid) {
    try {
      const doc = await fromUuid(flags.actorUuid);
      actor = doc?.actor ?? doc ?? null;
    } catch {
      actor = null;
    }
  }
  if (!actor && flags.actorId) {
    actor = game.actors?.get(flags.actorId) ?? null;
  }
  return actor;
}

/**
 * Executa autoritativamente (com trava anti-concorrência) o gasto de 1 PD, marcação de `pdRerolled`
 * na mensagem original e publicação do card rerrolado com `checkCard` completo.
 */
async function executeAuthoritativeCheckPdReroll(chatMessage, { skipConfirm = false, paymentMode = null } = {}) {
  if (!chatMessage) return null;
  const lockKey = chatMessage.id;
  if (chatRollRerollLocks.has(lockKey)) return null;

  chatRollRerollLocks.add(lockKey);
  try {
    let flags = chatMessage.flags?.echoes;
    if (!flags || flags.cardType !== "check") return null;

    // Decisão D2 (M1.5): bloquear rerrolagem de cards históricos 2d6 sem consumir PD/VT
    if (isLegacy2d6ChatMessage(chatMessage)) {
      if (!skipConfirm) {
        ui.notifications?.warn?.(game.i18n.localize("ECHOES.V3.legacy2d6RerollBlocked"));
      }
      return null;
    }

    if (flags.pdRerolled) {
      if (!skipConfirm) {
        ui.notifications?.info?.(game.i18n.localize("ECHOES.PhaseD.alreadyRerolledPd"));
      }
      return null;
    }

    const actor = await resolveCheckActorFromFlags(flags);
    if (!actor || actor.type !== "character") return null;

    if (!game.user.isGM && !actor.isOwner) {
      if (!skipConfirm) {
        ui.notifications?.warn?.(game.i18n.localize("ECHOES.PhaseD.cannotSpendOtherPd"));
      }
      return null;
    }

    if (warnIfMentallyCollapsed(actor)) return null;
    const caps = resolveCheckForceLimitCapabilities(actor, flags);
    const reqMode = paymentMode === "vt" || paymentMode === "lucidity" ? paymentMode : null;
    const hasEligiblePath = reqMode === "vt"
      ? caps.canSpendVt
      : (reqMode === "lucidity" ? caps.canSpendLucidity : (caps.canSpendVt || caps.canSpendLucidity));
    if (!hasEligiblePath) {
      if (!skipConfirm) {
        const msgKey = reqMode === "vt"
          ? "ECHOES.TacticalAnalysis.binaryVtUnavailable"
          : (caps.forceLimit ? `ECHOES.Health.${caps.luciditySpend.reason}` : "ECHOES.PhaseD.insufficientPd");
        ui.notifications?.warn?.(game.i18n.localize(msgKey));
      }
      return null;
    }

    const readFormula = () => chatMessage.rolls?.[0]?.formula || flags.checkCard?.formula || RULES.resolutionDice;
    const chosenMode = await promptCheckForceLimitMode({
      actor,
      originalFormula: readFormula(),
      caps,
      requestedMode: reqMode,
      skipConfirm
    });
    if (!chosenMode) return null;

    // Revalidação atômica após retorno do diálogo de confirmação
    const freshFlags = chatMessage.flags?.echoes;
    if (!freshFlags || freshFlags.pdRerolled || isLegacy2d6ChatMessage(chatMessage)) return null;
    flags = freshFlags;
    const difficulty = originalDifficulty(chatMessage);
    if (flags.checkCard?.observer && (difficulty === null || flags.gmRerolled)) return null;
    const freshCaps = resolveCheckForceLimitCapabilities(actor, flags);
    if (chosenMode === "vt" && !freshCaps.canSpendVt) return null;
    if (chosenMode === "lucidity" && (!freshCaps.canSpendLucidity || (freshCaps.forceLimit && !isMentalHealthAuthority()))) return null;

    const forceLimit = freshCaps.forceLimit;
    const finalSpend = freshCaps.luciditySpend;
    const originalFormula = readFormula();
    const roll = new foundry.dice.Roll(originalFormula);
    await roll.evaluate();

    let luciditySpent = 0;
    let vtUsed = false;
    if (chosenMode === "vt") {
      const vtRes = await consumeBinaryTacticalAdvantage(actor, { opId: `reroll:${chatMessage.id}` });
      if (!vtRes.consumed) return null;
      vtUsed = true;
    } else if (forceLimit) {
      const result = await applyLucidityLoss(actor, { eventId: `reroll:${chatMessage.id}`, forceLimit: true, visibility: chatMessage });
      if (!result.applied) return null;
      luciditySpent = result.cost;
    } else {
      await chatMessage.setFlag("echoes", "pdRerolled", true);
      await actor.update({ "system.determination.value": finalSpend.next });
    }

    const rerollFaces = [];
    for (const die of roll.dice ?? []) {
      for (const r of die.results ?? []) {
        if (r.active !== false) rerollFaces.push(r.result);
      }
    }

    const rerollNatEval = evaluateNatural2d10Faces(rerollFaces);
    let adoptedRoll = roll;
    let adoptedFaces = rerollFaces;
    let adoptedNatEval = rerollNatEval;
    let adoptedTotal = roll.total;
    let vtKeptOriginal = false;

    if (vtUsed) {
      const origFaces = Array.isArray(flags.naturalFaces) && flags.naturalFaces.length
        ? flags.naturalFaces
        : (Array.isArray(flags.checkCard?.faces) ? flags.checkCard.faces : []);
      const origTotal = Number(flags.total ?? chatMessage.rolls?.[0]?.total ?? 0);
      const best = selectBestVtOutcome({
        original: { total: origTotal, naturalFaces: origFaces },
        rerolled: { total: roll.total, naturalFaces: rerollNatEval.naturalFaces },
        difficulty
      });
      if (best.adopted === "original") {
        vtKeptOriginal = true;
        adoptedFaces = [...origFaces];
        adoptedNatEval = evaluateNatural2d10Faces(adoptedFaces);
        adoptedTotal = origTotal;
        if (chatMessage.rolls?.[0]) adoptedRoll = chatMessage.rolls[0];
      }
    }

    let evaluation = evaluateCheckResult(adoptedTotal, difficulty, {
      isNaturalCrit: adoptedNatEval.isNaturalCrit,
      isNaturalFumble: adoptedNatEval.isNaturalFumble
    });
    if (flags.checkCard?.observer) evaluation = concealObserverDifficulty(evaluation);
    const diffMeta = getDifficultyMeta(evaluation.difficulty);

    const isTacticalAnalysis = Boolean(flags.isTacticalAnalysis && flags.tacticalAnalysis);
    let tacticalMeta = isTacticalAnalysis ? { ...flags.tacticalAnalysis } : null;
    let tacticalAnalysisNote = null;
    if (isTacticalAnalysis) {
      const beneficiary = await resolveCheckActorFromFlags({
        actorUuid: flags.tacticalAnalysis.beneficiaryActorUuid,
        actorId: flags.tacticalAnalysis.beneficiaryActorId
      });
      if (beneficiary && evaluation.success) {
        const grantRes = await grantBinaryTacticalAdvantage(beneficiary, { opId: `reroll:${chatMessage.id}` });
        tacticalMeta.grantedBonus = 0;
        tacticalMeta.grantedVt = true;
        tacticalAnalysisNote = game.i18n.format("ECHOES.TacticalAnalysis.chatGranted", {
          beneficiary: beneficiary.name,
          count: grantRes.count
        });
      } else {
        tacticalAnalysisNote = game.i18n.localize("ECHOES.TacticalAnalysis.chatFailed");
      }
    }

    const subtitle = vtUsed
      ? game.i18n.localize("ECHOES.Health.forceLimitVtCost")
      : (forceLimit
          ? game.i18n.localize(luciditySpent ? "ECHOES.Health.forceLimitCost" : "ECHOES.Health.forceLimitFree")
          : `${game.i18n.localize("ECHOES.Header.determination")} (−1 PD · ${finalSpend.next}/${actor.system.determination.max})`);

    const rerolledCheckCard = buildPdRerolledCheckCardState({
      actorName: actor.name,
      actorImg: actor.img,
      checkTitle: forceLimit ? flags.checkCard?.checkTitle : game.i18n.localize("ECHOES.PhaseD.rerollCardTitle"),
      subtitle,
      formula: originalFormula,
      faces: adoptedFaces,
      critBonusFaces: [],
      natEval: adoptedNatEval,
      critBonusTotal: 0,
      total: adoptedTotal,
      previousTotal: vtKeptOriginal ? String(roll.total) : (flags.total ?? "—"),
      previousRollLabel: vtKeptOriginal
        ? game.i18n.localize("ECHOES.Health.vtDiscardedRollLabel")
        : game.i18n.localize("ECHOES.PhaseD.previousRollLabel"),
      critLabel: game.i18n.localize("ECHOES.V1.naturalCritLabel"),
      evaluation,
      difficultyLabel: game.i18n.localize(diffMeta.labelKey)
    });
    rerolledCheckCard.stealth = flags.checkCard?.stealth;
    rerolledCheckCard.observer = flags.checkCard?.observer;
    if (rerolledCheckCard.observer) rerolledCheckCard.shifts = null;
    rerolledCheckCard.vtUsed = vtUsed;
    if (tacticalAnalysisNote) {
      rerolledCheckCard.tacticalAnalysisNote = tacticalAnalysisNote;
    }
    if (forceLimit && flags.checkCard) {
      const breakdown = (flags.checkCard.baseBreakdown ?? []).filter((entry) => !entry.isCritBonus);
      const historyNote = {
        label: vtKeptOriginal
          ? game.i18n.localize("ECHOES.Health.vtDiscardedRollLabel")
          : game.i18n.localize("ECHOES.PhaseD.previousRollLabel"),
        signed: String(vtKeptOriginal ? roll.total : (flags.total ?? "—"))
      };
      rerolledCheckCard.baseBreakdown = breakdown;
      rerolledCheckCard.breakdown = [...breakdown, historyNote];
      rerolledCheckCard.suppressedModifiers = flags.checkCard.suppressedModifiers ?? [];
      rerolledCheckCard.hasGmReroll = flags.gmRerolled === true;
    }

    const content = await foundry.applications.handlebars.renderTemplate(
      "systems/echoes/templates/chat/roll-card.hbs",
      rerolledCheckCard
    );

    const nextFlags = {
      cardType: "check",
      resolutionEngine: RULES.resolutionDice,
      rulesVersion: "3.0",
      ...(isTacticalAnalysis ? { isTacticalAnalysis: true, isVtGeneration: true, tacticalAnalysis: tacticalMeta } : {}),
      tacticalAdvantageBonus: Number(flags.checkCard?.tacticalAdvantageBonus ?? 0) || 0,
      actorId: actor.id,
      actorUuid: actor.uuid,
      difficulty: evaluation.difficulty,
      baseTotal: adoptedTotal,
      critBonusTotal: 0,
      total: adoptedTotal,
      naturalFaces: adoptedNatEval.naturalFaces,
      naturalSum: adoptedNatEval.naturalSum,
      isNaturalCrit: adoptedNatEval.isNaturalCrit,
      isNaturalFumble: adoptedNatEval.isNaturalFumble,
      critBonusFormula: null,
      success: evaluation.success,
      shifts: evaluation.shifts,
      pdRerolled: true,
      vtUsed,
      luciditySpent,
      checkCard: rerolledCheckCard
    };
    let message;
    if (forceLimit || flags.checkCard?.observer) {
      await chatMessage.update({
        content,
        rolls: serializeRollsForChatUpdate([adoptedRoll]),
        "flags.echoes": { ...flags, ...nextFlags, rollHistory: archiveChatRolls(chatMessage) }
      });
      message = chatMessage;
    } else {
      message = await createEchoesChatMessage({
        speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
        rolls: [roll],
        content,
        flags: { echoes: { ...nextFlags, sourceMessageId: chatMessage.id } }
      }, getCurrentMessageMode());
    }

    return {
      roll: adoptedRoll,
      evaluation,
      message,
      nextPd: finalSpend.next,
      vtUsed,
      luciditySpent,
      adopted: vtUsed ? (vtKeptOriginal ? "original" : "rerolled") : "rerolled"
    };
  } finally {
    chatRollRerollLocks.delete(lockKey);
  }
}

/**
 * Registra query ponto-a-ponto Foundry v14 (CONFIG.queries) para rerrolagem de teste 2d10 com 1 PD
 * quando o dono do personagem não é o autor da ChatMessage original (ex.: teste rolado pelo GM).
 */
export function registerCheckPdRerollQuery() {
  if (!CONFIG?.queries) return;
  CONFIG.queries[CHECK_PD_REROLL_QUERY_KEY] = async (payload = {}, queryOptions = {}) => {
    if (!game.user?.isGM) return { ok: false, reason: "gmOnly" };
    const { messageId } = payload ?? {};
    const chatMessage = messageId ? game.messages?.get(messageId) : null;
    if (!chatMessage) return { ok: false, reason: "missingMessage" };

    const flags = chatMessage.flags?.echoes;
    if (!flags || flags.cardType !== "check") return { ok: false, reason: "invalidCardType" };

    const actor = await resolveCheckActorFromFlags(flags);
    if (!actor || actor.type !== "character") return { ok: false, reason: "missingActor" };

    const auth = await authorizeQuerySender({
      payload,
      queryOptions,
      canExecute: (user) => (!flags.forceLimit || canReadChatRoll(chatMessage, user))
        && Boolean(user.isGM || actor.testUserPermission?.(user, "OWNER"))
    });
    if (!auth.ok) return { ok: false, reason: auth.reason };

    // Decisão D2 (M1.5): após autorização fail-closed, bloqueia cards históricos 2d6 sem consumir PD
    if (isLegacy2d6ChatMessage(chatMessage)) return { ok: false, reason: "legacy2d6Blocked" };

    const paymentMode = payload?.paymentMode === "vt" || payload?.paymentMode === "lucidity"
      ? payload.paymentMode
      : null;

    const res = await executeAuthoritativeCheckPdReroll(chatMessage, { skipConfirm: true, paymentMode });
    if (!res) {
      return {
        ok: false,
        reason: chatMessage.flags?.echoes?.pdRerolled ? "alreadyRerolled" : "rejected"
      };
    }
    return {
      ok: true,
      nextPd: res.nextPd,
      vtUsed: Boolean(res.vtUsed),
      luciditySpent: Number(res.luciditySpent ?? 0),
      messageId: res.message?.id ?? null
    };
  };
}

/**
 * Rerrola um card de teste 2d10 gastando Vantagem Tática ou Lucidez/PD (máx. 1 rerrolagem por teste; somente dono ou GM).
 * Se o jogador for dono do ator mas não autor da mensagem original (ou não puder alterar), delega autoritativamente ao GM ativo.
 */
export async function rerollCheckWithDetermination(chatMessage, actorOrOptions = {}, maybeOptions = {}) {
  const opts = actorOrOptions && typeof actorOrOptions === "object" && (
    "paymentMode" in actorOrOptions || "skipConfirm" in actorOrOptions || "interactive" in actorOrOptions
  )
    ? actorOrOptions
    : (maybeOptions ?? {});
  const requestedMode = opts?.paymentMode === "vt" || opts?.paymentMode === "lucidity" ? opts.paymentMode : null;
  const skipConfirm = Boolean(opts?.skipConfirm);

  if (!chatMessage) return null;
  const flags = chatMessage.flags?.echoes;
  if (!flags || flags.cardType !== "check") return null;

  // Decisão D2 (M1.5): bloquear rerrolagem de cards históricos 2d6 sem consumir PD/VT
  if (isLegacy2d6ChatMessage(chatMessage)) {
    ui.notifications?.warn?.(game.i18n.localize("ECHOES.V3.legacy2d6RerollBlocked"));
    return null;
  }

  if (flags.pdRerolled) {
    ui.notifications?.info?.(game.i18n.localize("ECHOES.PhaseD.alreadyRerolledPd"));
    return null;
  }

  const actor = await resolveCheckActorFromFlags(flags);
  if (!actor || actor.type !== "character") return null;

  if (!game.user.isGM && !actor.isOwner) {
    ui.notifications?.warn?.(game.i18n.localize("ECHOES.PhaseD.cannotSpendOtherPd"));
    return null;
  }

  if (warnIfMentallyCollapsed(actor)) return null;
  const caps = resolveCheckForceLimitCapabilities(actor, flags);
  const hasEligiblePath = requestedMode === "vt"
    ? caps.canSpendVt
    : (requestedMode === "lucidity" ? caps.canSpendLucidity : (caps.canSpendVt || caps.canSpendLucidity));
  if (!hasEligiblePath) {
    const msgKey = requestedMode === "vt"
      ? "ECHOES.TacticalAnalysis.binaryVtUnavailable"
      : (caps.forceLimit ? `ECHOES.Health.${caps.luciditySpend.reason}` : "ECHOES.PhaseD.insufficientPd");
    ui.notifications?.warn?.(game.i18n.localize(msgKey));
    return null;
  }

  const needsGmAuthority = caps.forceLimit
    ? (!isMentalHealthAuthority() || (!game.user.isGM && !chatMessage.isAuthor))
    : (!game.user.isGM && !chatMessage.isAuthor);

  if (needsGmAuthority) {
    const lockKey = chatMessage.id;
    if (chatRollRerollLocks.has(lockKey)) return null;

    const activeGM = game.users?.activeGM;
    if (!activeGM) {
      ui.notifications?.warn?.(game.i18n.localize("ECHOES.PhaseD.cannotSpendOtherPd"));
      return null;
    }

    const originalFormula = chatMessage.rolls?.[0]?.formula || flags.checkCard?.formula || RULES.resolutionDice;
    chatRollRerollLocks.add(lockKey);
    try {
      const chosenMode = await promptCheckForceLimitMode({
        actor,
        originalFormula,
        caps,
        requestedMode,
        skipConfirm
      });
      if (!chosenMode) return null;

      const qRes = await activeGM.query(CHECK_PD_REROLL_QUERY_KEY, {
        messageId: chatMessage.id,
        userId: game.user.id,
        paymentMode: chosenMode
      });
      return qRes?.ok
        ? { ok: true, nextPd: qRes.nextPd, vtUsed: Boolean(qRes.vtUsed), luciditySpent: Number(qRes.luciditySpent ?? 0), message: chatMessage }
        : null;
    } finally {
      chatRollRerollLocks.delete(lockKey);
    }
  }

  return executeAuthoritativeCheckPdReroll(chatMessage, { skipConfirm, paymentMode: requestedMode });
}

/**
 * Abre o Painel de Determinação (PD) na ficha do personagem:
 * - Jogador/GM: gastar 1 PD para Detalhe Narrativo Favorável.
 * - GM: conceder +1 PD (complicação narrativa) ou Nova Sessão (restaurar 3 PD em todos os PCs).
 */
export async function openDeterminationDialog(actor) {
  if (!actor || actor.type !== "character") return null;
  if (!game.user.isGM && !actor.isOwner) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.cannotSpendOtherPd"));
    return null;
  }

  const cur = Number(actor.system.determination.value) || 0;
  const max = Number(actor.system.determination.max) || RULES.determinationMax;

  const content = `
    <div class="echoes-dialog-form" data-testid="determination-dialog">
      <div class="echoes-card">
        <strong>${foundry.utils.escapeHTML(actor.name)}</strong>
        <div class="echoes-item-meta">${game.i18n.localize("ECHOES.Header.determination")}: <strong>${cur} / ${max}</strong></div>
      </div>

      <label class="echoes-field">
        <span>${game.i18n.localize("ECHOES.PhaseD.narrativeDetailLabel")}</span>
        <textarea name="narrativeDetail" rows="2" placeholder="${game.i18n.localize("ECHOES.PhaseD.narrativeDetailPlaceholder")}"></textarea>
      </label>

      <p class="echoes-muted-note">${game.i18n.localize("ECHOES.PhaseD.pdSummaryNote")}</p>
    </div>
  `;

  const buttons = [
    {
      action: "narrative",
      label: game.i18n.localize("ECHOES.PhaseD.spendNarrativeBtn"),
      icon: "fa-solid fa-sparkles",
      default: true,
      callback: (event, button, dialog) => {
        const form = button.form ?? dialog.element.querySelector("form");
        return {
          action: "narrative",
          detail: form ? String(new FormData(form).get("narrativeDetail") ?? "").trim() : ""
        };
      }
    }
  ];

  if (game.user.isGM) {
    buttons.push({
      action: "complication",
      label: game.i18n.localize("ECHOES.PhaseD.grantComplicationBtn"),
      icon: "fa-solid fa-plus",
      callback: () => ({ action: "complication" })
    });
    buttons.push({
      action: "newSession",
      label: game.i18n.localize("ECHOES.PhaseD.newSessionRestoreBtn"),
      icon: "fa-solid fa-rotate-right",
      callback: () => ({ action: "newSession" })
    });
  }

  buttons.push({
    action: "cancel",
    label: game.i18n.localize("ECHOES.Common.cancel"),
    callback: () => null
  });

  const choice = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: `${game.i18n.localize("ECHOES.Header.determination")} — ${resolveLiveDisplayName({ actor, token: actor.token })}` },
    position: { width: 520 },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog?.element ?? dialog;
      if (!root?.querySelector) return;
      bindDialogRenameHooks(dialog, () => {
        const liveName = resolveLiveDisplayName({ actor, token: actor.token });
        const titleEl = root.querySelector(".window-title");
        if (titleEl) {
          titleEl.textContent = `${game.i18n.localize("ECHOES.Header.determination")} — ${liveName}`;
        }
        const nameStrong = root.querySelector('[data-testid="determination-dialog"] .echoes-card strong');
        if (nameStrong) nameStrong.textContent = liveName;
      });
    },
    buttons
  });

  if (!choice) return null;

  if (choice.action === "narrative") {
    const res = spendDeterminationPoints(cur, 1);
    if (!res.allowed) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.insufficientPd"));
      return null;
    }
    await actor.update({ "system.determination.value": res.next });
    return postDeterminationLog(actor, {
      cost: 1,
      reason: game.i18n.localize("ECHOES.PhaseD.narrativeDetailReason"),
      detail: choice.detail || game.i18n.localize("ECHOES.PhaseD.narrativeDetailDefault"),
      balance: res.next,
      max
    });
  }

  if (choice.action === "complication" && game.user.isGM) {
    const res = grantDeterminationPoints(cur, 1, max);
    if (res.added === 0) {
      ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.pdAlreadyMax"));
      return null;
    }
    await actor.update({ "system.determination.value": res.next });
    return postDeterminationLog(actor, {
      added: res.added,
      reason: game.i18n.localize("ECHOES.PhaseD.complicationGrantReason"),
      balance: res.next,
      max
    });
  }

  if (choice.action === "newSession" && game.user.isGM) {
    return restoreDeterminationNewSession();
  }

  return null;
}

/**
 * Restaura PD ao máximo (padrão 3) em todos os PCs do mundo mediante confirmação do GM (SPEC §14).
 */
export async function restoreDeterminationNewSession() {
  if (!game.user?.isGM) return null;
  const pcs = Array.from(game.actors ?? []).filter((a) => a.type === "character");
  if (pcs.length === 0) return [];

  const confirmed = await foundry.applications.api.DialogV2.confirm({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: game.i18n.localize("ECHOES.PhaseD.newSessionTitle") },
    content: `<p>${game.i18n.format("ECHOES.PhaseD.newSessionConfirm", { count: pcs.length })}</p>`,
    rejectClose: false
  });
  if (!confirmed) return null;

  const updates = pcs.map((pc) => ({
    _id: pc.id,
    "system.determination.value": Number(pc.system.determination?.max) || RULES.determinationMax
  }));
  await foundry.documents.Actor.updateDocuments(updates);

  await createEchoesChatMessage(
    {
      content: `<div class="echoes-chat-card"><div class="echoes-chat-roll-body"><strong>${game.i18n.localize("ECHOES.PhaseD.newSessionTitle")}</strong><p class="echoes-muted-note">${game.i18n.format("ECHOES.PhaseD.newSessionDone", { count: pcs.length })}</p></div></div>`
    },
    getCurrentMessageMode()
  );

  return updates;
}
