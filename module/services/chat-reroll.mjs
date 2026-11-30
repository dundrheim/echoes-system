import { SYSTEM_ID } from "../constants.mjs";
import { applyDeathSaveOutcome } from "./death-saves.mjs";
import { evaluateNatural2d6Faces, getConfiguredNaturalCritBonusDice } from "./rolls.mjs";

/**
 * Serviço de Rerrolagem pelo Mestre no Chat (Echoes v1.0 — Seção 10 / Foundry VTT v14):
 * - Menu de contexto nativo v14 via `getChatMessageContextOptions` (somente GM e mensagens com Roll real).
 * - Preserva rolagem original imutável, autor, fórmula e visibilidade (público / GM / Blind / Self).
 * - Suporta escolha de qual rolagem rerrolar quando a mensagem possui múltiplas rolagens.
 * - Oferece "Apenas comparar" vs "Substituir e reconciliar" quando há snapshot reversível suportado;
 *   bloqueia explicitamente substituição insegura quando não há snapshot.
 * - Rerrolagem de Death Save pelo GM custa 0 PD.
 */

const activeRerollLocks = new Set();

/**
 * Avalia se uma ChatMessage é elegível para aparecer no menu "Rerrolar (GM)".
 */
export function canUserGmRerollMessage(message, { isGM = false } = {}) {
  if (!isGM || !message) return false;
  const rolls = message.rolls;
  return Array.isArray(rolls) && rolls.length > 0;
}

/**
 * Extrai a visibilidade exata de uma ChatMessage v14 para preservar whisper/blind/self sem vazamento.
 */
export function extractMessageVisibility(message) {
  const rawWhisper = message?.whisper;
  const whisper = rawWhisper instanceof Set
    ? Array.from(rawWhisper)
    : Array.isArray(rawWhisper)
      ? [...rawWhisper]
      : [];
  const blind = Boolean(message?.blind);
  return {
    whisper,
    blind,
    isPrivate: whisper.length > 0 || blind
  };
}

/**
 * Determina se uma ChatMessage suporta reconciliação segura ("Substituir e reconciliar")
 * ou apenas comparação auditável ("Apenas comparar").
 */
export function inspectRerollReconciliationCapability(message) {
  const flags = message?.flags?.[SYSTEM_ID] ?? {};
  const cardType = flags.cardType ?? "generic";

  if (cardType === "deathSave" && flags.deathSaveBeforeSnapshot && flags.actorUuid) {
    return {
      hasAppliedEffects: true,
      canSafelyReconcile: true,
      kind: "deathSave",
      reason: null
    };
  }

  if (flags.appliedEffectSnapshot && flags.appliedEffectSnapshot.targetActorUuid && flags.appliedEffectSnapshot.before) {
    return {
      hasAppliedEffects: true,
      canSafelyReconcile: true,
      kind: "consequence",
      reason: null
    };
  }

  if (flags.consequenceApplied || cardType === "consequence" || cardType === "duelExchange") {
    return {
      hasAppliedEffects: true,
      canSafelyReconcile: false,
      kind: cardType,
      reason: "unsupportedSnapshot"
    };
  }

  return {
    hasAppliedEffects: false,
    canSafelyReconcile: false,
    kind: cardType,
    reason: null
  };
}

function extractFacesFromRoll(roll) {
  const faces = [];
  for (const die of roll?.dice ?? []) {
    for (const r of die?.results ?? []) {
      if (r.active !== false) faces.push(r.result);
    }
  }
  return faces;
}

function buildRollOptionLabel(roll, idx, cardType) {
  const formula = roll?.formula ?? "—";
  const total = roll?.total ?? "—";
  if (cardType === "attack") {
    if (idx === 0) return `#1 (${game.i18n.localize("ECHOES.Combat.attackLabel")}): ${formula} = ${total}`;
    if (idx === 1) return `#2 (${game.i18n.localize("ECHOES.Combat.damageLabel")}): ${formula} = ${total}`;
  }
  return `#${idx + 1}: ${formula} = ${total}`;
}

/**
 * Executa rerrolagem autoritativa do GM sobre qualquer ChatMessage com Roll real.
 * Pode ser invocada via menu de contexto ou programaticamente (ex.: `game.echoes.gmRerollChatMessage`).
 */
export async function gmRerollChatMessage(
  message,
  {
    rollIndex = null,
    mode = null,
    skipDialog = false
  } = {}
) {
  if (!game.user?.isGM) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.gmRerollGmOnly"));
    return null;
  }
  if (!canUserGmRerollMessage(message, { isGM: true })) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.gmRerollNoRoll"));
    return null;
  }

  if (activeRerollLocks.has(message.id)) {
    return null;
  }
  activeRerollLocks.add(message.id);

  try {
    const flags = message.flags?.[SYSTEM_ID] ?? {};
    const cardType = flags.cardType ?? "generic";
    const rolls = message.rolls;
    const capability = inspectRerollReconciliationCapability(message);
    const visibility = extractMessageVisibility(message);

    let chosenIndex = rollIndex !== null && rollIndex !== undefined ? rollIndex : 0;
    let chosenMode = mode || "compare";

    const needsDialog = !skipDialog && (rolls.length > 1 || capability.hasAppliedEffects);
    if (needsDialog) {
      const rollOptionsHtml = rolls
        .map((r, i) => `<option value="${i}">${foundry.utils.escapeHTML(buildRollOptionLabel(r, i, cardType))}</option>`)
        .join("");

      const reconcileBlock = capability.hasAppliedEffects
        ? capability.canSafelyReconcile
          ? `
            <label class="echoes-field">
              <span>${game.i18n.localize("ECHOES.V1.gmRerollModeLabel")}</span>
              <select name="rerollMode" data-testid="gm-reroll-mode">
                <option value="compare">${game.i18n.localize("ECHOES.V1.gmRerollModeCompare")}</option>
                <option value="replace">${game.i18n.localize("ECHOES.V1.gmRerollModeReplace")}</option>
              </select>
            </label>
          `
          : `
            <div class="echoes-card" data-testid="gm-reroll-reconcile-blocked">
              <p class="echoes-muted-note">
                <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
                ${game.i18n.localize("ECHOES.V1.gmRerollReconcileBlocked")}
              </p>
            </div>
            <input type="hidden" name="rerollMode" value="compare" />
          `
        : `<input type="hidden" name="rerollMode" value="compare" />`;

      const dialogContent = `
        <div class="echoes-dialog-form" data-testid="gm-reroll-dialog">
          ${rolls.length > 1
            ? `
              <label class="echoes-field">
                <span>${game.i18n.localize("ECHOES.V1.gmRerollSelectRoll")}</span>
                <select name="rollIndex" data-testid="gm-reroll-index">
                  ${rollOptionsHtml}
                </select>
              </label>
            `
            : `<input type="hidden" name="rollIndex" value="0" />`}
          ${reconcileBlock}
          ${cardType === "deathSave"
            ? `<p class="echoes-muted-note">${game.i18n.localize("ECHOES.V1.gmRerollDeathSaveZeroPd")}</p>`
            : ""}
        </div>
      `;

      const picked = await foundry.applications.api.DialogV2.wait({
        classes: ["echoes-sheet", "echoes-dialog"],
        window: { title: game.i18n.localize("ECHOES.V1.gmRerollDialogTitle") },
        position: { width: 440 },
        content: dialogContent,
        rejectClose: false,
        buttons: [
          {
            action: "reroll",
            label: game.i18n.localize("ECHOES.V1.gmRerollConfirmBtn"),
            icon: "fa-solid fa-rotate-right",
            default: true,
            callback: (ev, btn, dlg) => {
              const form = btn.form ?? dlg.element.querySelector("form");
              if (!form) return null;
              const fd = new FormData(form);
              return {
                rollIndex: Math.max(0, Math.min(rolls.length - 1, Math.trunc(Number(fd.get("rollIndex") ?? 0)))),
                mode: String(fd.get("rerollMode") || "compare")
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
      if (!picked) return null;
      chosenIndex = picked.rollIndex;
      chosenMode = picked.mode;
    }

    // Proteção autoritativa mesmo quando chamado via API direta com mode="replace" em mensagem não suportada
    if (chosenMode === "replace" && !capability.canSafelyReconcile) {
      ui.notifications.warn(game.i18n.localize("ECHOES.V1.gmRerollReconcileBlocked"));
      chosenMode = "compare";
    }

    const safeIndex = Math.max(0, Math.min(rolls.length - 1, Math.trunc(Number(chosenIndex) || 0)));
    const sourceRoll = rolls[safeIndex];
    const formula = String(sourceRoll?.formula || "2d6");
    const previousTotal = Number(sourceRoll?.total ?? 0);
    const previousFaces = extractFacesFromRoll(sourceRoll);

    const newRoll = new foundry.dice.Roll(formula);
    await newRoll.evaluate();
    const newFaces = extractFacesFromRoll(newRoll);

    // Avalia críticos naturais 2d6 apenas se a fórmula original começar com 2d6 (nunca em 1d20 Death Save!)
    const is2d6Formula = /^2d6\b/i.test(formula.trim()) && cardType !== "deathSave";
    const natEval = is2d6Formula
      ? evaluateNatural2d6Faces(newFaces, { bonusDice: getConfiguredNaturalCritBonusDice() })
      : { isNaturalCrit: false, isNaturalFumble: false, bonusFormula: null };

    let reconciliationNote = null;
    let reconciledActorUuid = null;

    if (chosenMode === "replace" && capability.canSafelyReconcile) {
      if (capability.kind === "deathSave") {
        const actorDoc = await fromUuid(flags.actorUuid);
        const actor = actorDoc?.actor ?? actorDoc;
        if (actor) {
          const beforeDs = foundry.utils.deepClone(flags.deathSaveBeforeSnapshot);
          const nextDs = applyDeathSaveOutcome(beforeDs, newRoll.total);
          await actor.update({ "system.deathSaves": nextDs.next });
          reconciledActorUuid = actor.uuid;
          reconciliationNote = game.i18n.format("ECHOES.V1.gmRerollDeathSaveReconciled", {
            name: actor.name,
            die: newRoll.total,
            successes: nextDs.next.successes,
            failures: nextDs.next.failures
          });
        }
      } else if (capability.kind === "consequence") {
        const snap = flags.appliedEffectSnapshot;
        const tgtDoc = await fromUuid(snap.targetActorUuid);
        const targetActor = tgtDoc?.actor ?? tgtDoc;
        if (targetActor && snap.before) {
          await targetActor.update({
            "system.hp.value": snap.before.hpValue,
            "system.guard.high": snap.before.guardHigh,
            "system.sequelas": foundry.utils.deepClone(snap.before.sequelas ?? []),
            "system.downed": foundry.utils.deepClone(snap.before.downed ?? {}),
            "system.criticalInjuriesPending": foundry.utils.deepClone(snap.before.criticalInjuriesPending ?? [])
          });
          reconciledActorUuid = targetActor.uuid;
          reconciliationNote = game.i18n.format("ECHOES.V1.gmRerollSnapshotRestored", {
            name: targetActor.name
          });
        }
      }
    }

    const rerollRequestId = `gmrr_${foundry.utils.randomID(8)}`;
    const originalAuthorName = message.author?.name ?? game.users?.get(message.author)?.name ?? "—";
    const speakerName = message.speaker?.alias || originalAuthorName;

    const cardContent = await foundry.applications.handlebars.renderTemplate(
      "systems/echoes/templates/chat/gm-reroll-card.hbs",
      {
        speakerName,
        originalAuthorName,
        rerolledByName: game.user.name,
        formula,
        rollIndexLabel: rolls.length > 1 ? `#${safeIndex + 1}/${rolls.length}` : null,
        previousFaces,
        previousTotal,
        newFaces,
        newTotal: newRoll.total,
        isNaturalCrit: natEval.isNaturalCrit,
        isNaturalFumble: natEval.isNaturalFumble,
        isReplaceMode: chosenMode === "replace",
        reconciliationNote,
        isDeathSave: cardType === "deathSave",
        originalMessageId: message.id
      }
    );

    // Preserva rigorosamente a visibilidade original (whisper / blind / self / public) sem vazar nada!
    const chatData = {
      author: game.user.id,
      speaker: message.speaker ? foundry.utils.deepClone(message.speaker) : {},
      rolls: [newRoll],
      content: cardContent,
      whisper: visibility.whisper,
      blind: visibility.blind,
      flags: {
        [SYSTEM_ID]: {
          cardType: "gmReroll",
          rulesVersion: "1.0",
          gmReroll: {
            rerollRequestId,
            originalMessageId: message.id,
            originalCardType: cardType,
            originalAuthorId: message.author?.id ?? message.author ?? null,
            rerolledByUserId: game.user.id,
            rollIndex: safeIndex,
            formula,
            mode: chosenMode,
            previousTotal,
            nextTotal: newRoll.total,
            reconciledActorUuid,
            pdSpent: 0,
            visibility
          }
        }
      }
    };

    const newMessage = await foundry.documents.ChatMessage.implementation.create(chatData);

    // Marca a mensagem original apenas com metadado de auditoria (NUNCA altera message.rolls!)
    if (chosenMode === "replace" && newMessage) {
      await message.setFlag(SYSTEM_ID, "supersededByReroll", {
        rerollMessageId: newMessage.id,
        rerollRequestId,
        byUserId: game.user.id,
        at: new Date().toISOString()
      });
    }

    return {
      newMessage,
      newRoll,
      mode: chosenMode,
      rollIndex: safeIndex,
      previousTotal,
      nextTotal: newRoll.total,
      visibility,
      reconciledActorUuid
    };
  } finally {
    activeRerollLocks.delete(message.id);
  }
}

/**
 * Registra a opção "Rerrolar (GM)" no menu de contexto de mensagens do Chat (Foundry VTT v14).
 * Preserva integralmente todas as opções nativas do Foundry.
 */
export function registerChatRerollHook() {
  Hooks.on("getChatMessageContextOptions", (html, entryOptions) => {
    if (!Array.isArray(entryOptions)) return;
    entryOptions.push({
      name: "ECHOES.V1.gmRerollContextLabel",
      icon: '<i class="fa-solid fa-rotate-right"></i>',
      condition: (li) => {
        if (!game.user?.isGM) return false;
        const el = li instanceof HTMLElement ? li : li?.[0];
        const msgId = el?.dataset?.messageId ?? el?.closest?.("[data-message-id]")?.dataset?.messageId;
        if (!msgId) return false;
        const msg = game.messages?.get(msgId);
        return canUserGmRerollMessage(msg, { isGM: true });
      },
      callback: (li) => {
        const el = li instanceof HTMLElement ? li : li?.[0];
        const msgId = el?.dataset?.messageId ?? el?.closest?.("[data-message-id]")?.dataset?.messageId;
        const msg = msgId ? game.messages?.get(msgId) : null;
        if (msg) {
          void gmRerollChatMessage(msg);
        }
      }
    });
  });
}
