import { CONSEQUENCE_SLOTS, CONSEQUENCE_DEGREES, DAMAGE_TIERS, RULES, SEQUELA_AFFECTED_ATTRIBUTES } from "../constants.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import { authorizeQuerySender } from "./query-auth.mjs";
import { isAttackNatureSupported } from "./attack-modes.mjs";
import { applyMentalDebilitating, isMentalHealthAuthority } from "./mental-health.mjs";
import { bindDialogRenameHooks, resolveLiveDisplayName } from "./rename-sync.mjs";
import { openLegacyHpMigrationWizard } from "./migrations.mjs";
import {
  detectTargetStateDrift,
  canShareB2TargetStats,
  evaluateTargetConsequencePreview,
  formatResolvedDamageSummary,
  getAttackDefenseOptions,
  INDIFFERENT_HIT_KEY,
  prepareAttackCardForChat,
  renderAttackCardContent,
  resolveDamageImpact,
  resolveTargetThresholds
} from "./combat.mjs";

const applyDamageLocks = new Set();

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
 * Normaliza rótulos/enums legados (v0.3/v1.0) e v2.0 (`belowLr` | `normal` | `debilitating`).
 */
export function normalizeDamageTierInput(raw) {
  switch (String(raw ?? "").trim()) {
    case "debilitating":
      return "debilitating";
    case "normal":
      return "normal";
    case "belowLr":
      return "belowLr";
    case "rupture":
    case "critical":
      return "rupture";
    case "severe":
      return "severe";
    case "major":
    case "moderate":
      return "major";
    case "belowMajor":
    case "light":
    case "":
    case "none":
      return "belowMajor";
    default:
      return "belowLr";
  }
}

/**
 * Motor puro e determinístico de resolução de dano v1.0 (Echoes v1.0.0 — Seções 3 e 4):
 * - Reserva única de PV compartilhada (físico e mental).
 * - Limiares: Maior (-1 PV), Severa (-2 PV + Sequela), Ruptura (Downed imediato + Ferimento Permanente).
 * - Guarda Alta universal (switch exato):
 *   * Alta + erro -> Alta (0 PV)
 *   * Alta + acerto < Maior -> Aberta (0 PV)
 *   * Aberta + erro -> Alta (0 PV)
 *   * Aberta + acerto < Maior -> garante Maior (-1 PV) e recupera Alta
 *   * Aberta + acerto >= Maior -> aplica faixa original (mais grave prevalece) e recupera Alta
 * - Captura a Guarda ANTES do evento; um mesmo ataque jamais abre e fecha a guarda no mesmo evento.
 * - Sem mitigação de dano/gravidade por PD.
 * - Bloqueia aplicação automática enquanto `needsHpMigration === true`.
 */
export function normalizeSequelaAffectedAttribute(raw) {
  const val = String(raw ?? "").trim();
  return SEQUELA_AFFECTED_ATTRIBUTES.includes(val) ? val : "none";
}

export function applyV1DamagePlan({
  hp = { base: RULES.hpBaseDefault, value: RULES.hpBaseDefault, max: RULES.hpBaseDefault },
  guard = { high: true, ignoreGuard: false, lastEventId: "" },
  sequelas = [],
  downed = { active: false, lethal: false, reason: "", cause: "", eventId: "" },
  criticalInjuriesPending = [],
  tier = "belowLr",
  lr = null,
  supernaturalResilience = false,
  pvLossOverride = null,
  hit = true,
  damageType = "physical",
  damage = 0,
  lethal = true,
  source = "",
  description = "",
  affectedAttribute = "none",
  attackId = "",
  appliedAttackIds = [],
  needsHpMigration = false,
  createSequela = true,
  resolvedImpact = null
} = {}) {
  if (needsHpMigration) {
    return {
      applied: false,
      blockedReason: "needsHpMigration",
      duplicate: false
    };
  }

  const eventId = String(attackId ?? "").trim();
  const prevApplied = Array.isArray(appliedAttackIds) ? appliedAttackIds : [];
  if (eventId && (prevApplied.includes(eventId) || guard?.lastEventId === eventId)) {
    return {
      applied: false,
      blockedReason: "duplicate",
      duplicate: true
    };
  }

  const normalizedTier = normalizeDamageTierInput(tier);
  const hpMax = Math.max(0, Math.trunc(Number(hp?.max ?? hp?.base ?? RULES.hpBaseDefault)));
  const hpBefore = Math.min(hpMax, Math.max(0, Math.trunc(Number(hp?.value ?? hpMax))));
  const ignoreGuard = Boolean(guard?.ignoreGuard);
  const guardBefore = guard?.high !== false;

  const nextSequelas = Array.isArray(sequelas) ? sequelas.map((s) => ({ ...s })) : [];
  const nextPending = Array.isArray(criticalInjuriesPending)
    ? criticalInjuriesPending.map((p) => ({ ...p }))
    : [];

  let hpAfter = hpBefore;
  let pvLost = 0;
  let guardAfter = guardBefore;
  let effectiveTier = normalizedTier;
  let guardOpened = false;
  let guardRestored = false;
  let guardGuaranteedMajor = false;
  let createdSequela = null;
  let triggeredDowned = false;
  let downedCause = null;
  let isDebilitating = false;
  let triggersSequela = false;
  let triggersPermanentScar = false;
  let createdPermanentInjuryPending = false;

  const nextDowned = {
    active: Boolean(downed?.active),
    lethal: Boolean(downed?.lethal),
    reason: String(downed?.reason ?? ""),
    cause: String(downed?.cause ?? downed?.reason ?? ""),
    eventId: String(downed?.eventId ?? "")
  };

  const hasLr = lr !== null && lr !== undefined && Number.isFinite(Number(lr));
  const hasPvOverride = pvLossOverride !== null && pvLossOverride !== undefined && Number.isFinite(Number(pvLossOverride));
  const isV2Mode = resolvedImpact || hasLr || hasPvOverride || ["belowLr", "normal", "debilitating"].includes(normalizedTier);

  if (!hit) {
    effectiveTier = "miss";
    if (!ignoreGuard && !guardBefore) {
      guardAfter = true;
      guardRestored = true;
    }
  } else if (isV2Mode) {
    const safeLr = hasLr ? Math.max(0, Math.trunc(Number(lr))) : RULES.resistanceThresholdBase;
    const baseImpact = resolvedImpact ?? resolveDamageImpact({
      damage,
      lr: safeLr,
      guardHigh: guardBefore,
      ignoreGuard,
      supernaturalResilience: Boolean(supernaturalResilience),
      hit: true,
      currentHp: hpBefore
    });

    if (resolvedImpact) {
      pvLost = resolvedImpact.pvLost;
      hpAfter = Math.min(hpBefore, resolvedImpact.hpAfter);
      guardAfter = resolvedImpact.nextGuardHigh;
      guardOpened = resolvedImpact.guardOpens;
      guardRestored = resolvedImpact.guardRestores;
      guardGuaranteedMajor = resolvedImpact.guardGuaranteedHit;
      isDebilitating = resolvedImpact.debilitatingBlow;
      triggeredDowned = resolvedImpact.causesDowned;
      downedCause = triggeredDowned ? (isDebilitating && !supernaturalResilience ? "debilitating" : "hpZero") : null;
      triggersSequela = resolvedImpact.triggersSequela;
      triggersPermanentScar = resolvedImpact.triggersPermanentScar;
      effectiveTier = guardOpened ? "guardOpened" : resolvedImpact.belowLr && pvLost > 0 ? "normal" : resolvedImpact.tier;
    } else if (normalizedTier === "debilitating" || normalizedTier === "rupture") {
      isDebilitating = true;
      effectiveTier = "debilitating";
      if (!ignoreGuard && !guardBefore) {
        guardAfter = true;
        guardRestored = true;
      }
      if (supernaturalResilience) {
        pvLost = hasPvOverride ? Math.max(0, Math.trunc(Number(pvLossOverride))) : baseImpact.pvPerdidos;
        hpAfter = Math.max(0, hpBefore - pvLost);
        if (hpAfter <= 0) {
          triggeredDowned = true;
          downedCause = "hpZero";
        }
      } else {
        pvLost = hpBefore;
        hpAfter = 0;
        triggeredDowned = true;
        downedCause = "debilitating";
      }
      triggersSequela = true;
      triggersPermanentScar = true;
    } else if (normalizedTier === "belowLr" || normalizedTier === "belowMajor") {
      if (ignoreGuard) {
        effectiveTier = "belowLr";
        pvLost = 0;
      } else if (guardBefore) {
        effectiveTier = "guardOpened";
        pvLost = 0;
        guardAfter = false;
        guardOpened = true;
      } else {
        effectiveTier = "normal";
        pvLost = hasPvOverride ? Math.max(0, Math.trunc(Number(pvLossOverride))) : 1;
        hpAfter = Math.max(0, hpBefore - pvLost);
        guardAfter = true;
        guardRestored = true;
        guardGuaranteedMajor = true;
        if (hpAfter <= 0 && pvLost > 0) {
          triggeredDowned = true;
          downedCause = "hpZero";
        }
        triggersSequela = pvLost >= RULES.sequelaPvThreshold || triggeredDowned;
        triggersPermanentScar = triggeredDowned;
      }
    } else {
      // normal (or explicit v2 with lr)
      const useImpact = hasLr && !hasPvOverride && normalizedTier === "normal" && baseImpact.golpeDebilitante;
      if (useImpact) {
        isDebilitating = true;
        effectiveTier = "debilitating";
        guardAfter = baseImpact.proximaGuarda;
        guardRestored = baseImpact.guardRestores;
        if (supernaturalResilience) {
          pvLost = baseImpact.pvPerdidos;
          hpAfter = Math.max(0, hpBefore - pvLost);
          triggeredDowned = hpAfter <= 0;
          if (triggeredDowned) downedCause = "hpZero";
        } else {
          pvLost = hpBefore;
          hpAfter = 0;
          triggeredDowned = true;
          downedCause = "debilitating";
        }
        triggersSequela = true;
        triggersPermanentScar = true;
      } else {
        effectiveTier = "normal";
        pvLost = hasPvOverride
          ? Math.max(0, Math.trunc(Number(pvLossOverride)))
          : Math.max(1, baseImpact.pvPerdidos || 1);
        hpAfter = Math.max(0, hpBefore - pvLost);
        if (!ignoreGuard && !guardBefore) {
          guardAfter = true;
          guardRestored = true;
        }
        if (hpAfter <= 0 && pvLost > 0) {
          triggeredDowned = true;
          downedCause = "hpZero";
        }
        triggersSequela = pvLost >= RULES.sequelaPvThreshold || triggeredDowned;
        triggersPermanentScar = triggeredDowned;
      }
    }

    if (triggeredDowned) {
      nextDowned.active = true;
      nextDowned.lethal = Boolean(lethal);
      nextDowned.reason = downedCause || "hpZero";
      nextDowned.cause = downedCause || "hpZero";
      nextDowned.eventId = eventId;
    }

    if (triggersSequela && createSequela && String(description ?? "").trim()) {
      createdSequela = {
        id: eventId ? `seq_${eventId}` : `seq_${Date.now().toString(36)}_${nextSequelas.length + 1}`,
        description: String(description ?? "").trim(),
        kind: damageType === "mental" ? "mental" : "physical",
        affectedAttribute: normalizeSequelaAffectedAttribute(affectedAttribute),
        source: String(source ?? ""),
        active: true,
        penaltyMax: RULES.sequelaMaxPenalty,
        attackId: eventId,
        createdAt: new Date().toISOString(),
        resolvedAt: "",
        notes: ""
      };
      nextSequelas.push(createdSequela);
    }
  } else if (normalizedTier === "rupture") {
    effectiveTier = "rupture";
    isDebilitating = true;
    hpAfter = 0;
    pvLost = hpBefore;
    triggeredDowned = true;
    downedCause = "rupture";
    triggersSequela = true;
    triggersPermanentScar = true;
    nextDowned.active = true;
    nextDowned.lethal = Boolean(lethal);
    nextDowned.reason = "rupture";
    nextDowned.cause = "rupture";
    nextDowned.eventId = eventId;
    if (!ignoreGuard && !guardBefore) {
      guardAfter = true;
      guardRestored = true;
    }
  } else if (normalizedTier === "severe") {
    effectiveTier = "severe";
    pvLost = 2;
    hpAfter = Math.max(0, hpBefore - pvLost);
    triggersSequela = true;
    if (createSequela) {
      createdSequela = {
        id: eventId ? `seq_${eventId}` : `seq_${Date.now().toString(36)}_${nextSequelas.length + 1}`,
        description: String(description ?? "").trim(),
        kind: damageType === "mental" ? "mental" : "physical",
        affectedAttribute: normalizeSequelaAffectedAttribute(affectedAttribute),
        source: String(source ?? ""),
        active: true,
        penaltyMax: RULES.sequelaMaxPenalty,
        attackId: eventId,
        createdAt: new Date().toISOString(),
        resolvedAt: "",
        notes: ""
      };
      nextSequelas.push(createdSequela);
    }
    if (!ignoreGuard && !guardBefore) {
      guardAfter = true;
      guardRestored = true;
    }
    if (hpAfter <= 0) {
      triggeredDowned = true;
      downedCause = "hpZero";
      triggersPermanentScar = true;
      nextDowned.active = true;
      nextDowned.lethal = Boolean(lethal);
      nextDowned.reason = "hpZero";
      nextDowned.cause = "hpZero";
      nextDowned.eventId = eventId;
    }
  } else if (normalizedTier === "major") {
    effectiveTier = "major";
    pvLost = 1;
    hpAfter = Math.max(0, hpBefore - pvLost);
    if (!ignoreGuard && !guardBefore) {
      guardAfter = true;
      guardRestored = true;
    }
    if (hpAfter <= 0) {
      triggeredDowned = true;
      downedCause = "hpZero";
      triggersSequela = true;
      triggersPermanentScar = true;
      nextDowned.active = true;
      nextDowned.lethal = Boolean(lethal);
      nextDowned.reason = "hpZero";
      nextDowned.cause = "hpZero";
      nextDowned.eventId = eventId;
    }
  } else {
    // belowMajor (v1.0 fallback)
    if (ignoreGuard) {
      effectiveTier = "belowMajor";
      pvLost = 0;
    } else if (guardBefore) {
      effectiveTier = "guardOpened";
      pvLost = 0;
      guardAfter = false;
      guardOpened = true;
    } else {
      effectiveTier = "major";
      pvLost = 1;
      hpAfter = Math.max(0, hpBefore - pvLost);
      guardAfter = true;
      guardRestored = true;
      guardGuaranteedMajor = true;
      if (hpAfter <= 0) {
        triggeredDowned = true;
        downedCause = "hpZero";
        triggersSequela = true;
        triggersPermanentScar = true;
        nextDowned.active = true;
        nextDowned.lethal = Boolean(lethal);
        nextDowned.reason = "hpZero";
        nextDowned.cause = "hpZero";
        nextDowned.eventId = eventId;
      }
    }
  }

  // Golpe Debilitante ou Downed gera exatamente 1 pendência de avaliação manual de Cicatriz/Ferimento Permanente (idempotente por eventId)
  if (triggersPermanentScar || triggeredDowned) {
    const alreadyPending = eventId && nextPending.some((p) => p.attackId === eventId);
    if (!alreadyPending) {
      nextPending.push({
        id: eventId ? `perm_${eventId}` : `perm_${Date.now().toString(36)}`,
        attackId: eventId,
        kind: damageType === "mental" ? "mental" : "physical",
        source: String(source ?? ""),
        damage: Number(damage) || 0,
        resolved: false,
        resolutionNote: "",
        createdAt: new Date().toISOString()
      });
      createdPermanentInjuryPending = true;
    }
  }

  return {
    applied: true,
    blockedReason: null,
    duplicate: false,
    originalTier: normalizedTier,
    effectiveTier,
    hit: Boolean(hit),
    hpBefore,
    hpAfter,
    hpMax,
    pvLost,
    guardBefore,
    guardAfter,
    guardOpened,
    guardRestored,
    guardGuaranteedMajor,
    isDebilitating,
    triggersSequela,
    triggersPermanentScar,
    createdSequela,
    sequelas: nextSequelas,
    downed: nextDowned,
    triggeredDowned,
    downedCause,
    criticalInjuriesPending: nextPending,
    createdPermanentInjuryPending,
    nextGuard: {
      high: guardAfter,
      ignoreGuard,
      lastEventId: eventId || String(guard?.lastEventId ?? "")
    }
  };
}

export const applyV2DamagePlan = applyV1DamagePlan;

/**
 * Determina se um plano de dano já aplicado deve disparar a janela compacta opcional
 * de registro de Sequela (v2.0: pvLost >= 3, Golpe Debilitante ou Downed — sempre 1 janela única).
 */
export function shouldPromptPostDamageSequela(plan) {
  if (!plan?.applied) return false;
  return Boolean(
    plan.triggersSequela
    || plan.pvLost >= RULES.sequelaPvThreshold
    || plan.isDebilitating
    || plan.effectiveTier === "severe"
    || plan.triggeredDowned
  );
}

/**
 * Formata o resumo textual do resultado efetivamente aplicado no próprio card de ataque.
 */
export function formatAppliedDamageSummary(plan, { sequelaRegistered = Boolean(plan?.createdSequela) } = {}) {
  const parts = [];
  if ((plan.effectiveTier === "debilitating" || plan.effectiveTier === "rupture") && plan.triggeredDowned) {
    parts.push("Golpe Debilitante • Incapacitado");
  } else if (plan.pvLost > 0) {
    if (plan.isDebilitating) parts.push("Golpe Debilitante");
    parts.push(`−${plan.pvLost} VIT (${plan.hpBefore} → ${plan.hpAfter}/${plan.hpMax})`);
    if (plan.guardRestored) parts.push("Guarda restaurada");
    if (plan.triggeredDowned) parts.push("Incapacitado");
  } else if (plan.guardOpened) {
    parts.push("Guarda aberta • −0 VIT");
  } else if (plan.guardRestored) {
    parts.push("Guarda restaurada");
  } else {
    parts.push("Sem perda de VIT");
  }
  if (sequelaRegistered) {
    parts.push("Sequela registrada");
  }
  return parts.join(" • ");
}

/**
 * Executa a aplicação autoritativa do dano/efeito no alvo, atualiza o card de ataque in-place
 * e publica o resumo no chat (compartilhado entre o fluxo direto e a engrenagem).
 */
async function blockUnresolvedAttack(preview, attackMessage, targetActor) {
  if (!preview?.blockedReason && preview?.tier !== "immune") return false;
  const flags = attackMessage?.flags?.echoes;
  const card = flags?.attackCard;
  if (preview.tier === "immune" && card?.hasDamage && card.resolvedSummary?.headline !== INDIFFERENT_HIT_KEY
    && (game.user.isGM || attackMessage.isAuthor)) {
    const updatedCard = prepareAttackCardForChat({ ...card, consequencePreview: preview }, targetActor);
    await attackMessage.update({
      content: await renderAttackCardContent(updatedCard),
      "flags.echoes.attackCard": updatedCard,
      "flags.echoes.predictedTier": null,
      "flags.echoes.predictedSeverity": null,
      "flags.echoes.targetGuardOpenOnMiss": false,
      "flags.echoes.isCritical": false
    });
  }
  ui.notifications.warn(game.i18n.localize(
    preview.blockedReason ? `ECHOES.Affinities.${preview.blockedReason}`
      : game.user.isGM ? "ECHOES.Affinities.noEffect" : INDIFFERENT_HIT_KEY
  ));
  return true;
}

async function applyPendingMentalConsequence(targetActor, attackMessage, eventId, source) {
  if (!isMentalHealthAuthority()) {
    ui.notifications.warn(game.i18n.localize("ECHOES.Health.gmOnly"));
    return null;
  }
  const flags = foundry.utils.deepClone(attackMessage.flags.echoes);
  if (flags.mentalConsequenceApplied) return null;
  const result = await applyMentalDebilitating(targetActor, { eventId, source });
  if (!result?.applied && !result?.duplicate) return null;
  flags.mentalConsequenceApplied = true;
  const summary = flags.attackCard.resolvedSummary ?? {};
  const canReveal = canShareB2TargetStats(targetActor) && flags.attackCard.canRevealTargetStats !== false;
  flags.attackCard.resolvedSummary = {
    ...summary,
    headline: game.i18n.localize(canReveal ? "ECHOES.Health.mentalAppliedVitPending" : "ECHOES.Health.consequenceApplied"),
    showApplyButton: false
  };
  flags.attackCard.canApplyConsequence = false;
  const content = await renderAttackCardContent(flags.attackCard);
  await attackMessage.update({ "flags.echoes": flags, content });
  return { plan: { applied: true, mentalOnly: true }, message: attackMessage, eventId };
}

async function executeApplyConsequenceCore({
  targetActor,
  attackMessage = null,
  tier = "belowLr",
  lr = null,
  pvLossOverride = null,
  hit = true,
  damageTotal = 0,
  damageType = "physical",
  lethal = true,
  source = "",
  description = "",
  affectedAttribute = "none",
  attackId = "",
  createSequela = true,
  tierOverride = null
} = {}) {
  if (!isAttackNatureSupported(damageType)
    || !isAttackNatureSupported(attackMessage?.flags?.echoes?.attackCard?.damageType)) {
    ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.invalid"));
    return null;
  }
  if (attackMessage?.flags?.echoes?.mentalConsequenceApplied) return null;
  if (attackMessage?.getFlag("echoes", "consequenceApplied") || attackMessage?.flags?.echoes?.attackCard?.damageState === "applied") {
    ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.alreadyApplied"));
    return null;
  }

  const eventId = attackId || attackMessage?.id || `dmg_${foundry.utils.randomID(8)}`;
  const defaultHp = targetActor.type === "npc" ? RULES.npcHpBaseDefault : RULES.hpBaseDefault;
  const liveHp = targetActor.system?.derived?.hp ?? {
    value: Number(targetActor.system?.hp?.value ?? defaultHp),
    max: Number(targetActor.system?.hp?.base ?? defaultHp)
  };
  const flags = attackMessage?.flags?.echoes;
  const existingCard = flags?.attackCard ?? null;
  hit = existingCard?.hitInfo?.hit ?? flags?.hit ?? hit;
  damageType = existingCard?.damageType ?? damageType;
  damageTotal = existingCard?.damageCalc?.total ?? flags?.damageTotal ?? damageTotal;
  const defenseOptions = { ...getAttackDefenseOptions(existingCard), damageType };
  const privateB2Target = defenseOptions.useAffinityRules
    && (!canShareB2TargetStats(targetActor) || existingCard.canRevealTargetStats === false);
  let revisedPreview = hit && defenseOptions.useAffinityRules
    ? evaluateTargetConsequencePreview(targetActor, damageTotal, defenseOptions)
    : null;
  if (revisedPreview?.blockedReason === "mentalDebilitating") {
    return applyPendingMentalConsequence(targetActor, attackMessage, eventId, source);
  }
  if (await blockUnresolvedAttack(revisedPreview, attackMessage, targetActor)) return null;
  if (revisedPreview && game.user.isGM && (tierOverride !== null || pvLossOverride !== null)) {
    revisedPreview = evaluateTargetConsequencePreview(targetActor, damageTotal, {
      ...defenseOptions,
      tierOverride,
      pvLossOverride
    });
    if (await blockUnresolvedAttack(revisedPreview, attackMessage, targetActor)) return null;
  }
  const resolvedImpact = revisedPreview?.impact ?? null;
  if (resolvedImpact && !resolvedImpact.pvLost && !resolvedImpact.debilitatingBlow
    && !resolvedImpact.guardOpens && !resolvedImpact.guardRestores) return null;
  const resolvedLr = lr !== null && lr !== undefined
    ? Number(lr)
    : revisedPreview?.lr ?? resolveTargetThresholds(targetActor, defenseOptions)?.lr ?? RULES.resistanceThresholdBase;
  const supernaturalResilience = Boolean(
    targetActor.type === "npc" && targetActor.system?.npc?.supernaturalResilience
  );

  const plan = applyV1DamagePlan({
    hp: liveHp,
    guard: targetActor.system.guard,
    sequelas: targetActor.system.sequelas,
    downed: targetActor.system.downed,
    criticalInjuriesPending: targetActor.system.criticalInjuriesPending,
    tier,
    lr: resolvedLr,
    supernaturalResilience,
    pvLossOverride,
    hit: Boolean(hit),
    damageType,
    damage: damageTotal,
    lethal: Boolean(lethal),
    source: source || attackMessage?.flags?.echoes?.weaponName || "",
    description,
    affectedAttribute: normalizeSequelaAffectedAttribute(affectedAttribute),
    attackId: eventId,
    needsHpMigration: Boolean(targetActor.system?.migration?.needsHpMigration),
    createSequela,
    resolvedImpact
  });

  if (!plan.applied) {
    if (plan.duplicate) ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.alreadyApplied"));
    return null;
  }

  // Snapshot pré-aplicação para reconciliação segura de Reroll GM (Gate G3)
  const beforeSnapshot = {
    hpValue: liveHp.value,
    guard: foundry.utils.deepClone(targetActor.system.guard),
    sequelas: foundry.utils.deepClone(targetActor.system.sequelas),
    downed: foundry.utils.deepClone(targetActor.system.downed),
    criticalInjuriesPending: foundry.utils.deepClone(targetActor.system.criticalInjuriesPending)
  };

  await targetActor.update({
    "system.hp.value": plan.hpAfter,
    "system.guard": plan.nextGuard,
    "system.sequelas": plan.sequelas,
    "system.downed": plan.downed,
    "system.criticalInjuriesPending": plan.criticalInjuriesPending
  });

  const appliedSummary = formatAppliedDamageSummary(plan);

  if (attackMessage && (game.user.isGM || attackMessage.isAuthor)) {
    const nextFlags = foundry.utils.deepClone(attackMessage.flags?.echoes ?? {});
    nextFlags.consequenceApplied = true;
    nextFlags.damageState = "applied";
    if (!privateB2Target) nextFlags.appliedEffectSnapshot = {
      eventId,
      targetActorUuid: targetActor.uuid,
      targetActorId: targetActor.id,
      appliedBy: game.user.id,
      appliedAt: new Date().toISOString(),
      before: beforeSnapshot,
      plan: {
        effectiveTier: plan.effectiveTier,
        hpBefore: plan.hpBefore,
        hpAfter: plan.hpAfter,
        pvLost: plan.pvLost,
        guardBefore: plan.guardBefore,
        guardAfter: plan.guardAfter,
        createdSequelaId: plan.createdSequela?.id ?? null,
        triggeredDowned: plan.triggeredDowned
      }
    };

    const updatePayload = { "flags.echoes": nextFlags };
    if (nextFlags.attackCard) {
      const updatedCard = foundry.utils.deepClone(nextFlags.attackCard);
      updatedCard.damageState = "applied";
      updatedCard.canApplyConsequence = false;
      updatedCard.appliedResult = privateB2Target ? {
        summary: game.i18n.localize("ECHOES.V1.cardState.applied")
      } : {
        appliedBy: game.user.id,
        appliedByName: game.user.name,
        appliedAt: new Date().toISOString(),
        targetActorUuid: targetActor.uuid,
        effectiveTier: plan.effectiveTier,
        pvLost: plan.pvLost,
        hpBefore: plan.hpBefore,
        hpAfter: plan.hpAfter,
        hpMax: plan.hpMax,
        guardBefore: plan.guardBefore,
        guardAfter: plan.guardAfter,
        createdSequelaId: plan.createdSequela?.id ?? null,
        triggeredDowned: plan.triggeredDowned,
        summary: appliedSummary
      };
      if (!privateB2Target) updatedCard.resolvedSummary = formatResolvedDamageSummary({
        damageTotal,
        hasTarget: true,
        hit: Boolean(hit),
        consequencePreview: updatedCard.consequencePreview,
        targetGuardOpenOnMiss: Boolean(updatedCard.targetGuardOpenOnMiss)
      });
      nextFlags.attackCard = prepareAttackCardForChat(updatedCard, targetActor);
      updatePayload.content = await renderAttackCardContent(nextFlags.attackCard);
    }

    await attackMessage.update(updatePayload);
  }

  // Echoes v2.0.1 (§2.5): em ataques que erraram (troca de Guarda Aberta -> Alta),
  // toda a resolução acontece no MESMO card de ataque sem criar um segundo card no chat!
  if (!hit) {
    return { plan, message: attackMessage, eventId };
  }

  const revealDetails = !privateB2Target && (
    targetActor.type === "character" || targetActor.testUserPermission(game.user, "OBSERVER") || game.user.isGM
  );

  const cardContent = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/consequence-card.hbs",
    {
      isV1: true,
      actorName: resolveLiveDisplayName({ actor: targetActor, token: targetActor.token }),
      actorImg: targetActor.img,
      damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${damageType}`),
      effectiveTier: plan.effectiveTier,
      effectiveTierLabel: game.i18n.localize(`ECHOES.V1.tiers.${plan.effectiveTier}`),
      hpBefore: plan.hpBefore,
      hpAfter: plan.hpAfter,
      hpMax: plan.hpMax,
      pvLost: plan.pvLost,
      guardOpened: plan.guardOpened,
      guardRestored: plan.guardRestored,
      guardGuaranteedMajor: plan.guardGuaranteedMajor,
      guardAfterLabel: game.i18n.localize(plan.guardAfter ? "ECHOES.V1.guardHighLabel" : "ECHOES.V1.guardOpenLabel"),
      createdSequela: plan.createdSequela,
      description,
      triggeredDowned: plan.triggeredDowned,
      downedLethal: plan.downed.lethal,
      downedReasonLabel: plan.downedCause
        ? game.i18n.localize(`ECHOES.V1.downedReasons.${plan.downedCause}`)
        : "",
      isRupture: Boolean(plan.isDebilitating || plan.effectiveTier === "rupture" || plan.effectiveTier === "debilitating"),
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
          rulesVersion: "1.0",
          eventId,
          actorId: targetActor.id,
          actorUuid: targetActor.uuid,
          attackMessageId: attackMessage?.id ?? null,
          effectiveTier: plan.effectiveTier,
          ...(privateB2Target ? {} : { pvLost: plan.pvLost }),
          guardOpened: plan.guardOpened,
          guardRestored: plan.guardRestored,
          triggeredDowned: plan.triggeredDowned
        }
      }
    },
    getCurrentMessageMode()
  );

  return { plan, message, eventId };
}

/**
 * Abre janela compacta pós-aplicação perguntando se deve ser registrada uma Sequela
 * após Consequência Severa, esgotamento de PV ou Ruptura (nunca atrasa nem desfaz o dano).
 */
export async function openPostDamageSequelaPrompt({
  targetActor,
  attackMessage = null,
  damageType = "physical",
  source = "",
  eventId = "",
  plan = null
} = {}) {
  if (!targetActor || (!game.user.isGM && !targetActor.isOwner)) return null;

  const isSevere = plan?.effectiveTier === "severe" || Number(plan?.pvLost || 0) >= RULES.sequelaPvThreshold;
  const isDebilitating = Boolean(plan?.isDebilitating || plan?.effectiveTier === "debilitating" || plan?.effectiveTier === "rupture");
  const isDowned = Boolean(plan?.triggeredDowned);
  let reasonKey = "ECHOES.V1.sequelaPromptReasonSevere";
  if (isDebilitating) {
    reasonKey = "ECHOES.V2.sequelaPromptReasonDebilitating";
  } else if (isSevere && isDowned) {
    reasonKey = "ECHOES.V1.sequelaPromptReasonSevereDowned";
  } else if (isDowned) {
    reasonKey = "ECHOES.V1.sequelaPromptReasonDowned";
  }

  const affectedAttributeOptions = SEQUELA_AFFECTED_ATTRIBUTES.map((attrId) => ({
    value: attrId,
    label: attrId === "none"
      ? game.i18n.localize("ECHOES.V1.sequelaAttrNone")
      : game.i18n.localize(`ECHOES.Attributes.${attrId}.label`),
    selected: attrId === "none"
  }));

  const targetName = resolveLiveDisplayName({ actor: targetActor, token: targetActor.token });
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/dialogs/sequela-prompt.hbs",
    {
      targetName,
      reasonLabel: game.i18n.localize(reasonKey),
      damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${damageType}`),
      source,
      affectedAttributeOptions
    }
  );

  const formResult = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: {
      title: `${game.i18n.localize("ECHOES.V1.sequelaPromptTitle")} — ${targetName}`
    },
    position: { width: 420 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: "register",
        label: game.i18n.localize("ECHOES.V1.sequelaPromptRegisterBtn"),
        icon: "fa-solid fa-plus",
        default: true,
        callback: (event, button, dialog) => {
          const form = button.form ?? dialog.element.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          return {
            description: String(fd.get("description") ?? "").trim(),
            affectedAttribute: normalizeSequelaAffectedAttribute(fd.get("affectedAttribute"))
          };
        }
      },
      {
        action: "skip",
        label: game.i18n.localize("ECHOES.V1.sequelaPromptSkipBtn"),
        callback: () => null
      }
    ]
  });

  // Cancelar, fechar ou "Continuar sem registrar" mantém o dano intacto sem criar Sequela
  if (!formResult) return null;

  const currentList = foundry.utils.deepClone(Array.isArray(targetActor.system.sequelas) ? targetActor.system.sequelas : []);
  const seqId = eventId ? `seq_${eventId}` : `seq_${foundry.utils.randomID(8)}`;
  if (currentList.some((s) => s.id === seqId)) {
    return currentList.find((s) => s.id === seqId);
  }

  const newSequela = {
    id: seqId,
    description: formResult.description,
    kind: damageType === "mental" ? "mental" : "physical",
    affectedAttribute: normalizeSequelaAffectedAttribute(formResult.affectedAttribute),
    source: String(source || ""),
    active: true,
    penaltyMax: RULES.sequelaMaxPenalty,
    attackId: String(eventId || ""),
    createdAt: new Date().toISOString(),
    resolvedAt: "",
    notes: ""
  };
  currentList.push(newSequela);
  await targetActor.update({ "system.sequelas": currentList });

  // Atualiza também o resumo do card de ataque com "Sequela registrada"
  if (attackMessage && (game.user.isGM || attackMessage.isAuthor)) {
    const nextFlags = foundry.utils.deepClone(attackMessage.flags?.echoes ?? {});
    if (nextFlags.appliedEffectSnapshot?.plan) {
      nextFlags.appliedEffectSnapshot.plan.createdSequelaId = newSequela.id;
    }
    const updatePayload = { "flags.echoes": nextFlags };
    if (nextFlags.attackCard?.appliedResult
      && !(nextFlags.attackCard.useAffinityRules
        && (nextFlags.attackCard.canRevealTargetStats === false || !canShareB2TargetStats(targetActor)))) {
      const updatedCard = foundry.utils.deepClone(nextFlags.attackCard);
      updatedCard.appliedResult.createdSequelaId = newSequela.id;
      updatedCard.appliedResult.summary = formatAppliedDamageSummary(plan ?? updatedCard.appliedResult, {
        sequelaRegistered: true
      });
      nextFlags.attackCard = updatedCard;
      updatePayload.content = await renderAttackCardContent(updatedCard);
    }
    await attackMessage.update(updatePayload);
  }

  return newSequela;
}

export const GUARD_RESTORE_QUERY_KEY = "echoes.applyAttackGuardRestore";

/**
 * Registra query ponto-a-ponto Foundry v14 (CONFIG.queries) para que jogadores autorizados
 * possam acionar "Restaurar Guarda Alta" em cards de ataque errado mesmo quando o card/alvo
 * exige gravação autoritativa pelo GM (multiplayer sincronizado no mesmo card).
 */
export function registerGuardRestoreQuery() {
  if (!CONFIG?.queries) return;
  CONFIG.queries[GUARD_RESTORE_QUERY_KEY] = async (payload = {}, queryOptions = {}) => {
    if (!game.user?.isGM) return { ok: false, reason: "gmOnly" };
    const { messageId } = payload ?? {};
    const attackMessage = messageId ? game.messages?.get(messageId) : null;
    if (!attackMessage) return { ok: false, reason: "missingMessage" };

    const msgFlags = attackMessage.flags?.echoes ?? {};
    if ((msgFlags.attackCard?.hitInfo?.hit ?? msgFlags.hit) === true) {
      return { ok: false, reason: "notMiss" };
    }
    let targetActor = null;
    if (msgFlags.targetTokenUuid) {
      const tokenDoc = await fromUuid(msgFlags.targetTokenUuid).catch(() => null);
      targetActor = tokenDoc?.actor ?? null;
    }
    if (!targetActor && msgFlags.targetActorId) {
      targetActor = game.actors?.get(msgFlags.targetActorId) ?? null;
    }
    if (!targetActor) return { ok: false, reason: "missingTarget" };

    const auth = await authorizeQuerySender({
      payload,
      queryOptions,
      canExecute: (user) => Boolean(
        user.isGM
        || targetActor.testUserPermission?.(user, "OWNER")
      )
    });
    if (!auth.ok) return { ok: false, reason: auth.reason };

    const flags = attackMessage.flags?.echoes ?? {};
    const res = await applyAttackConsequenceDirect({
      targetActor,
      attackMessage,
      predictedTier: "miss",
      predictedSeverity: "miss",
      hit: false,
      damageTotal: 0,
      damageType: flags.damageType || "physical",
      source: flags.weaponName || "",
      attackId: attackMessage.id
    });
    return { ok: Boolean(res?.plan?.applied) };
  };
}

/**
 * Fluxo simplificado de 1 clique: aplica imediatamente o resultado calculado (PV, Guarda, Downed)
 * sem abrir janela intermediária; após aplicar, abre janela compacta de Sequela apenas em Severa ou Downed.
 */
export async function applyAttackConsequenceDirect({
  targetActor,
  attackMessage = null,
  predictedSeverity = "belowMajor",
  predictedTier = null,
  hit = true,
  damageTotal = 0,
  damageType = "physical",
  source = "",
  attackId = ""
} = {}) {
  if (!targetActor) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.targetNotFound"));
    return null;
  }

  const flags = attackMessage?.flags?.echoes;
  hit = flags?.attackCard?.hitInfo?.hit ?? flags?.hit ?? hit;

  // Em ataques errados (Restaurar Guarda Alta), se o usuário atual não pode atualizar
  // o alvo OU o próprio ChatMessage (ex.: jogador em multiplayer), delega ao GM ativo via CONFIG.queries!
  const canUpdateMessage = !attackMessage || game.user.isGM || attackMessage.isAuthor;
  if (!hit && (!game.user.isGM && (!targetActor.isOwner || !canUpdateMessage))) {
    const canRequest = targetActor.isOwner || attackMessage?.isAuthor;
    if (!canRequest) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.noPermissionTarget"));
      return null;
    }
    const activeGM = game.users?.activeGM;
    if (!activeGM) {
      ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.noPermissionTarget"));
      return null;
    }
    const qRes = await activeGM.query(GUARD_RESTORE_QUERY_KEY, {
      messageId: attackMessage?.id ?? null,
      targetActorUuid: targetActor.uuid,
      targetTokenUuid: attackMessage?.flags?.echoes?.targetTokenUuid ?? null,
      userId: game.user.id
    });
    return qRes?.ok ? { plan: { applied: true, guardRestored: true }, message: attackMessage } : null;
  }

  if (!game.user.isGM && !targetActor.isOwner) {
    ui.notifications.warn(game.i18n.localize("ECHOES.PhaseD.noPermissionTarget"));
    return null;
  }

  if (targetActor.system?.migration?.needsHpMigration) {
    ui.notifications.warn(
      game.i18n.format("ECHOES.V1.blockedPendingMigration", { name: targetActor.name })
    );
    if (game.user.isGM) {
      await openLegacyHpMigrationWizard(targetActor);
    }
    return null;
  }

  const lockKey = attackMessage?.id || attackId || `${targetActor.id}:${damageTotal}`;
  if (applyDamageLocks.has(lockKey)) {
    return null;
  }
  if (attackMessage?.getFlag("echoes", "consequenceApplied") || attackMessage?.flags?.echoes?.attackCard?.damageState === "applied") {
    ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.alreadyApplied"));
    return null;
  }

  let result = null;
  applyDamageLocks.add(lockKey);
  try {
    const existingCard = attackMessage?.flags?.echoes?.attackCard ?? null;
    let effectiveTier = predictedTier ?? predictedSeverity;
    if (hit && !existingCard?.useAffinityRules) {
      const liveRecalc = evaluateTargetConsequencePreview(targetActor, damageTotal, {
        ...getAttackDefenseOptions(existingCard), damageType
      });
      if (liveRecalc?.tier) {
        effectiveTier = liveRecalc.tier;
      }
    }

    const defaultLethal = damageType !== "mental";
    result = await executeApplyConsequenceCore({
      targetActor,
      attackMessage,
      tier: effectiveTier,
      hit: Boolean(hit),
      damageTotal,
      damageType,
      lethal: defaultLethal,
      source: source || attackMessage?.flags?.echoes?.weaponName || "",
      description: "",
      affectedAttribute: "none",
      attackId: attackId || attackMessage?.id || "",
      createSequela: false
    });
  } finally {
    applyDamageLocks.delete(lockKey);
  }

  if (!result) return null;

  // Após o dano já aplicado e persistido, pergunta opcionalmente sobre Sequela (1 janela única para Severa/Downed)
  if (shouldPromptPostDamageSequela(result.plan)) {
    void openPostDamageSequelaPrompt({
      targetActor,
      attackMessage,
      damageType,
      source: source || attackMessage?.flags?.echoes?.weaponName || "",
      eventId: result.eventId,
      plan: result.plan
    });
  }

  return result;
}

/**
 * Abre diálogo de configuração manual (engrenagem) para ajustar e aplicar dano/Guarda/PV/Sequela/Ruptura no alvo
 * (SEM mitigação por PD; bloqueia automaticamente se o alvo estiver em `needsHpMigration`).
 */
export async function openApplyConsequenceDialog({
  targetActor,
  attackMessage = null,
  predictedSeverity = "belowMajor",
  predictedTier = null,
  hit = true,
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

  // Trava obrigatória de migração v1.0: nunca aplicar dano v1.0 em ator pendente de revisão GM
  if (targetActor.system?.migration?.needsHpMigration) {
    ui.notifications.warn(
      game.i18n.format("ECHOES.V1.blockedPendingMigration", { name: targetActor.name })
    );
    if (game.user.isGM) {
      await openLegacyHpMigrationWizard(targetActor);
    }
    return null;
  }

  // Idempotência + trava de concorrência contra duplo clique / múltiplos clientes
  const lockKey = attackMessage?.id || attackId || `${targetActor.id}:${damageTotal}`;
  if (applyDamageLocks.has(lockKey)) {
    return null;
  }
  if (attackMessage?.getFlag("echoes", "consequenceApplied") || attackMessage?.flags?.echoes?.attackCard?.damageState === "applied") {
    ui.notifications.info(game.i18n.localize("ECHOES.PhaseD.alreadyApplied"));
    return null;
  }

  applyDamageLocks.add(lockKey);
  try {
  const existingCard = attackMessage?.flags?.echoes?.attackCard ?? null;
  hit = existingCard?.hitInfo?.hit ?? attackMessage?.flags?.echoes?.hit ?? hit;
  damageType = existingCard?.damageType ?? damageType;
  damageTotal = existingCard?.damageCalc?.total ?? attackMessage?.flags?.echoes?.damageTotal ?? damageTotal;
  const defenseOptions = { ...getAttackDefenseOptions(existingCard), damageType };
  const driftInfo = detectTargetStateDrift({
    snapshot: existingCard?.targetStateSnapshot ?? null,
    liveTargetActor: targetActor,
    ...defenseOptions
  });
  let effectivePredictedTier = predictedTier ?? predictedSeverity;
  let stateDriftMessage = "";
  if (driftInfo.drifted && hit) {
    const recalculated = evaluateTargetConsequencePreview(targetActor, damageTotal, defenseOptions);
    if (recalculated) {
      effectivePredictedTier = recalculated.tier;
    }
    stateDriftMessage = game.i18n.format("ECHOES.V1.stateDriftWarning", {
      changes: driftInfo.changes.join(", ")
    });
  }

  const liveThresholds = resolveTargetThresholds(targetActor, defenseOptions);
  const livePreview = hit
    ? evaluateTargetConsequencePreview(targetActor, damageTotal, defenseOptions)
    : null;
  if (await blockUnresolvedAttack(livePreview, attackMessage, targetActor)) return null;
  const supernaturalResilience = Boolean(
    targetActor.type === "npc" && targetActor.system?.npc?.supernaturalResilience
  );

  const rawInitialTier = normalizeDamageTierInput(livePreview?.tier ?? effectivePredictedTier);
  const initialTier = rawInitialTier === "rupture"
    ? "debilitating"
    : rawInitialTier === "major" || rawInitialTier === "severe"
      ? "normal"
      : rawInitialTier === "belowMajor"
        ? "belowLr"
        : rawInitialTier;
  const tierValues = ["belowLr", "normal", "debilitating"];
  const severityOptions = tierValues.map((tierId) => ({
    value: tierId,
    label: game.i18n.localize(`ECHOES.V2.tiers.${tierId}`),
    selected: tierId === initialTier
  }));

  const defaultLethal = damageType !== "mental";
  const defaultHp = targetActor.type === "npc" ? RULES.npcHpBaseDefault : RULES.hpBaseDefault;
  const hpState = targetActor.system?.derived?.hp ?? {
    value: Number(targetActor.system?.hp?.value ?? defaultHp),
    max: Number(targetActor.system?.hp?.base ?? defaultHp)
  };
  const guardHigh = targetActor.system?.guard?.high !== false;
  const defaultPvLoss = Number(livePreview?.pvLossPreview ?? 0);

  const affectedAttributeOptions = SEQUELA_AFFECTED_ATTRIBUTES.map((attrId) => ({
    value: attrId,
    label: attrId === "none"
      ? game.i18n.localize("ECHOES.V1.sequelaAttrNone")
      : game.i18n.localize(`ECHOES.Attributes.${attrId}.label`),
    selected: attrId === "none"
  }));

  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/dialogs/apply-consequence.hbs",
    {
      targetName: resolveLiveDisplayName({ actor: targetActor, token: targetActor.token }),
      isGM: game.user.isGM,
      damageTotal,
      damageType,
      damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${damageType}`),
      targetLr: liveThresholds?.lr ?? RULES.resistanceThresholdBase,
      targetDebilitating: liveThresholds?.debilitating ?? RULES.resistanceThresholdBase * 2,
      defaultPvLoss,
      source,
      severityOptions,
      affectedAttributeOptions,
      defaultLethal,
      hpValue: hpState.value,
      hpMax: hpState.max,
      guardHigh,
      guardLabel: game.i18n.localize(guardHigh ? "ECHOES.V1.guardHighLabel" : "ECHOES.V1.guardOpenLabel"),
      hit: Boolean(hit),
      stateDriftMessage
    }
  );

  const buildPreviewSummary = (tierVal, lethalVal, pvOverrideVal) => {
    const preview = defenseOptions.useAffinityRules && hit
      ? evaluateTargetConsequencePreview(targetActor, damageTotal, {
          ...defenseOptions,
          tierOverride: tierVal === initialTier ? null : tierVal,
          pvLossOverride: pvOverrideVal === defaultPvLoss ? null : pvOverrideVal
        })
      : null;
    if (preview?.blockedReason || preview?.tier === "immune") {
      return game.i18n.localize(preview.blockedReason ? `ECHOES.Affinities.${preview.blockedReason}`
        : game.user.isGM ? "ECHOES.Affinities.noEffect" : INDIFFERENT_HIT_KEY);
    }
    const plan = applyV1DamagePlan({
      hp: hpState,
      guard: targetActor.system.guard,
      sequelas: targetActor.system.sequelas,
      downed: targetActor.system.downed,
      criticalInjuriesPending: targetActor.system.criticalInjuriesPending,
      tier: tierVal,
      lr: liveThresholds?.lr ?? RULES.resistanceThresholdBase,
      supernaturalResilience,
      pvLossOverride: pvOverrideVal,
      hit: Boolean(hit),
      damageType,
      damage: damageTotal,
      lethal: lethalVal,
      source,
      description: "",
      attackId: "",
      resolvedImpact: preview?.impact ?? null
    });

    const parts = [];
    if (plan.guardGuaranteedMajor) {
      parts.push(game.i18n.localize("ECHOES.V2.previewGuardGuaranteedHit"));
    }
    if (plan.pvLost > 0 && !(plan.isDebilitating && !supernaturalResilience)) {
      parts.push(
        game.i18n.format("ECHOES.V1.previewHpChange", {
          before: plan.hpBefore,
          after: plan.hpAfter,
          max: plan.hpMax,
          lost: plan.pvLost
        })
      );
    }
    if (plan.triggersSequela) {
      parts.push(game.i18n.localize("ECHOES.V1.previewCreatesSequela"));
    }
    if (plan.guardOpened) {
      parts.push(game.i18n.localize("ECHOES.V1.previewGuardOpened"));
    } else if (plan.guardRestored) {
      parts.push(game.i18n.localize("ECHOES.V1.previewGuardRestored"));
    }
    if (plan.triggeredDowned) {
      const mode = lethalVal
        ? game.i18n.localize("ECHOES.Header.lethal")
        : game.i18n.localize("ECHOES.PhaseD.nonLethal");
      parts.push(
        game.i18n.format("ECHOES.PhaseD.previewDowned", { mode })
      );
    }
    return parts.join(" · ") || game.i18n.localize("ECHOES.PhaseD.noChange");
  };

  const formResult = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: {
      title: `${game.i18n.localize("ECHOES.V1.applyDamageDialogTitle")} — ${resolveLiveDisplayName({ actor: targetActor, token: targetActor.token })}`
    },
    position: { width: 470 },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog?.element ?? dialog;
      if (!root?.querySelector) return;
      const sevEl = root.querySelector('[name="severity"]');
      const pvEl = root.querySelector('[name="pvLossOverride"]');
      const lethalEl = root.querySelector('[name="lethal"]');
      const previewEl = root.querySelector("[data-consequence-preview]");

      const refresh = () => {
        if (!previewEl) return;
        const tierVal = sevEl?.value || initialTier;
        const lethalVal = lethalEl ? lethalEl.checked : defaultLethal;
        const rawPv = pvEl?.value;
        const pvOverride = rawPv !== undefined && rawPv !== "" && Number.isFinite(Number(rawPv))
          ? Math.max(0, Math.trunc(Number(rawPv)))
          : null;
        previewEl.textContent = buildPreviewSummary(tierVal, lethalVal, pvOverride);
      };

      for (const el of [sevEl, pvEl, lethalEl]) {
        el?.addEventListener("change", refresh);
        el?.addEventListener("input", refresh);
      }
      refresh();

      bindDialogRenameHooks(dialog, () => {
        const liveName = resolveLiveDisplayName({ actor: targetActor, token: targetActor.token });
        const titleEl = root.querySelector(".window-title");
        if (titleEl) {
          titleEl.textContent = `${game.i18n.localize("ECHOES.V1.applyDamageDialogTitle")} — ${liveName}`;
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
          const rawPv = fd.get("pvLossOverride");
          const pvLossOverride = rawPv !== null && rawPv !== "" && Number.isFinite(Number(rawPv))
            ? Math.max(0, Math.trunc(Number(rawPv)))
            : null;
          return {
            tier: fd.get("severity") || initialTier,
            pvLossOverride,
            lethal: fd.get("lethal") === "on",
            description: String(fd.get("description") ?? "").trim(),
            affectedAttribute: normalizeSequelaAffectedAttribute(fd.get("affectedAttribute"))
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

  const result = await executeApplyConsequenceCore({
    targetActor,
    attackMessage,
    tier: formResult.tier,
    lr: liveThresholds?.lr ?? RULES.resistanceThresholdBase,
    pvLossOverride: defenseOptions.useAffinityRules && formResult.pvLossOverride === defaultPvLoss
      ? null : formResult.pvLossOverride,
    hit: Boolean(hit),
    damageTotal,
    damageType,
    lethal: formResult.lethal,
    source: source || attackMessage?.flags?.echoes?.weaponName || "",
    description: formResult.description,
    affectedAttribute: formResult.affectedAttribute ?? "none",
    attackId: attackId || attackMessage?.id || "",
    createSequela: true,
    tierOverride: defenseOptions.useAffinityRules && formResult.tier !== initialTier && tierValues.includes(formResult.tier)
      ? formResult.tier : null
  });

  if (result?.plan && shouldPromptPostDamageSequela(result.plan) && !result.plan.createdSequela) {
    void openPostDamageSequelaPrompt({
      targetActor,
      attackMessage,
      damageType,
      source: source || attackMessage?.flags?.echoes?.weaponName || "",
      eventId: result.eventId,
      plan: result.plan
    });
  }

  return result;
  } finally {
    applyDamageLocks.delete(lockKey);
  }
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
