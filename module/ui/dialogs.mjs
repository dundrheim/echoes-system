import { rollTargetedStealth } from "../services/stealth.mjs";
import { describeDamageTags, restoreAffinityPills } from "./lucide-icons.mjs";
import { ATTRIBUTE_IDS, SKILL_IDS, RANGE_BANDS, RULES } from "../constants.mjs";
import {
  applyLucidityLoss,
  describeAffliction,
  expireMentalSceneConditions,
  isMentalHealthAuthority,
  MANUAL_COLLAPSE_QUERY_KEY,
  readMentalHealth,
  rollManualCollapseTest
} from "../services/mental-health.mjs";
import { ECHOES_CONFIG } from "../config.mjs";
import { normalizeLucidity, resolveActorLucidity, resolveTacticalAdvantageForRoll } from "../services/calculations.mjs";
import {
  isTacticalAnalysisAvailableThisTurn,
  performTacticalAnalysis
} from "../services/tactical-analysis.mjs";
import {
  collectActiveManifestationModifiers,
  evaluateExtraAttackAvailability,
  resolveActorExtraAttackCapability,
  resolveStackedModifiers,
  getActorHealthPenalty
} from "../services/modifiers.mjs";
import {
  buildCheckFormula,
  formatSigned,
  getConfiguredRecklessAttackBonus,
  rollCharacterCheck,
  rollNpcBonusCheck
} from "../services/rolls.mjs";
import { evaluateRange } from "../services/ranges.mjs";
import {
  getLiveAttackWeapon,
  getWeaponAttackModes,
  weaponDamageChoices,
  resolveSupernaturalAttackSource,
  resolveWeaponAttackMode
} from "../services/attack-modes.mjs";
import {
  doesAttackModeUseAmmo,
  evaluateWeaponAmmoForAttack,
  findCompatibleAmmoItems,
  getWeaponAmmoConfig,
  requestWeaponReload,
  resolveActorWeaponAmmoManifestations,
  resolveEffectiveReloadActionCost
} from "../services/ammunition.mjs";
import {
  buildCriticalDamageFormula,
  collectWeaponAttackManifestations,
  computeWeaponPreview,
  getEngagedFirearmPenalty,
  resolveFirearmSize,
  resolveTargetThresholds,
  resolveWeaponAttackManifestationModifiers,
  rollWeaponAttack,
  rollWeaponDamageManual
} from "../services/combat.mjs";
import { getCurrentMessageMode } from "../services/chat.mjs";
import {
  evaluateCombatMainActionAccess,
  findCombatantForActor,
  getActiveEchoesCombat,
  getCombatantResourceState,
  resolveCombatTacticalContextForAttack
} from "../services/tactics.mjs";
import {
  bindDialogRenameHooks,
  resolveLiveDisplayName,
  sortLocalizedEntries
} from "../services/rename-sync.mjs";

/** Ação compartilhada pelas fichas de PC e NPC. */
export async function configureLucidity() {
  const actor = this.document;
  if (!game.user?.isGM || !this.isEditable || actor.limited) return;

  const current = resolveActorLucidity(actor);
  const localize = (key) => game.i18n.localize(key);
  const configuration = await foundry.applications.api.DialogV2.prompt({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: localize("ECHOES.Lucidity.configure") },
    rejectClose: false,
    content: `
      <div class="echoes-dialog-form echoes-form-grid echoes-cols-2">
        <label class="echoes-field">
          <span>${localize("ECHOES.Lucidity.current")}</span>
          <input type="number" name="value" value="${current?.value ?? ""}" min="0" step="1" required />
        </label>
        <label class="echoes-field">
          <span>${localize("ECHOES.Lucidity.maximum")}</span>
          <input type="number" name="max" value="${current?.max ?? ""}" min="0" step="1" required />
        </label>
      </div>
    `,
    ok: {
      label: localize("ECHOES.Common.save"),
      callback: (event, button, dialog) => {
        const form = button.form ?? dialog.form;
        if (!form?.checkValidity()) return null;
        const data = new FormData(form);
        const configured = normalizeLucidity({ value: Number(data.get("value")), max: Number(data.get("max")) });
        if (!configured) ui.notifications.warn(localize("ECHOES.Lucidity.invalid"));
        return configured;
      }
    }
  });

  if (configuration && game.user?.isGM && this.isEditable && !actor.limited) {
    await actor.update({ system: { lucidity: configuration } });
    if ((current?.value ?? 0) > 0 && configuration.value === 0 && (actor.type !== "character" || configuration.max > 0)) {
      await promptZeroLucidityCollapse(actor);
    }
    return true;
  }
}

async function executeManualCollapseOrQuery(actor, mode) {
  if (!actor) return null;
  if (isMentalHealthAuthority()) {
    const res = await rollManualCollapseTest(actor, { mode });
    if (!res?.applied && res?.reason) {
      ui.notifications?.warn?.(game.i18n.localize(`ECHOES.Health.${res.reason}`));
    }
    return res;
  }
  const activeGM = game.users?.activeGM;
  if (!activeGM) {
    ui.notifications?.warn?.(game.i18n.localize("ECHOES.Health.gmOnly"));
    return null;
  }
  const qRes = await activeGM.query(MANUAL_COLLAPSE_QUERY_KEY, {
    actorUuid: actor.uuid,
    mode
  });
  if (!qRes?.ok && qRes?.reason) {
    ui.notifications?.warn?.(game.i18n.localize(`ECHOES.Health.${qRes.reason}`));
  }
  return qRes;
}

export async function promptZeroLucidityCollapse(actor) {
  if (!actor || !resolveActorLucidity(actor)) return null;
  const confirmed = await foundry.applications.api.DialogV2.confirm({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: game.i18n.localize("ECHOES.Health.zeroLucidityTitle") },
    content: `<p>${game.i18n.format("ECHOES.Health.zeroLucidityConfirm", {
      name: foundry.utils.escapeHTML(actor.name)
    })}</p>`,
    rejectClose: false
  });
  if (!confirmed) return null;
  return executeManualCollapseOrQuery(actor, "collapse");
}

export async function openManualAfflictionDialog() {
  const actor = this?.document ?? this;
  if (!actor || !this.isEditable || actor.limited) return null;
  if (!resolveActorLucidity(actor)) {
    ui.notifications?.warn?.(game.i18n.localize("ECHOES.Health.unconfigured"));
    return null;
  }

  const choice = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: game.i18n.localize("ECHOES.Health.manualRollTitle") },
    content: `<p>${game.i18n.format("ECHOES.Health.manualRollHint", {
      name: foundry.utils.escapeHTML(actor.name)
    })}</p>`,
    rejectClose: false,
    buttons: [
      {
        action: "collapse",
        label: game.i18n.localize("ECHOES.Health.manualCollapseBtn"),
        icon: "fa-solid fa-dice-d20",
        default: true,
        callback: () => "collapse"
      },
      {
        action: "affliction",
        label: game.i18n.localize("ECHOES.Health.manualAfflictionBtn"),
        icon: "fa-solid fa-skull",
        callback: () => "affliction"
      },
      {
        action: "cancel",
        label: game.i18n.localize("ECHOES.Common.cancel"),
        callback: () => null
      }
    ]
  });

  if (!choice) return null;
  return executeManualCollapseOrQuery(actor, choice);
}

export async function activateVirtueFromSheet() {
  if (!game.user?.isGM || !this.isEditable || this.document.limited) return null;
  return executeManualCollapseOrQuery(this.document, "virtue");
}

export function prepareMentalHealthContext(actor) {
  const mental = readMentalHealth(actor);
  return {
    affliction: describeAffliction(mental.affliction),
    virtue: mental.virtue,
    collapsed: mental.collapsed,
    hasConditions: mental.affliction != null || mental.virtue || mental.collapsed
  };
}

export async function applyLucidityLossFromSheet() {
  if (!this.isEditable || this.document.limited || !game.user?.isGM) return;
  if (!isMentalHealthAuthority()) {
    ui.notifications.warn(game.i18n.localize("ECHOES.Health.gmOnly"));
    return;
  }
  const amount = await foundry.applications.api.DialogV2.prompt({
    window: { title: game.i18n.localize("ECHOES.Health.applyLoss") },
    classes: ["echoes-sheet", "echoes-dialog"],
    content: `<label class="echoes-field"><span>${game.i18n.localize("ECHOES.Health.lossAmount")}</span><input type="number" name="loss" min="1" step="1" required></label>`,
    rejectClose: false,
    ok: {
      label: game.i18n.localize("ECHOES.Common.save"),
      callback: (event, button, dialog) => {
        const form = button.form ?? dialog.form;
        return form?.checkValidity() ? Number(new FormData(form).get("loss")) : null;
      }
    }
  });
  if (amount == null) return;
  const result = await applyLucidityLoss(this.document, { amount, eventId: foundry.utils.randomID() });
  if (!result.applied) ui.notifications.warn(game.i18n.localize(`ECHOES.Health.${result.reason}`));
}

export async function expireActorMentalScene() {
  if (!this.isEditable || this.document.limited || !game.user?.isGM) return;
  if (!isMentalHealthAuthority()) {
    ui.notifications.warn(game.i18n.localize("ECHOES.Health.gmOnly"));
    return;
  }
  await expireMentalSceneConditions(this.document);
}

function getDifficultyOptions(defaultDifficulty = RULES.defaultDifficulty) {
  return [
    ...ECHOES_CONFIG.difficulties.map((d) => ({
      value: String(d.value),
      label: `${d.value} — ${game.i18n.localize(d.label)}`,
      selected: Number(defaultDifficulty) === d.value
    })),
    {
      value: "custom",
      label: game.i18n.localize("ECHOES.Difficulties.custom"),
      selected: false
    },
    {
      value: "none",
      label: game.i18n.localize("ECHOES.Difficulties.none"),
      selected: defaultDifficulty === null
    }
  ];
}

function parseDifficultyFromForm(presetValue, customRaw) {
  if (presetValue === "none") return null;
  if (presetValue === "custom") {
    const parsed = Number(customRaw);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : RULES.defaultDifficulty;
  }
  const parsed = Number(presetValue);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : RULES.defaultDifficulty;
}

/**
 * Abre dialog v14 (DialogV2) para teste 2d10 de Personagem Jogador,
 * com prévia ao vivo da fórmula e inspeção de Manifestações aplicáveis.
 */
export async function openCharacterCheckDialog(
  actor,
  { attributeId = null, skillId = null, difficulty = RULES.defaultDifficulty } = {}
) {
  if (!actor || actor.type !== "character") return null;

  const initialAttr = attributeId ?? (skillId ? ECHOES_CONFIG.skills[skillId]?.defaultAttribute : "reflexes");
  const initialSkill = skillId ?? "";

  const attributeOptions = ATTRIBUTE_IDS.map((id) => ({
    value: id,
    label: `${game.i18n.localize(`ECHOES.Attributes.${id}.label`)} (${formatSigned(actor.system.attributes[id])})`,
    rawValue: Number(actor.system.attributes[id]) || 0,
    selected: id === initialAttr
  }));

  const skillOptions = sortLocalizedEntries(
    SKILL_IDS.map((id) => ({
      value: id,
      label: `${game.i18n.localize(`ECHOES.Skills.${id}`)} (${formatSigned(actor.system.skills[id])})`,
      rawValue: Number(actor.system.skills[id]) || 0,
      selected: id === initialSkill
    }))
  );

  const woundData = getActorHealthPenalty(actor, {
    attributeId: initialAttr || null, skillId: initialSkill || null, includeContextual: true
  });
  const items = Array.from(actor.items ?? []);
  const initialMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, {
      effectTypes: ["testBonus", "effectiveAttribute"],
      attributeId: initialAttr || null,
      skillId: initialSkill || null
    })
  );

  const tacticalAdvantageBonus = 0;
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/dialogs/roll-test.hbs",
    {
      isNpc: false,
      actorName: actor.name,
      attributeOptions,
      skillOptions,
      difficultyOptions: getDifficultyOptions(difficulty),
      customDifficulty: RULES.defaultDifficulty,
      hasConsequencePenalty: woundData.penalty < 0,
      consequencePenalty: woundData.penalty,
      consequenceAutoChecked: woundData.autoRecommended,
      consequenceSources: woundData.sources,
      hasTacticalAdvantage: tacticalAdvantageBonus > 0,
      tacticalAdvantageBonus,
      appliedModifiers: initialMods.applied,
      suppressedModifiers: initialMods.suppressed,
      initialPreview: buildCheckFormula([
        initialAttr ? Number(actor.system.attributes[initialAttr]) || 0 : 0,
        initialSkill ? Number(actor.system.skills[initialSkill]) || 0 : 0,
        initialMods.total,
        getActorHealthPenalty(actor, {
          attributeId: initialAttr || null, skillId: initialSkill || null, includeContextual: woundData.autoRecommended
        }).penalty
      ])
    }
  );

  const selectedObserver = () => {
    const targets = [...game.user.targets];
    return targets.length === 1 && targets[0].document?.actorId ? targets[0].document : null;
  };
  const formResult = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: {
      title: `${game.i18n.localize("ECHOES.Rolls.dialogTitle")} — ${actor.name}`
    },
    position: {
      width: 460
    },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog?.element ?? dialog;
      if (!root?.querySelector) return;
      const attrEl = root.querySelector('[name="attributeId"]');
      const skillEl = root.querySelector('[name="skillId"]');
      const diffEl = root.querySelector('[name="difficultyPreset"]');
      const customWrap = root.querySelector("[data-custom-difficulty-wrap]");
      const sitEl = root.querySelector('[name="situationalBonus"]');
      const woundEl = root.querySelector('[name="applyConsequencePenalty"]');
      const includeManEl = root.querySelector('[name="includeManifestations"]');
      const tacAdvEl = root.querySelector('[name="useTacticalAdvantage"]');
      const previewEl = root.querySelector("[data-roll-preview]");
      const totalModEl = root.querySelector("[data-roll-total-mod]");
      const modsListEl = root.querySelector("[data-manifestations-list]");

      const mode = root.querySelector('[name="stealthMode"]');
      const observer = root.querySelector("[data-observer]");
      let userToggledWound = false;
      woundEl?.addEventListener("change", () => {
        userToggledWound = true;
      });

      const updatePreview = () => {
        const stealth = skillEl.value === "stealth";
        mode.parentElement.hidden = !stealth;
        const targeted = stealth && mode.value === "target";
        const target = targeted ? selectedObserver() : null;
        observer.hidden = !targeted;
        observer.textContent = target?.name ?? game.i18n.localize("ECHOES.Stealth.single");
        root.querySelector("[data-difficulty]").hidden = targeted;
        root.querySelector('[name="customDifficulty"]').disabled = targeted;
        diffEl.disabled = targeted;
        attrEl.disabled = targeted;
        if (targeted) attrEl.value = "reflexes";
        const submit = root.querySelector('button[data-action="roll"]');
        if (submit) submit.disabled = targeted && !target;
        const curAttr = attrEl?.value || null;
        const curSkill = skillEl?.value || null;
        const attrVal = curAttr ? Number(actor.system.attributes[curAttr]) || 0 : 0;
        const skillVal = curSkill ? Number(actor.system.skills[curSkill]) || 0 : 0;
        const sitVal = Math.max(-20, Math.min(20, Math.trunc(Number(sitEl?.value) || 0)));

        const curWound = getActorHealthPenalty(actor, { attributeId: curAttr, skillId: curSkill });
        if (woundEl && !userToggledWound) {
          woundEl.checked = Boolean(curWound.autoRecommended);
        }
        const woundPen = getActorHealthPenalty(actor, {
          attributeId: curAttr, skillId: curSkill, includeContextual: Boolean(woundEl?.checked)
        }).penalty;
        const tacAdvApplied = tacAdvEl?.checked ? tacticalAdvantageBonus : 0;

        const useMan = includeManEl ? includeManEl.checked : true;
        const stacked = useMan
          ? resolveStackedModifiers(
              collectActiveManifestationModifiers(items, {
                effectTypes: ["testBonus", "effectiveAttribute"],
                attributeId: curAttr,
                skillId: curSkill
              })
            )
          : { total: 0, applied: [], suppressed: [] };

        if (customWrap && diffEl) {
          customWrap.hidden = targeted || diffEl.value !== "custom";
        }

        if (modsListEl) {
          modsListEl.replaceChildren();
          if (stacked.applied.length === 0) {
            const emptyNote = document.createElement("span");
            emptyNote.className = "echoes-muted-note";
            emptyNote.textContent = game.i18n.localize("ECHOES.Rolls.noActiveManifestations");
            modsListEl.append(emptyNote);
          } else {
            for (const m of stacked.applied) {
              const badge = document.createElement("span");
              badge.className = "echoes-badge";
              badge.textContent = `${m.label} (${formatSigned(m.value)})`;
              modsListEl.append(badge);
            }
          }
        }

        const totalBonus = attrVal + skillVal + stacked.total + woundPen + tacAdvApplied + sitVal;
        if (previewEl) {
          previewEl.textContent = buildCheckFormula([attrVal, skillVal, stacked.total, woundPen, tacAdvApplied, sitVal]);
        }
        if (totalModEl) {
          totalModEl.textContent = `${RULES.resolutionDice} ${formatSigned(totalBonus)}`;
        }
      };

      const targetHook = Hooks.on("targetToken", updatePreview);
      dialog.addEventListener("close", () => Hooks.off("targetToken", targetHook), { once: true });
      for (const el of [mode, attrEl, skillEl, diffEl, sitEl, woundEl, includeManEl, tacAdvEl]) {
        el?.addEventListener("change", updatePreview);
        el?.addEventListener("input", updatePreview);
      }
      updatePreview();

      bindDialogRenameHooks(dialog, ({ actor: changedActor, token: changedToken }) => {
        if (changedActor?.id !== actor.id && changedToken?.actorId !== actor.id) return;
        const liveName = resolveLiveDisplayName({ actor, token: actor.token });
        const titleEl = root.querySelector(".window-title");
        if (titleEl) {
          titleEl.textContent = `${game.i18n.localize("ECHOES.Rolls.dialogTitle")} — ${liveName}`;
        }
      });
    },
    buttons: [
      {
        action: "roll",
        label: game.i18n.localize("ECHOES.Rolls.rollButton"),
        icon: "fa-solid fa-dice",
        default: true,
        callback: (event, button, dialog) => {
          const form = button.form ?? dialog.element.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          const targeted = fd.get("skillId") === "stealth" && fd.get("stealthMode") === "target";
          const token = targeted ? selectedObserver() : null;
          if (targeted && !token) {
            ui.notifications.warn(game.i18n.localize("ECHOES.Stealth.single"));
            return null;
          }
          const rawSit = Number(fd.get("situationalBonus") ?? 0);
          return {
            tokenUuid: token?.uuid,
            attributeId: fd.get("attributeId") || null,
            skillId: fd.get("skillId") || null,
            difficulty: parseDifficultyFromForm(fd.get("difficultyPreset"), fd.get("customDifficulty")),
            situationalBonus: Number.isFinite(rawSit) ? Math.max(-20, Math.min(20, Math.trunc(rawSit))) : 0,
            applyConsequencePenalty: fd.get("applyConsequencePenalty") === "on",
            includeManifestations: fd.get("includeManifestations") === "on",
            useTacticalAdvantage: fd.get("useTacticalAdvantage") === "on",
            messageMode: getCurrentMessageMode()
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

  if (!formResult) return null;
  if (formResult.tokenUuid) return rollTargetedStealth(actor, formResult);
  return rollCharacterCheck(actor, formResult);
}

/**
 * Abre dialog v14 (DialogV2) para teste notável de NPC (`2d10 + bonusPronto + mods`).
 */
export async function openNpcCheckDialog(
  actor,
  { label = "", bonus = 0, difficulty = RULES.defaultDifficulty } = {}
) {
  if (!actor || actor.type !== "npc") return null;

  const flatBonus = Math.trunc(Number(bonus) || 0);
  const { penalty: healthPenalty } = getActorHealthPenalty(actor);
  const { penalty: contextualPenalty } = getActorHealthPenalty(actor, { includeContextual: true });
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/dialogs/roll-test.hbs",
    {
      isNpc: true,
      actorName: actor.name,
      npcCheckLabel: label || game.i18n.localize("ECHOES.Npc.bonusChecks"),
      npcFlatBonus: flatBonus,
      npcFlatBonusSigned: formatSigned(flatBonus),
      difficultyOptions: getDifficultyOptions(difficulty),
      customDifficulty: RULES.defaultDifficulty,
      initialPreview: buildCheckFormula([flatBonus, healthPenalty]),
      hasConsequencePenalty: contextualPenalty !== healthPenalty,
      consequencePenalty: contextualPenalty - healthPenalty
    }
  );

  const formResult = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: {
      title: `${label || game.i18n.localize("ECHOES.Npc.bonusChecks")} — ${actor.name}`
    },
    position: {
      width: 420
    },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog?.element ?? dialog;
      if (!root?.querySelector) return;
      const diffEl = root.querySelector('[name="difficultyPreset"]');
      const customWrap = root.querySelector("[data-custom-difficulty-wrap]");
      const sitEl = root.querySelector('[name="situationalBonus"]');
      const woundEl = root.querySelector('[name="applyConsequencePenalty"]');
      const previewEl = root.querySelector("[data-roll-preview]");
      const totalModEl = root.querySelector("[data-roll-total-mod]");

      const updatePreview = () => {
        const sitVal = Math.max(-20, Math.min(20, Math.trunc(Number(sitEl?.value) || 0)));
        const penalty = woundEl?.checked ? contextualPenalty : healthPenalty;
        if (customWrap && diffEl) {
          customWrap.hidden = diffEl.value !== "custom";
        }
        if (previewEl) {
          previewEl.textContent = buildCheckFormula([flatBonus, penalty, sitVal]);
        }
        if (totalModEl) {
          totalModEl.textContent = `${RULES.resolutionDice} ${formatSigned(flatBonus + penalty + sitVal)}`;
        }
      };

      for (const el of [diffEl, sitEl, woundEl]) {
        el?.addEventListener("change", updatePreview);
        el?.addEventListener("input", updatePreview);
      }
      updatePreview();

      bindDialogRenameHooks(dialog, ({ actor: changedActor, token: changedToken }) => {
        if (changedActor?.id !== actor.id && changedToken?.actorId !== actor.id) return;
        const liveName = resolveLiveDisplayName({ actor, token: actor.token });
        const titleEl = root.querySelector(".window-title");
        if (titleEl) {
          titleEl.textContent = `${label || game.i18n.localize("ECHOES.Npc.bonusChecks")} — ${liveName}`;
        }
      });
    },
    buttons: [
      {
        action: "roll",
        label: game.i18n.localize("ECHOES.Rolls.rollButton"),
        icon: "fa-solid fa-dice",
        default: true,
        callback: (event, button, dialog) => {
          const form = button.form ?? dialog.element.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          const rawSit = Number(fd.get("situationalBonus") ?? 0);
          return {
            label,
            bonus: flatBonus,
            applyConsequencePenalty: fd.get("applyConsequencePenalty") === "on",
            difficulty: parseDifficultyFromForm(fd.get("difficultyPreset"), fd.get("customDifficulty")),
            situationalBonus: Number.isFinite(rawSit) ? Math.max(-20, Math.min(20, Math.trunc(rawSit))) : 0,
            messageMode: getCurrentMessageMode()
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

  if (!formResult) return null;
  return rollNpcBonusCheck(actor, formResult);
}

function buildTargetOptions(attacker) {
  const targeted = Array.from(game.user?.targets ?? []);
  const targetedIds = new Set(targeted.map((t) => t.id));
  const options = [];
  const lookup = new Map();

  const pushToken = (token, isTargeted) => {
    const targetActor = token.actor;
    if (!targetActor) return;
    if (token.document?.id && lookup.has(token.document.id)) return;
    const key = token.document?.id ?? token.id;
    lookup.set(key, { actor: targetActor, token: token.document ?? token, isTargeted: Boolean(isTargeted) });
    const suffix = isTargeted ? ` [${game.i18n.localize("ECHOES.Combat.targetedTag")}]` : "";
    const displayName = resolveLiveDisplayName({ actor: targetActor, token: token.document ?? token });
    options.push({
      key,
      label: `${displayName}${suffix}`,
      selected: isTargeted && options.length === 0
    });
  };

  for (const token of targeted) {
    pushToken(token, true);
  }

  for (const token of canvas?.tokens?.placeables ?? []) {
    if (targetedIds.has(token.id)) continue;
    const isSelfToken = attacker.token
      ? token.id === attacker.token.id
      : (token.actor?.id === attacker.id && Boolean(token.document?.actorLink));
    if (isSelfToken) continue;
    pushToken(token, false);
  }

  return { options, lookup };
}

async function chooseWeaponAttackMode(weapon) {
  const modes = getWeaponAttackModes(weapon);
  if (!modes) {
    ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.invalid"));
    return null;
  }
  let selection = {};
  const labelChoices = (values, group) => values.map((value) => ({
    value,
    label: game.i18n.localize(`ECHOES.AttackModes.${group}.${value}`)
  }));

  if (modes.length > 1 || modes[0]?.optionalDamageTags.length || modes[0]?.optionalProperties.length) {
    const ammoCfg = getWeaponAmmoConfig(weapon);
    const content = await foundry.applications.handlebars.renderTemplate(
      "systems/echoes/templates/dialogs/attack-mode.hbs",
      {
        modes: modes.map((mode, index) => {
          const modeUsesAmmo = doesAttackModeUseAmmo(weapon, mode);
          const modeLabel = modeUsesAmmo && ammoCfg.current <= 0
            ? `${mode.label} (${game.i18n.localize("ECHOES.Ammo.emptyShort")})`
            : mode.label;
          return {
            id: mode.id,
            label: modeLabel,
            active: index === 0,
            intrinsic: [...labelChoices(mode.damageTags, "tags"), ...labelChoices(mode.properties, "properties")]
              .map(({ label }) => label).join(", "),
            optionalDamageTags: labelChoices(mode.optionalDamageTags, "tags"),
            optionalProperties: labelChoices(mode.optionalProperties, "properties")
          };
        })
      }
    );
    selection = await foundry.applications.api.DialogV2.wait({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: game.i18n.localize("ECHOES.AttackModes.choose") },
      content,
      rejectClose: false,
      render: (event, dialog) => {
        const root = dialog.element;
        const picker = root.querySelector('select[name="modeId"]');
        picker.addEventListener("change", () => {
          for (const group of root.querySelectorAll("[data-attack-mode]")) {
            const active = group.dataset.attackMode === picker.value;
            group.hidden = !active;
            group.disabled = !active;
          }
        });
      },
      buttons: [
        {
          action: "selectMode",
          label: game.i18n.localize("ECHOES.AttackModes.confirm"),
          default: true,
          callback: (event, button, dialog) => {
            const form = button.form ?? dialog.element.querySelector("form");
            if (!form) return null;
            const data = new FormData(form);
            return {
              modeId: data.get("modeId"),
              optionalDamageTags: data.getAll("optionalDamageTags"),
              optionalProperties: data.getAll("optionalProperties")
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
    if (!selection) return null;
  }

  const resolved = resolveWeaponAttackMode(weapon, selection);
  if (!resolved) {
    ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.invalid"));
    return null;
  }
  const snapshot = resolved.snapshot;
  return {
    weapon: resolved.weapon,
    snapshot,
    selection: { ...selection, modeId: snapshot?.id ?? null },
    modeLabel: snapshot?.label ?? null,
    modeTags: snapshot
      ? [...labelChoices(snapshot.damageTags, "tags"), ...labelChoices(snapshot.properties, "properties")]
        .map(({ label }) => label).join(", ")
      : ""
  };
}

/** Opens the attack dialog with the selected source mode and tactical preview. */
export async function openAttackDialog(
  actor,
  weapon,
  {
    preselectedTargetActor = null,
    defaultRange = null,
    defaultSituationalAttackBonus = 0,
    defaultSituationalDamageBonus = 0,
    attackContext = "mainAttack",
    refreshWeapon = () => getLiveAttackWeapon(actor, weapon)
  } = {}
) {
  if (!actor || !weapon) return null;

  const supAuth = resolveSupernaturalAttackSource(actor, weapon);
  if (!supAuth.authorized) {
    const errKey = supAuth.reason
      ? `ECHOES.SupernaturalAttack.errors.${supAuth.reason}`
      : "ECHOES.AttackModes.unavailable";
    ui?.notifications?.warn?.(game.i18n.localize(errKey));
    return null;
  }

  const attackWeapon = supAuth.weapon;
  const modes = getWeaponAttackModes(attackWeapon);
  if (!modes) {
    ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.invalid"));
    return null;
  }
  const choices = weaponDamageChoices(modes);
  const defaults = modes[0]?.damageTags.length ? modes[0].damageTags : choices.slice(0, 1);
  const damageGroups = choices.length ? [{
    labelKey: "ECHOES.AttackModes.damageTags",
    tags: describeDamageTags(choices).map(tag => ({ ...tag, selected: defaults.includes(tag.code) }))
  }] : [];
  const sys = attackWeapon.system;
  const preview = computeWeaponPreview(actor, attackWeapon);
  const contextualPenalty = getActorHealthPenalty(actor, {
    attributeId: actor.type === "npc" ? null : sys.attributeId,
    includeContextual: true
  }).penalty;
  const { options: targetOptions, lookup: targetLookup } = buildTargetOptions(actor);

  // Se houver alvo pré-selecionado (ex.: AoO ou Golpe Decisivo) fora do canvas, garante opção na lista
  if (preselectedTargetActor) {
    let matchedKey = null;
    for (const [key, val] of targetLookup.entries()) {
      if (val.actor?.id === preselectedTargetActor.id) {
        matchedKey = key;
        break;
      }
    }
    if (!matchedKey) {
      matchedKey = `actor:${preselectedTargetActor.id}`;
      targetLookup.set(matchedKey, { actor: preselectedTargetActor, token: null });
      targetOptions.unshift({
        key: matchedKey,
        label: preselectedTargetActor.name,
        selected: true
      });
    }
    for (const opt of targetOptions) {
      opt.selected = opt.key === matchedKey;
    }
  }

  const initialSelectedOpt = targetOptions.find((o) => o.selected) ?? null;
  const initialTargetActor = initialSelectedOpt ? targetLookup.get(initialSelectedOpt.key)?.actor ?? null : null;
  const initialTactical = resolveCombatTacticalContextForAttack(actor, initialTargetActor, {
    isMelee: ["unarmed", "melee"].includes(sys.category)
  });

  const effectiveRange = sys.range || "immediate";
  const initialRange = defaultRange || initialTactical.declaredRange || effectiveRange;
  const isMeleeWeapon = ["unarmed", "melee"].includes(sys.category);
  const firearmSize = resolveFirearmSize(attackWeapon);
  const firearmPenaltyIfEngaged = getEngagedFirearmPenalty(attackWeapon, { engaged: true });

  const rangeOptions = RANGE_BANDS.map((band) => ({
    value: band,
    label: game.i18n.localize(`ECHOES.Ranges.${band}`),
    selected: band === initialRange
  }));

  const attackerGuardHigh = actor.system?.guard?.high !== false;
  const recklessBonus = getConfiguredRecklessAttackBonus();
  const activeCombatForEa = getActiveEchoesCombat();
  const eaCombatant = activeCombatForEa?.started ? findCombatantForActor(activeCombatForEa, actor) : null;
  const eaInCombat = Boolean(activeCombatForEa?.started && eaCombatant);
  const eaIsOwnTurn = !eaInCombat || !activeCombatForEa.combatant || activeCombatForEa.combatant.id === eaCombatant.id;
  const extraAttackCap = resolveActorExtraAttackCapability(actor.items);
  const isNpcMonsterGm = Boolean(game.user.isGM && actor.type === "npc");
  const extraAttackEval = evaluateExtraAttackAvailability({
    capability: extraAttackCap,
    state: eaCombatant ? getCombatantResourceState(eaCombatant) : (actor.system?.combatResources ?? {}),
    context: attackContext,
    isMonsterGmOverride: false,
    inCombat: eaInCombat,
    isOwnTurn: eaIsOwnTurn
  });
  const showExtraAttackOption = Boolean(extraAttackCap.hasCapability || isNpcMonsterGm);
  const extraAttackStatusLabel = extraAttackEval.available
    ? ""
    : (extraAttackEval.reason
        ? game.i18n.localize(`ECHOES.V1.extraAttackReasons.${extraAttackEval.reason}`)
        : "");

  const attackManifestations = collectWeaponAttackManifestations(actor, attackWeapon).map((mod) => ({
    sourceId: mod.sourceId,
    label: mod.label,
    giftName: mod.giftName || "",
    value: mod.value,
    signedValue: formatSigned(mod.value),
    scope: mod.scope || "",
    gmAllowStack: Boolean(mod.gmAllowStack)
  }));

  const tacticalAdvantageBonus = 0;
  const ammoMods = resolveActorWeaponAmmoManifestations(actor, weapon);
  const ammoStatus = evaluateWeaponAmmoForAttack(weapon, {
    mode: null,
    attackContext,
    capBonus: ammoMods.capBonus
  });
  const mainActionAccess = attackContext === "mainAttack"
    ? evaluateCombatMainActionAccess(actor, { gmActionOverride: false })
    : null;
  const actionAccessBlocked = Boolean(mainActionAccess && !mainActionAccess.allowed);
  const actionBlockedReasonLabel = actionAccessBlocked && mainActionAccess?.reason
    ? game.i18n.localize(`ECHOES.PhaseF.errors.${mainActionAccess.reason}`)
    : "";
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/dialogs/attack.hbs",
    {
      weapon,
      damageGroups,
      ammoStatus,
      ammoOutOfCharge: Boolean(ammoStatus.usesAmmo && !ammoStatus.canAttack),
      ammoLoadedName: ammoStatus.loadedSnapshot?.name || "",
      actionAccessBlocked,
      actionBlockedReasonLabel,
      showGmActionOverride: Boolean(game.user.isGM && actionAccessBlocked),
      hasGmAuthorizedAction: Boolean(mainActionAccess?.resources?.gmAuthorizedAction),
      isGM: game.user.isGM,
      isNpcMonsterGm,
      isMeleeWeapon,
      firearmSize,
      firearmSizeLabel: firearmSize ? game.i18n.localize(`ECHOES.FirearmSizes.${firearmSize}`) : null,
      firearmPenaltyIfEngaged,
      canReckless: attackerGuardHigh,
      recklessBonus,
      showExtraAttackOption,
      canUseExtraAttack: extraAttackEval.available,
      extraAttackStatusLabel,
      extraAttackContextBlocked: extraAttackEval.reason === "blockedContext",
      hasTacticalAdvantage: tacticalAdvantageBonus > 0,
      tacticalAdvantageBonus,
      attackManifestations,
      targetOptions,
      rangeOptions,
      damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${sys.damageType}`),
      weaponRangeLabel: game.i18n.localize(`ECHOES.Ranges.${effectiveRange}`),
      initialAttackPreview: preview.attackFormula,
      hasConsequencePenalty: contextualPenalty !== preview.healthPenalty,
      consequencePenalty: contextualPenalty - preview.healthPenalty,
      damagePreview: preview.damagePreview,
      lethality: preview.lethality,
      effectiveLethality: preview.effectiveLethality
    }
  );

  const initialAttackerName = resolveLiveDisplayName({ actor, token: actor.token });
  const buildAttackTitle = () => {
    const liveName = resolveLiveDisplayName({ actor, token: actor.token });
    return `${game.i18n.localize("ECHOES.Combat.attackDialogTitle")} — ${weapon.name} (${liveName})`;
  };

  const formResult = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: {
      title: `${game.i18n.localize("ECHOES.Combat.attackDialogTitle")} — ${weapon.name} (${initialAttackerName})`
    },
    position: {
      width: 490
    },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog?.element ?? dialog;
      if (!root?.querySelector) return;

      const targetEl = root.querySelector('[name="targetKey"]');
      const rangeEl = root.querySelector('[name="targetRange"]');
      const gmOverrideEl = root.querySelector('[name="gmRangeOverride"]');
      const engagedEl = root.querySelector('[name="engaged"]');
      const recklessEl = root.querySelector('[name="recklessAttack"]');
      const extraAttackEl = root.querySelector('[name="extraAttack"]');
      const gmExtraOverrideEl = root.querySelector('[name="gmExtraAttackOverride"]');
      const armorAppEl = root.querySelector('[name="armorApplicable"]');
      const flankEl = root.querySelector('[name="flankBonus"]');
      const surpriseEl = root.querySelector('[name="surprise"]');
      const sitAtkEl = root.querySelector('[name="situationalAttackBonus"]');
      const woundEl = root.querySelector('[name="applyConsequencePenalty"]');
      const sitDmgEl = root.querySelector('[name="situationalDamageBonus"]');
      const tacAdvEl = root.querySelector('[name="useTacticalAdvantage"]');
      const manCheckEls = Array.from(root.querySelectorAll('input[name="attackManifestationIds"]'));
      const manStackNoteEl = root.querySelector("[data-attack-man-stack-note]");
      const warningWrap = root.querySelector("[data-range-warning]");
      const warningText = root.querySelector("[data-range-warning-text]");
      const atkPreviewEl = root.querySelector("[data-attack-preview]");
      const dmgPreviewEl = root.querySelector("[data-damage-preview]");
      const targetThrWrap = root.querySelector("[data-target-thresholds-preview]");
      const targetThrValue = root.querySelector("[data-target-thresholds-text]");

      restoreAffinityPills(root);
      const pills = Array.from(root.querySelectorAll('[name="attackDamageTag"]'));
      const attackButton = root.querySelector('button[data-action="attack"]');
      const updatePreview = () => {
        if (surpriseEl) surpriseEl.disabled = !targetLookup.get(targetEl?.value)?.actor;
        const damageTags = pills.filter(input => input.checked).map(input => input.value);
        const attackMode = choices.length ? resolveWeaponAttackMode(attackWeapon, { damageTags })?.snapshot : null;
        if (attackButton) attackButton.disabled = (choices.length > 0 && !attackMode)
          || (ammoStatus.usesAmmo && !ammoStatus.canAttack);
        const chosenRange = rangeEl?.value || effectiveRange;
        const gmOverride = Boolean(gmOverrideEl?.checked);
        const engaged = Boolean(engagedEl?.checked);
        const recklessAtkBonus = Boolean(recklessEl?.checked && !recklessEl?.disabled) ? recklessBonus : 0;
        const extraAtkChecked = Boolean(
          (extraAttackEl?.checked && !extraAttackEl?.disabled)
          || (gmExtraOverrideEl?.checked && !gmExtraOverrideEl?.disabled)
        );
        const extraAtkPenalty = extraAtkChecked ? -2 : 0;
        const armorApplicable = armorAppEl ? armorAppEl.checked : true;
        const rangeEval = evaluateRange(effectiveRange, chosenRange, { gmOverride });
        const engPen = getEngagedFirearmPenalty(attackWeapon, { engaged });
        const flank = isMeleeWeapon ? Math.trunc(Number(flankEl?.value) || 0) : 0;
        const sitAtk = Math.trunc(Number(sitAtkEl?.value) || 0);
        const sitDmg = Math.trunc(Number(sitDmgEl?.value) || 0);
        const tacAdvApplied = tacAdvEl?.checked ? tacticalAdvantageBonus : 0;
        const selectedManIds = manCheckEls.filter((el) => el.checked).map((el) => el.value);
        const resolvedManMods = resolveWeaponAttackManifestationModifiers(actor, attackWeapon, {
          selectedManifestationIds: selectedManIds
        });
        if (manStackNoteEl) {
          manStackNoteEl.hidden = resolvedManMods.suppressed.length === 0;
        }

        if (warningWrap && warningText) {
          if (rangeEval.requiresGmOverride) {
            warningWrap.hidden = false;
            warningText.textContent = game.i18n.localize("ECHOES.Combat.outOfRangeWarning");
          } else {
            warningWrap.hidden = true;
          }
        }

        if (atkPreviewEl) {
          if (!rangeEval.feasible) {
            atkPreviewEl.textContent = game.i18n.localize("ECHOES.Combat.infeasibleShort");
          } else {
            atkPreviewEl.textContent = buildCheckFormula([
              preview.attackBonus,
              woundEl?.checked ? contextualPenalty : preview.healthPenalty,
              rangeEval.penalty,
              engPen,
              extraAtkPenalty,
              flank,
              recklessAtkBonus,
              tacAdvApplied,
              resolvedManMods.total,
              sitAtk
            ]);
          }
        }

        if (dmgPreviewEl) {
          const totalFlat = preview.damageFlat + sitDmg;
          const dice = surpriseEl?.checked && !surpriseEl.disabled
            ? buildCriticalDamageFormula(preview.damageDice).effectiveFormula : preview.damageDice;
          dmgPreviewEl.textContent = totalFlat === 0
            ? dice
            : `${dice} ${totalFlat > 0 ? `+ ${totalFlat}` : `- ${Math.abs(totalFlat)}`}`;
        }

        // Prévia contextual de limiares válidos do alvo (somente se o usuário tem permissão)
        if (targetThrWrap && targetThrValue) {
          const targetEntry = targetLookup.get(targetEl?.value || "");
          const tgt = targetEntry?.actor ?? null;
          const canReveal = tgt && (game.user.isGM || tgt.testUserPermission(game.user, "OBSERVER"));
          if (canReveal) {
            const thr = resolveTargetThresholds(tgt, {
              damageType: sys.damageType,
              weaponCategory: sys.category,
              armorApplicable,
              useAffinityRules: true,
              attackMode
            });
            const armorNote = thr.armorBonus > 0
              ? ` (${game.i18n.localize("ECHOES.Header.armorShort")} +${thr.armorBonus})`
              : "";
            targetThrValue.textContent = `LR ${thr.lr} · ${game.i18n.localize("ECHOES.V2.debilitatingShort")} ${thr.debilitating}${armorNote}`;
            targetThrWrap.hidden = false;
          } else {
            targetThrWrap.hidden = true;
          }
        }
      };

      // Aplica pré-seleção tática explícita (Fase F: Engajamento/Flanco/Faixa do Combat ativo + overrides de chamada)
      if (engagedEl && initialTactical.engaged) {
        engagedEl.checked = true;
      }
      if (flankEl && isMeleeWeapon && initialTactical.flankBonus > 0) {
        flankEl.value = String(initialTactical.flankBonus);
      }
      if (sitAtkEl && defaultSituationalAttackBonus) {
        sitAtkEl.value = String(defaultSituationalAttackBonus);
      }
      if (sitDmgEl && defaultSituationalDamageBonus) {
        sitDmgEl.value = String(defaultSituationalDamageBonus);
      }

      targetEl?.addEventListener("change", () => {
        if (surpriseEl) surpriseEl.checked = false;
        const tgtEntry = targetLookup.get(targetEl.value || "");
        const tact = resolveCombatTacticalContextForAttack(actor, tgtEntry?.actor ?? null, {
          isMelee: isMeleeWeapon
        });
        if (engagedEl) engagedEl.checked = Boolean(tact.engaged);
        if (flankEl && isMeleeWeapon) flankEl.value = String(tact.flankBonus);
        if (rangeEl && tact.declaredRange) rangeEl.value = tact.declaredRange;
      });

      // Uma nova declaração exige elegibilidade própria.
      extraAttackEl?.addEventListener("change", () => {
        if (extraAttackEl.checked && surpriseEl?.checked) {
          surpriseEl.checked = false;
        }
      });

      for (const el of [targetEl, rangeEl, gmOverrideEl, engagedEl, recklessEl, extraAttackEl, gmExtraOverrideEl, armorAppEl, flankEl, surpriseEl, sitAtkEl, sitDmgEl, woundEl, tacAdvEl, ...manCheckEls, ...pills]) {
        el?.addEventListener("change", updatePreview);
        el?.addEventListener("input", updatePreview);
      }
      updatePreview();

      // H1.4: Atualiza título da janela e rótulos de alvos ao vivo quando Actor ou Token for renomeado
      // sem perder campos já preenchidos pelo usuário!
      bindDialogRenameHooks(dialog, () => {
        const titleEl = root.querySelector(".window-title");
        if (titleEl) {
          titleEl.textContent = buildAttackTitle();
        }
        if (targetEl) {
          for (const opt of targetEl.options) {
            if (!opt.value) continue;
            const entry = targetLookup.get(opt.value);
            if (!entry) continue;
            const suffix = entry.isTargeted ? ` [${game.i18n.localize("ECHOES.Combat.targetedTag")}]` : "";
            const liveName = resolveLiveDisplayName({ actor: entry.actor, token: entry.token });
            opt.textContent = `${liveName}${suffix}`;
          }
        }
        updatePreview();
      });
    },
    buttons: [
      {
        action: "attack",
        label: game.i18n.localize("ECHOES.Inventory.attack"),
        icon: "fa-solid fa-crosshairs",
        default: true,
        callback: (event, button, dialog) => {
          const form = button.form ?? dialog.element.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          const targetKey = fd.get("targetKey") || "";
          const resolved = targetLookup.get(targetKey) ?? null;
          const rawDefOverride = fd.get("defenseOverride");
          return {
            attackSelection: choices.length ? { damageTags: fd.getAll("attackDamageTag") } : null,
            targetActor: resolved?.actor ?? null,
            targetToken: resolved?.token ?? null,
            targetRange: fd.get("targetRange") || effectiveRange,
            gmRangeOverride: fd.get("gmRangeOverride") === "on",
            engaged: fd.get("engaged") === "on",
            recklessAttack: fd.get("recklessAttack") === "on",
            extraAttack: fd.get("extraAttack") === "on" || fd.get("gmExtraAttackOverride") === "on",
            gmExtraAttackOverride: fd.get("gmExtraAttackOverride") === "on",
            gmActionOverride: fd.get("gmActionOverride") === "on",
            attackContext,
            flankBonus: isMeleeWeapon ? Math.trunc(Number(fd.get("flankBonus") ?? 0)) : 0,
            surprise: fd.get("surprise") === "on",
            armorApplicable: fd.get("armorApplicable") === "on",
            defenseOverride: rawDefOverride !== null && rawDefOverride !== "" ? Number(rawDefOverride) : null,
            situationalAttackBonus: Math.trunc(Number(fd.get("situationalAttackBonus") ?? 0)),
            situationalDamageBonus: Math.trunc(Number(fd.get("situationalDamageBonus") ?? 0)),
            applyConsequencePenalty: fd.get("applyConsequencePenalty") === "on",
            selectedManifestationIds: fd.getAll("attackManifestationIds").map(String).filter(Boolean),
            useTacticalAdvantage: fd.get("useTacticalAdvantage") === "on",
            messageMode: getCurrentMessageMode()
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

  if (!formResult) return null;
  const liveWeapon = refreshWeapon();
  if (!liveWeapon) {
    ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.unavailable"));
    return null;
  }
  return rollWeaponAttack(actor, liveWeapon, formResult);
}

/**
 * Abre o diálogo de recarga da arma selecionando uma unidade de munição compatível no inventário.
 */
export async function openReloadWeaponDialog(actor, weapon, { quickWhenEmpty = false } = {}) {
  if (!actor || !weapon) return null;
  const ammoMods = resolveActorWeaponAmmoManifestations(actor, weapon);
  const cfg = getWeaponAmmoConfig(weapon, { capBonus: ammoMods.capBonus });
  if (!cfg.usesAmmo || cfg.effectiveMax <= 0) {
    ui.notifications.warn(game.i18n.localize("ECHOES.Ammo.errors.weaponUsesNoAmmo"));
    return null;
  }

  const compatible = findCompatibleAmmoItems(actor, weapon);
  const manifestedOptions = ammoMods.manifestedOptions ?? [];
  const expected = {
    current: weapon.system.ammo.current,
    loadedAt: cfg.loadedSnapshot?.loadedAt ?? null
  };
  const noAmmo = compatible.length === 0 && manifestedOptions.length === 0;
  if (noAmmo && !game.user.isGM) {
    ui.notifications.warn(game.i18n.localize("ECHOES.Ammo.errors.noCompatibleAmmo"));
    return null;
  }
  if (quickWhenEmpty && cfg.current === 0 && compatible.length === 1 && !manifestedOptions.length) {
    return requestWeaponReload(actor, weapon, { ammoItem: compatible[0], expected });
  }

  const activeCombat = getActiveEchoesCombat();
  const combatant = activeCombat ? findCombatantForActor(activeCombat, actor) : null;
  const combatResources = combatant ? getCombatantResourceState(combatant) : null;
  const effectiveActionCost = resolveEffectiveReloadActionCost(ammoMods, combatResources);
  const actionCostLabel = game.i18n.localize(`ECHOES.Ammo.actionCosts.${effectiveActionCost}`);
  const freeReloadUsedNotice = ammoMods.hasInstantReload && combatResources?.freeReloadUsed
    ? `<p class="echoes-creation-alerts">${game.i18n.localize("ECHOES.Ammo.freeReloadUsedNotice")}</p>`
    : "";

  const catLabel = cfg.category ? game.i18n.localize(`ECHOES.Ammo.categories.${cfg.category}`) : "";
  const escapeHtml = foundry.utils.escapeHTML;
  const gearOptionsHtml = compatible
    .map((item) => {
      const stKey = `ECHOES.Ammo.specialTypes.${item.system?.ammo?.specialType || "conventional"}`;
      const stLabel = game.i18n.has(stKey) ? game.i18n.localize(stKey) : "";
      const qty = Math.trunc(Number(item.system?.quantity ?? 0));
      return `<option value="gear:${escapeHtml(item.id)}">${escapeHtml(item.name)} (${stLabel} · ×${qty})</option>`;
    })
    .join("");
  const manifestedBadge = game.i18n.localize("ECHOES.Ammo.manifestedBadge");
  const manifestedOptionsHtml = manifestedOptions
    .map((opt) => {
      const stKey = `ECHOES.Ammo.specialTypes.${opt.snapshot?.specialType || "conventional"}`;
      const stLabel = game.i18n.has(stKey) ? game.i18n.localize(stKey) : "";
      return `<option value="manifest:${escapeHtml(opt.optionId)}">${escapeHtml(opt.name)} (${stLabel} · ${escapeHtml(manifestedBadge)})</option>`;
    })
    .join("");
  const optionsHtml = noAmmo
    ? `<option value="gm">${escapeHtml(game.i18n.localize("ECHOES.Ammo.gmReload"))}</option>`
    : `${manifestedOptionsHtml}${gearOptionsHtml}`;
  const discardNote = cfg.current > 0
    ? `<p class="echoes-creation-alerts">${game.i18n.format("ECHOES.Ammo.reloadDiscardNotice", { remaining: cfg.current })}</p>`
    : "";

  const chosenChoice = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: `${game.i18n.localize("ECHOES.Ammo.reloadTitle")} — ${weapon.name}` },
    rejectClose: false,
    content: `
      <div class="echoes-dialog-form">
        <p class="echoes-item-meta">${escapeHtml(catLabel)} · ${game.i18n.localize("ECHOES.Ammo.capLabel")}: <strong>${cfg.current}/${cfg.effectiveMax}</strong></p>
        <p class="echoes-item-meta">${game.i18n.localize("ECHOES.Ammo.reloadActionCostLabel")}: <strong>${escapeHtml(actionCostLabel)}</strong></p>
        ${freeReloadUsedNotice}
        ${discardNote}
        <label class="echoes-field">
          <span>${game.i18n.localize("ECHOES.Ammo.selectAmmo")}</span>
          <select name="ammoChoice" required>${optionsHtml}</select>
        </label>
      </div>
    `,
    buttons: [
      {
        action: "reload",
        label: game.i18n.localize("ECHOES.Ammo.reloadBtn"),
        icon: "fa-solid fa-rotate",
        default: true,
        callback: (event, button, dialog) => {
          const form = button.form ?? dialog.element.querySelector("form");
          return form ? new FormData(form).get("ammoChoice") : null;
        }
      },
      {
        action: "cancel",
        label: game.i18n.localize("ECHOES.Common.cancel"),
        callback: () => null
      }
    ]
  });

  if (!chosenChoice) return null;
  const choiceStr = String(chosenChoice);
  if (choiceStr === "gm" && game.user.isGM) {
    return requestWeaponReload(actor, weapon, { gmReload: true, expected });
  }
  if (choiceStr.startsWith("manifest:")) {
    const manifestedOptionId = choiceStr.slice("manifest:".length);
    return requestWeaponReload(actor, weapon, { manifestedOptionId, expected });
  }
  const ammoId = choiceStr.startsWith("gear:") ? choiceStr.slice("gear:".length) : choiceStr;
  const ammoItem = actor.items.get(ammoId);
  if (!ammoItem) return null;
  return requestWeaponReload(actor, weapon, { ammoItem, expected });
}

/**
 * Abre dialog rápido para rolagem de dano manual (v0.3.0: sem Atributo no dano).
 */
export async function openManualDamageDialog(actor, weapon) {
  if (!actor || !weapon) return null;

  const supAuth = resolveSupernaturalAttackSource(actor, weapon);
  if (!supAuth.authorized) {
    const errKey = supAuth.reason
      ? `ECHOES.SupernaturalAttack.errors.${supAuth.reason}`
      : "ECHOES.AttackModes.unavailable";
    ui?.notifications?.warn?.(game.i18n.localize(errKey));
    return null;
  }

  const mode = await chooseWeaponAttackMode(supAuth.weapon);
  if (!mode) return null;
  const preview = computeWeaponPreview(actor, mode.weapon);
  const content = `
    <div class="echoes-dialog-form">
      <div class="echoes-card">
        <strong>${foundry.utils.escapeHTML(weapon.name)}</strong>
        <div class="echoes-item-meta">${foundry.utils.escapeHTML(preview.damagePreview)}</div>
      </div>
      <div class="echoes-form-grid echoes-cols-2">
        <label class="echoes-field">
          <span>${game.i18n.localize("ECHOES.Rolls.shifts")}</span>
          <input type="number" name="shifts" value="0" min="0" max="20" step="1" />
        </label>
        <label class="echoes-field">
          <span>${game.i18n.localize("ECHOES.Combat.situationalDamage")}</span>
          <input type="number" name="situationalDamageBonus" value="0" min="-20" max="20" step="1" />
        </label>
      </div>
    </div>
  `;

  const result = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: {
      title: `${game.i18n.localize("ECHOES.Combat.manualDamageTitle")} — ${weapon.name} (${resolveLiveDisplayName({ actor, token: actor.token })})`
    },
    position: { width: 400 },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog?.element ?? dialog;
      bindDialogRenameHooks(dialog, ({ actor: changedActor, token: changedToken }) => {
        if (changedActor?.id !== actor.id && changedToken?.actorId !== actor.id) return;
        const titleEl = root?.querySelector?.(".window-title");
        if (titleEl) {
          titleEl.textContent = `${game.i18n.localize("ECHOES.Combat.manualDamageTitle")} — ${weapon.name} (${resolveLiveDisplayName({ actor, token: actor.token })})`;
        }
      });
    },
    buttons: [
      {
        action: "roll",
        label: game.i18n.localize("ECHOES.Combat.rollDamage"),
        icon: "fa-solid fa-burst",
        default: true,
        callback: (event, button, dialog) => {
          const form = button.form ?? dialog.element.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          return {
            shifts: Math.max(0, Math.trunc(Number(fd.get("shifts") ?? 0))),
            situationalDamageBonus: Math.trunc(Number(fd.get("situationalDamageBonus") ?? 0)),
            messageMode: getCurrentMessageMode()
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
  return rollWeaponDamageManual(actor, weapon, { ...result, attackSelection: mode.selection });
}

/**
 * Abre dialog v14 (DialogV2) para realizar Análise Tática (Echoes v3.0 M7).
 * Ação Livre · 1 PD · 1x por turno em combate (fora de combate requer GM).
 * Vantagem Tática nunca é incluída na fórmula da Análise Tática.
 */
export async function openTacticalAnalysisDialog(
  actor,
  { skillId = "investigation", difficulty = RULES.defaultDifficulty, mode = "free" } = {}
) {
  if (!actor || actor.type !== "character") return null;

  const defaultSkill = SKILL_IDS.includes(skillId) ? skillId : "investigation";
  const items = Array.from(actor.items ?? []);
  const intellectValue = Number(actor.system?.attributes?.intellect) || 0;

  const skillOptions = sortLocalizedEntries(
    SKILL_IDS.map((id) => ({
      id,
      label: game.i18n.localize(`ECHOES.Skills.${id}`),
      value: Number(actor.system?.skills?.[id]) || 0,
      selected: id === defaultSkill
    }))
  );

  // Beneficiários elegíveis: próprio analista + aliados PCs da cena / pasta
  const beneficiaryLookup = new Map();
  const selfUuid = String(actor.uuid || actor.id);
  beneficiaryLookup.set(selfUuid, actor);

  const allyEntries = [];
  const registerAlly = (candidate) => {
    if (!candidate || candidate.type !== "character") return;
    const key = String(candidate.uuid || candidate.id);
    if (!key || key === selfUuid || beneficiaryLookup.has(key)) return;
    beneficiaryLookup.set(key, candidate);
    allyEntries.push({
      uuid: key,
      label: resolveLiveDisplayName({ actor: candidate, token: candidate.token }),
      selected: false
    });
  };

  for (const tok of globalThis.canvas?.tokens?.placeables ?? []) {
    if (tok?.actor) registerAlly(tok.actor);
  }
  for (const act of globalThis.game?.actors?.contents ?? globalThis.game?.actors ?? []) {
    registerAlly(act);
  }

  const beneficiaryOptions = [
    {
      uuid: selfUuid,
      label: `${resolveLiveDisplayName({ actor, token: actor.token })} (${game.i18n.localize("ECHOES.TacticalAnalysis.selfLabel")})`,
      selected: true
    },
    ...sortLocalizedEntries(allyEntries)
  ];

  const woundData = getActorHealthPenalty(actor, {
    attributeId: "intellect", skillId: defaultSkill, includeContextual: true
  });

  const initialMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, {
      effectTypes: ["testBonus", "effectiveAttribute"],
      attributeId: "intellect",
      skillId: defaultSkill
    })
  );

  const pdCurrent = Math.max(0, Math.trunc(Number(actor.system?.determination?.value ?? 0)));
  const pdMax = Math.max(1, Math.trunc(Number(actor.system?.determination?.max ?? RULES.determinationMax)));
  const turnState = isTacticalAnalysisAvailableThisTurn({
    actor,
    combat: globalThis.game?.combat ?? null
  });

  const initialMode = mode === "action" ? "action" : "free";
  let statusWarning = "";
  if (initialMode === "free" && pdCurrent < RULES.tacticalAnalysisPdCost) {
    statusWarning = game.i18n.localize("ECHOES.TacticalAnalysis.errors.insufficientPd");
  } else if (turnState.inCombat && turnState.usedThisTurn) {
    statusWarning = game.i18n.localize("ECHOES.TacticalAnalysis.errors.alreadyUsedThisTurn");
  } else if (!turnState.inCombat && !game.user?.isGM) {
    statusWarning = game.i18n.localize("ECHOES.TacticalAnalysis.outOfCombatGmNotice");
  }

  const initialSkillVal = Number(actor.system?.skills?.[defaultSkill]) || 0;
  const initialWoundPen = getActorHealthPenalty(actor, {
    attributeId: "intellect", skillId: defaultSkill, includeContextual: woundData.autoRecommended
  }).penalty;
  const initialTotal = intellectValue + initialSkillVal + initialMods.total + initialWoundPen;

  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/dialogs/tactical-analysis.hbs",
    {
      actorName: resolveLiveDisplayName({ actor, token: actor.token }),
      intellectLabel: game.i18n.localize("ECHOES.Attributes.intellect.short"),
      intellectValue,
      pdCost: RULES.tacticalAnalysisPdCost,
      pdCurrent,
      pdMax,
      isActionMode: initialMode === "action",
      isFreeMode: initialMode !== "action",
      statusWarning,
      skillOptions,
      beneficiaryOptions,
      difficultyOptions: getDifficultyOptions(difficulty),
      customDifficulty: RULES.defaultDifficulty,
      hasConsequencePenalty: woundData.penalty < 0,
      consequencePenalty: woundData.penalty,
      consequenceAutoChecked: woundData.autoRecommended,
      appliedModifiers: initialMods.applied,
      initialPreview: buildCheckFormula([
        intellectValue,
        initialSkillVal,
        initialMods.total,
        initialWoundPen
      ]),
      initialTotalLabel: `${RULES.resolutionDice} ${formatSigned(initialTotal)}`
    }
  );

  const formResult = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: {
      title: `${game.i18n.localize("ECHOES.TacticalAnalysis.dialogTitle")} — ${resolveLiveDisplayName({ actor, token: actor.token })}`
    },
    position: { width: 470 },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog?.element ?? dialog;
      if (!root?.querySelector) return;

      const skillEl = root.querySelector('[name="skillId"]');
      const diffEl = root.querySelector('[name="difficultyPreset"]');
      const customWrap = root.querySelector("[data-custom-difficulty-wrap]");
      const sitEl = root.querySelector('[name="situationalBonus"]');
      const woundEl = root.querySelector('[name="applyConsequencePenalty"]');
      const includeManEl = root.querySelector('[name="includeManifestations"]');
      const previewEl = root.querySelector("[data-tactical-preview]");
      const totalModEl = root.querySelector("[data-tactical-total-mod]");
      const modsListEl = root.querySelector("[data-manifestations-list]");

      let userToggledWound = false;
      woundEl?.addEventListener("change", () => {
        userToggledWound = true;
      });

      const updatePreview = () => {
        const curSkill = skillEl?.value || defaultSkill;
        const skillVal = Number(actor.system?.skills?.[curSkill]) || 0;
        const sitVal = Math.max(-20, Math.min(20, Math.trunc(Number(sitEl?.value) || 0)));

        const curWound = getActorHealthPenalty(actor, { attributeId: "intellect", skillId: curSkill });
        if (woundEl && !userToggledWound) {
          woundEl.checked = Boolean(curWound.autoRecommended);
        }
        const woundPen = getActorHealthPenalty(actor, {
          attributeId: "intellect", skillId: curSkill, includeContextual: Boolean(woundEl?.checked)
        }).penalty;

        const useMan = includeManEl ? includeManEl.checked : true;
        const stacked = useMan
          ? resolveStackedModifiers(
              collectActiveManifestationModifiers(items, {
                effectTypes: ["testBonus", "effectiveAttribute"],
                attributeId: "intellect",
                skillId: curSkill
              })
            )
          : { total: 0, applied: [], suppressed: [] };

        if (customWrap && diffEl) {
          customWrap.hidden = diffEl.value !== "custom";
        }

        if (modsListEl) {
          modsListEl.replaceChildren();
          if (stacked.applied.length === 0) {
            const emptyNote = document.createElement("span");
            emptyNote.className = "echoes-muted-note";
            emptyNote.textContent = game.i18n.localize("ECHOES.Rolls.noActiveManifestations");
            modsListEl.append(emptyNote);
          } else {
            for (const m of stacked.applied) {
              const badge = document.createElement("span");
              badge.className = "echoes-badge";
              badge.textContent = `${m.label} (${formatSigned(m.value)})`;
              modsListEl.append(badge);
            }
          }
        }

        const totalBonus = intellectValue + skillVal + stacked.total + woundPen + sitVal;
        if (previewEl) {
          previewEl.textContent = buildCheckFormula([intellectValue, skillVal, stacked.total, woundPen, sitVal]);
        }
        if (totalModEl) {
          totalModEl.textContent = `${RULES.resolutionDice} ${formatSigned(totalBonus)}`;
        }
      };

      for (const el of [skillEl, diffEl, sitEl, woundEl, includeManEl]) {
        el?.addEventListener("change", updatePreview);
        el?.addEventListener("input", updatePreview);
      }
      updatePreview();

      bindDialogRenameHooks(dialog, ({ actor: changedActor, token: changedToken }) => {
        if (changedActor?.id !== actor.id && changedToken?.actorId !== actor.id) return;
        const titleEl = root.querySelector(".window-title");
        if (titleEl) {
          titleEl.textContent = `${game.i18n.localize("ECHOES.TacticalAnalysis.dialogTitle")} — ${resolveLiveDisplayName({ actor, token: actor.token })}`;
        }
      });
    },
    buttons: [
      {
        action: "analyze",
        label: game.i18n.localize("ECHOES.TacticalAnalysis.confirmButton"),
        icon: "fa-solid fa-crosshairs",
        default: true,
        callback: (event, button, dialog) => {
          const form = button.form ?? dialog.element.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          const rawSit = Number(fd.get("situationalBonus") ?? 0);
          const benKey = String(fd.get("beneficiaryActorUuid") || selfUuid);
          return {
            beneficiaryActor: beneficiaryLookup.get(benKey) ?? actor,
            mode: String(fd.get("mode") || initialMode),
            skillId: String(fd.get("skillId") || defaultSkill),
            difficulty: parseDifficultyFromForm(fd.get("difficultyPreset"), fd.get("customDifficulty")),
            situationalBonus: Number.isFinite(rawSit) ? Math.max(-20, Math.min(20, Math.trunc(rawSit))) : 0,
            applyConsequencePenalty: fd.get("applyConsequencePenalty") === "on",
            includeManifestations: fd.get("includeManifestations") === "on",
            messageMode: getCurrentMessageMode()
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

  if (!formResult) return null;
  return performTacticalAnalysis(actor, formResult);
}
