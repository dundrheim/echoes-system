import { ATTRIBUTE_IDS, SKILL_IDS, DUEL_STANCES, DUEL_BIDS, RULES } from "../constants.mjs";
import {
  resolveLiveActorSync,
  resolveLiveDisplayName,
  sortLocalizedEntries
} from "../services/rename-sync.mjs";
import {
  canUserControlDuelSide,
  executeDecisiveStrike,
  exportDuelHistoryToChat,
  getActiveDuelState,
  gmAdjustDuelState,
  gmCancelOrCloseDuel,
  gmResetRoundLocks,
  onDuelStateChange,
  runDuelTiebreakerAuthoritative,
  startDuelSession,
  submitDuelSecretChoice
} from "../services/duel-controller.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

let activeDuelAppInstance = null;

/**
 * Arena Dedicada de Duelos 1.0 (ApplicationV2 — Foundry VTT v14 — Fase G).
 *
 * - Dois painéis espelhados com retratos, competências, iniciativa-base, Prioridade,
 *   Momentum [0..5] e Tensão [0..6].
 * - Escolhas locais (postura + aposta) mantidas SOMENTE na memória local do cliente até confirmar.
 * - NUNCA exibe escolha secreta do adversário antes da revelação simultânea.
 * - Controles GM de setup, forçar escolha, ajustar pontos, resetar travas e encerrar/cancelar.
 */
export class EchoesDuelApp extends HandlebarsApplicationMixin(ApplicationV2) {
  /** Escolhas ainda NÃO confirmadas (apenas no cliente local) */
  #draft = {
    A: { stance: "aggressive", bid: 0 },
    B: { stance: "defensive", bid: 0 }
  };

  #unsubscribe = null;

  static DEFAULT_OPTIONS = {
    id: "echoes-duel-app",
    classes: ["echoes-sheet", "echoes-duel-app"],
    window: {
      title: "ECHOES.PhaseG.arenaTitle",
      resizable: true
    },
    position: {
      width: 980,
      height: 680
    },
    actions: {
      startDuel: EchoesDuelApp.#onStartDuel,
      selectStance: EchoesDuelApp.#onSelectStance,
      selectBid: EchoesDuelApp.#onSelectBid,
      confirmChoice: EchoesDuelApp.#onConfirmChoice,
      runTiebreaker: EchoesDuelApp.#onRunTiebreaker,
      decisiveNonLethal: EchoesDuelApp.#onDecisiveNonLethal,
      decisiveLethal: EchoesDuelApp.#onDecisiveLethal,
      gmResetLocks: EchoesDuelApp.#onGmResetLocks,
      gmAdjustPoints: EchoesDuelApp.#onGmAdjustPoints,
      gmCancelDuel: EchoesDuelApp.#onGmCancelDuel,
      gmNewDuel: EchoesDuelApp.#onGmNewDuel,
      exportHistory: EchoesDuelApp.#onExportHistory
    }
  };

  static PARTS = {
    body: {
      template: "systems/echoes/templates/dialogs/duel-arena.hbs",
      scrollable: [".echoes-duel-scroll"]
    }
  };

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    if (!this.#unsubscribe) {
      this.#unsubscribe = onDuelStateChange(() => {
        if (this.rendered) this.render();
      });
    }
  }

  async _onClose(options) {
    if (this.#unsubscribe) {
      this.#unsubscribe();
      this.#unsubscribe = null;
    }
    return super._onClose(options);
  }

  async _prepareContext() {
    const state = getActiveDuelState();
    const isGM = Boolean(game.user?.isGM);

    const actors = Array.from(game.actors ?? []).map((a) => ({
      id: a.id,
      name: `${a.name} (${game.i18n.localize(`TYPES.Actor.${a.type}`)})`
    }));

    const attributeOptions = ATTRIBUTE_IDS.map((id) => ({
      value: id,
      label: game.i18n.localize(`ECHOES.Attributes.${id}.label`)
    }));

    const skillOptions = sortLocalizedEntries(
      SKILL_IDS.map((id) => ({
        value: id,
        label: game.i18n.localize(`ECHOES.Skills.${id}`)
      }))
    );

    if (!state) {
      return {
        hasDuel: false,
        isGM,
        actors,
        attributeOptions,
        skillOptions
      };
    }

    const liveA = resolveLiveActorSync({ actorId: state.actorAId, actorUuid: state.actorAUuid });
    const liveB = resolveLiveActorSync({ actorId: state.actorBId, actorUuid: state.actorBUuid });
    const liveNameA = resolveLiveDisplayName({ actor: liveA.actor, token: liveA.token, fallback: state.actorAName });
    const liveNameB = resolveLiveDisplayName({ actor: liveB.actor, token: liveB.token, fallback: state.actorBName });
    const liveState = {
      ...state,
      actorAName: liveNameA,
      actorBName: liveNameB
    };

    const canControlA = await canUserControlDuelSide(game.user, state, "A");
    const canControlB = await canUserControlDuelSide(game.user, state, "B");

    const buildPips = (value, max) =>
      Array.from({ length: max }, (_, idx) => ({ index: idx + 1, filled: idx < value }));

    const buildStanceOpts = (side) =>
      DUEL_STANCES.map((s) => ({
        value: s,
        label: game.i18n.localize(`ECHOES.PhaseG.stances.${s}`),
        selected: this.#draft[side].stance === s
      }));

    const buildBidOpts = (side) =>
      DUEL_BIDS.map((b) => ({
        value: b,
        label: game.i18n.localize(`ECHOES.PhaseG.bids.${b}`),
        selected: this.#draft[side].bid === b
      }));

    const historyView = (state.history ?? []).map((h) => ({
      ...h,
      stanceALabel: game.i18n.localize(`ECHOES.PhaseG.stances.${h.stanceA}`),
      stanceBLabel: game.i18n.localize(`ECHOES.PhaseG.stances.${h.stanceB}`),
      bidALabel: game.i18n.localize(`ECHOES.PhaseG.bids.${h.bidA}`),
      bidBLabel: game.i18n.localize(`ECHOES.PhaseG.bids.${h.bidB}`),
      winnerName: h.exchangeWinner === "A"
        ? liveNameA
        : h.exchangeWinner === "B"
          ? liveNameB
          : game.i18n.localize("ECHOES.PhaseG.tieShort")
    }));

    const statusLabel = game.i18n.localize(`ECHOES.PhaseG.statuses.${state.status}`);
    const winnerName = state.winnerSide === "A"
      ? liveNameA
      : state.winnerSide === "B"
        ? liveNameB
        : "";
    const victoryReasonLabel = state.victoryReason
      ? game.i18n.localize(`ECHOES.PhaseG.victoryReasons.${state.victoryReason}`)
      : "";

    const canExecuteDecisive = state.status === "decisiveStrike"
      && (isGM || (state.winnerSide === "A" && canControlA) || (state.winnerSide === "B" && canControlB));

    return {
      hasDuel: true,
      isGM,
      state: liveState,
      statusLabel,
      isWaiting: state.status === "waiting",
      isDecisiveStrike: state.status === "decisiveStrike",
      isTiebreaker: state.status === "tiebreaker",
      isFinished: state.status === "finished" || state.status === "cancelled",
      winnerName,
      victoryReasonLabel,
      canExecuteDecisive,
      canControlA,
      canControlB,
      canPickA: state.status === "waiting" && canControlA && !state.lockedA,
      canPickB: state.status === "waiting" && canControlB && !state.lockedB,
      momentumPipsA: buildPips(state.momentumA, RULES.duelMomentumMax),
      momentumPipsB: buildPips(state.momentumB, RULES.duelMomentumMax),
      tensionPipsA: buildPips(state.tensionA, RULES.duelTensionMax),
      tensionPipsB: buildPips(state.tensionB, RULES.duelTensionMax),
      stanceOptionsA: buildStanceOpts("A"),
      stanceOptionsB: buildStanceOpts("B"),
      bidOptionsA: buildBidOpts("A"),
      bidOptionsB: buildBidOpts("B"),
      historyView,
      lastResult: historyView.length > 0 ? historyView[historyView.length - 1] : null
    };
  }

  static async #onStartDuel() {
    if (!game.user.isGM) return;
    const el = this.element;
    const actorAId = el.querySelector('[name="duelActorA"]')?.value;
    const actorBId = el.querySelector('[name="duelActorB"]')?.value;
    const attributeA = el.querySelector('[name="duelAttrA"]')?.value || "physical";
    const skillA = el.querySelector('[name="duelSkillA"]')?.value || "melee";
    const attributeB = el.querySelector('[name="duelAttrB"]')?.value || "physical";
    const skillB = el.querySelector('[name="duelSkillB"]')?.value || "melee";

    const actorA = game.actors.get(actorAId);
    const actorB = game.actors.get(actorBId);
    await startDuelSession({ actorA, actorB, attributeA, skillA, attributeB, skillB });
  }

  static #onSelectStance(event, target) {
    const side = target.dataset.side;
    const stance = target.dataset.stance;
    if ((side !== "A" && side !== "B") || !DUEL_STANCES.includes(stance)) return;
    this.#draft[side].stance = stance;
    this.render();
  }

  static #onSelectBid(event, target) {
    const side = target.dataset.side;
    const bid = Number(target.dataset.bid);
    if ((side !== "A" && side !== "B") || !DUEL_BIDS.includes(bid)) return;
    this.#draft[side].bid = bid;
    this.render();
  }

  static async #onConfirmChoice(event, target) {
    const side = target.dataset.side;
    if (side !== "A" && side !== "B") return;
    const draft = this.#draft[side];
    const res = await submitDuelSecretChoice({
      side,
      stance: draft.stance,
      bid: draft.bid
    });
    if (!res?.ok) {
      ui.notifications.warn(
        game.i18n.localize(`ECHOES.PhaseG.errors.${res?.reason || "submitFailed"}`)
      );
    }
  }

  static async #onRunTiebreaker() {
    await runDuelTiebreakerAuthoritative();
  }

  static async #onDecisiveNonLethal() {
    await executeDecisiveStrike({ lethal: false });
  }

  static async #onDecisiveLethal() {
    await executeDecisiveStrike({ lethal: true });
  }

  static async #onGmResetLocks() {
    await gmResetRoundLocks();
  }

  static async #onGmAdjustPoints() {
    const state = getActiveDuelState();
    if (!state || !game.user.isGM) return;

    const content = `
      <div class="echoes-dialog-form">
        <div class="echoes-form-grid echoes-cols-2">
          <label class="echoes-field">
            <span>Momentum ${foundry.utils.escapeHTML(state.actorAName)} (0–5)</span>
            <input type="number" name="momentumA" value="${state.momentumA}" min="0" max="5" step="1" />
          </label>
          <label class="echoes-field">
            <span>Tensão ${foundry.utils.escapeHTML(state.actorAName)} (0–6)</span>
            <input type="number" name="tensionA" value="${state.tensionA}" min="0" max="6" step="1" />
          </label>
          <label class="echoes-field">
            <span>Momentum ${foundry.utils.escapeHTML(state.actorBName)} (0–5)</span>
            <input type="number" name="momentumB" value="${state.momentumB}" min="0" max="5" step="1" />
          </label>
          <label class="echoes-field">
            <span>Tensão ${foundry.utils.escapeHTML(state.actorBName)} (0–6)</span>
            <input type="number" name="tensionB" value="${state.tensionB}" min="0" max="6" step="1" />
          </label>
        </div>
      </div>
    `;

    const patch = await foundry.applications.api.DialogV2.wait({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: game.i18n.localize("ECHOES.PhaseG.gmAdjustTitle") },
      position: { width: 460 },
      content,
      rejectClose: false,
      buttons: [
        {
          action: "save",
          label: game.i18n.localize("ECHOES.Common.save"),
          default: true,
          callback: (ev, btn, dlg) => {
            const form = btn.form ?? dlg.element.querySelector("form");
            if (!form) return null;
            const fd = new FormData(form);
            return {
              momentumA: Number(fd.get("momentumA")),
              tensionA: Number(fd.get("tensionA")),
              momentumB: Number(fd.get("momentumB")),
              tensionB: Number(fd.get("tensionB"))
            };
          }
        },
        { action: "cancel", label: game.i18n.localize("ECHOES.Common.cancel"), callback: () => null }
      ]
    });

    if (patch) await gmAdjustDuelState(patch);
  }

  static async #onGmCancelDuel() {
    await gmCancelOrCloseDuel({ clear: false });
  }

  static async #onGmNewDuel() {
    await gmCancelOrCloseDuel({ clear: true });
  }

  static async #onExportHistory() {
    await exportDuelHistoryToChat();
  }
}

export function openDuelArena() {
  if (!activeDuelAppInstance) {
    activeDuelAppInstance = new EchoesDuelApp();
  }
  activeDuelAppInstance.render({ force: true });
  return activeDuelAppInstance;
}

export function refreshDuelArenaIfOpen() {
  if (activeDuelAppInstance?.rendered) {
    activeDuelAppInstance.render();
  }
}
