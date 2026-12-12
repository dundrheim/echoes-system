import { RULES, SYSTEM_ID } from "../constants.mjs";
import { isAttackNatureSupported } from "./attack-modes.mjs";
import { applyDeathSaveOutcome, evaluateDeathSaveDie, renderDeathSaveCardHtml } from "./death-saves.mjs";
import {
  evaluateCheckResult,
  evaluateNatural2d10Faces,
  formatSigned,
  getDifficultyMeta,
  isLegacy2d6ChatMessage
} from "./rolls.mjs";
import {
  buildDamageBreakdownEntries,
  buildTargetStateSnapshot,
  calculateDamage,
  calculateHit,
  evaluateTargetConsequencePreview,
  formatResolvedDamageSummary,
  renderAttackCardContent,
  resolveAttackDamageFormula,
  resolveTargetDefense,
  resolveTargetThresholds,
  serializeRollsForChatUpdate
} from "./combat.mjs";

/**
 * Etapa 2.5 — Serviço de Rerrolagem pelo GM NO MESMO CARD (`ChatMessage` in-place — Foundry VTT v14):
 *
 * Requisito inequívoco:
 * - Atualiza o MESMO documento `ChatMessage` via `message.update({ content, rolls, flags })`.
 * - Mantém o MESMO `ChatMessage.id`, a MESMA posição no chat e ZERO mensagens novas criadas!
 * - Preserva `whisper`, `blind`, `author`, `speaker`, tipo do card e permissões sem vazar dados privados.
 * - Mantém histórico auditável em `flags.echoes.gmRerollHistory` (consultável somente pelo GM).
 * - Ataque com dano pendente (não aplicado):
 *   * Rerrolar ataque invalida dano/Shifts/gravidade obsoletos no mesmo card e retorna ao estado `notRolled`.
 *   * Rerrolar dano preserva o ataque/Shifts e recalcula apenas os derivados de dano no mesmo card.
 * - Ataque/dano já aplicado: exige confirmação explícita do GM, NÃO estorna nem reaplica automaticamente,
 *   registra `manualReconciliationNeeded: true` e mantém `Aplicar dano` bloqueado.
 * - Death Save pelo GM custa 0 PD.
 * - Trava de concorrência por `message.id` impede duplo clique e sobrescritas concorrentes.
 */

const activeRerollLocks = new Set();

const REROLLABLE_ECHOES_CARD_TYPES = new Set([
  "check",
  "npcCheck",
  "attack",
  "damageManual",
  "deathSave",
  "initiative"
]);

/**
 * Avalia se uma ChatMessage pertence ao sistema Echoes e é elegível para "Rerrolar (GM)".
 * Nunca assume que mensagens de outros módulos ou cards sem rolagem real são rerroláveis.
 */
export function canUserGmRerollMessage(message, { isGM = false } = {}) {
  if (!isGM || !message) return false;
  const flags = message.flags?.[SYSTEM_ID];
  if (!flags || !flags.cardType) return false;
  if (!REROLLABLE_ECHOES_CARD_TYPES.has(flags.cardType)) return false;
  const rolls = message.rolls;
  return Array.isArray(rolls) && rolls.length > 0;
}

/**
 * Extrai a visibilidade exata de uma ChatMessage v14 para auditoria/preservação de privacidade.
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
 * Determina o estado de efeitos aplicados / reconciliação de uma mensagem antes da rerrolagem.
 */
export function inspectRerollReconciliationCapability(message) {
  const flags = message?.flags?.[SYSTEM_ID] ?? {};
  const cardType = flags.cardType ?? "generic";

  if (isLegacy2d6ChatMessage(message)) {
    return {
      hasAppliedEffects: false,
      canSafelyReconcile: false,
      legacyBlocked: true,
      kind: cardType,
      reason: "legacy2d6Blocked"
    };
  }

  if (cardType === "deathSave" && flags.deathSaveBeforeSnapshot && flags.actorUuid) {
    return {
      hasAppliedEffects: true,
      canSafelyReconcile: true,
      kind: "deathSave",
      reason: null
    };
  }

  if (flags.consequenceApplied || flags.attackCard?.damageState === "applied") {
    return {
      hasAppliedEffects: true,
      canSafelyReconcile: false,
      kind: "appliedAttack",
      reason: "manualReconciliationRequired"
    };
  }

  if (cardType === "consequence" || cardType === "consequenceResult" || cardType === "duelExchange") {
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

/**
 * Função pura: constrói a entrada auditável de histórico de rerrolagem do GM.
 */
export function buildGmRerollHistoryEntry({
  id,
  rollType,
  rollIndex = 0,
  formula = "",
  previousTotal = 0,
  previousFaces = [],
  newTotal = 0,
  newFaces = [],
  gmUserId = null,
  gmUserName = "GM",
  manualReconciliationNeeded = false,
  note = ""
} = {}) {
  return {
    id: id || `gmrr_${Date.now().toString(36)}`,
    rollType: String(rollType || "generic"),
    rollIndex: Math.trunc(Number(rollIndex) || 0),
    formula: String(formula || ""),
    previousTotal: Number(previousTotal) || 0,
    previousFaces: Array.isArray(previousFaces) ? [...previousFaces] : [],
    newTotal: Number(newTotal) || 0,
    newFaces: Array.isArray(newFaces) ? [...newFaces] : [],
    gmUserId: gmUserId ?? null,
    gmUserName: String(gmUserName || "GM"),
    timestamp: new Date().toISOString(),
    manualReconciliationNeeded: Boolean(manualReconciliationNeeded),
    note: String(note || "")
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

async function resolveActorFromCard(card) {
  if (!card) return null;
  if (card.targetTokenUuid) {
    try {
      const td = await fromUuid(card.targetTokenUuid);
      if (td?.actor) return td.actor;
    } catch {
      // fallback abaixo
    }
  }
  if (card.targetActorUuid) {
    try {
      const doc = await fromUuid(card.targetActorUuid);
      if (doc?.actor) return doc.actor;
      if (doc) return doc;
    } catch {
      // fallback abaixo
    }
  }
  if (card.targetActorId) {
    return game.actors?.get(card.targetActorId) ?? null;
  }
  return null;
}

/**
 * Executa rerrolagem autoritativa do GM IN-PLACE sobre o MESMO `ChatMessage`.
 * JAMAIS cria uma segunda mensagem de chat.
 */
export async function gmRerollChatMessage(
  message,
  {
    rollIndex = null,
    mode = null,
    skipDialog = false,
    confirmApplied = false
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
  // Decisão D2 (M1.5): bloquear rerrolagem de cards históricos 2d6 preservando seu conteúdo
  if (isLegacy2d6ChatMessage(message)) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V3.legacy2d6RerollBlocked"));
    return null;
  }

  if (activeRerollLocks.has(message.id)) {
    return null;
  }
  activeRerollLocks.add(message.id);

  try {
    const flags = foundry.utils.deepClone(message.flags?.[SYSTEM_ID] ?? {});
    const cardType = flags.cardType ?? "generic";
    if ((cardType === "attack" || cardType === "damageManual")
      && !isAttackNatureSupported(flags.attackCard?.damageType ?? flags.damageType)) {
      ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.invalid"));
      return null;
    }
    const rolls = Array.from(message.rolls ?? []);
    const capability = inspectRerollReconciliationCapability(message);
    const visibility = extractMessageVisibility(message);
    const isAppliedAttack = Boolean(flags.consequenceApplied || flags.attackCard?.damageState === "applied");

    // Para cards de ataque com dano + dado crítico (3 rolagens), só expomos 0=Ataque e 1=Dano para escolha
    const selectableRolls = cardType === "attack" && rolls.length > 2 ? rolls.slice(0, 2) : rolls;
    let chosenIndex = rollIndex !== null && rollIndex !== undefined ? rollIndex : 0;
    let chosenMode = mode || "inplace";

    // Confirmação obrigatória se ataque/dano já foi aplicado!
    if (isAppliedAttack && !confirmApplied) {
      if (skipDialog) {
        // Exige confirmação explícita mesmo por chamada direta quando já aplicado
        const confirmed = await foundry.applications.api.DialogV2.confirm({
          classes: ["echoes-sheet", "echoes-dialog"],
          window: { title: game.i18n.localize("ECHOES.V1.gmRerollAppliedConfirmTitle") },
          content: `<p>${game.i18n.localize("ECHOES.V1.gmRerollAppliedConfirmBody")}</p>`,
          rejectClose: false
        });
        if (!confirmed) return null;
      }
    }

    const needsDialog = !skipDialog && (selectableRolls.length > 1 || isAppliedAttack || capability.kind === "deathSave");
    if (needsDialog) {
      const rollOptionsHtml = selectableRolls
        .map((r, i) => `<option value="${i}" ${i === chosenIndex ? "selected" : ""}>${foundry.utils.escapeHTML(buildRollOptionLabel(r, i, cardType))}</option>`)
        .join("");

      const appliedWarningHtml = isAppliedAttack
        ? `
          <div class="echoes-card echoes-drift-alert" data-testid="gm-reroll-applied-warning">
            <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
            <span>${game.i18n.localize("ECHOES.V1.gmRerollAppliedConfirmBody")}</span>
          </div>
        `
        : "";

      const dsReconcileHtml = capability.kind === "deathSave" && capability.canSafelyReconcile
        ? `
          <label class="echoes-field">
            <span>${game.i18n.localize("ECHOES.V1.gmRerollModeLabel")}</span>
            <select name="rerollMode" data-testid="gm-reroll-mode">
              <option value="replace">${game.i18n.localize("ECHOES.V1.gmRerollModeReplace")}</option>
              <option value="inplace">${game.i18n.localize("ECHOES.V1.gmRerollModeCompare")}</option>
            </select>
          </label>
          <p class="echoes-muted-note">${game.i18n.localize("ECHOES.V1.gmRerollDeathSaveZeroPd")}</p>
        `
        : `<input type="hidden" name="rerollMode" value="inplace" />`;

      const dialogContent = `
        <div class="echoes-dialog-form" data-testid="gm-reroll-dialog">
          ${appliedWarningHtml}
          ${selectableRolls.length > 1
            ? `
              <label class="echoes-field">
                <span>${game.i18n.localize("ECHOES.V1.gmRerollSelectRoll")}</span>
                <select name="rollIndex" data-testid="gm-reroll-index">
                  ${rollOptionsHtml}
                </select>
              </label>
            `
            : `<input type="hidden" name="rollIndex" value="0" />`}
          ${dsReconcileHtml}
        </div>
      `;

      const picked = await foundry.applications.api.DialogV2.wait({
        classes: ["echoes-sheet", "echoes-dialog"],
        window: { title: game.i18n.localize("ECHOES.V1.gmRerollDialogTitle") },
        position: { width: 450 },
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
                rollIndex: Math.max(0, Math.min(selectableRolls.length - 1, Math.trunc(Number(fd.get("rollIndex") ?? 0)))),
                mode: String(fd.get("rerollMode") || "inplace")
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

    const safeIndex = Math.max(0, Math.min(selectableRolls.length - 1, Math.trunc(Number(chosenIndex) || 0)));
    const sourceRoll = rolls[safeIndex];
    let formula = String(sourceRoll?.formula || RULES.resolutionDice);
    let attackDamageFormulaInfo = null;
    if (cardType === "attack" && flags.attackCard && safeIndex === 1) {
      const baseDmgFormula = (flags.attackCard.weaponDamageFormula || flags.attackCard.damageFormula || formula).trim();
      attackDamageFormulaInfo = resolveAttackDamageFormula(baseDmgFormula, {
        isCritical: Boolean(flags.attackCard.isNaturalCrit)
      });
      formula = attackDamageFormulaInfo.effectiveFormula;
    }
    const previousTotal = Number(sourceRoll?.total ?? 0);
    const previousFaces = extractFacesFromRoll(sourceRoll);

    const newRoll = new foundry.dice.Roll(formula);
    await newRoll.evaluate();
    const newFaces = extractFacesFromRoll(newRoll);

    const history = Array.isArray(flags.gmRerollHistory) ? foundry.utils.deepClone(flags.gmRerollHistory) : [];
    const rerollRequestId = `gmrr_${foundry.utils.randomID(8)}`;

    let updatedContent = message.content;
    let nextRolls = [...rolls];
    let reconciledActorUuid = null;
    let manualReconciliationNeeded = isAppliedAttack;
    let historyNote = "";
    let rollTypeLabel = cardType;

    // ------------------------------------------------------------------
    // 1. CARD DE ATAQUE (Ataque ou Dano no MESMO ChatMessage)
    // ------------------------------------------------------------------
    if (cardType === "attack" && flags.attackCard) {
      const card = foundry.utils.deepClone(flags.attackCard);
      const targetActor = card.hasTarget ? await resolveActorFromCard(card) : null;

      if (safeIndex === 0) {
        rollTypeLabel = "attack";
        const natEval = evaluateNatural2d10Faces(newFaces);

        const targetDefenseInfo = targetActor
          ? resolveTargetDefense(targetActor, {
              damageType: card.damageType || "physical",
              defenseOverride: card.defenseOverride ?? null
            })
          : card.targetDefenseInfo ?? null;
        const effectiveLethality = card.effectiveLethality ?? card.maxShiftBonus ?? RULES.defaultLethality;

        const hitInfo = calculateHit({
          attackTotal: newRoll.total,
          targetDefense: targetDefenseInfo?.total ?? null,
          lethality: effectiveLethality,
          isNaturalCrit: natEval.isNaturalCrit,
          isNaturalFumble: natEval.isNaturalFumble
        });

        const targetGuardOpenOnMiss = Boolean(
          targetActor
          && hitInfo.hasTarget
          && hitInfo.hit === false
          && targetActor.system?.guard?.high === false
          && !targetActor.system?.guard?.ignoreGuard
        );

        card.attackFaces = newFaces;
        card.attackTotal = newRoll.total;
        card.hitInfo = hitInfo;
        card.targetDefenseInfo = targetDefenseInfo;
        card.isNaturalCrit = natEval.isNaturalCrit;
        card.isNaturalFumble = natEval.isNaturalFumble;
        card.naturalSum = natEval.naturalSum;
        card.naturalCritMissed = false;
        card.autoHitBelowDefense = Boolean(hitInfo.autoHitBelowDefense);
        card.critBonusFormula = null;
        card.targetGuardOpenOnMiss = targetGuardOpenOnMiss;
        card.resolutionEngine = RULES.resolutionDice;

        if (!isAppliedAttack) {
          // Etapa 2.5 §4: Rerrolar ataque antes de aplicar INVALIDA dano pendente obsoleto
          // e permite rolar o dano novamente no MESMO card!
          card.damageState = "notRolled";
          card.hasDamage = false;
          card.damageFaces = [];
          card.critDamageFaces = [];
          card.critDamageTotal = 0;
          card.isCriticalDamage = false;
          card.damageCalc = null;
          card.damageBreakdown = [];
          card.consequencePreview = null;
          card.isUntargetedDeferred = Boolean(!card.hasTarget);
          card.canRollDeferredDamage = Boolean(!natEval.isNaturalFumble && (!card.hasTarget || hitInfo.hit === true));
          card.resolvedSummary = formatResolvedDamageSummary({
            damageTotal: null,
            hasTarget: Boolean(card.hasTarget),
            hit: hitInfo.hit,
            consequencePreview: null,
            targetGuardOpenOnMiss
          });
          card.canApplyConsequence = Boolean(card.hasTarget && targetGuardOpenOnMiss);
          nextRolls = [newRoll];

          flags.damageState = "notRolled";
          flags.damageTotal = null;
          flags.critDamageTotal = 0;
          flags.isCriticalDamage = false;
          flags.predictedTier = targetGuardOpenOnMiss ? "miss" : null;
          flags.predictedSeverity = targetGuardOpenOnMiss ? "miss" : null;
          flags.isCritical = false;

          if (flags.untargetedAttackSnapshot) {
            flags.untargetedAttackSnapshot = {
              ...flags.untargetedAttackSnapshot,
              state: "ATTACK_ROLLED_UNTARGETED",
              attackTotal: newRoll.total,
              naturalFaces: natEval.naturalFaces,
              isNaturalCrit: natEval.isNaturalCrit,
              isNaturalFumble: natEval.isNaturalFumble,
              critBonusFormula: null,
              damageMessageId: null
            };
          }
          historyNote = "Ataque rerrolado: dano pendente anterior invalidado.";
        } else {
          // Já aplicado: NÃO reabilita Aplicar dano e NÃO altera PV/Guarda/Sequela!
          card.damageState = "applied";
          card.canApplyConsequence = false;
          nextRolls[0] = newRoll;
          historyNote = game.i18n.localize("ECHOES.V1.gmRerollManualReconcileFlag");
        }

        card.gmRerollCount = history.length + 1;
        card.gmRerollLastAt = new Date().toISOString();

        flags.resolutionEngine = RULES.resolutionDice;
        flags.rulesVersion = "3.0";
        flags.hit = hitInfo.hit;
        flags.shifts = hitInfo.shifts;
        flags.naturalFaces = natEval.naturalFaces;
        flags.naturalSum = natEval.naturalSum;
        flags.isNaturalCrit = natEval.isNaturalCrit;
        flags.isNaturalFumble = natEval.isNaturalFumble;
        flags.critBonusFormula = null;
        flags.targetGuardOpenOnMiss = targetGuardOpenOnMiss;
        flags.attackCard = card;

        updatedContent = await renderAttackCardContent(card);
      } else {
        // safeIndex === 1: Rerrolar APENAS O DANO preservando resultado do ataque e Shifts (v3.0 dobra dados elegíveis se crítico)
        rollTypeLabel = "damage";
        const isCriticalDamage = Boolean(attackDamageFormulaInfo?.doubledDice);
        const effectiveDamageFormula = attackDamageFormulaInfo?.effectiveFormula || card.damageFormula || card.weaponDamageFormula || formula;

        const shifts = card.hasTarget ? (Number(card.hitInfo?.shifts) || 0) : 0;
        const effectiveLethality = card.effectiveLethality ?? card.maxShiftBonus ?? RULES.defaultLethality;
        const damageCalc = calculateDamage({
          weaponRollTotal: newRoll.total,
          flatDamageBonus: card.weaponFlatDamageBonus ?? 0,
          shifts,
          lethality: effectiveLethality,
          surprise: false,
          manifestationDamageBonus: card.damageModsTotal ?? 0,
          situationalDamageBonus: card.situationalDamageBonus ?? 0,
          critBonusTotal: 0
        });

        const damageBreakdown = buildDamageBreakdownEntries({
          damageFormula: effectiveDamageFormula,
          damageCalc,
          hasTarget: Boolean(card.hasTarget),
          shifts,
          effectiveLethality,
          baseLethality: card.baseLethality ?? card.baseShiftCap ?? RULES.defaultLethality,
          lethalityBonus: card.lethalityBonus ?? card.shiftCapBonus ?? 0,
          critBonusFormula: null,
          isCriticalDamage,
          damageModsApplied: card.damageModsApplied ?? []
        });

        let consequencePreview = null;
        let targetThresholdsInfo = card.targetThresholdsInfo ?? null;
        let targetStateSnapshot = card.targetStateSnapshot ?? null;
        if (targetActor) {
          targetThresholdsInfo = resolveTargetThresholds(targetActor, {
            damageType: card.damageType || "physical",
            weaponCategory: card.weaponCategory || "firearm",
            armorApplicable: card.armorApplicable !== false
          });
          consequencePreview = evaluateTargetConsequencePreview(targetActor, damageCalc.total, {
            damageType: card.damageType || "physical",
            weaponCategory: card.weaponCategory || "firearm",
            armorApplicable: card.armorApplicable !== false
          });
          if (!isAppliedAttack) {
            targetStateSnapshot = buildTargetStateSnapshot(targetActor, {
              damageType: card.damageType || "physical",
              weaponCategory: card.weaponCategory || "firearm",
              armorApplicable: card.armorApplicable !== false
            });
          }
        }

        const resolvedSummary = formatResolvedDamageSummary({
          damageTotal: damageCalc.total,
          hasTarget: Boolean(targetActor),
          hit: card.hitInfo?.hit,
          consequencePreview,
          targetGuardOpenOnMiss: false
        });

        card.damageFormula = effectiveDamageFormula;
        card.isCriticalDamage = isCriticalDamage;
        card.damageFaces = newFaces;
        card.critBonusFormula = null;
        card.critDamageFaces = [];
        card.critDamageTotal = 0;
        card.damageCalc = damageCalc;
        card.damageBreakdown = damageBreakdown;
        card.targetThresholdsInfo = targetThresholdsInfo;
        card.targetStateSnapshot = targetStateSnapshot;
        card.consequencePreview = consequencePreview;
        card.resolvedSummary = resolvedSummary;
        card.damageState = isAppliedAttack ? "applied" : "damageRolled";
        card.canApplyConsequence = isAppliedAttack ? false : Boolean(targetActor && resolvedSummary.showApplyButton);
        card.gmRerollCount = history.length + 1;
        card.gmRerollLastAt = new Date().toISOString();

        nextRolls = [rolls[0], newRoll];

        flags.damageTotal = damageCalc.total;
        flags.critBonusFormula = null;
        flags.critDamageTotal = 0;
        flags.isCriticalDamage = isCriticalDamage;
        flags.predictedTier = consequencePreview?.tier ?? null;
        flags.predictedSeverity = consequencePreview?.severity ?? null;
        flags.isCritical = Boolean(consequencePreview?.isRupture || consequencePreview?.isCritical);
        flags.attackCard = card;
        if (isAppliedAttack) {
          historyNote = game.i18n.localize("ECHOES.V1.gmRerollManualReconcileFlag");
        }

        updatedContent = await renderAttackCardContent(card);
      }

    // ------------------------------------------------------------------
    // 2. CARD DE TESTE 2D10 (PC ou NPC)
    // ------------------------------------------------------------------
    } else if ((cardType === "check" || cardType === "npcCheck") && flags.checkCard) {
      rollTypeLabel = cardType;
      const checkCard = foundry.utils.deepClone(flags.checkCard);
      const natEval = evaluateNatural2d10Faces(newFaces);
      const finalTotal = newRoll.total;
      const evaluation = evaluateCheckResult(finalTotal, checkCard.difficulty ?? null, {
        isNaturalCrit: natEval.isNaturalCrit,
        isNaturalFumble: natEval.isNaturalFumble
      });
      const diffMeta = getDifficultyMeta(evaluation.difficulty);

      const nextBreakdown = Array.isArray(checkCard.baseBreakdown)
        ? foundry.utils.deepClone(checkCard.baseBreakdown)
        : (Array.isArray(checkCard.breakdown) ? checkCard.breakdown.filter((b) => !b.isCritBonus) : []);

      checkCard.faces = newFaces;
      checkCard.naturalSum = natEval.naturalSum;
      checkCard.critBonusFaces = [];
      checkCard.isNaturalCrit = natEval.isNaturalCrit;
      checkCard.isNaturalFumble = natEval.isNaturalFumble;
      checkCard.autoSuccessBelowDifficulty = evaluation.autoSuccessBelowDifficulty;
      checkCard.critBonusFormula = null;
      checkCard.critBonusTotal = 0;
      checkCard.total = finalTotal;
      checkCard.breakdown = nextBreakdown;
      checkCard.hasDifficulty = evaluation.hasDifficulty;
      checkCard.difficulty = evaluation.difficulty;
      checkCard.difficultyLabel = game.i18n.localize(diffMeta.labelKey);
      checkCard.success = evaluation.success;
      checkCard.shifts = evaluation.shifts;
      checkCard.hasGmReroll = true;
      checkCard.resolutionEngine = RULES.resolutionDice;
      if (flags.pdRerolled) {
        checkCard.canRerollWithPd = false;
      }

      updatedContent = await foundry.applications.handlebars.renderTemplate(
        "systems/echoes/templates/chat/roll-card.hbs",
        checkCard
      );
      nextRolls = [newRoll];

      flags.resolutionEngine = RULES.resolutionDice;
      flags.rulesVersion = "3.0";
      flags.baseTotal = newRoll.total;
      flags.critBonusTotal = 0;
      flags.total = finalTotal;
      flags.naturalFaces = natEval.naturalFaces;
      flags.naturalSum = natEval.naturalSum;
      flags.isNaturalCrit = natEval.isNaturalCrit;
      flags.isNaturalFumble = natEval.isNaturalFumble;
      flags.critBonusFormula = null;
      flags.success = evaluation.success;
      flags.shifts = evaluation.shifts;
      flags.checkCard = checkCard;

    // ------------------------------------------------------------------
    // 3. CARD DE DEATH SAVE (1d20 puro, custo 0 PD — suporta pendente e registrado)
    // ------------------------------------------------------------------
    } else if (cardType === "deathSave") {
      rollTypeLabel = "deathSave";
      nextRolls = [newRoll];

      const isPending = flags.registered === false;
      const actorDoc = flags.actorUuid ? await fromUuid(flags.actorUuid).catch(() => null) : null;
      const actor = actorDoc?.actor ?? actorDoc ?? (flags.actorId ? game.actors?.get(flags.actorId) : null);

      let nextDsSummary = null;
      if (isPending) {
        const liveSaves = actor?.system?.deathSaves ?? { successes: 0, failures: 0, stabilized: false, dead: false };
        nextDsSummary = applyDeathSaveOutcome(liveSaves, newRoll.total);
      } else if (chosenMode === "replace" && capability.canSafelyReconcile && actor && flags.deathSaveBeforeSnapshot) {
        const beforeDs = foundry.utils.deepClone(flags.deathSaveBeforeSnapshot);
        const nextDs = applyDeathSaveOutcome(beforeDs, newRoll.total);
        await actor.update({ "system.deathSaves": nextDs.next });
        reconciledActorUuid = actor.uuid;
        nextDsSummary = nextDs;
        historyNote = game.i18n.format("ECHOES.V1.gmRerollDeathSaveReconciled", {
          name: actor.name,
          die: newRoll.total,
          successes: nextDs.next.successes,
          failures: nextDs.next.failures
        });
      } else {
        manualReconciliationNeeded = true;
      }

      const evalDie = evaluateDeathSaveDie(newRoll.total);
      const outcome = nextDsSummary?.evaluation?.outcome ?? evalDie.outcome;
      const speakerName = flags.actorName || actor?.name || message.speaker?.alias || "—";
      const isPc = actor ? actor.type === "character" : Boolean(flags.isPc);
      const currentPd = isPc && actor ? (Number(actor.system?.determination?.value) || 0) : 0;

      flags.dieResult = newRoll.total;
      flags.outcome = outcome;
      flags.successes = nextDsSummary?.next?.successes ?? flags.successes ?? 0;
      flags.failures = nextDsSummary?.next?.failures ?? flags.failures ?? 0;
      flags.stabilized = Boolean(nextDsSummary?.next?.stabilized);
      flags.dead = Boolean(nextDsSummary?.next?.dead);

      updatedContent = await renderDeathSaveCardHtml({
        actorName: speakerName,
        actorImg: flags.actorImg || actor?.img || "",
        dieResult: newRoll.total,
        outcome,
        successes: flags.successes,
        failures: flags.failures,
        stabilized: flags.stabilized,
        dead: flags.dead,
        registered: !isPending,
        rerolledWithPd: Boolean(flags.rerolledWithPd),
        hasGmReroll: true,
        isPc,
        currentPd
      });

    // ------------------------------------------------------------------
    // 4. OUTROS CARDS ECHOES COM ROLL (damageManual, initiative, etc.)
    // ------------------------------------------------------------------
    } else {
      nextRolls[safeIndex] = newRoll;
      // Atualiza total exibido no card HTML mantendo o mesmo ChatMessage
      const container = document.createElement("div");
      container.innerHTML = String(message.content || "");
      const totalEl = container.querySelector(".echoes-chat-total-value");
      if (totalEl) totalEl.textContent = String(newRoll.total);
      const facesWrap = container.querySelector(".echoes-chat-faces");
      if (facesWrap && newFaces.length > 0) {
        facesWrap.replaceChildren();
        for (const f of newFaces) {
          const sp = document.createElement("span");
          sp.className = "echoes-die-face";
          sp.textContent = String(f);
          facesWrap.appendChild(sp);
        }
      }
      updatedContent = container.innerHTML || message.content;
    }

    const entry = buildGmRerollHistoryEntry({
      id: rerollRequestId,
      rollType: rollTypeLabel,
      rollIndex: safeIndex,
      formula,
      previousTotal,
      previousFaces,
      newTotal: newRoll.total,
      newFaces,
      gmUserId: game.user.id,
      gmUserName: game.user.name,
      manualReconciliationNeeded,
      note: historyNote
    });
    history.push(entry);

    flags.gmRerollHistory = history;
    flags.gmRerolled = true;
    flags.gmRerollLast = entry;

    // Atualização atômica IN-PLACE no MESMO ChatMessage (ZERO segunda mensagem!)
    // Preserva whisper, blind, author, speaker e ChatMessage.id!
    try {
      await message.update({
        content: updatedContent,
        rolls: serializeRollsForChatUpdate(nextRolls),
        [`flags.${SYSTEM_ID}`]: flags
      });
    } catch (err) {
      console.error("Echoes | Falha ao atualizar ChatMessage na rerrolagem do GM:", err);
      ui.notifications.error(`Falha ao rerrolar no mesmo card: ${err.message}`);
      return null;
    }

    return {
      message,
      newMessage: message, // compatibilidade: é estritamente a MESMA mensagem!
      sameMessageId: message.id,
      newRoll,
      mode: chosenMode,
      rollIndex: safeIndex,
      previousTotal,
      nextTotal: newRoll.total,
      visibility,
      reconciledActorUuid,
      manualReconciliationNeeded,
      historyEntry: entry,
      historyCount: history.length
    };
  } finally {
    activeRerollLocks.delete(message.id);
  }
}

/**
 * Abre visualizador auditável de histórico de rerrolagens (ESTRICTAMENTE GM).
 */
export async function openGmRerollHistoryDialog(message) {
  if (!game.user?.isGM || !message) return null;
  const history = message.getFlag(SYSTEM_ID, "gmRerollHistory");
  if (!Array.isArray(history) || history.length === 0) return null;

  const rowsHtml = history
    .map((h, idx) => {
      const prevFaces = Array.isArray(h.previousFaces) && h.previousFaces.length ? `[${h.previousFaces.join(", ")}]` : "";
      const nextFaces = Array.isArray(h.newFaces) && h.newFaces.length ? `[${h.newFaces.join(", ")}]` : "";
      const reconcileBadge = h.manualReconciliationNeeded
        ? `<div class="echoes-item-meta">⚠ ${foundry.utils.escapeHTML(h.note || game.i18n.localize("ECHOES.V1.gmRerollManualReconcileFlag"))}</div>`
        : h.note
          ? `<div class="echoes-item-meta">${foundry.utils.escapeHTML(h.note)}</div>`
          : "";
      return `
        <li class="echoes-card" data-testid="gm-reroll-history-item-${idx}">
          <div>
            <strong>#${idx + 1} (${foundry.utils.escapeHTML(h.rollType)})</strong> ·
            <code>${foundry.utils.escapeHTML(h.formula)}</code>
          </div>
          <div>
            ${h.previousTotal} ${foundry.utils.escapeHTML(prevFaces)} → <strong>${h.newTotal}</strong> ${foundry.utils.escapeHTML(nextFaces)}
          </div>
          <div class="echoes-item-meta">
            ${foundry.utils.escapeHTML(h.gmUserName)} · ${foundry.utils.escapeHTML(h.timestamp)}
          </div>
          ${reconcileBadge}
        </li>
      `;
    })
    .join("");

  return foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: game.i18n.localize("ECHOES.V1.gmRerollHistoryTitle") },
    position: { width: 460 },
    content: `<div class="echoes-dialog-form" data-testid="gm-reroll-history-dialog"><ul class="echoes-item-list">${rowsHtml}</ul></div>`,
    rejectClose: false,
    buttons: [
      {
        action: "close",
        label: game.i18n.localize("ECHOES.Common.close"),
        default: true
      }
    ]
  });
}

/**
 * Registra a opção "Rerrolar (GM)" no menu de contexto de mensagens do Chat (Foundry VTT v14).
 * Preserva integralmente todas as opções nativas do Foundry e filtra apenas cards Echoes rerroláveis.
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
