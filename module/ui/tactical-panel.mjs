import { RANGE_BANDS } from "../constants.mjs";
import { resolveLiveDisplayName } from "../services/rename-sync.mjs";
import {
  clearSceneTacticalAdvantages,
  getTacticalSceneState,
  hasBinaryTacticalAdvantage
} from "../services/tactical-analysis.mjs";
import {
  buildCombatantsLookup,
  calculateFlankBonus,
  calculateMovementAllowance,
  getActiveEchoesCombat,
  getCombatEngagements,
  getCombatRanges,
  getCombatantResourceState,
  getCombatantTeam,
  getEngagedOpponents,
  performCarefulDisengage,
  performCarelessDisengage,
  performOpportunityAttack,
  performSprintAction,
  resetTurnResources,
  resolveActorMainActionsTotal,
  setCombatAbstractRange,
  setCombatEngagement,
  updateCombatantResources
} from "../services/tactics.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

let activeTacticalPanelInstance = null;

/**
 * Painel Tático & Iniciativa Echoes (ApplicationV2 — Foundry VTT v14 — Fase F).
 * Controla economia de ações (A/M/R), Engajamento explícito, Flanco (+1/+2),
 * Corrida, Recuo Cuidadoso, Ataques de Oportunidade e 5 faixas abstratas.
 */
export class EchoesTacticalPanel extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "echoes-tactical-panel",
    classes: ["echoes-sheet", "echoes-tactical-panel"],
    window: {
      title: "ECHOES.PhaseF.panelTitle",
      resizable: true
    },
    position: {
      width: 780,
      height: 620
    },
    actions: {
      toggleCombatantResource: EchoesTacticalPanel.#onToggleResource,
      resetCombatantResources: EchoesTacticalPanel.#onResetResources,
      authorizeExtraordinaryAction: EchoesTacticalPanel.#onAuthorizeExtraordinaryAction,
      rollCombatantInitiative: EchoesTacticalPanel.#onRollInitiative,
      toggleEngagement: EchoesTacticalPanel.#onToggleEngagement,
      removeEngagement: EchoesTacticalPanel.#onRemoveEngagement,
      setRangeLabel: EchoesTacticalPanel.#onSetRangeLabel,
      doSprint: EchoesTacticalPanel.#onSprint,
      doCarefulDisengage: EchoesTacticalPanel.#onCarefulDisengage,
      doCarelessDisengage: EchoesTacticalPanel.#onCarelessDisengage,
      doOpportunityAttack: EchoesTacticalPanel.#onOpportunityAttack,
      clearAllEngagements: EchoesTacticalPanel.#onClearAllEngagements,
      clearSceneTacticalAdvantages: EchoesTacticalPanel.#onClearSceneTacticalAdvantages
    }
  };

  static PARTS = {
    body: {
      template: "systems/echoes/templates/dialogs/tactical-panel.hbs",
      scrollable: [".echoes-tactical-scroll"]
    }
  };

  async _prepareContext() {
    const combat = getActiveEchoesCombat();
    const isGM = Boolean(game.user?.isGM);

    if (!combat) {
      return {
        hasCombat: false,
        isGM,
        combatants: [],
        engagements: [],
        rangeEntries: [],
        rangeOptions: RANGE_BANDS.map((band) => ({
          value: band,
          label: game.i18n.localize(`ECHOES.Ranges.${band}`)
        }))
      };
    }

    const engagements = getCombatEngagements(combat);
    const ranges = getCombatRanges(combat);
    const lookup = buildCombatantsLookup(combat);
    const activeTurnId = combat.combatant?.id ?? null;
    const tacticalSceneId = getTacticalSceneState().sceneId;

    const combatants = Array.from(combat.combatants).map((c) => {
      const resources = getCombatantResourceState(c);
      const team = getCombatantTeam(c);
      const mobilityBonus = Number(c.actor?.system?.derived?.mobilityBonusBands) || 0;
      const normalMove = calculateMovementAllowance({ isSprint: false, mobilityBonusBands: mobilityBonus });
      const sprintMove = calculateMovementAllowance({ isSprint: true, mobilityBonusBands: mobilityBonus });
      const engagedWithIds = getEngagedOpponents(engagements, c.id);
      const engagedWithNames = engagedWithIds
        .map((oid) => {
          const other = combat.combatants.get(oid);
          return other
            ? resolveLiveDisplayName({ actor: other.actor, token: other.token, fallback: other.name })
            : null;
        })
        .filter(Boolean);

      // Calcula pressão de flanco sofrida por este combatente (por inimigos engajados nele)
      const attackersOnMe = engagedWithIds.filter((oid) => {
        const meta = lookup[oid];
        return meta && !meta.defeated && !meta.downed && meta.team !== team;
      });
      const incomingFlankBonus = attackersOnMe.length >= 3 ? 2 : attackersOnMe.length === 2 ? 1 : 0;

      const canControl = isGM || Boolean(c.actor?.isOwner);

      return {
        id: c.id,
        name: resolveLiveDisplayName({ actor: c.actor, token: c.token, fallback: c.name }),
        img: c.img || c.actor?.img || "systems/echoes/assets/placeholder-portrait.svg",
        initiative: c.initiative ?? "—",
        isActiveTurn: c.id === activeTurnId,
        team,
        teamLabel: game.i18n.localize(`ECHOES.PhaseF.teams.${team}`),
        resources,
        normalMoveBands: normalMove.totalBands,
        sprintMoveBands: sprintMove.totalBands,
        mobilityBonus,
        engagedWithIds,
        engagedWithNames,
        isEngaged: engagedWithIds.length > 0,
        hasBinaryVt: hasBinaryTacticalAdvantage(c.actor, tacticalSceneId),
        incomingFlankBonus,
        attackersOnMeCount: attackersOnMe.length,
        canControl
      };
    });

    const engagementRows = engagements
      .map((pair) => {
        const a = combat.combatants.get(pair.a);
        const b = combat.combatants.get(pair.b);
        if (!a || !b) return null;
        const flankAB = calculateFlankBonus({
          engagements,
          attackerId: a.id,
          targetId: b.id,
          combatantsById: lookup,
          isMelee: true
        });
        const flankBA = calculateFlankBonus({
          engagements,
          attackerId: b.id,
          targetId: a.id,
          combatantsById: lookup,
          isMelee: true
        });
        return {
          aId: a.id,
          aName: a.name,
          bId: b.id,
          bName: b.name,
          flankBonus: Math.max(flankAB.bonus, flankBA.bonus)
        };
      })
      .filter(Boolean);

    const rangeEntries = Object.entries(ranges)
      .map(([pairKey, band]) => {
        const [aId, bId] = pairKey.split("::");
        const a = combat.combatants.get(aId);
        const b = combat.combatants.get(bId);
        if (!a || !b) return null;
        return {
          aId,
          aName: a.name,
          bId,
          bName: b.name,
          band,
          bandLabel: game.i18n.localize(`ECHOES.Ranges.${band}`)
        };
      })
      .filter(Boolean);

    return {
      hasCombat: true,
      round: combat.round || 0,
      turn: (combat.turn ?? 0) + 1,
      isGM,
      tacticalSceneId,
      combatants,
      engagements: engagementRows,
      rangeEntries,
      rangeOptions: RANGE_BANDS.map((band) => ({
        value: band,
        label: game.i18n.localize(`ECHOES.Ranges.${band}`)
      }))
    };
  }

  static async #onToggleResource(event, target) {
    const combat = getActiveEchoesCombat();
    if (!combat) return;
    const combatant = combat.combatants.get(target.dataset.combatantId);
    const field = target.dataset.resource;
    if (!combatant || !["mainActionUsed", "movementUsed", "reactionUsed"].includes(field)) return;
    if (!game.user.isGM && !combatant.actor?.isOwner) return;

    const cur = getCombatantResourceState(combatant);
    const next = { ...cur };
    const isGM = Boolean(game.user?.isGM);
    if (field === "mainActionUsed") {
      if (isGM || !combat.started) {
        next.mainUsed = (cur.mainUsed + 1) % (cur.mainTotal + 1);
      } else {
        next.mainUsed = cur.mainUsed < cur.mainTotal ? cur.mainUsed + 1 : cur.mainUsed;
      }
      next.mainActionUsed = next.mainUsed >= cur.mainTotal;
    } else {
      if (!isGM && combat.started && cur[field]) return;
      next[field] = !cur[field];
    }
    await updateCombatantResources(combatant, next);
  }

  static async #onResetResources(event, target) {
    const combat = getActiveEchoesCombat();
    if (!combat || !game.user.isGM) return;
    const combatant = combat.combatants.get(target.dataset.combatantId);
    if (!combatant) return;
    const cur = getCombatantResourceState(combatant);
    const mainTotal = resolveActorMainActionsTotal(combatant.actor, cur.mainTotal);
    await updateCombatantResources(combatant, resetTurnResources({ ...cur, mainTotal, turnKey: cur.turnKey }));
  }

  static async #onAuthorizeExtraordinaryAction(event, target) {
    const combat = getActiveEchoesCombat();
    if (!combat || !game.user?.isGM) return;
    const combatant = combat.combatants.get(target.dataset.combatantId);
    if (!combatant) return;
    const cur = getCombatantResourceState(combatant);
    await updateCombatantResources(combatant, {
      ...cur,
      gmAuthorizedAction: !cur.gmAuthorizedAction
    });
  }

  static async #onRollInitiative(event, target) {
    const combat = getActiveEchoesCombat();
    if (!combat) return;
    const combatantId = target.dataset.combatantId;
    if (!combatantId) return;
    await combat.rollInitiative([combatantId]);
  }

  static async #onToggleEngagement() {
    const combat = getActiveEchoesCombat();
    if (!combat || !game.user.isGM) return;
    const aId = this.element.querySelector('[name="engageA"]')?.value;
    const bId = this.element.querySelector('[name="engageB"]')?.value;
    if (!aId || !bId || aId === bId) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseF.errors.selectTwoDifferent"));
      return;
    }
    await setCombatEngagement(combat, aId, bId, true);
  }

  static async #onRemoveEngagement(event, target) {
    const combat = getActiveEchoesCombat();
    if (!combat || !game.user.isGM) return;
    await setCombatEngagement(combat, target.dataset.aId, target.dataset.bId, false);
  }

  static async #onClearAllEngagements() {
    const combat = getActiveEchoesCombat();
    if (!combat || !game.user.isGM) return;
    await combat.setFlag("echoes", "engagements", []);
  }

  static async #onSetRangeLabel() {
    const combat = getActiveEchoesCombat();
    if (!combat || !game.user.isGM) return;
    const aId = this.element.querySelector('[name="rangeA"]')?.value;
    const bId = this.element.querySelector('[name="rangeB"]')?.value;
    const band = this.element.querySelector('[name="rangeBand"]')?.value;
    if (!aId || !bId || aId === bId) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseF.errors.selectTwoDifferent"));
      return;
    }
    await setCombatAbstractRange(combat, aId, bId, band || null);
  }

  static async #onSprint(event, target) {
    const combat = getActiveEchoesCombat();
    const combatant = combat?.combatants.get(target.dataset.combatantId);
    if (!combat || !combatant) return;
    await performSprintAction(combat, combatant);
  }

  static async #onCarefulDisengage(event, target) {
    const combat = getActiveEchoesCombat();
    const combatant = combat?.combatants.get(target.dataset.combatantId);
    if (!combat || !combatant) return;
    await performCarefulDisengage(combat, combatant);
  }

  static async #onCarelessDisengage(event, target) {
    const combat = getActiveEchoesCombat();
    const combatant = combat?.combatants.get(target.dataset.combatantId);
    if (!combat || !combatant) return;
    await performCarelessDisengage(combat, combatant);
  }

  static async #onOpportunityAttack() {
    const combat = getActiveEchoesCombat();
    if (!combat) return;
    const reactorId = this.element.querySelector('[name="aooReactor"]')?.value;
    const targetId = this.element.querySelector('[name="aooTarget"]')?.value;
    if (!reactorId || !targetId || reactorId === targetId) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseF.errors.selectTwoDifferent"));
      return;
    }
    const reactor = combat.combatants.get(reactorId);
    const target = combat.combatants.get(targetId);
    if (!reactor || !target) return;
    await performOpportunityAttack(combat, reactor, target, { openDialog: false });
  }

  static async #onClearSceneTacticalAdvantages() {
    if (!game.user?.isGM) return;
    const { clearedCount } = await clearSceneTacticalAdvantages();
    ui.notifications.info(
      game.i18n.format("ECHOES.TacticalAnalysis.sceneClearedNotice", { count: clearedCount })
    );
  }
}

export function openTacticalPanel() {
  if (!activeTacticalPanelInstance) {
    activeTacticalPanelInstance = new EchoesTacticalPanel();
  }
  activeTacticalPanelInstance.render({ force: true });
  return activeTacticalPanelInstance;
}

export function refreshTacticalPanelIfOpen() {
  if (activeTacticalPanelInstance?.rendered) {
    activeTacticalPanelInstance.render();
  }
}
