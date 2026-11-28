import { CONSEQUENCE_SLOTS, CONSEQUENCE_DEGREES, RULES } from "../constants.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import { bindDialogRenameHooks, resolveLiveDisplayName } from "./rename-sync.mjs";

/**
 * Serviços puros e adapters Foundry VTT v14 da Fase D:
 * - Agravamento em cadeia determinístico nos 3 slots compartilhados (Leve / Moderada / Severa).
 * - Resultado Crítico v0.3 -> Downed imediato + pendência de ferimento permanente.
 * - Mitigação por 2 PD (reduz 1 grau ANTES da aplicação).
 * - Recuperação narrativa controlada pelo Mestre (preservando descrições arquivadas).
 * - Idempotência por `attackId` / mensagem de chat.
 */

const SEVERITY_MITIGATION_MAP = Object.freeze({
  critical: "severe",
  severe: "moderate",
  moderate: "light",
  light: null
});

/**
 * Reduz em 1 grau uma consequência iminente via gasto de 2 PD (SPEC §14 e v0.3 §1.7).
 */
export function mitigateSeverityByOneStep(severity) {
  if (!severity || !(severity in SEVERITY_MITIGATION_MAP)) return null;
  return SEVERITY_MITIGATION_MAP[severity];
}

function normalizeSlot(raw) {
  return {
    id: raw?.id ?? "",
    occupied: Boolean(raw?.occupied),
    kind: raw?.kind === "mental" ? "mental" : "physical",
    label: String(raw?.label ?? ""),
    description: String(raw?.description ?? ""),
    archivedDescription: String(raw?.archivedDescription ?? ""),
    source: String(raw?.source ?? ""),
    appliesTo: Array.isArray(raw?.appliesTo) ? [...raw.appliesTo] : [],
    createdAt: String(raw?.createdAt ?? ""),
    notes: String(raw?.notes ?? "")
  };
}

function createEmptySlot(previousSlot = null) {
  const archived = previousSlot?.description?.trim()
    ? previousSlot.description
    : (previousSlot?.archivedDescription ?? "");
  return {
    id: "",
    occupied: false,
    kind: "physical",
    label: "",
    description: "",
    archivedDescription: archived,
    source: "",
    appliesTo: [],
    createdAt: "",
    notes: ""
  };
}

function createOccupiedSlot(newConsequence = {}, previousSlot = null) {
  // Regra v0.3 §9.3: consequência nova NÃO herda a descrição arquivada de um ferimento curado;
  // preserva histórico antigo em archivedDescription e inicia descrição própria do novo ferimento.
  const archived = previousSlot?.archivedDescription
    || (previousSlot && !previousSlot.occupied && previousSlot.description?.trim() ? previousSlot.description : "");
  return {
    id: newConsequence.id || `wnd_${Date.now().toString(36)}`,
    occupied: true,
    kind: newConsequence.kind === "mental" ? "mental" : "physical",
    label: String(newConsequence.label ?? ""),
    description: String(newConsequence.description ?? ""),
    archivedDescription: archived,
    source: String(newConsequence.source ?? ""),
    appliesTo: Array.isArray(newConsequence.appliesTo) ? [...newConsequence.appliesTo] : [],
    createdAt: newConsequence.createdAt || new Date().toISOString(),
    notes: String(newConsequence.notes ?? "")
  };
}

/**
 * Algoritmo determinístico puro de aplicação e agravamento em cadeia (SPEC §12 + v0.3 §1.7):
 *
 * - Exatamente 3 slots compartilhados: `light`, `moderate`, `severe`.
 * - Se o slot alvo está livre: ocupa o slot com a nova consequência.
 * - Se o slot alvo está ocupado: promove a consequência existente para o slot acima
 *   (em cadeia de cima para baixo, levando junto `kind`, `description`, `source`, `id`)
 *   e LIBERA o slot original — sem criar ferimento separado no mesmo ataque.
 * - Se não há espaço acima de `severe` (overflow): retorna `downed: true, reason: "overflow"`
 *   SEM mutar parcialmente os slots!
 * - Se após aplicar/agravar os 3 slots ficarem ocupados: `downed: true, reason: "allSlots"`.
 * - Se `severity === "critical"` (v0.3): Downed imediato (`reason: "critical"`), preenche
 *   `severe` apenas se vazia (preserva se já ocupada) e registra pendência de ferimento permanente.
 * - Nunca muta o objeto de entrada.
 */
export function applyConsequencePlan({
  wounds = {},
  downed = {},
  criticalInjuriesPending = [],
  determination = null,
  severity,
  newConsequence = {},
  lethal = true,
  damage = 0,
  attackId = "",
  mitigateWithPd = false,
  isExtraNpc = false,
  extraResistance = "moderate"
} = {}) {
  const initialSlots = {
    light: normalizeSlot(wounds.light),
    moderate: normalizeSlot(wounds.moderate),
    severe: normalizeSlot(wounds.severe)
  };
  const initialDowned = {
    active: Boolean(downed?.active),
    lethal: Boolean(downed?.lethal),
    reason: String(downed?.reason ?? "")
  };
  const nextPending = Array.isArray(criticalInjuriesPending)
    ? criticalInjuriesPending.map((p) => ({ ...p }))
    : [];

  let nextPd = determination ? Number(determination.value ?? 0) : null;
  let pdSpent = 0;
  let effectiveSeverity = severity;

  if (!effectiveSeverity || !CONSEQUENCE_DEGREES.includes(effectiveSeverity)) {
    return {
      changed: false,
      originalSeverity: severity ?? null,
      effectiveSeverity: null,
      mitigated: false,
      pdSpent: 0,
      nextPd,
      slots: initialSlots,
      downed: initialDowned,
      criticalInjuriesPending: nextPending,
      escalations: [],
      freedSlots: [],
      placedSlot: null,
      triggeredDowned: false,
      downedReason: null,
      extraIncapacitated: false
    };
  }

  // Mitigação opcional por 2 PD ANTES de alterar qualquer slot
  let mitigated = false;
  if (mitigateWithPd) {
    if (nextPd === null || nextPd < RULES.determinationMitigateCost) {
      throw new RangeError(
        `PD insuficiente para mitigar consequência (necessário ${RULES.determinationMitigateCost} PD).`
      );
    }
    effectiveSeverity = mitigateSeverityByOneStep(effectiveSeverity);
    nextPd -= RULES.determinationMitigateCost;
    pdSpent = RULES.determinationMitigateCost;
    mitigated = true;

    // Leve mitigada com 2 PD -> nenhuma consequência!
    if (effectiveSeverity === null) {
      return {
        changed: true,
        originalSeverity: severity,
        effectiveSeverity: null,
        mitigated: true,
        pdSpent,
        nextPd,
        slots: initialSlots,
        downed: initialDowned,
        criticalInjuriesPending: nextPending,
        escalations: [],
        freedSlots: [],
        placedSlot: null,
        triggeredDowned: false,
        downedReason: null,
        extraIncapacitated: false
      };
    }
  }

  // Regra de Figurante NPC (sem trilha de 3 slots)
  if (isExtraNpc) {
    const resIdx = CONSEQUENCE_SLOTS.indexOf(extraResistance);
    const sevIdx = effectiveSeverity === "critical"
      ? CONSEQUENCE_SLOTS.length
      : CONSEQUENCE_SLOTS.indexOf(effectiveSeverity);
    const incapacitates = effectiveSeverity === "critical" || (sevIdx >= 0 && sevIdx >= resIdx);

    return {
      changed: incapacitates || pdSpent > 0,
      originalSeverity: severity,
      effectiveSeverity,
      mitigated,
      pdSpent,
      nextPd,
      slots: initialSlots,
      downed: incapacitates
        ? { active: true, lethal: Boolean(lethal), reason: "extraIncapacitated" }
        : initialDowned,
      criticalInjuriesPending: nextPending,
      escalations: [],
      freedSlots: [],
      placedSlot: null,
      triggeredDowned: incapacitates,
      downedReason: incapacitates ? "extraIncapacitated" : null,
      extraIncapacitated: incapacitates
    };
  }

  // Resultado Crítico (v0.3 §1.7): Downed imediato + Severa se vazia + pendência permanente
  if (effectiveSeverity === "critical") {
    const nextSlots = {
      light: { ...initialSlots.light },
      moderate: { ...initialSlots.moderate },
      severe: { ...initialSlots.severe }
    };
    let placedSlot = null;
    if (!nextSlots.severe.occupied) {
      nextSlots.severe = createOccupiedSlot(newConsequence, initialSlots.severe);
      placedSlot = "severe";
    }

    const alreadyPending = attackId && nextPending.some((p) => p.attackId === attackId);
    if (!alreadyPending) {
      nextPending.push({
        id: attackId ? `crit_${attackId}` : `crit_${Date.now().toString(36)}`,
        attackId: String(attackId || ""),
        kind: newConsequence.kind === "mental" ? "mental" : "physical",
        source: String(newConsequence.source || ""),
        damage: Math.max(0, Math.trunc(Number(damage) || 0)),
        resolved: false,
        resolutionNote: "",
        createdAt: new Date().toISOString()
      });
    }

    return {
      changed: true,
      originalSeverity: severity,
      effectiveSeverity: "critical",
      mitigated,
      pdSpent,
      nextPd,
      slots: nextSlots,
      downed: {
        active: true,
        lethal: Boolean(lethal),
        reason: "critical"
      },
      criticalInjuriesPending: nextPending,
      escalations: [],
      freedSlots: [],
      placedSlot,
      triggeredDowned: true,
      downedReason: "critical",
      extraIncapacitated: false
    };
  }

  // Consequências convencionais (light | moderate | severe): algoritmo determinístico de agravamento
  const nextSlots = {
    light: { ...initialSlots.light },
    moderate: { ...initialSlots.moderate },
    severe: { ...initialSlots.severe }
  };

  const targetIdx = CONSEQUENCE_SLOTS.indexOf(effectiveSeverity);
  const escalations = [];
  const freedSlots = [];

  function promote(at) {
    if (at >= CONSEQUENCE_SLOTS.length - 1) return false; // não há slot acima de Severa
    const currentKey = CONSEQUENCE_SLOTS[at];
    const aboveKey = CONSEQUENCE_SLOTS[at + 1];

    if (nextSlots[aboveKey].occupied && !promote(at + 1)) {
      return false;
    }

    // Move consequência existente preservando kind, description, source, id e notas
    const moving = { ...nextSlots[currentKey] };
    nextSlots[aboveKey] = moving;
    nextSlots[currentKey] = createEmptySlot();
    escalations.push({
      from: currentKey,
      to: aboveKey,
      kind: moving.kind,
      description: moving.description || moving.label || ""
    });
    return true;
  }

  let placedSlot = null;
  if (!nextSlots[effectiveSeverity].occupied) {
    nextSlots[effectiveSeverity] = createOccupiedSlot(newConsequence, initialSlots[effectiveSeverity]);
    placedSlot = effectiveSeverity;
  } else {
    const promoted = promote(targetIdx);
    if (!promoted) {
      // Falha na cadeia (overflow): NÃO muta slots parcialmente; aplica Downed imediatamente
      return {
        changed: true,
        originalSeverity: severity,
        effectiveSeverity,
        mitigated,
        pdSpent,
        nextPd,
        slots: initialSlots,
        downed: {
          active: true,
          lethal: Boolean(lethal),
          reason: "overflow"
        },
        criticalInjuriesPending: nextPending,
        escalations: [],
        freedSlots: [],
        placedSlot: null,
        triggeredDowned: true,
        downedReason: "overflow",
        extraIncapacitated: false
      };
    }
    freedSlots.push(effectiveSeverity);
  }

  const allOccupied = CONSEQUENCE_SLOTS.every((k) => nextSlots[k].occupied);
  const nextDowned = allOccupied
    ? { active: true, lethal: Boolean(lethal), reason: "allSlots" }
    : initialDowned;

  return {
    changed: true,
    originalSeverity: severity,
    effectiveSeverity,
    mitigated,
    pdSpent,
    nextPd,
    slots: nextSlots,
    downed: nextDowned,
    criticalInjuriesPending: nextPending,
    escalations,
    freedSlots,
    placedSlot,
    triggeredDowned: allOccupied,
    downedReason: allOccupied ? "allSlots" : null,
    extraIncapacitated: false
  };
}

/**
 * Gera dados de recuperação narrativa de um slot preservando texto em `archivedDescription`
 * e mantendo `description` se `keepVisibleDescription` for true ou arquivando-a.
 */
export function buildRecoverSlotUpdate(slotId, currentSlot) {
  if (!CONSEQUENCE_SLOTS.includes(slotId)) {
    throw new RangeError(`Slot de consequência inválido: ${slotId}`);
  }
  const existingDesc = String(currentSlot?.description ?? "");
  const archived = existingDesc.trim() ? existingDesc : String(currentSlot?.archivedDescription ?? "");
  return {
    [`system.wounds.${slotId}.occupied`]: false,
    [`system.wounds.${slotId}.archivedDescription`]: archived,
    [`system.wounds.${slotId}.appliesTo`]: []
  };
}

/* ============================================================================
 * Adapters Foundry VTT v14 (Diálogo de Prévia + Persistência Atômica + Chat Card)
 * ============================================================================ */

/**
 * Abre diálogo de prévia e confirmação para aplicar uma consequência a partir de um card de ataque
 * (ou manualmente). Permite ao GM ajustar severidade/letalidade/descrição e ao jogador/GM mitigar com 2 PD.
 */
export async function openApplyConsequenceDialog({
  targetActor,
  attackMessage = null,
  predictedSeverity = "light",
  damageTotal = 0,
  damageType = "physical",
  source = "",
  attackId = ""
} = {}) {
  if (!targetActor) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.targetNotFound"));
    return null;
  }

  if (!game.user.isGM && !targetActor.isOwner) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.noPermissionTarget"));
    return null;
  }

  // Idempotência: impede reaplicação dupla do mesmo card de ataque
  if (attackMessage?.getFlag("echoes", "consequenceApplied")) {
    ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.alreadyApplied"));
    return null;
  }

  const isPc = targetActor.type === "character";
  const isExtra = targetActor.type === "npc" && targetActor.system?.npc?.category === "extra";
  const currentPd = isPc ? Number(targetActor.system?.determination?.value ?? 0) : 0;
  const canMitigate = isPc && currentPd >= RULES.determinationMitigateCost && !isExtra;

  const severityOptions = CONSEQUENCE_DEGREES.map((deg) => ({
    value: deg,
    label: game.i18n.localize(`ECHOES.Consequences.${deg}`),
    selected: deg === predictedSeverity
  }));

  const defaultLethal = damageType !== "mental";

  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/dialogs/apply-consequence.hbs",
    {
      targetName: targetActor.name,
      isGM: game.user.isGM,
      isExtra,
      extraResistanceLabel: isExtra
        ? game.i18n.localize(`ECHOES.Consequences.${targetActor.system.npc.resistance}`)
        : "",
      damageTotal,
      damageType,
      damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${damageType}`),
      source,
      severityOptions,
      defaultLethal,
      canMitigate,
      currentPd,
      mitigateCost: RULES.determinationMitigateCost
    }
  );

  const buildPreviewSummary = (sev, lethal, mitigate) => {
    try {
      const plan = applyConsequencePlan({
        wounds: targetActor.system.wounds,
        downed: targetActor.system.downed,
        criticalInjuriesPending: targetActor.system.criticalInjuriesPending,
        determination: isPc ? targetActor.system.determination : null,
        severity: sev,
        newConsequence: { kind: damageType, source, description: "" },
        lethal,
        damage: damageTotal,
        attackId: attackId || attackMessage?.id || "",
        mitigateWithPd: mitigate,
        isExtraNpc: isExtra,
        extraResistance: targetActor.system?.npc?.resistance ?? "moderate"
      });

      const parts = [];
      if (plan.mitigated) {
        const nextLbl = plan.effectiveSeverity
          ? game.i18n.localize(`ECHOES.Consequences.${plan.effectiveSeverity}`)
          : game.i18n.localize("ECHOES.PhaseD.noConsequenceShort");
        parts.push(game.i18n.format("ECHOES.PhaseD.previewMitigated", { cost: plan.pdSpent, next: nextLbl }));
      }
      if (plan.extraIncapacitated) {
        parts.push(game.i18n.localize("ECHOES.Combat.extraIncapacitated"));
      } else if (isExtra) {
        parts.push(game.i18n.localize("ECHOES.Combat.extraResisted"));
      } else {
        for (const esc of plan.escalations) {
          parts.push(
            game.i18n.format("ECHOES.PhaseD.previewEscalation", {
              from: game.i18n.localize(`ECHOES.Consequences.${esc.from}`),
              to: game.i18n.localize(`ECHOES.Consequences.${esc.to}`)
            })
          );
        }
        if (plan.freedSlots.length > 0) {
          parts.push(
            game.i18n.format("ECHOES.PhaseD.previewFreed", {
              slot: game.i18n.localize(`ECHOES.Consequences.${plan.freedSlots[0]}`)
            })
          );
        }
        if (plan.placedSlot) {
          parts.push(
            game.i18n.format("ECHOES.PhaseD.previewPlaced", {
              slot: game.i18n.localize(`ECHOES.Consequences.${plan.placedSlot}`)
            })
          );
        }
        if (plan.triggeredDowned) {
          const lethalLabel = lethal
            ? game.i18n.localize("ECHOES.Header.lethal")
            : game.i18n.localize("ECHOES.PhaseD.nonLethal");
          parts.push(
            game.i18n.format("ECHOES.PhaseD.previewDowned", {
              mode: lethalLabel
            })
          );
        }
      }
      return parts.join(" · ") || game.i18n.localize("ECHOES.PhaseD.noChange");
    } catch (err) {
      return err.message;
    }
  };

  const formResult = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: {
      title: `${game.i18n.localize("ECHOES.PhaseD.applyDialogTitle")} — ${targetActor.name}`
    },
    position: { width: 470 },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog?.element ?? dialog;
      if (!root?.querySelector) return;
      const sevEl = root.querySelector('[name="severity"]');
      const lethalEl = root.querySelector('[name="lethal"]');
      const mitEl = root.querySelector('[name="mitigateWithPd"]');
      const previewEl = root.querySelector("[data-consequence-preview]");

      const refresh = () => {
        if (!previewEl) return;
        const sev = sevEl?.value || predictedSeverity;
        const lethal = lethalEl ? lethalEl.checked : defaultLethal;
        const mitigate = Boolean(mitEl?.checked);
        previewEl.textContent = buildPreviewSummary(sev, lethal, mitigate);
      };

      for (const el of [sevEl, lethalEl, mitEl]) {
        el?.addEventListener("change", refresh);
      }
      refresh();

      bindDialogRenameHooks(dialog, () => {
        const liveName = resolveLiveDisplayName({ actor: targetActor, token: targetActor.token });
        const titleEl = root.querySelector(".window-title");
        if (titleEl) {
          titleEl.textContent = `${game.i18n.localize("ECHOES.PhaseD.applyDialogTitle")} — ${liveName}`;
        }
        const targetStrong = root.querySelector('[data-testid="apply-consequence-dialog"] .echoes-card strong');
        if (targetStrong) targetStrong.textContent = liveName;
      });
    },
    buttons: [
      {
        action: "apply",
        label: game.i18n.localize("ECHOES.PhaseD.confirmApply"),
        icon: "fa-solid fa-burst",
        default: true,
        callback: (event, button, dialog) => {
          const form = button.form ?? dialog.element.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          return {
            severity: fd.get("severity") || predictedSeverity,
            lethal: fd.get("lethal") === "on",
            mitigateWithPd: fd.get("mitigateWithPd") === "on",
            description: String(fd.get("description") ?? "").trim()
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

  // Recheca idempotência no momento da gravação
  if (attackMessage?.getFlag("echoes", "consequenceApplied")) {
    ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.alreadyApplied"));
    return null;
  }

  const plan = applyConsequencePlan({
    wounds: targetActor.system.wounds,
    downed: targetActor.system.downed,
    criticalInjuriesPending: targetActor.system.criticalInjuriesPending,
    determination: isPc ? targetActor.system.determination : null,
    severity: formResult.severity,
    newConsequence: {
      kind: damageType,
      source: source || attackMessage?.flags?.echoes?.weaponName || "",
      description: formResult.description
    },
    lethal: formResult.lethal,
    damage: damageTotal,
    attackId: attackId || attackMessage?.id || "",
    mitigateWithPd: formResult.mitigateWithPd,
    isExtraNpc: isExtra,
    extraResistance: targetActor.system?.npc?.resistance ?? "moderate"
  });

  // Gravação atômica única no Actor
  const actorUpdate = {
    "system.wounds": plan.slots,
    "system.downed": plan.downed,
    "system.criticalInjuriesPending": plan.criticalInjuriesPending
  };
  if (isPc && plan.pdSpent > 0) {
    actorUpdate["system.determination.value"] = plan.nextPd;
  }

  await targetActor.update(actorUpdate);

  // Marca mensagem de ataque como aplicada (somente se autorizada)
  if (attackMessage && (game.user.isGM || attackMessage.isAuthor)) {
    await attackMessage.setFlag("echoes", "consequenceApplied", true);
  }

  // Publica card de resultado respeitando privacidade de NPC secreto
  const revealDetails = targetActor.type === "character" || targetActor.testUserPermission(game.user, "OBSERVER") || game.user.isGM;
  const escalationLines = plan.escalations.map((e) =>
    game.i18n.format("ECHOES.PhaseD.previewEscalation", {
      from: game.i18n.localize(`ECHOES.Consequences.${e.from}`),
      to: game.i18n.localize(`ECHOES.Consequences.${e.to}`)
    })
  );

  const cardContent = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/consequence-card.hbs",
    {
      actorName: targetActor.name,
      actorImg: targetActor.img,
      damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${damageType}`),
      originalSeverityLabel: plan.originalSeverity
        ? game.i18n.localize(`ECHOES.Consequences.${plan.originalSeverity}`)
        : "",
      effectiveSeverityLabel: plan.effectiveSeverity
        ? game.i18n.localize(`ECHOES.Consequences.${plan.effectiveSeverity}`)
        : null,
      mitigated: plan.mitigated,
      pdSpent: plan.pdSpent,
      nextPd: plan.nextPd,
      placedSlotLabel: plan.placedSlot ? game.i18n.localize(`ECHOES.Consequences.${plan.placedSlot}`) : null,
      freedSlotLabel: plan.freedSlots.length > 0 ? game.i18n.localize(`ECHOES.Consequences.${plan.freedSlots[0]}`) : null,
      escalationLines,
      description: formResult.description,
      triggeredDowned: plan.triggeredDowned,
      downedLethal: plan.downed.lethal,
      downedReasonLabel: plan.downedReason
        ? game.i18n.localize(`ECHOES.PhaseD.downedReasons.${plan.downedReason}`)
        : "",
      isCritical: plan.effectiveSeverity === "critical",
      isExtra: isExtra,
      extraIncapacitated: plan.extraIncapacitated,
      revealDetails
    }
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor: targetActor }),
      content: cardContent,
      flags: {
        echoes: {
          cardType: "consequenceResult",
          actorId: targetActor.id,
          attackMessageId: attackMessage?.id ?? null,
          effectiveSeverity: plan.effectiveSeverity,
          triggeredDowned: plan.triggeredDowned,
          pdSpent: plan.pdSpent
        }
      }
    },
    getCurrentMessageMode()
  );

  return { plan, message };
}

/**
 * Abre diálogo GM para resolver manualmente uma pendência de Ferimento Permanente após Crítico (v0.3 §1.7).
 */
export async function openResolveCriticalInjuryDialog(actor, injuryId) {
  if (!actor || !game.user?.isGM) return null;
  const list = Array.isArray(actor.system.criticalInjuriesPending)
    ? foundry.utils.deepClone(actor.system.criticalInjuriesPending)
    : [];
  const target = list.find((item) => item.id === injuryId);
  if (!target) return null;

  const content = `
    <div class="echoes-dialog-form">
      <div class="echoes-card">
        <strong>${foundry.utils.escapeHTML(actor.name)}</strong>
        <div class="echoes-item-meta">
          ${game.i18n.localize(`ECHOES.DamageTypes.${target.kind}`)} ·
          ${game.i18n.localize("ECHOES.Combat.damageLabel")}: ${target.damage}
          ${target.source ? `· ${foundry.utils.escapeHTML(target.source)}` : ""}
        </div>
      </div>
      <label class="echoes-field">
        <span>${game.i18n.localize("ECHOES.PhaseD.permanentInjuryNoteLabel")}</span>
        <textarea name="resolutionNote" rows="3" placeholder="${game.i18n.localize("ECHOES.PhaseD.permanentInjuryPlaceholder")}">${foundry.utils.escapeHTML(target.resolutionNote || "")}</textarea>
      </label>
    </div>
  `;

  const note = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: game.i18n.localize("ECHOES.PhaseD.resolvePermanentInjury") },
    position: { width: 440 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: "resolve",
        label: game.i18n.localize("ECHOES.PhaseD.confirmResolveInjury"),
        icon: "fa-solid fa-check",
        default: true,
        callback: (event, button, dialog) => {
          const form = button.form ?? dialog.element.querySelector("form");
          if (!form) return null;
          return String(new FormData(form).get("resolutionNote") ?? "").trim();
        }
      },
      {
        action: "cancel",
        label: game.i18n.localize("ECHOES.Common.cancel"),
        callback: () => null
      }
    ]
  });

  if (note === null) return null;

  target.resolved = true;
  target.resolutionNote = note || game.i18n.localize("ECHOES.PhaseD.resolvedWithoutNote");
  await actor.update({ "system.criticalInjuriesPending": list });
  return target;
}
