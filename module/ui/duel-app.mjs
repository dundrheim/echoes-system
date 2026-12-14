import { ATTRIBUTE_IDS, SKILL_IDS, DUEL_STANCES, DUEL_BIDS, RULES } from "../constants.mjs";
import { resolveActorLucidity } from "../services/calculations.mjs";
import {
  resolveLiveActorSync,
  resolveLiveDisplayName,
  sortLocalizedEntries
} from "../services/rename-sync.mjs";
import {
  buildDuelQuickGuideData,
  buildExchangeNarrativeSummary,
  getDuelMomentumStageBonus,
  isLegacy2d6DuelState,
  normalizeDuelTensionLimit
} from "../services/duel-engine.mjs";
import {
  canUserControlDuelSide,
  computeDuelCompetencyBonus,
  executeDecisiveStrike,
  exportDuelHistoryToChat,
  getActiveDuelState,
  getConfiguredDuelTensionLimit,
  gmAdjustDuelState,
  gmCancelOrCloseDuel,
  gmResetRoundLocks,
  gmSetDuelOptions,
  markDuelBroadcastDismissed,
  onDuelStateChange,
  runDuelTiebreakerAuthoritative,
  startDuelSession,
  submitDuelAttackStyleChange,
  submitDuelSecretChoice
} from "../services/duel-controller.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

let activeDuelAppInstance = null;

const SEEN_POPUPS_STORAGE_KEY = "echoes.duel.seenPopups.v1";
const seenExchangePopupsMem = new Set();

function readSeenExchangePopups() {
  try {
    const raw = globalThis.sessionStorage?.getItem(SEEN_POPUPS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) seenExchangePopupsMem.add(String(id));
      }
    }
  } catch {
    // sessionStorage indisponível em contextos restritos
  }
  return seenExchangePopupsMem;
}

function hasSeenExchangePopup(exchangeId) {
  if (!exchangeId) return true;
  return readSeenExchangePopups().has(String(exchangeId));
}

function markExchangePopupSeen(exchangeId) {
  if (!exchangeId) return;
  const set = readSeenExchangePopups();
  set.add(String(exchangeId));
  const recent = Array.from(set).slice(-60);
  try {
    globalThis.sessionStorage?.setItem(SEEN_POPUPS_STORAGE_KEY, JSON.stringify(recent));
  } catch {
    // noop
  }
}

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
  #activePopupExchangeId = null;
  #popupTimer = null;

  static DEFAULT_OPTIONS = {
    id: "echoes-duel-app",
    classes: ["echoes-sheet", "echoes-duel-app"],
    window: {
      title: "ECHOES.PhaseG.arenaTitle",
      resizable: true
    },
    position: {
      width: 1020,
      height: 720
    },
    actions: {
      startDuel: EchoesDuelApp.#onStartDuel,
      selectStance: EchoesDuelApp.#onSelectStance,
      selectBid: EchoesDuelApp.#onSelectBid,
      confirmChoice: EchoesDuelApp.#onConfirmChoice,
      changeAttackStyle: EchoesDuelApp.#onChangeAttackStyle,
      openDuelGuide: EchoesDuelApp.#onOpenDuelGuide,
      runTiebreaker: EchoesDuelApp.#onRunTiebreaker,
      decisiveNonLethal: EchoesDuelApp.#onDecisiveNonLethal,
      decisiveLethal: EchoesDuelApp.#onDecisiveLethal,
      gmResetLocks: EchoesDuelApp.#onGmResetLocks,
      gmAdjustPoints: EchoesDuelApp.#onGmAdjustPoints,
      gmToggleShowToAll: EchoesDuelApp.#onGmToggleShowToAll,
      gmTogglePublishChat: EchoesDuelApp.#onGmTogglePublishChat,
      gmCancelDuel: EchoesDuelApp.#onGmCancelDuel,
      gmNewDuel: EchoesDuelApp.#onGmNewDuel,
      exportHistory: EchoesDuelApp.#onExportHistory,
      dismissExchangePopup: EchoesDuelApp.#onDismissExchangePopup
    }
  };

  static PARTS = {
    body: {
      template: "systems/echoes/templates/dialogs/duel-arena.hbs",
      scrollable: [".echoes-duel-scroll"]
    }
  };

  #clearPopupTimer() {
    if (this.#popupTimer) {
      clearTimeout(this.#popupTimer);
      this.#popupTimer = null;
    }
  }

  #inspectExchangePopup(state) {
    const last = state?.lastResult;
    if (!state || !last) {
      this.#activePopupExchangeId = null;
      this.#clearPopupTimer();
      return;
    }
    const exId = last.exchangeId || `${state.id}:r${last.round}`;
    if (!hasSeenExchangePopup(exId)) {
      markExchangePopupSeen(exId);
      this.#activePopupExchangeId = exId;
      this.#clearPopupTimer();
      this.#popupTimer = setTimeout(() => {
        this.#popupTimer = null;
        if (this.#activePopupExchangeId === exId) {
          this.#activePopupExchangeId = null;
          if (this.rendered) this.render();
        }
      }, 6500);
    }
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    if (!this.#unsubscribe) {
      this.#unsubscribe = onDuelStateChange((nextState) => {
        this.#inspectExchangePopup(nextState);
        if (this.rendered) this.render();
      });
    }
  }

  async _onClose(options) {
    this.#clearPopupTimer();
    const state = getActiveDuelState();
    if (state?.showToAll && !game.user?.isGM) {
      markDuelBroadcastDismissed(state.id);
    }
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
      name: a.name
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
    const isSpectator = !isGM && !canControlA && !canControlB;

    // Verifica se há uma Troca recém-resolvida ainda não exibida em popup nesta sessão
    this.#inspectExchangePopup(state);

    const stanceLabels = {
      aggressive: game.i18n.localize("ECHOES.PhaseG.stances.aggressive"),
      defensive: game.i18n.localize("ECHOES.PhaseG.stances.defensive"),
      technical: game.i18n.localize("ECHOES.PhaseG.stances.technical")
    };

    const buildPips = (value, max, { milestones = [] } = {}) =>
      Array.from({ length: max }, (_, idx) => {
        const index = idx + 1;
        return {
          index,
          filled: idx < value,
          isMilestone3: milestones.includes(3) && index === 3,
          isMilestone5: milestones.includes(5) && index === 5
        };
      });

    const buildStanceOpts = (side) =>
      DUEL_STANCES.map((s) => ({
        value: s,
        label: stanceLabels[s],
        selected: this.#draft[side].stance === s
      }));

    const isV31 = state.rulesVersion !== "3.0";
    const lucidityA = resolveActorLucidity(liveA.actor);
    const lucidityB = resolveActorLucidity(liveB.actor);

    const buildBidOpts = (side) =>
      DUEL_BIDS.map((b) => ({
        value: b,
        label: game.i18n.localize(isV31 ? `ECHOES.PhaseG.v31Bids.${b}` : `ECHOES.PhaseG.bids.${b}`),
        selected: this.#draft[side].bid === b
      }));

    const isLegacy2d6Duel = isLegacy2d6DuelState(state);

    const historyView = (state.history ?? []).map((h) => {
      const exId = h.exchangeId || `${state.id}:r${h.round}`;
      const isLegacyEntry = h.resolutionEngine !== "2d10" && h.roll2d10A === undefined && h.roll2d6A !== undefined;
      const momGain = h.exchangeWinner === "A"
        ? h.momentumGainA
        : h.exchangeWinner === "B"
          ? h.momentumGainB
          : 0;
      const bonusTagsA = [];
      if (h.jokenpoBonusA) bonusTagsA.push(`+${h.jokenpoBonusA} ${game.i18n.localize("ECHOES.PhaseH.postureShort")}`);
      if (h.bidRollBonusA) bonusTagsA.push(`+${h.bidRollBonusA} ${game.i18n.localize("ECHOES.PhaseH.bidShort")}`);
      if (h.stageBonusA || h.advBonusA) bonusTagsA.push(`+${h.stageBonusA ?? h.advBonusA} ${game.i18n.localize("ECHOES.PhaseG.momentumLabel")}`);
      if (h.firstRoundPrioA) bonusTagsA.push(`+${h.firstRoundPrioA} ${game.i18n.localize("ECHOES.PhaseH.priorityShort")}`);
      if (h.isNaturalCritA) {
        bonusTagsA.push(isLegacyEntry ? `6,6 (+${h.critBonusA || 0})` : game.i18n.localize("ECHOES.V3.duelNatCritShort"));
      }
      if (h.isNaturalFumbleA) {
        bonusTagsA.push(isLegacyEntry ? "1,1" : game.i18n.localize("ECHOES.V3.duelNatFumbleShort"));
      }

      const bonusTagsB = [];
      if (h.jokenpoBonusB) bonusTagsB.push(`+${h.jokenpoBonusB} ${game.i18n.localize("ECHOES.PhaseH.postureShort")}`);
      if (h.bidRollBonusB) bonusTagsB.push(`+${h.bidRollBonusB} ${game.i18n.localize("ECHOES.PhaseH.bidShort")}`);
      if (h.stageBonusB || h.advBonusB) bonusTagsB.push(`+${h.stageBonusB ?? h.advBonusB} ${game.i18n.localize("ECHOES.PhaseG.momentumLabel")}`);
      if (h.firstRoundPrioB) bonusTagsB.push(`+${h.firstRoundPrioB} ${game.i18n.localize("ECHOES.PhaseH.priorityShort")}`);
      if (h.isNaturalCritB) {
        bonusTagsB.push(isLegacyEntry ? `6,6 (+${h.critBonusB || 0})` : game.i18n.localize("ECHOES.V3.duelNatCritShort"));
      }
      if (h.isNaturalFumbleB) {
        bonusTagsB.push(isLegacyEntry ? "1,1" : game.i18n.localize("ECHOES.V3.duelNatFumbleShort"));
      }

      const isDoubleCrit = h.outcome === "doubleCrit";
      const isDoubleFumble = h.outcome === "doubleFumble";
      const isBothGainMomentum = Boolean(
        h.bothGainMomentum || isDoubleCrit || (!h.exchangeWinner && h.momentumGainA > 0 && h.momentumGainB > 0)
      );

      return {
        ...h,
        exchangeId: exId,
        stanceALabel: stanceLabels[h.stanceA] ?? h.stanceA,
        stanceBLabel: stanceLabels[h.stanceB] ?? h.stanceB,
        bidALabel: game.i18n.localize(`ECHOES.PhaseG.bids.${h.bidA}`),
        bidBLabel: game.i18n.localize(`ECHOES.PhaseG.bids.${h.bidB}`),
        isWinnerA: h.exchangeWinner === "A",
        isWinnerB: h.exchangeWinner === "B",
        isTie: !h.exchangeWinner,
        isDoubleCrit,
        isDoubleFumble,
        isBothGainMomentum,
        decidedByCrit: Boolean(h.decidedByCrit),
        decidedByFumble: Boolean(h.decidedByFumble),
        momentumGain: momGain,
        bonusTagsA,
        bonusTagsB,
        winnerName: h.exchangeWinner === "A"
          ? liveNameA
          : h.exchangeWinner === "B"
            ? liveNameB
            : game.i18n.localize("ECHOES.PhaseG.tieShort"),
        narrativeSummary: buildExchangeNarrativeSummary(h, {
          nameA: liveNameA,
          nameB: liveNameB,
          stanceLabels
        })
      };
    });

    const lastResultView = historyView.length > 0 ? historyView[historyView.length - 1] : null;
    const exchangePopup =
      lastResultView && this.#activePopupExchangeId && lastResultView.exchangeId === this.#activePopupExchangeId
        ? {
            ...lastResultView,
            actorAName: liveNameA,
            actorBName: liveNameB,
            actorAImg: state.actorAImg,
            actorBImg: state.actorBImg,
            triggeredDecisive: Boolean(lastResultView.victoryReason)
          }
        : null;

    const statusLabel = game.i18n.localize(`ECHOES.PhaseG.statuses.${state.status}`);
    const winnerName = state.winnerSide === "A"
      ? liveNameA
      : state.winnerSide === "B"
        ? liveNameB
        : "";
    const victoryReasonLabel = state.victoryReason
      ? game.i18n.localize(`ECHOES.PhaseG.victoryReasons.${state.victoryReason}`)
      : "";

    const canExecuteDecisive = !isLegacy2d6Duel
      && state.status === "decisiveStrike"
      && !isSpectator
      && (isGM || (state.winnerSide === "A" && canControlA) || (state.winnerSide === "B" && canControlB));

    const momentumMax = Number(state.momentumMax) || RULES.duelMomentumMax;
    const tensionLimit = normalizeDuelTensionLimit(state.tensionLimit);
    const stageBonusA = getDuelMomentumStageBonus(state.momentumA);
    const stageBonusB = getDuelMomentumStageBonus(state.momentumB);

    return {
      hasDuel: true,
      isV31,
      lucidityA,
      lucidityB,
      isGM,
      isSpectator,
      isLegacy2d6Duel,
      showToAll: Boolean(state.showToAll),
      publishExchangeCards: state.publishExchangeCards !== false,
      state: liveState,
      momentumMax,
      tensionLimit,
      isShortTension: tensionLimit < RULES.duelTensionDefault,
      isNonDefaultTension: tensionLimit !== RULES.duelTensionDefault,
      isExperimentalTension: false,
      tiebreakerCount: Number(state.tiebreakerRound) || 0,
      tiebreakerHistory: state.tiebreakerHistory ?? [],
      stageBonusA,
      stageBonusB,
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
      canPickA: !isLegacy2d6Duel && state.status === "waiting" && canControlA && !state.lockedA,
      canPickB: !isLegacy2d6Duel && state.status === "waiting" && canControlB && !state.lockedB,
      canChangeStyleA: !isLegacy2d6Duel && state.status === "waiting" && canControlA && !state.lockedA && liveA.actor?.type !== "npc",
      canChangeStyleB: !isLegacy2d6Duel && state.status === "waiting" && canControlB && !state.lockedB && liveB.actor?.type !== "npc",
      momentumPipsA: buildPips(state.momentumA, momentumMax, { milestones: [3, 5] }),
      momentumPipsB: buildPips(state.momentumB, momentumMax, { milestones: [3, 5] }),
      tensionPipsA: buildPips(state.tensionA, tensionLimit),
      tensionPipsB: buildPips(state.tensionB, tensionLimit),
      stanceOptionsA: buildStanceOpts("A"),
      stanceOptionsB: buildStanceOpts("B"),
      bidOptionsA: buildBidOpts("A"),
      bidOptionsB: buildBidOpts("B"),
      historyView,
      lastResult: lastResultView,
      exchangePopup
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
    const showToAll = Boolean(el.querySelector('[name="duelShowToAll"]')?.checked);
    const publishEl = el.querySelector('[name="duelPublishChat"]');
    const publishExchangeCards = publishEl ? Boolean(publishEl.checked) : true;
    await startDuelSession({
      actorA,
      actorB,
      attributeA,
      skillA,
      attributeB,
      skillB,
      showToAll,
      publishExchangeCards
    });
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

    const mMax = Number(state.momentumMax) || RULES.duelMomentumMax;
    const tLim = Number(state.tensionLimit) || RULES.duelTensionDefault;
    const content = `
      <div class="echoes-dialog-form">
        <div class="echoes-form-grid echoes-cols-2">
          <label class="echoes-field">
            <span>Momentum ${foundry.utils.escapeHTML(state.actorAName)} (0–${mMax})</span>
            <input type="number" name="momentumA" value="${state.momentumA}" min="0" max="${mMax}" step="1" />
          </label>
          <label class="echoes-field">
            <span>Tensão ${foundry.utils.escapeHTML(state.actorAName)} (0–${tLim})</span>
            <input type="number" name="tensionA" value="${state.tensionA}" min="0" max="${tLim}" step="1" />
          </label>
          <label class="echoes-field">
            <span>Momentum ${foundry.utils.escapeHTML(state.actorBName)} (0–${mMax})</span>
            <input type="number" name="momentumB" value="${state.momentumB}" min="0" max="${mMax}" step="1" />
          </label>
          <label class="echoes-field">
            <span>Tensão ${foundry.utils.escapeHTML(state.actorBName)} (0–${tLim})</span>
            <input type="number" name="tensionB" value="${state.tensionB}" min="0" max="${tLim}" step="1" />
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

  static async #onGmToggleShowToAll() {
    if (!game.user?.isGM) return;
    const state = getActiveDuelState();
    if (!state) return;
    await gmSetDuelOptions({ showToAll: !state.showToAll });
  }

  static async #onGmTogglePublishChat() {
    if (!game.user?.isGM) return;
    const state = getActiveDuelState();
    if (!state) return;
    await gmSetDuelOptions({ publishExchangeCards: !(state.publishExchangeCards !== false) });
  }

  static #onDismissExchangePopup() {
    this.#clearPopupTimer();
    this.#activePopupExchangeId = null;
    if (this.rendered) this.render();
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

  static async #onChangeAttackStyle(event, target) {
    const side = target.dataset.side;
    if (side !== "A" && side !== "B") return;
    const state = getActiveDuelState();
    if (!state || state.status !== "waiting") return;
    if ((side === "A" && state.lockedA) || (side === "B" && state.lockedB)) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseG.errors.alreadyLocked"));
      return;
    }

    const authorized = await canUserControlDuelSide(game.user, state, side);
    if (!authorized) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseG.errors.unauthorized"));
      return;
    }

    const live = resolveLiveActorSync({
      actorId: side === "A" ? state.actorAId : state.actorBId,
      actorUuid: side === "A" ? state.actorAUuid : state.actorBUuid
    });
    const actor = live.actor;
    if (!actor || actor.type === "npc") return;

    const currentComp = side === "A" ? state.competencyA : state.competencyB;
    const currentAttr = ATTRIBUTE_IDS.includes(currentComp?.attributeId) ? currentComp.attributeId : "physical";
    const currentSkill = SKILL_IDS.includes(currentComp?.skillId) ? currentComp.skillId : "melee";

    const attrOptionsHtml = ATTRIBUTE_IDS.map((id) => {
      const label = game.i18n.localize(`ECHOES.Attributes.${id}.label`);
      const val = Number(actor.system?.attributes?.[id]) || 0;
      const selected = id === currentAttr ? "selected" : "";
      return `<option value="${id}" ${selected}>${foundry.utils.escapeHTML(label)} (${val})</option>`;
    }).join("");

    const sortedSkills = sortLocalizedEntries(
      SKILL_IDS.map((id) => ({
        value: id,
        label: game.i18n.localize(`ECHOES.Skills.${id}`)
      }))
    );
    const skillOptionsHtml = sortedSkills.map((opt) => {
      const val = Number(actor.system?.skills?.[opt.value]) || 0;
      const selected = opt.value === currentSkill ? "selected" : "";
      return `<option value="${opt.value}" ${selected}>${foundry.utils.escapeHTML(opt.label)} (${val})</option>`;
    }).join("");

    const initialComp = computeDuelCompetencyBonus(actor, { attributeId: currentAttr, skillId: currentSkill });
    const signedInit = initialComp.bonus >= 0 ? `+${initialComp.bonus}` : `${initialComp.bonus}`;
    const displayName = resolveLiveDisplayName({
      actor,
      token: live.token,
      fallback: side === "A" ? state.actorAName : state.actorBName
    });

    const content = `
      <div class="echoes-dialog-form" data-testid="duel-style-dialog">
        <div class="echoes-card">
          <strong>${foundry.utils.escapeHTML(displayName)}</strong>
          <div class="echoes-item-meta" data-duel-style-preview>
            ${foundry.utils.escapeHTML(initialComp.label)} · <strong>${signedInit}</strong>
          </div>
        </div>
        <div class="echoes-form-grid echoes-cols-2">
          <label class="echoes-field">
            <span>${game.i18n.localize("ECHOES.Items.attribute")}</span>
            <select name="attributeId" data-testid="duel-style-attr">${attrOptionsHtml}</select>
          </label>
          <label class="echoes-field">
            <span>${game.i18n.localize("ECHOES.Items.skill")}</span>
            <select name="skillId" data-testid="duel-style-skill">${skillOptionsHtml}</select>
          </label>
        </div>
      </div>
    `;

    const choice = await foundry.applications.api.DialogV2.wait({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: game.i18n.localize("ECHOES.PhaseG.changeAttackStyleTitle") },
      position: { width: 420 },
      content,
      rejectClose: false,
      render: (ev, dialog) => {
        const root = dialog?.element ?? dialog;
        if (!root?.querySelector) return;
        const attrEl = root.querySelector('[name="attributeId"]');
        const skillEl = root.querySelector('[name="skillId"]');
        const previewEl = root.querySelector("[data-duel-style-preview]");
        const updatePreview = () => {
          if (!previewEl) return;
          const comp = computeDuelCompetencyBonus(actor, {
            attributeId: attrEl?.value || currentAttr,
            skillId: skillEl?.value || currentSkill
          });
          const signed = comp.bonus >= 0 ? `+${comp.bonus}` : `${comp.bonus}`;
          previewEl.innerHTML = `${foundry.utils.escapeHTML(comp.label)} · <strong>${signed}</strong>`;
        };
        attrEl?.addEventListener("change", updatePreview);
        skillEl?.addEventListener("change", updatePreview);
      },
      buttons: [
        {
          action: "save",
          label: game.i18n.localize("ECHOES.PhaseG.changeAttackStyleConfirm"),
          icon: "fa-solid fa-check",
          default: true,
          callback: (ev, btn, dlg) => {
            const form = btn.form ?? dlg.element.querySelector("form");
            if (!form) return null;
            const fd = new FormData(form);
            return {
              attributeId: String(fd.get("attributeId") || currentAttr),
              skillId: String(fd.get("skillId") || currentSkill)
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

    if (!choice) return;

    const res = await submitDuelAttackStyleChange({
      side,
      attributeId: choice.attributeId,
      skillId: choice.skillId
    });
    if (!res?.ok) {
      ui.notifications.warn(
        game.i18n.localize(`ECHOES.PhaseG.errors.${res?.reason || "submitFailed"}`)
      );
    }
  }

  static async #onOpenDuelGuide() {
    const state = getActiveDuelState();
    const rawGuide = buildDuelQuickGuideData({
      tensionLimit: state?.tensionLimit ?? getConfiguredDuelTensionLimit(),
      momentumMax: state?.momentumMax ?? RULES.duelMomentumMax,
      rulesVersion: state?.rulesVersion ?? "3.1"
    });
    const guide = {
      ...rawGuide,
      bids: rawGuide.bids.map((b) => ({
        ...b,
        name: game.i18n.localize(`ECHOES.PhaseG.bidNames.${b.value}`)
      }))
    };

    const content = await foundry.applications.handlebars.renderTemplate(
      "systems/echoes/templates/dialogs/duel-guide.hbs",
      { guide }
    );

    await foundry.applications.api.DialogV2.wait({
      classes: ["echoes-sheet", "echoes-dialog", "echoes-duel-guide-dialog"],
      window: { title: game.i18n.localize("ECHOES.PhaseG.guideTitle") },
      position: { width: 470 },
      content,
      rejectClose: false,
      buttons: [
        {
          action: "close",
          label: game.i18n.localize("ECHOES.Common.close"),
          default: true,
          callback: () => true
        }
      ]
    });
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
