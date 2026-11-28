import { ATTRIBUTE_IDS, SKILL_IDS } from "../constants.mjs";
import { ECHOES_CONFIG } from "../config.mjs";
import {
  collectActiveManifestationModifiers,
  resolveStackedModifiers,
  getConsequencePenalty
} from "../services/modifiers.mjs";
import {
  buildCheckFormula,
  formatSigned,
  rollCharacterCheck,
  rollNpcBonusCheck
} from "../services/rolls.mjs";

function getRollModeOptions() {
  const current = game.settings.get("core", "rollMode");
  return Object.entries(CONFIG.Dice.rollModes).map(([value, entry]) => {
    const labelKey = typeof entry === "string" ? entry : (entry?.label ?? value);
    return {
      value,
      label: game.i18n.localize(labelKey),
      selected: value === current
    };
  });
}

function getDifficultyOptions(defaultDifficulty = 10) {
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
    return Number.isFinite(parsed) ? Math.trunc(parsed) : 10;
  }
  const parsed = Number(presetValue);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 10;
}

/**
 * Abre dialog v13 (DialogV2) para teste 2d6 de Personagem Jogador,
 * com prévia ao vivo da fórmula e inspeção de Manifestações aplicáveis.
 */
export async function openCharacterCheckDialog(
  actor,
  { attributeId = null, skillId = null, difficulty = 10 } = {}
) {
  if (!actor || actor.type !== "character") return null;

  // Se skill foi selecionada sem atributo explícito, sugere atributo padrão (livre para troca)
  const initialAttr = attributeId ?? (skillId ? ECHOES_CONFIG.skills[skillId]?.defaultAttribute : "reflexes");
  const initialSkill = skillId ?? "";

  const attributeOptions = ATTRIBUTE_IDS.map((id) => ({
    value: id,
    label: `${game.i18n.localize(`ECHOES.Attributes.${id}.label`)} (${formatSigned(actor.system.attributes[id])})`,
    rawValue: Number(actor.system.attributes[id]) || 0,
    selected: id === initialAttr
  }));

  const skillOptions = SKILL_IDS.map((id) => ({
    value: id,
    label: `${game.i18n.localize(`ECHOES.Skills.${id}`)} (${formatSigned(actor.system.skills[id])})`,
    rawValue: Number(actor.system.skills[id]) || 0,
    selected: id === initialSkill
  }));

  const woundData = getConsequencePenalty(actor.system.wounds, initialSkill || null);
  const items = Array.from(actor.items ?? []);
  const initialMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, {
      effectTypes: ["testBonus", "effectiveAttribute"],
      attributeId: initialAttr || null,
      skillId: initialSkill || null
    })
  );

  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/dialogs/roll-test.hbs",
    {
      isNpc: false,
      actorName: actor.name,
      attributeOptions,
      skillOptions,
      difficultyOptions: getDifficultyOptions(difficulty),
      customDifficulty: 10,
      rollModeOptions: getRollModeOptions(),
      hasConsequencePenalty: woundData.penalty < 0,
      consequencePenalty: woundData.penalty,
      consequenceAutoChecked: woundData.autoRecommended,
      consequenceSources: woundData.sources,
      appliedModifiers: initialMods.applied,
      suppressedModifiers: initialMods.suppressed,
      initialPreview: buildCheckFormula([
        initialAttr ? Number(actor.system.attributes[initialAttr]) || 0 : 0,
        initialSkill ? Number(actor.system.skills[initialSkill]) || 0 : 0,
        initialMods.total,
        woundData.autoRecommended ? woundData.penalty : 0
      ])
    }
  );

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
      const previewEl = root.querySelector("[data-roll-preview]");
      const totalModEl = root.querySelector("[data-roll-total-mod]");
      const modsListEl = root.querySelector("[data-manifestations-list]");

      const updatePreview = () => {
        const curAttr = attrEl?.value || null;
        const curSkill = skillEl?.value || null;
        const attrVal = curAttr ? Number(actor.system.attributes[curAttr]) || 0 : 0;
        const skillVal = curSkill ? Number(actor.system.skills[curSkill]) || 0 : 0;
        const sitVal = Math.max(-20, Math.min(20, Math.trunc(Number(sitEl?.value) || 0)));

        const curWound = getConsequencePenalty(actor.system.wounds, curSkill);
        const woundPen = woundEl?.checked ? curWound.penalty : 0;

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

        const totalBonus = attrVal + skillVal + stacked.total + woundPen + sitVal;
        if (previewEl) {
          previewEl.textContent = buildCheckFormula([attrVal, skillVal, stacked.total, woundPen, sitVal]);
        }
        if (totalModEl) {
          totalModEl.textContent = `2d6 ${formatSigned(totalBonus)}`;
        }
      };

      for (const el of [attrEl, skillEl, diffEl, sitEl, woundEl, includeManEl]) {
        el?.addEventListener("change", updatePreview);
        el?.addEventListener("input", updatePreview);
      }
      updatePreview();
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
            attributeId: fd.get("attributeId") || null,
            skillId: fd.get("skillId") || null,
            difficulty: parseDifficultyFromForm(fd.get("difficultyPreset"), fd.get("customDifficulty")),
            situationalBonus: Number.isFinite(rawSit) ? Math.max(-20, Math.min(20, Math.trunc(rawSit))) : 0,
            applyConsequencePenalty: fd.get("applyConsequencePenalty") === "on",
            includeManifestations: fd.get("includeManifestations") === "on",
            rollMode: fd.get("rollMode") || game.settings.get("core", "rollMode")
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
  return rollCharacterCheck(actor, formResult);
}

/**
 * Abre dialog v13 (DialogV2) para teste notável de NPC (`2d6 + bonusPronto + mods`).
 */
export async function openNpcCheckDialog(
  actor,
  { label = "", bonus = 0, difficulty = 10 } = {}
) {
  if (!actor || actor.type !== "npc") return null;

  const flatBonus = Math.trunc(Number(bonus) || 0);
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/dialogs/roll-test.hbs",
    {
      isNpc: true,
      actorName: actor.name,
      npcCheckLabel: label || game.i18n.localize("ECHOES.Npc.bonusChecks"),
      npcFlatBonus: flatBonus,
      npcFlatBonusSigned: formatSigned(flatBonus),
      difficultyOptions: getDifficultyOptions(difficulty),
      customDifficulty: 10,
      rollModeOptions: getRollModeOptions(),
      initialPreview: buildCheckFormula([flatBonus])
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
      const previewEl = root.querySelector("[data-roll-preview]");
      const totalModEl = root.querySelector("[data-roll-total-mod]");

      const updatePreview = () => {
        const sitVal = Math.max(-20, Math.min(20, Math.trunc(Number(sitEl?.value) || 0)));
        if (customWrap && diffEl) {
          customWrap.hidden = diffEl.value !== "custom";
        }
        if (previewEl) {
          previewEl.textContent = buildCheckFormula([flatBonus, sitVal]);
        }
        if (totalModEl) {
          totalModEl.textContent = `2d6 ${formatSigned(flatBonus + sitVal)}`;
        }
      };

      for (const el of [diffEl, sitEl]) {
        el?.addEventListener("change", updatePreview);
        el?.addEventListener("input", updatePreview);
      }
      updatePreview();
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
            difficulty: parseDifficultyFromForm(fd.get("difficultyPreset"), fd.get("customDifficulty")),
            situationalBonus: Number.isFinite(rawSit) ? Math.max(-20, Math.min(20, Math.trunc(rawSit))) : 0,
            rollMode: fd.get("rollMode") || game.settings.get("core", "rollMode")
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
