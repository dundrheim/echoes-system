import { RULES } from "../constants.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import { buildCheckFormula, evaluateCheckResult, formatSigned } from "./rolls.mjs";
import { bindDialogRenameHooks, resolveLiveDisplayName } from "./rename-sync.mjs";
import { spendDeterminationPoints } from "./determination.mjs";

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
 * - Medicina para estabilizar: 2d6 + Intelecto + Medicina (ou bônus pronto NPC) contra Dificuldade 13;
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
  difficulty = RULES.medicineStabilizeDifficulty
} = {}) {
  const check = evaluateCheckResult(total, difficulty);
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
  cost = RULES.determinationDeathSaveRerollCost
} = {}) {
  const pd = Math.trunc(Number(currentPd) || 0);
  const reqCost = Math.max(1, Math.trunc(Number(cost) || RULES.determinationDeathSaveRerollCost));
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

/* ============================================================================
 * Adapters Foundry VTT v14 (DialogV2 Death Save + Reroll 1 PD + Medicina)
 * ============================================================================ */

/**
 * Executa um Death Save 1d20 interativo com prévia ANTES de gravar marcas e opção de rerrolar com 1 PD.
 */
export async function runInteractiveDeathSave(actor) {
  if (!actor) return null;
  if (!game.user.isGM && !actor.isOwner) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.noPermissionTarget"));
    return null;
  }

  const saves = actor.system.deathSaves;
  if (saves.dead || saves.stabilized) {
    ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.deathSaveAlreadyFinished"));
    return null;
  }

  let roll = new foundry.dice.Roll("1d20");
  await roll.evaluate();
  let dieResult = roll.total;
  let rerolledWithPd = false;

  const isPc = actor.type === "character";
  const rerollCost = RULES.determinationDeathSaveRerollCost;
  let spendingLock = false;

  // Permite ao jogador/GM ver o resultado antes de confirmar e opcionalmente gastar 2 PD para rerrolar (máx. 1x)
  while (true) {
    const preview = applyDeathSaveOutcome(saves, dieResult);
    const outcomeLabel = game.i18n.localize(`ECHOES.PhaseD.deathSaveOutcomes.${preview.evaluation.outcome}`);
    const livePd = isPc ? (Number(actor.system.determination?.value) || 0) : 0;
    const rerollEligibility = evaluateDeathSaveRerollEligibility({
      isPc,
      currentPd: livePd,
      alreadyRerolled: rerolledWithPd,
      cost: rerollCost
    });
    const canRerollNow = rerollEligibility.allowed;

    const statusWarning = preview.next.dead
      ? `<p class="echoes-creation-alerts is-error"><strong>${game.i18n.localize("ECHOES.PhaseD.deathSaveFatalPreview")}</strong></p>`
      : preview.next.stabilized
        ? `<p class="echoes-creation-ok"><strong>${game.i18n.localize("ECHOES.PhaseD.deathSaveStabilizedPreview")}</strong></p>`
        : "";

    const pdInsufficientHint = isPc && !rerolledWithPd && !canRerollNow
      ? `<p class="echoes-muted-note" data-testid="death-save-pd-insufficient">${game.i18n.format("ECHOES.PhaseH.deathSavePdInsufficient", { cost: rerollCost, current: livePd })}</p>`
      : "";

    const content = `
      <div class="echoes-dialog-form" data-testid="death-save-confirm-dialog">
        <div class="echoes-card echoes-ds-preview-card">
          <div class="echoes-ds-die-big is-${preview.evaluation.outcome}" data-testid="death-save-die-value">${dieResult}</div>
          <div>
            <strong>${foundry.utils.escapeHTML(outcomeLabel)}</strong>
            <div class="echoes-item-meta">
              ${game.i18n.localize("ECHOES.PhaseD.successes")}: ${saves.successes} → <strong>${preview.next.successes}/3</strong> ·
              ${game.i18n.localize("ECHOES.PhaseD.failures")}: ${saves.failures} → <strong>${preview.next.failures}/3</strong>
            </div>
            ${rerolledWithPd ? `<span class="echoes-badge">${game.i18n.localize("ECHOES.PhaseD.rerolledWithPdTag")}</span>` : ""}
          </div>
        </div>
        ${statusWarning}
        ${pdInsufficientHint}
      </div>
    `;

    const buttons = [
      {
        action: "confirm",
        label: game.i18n.localize("ECHOES.PhaseD.confirmDeathSave"),
        icon: "fa-solid fa-check",
        default: true
      }
    ];

    if (canRerollNow) {
      buttons.push({
        action: "reroll",
        label: game.i18n.localize("ECHOES.PhaseD.rerollDeathSavePd"),
        icon: "fa-solid fa-rotate"
      });
    }

    buttons.push({
      action: "cancel",
      label: game.i18n.localize("ECHOES.Common.cancel")
    });

    const action = await foundry.applications.api.DialogV2.wait({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: `${game.i18n.localize("ECHOES.Header.deathSave")} — ${resolveLiveDisplayName({ actor, token: actor.token })}` },
      position: { width: 420 },
      content,
      rejectClose: false,
      buttons
    });

    if (!action || action === "cancel") {
      // Se já gastou 2 PD no reroll mas cancelou, não aplica marcas (mantém PD gasto já registrado)
      return null;
    }

    if (action === "reroll" && canRerollNow) {
      if (spendingLock || rerolledWithPd) continue;
      spendingLock = true;
      try {
        const freshPd = Number(actor.system.determination?.value) || 0;
        const spend = spendDeterminationPoints(freshPd, rerollCost);
        if (!spend.allowed) {
          ui.notifications.warn(
            game.i18n.format("ECHOES.PhaseH.deathSavePdInsufficient", { cost: rerollCost, current: freshPd })
          );
          continue;
        }
        await actor.update({ "system.determination.value": spend.next });
        rerolledWithPd = true;
        roll = new foundry.dice.Roll("1d20");
        await roll.evaluate();
        dieResult = roll.total;
      } finally {
        spendingLock = false;
      }
      continue;
    }

    // Confirmado: grava marcas e envia card no chat (salva snapshot `before` para reconciliação segura por Rerrolar GM)
    const deathSaveBeforeSnapshot = foundry.utils.deepClone(actor.system.deathSaves);
    await actor.update({ "system.deathSaves": preview.next });

    const cardHtml = await foundry.applications.handlebars.renderTemplate(
      "systems/echoes/templates/chat/death-save-card.hbs",
      {
        actorName: actor.name,
        actorImg: actor.img,
        dieResult,
        outcome: preview.evaluation.outcome,
        outcomeLabel,
        successes: preview.next.successes,
        failures: preview.next.failures,
        stabilized: preview.next.stabilized,
        dead: preview.next.dead,
        rerolledWithPd
      }
    );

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
            deathSaveBeforeSnapshot,
            dieResult,
            outcome: preview.evaluation.outcome,
            successes: preview.next.successes,
            failures: preview.next.failures,
            stabilized: preview.next.stabilized,
            dead: preview.next.dead,
            rerolledWithPd
          }
        }
      },
      getCurrentMessageMode()
    );

    return { roll, result: preview.next, message };
  }
}

/**
 * Abre diálogo de Medicina para estabilizar um ator Downed (2d6 + Intelecto + Medicina vs Dif. 13).
 */
export async function openMedicineStabilizeDialog(patientActor) {
  if (!patientActor) return null;

  const medics = Array.from(game.actors ?? []).filter(
    (a) => a.id !== patientActor.id && (game.user.isGM || a.isOwner)
  );
  const medicOptions = medics.map((m) => {
    const bonus = m.type === "character"
      ? (Number(m.system.attributes?.intellect) || 0) + (Number(m.system.skills?.medicine) || 0)
      : (Number(m.system.bonusChecks?.find((c) => /med/i.test(c.label))?.bonus) || 0);
    return {
      id: m.id,
      name: m.name,
      bonus,
      label: `${m.name} (${formatSigned(bonus)})`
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
        <code data-med-preview>2d6</code>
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

  const medicActor = result.medicId ? game.actors.get(result.medicId) : null;
  const kitPen = result.noEquipment ? -2 : 0;
  const formula = buildCheckFormula([result.flatBonus, result.situationalBonus, kitPen]);
  const roll = new foundry.dice.Roll(formula);
  await roll.evaluate();

  const evalRes = evaluateMedicineStabilize({ total: roll.total });
  if (evalRes.stabilized && (game.user.isGM || patientActor.isOwner)) {
    await patientActor.update({ "system.deathSaves.stabilized": true });
  }

  const faces = [];
  for (const die of roll.dice ?? []) {
    for (const r of die.results ?? []) {
      if (r.active !== false) faces.push(r.result);
    }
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
      shifts: evalRes.shifts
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
          patientActorId: patientActor.id,
          medicActorId: medicActor?.id ?? null,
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
    if (downed.active) {
      await actor.update({
        "system.downed": { active: false, lethal: false, reason: "" },
        "system.deathSaves": { successes: 0, failures: 0, stabilized: false, dead: false }
      });
    } else {
      await actor.update({
        "system.downed": { active: true, lethal: true, reason: "manual" }
      });
    }
  }
  return null;
}
