import { momentumView, exchangeView, finishView } from "../services/duel-lab/presentation.mjs";
import { beats } from "../services/duel-lab/engine.mjs";
import { ATTRIBUTE_IDS, SKILL_IDS, DUEL_LAB_POSTURES } from "../constants.mjs";
import { PRESETS, EXPERIMENT } from "../services/duel-lab/config.mjs";
import { buildDuelLabViewModel } from "../services/duel-lab/adapter.mjs";
import { labEnabled, duelLabSnapshot, startDuelLab, sendDuelLabAction, npcApproaches } from "../services/duel-lab/foundry-controller.mjs";
import { openDuelArena as openClassicDuelArena } from "./duel-app.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const labels = (ids, prefix = "", suffix = "") => Object.fromEntries(ids.map(id =>
  [id, prefix ? game.i18n.localize(`ECHOES.${prefix}.${id}${suffix}`) : id]));
let arena;

export function openDuelArena() {
  if (!labEnabled()) return openClassicDuelArena();
  arena ??= new EchoesDuelLabApp();
  return arena.render({ force: true });
}

export function refreshDuelLab(actorId) {
  if (!arena?.rendered) return;
  if (typeof actorId === "string" && !arena.actorIds.includes(actorId)) return;
  return labEnabled() ? arena.render() : arena.close();
}

export class EchoesDuelLabApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "echoes-duel-lab", classes: ["echoes-sheet", "echoes-duel-app", "echoes-duel-lab-app"],
    window: { title: "ECHOES.DuelLab.title", resizable: true }, position: { width: 850, height: 655 },
    actions: {
      setup: function () { this.#creating = !this.#creating; return this.render(); },
      classic: () => openClassicDuelArena(),
      start: EchoesDuelLabApp.#run, submitChoice: EchoesDuelLabApp.#run,
      concede: EchoesDuelLabApp.#run, interrupt: EchoesDuelLabApp.#run, recordOutcome: EchoesDuelLabApp.#run
    }
  };

  static PARTS = { body: { template: "systems/echoes/templates/dialogs/duel-lab-arena.hbs",
    scrollable: [".echoes-duel-scroll"] } };

  #creating = false;
  #draft = {};
  #revision;

  async _prepareContext() {
    const { envelope, viewer } = await duelLabSnapshot();
    const vm = buildDuelLabViewModel(envelope, viewer);
    this.actorIds = [envelope?.meta.actorAId, envelope?.meta.actorBId];
    const key = `${vm.duelId}:${vm.revision}`;
    if (key !== this.#revision) this.#draft = {};
    this.#revision = key;
    const active = vm.status === "active";
    if (active) this.#creating = false;
    if (viewer.isGM && (!envelope || this.#creating)) {
      vm.actors = Object.fromEntries(game.actors.filter(a => a.system.npc?.category !== "extra")
        .map(a => [a.id, a.name]).sort((a, b) => a[1].localeCompare(b[1])));
      vm.presets = Object.entries(PRESETS).map(([id, p]) => ({ id, ...p }));
      vm.policyOptions = Object.entries({
        progression: ["wide", "old", "fixed"], criticalBonus: ["allAutomatic", "successOnly"],
        postureMomentum: ["symmetric", "winnerOnly"], virtuePolicy: ["generalPlusOne", "duelOnlyPlusOne"],
        collapsePrecedence: ["victoryFirst", "collapseFirst"]
      }).map(([key, values]) => ({ key, label: game.i18n.localize(`ECHOES.DuelLab.${key}`),
        choices: labels(values, "DuelLab"), selected: EXPERIMENT[key] }));
      vm.setup = true;
      return vm;
    }
    if (!envelope) return vm;
    vm.active = active;
    vm.context = envelope.engineState.context;
    vm.final = active && vm.regularRounds >= vm.maxRounds;
    const state = envelope.engineState;
    Object.assign(vm, finishView(state));
    vm.track = momentumView(state);
    vm.round = active && !vm.final ? vm.regularRounds + 1 : vm.regularRounds;
    vm.resolving = vm.ready.A && vm.ready.B;
    vm.winnerOnly = state.config.postureMomentum === "winnerOnly";
    vm.attributes = labels(ATTRIBUTE_IDS, "Attributes", ".label");
    vm.skills = labels(SKILL_IDS, "Skills");
    vm.panels = ["A", "B"].map(side => {
      const actor = game.actors.get(envelope.meta[`actor${side}Id`]);
      const npc = actor?.type === "npc";
      const draft = this.#draft[side] ?? { attributeId: "physical", skillId: "melee" };
      const stances = DUEL_LAB_POSTURES.map((label, i) => ({
        label, beats: beats[label], effect: ["+1 avanço", "−1 avanço", "+1 rolagem"][i],
        icon: ["forward", "shield-halved", "crosshairs"][i], selected: label === (draft.posture ?? "Agressiva")
      }));
      const bets = [0, 1, 2].map(cost => ({ cost, bonus: 2 * cost, selected: cost === Number(draft.bet ?? 0) }));
      return { side, ...vm.fighters[side], npc, stances, bets, draft,
        img: actor?.img ?? "icons/svg/mystery-man.svg", champion: vm.winner === side, showLuc: vm.fighters[side].luc != null,
        checks: npc ? Object.fromEntries(npcApproaches(actor).map(c => [c.id, `${c.label} (${c.bonus})`])) : {},
        ready: vm.ready[side], control: active && viewer[`canControl${side}`],
      };
    });
    vm.exchanges = vm.history.filter(r => r.type === "exchange")
      .map((r, i) => exchangeView(state, r, i, game.i18n.translations.ECHOES.DuelLab.phrases)).reverse();
    return vm;
  }

  _onRender(context, options) {
    super._onRender(context, options);
    for (const panel of this.element.querySelectorAll("[data-side]")) {
      panel.addEventListener("change", () => {
        this.#draft[panel.dataset.side] = Object.fromEntries(Array.from(panel.querySelectorAll("select, input[type=number], input:checked"),
          field => [field.name.split("-")[0], field.value]));
      });
    }
    for (const select of this.element.querySelectorAll("[data-portrait]")) {
      select.addEventListener("change", () => {
        select.closest("label").querySelector("img").src = game.actors.get(select.value)?.img ?? "icons/svg/mystery-man.svg";
      });
    }
    const select = this.element.querySelector('[name="preset"]');
    select?.addEventListener("change", () => {
      const preset = PRESETS[select.value];
      if (!preset) return;
      for (const key of ["threshold", "maxRounds"]) this.element.querySelector(`[name="${key}"]`).value = preset[key];
    });
  }

  static async #run(event, target) {
    const action = target.dataset.action;
    const root = target.closest("[data-side]") ?? this.element;
    const field = name => root.querySelector(`[name="${name}"]`);
    const value = name => root.querySelector(`[name="${name}"]:checked`)?.value ?? field(name)?.value;
    target.disabled = true;
    try {
      if (action === "start") {
        const policies = { ...EXPERIMENT };
        for (const key of ["progression", "criticalBonus", "postureMomentum", "virtuePolicy", "collapsePrecedence"]) {
          policies[key] = value(key);
        }
        await startDuelLab({ actorA: game.actors.get(value("actorA")), actorB: game.actors.get(value("actorB")),
          presetId: value("preset"), policies, context: value("context"),
          overrides: { threshold: Number(value("threshold")), maxRounds: Number(value("maxRounds")) },
          showToAll: field("showToAll").checked, publishExchangeCards: field("publish").checked });
        return;
      }
      const { duelId, revision, winner } = this.element.querySelector("[data-duel-id]").dataset;
      const payload = { duelId, revision: Number(revision), side: root.dataset.side || winner };
      if (action === "submitChoice") Object.assign(payload, { posture: value("posture-" + payload.side), bet: Number(value("bet-" + payload.side)),
        attributeId: value("attributeId") ?? "", skillId: value("skillId") });
      if (action === "submitChoice" && value("npcBonus")) payload.npcBonus = Number(value("npcBonus"));
      if (action === "recordOutcome") payload.text = value("outcome");
      if (action === "concede" || action === "interrupt") {
        if (!await foundry.applications.api.DialogV2.confirm({ window: { title: target.textContent.trim() },
          content: game.i18n.localize("ECHOES.DuelLab.confirm") })) return;
      }
      await sendDuelLabAction(action, payload);
    } catch (error) {
      ui.notifications.warn(foundry.utils.escapeHTML(error.message));
    } finally {
      target.disabled = false;
    }
  }
}
