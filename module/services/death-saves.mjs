import { RULES } from "../constants.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import { serializeRollsForChatUpdate } from "./combat.mjs";
import { buildCheckFormula, evaluateCheckResult, evaluateNatural2d10Faces, formatSigned } from "./rolls.mjs";
import { bindDialogRenameHooks, resolveLiveDisplayName } from "./rename-sync.mjs";
import { spendDeterminationPoints } from "./determination.mjs";
import { authorizeQuerySender } from "./query-auth.mjs";
import {
  evaluateCombatMainActionAccess,
  findCombatantForActor,
  getActiveEchoesCombat,
  updateCombatantResources
} from "./tactics.mjs";

/**
 * Serviços puros e adapters Foundry VTT v14 de Death Saves (1d20 puro) e Medicina (Dif. 13) — Fase D.
 *
 * Regras confirmadas (SPEC §13):
 * - 1d20 puro, sem modificadores:
 *   - 1 natural: +2 falhas
 *   - 2..10: +1 falha
 *   - 11..19: +1 sucesso
 *   - 20 natural: +2 sucessos
 * - 3 falhas -> morto; 3 sucessos -> estabilizado (clamp em 3).
 * - Determinação (1 PD): permite rerrolar o Death Save substituindo o resultado ANTES de gravar marcas.
 * - Medicina para estabilizar: 2d10 + Intelecto + Medicina (ou bônus pronto NPC) contra CD 18;
 *   sucesso estabiliza, falha não gera marca automática.
 */

export function evaluateDeathSaveDie(dieResult) {
  const val = Math.trunc(Number(dieResult));
  if (!Number.isFinite(val) || val < 1 || val > 20) {
    throw new RangeError(`Resultado de 1d20 inválido para Death Save: ${dieResult}`);
  }

  if (val === 1) {
    return { die: val, successesDelta: 0, failuresDelta: 2, outcome: "critFailure" };
  }
  if (val <= 10) {
    return { die: val, successesDelta: 0, failuresDelta: 1, outcome: "failure" };
  }
  if (val <= 19) {
    return { die: val, successesDelta: 1, failuresDelta: 0, outcome: "success" };
  }
  return { die: val, successesDelta: 2, failuresDelta: 0, outcome: "critSuccess" };
}

export function applyDeathSaveOutcome(currentSaves = {}, dieResult) {
  const base = {
    successes: Math.min(3, Math.max(0, Math.trunc(Number(currentSaves.successes) || 0))),
    failures: Math.min(3, Math.max(0, Math.trunc(Number(currentSaves.failures) || 0))),
    stabilized: Boolean(currentSaves.stabilized),
    dead: Boolean(currentSaves.dead)
  };

  if (base.dead || base.stabilized) {
    return {
      applied: false,
      evaluation: null,
      next: base
    };
  }

  const evaluation = evaluateDeathSaveDie(dieResult);
  const successes = Math.min(3, base.successes + evaluation.successesDelta);
  const failures = Math.min(3, base.failures + evaluation.failuresDelta);
  const dead = failures >= 3;
  const stabilized = !dead && successes >= 3;

  return {
    applied: true,
    evaluation,
    next: {
      successes,
      failures,
      stabilized,
      dead
    }
  };
}

export function evaluateMedicineStabilize({
  total,
  difficulty = RULES.medicineStabilizeDifficulty,
  isNaturalCrit = false,
  isNaturalFumble = false
} = {}) {
  const check = evaluateCheckResult(total, difficulty, { isNaturalCrit, isNaturalFumble });
  return {
    ...check,
    stabilized: Boolean(check.success),
    addsFailureOnMiss: false
  };
}

/**
 * Avalia elegibilidade para rerrolagem de Death Save com Pontos de Determinação (Fase H2.2).
 * Custo oficial atualizado: 2 PD (máx. 1 intervenção por Death Save).
 */
export function evaluateDeathSaveRerollEligibility({
  isPc = true,
  currentPd = 0,
  alreadyRerolled = false,
  registered = false,
  cost = RULES.determinationDeathSaveRerollCost
} = {}) {
  const pd = Math.trunc(Number(currentPd) || 0);
  const reqCost = Math.max(1, Math.trunc(Number(cost) || RULES.determinationDeathSaveRerollCost));
  if (registered) {
    return { allowed: false, reason: "alreadyRegistered", cost: reqCost, currentPd: pd };
  }
  if (!isPc) {
    return { allowed: false, reason: "npcNoPd", cost: reqCost, currentPd: pd };
  }
  if (alreadyRerolled) {
    return { allowed: false, reason: "alreadyRerolled", cost: reqCost, currentPd: pd };
  }
  if (pd < reqCost) {
    return { allowed: false, reason: "insufficientPD", cost: reqCost, currentPd: pd };
  }
  return { allowed: true, reason: null, cost: reqCost, currentPd: pd };
}

/**
 * Função pura de transição de rerrolagem de Death Save no card com 2 PD (Echoes v2.0.1 §2.6):
 * - Bloqueia se já registrado, se já rerrolado por PD, se NPC ou se PD < 2.
 * - Consome 2 PD, substitui o resultado de 1d20 e recalcula prévia de marcas.
 */
export function applyDeathSaveCardPdReroll({
  registered = false,
  isPc = true,
  currentPd = 0,
  rerolledWithPd = false,
  newDieResult,
  currentSaves = {},
  cost = RULES.determinationDeathSaveRerollCost
} = {}) {
  const eligibility = evaluateDeathSaveRerollEligibility({
    isPc,
    currentPd,
    alreadyRerolled: rerolledWithPd,
    registered,
    cost
  });
  if (!eligibility.allowed) {
    return {
      allowed: false,
      reason: eligibility.reason,
      cost: eligibility.cost,
      nextPd: eligibility.currentPd,
      dieResult: null,
      preview: null
    };
  }
  const spend = spendDeterminationPoints(currentPd, eligibility.cost);
  if (!spend.allowed) {
    return {
      allowed: false,
      reason: "insufficientPD",
      cost: eligibility.cost,
      nextPd: spend.next,
      dieResult: null,
      preview: null
    };
  }
  const preview = applyDeathSaveOutcome(currentSaves, newDieResult);
  return {
    allowed: true,
    reason: null,
    cost: eligibility.cost,
    nextPd: spend.next,
    dieResult: Math.trunc(Number(newDieResult)),
    rerolledWithPd: true,
    preview
  };
}

/* ============================================================================
 * Adapters Foundry VTT v14 (Death Save direto no chat + Registrar / Rerrolar 2 PD no card)
 * ============================================================================ */

export const DEATH_SAVE_CARD_QUERY_KEY = "echoes.deathSaveCardAction";

const deathSaveCardLocks = new Set();

/**
 * Renderiza o template `death-save-card.hbs` a partir do estado do card (pendente ou registrado).
 */
export async function renderDeathSaveCardHtml({
  actorName = "—",
  actorImg = "",
  dieResult = 10,
  outcome = "failure",
  successes = 0,
  failures = 0,
  stabilized = false,
  dead = false,
  registered = false,
  rerolledWithPd = false,
  hasGmReroll = false,
  isPc = true,
  currentPd = 0
} = {}) {
  const rerollCost = RULES.determinationDeathSaveRerollCost;
  const eligibility = evaluateDeathSaveRerollEligibility({
    isPc,
    currentPd,
    alreadyRerolled: rerolledWithPd,
    registered,
    cost: rerollCost
  });
  const showPdRerollButton = Boolean(!registered && isPc && !rerolledWithPd);
  const canRerollWithPd = Boolean(showPdRerollButton && eligibility.allowed);
  const pdRerollTooltip = canRerollWithPd
    ? game.i18n.format("ECHOES.DeathSaveCard.rerollPdTooltip", { cost: rerollCost })
    : game.i18n.format("ECHOES.PhaseH.deathSavePdInsufficient", { cost: rerollCost, current: currentPd });

  const outcomeLabel = game.i18n.localize(`ECHOES.PhaseD.deathSaveOutcomes.${outcome}`);

  return foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/death-save-card.hbs",
    {
      actorName,
      actorImg,
      dieResult,
      outcome,
      outcomeLabel,
      successes,
      failures,
      stabilized: Boolean(stabilized),
      dead: Boolean(dead),
      registered: Boolean(registered),
      rerolledWithPd: Boolean(rerolledWithPd),
      hasGmReroll: Boolean(hasGmReroll),
      showPdRerollButton,
      canRerollWithPd,
      pdRerollTooltip
    }
  );
}

/**
 * Executa um Death Save 1d20 enviando o card DIRETAMENTE ao chat (sem modal de confirmação — v2.0.1 §2.6).
 * O card nasce em estado pendente com botões "Registrar Resultado" e "Rerrolar (2 PD)".
 */
export async function runInteractiveDeathSave(actor) {
  if (!actor) return null;
  if (!game.user.isGM && !actor.isOwner) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.noPermissionTarget"));
    return null;
  }

  const saves = actor.system.deathSaves ?? { successes: 0, failures: 0, stabilized: false, dead: false };
  if (saves.dead || saves.stabilized) {
    ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.deathSaveAlreadyFinished"));
    return null;
  }

  const roll = new foundry.dice.Roll("1d20");
  await roll.evaluate();
  const dieResult = roll.total;
  const preview = applyDeathSaveOutcome(saves, dieResult);
  const isPc = actor.type === "character";
  const currentPd = isPc ? (Number(actor.system.determination?.value) || 0) : 0;
  const displayName = resolveLiveDisplayName({ actor, token: actor.token });

  const cardHtml = await renderDeathSaveCardHtml({
    actorName: displayName,
    actorImg: actor.img,
    dieResult,
    outcome: preview.evaluation.outcome,
    successes: preview.next.successes,
    failures: preview.next.failures,
    stabilized: preview.next.stabilized,
    dead: preview.next.dead,
    registered: false,
    rerolledWithPd: false,
    hasGmReroll: false,
    isPc,
    currentPd
  });

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: [roll],
      content: cardHtml,
      flags: {
        echoes: {
          cardType: "deathSave",
          actorId: actor.id,
          actorUuid: actor.uuid,
          actorName: displayName,
          actorImg: actor.img,
          isPc,
          registered: false,
          deathSaveBeforeSnapshot: null,
          dieResult,
          outcome: preview.evaluation.outcome,
          successes: preview.next.successes,
          failures: preview.next.failures,
          stabilized: preview.next.stabilized,
          dead: preview.next.dead,
          rerolledWithPd: false
        }
      }
    },
    getCurrentMessageMode()
  );

  return { roll, result: preview.next, message, pending: true };
}

export const rollDeathSaveToChat = runInteractiveDeathSave;

async function resolveDeathSaveActor(flags) {
  if (!flags) return null;
  if (flags.actorUuid) {
    const doc = await fromUuid(flags.actorUuid).catch(() => null);
    if (doc?.actor) return doc.actor;
    if (doc) return doc;
  }
  if (flags.actorId) {
    return game.actors?.get(flags.actorId) ?? null;
  }
  return null;
}

/**
 * Aplica o resultado pendente do card de Death Save ao ator e atualiza o MESMO ChatMessage para "registrado".
 */
export async function registerDeathSaveCardResult(message) {
  if (!message) return null;
  const flags = foundry.utils.deepClone(message.flags?.echoes ?? {});
  if (flags.cardType !== "deathSave") return null;
  if (flags.registered) {
    ui.notifications.info(game.i18n.localize("ECHOES.DeathSaveCard.alreadyRegistered"));
    return null;
  }

  const actor = await resolveDeathSaveActor(flags);
  if (!actor) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.targetNotFound"));
    return null;
  }
  if (!game.user.isGM && !actor.isOwner) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.noPermissionTarget"));
    return null;
  }

  // Se um jogador dono do ator clicar num card criado pelo GM, delega ao GM ativo via CONFIG.queries
  if (!game.user.isGM && !message.isAuthor) {
    const activeGM = game.users?.activeGM;
    if (!activeGM) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.noPermissionTarget"));
      return null;
    }
    const qRes = await activeGM.query(DEATH_SAVE_CARD_QUERY_KEY, {
      action: "register",
      messageId: message.id,
      userId: game.user.id
    });
    return qRes?.ok ? qRes : null;
  }

  const lockKey = `reg:${message.id}`;
  if (deathSaveCardLocks.has(lockKey)) return null;
  deathSaveCardLocks.add(lockKey);

  try {
    const currentSaves = actor.system.deathSaves ?? { successes: 0, failures: 0, stabilized: false, dead: false };
    if (currentSaves.dead || currentSaves.stabilized) {
      ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.deathSaveAlreadyFinished"));
      return null;
    }

    const deathSaveBeforeSnapshot = foundry.utils.deepClone(currentSaves);
    const dieResult = Math.trunc(Number(flags.dieResult));
    const applied = applyDeathSaveOutcome(currentSaves, dieResult);
    if (!applied.applied) {
      ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.deathSaveAlreadyFinished"));
      return null;
    }

    const actorUpdate = { "system.deathSaves": applied.next };
    if (applied.next.dead) {
      actorUpdate["system.downed.active"] = true;
    } else if (applied.next.stabilized) {
      actorUpdate["system.downed.active"] = true;
    }
    await actor.update(actorUpdate);

    const displayName = resolveLiveDisplayName({ actor, token: actor.token, fallback: flags.actorName || actor.name });
    const hasGmReroll = Array.isArray(flags.gmRerollHistory) && flags.gmRerollHistory.length > 0;

    const updatedHtml = await renderDeathSaveCardHtml({
      actorName: displayName,
      actorImg: flags.actorImg || actor.img,
      dieResult,
      outcome: applied.evaluation.outcome,
      successes: applied.next.successes,
      failures: applied.next.failures,
      stabilized: applied.next.stabilized,
      dead: applied.next.dead,
      registered: true,
      rerolledWithPd: Boolean(flags.rerolledWithPd),
      hasGmReroll,
      isPc: actor.type === "character",
      currentPd: Number(actor.system.determination?.value) || 0
    });

    flags.registered = true;
    flags.deathSaveBeforeSnapshot = deathSaveBeforeSnapshot;
    flags.outcome = applied.evaluation.outcome;
    flags.successes = applied.next.successes;
    flags.failures = applied.next.failures;
    flags.stabilized = applied.next.stabilized;
    flags.dead = applied.next.dead;
    flags.registeredAt = new Date().toISOString();
    flags.registeredBy = game.user.id;

    await message.update({
      content: updatedHtml,
      "flags.echoes": flags
    });

    return { ok: true, result: applied.next, message };
  } finally {
    deathSaveCardLocks.delete(lockKey);
  }
}

/**
 * Rerrola um Death Save pendente no MESMO ChatMessage gastando 2 PD (máx. 1 uso de PD por card — v2.0.1 §2.6).
 */
export async function rerollDeathSaveCardWithPd(message) {
  if (!message) return null;
  const flags = foundry.utils.deepClone(message.flags?.echoes ?? {});
  if (flags.cardType !== "deathSave") return null;
  if (flags.registered) {
    ui.notifications.info(game.i18n.localize("ECHOES.DeathSaveCard.alreadyRegistered"));
    return null;
  }

  const actor = await resolveDeathSaveActor(flags);
  if (!actor) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.targetNotFound"));
    return null;
  }
  if (!game.user.isGM && !actor.isOwner) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.noPermissionTarget"));
    return null;
  }

  if (!game.user.isGM && !message.isAuthor) {
    const activeGM = game.users?.activeGM;
    if (!activeGM) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.noPermissionTarget"));
      return null;
    }
    const qRes = await activeGM.query(DEATH_SAVE_CARD_QUERY_KEY, {
      action: "rerollPd",
      messageId: message.id,
      userId: game.user.id
    });
    return qRes?.ok ? qRes : null;
  }

  const lockKey = `pd:${message.id}`;
  if (deathSaveCardLocks.has(lockKey)) return null;
  deathSaveCardLocks.add(lockKey);

  try {
    const isPc = actor.type === "character";
    const freshPd = isPc ? (Number(actor.system.determination?.value) || 0) : 0;
    const preCheck = evaluateDeathSaveRerollEligibility({
      isPc,
      currentPd: freshPd,
      alreadyRerolled: Boolean(flags.rerolledWithPd),
      registered: Boolean(flags.registered),
      cost: RULES.determinationDeathSaveRerollCost
    });
    if (!preCheck.allowed) {
      if (preCheck.reason === "insufficientPD") {
        ui.notifications.warn(
          game.i18n.format("ECHOES.PhaseH.deathSavePdInsufficient", {
            cost: preCheck.cost,
            current: preCheck.currentPd
          })
        );
      }
      return null;
    }

    const newRoll = new foundry.dice.Roll("1d20");
    await newRoll.evaluate();

    const transition = applyDeathSaveCardPdReroll({
      registered: Boolean(flags.registered),
      isPc,
      currentPd: freshPd,
      rerolledWithPd: Boolean(flags.rerolledWithPd),
      newDieResult: newRoll.total,
      currentSaves: actor.system.deathSaves ?? {},
      cost: RULES.determinationDeathSaveRerollCost
    });
    if (!transition.allowed) return null;

    await actor.update({ "system.determination.value": transition.nextPd });

    const preview = transition.preview;
    const displayName = resolveLiveDisplayName({ actor, token: actor.token, fallback: flags.actorName || actor.name });
    const hasGmReroll = Array.isArray(flags.gmRerollHistory) && flags.gmRerollHistory.length > 0;

    const updatedHtml = await renderDeathSaveCardHtml({
      actorName: displayName,
      actorImg: flags.actorImg || actor.img,
      dieResult: newRoll.total,
      outcome: preview.evaluation.outcome,
      successes: preview.next.successes,
      failures: preview.next.failures,
      stabilized: preview.next.stabilized,
      dead: preview.next.dead,
      registered: false,
      rerolledWithPd: true,
      hasGmReroll,
      isPc,
      currentPd: transition.nextPd
    });

    flags.dieResult = newRoll.total;
    flags.outcome = preview.evaluation.outcome;
    flags.successes = preview.next.successes;
    flags.failures = preview.next.failures;
    flags.stabilized = preview.next.stabilized;
    flags.dead = preview.next.dead;
    flags.rerolledWithPd = true;

    await message.update({
      rolls: serializeRollsForChatUpdate([newRoll]),
      content: updatedHtml,
      "flags.echoes": flags
    });

    return { ok: true, roll: newRoll, result: preview.next, nextPd: transition.nextPd, message };
  } finally {
    deathSaveCardLocks.delete(lockKey);
  }
}

/**
 * Registra query ponto-a-ponto Foundry v14 (CONFIG.queries) para ações de Death Save no chat
 * acionadas por jogadores autorizados em cards criados por outro cliente (multiplayer).
 */
export function registerDeathSaveCardQuery() {
  if (!CONFIG?.queries) return;
  CONFIG.queries[DEATH_SAVE_CARD_QUERY_KEY] = async (payload = {}, queryOptions = {}) => {
    if (!game.user?.isGM) return { ok: false, reason: "gmOnly" };
    const { action, messageId } = payload ?? {};
    const message = messageId ? game.messages?.get(messageId) : null;
    if (!message) return { ok: false, reason: "missingMessage" };

    const actor = await resolveDeathSaveActor(message.flags?.echoes);
    if (!actor) return { ok: false, reason: "missingActor" };

    const auth = await authorizeQuerySender({
      payload,
      queryOptions,
      canExecute: (user) => Boolean(user.isGM || actor.testUserPermission?.(user, "OWNER"))
    });
    if (!auth.ok) return { ok: false, reason: auth.reason };

    if (action === "register") {
      return (await registerDeathSaveCardResult(message)) ?? { ok: false };
    }
    if (action === "rerollPd") {
      return (await rerollDeathSaveCardWithPd(message)) ?? { ok: false };
    }
    return { ok: false, reason: "unknownAction" };
  };
}

/**
 * Abre diálogo de Medicina para estabilizar um ator Incapacitado (2d10 + Intelecto + Medicina vs CD 18).
 */
export async function openMedicineStabilizeDialog(patientActor) {
  if (!patientActor) return null;

  const activeCombat = getActiveEchoesCombat();
  const inCombat = Boolean(activeCombat?.started && activeCombat.combatants?.size > 0);
  const medics = inCombat
    ? Array.from(activeCombat.combatants)
        .filter((c) => c.actor && c.actor.uuid !== patientActor.uuid && c.actor.id !== patientActor.id && (game.user.isGM || c.actor.isOwner))
        .map((c) => c.actor)
    : Array.from(game.actors ?? []).filter(
        (a) => a.id !== patientActor.id && (game.user.isGM || a.isOwner)
      );
  const medicOptions = medics.map((m) => {
    const bonus = m.type === "character"
      ? (Number(m.system.attributes?.intellect) || 0) + (Number(m.system.skills?.medicine) || 0)
      : (Number(m.system.bonusChecks?.find((c) => /med/i.test(c.label))?.bonus) || 0);
    const displayName = resolveLiveDisplayName({ actor: m, token: m.token, fallback: m.name });
    return {
      id: m.uuid || m.id,
      name: displayName,
      bonus,
      label: `${displayName} (${formatSigned(bonus)})`
    };
  });

  const optionsHtml = medicOptions
    .map((m) => `<option value="${m.id}" data-bonus="${m.bonus}">${foundry.utils.escapeHTML(m.label)}</option>`)
    .join("");

  const content = `
    <div class="echoes-dialog-form" data-testid="medicine-stabilize-dialog">
      <div class="echoes-card">
        <strong>${game.i18n.localize("ECHOES.PhaseD.patient")}: ${foundry.utils.escapeHTML(patientActor.name)}</strong>
        <div class="echoes-item-meta">${game.i18n.format("ECHOES.PhaseD.medicineRuleHint", { diff: RULES.medicineStabilizeDifficulty })}</div>
      </div>

      <label class="echoes-field">
        <span>${game.i18n.localize("ECHOES.PhaseD.medicActor")}</span>
        <select name="medicId">
          <option value="" data-bonus="0">— ${game.i18n.localize("ECHOES.PhaseD.manualBonusOption")} —</option>
          ${optionsHtml}
        </select>
      </label>

      <div class="echoes-form-grid echoes-cols-2">
        <label class="echoes-field">
          <span>${game.i18n.localize("ECHOES.PhaseD.manualMedicineBonus")}</span>
          <input type="number" name="flatBonus" value="${medicOptions[0]?.bonus ?? 0}" step="1" />
        </label>
        <label class="echoes-field">
          <span>${game.i18n.localize("ECHOES.Rolls.situationalBonus")}</span>
          <input type="number" name="situationalBonus" value="0" min="-20" max="20" step="1" />
        </label>
      </div>

      <label class="echoes-checkbox-inline">
        <input type="checkbox" name="noEquipment" />
        <span>${game.i18n.localize("ECHOES.PhaseD.noMedicalKitPenalty")}</span>
      </label>

      <div class="echoes-roll-preview-box">
        <span class="echoes-label-caps">${game.i18n.localize("ECHOES.Rolls.formulaPreview")} (Dif. ${RULES.medicineStabilizeDifficulty})</span>
        <code data-med-preview>2d10</code>
      </div>
    </div>
  `;

  const result = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: `${game.i18n.localize("ECHOES.PhaseD.medicineTitle")} — ${patientActor.name}` },
    position: { width: 450 },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog?.element ?? dialog;
      if (!root?.querySelector) return;
      const medicEl = root.querySelector('[name="medicId"]');
      const flatEl = root.querySelector('[name="flatBonus"]');
      const sitEl = root.querySelector('[name="situationalBonus"]');
      const noKitEl = root.querySelector('[name="noEquipment"]');
      const previewEl = root.querySelector("[data-med-preview]");

      if (medicEl && medicOptions.length > 0) {
        medicEl.value = medicOptions[0].id;
      }

      const update = () => {
        const bonus = Math.trunc(Number(flatEl?.value) || 0);
        const sit = Math.trunc(Number(sitEl?.value) || 0);
        const kitPen = noKitEl?.checked ? -2 : 0;
        if (previewEl) {
          previewEl.textContent = buildCheckFormula([bonus, sit, kitPen]);
        }
      };

      medicEl?.addEventListener("change", () => {
        const opt = medicEl.selectedOptions[0];
        if (opt && flatEl) {
          flatEl.value = opt.dataset.bonus ?? "0";
        }
        update();
      });
      for (const el of [flatEl, sitEl, noKitEl]) {
        el?.addEventListener("change", update);
        el?.addEventListener("input", update);
      }
      update();

      bindDialogRenameHooks(dialog, () => {
        const livePatient = resolveLiveDisplayName({ actor: patientActor, token: patientActor.token });
        const titleEl = root.querySelector(".window-title");
        if (titleEl) {
          titleEl.textContent = `${game.i18n.localize("ECHOES.PhaseD.medicineTitle")} — ${livePatient}`;
        }
        const patientStrong = root.querySelector('[data-testid="medicine-stabilize-dialog"] .echoes-card strong');
        if (patientStrong) {
          patientStrong.textContent = `${game.i18n.localize("ECHOES.PhaseD.patient")}: ${livePatient}`;
        }
        if (medicEl) {
          for (const opt of medicEl.options) {
            if (!opt.value) continue;
            const medic = game.actors.get(opt.value);
            if (!medic) continue;
            opt.textContent = `${resolveLiveDisplayName({ actor: medic, token: medic.token })} (${formatSigned(Number(opt.dataset.bonus) || 0)})`;
          }
        }
      });
    },
    buttons: [
      {
        action: "roll",
        label: game.i18n.localize("ECHOES.PhaseD.rollMedicine"),
        icon: "fa-solid fa-kit-medical",
        default: true,
        callback: (event, button, dialog) => {
          const form = button.form ?? dialog.element.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          return {
            medicId: String(fd.get("medicId") ?? ""),
            flatBonus: Math.trunc(Number(fd.get("flatBonus") ?? 0)),
            situationalBonus: Math.trunc(Number(fd.get("situationalBonus") ?? 0)),
            noEquipment: fd.get("noEquipment") === "on"
          };
        }
      },
      {
        action: "cancel",
        label: game.i18n.localize("ECHOES.Common.cancel"),
        callback: () => null
      }
    ]
  });

  if (!result) return null;

  // M2: Em combate, exigir prestador com combatente válido (incluindo tokens sintéticos)
  // e consumir Ação Principal do prestador. Fora de combate, preservar fluxo manual.
  let medicActor = null;
  if (result.medicId) {
    if (typeof globalThis.fromUuid === "function" && result.medicId.includes(".")) {
      const resolved = await globalThis.fromUuid(result.medicId).catch(() => null);
      medicActor = resolved?.actor ?? resolved ?? null;
    }
    if (!medicActor) {
      medicActor = game.actors.get(result.medicId) ?? null;
    }
  }

  if (inCombat) {
    if (!medicActor) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.errors.invalidMedic"));
      return null;
    }

    const medicCombatant = findCombatantForActor(activeCombat, medicActor);
    if (!medicCombatant) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.errors.medicNotInCombat"));
      return null;
    }

    const access = evaluateCombatMainActionAccess(medicActor, {
      combat: activeCombat,
      combatant: medicCombatant
    });
    if (!access.allowed) {
      ui.notifications.warn(game.i18n.localize(`ECHOES.PhaseF.errors.${access.reason}`));
      return null;
    }
    if (access.consumesAction && access.nextResources) {
      await updateCombatantResources(medicCombatant, access.nextResources);
    }
  } else if (result.medicId && !medicActor) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.errors.invalidMedic"));
    return null;
  }

  const kitPen = result.noEquipment ? -2 : 0;
  const formula = buildCheckFormula([result.flatBonus, result.situationalBonus, kitPen]);
  const roll = new foundry.dice.Roll(formula);
  await roll.evaluate();

  const faces = [];
  for (const die of roll.dice ?? []) {
    for (const r of die.results ?? []) {
      if (r.active !== false) faces.push(r.result);
    }
  }

  const natEval = evaluateNatural2d10Faces(faces);
  const evalRes = evaluateMedicineStabilize({
    total: roll.total,
    isNaturalCrit: natEval.isNaturalCrit,
    isNaturalFumble: natEval.isNaturalFumble
  });
  if (evalRes.stabilized && !patientActor.system?.deathSaves?.dead && (game.user.isGM || patientActor.isOwner)) {
    await patientActor.update({
      "system.deathSaves.stabilized": true,
      "system.downed.active": true
    });
  }

  const contentHtml = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/roll-card.hbs",
    {
      actorName: medicActor?.name ?? game.user.name,
      actorImg: medicActor?.img ?? patientActor.img,
      checkTitle: `${game.i18n.localize("ECHOES.Skills.medicine")} → ${patientActor.name}`,
      subtitle: game.i18n.localize("ECHOES.PhaseD.medicineSubtitle"),
      formula,
      faces,
      naturalSum: natEval.naturalSum,
      isNaturalCrit: natEval.isNaturalCrit,
      isNaturalFumble: natEval.isNaturalFumble,
      autoSuccessBelowDifficulty: evalRes.autoSuccessBelowDifficulty,
      total: roll.total,
      breakdown: [
        { label: game.i18n.localize("ECHOES.Skills.medicine"), signed: formatSigned(result.flatBonus) },
        ...(kitPen ? [{ label: game.i18n.localize("ECHOES.PhaseD.noMedicalKitShort"), signed: "-2", isPenalty: true }] : []),
        ...(result.situationalBonus ? [{ label: game.i18n.localize("ECHOES.Rolls.situationalBonus"), signed: formatSigned(result.situationalBonus) }] : [])
      ],
      suppressedModifiers: [],
      hasDifficulty: true,
      difficulty: RULES.medicineStabilizeDifficulty,
      difficultyLabel: game.i18n.localize("ECHOES.Difficulties.hard"),
      success: evalRes.stabilized,
      shifts: evalRes.shifts,
      resolutionEngine: RULES.resolutionDice
    }
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor: medicActor ?? patientActor }),
      rolls: [roll],
      content: contentHtml,
      flags: {
        echoes: {
          cardType: "medicineStabilize",
          resolutionEngine: RULES.resolutionDice,
          rulesVersion: "3.0",
          patientActorId: patientActor.id,
          medicActorId: medicActor?.id ?? null,
          naturalFaces: natEval.naturalFaces,
          naturalSum: natEval.naturalSum,
          isNaturalCrit: natEval.isNaturalCrit,
          isNaturalFumble: natEval.isNaturalFumble,
          stabilized: evalRes.stabilized,
          total: roll.total
        }
      }
    },
    getCurrentMessageMode()
  );

  return { roll, evalRes, message };
}

/**
 * Abre o Painel de Death Saves, Downed, Medicina e Pendências de Ferimento Permanente do ator.
 */
export async function openDeathSavePanel(actor) {
  if (!actor) return null;

  const saves = actor.system.deathSaves ?? { successes: 0, failures: 0, stabilized: false, dead: false };
  const downed = actor.system.downed ?? { active: false, lethal: false, reason: "" };
  const pendingInjuries = (actor.system.criticalInjuriesPending ?? []).filter((p) => !p.resolved);

  const successPips = [1, 2, 3].map((i) => ({ index: i, filled: i <= saves.successes }));
  const failurePips = [1, 2, 3].map((i) => ({ index: i, filled: i <= saves.failures }));

  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/dialogs/death-save-panel.hbs",
    {
      actor,
      downed,
      saves,
      successPips,
      failurePips,
      pendingInjuries,
      isGM: game.user.isGM,
      canAct: game.user.isGM || actor.isOwner,
      canRollDeathSave: (game.user.isGM || actor.isOwner) && !saves.dead && !saves.stabilized,
      canStabilize: !saves.dead && !saves.stabilized && downed.active
    }
  );

  const action = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: `${game.i18n.localize("ECHOES.Header.deathSave")} — ${resolveLiveDisplayName({ actor, token: actor.token })}` },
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
          titleEl.textContent = `${game.i18n.localize("ECHOES.Header.deathSave")} — ${liveName}`;
        }
        const headerStrong = root.querySelector('[data-testid="death-save-panel"] strong');
        if (headerStrong) headerStrong.textContent = liveName;
      });
    },
    buttons: [
      {
        action: "rollSave",
        label: game.i18n.localize("ECHOES.PhaseD.rollDeathSaveBtn"),
        icon: "fa-solid fa-dice-d20",
        default: true
      },
      {
        action: "medicine",
        label: game.i18n.localize("ECHOES.PhaseD.medicineBtn"),
        icon: "fa-solid fa-kit-medical"
      },
      ...(game.user.isGM
        ? [
            {
              action: "toggleDowned",
              label: downed.active
                ? game.i18n.localize("ECHOES.PhaseD.clearDownedBtn")
                : game.i18n.localize("ECHOES.PhaseD.markDownedLethalBtn"),
              icon: "fa-solid fa-heart-pulse"
            }
          ]
        : []),
      {
        action: "close",
        label: game.i18n.localize("ECHOES.Common.cancel")
      }
    ]
  });

  if (action === "rollSave") {
    return runInteractiveDeathSave(actor);
  }
  if (action === "medicine") {
    return openMedicineStabilizeDialog(actor);
  }
  if (action === "toggleDowned" && game.user.isGM) {
    const nextStatus = resolveActorStatus(actor.system) === "active" ? "incapacitated" : "active";
    const update = buildActorStatusUpdate(nextStatus, actor.system);
    if (nextStatus === "active") {
      update["system.deathSaves"] = { successes: 0, failures: 0, stabilized: false, dead: false };
    }
    await actor.update(update, { echoesManualStatusChange: true });
  }
  return null;
}

export const ACTOR_STATUS_IDS = Object.freeze(["active", "incapacitated", "dead"]);

/**
 * Fonte única de verdade para o status do personagem a partir do estado persistido
 * (`deathSaves.dead`, `downed.active`, `deathSaves.stabilized`).
 * Precedência: dead > incapacitated > active.
 */
export function resolveActorStatus(system = {}) {
  if (system?.deathSaves?.dead) return "dead";
  if (system?.downed?.active || system?.deathSaves?.stabilized) return "incapacitated";
  return "active";
}

/**
 * Monta o update atômico para alterar manualmente o status do ator para
 * `active`, `incapacitated` ou `dead`, preservando compatibilidade com `system.downed`
 * e sem alterar PV automaticamente.
 */
export function buildActorStatusUpdate(targetStatus, currentSystem = {}) {
  if (!ACTOR_STATUS_IDS.includes(targetStatus)) {
    throw new RangeError(`Status de personagem inválido: ${targetStatus}`);
  }
  const currentDowned = currentSystem?.downed ?? {};

  if (targetStatus === "active") {
    return {
      "system.downed": { active: false, lethal: false, reason: "", cause: "", eventId: "" },
      "system.deathSaves.dead": false,
      "system.deathSaves.stabilized": false
    };
  }

  if (targetStatus === "incapacitated") {
    const wasActive = Boolean(currentDowned?.active);
    return {
      "system.downed": {
        active: true,
        lethal: wasActive ? Boolean(currentDowned.lethal) : true,
        reason: (wasActive && currentDowned.reason) ? String(currentDowned.reason) : "manual",
        cause: (wasActive && currentDowned.cause) ? String(currentDowned.cause) : "manual",
        eventId: String(currentDowned.eventId ?? "")
      },
      "system.deathSaves.dead": false
    };
  }

  return {
    "system.downed": {
      active: true,
      lethal: true,
      reason: String(currentDowned.reason || "dead"),
      cause: String(currentDowned.cause || "dead"),
      eventId: String(currentDowned.eventId ?? "")
    },
    "system.deathSaves.dead": true,
    "system.deathSaves.stabilized": false
  };
}

/**
 * Constrói o view model de status para renderização nas fichas PC e NPC.
 */
export function buildActorStatusView(system = {}) {
  const id = resolveActorStatus(system);
  return {
    id,
    label: game.i18n.localize(`ECHOES.Status.${id}`),
    isActive: id === "active",
    isIncapacitated: id === "incapacitated",
    isDead: id === "dead",
    options: ACTOR_STATUS_IDS.map((optId) => ({
      id: optId,
      label: game.i18n.localize(`ECHOES.Status.${optId}`),
      selected: optId === id
    }))
  };
}

/**
 * Aplica alteração manual de status do personagem (restrita ao GM),
 * sincronizada automaticamente via document.update.
 */
export async function setActorStatus(actor, nextStatus) {
  if (!actor || !game.user?.isGM || !ACTOR_STATUS_IDS.includes(nextStatus)) return null;
  const update = buildActorStatusUpdate(nextStatus, actor.system);
  await actor.update(update, { echoesManualStatusChange: true });
  return nextStatus;
}

/**
 * Compatibilidade: alterna apenas `system.downed` sem alterar PV nem Death Saves.
 */
export function buildToggleDownedUpdate(downed = {}) {
  if (downed?.active) {
    return {
      "system.downed": { active: false, lethal: false, reason: "", cause: "", eventId: "" }
    };
  }
  return {
    "system.downed": { active: true, lethal: true, reason: "manual", cause: "manual", eventId: "" }
  };
}

export async function toggleActorDowned(actor) {
  if (!actor || !game.user?.isGM) return null;
  const nextStatus = resolveActorStatus(actor.system) === "active" ? "incapacitated" : "active";
  return setActorStatus(actor, nextStatus);
}
