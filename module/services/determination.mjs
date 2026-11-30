import { RULES } from "../constants.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import {
  evaluateCheckResult,
  evaluateNatural2d6Faces,
  formatSigned,
  getConfiguredNaturalCritBonusDice,
  getDifficultyMeta
} from "./rolls.mjs";
import { bindDialogRenameHooks, resolveLiveDisplayName } from "./rename-sync.mjs";

/**
 * Serviços puros e adapters Foundry VTT v14 de Pontos de Determinação (PD) — Fase D (SPEC §14).
 *
 * Gastos padrão:
 * - 1 PD: Rerrolar teste próprio 2d6 (usa o novo resultado; máx. 1x por teste).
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
 * Adapters Foundry VTT v14 (Painel PD, Reroll 2d6, Detalhe Narrativo, Nova Sessão)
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

/**
 * Rerrola um card de teste 2d6 gastando 1 PD (máx. 1 intervenção de PD por teste; somente dono ou GM).
 */
export async function rerollCheckWithDetermination(chatMessage) {
  if (!chatMessage) return null;
  const flags = chatMessage.flags?.echoes;
  if (!flags || flags.cardType !== "check") return null;

  if (flags.pdRerolled) {
    ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.alreadyRerolledPd"));
    return null;
  }

  let actor = null;
  if (flags.actorUuid) {
    try {
      const doc = await fromUuid(flags.actorUuid);
      actor = doc?.actor ?? doc;
    } catch {
      actor = null;
    }
  }
  if (!actor) {
    actor = game.actors.get(flags.actorId);
  }
  if (!actor || actor.type !== "character") return null;

  if (!game.user.isGM && !actor.isOwner) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.cannotSpendOtherPd"));
    return null;
  }

  const checkSpend = spendDeterminationPoints(actor.system.determination.value, 1);
  if (!checkSpend.allowed) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.insufficientPd"));
    return null;
  }

  const originalFormula = chatMessage.rolls?.[0]?.formula || "2d6";
  const confirmed = await foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.localize("ECHOES.PhaseD.rerollCheckTitle") },
    content: `<p>${game.i18n.format("ECHOES.PhaseD.rerollCheckConfirm", {
      name: foundry.utils.escapeHTML(actor.name),
      formula: foundry.utils.escapeHTML(originalFormula),
      nextPd: checkSpend.next
    })}</p>`,
    rejectClose: false
  });
  if (!confirmed) return null;

  await actor.update({ "system.determination.value": checkSpend.next });
  if (game.user.isGM || chatMessage.isAuthor) {
    await chatMessage.setFlag("echoes", "pdRerolled", true);
  }

  const roll = new foundry.dice.Roll(originalFormula);
  await roll.evaluate();
  const faces = [];
  for (const die of roll.dice ?? []) {
    for (const r of die.results ?? []) {
      if (r.active !== false) faces.push(r.result);
    }
  }

  const natEval = evaluateNatural2d6Faces(faces, { bonusDice: getConfiguredNaturalCritBonusDice() });
  let critBonusRoll = null;
  let critBonusFaces = [];
  let critBonusTotal = 0;
  if (natEval.isNaturalCrit && natEval.bonusFormula) {
    critBonusRoll = new foundry.dice.Roll(natEval.bonusFormula);
    await critBonusRoll.evaluate();
    for (const die of critBonusRoll.dice ?? []) {
      for (const r of die.results ?? []) {
        if (r.active !== false) critBonusFaces.push(r.result);
      }
    }
    critBonusTotal = Number(critBonusRoll.total) || 0;
  }

  const finalTotal = roll.total + critBonusTotal;
  const evaluation = evaluateCheckResult(finalTotal, flags.difficulty ?? null, {
    isNaturalFumble: natEval.isNaturalFumble
  });
  const diffMeta = getDifficultyMeta(evaluation.difficulty);

  const breakdown = [
    {
      label: game.i18n.localize("ECHOES.PhaseD.previousRollLabel"),
      signed: String(flags.total ?? "—")
    }
  ];
  if (natEval.isNaturalCrit && critBonusTotal > 0) {
    breakdown.push({
      label: `${game.i18n.localize("ECHOES.V1.naturalCritLabel")} (+${natEval.bonusFormula})`,
      signed: formatSigned(critBonusTotal),
      isGift: true
    });
  }

  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/roll-card.hbs",
    {
      actorName: actor.name,
      actorImg: actor.img,
      checkTitle: game.i18n.localize("ECHOES.PhaseD.rerollCardTitle"),
      subtitle: `${game.i18n.localize("ECHOES.Header.determination")} (−1 PD · ${checkSpend.next}/${actor.system.determination.max})`,
      formula: originalFormula,
      faces,
      critBonusFaces,
      isNaturalCrit: natEval.isNaturalCrit,
      isNaturalFumble: natEval.isNaturalFumble,
      critBonusFormula: natEval.bonusFormula,
      critBonusTotal,
      total: finalTotal,
      breakdown,
      suppressedModifiers: [],
      hasDifficulty: evaluation.hasDifficulty,
      difficulty: evaluation.difficulty,
      difficultyLabel: game.i18n.localize(diffMeta.labelKey),
      success: evaluation.success,
      shifts: evaluation.shifts,
      isPdReroll: true
    }
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: critBonusRoll ? [roll, critBonusRoll] : [roll],
      content,
      flags: {
        echoes: {
          cardType: "check",
          actorId: actor.id,
          actorUuid: actor.uuid,
          difficulty: evaluation.difficulty,
          baseTotal: roll.total,
          critBonusTotal,
          total: finalTotal,
          naturalFaces: natEval.naturalFaces,
          isNaturalCrit: natEval.isNaturalCrit,
          isNaturalFumble: natEval.isNaturalFumble,
          success: evaluation.success,
          shifts: evaluation.shifts,
          pdRerolled: true,
          sourceMessageId: chatMessage.id
        }
      }
    },
    getCurrentMessageMode()
  );

  return { roll, evaluation, message, nextPd: checkSpend.next };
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
