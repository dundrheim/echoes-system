import { FORCE_LIMIT_COST, RULES, SYSTEM_ID } from "../constants.mjs";
import { resolveActorLucidity } from "./calculations.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";
import { authorizeQuerySender } from "./query-auth.mjs";

export const MANUAL_COLLAPSE_QUERY_KEY = `${SYSTEM_ID}.rollManualCollapse`;

const healthLocks = new Set();

export function isMentalHealthAuthority() {
  const user = globalThis.game?.user;
  const activeGM = globalThis.game?.users?.activeGM;
  return user?.isGM === true && (!activeGM || activeGM.id === user.id);
}

export function warnIfMentallyCollapsed(actor) {
  if (actor?.system?.mentalHealth?.collapsed !== true) return false;
  ui.notifications.warn(game.i18n.localize("ECHOES.Health.collapsedAction"));
  return true;
}

export function readMentalHealth(actor) {
  const state = actor?.system?.mentalHealth;
  return {
    affliction: state?.affliction ?? null,
    virtue: state?.virtue === true,
    collapsed: state?.collapsed === true,
    processedEvents: [...(state?.processedEvents ?? [])]
  };
}

export function describeAffliction(index) {
  if (!Number.isInteger(index) || index < 1 || index > 20) return null;
  return {
    name: game.i18n.localize(`ECHOES.Health.afflictions.${index}.name`),
    description: game.i18n.localize(`ECHOES.Health.afflictions.${index}.description`)
  };
}

export function resolveCollapseOutcome(roll) {
  if (!Number.isInteger(roll) || roll < 1 || roll > 20) throw new RangeError("Invalid collapse roll");
  if (roll === 20) return "virtue";
  return roll <= 11 ? "affliction" : "perseverance";
}

function activateVirtue(mentalHealth) {
  mentalHealth.affliction = null;
  mentalHealth.virtue = true;
}

function isExtra(actor) {
  return actor.type === "npc" && actor.system?.npc?.category === "extra";
}

export function getForceLimitPayment(actor) {
  const lucidity = resolveActorLucidity(actor);
  const state = readMentalHealth(actor);
  const cost = state.virtue ? 0 : FORCE_LIMIT_COST;
  if (!lucidity) return { allowed: false, reason: "unconfigured", cost };
  if (state.collapsed) return { allowed: false, reason: "collapsedAction", cost };
  if (lucidity.value < cost) return { allowed: false, reason: "insufficientLucidity", cost };
  if (cost > 0 && lucidity.value === cost && state.affliction != null && !isExtra(actor)) {
    return { allowed: false, reason: "rerollP03", cost };
  }
  return { allowed: true, cost };
}

async function rollAffliction() {
  const localize = (key) => game.i18n.localize(key);
  const table = new foundry.documents.RollTable({
    name: localize("ECHOES.Health.afflictionTable"),
    formula: "1d20",
    replacement: true,
    results: Array.from({ length: 20 }, (_, i) => ({
      ...describeAffliction(i + 1),
      type: "text",
      weight: 1,
      range: [i + 1, i + 1]
    }))
  });
  const { roll, results } = await table.roll({ recursive: false });
  if (results?.length !== 1) throw new Error("Invalid Echoes affliction table result");
  return { index: roll.total, roll };
}

function resolveOutcomePresentation(outcome) {
  switch (outcome) {
    case "virtue":
      return {
        labelKey: "ECHOES.Health.virtue",
        badgeClass: "is-applied",
        totalBoxClass: "is-success"
      };
    case "perseverance":
      return {
        labelKey: "ECHOES.Health.perseveranceLabel",
        badgeClass: "",
        totalBoxClass: "is-success"
      };
    case "collapsed":
      return {
        labelKey: "ECHOES.Health.collapsed",
        badgeClass: "is-alert",
        totalBoxClass: "is-failure"
      };
    case "duelAffliction":
      return {
        labelKey: "ECHOES.Health.duelAfflictionLabel",
        badgeClass: "is-alert",
        totalBoxClass: "is-failure"
      };
    case "moralBreak":
      return {
        labelKey: "ECHOES.Health.moralBreak",
        badgeClass: "is-alert",
        totalBoxClass: "is-failure"
      };
    default:
      return {
        labelKey: "ECHOES.Health.afflicted",
        badgeClass: "is-alert",
        totalBoxClass: "is-failure"
      };
  }
}

async function publishHealthResult(
  actor,
  outcome,
  rolls,
  affliction,
  visibility,
  { lucidity = null, manualAffliction = false, manualVirtue = false } = {}
) {
  if (!outcome) return;
  const escape = foundry.utils.escapeHTML;
  const summary = game.i18n.localize(`ECHOES.Health.outcomes.${outcome}`);
  const description = describeAffliction(affliction);
  const titleKey = outcome === "moralBreak"
    ? "ECHOES.Health.moralBreak"
    : manualAffliction
      ? "ECHOES.Health.manualAfflictionTitle"
      : manualVirtue ? "ECHOES.Health.manualVirtue" : "ECHOES.Health.collapseTest";
  const title = game.i18n.localize(titleKey);
  const privateMessage = outcome === "moralBreak" || actor.type === "npc";
  const presentation = resolveOutcomePresentation(outcome);
  const primaryRoll = Array.isArray(rolls) && rolls.length > 0 ? rolls[0] : null;
  const dieResult = primaryRoll?.total ?? null;
  const normalizedLuc = lucidity ?? resolveActorLucidity(actor);
  const lucidityText = normalizedLuc ? `${normalizedLuc.value}/${normalizedLuc.max}` : "";

  let content = "";
  if (typeof globalThis.foundry?.applications?.handlebars?.renderTemplate === "function") {
    try {
      content = await foundry.applications.handlebars.renderTemplate("systems/echoes/templates/chat/collapse-card.hbs", {
        actorName: actor.name,
        actorImg: actor.img || "",
        title,
        outcome,
        outcomeLabel: game.i18n.localize(presentation.labelKey),
        badgeClass: presentation.badgeClass,
        totalBoxClass: presentation.totalBoxClass,
        hasRoll: Number.isFinite(dieResult),
        dieResult,
        rollLabel: manualAffliction ? game.i18n.localize("ECHOES.Health.afflictionTable") : "1d20",
        summary,
        affliction: description,
        lucidityText
      });
    } catch {
      content = "";
    }
  }
  if (!content) {
    const details = description ? `<p><strong>${escape(description.name)}</strong> · ${escape(description.description)}</p>` : "";
    const rollLine = Number.isFinite(dieResult) ? `<p>1d20: <strong>${dieResult}</strong></p>` : "";
    content = `<div class="echoes-chat-card echoes-collapse-card"><p><strong>${escape(title)} · ${escape(actor.name)}</strong></p>${rollLine}<p>${escape(summary)}</p>${details}</div>`;
  }

  try {
    await createEchoesChatMessage({
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      content,
      rolls,
      flags: {
        echoes: {
          cardType: "mentalHealth",
          collapseCard: {
            outcome,
            dieResult: Number.isFinite(dieResult) ? dieResult : null,
            afflictionIndex: Number.isInteger(affliction) ? affliction : null,
            manualAffliction: Boolean(manualAffliction)
          }
        }
      }
    }, privateMessage ? "gmroll" : getCurrentMessageMode(), privateMessage ? null : visibility);
  } catch (error) {
    console.error("Echoes | Falha ao publicar o resultado de saúde mental.", error);
    ui.notifications.warn(game.i18n.localize("ECHOES.Health.notificationFailed"));
  }
}

/** Aplica uma perda explícita, sem executar o pipeline de dano. */
export async function applyLucidityLoss(
  actor,
  { eventId, amount, involuntary = true, forceLimit = false, duelContext = false, visibility = null } = {}
) {
  if (!isMentalHealthAuthority() || !actor?.uuid) return { applied: false, reason: "gmOnly" };
  const key = actor.uuid;
  if (healthLocks.has(key)) return { applied: false, reason: "busy" };
  if (typeof eventId !== "string" || !eventId.trim()) return { applied: false, reason: "invalid" };

  healthLocks.add(key);
  try {
    const state = readMentalHealth(actor);
    if (state.processedEvents.includes(eventId)) return { applied: false, reason: "duplicate" };
    const current = resolveActorLucidity(actor);
    if (!current) return { applied: false, reason: "unconfigured" };
    if (forceLimit) {
      const payment = getForceLimitPayment(actor);
      if (!payment.allowed) return { applied: false, reason: payment.reason };
      amount = payment.cost;
    } else if (!Number.isSafeInteger(amount) || amount <= 0) {
      return { applied: false, reason: "invalid" };
    } else if (involuntary && state.virtue) {
      return { applied: false, reason: "virtueProtected" };
    }

    const lucidity = { value: Math.max(0, current.value - amount), max: current.max };
    const mentalHealth = { ...state, processedEvents: [...state.processedEvents, eventId] };
    const rolls = [];
    let outcome = null;
    let affliction = null;
    if (amount > 0 && lucidity.value === 0) {
      if (isExtra(actor)) {
        outcome = "moralBreak";
      } else {
        const roll = await new foundry.dice.Roll("1d20").evaluate();
        rolls.push(roll);
        outcome = resolveCollapseOutcome(roll.total);
        if (outcome === "virtue") {
          activateVirtue(mentalHealth);
        } else if (duelContext && outcome === "affliction") {
          // B8 §2.6: em Duelo, Aflição no Colapso concede Golpe Decisivo ao adversário,
          // sem aplicar Aflito/Colapso e sem restaurar Lucidez.
          outcome = "duelAffliction";
        } else if (outcome === "affliction" && state.affliction != null) {
          mentalHealth.collapsed = true;
          lucidity.value = lucidity.max;
          outcome = "collapsed";
        } else if (outcome === "affliction") {
          const draw = await rollAffliction();
          rolls.push(draw.roll);
          mentalHealth.affliction = affliction = draw.index;
          mentalHealth.virtue = false;
          lucidity.value = Math.min(lucidity.max, 2);
        }
      }
    }
    const live = resolveActorLucidity(actor);
    if (!isMentalHealthAuthority() || live?.value !== current.value || live?.max !== current.max
      || JSON.stringify(readMentalHealth(actor)) !== JSON.stringify(state)) {
      return { applied: false, reason: "stateChanged" };
    }
    await actor.update({ system: { lucidity, mentalHealth } });
    await publishHealthResult(actor, outcome, rolls, affliction, visibility, { lucidity });
    return { applied: true, cost: amount, outcome, lucidity };
  } finally {
    healthLocks.delete(key);
  }
}

/**
 * Executa manualmente o Teste de Colapso (1d20) ou o sorteio direto de Aflição (1d20 na RollTable),
 * aplicando o desfecho e publicando o card narrativo no chat.
 */
export async function rollManualCollapseTest(actor, { mode = "collapse", visibility = null } = {}) {
  if (!isMentalHealthAuthority() || !actor?.uuid) return { applied: false, reason: "gmOnly" };
  const key = actor.uuid;
  if (healthLocks.has(key)) return { applied: false, reason: "busy" };

  healthLocks.add(key);
  try {
    const current = resolveActorLucidity(actor);
    if (!current) return { applied: false, reason: "unconfigured" };
    const state = readMentalHealth(actor);
    const lucidity = { value: current.value, max: current.max };
    const mentalHealth = { ...state };
    const rolls = [];
    let outcome = null;
    let affliction = null;
    const manualAffliction = mode === "affliction";
    const manualVirtue = mode === "virtue";

    if (manualVirtue) {
      if (state.virtue && state.affliction == null) return { applied: false, reason: "virtueAlreadyActive" };
      activateVirtue(mentalHealth);
      outcome = "virtue";
    } else if (isExtra(actor)) {
      outcome = "moralBreak";
    } else if (manualAffliction) {
      if (state.affliction != null) {
        mentalHealth.collapsed = true;
        lucidity.value = lucidity.max;
        outcome = "collapsed";
      } else {
        const draw = await rollAffliction();
        rolls.push(draw.roll);
        mentalHealth.affliction = affliction = draw.index;
        mentalHealth.virtue = false;
        if (lucidity.value === 0) {
          lucidity.value = Math.min(lucidity.max, 2);
        }
        outcome = "affliction";
      }
    } else {
      const roll = await new foundry.dice.Roll("1d20").evaluate();
      rolls.push(roll);
      outcome = resolveCollapseOutcome(roll.total);
      if (outcome === "virtue") {
        activateVirtue(mentalHealth);
      } else if (outcome === "affliction" && state.affliction != null) {
        mentalHealth.collapsed = true;
        lucidity.value = lucidity.max;
        outcome = "collapsed";
      } else if (outcome === "affliction") {
        const draw = await rollAffliction();
        rolls.push(draw.roll);
        mentalHealth.affliction = affliction = draw.index;
        mentalHealth.virtue = false;
        if (lucidity.value === 0) {
          lucidity.value = Math.min(lucidity.max, 2);
        }
      }
    }

    const live = resolveActorLucidity(actor);
    if (!isMentalHealthAuthority() || live?.value !== current.value || live?.max !== current.max
      || JSON.stringify(readMentalHealth(actor)) !== JSON.stringify(state)) {
      return { applied: false, reason: "stateChanged" };
    }
    await actor.update(manualVirtue ? { "system.mentalHealth": mentalHealth } : { system: { lucidity, mentalHealth } });
    await publishHealthResult(actor, outcome, rolls, affliction, visibility, {
      lucidity,
      manualAffliction,
      manualVirtue
    });
    return { applied: true, outcome, affliction, lucidity };
  } finally {
    healthLocks.delete(key);
  }
}

export function registerMentalHealthQueries() {
  if (!CONFIG?.queries) return;
  CONFIG.queries[MANUAL_COLLAPSE_QUERY_KEY] = async (payload = {}, queryOptions = {}) => {
    if (!game.user?.isGM) return { ok: false, reason: "gmOnly" };
    const { actorUuid, mode } = payload ?? {};
    const doc = actorUuid ? await fromUuid(actorUuid).catch(() => null) : null;
    const actor = doc?.actor ?? doc ?? null;
    if (!actor) return { ok: false, reason: "missingActor" };

    const auth = await authorizeQuerySender({
      payload,
      queryOptions,
      canExecute: (user) => Boolean(user.isGM || (mode !== "virtue" && actor.testUserPermission?.(user, "OWNER")))
    });
    if (!auth.ok) return { ok: false, reason: auth.reason };

    if (!auth.user?.isGM) {
      const currentLuc = resolveActorLucidity(actor);
      const currentMental = readMentalHealth(actor);
      if (!currentLuc || currentLuc.value > 0 || currentMental.collapsed) {
        return { ok: false, reason: "ineligibleCollapse" };
      }
    }

    const safeMode = ["affliction", "virtue"].includes(mode) ? mode : "collapse";
    const res = await rollManualCollapseTest(actor, { mode: safeMode });
    return { ok: Boolean(res?.applied), ...res };
  };
}

export async function expireMentalSceneConditions(actor) {
  if (!isMentalHealthAuthority() || !actor?.uuid || healthLocks.has(actor.uuid)) return false;
  const state = readMentalHealth(actor);
  if (!state.virtue && !state.collapsed && state.affliction == null) return false;
  healthLocks.add(actor.uuid);
  try {
    await actor.update({ "system.mentalHealth": { ...state, affliction: null, virtue: false, collapsed: false } });
    return true;
  } finally {
    healthLocks.delete(actor.uuid);
  }
}

/** Aplica apenas as consequências aprovadas quando a perda de VIT depende de P02. */
export async function applyMentalDebilitating(actor, { eventId, source = "" } = {}) {
  if (!isMentalHealthAuthority() || !actor?.uuid || typeof eventId !== "string" || !eventId) return null;
  const key = actor.uuid;
  if (healthLocks.has(key)) return null;
  healthLocks.add(key);
  try {
    const state = readMentalHealth(actor);
    const keyForAttack = `debilitating:${eventId}`;
    if (state.processedEvents.includes(keyForAttack)) return { duplicate: true };
    const sequela = {
      id: `mental_${eventId}`,
      description: game.i18n.localize("ECHOES.Health.mentalSequela"),
      kind: "mental",
      zone: "unlocated",
      affectedAttribute: "none",
      active: true,
      penaltyMax: RULES.sequelaMaxPenalty,
      source,
      attackId: eventId,
      createdAt: new Date().toISOString()
    };
    await actor.update({ system: {
      mentalHealth: { ...state, collapsed: true, processedEvents: [...state.processedEvents, keyForAttack] },
      sequelas: [...(actor.system.sequelas ?? []), sequela]
    } });
    return { applied: true };
  } finally {
    healthLocks.delete(key);
  }
}

// Os mesmos locks das perdas convencionais protegem o lote inteiro, inclusive a rolagem de Aflição.
export async function applyDuelLabMentalTransition(actor, plan) {
  return applyDuelLabMentalBatch([{ actor, plan }]);
}

export async function applyDuelLabMentalBatch(entries, settingUpdate = null) {
  const keys = new Set(entries.map(({ actor }) => actor.uuid));
  if (!isMentalHealthAuthority() || keys.size !== entries.length || !keys.size ||
      entries.some(({ actor, plan }) => !actor.uuid || actor.uuid !== plan.actorUuid || actor.isToken ||
        isExtra(actor) || healthLocks.has(actor.uuid))) throw new Error("Duelista indisponível");
  for (const key of keys) healthLocks.add(key);
  try {
    const updates = [];
    const unchanged = [];
    for (const { actor, plan, expected } of entries) {
      const current = resolveActorLucidity(actor);
      const state = readMentalHealth(actor);
      if (state.processedEvents.includes(plan.eventId)) continue;
      const snapshot = JSON.stringify([current, state]);
      if (!current || state.collapsed || (expected && snapshot !== expected) ||
          !plan.eventId?.startsWith("duel-lab:") || ![1, 2].includes(plan.betCost) ||
          current.value < plan.betCost) throw new Error("Ficha alterada ou aposta inválida");
      unchanged.push(() => snapshot === JSON.stringify([resolveActorLucidity(actor), readMentalHealth(actor)]));
      let value = current.value - plan.betCost;
      let result = null;
      if (!value) {
        const outcome = resolveCollapseOutcome(plan.collapseRoll);
        if (outcome === "virtue") {
          result = "virtude";
          if (plan.virtuePolicy === "generalPlusOne") activateVirtue(state);
        } else if (outcome === "perseverance") result = "perseverança";
        else if (state.affliction != null) {
          result = "colapso";
          state.collapsed = true;
          value = current.max;
        } else {
          result = "aflição";
          state.affliction = (await rollAffliction()).index;
          state.virtue = false;
          value = Math.min(2, current.max);
        }
      } else if (plan.collapseRoll != null) throw new Error("Colapso indevido");
      if (result !== plan.collapseResult || value !== plan.newLuc) throw new Error("Transição mental divergente");
      state.processedEvents.push(plan.eventId);
      updates.push({ _id: actor.id, "system.lucidity": { value, max: current.max }, "system.mentalHealth": state });
    }
    if (!updates.length) return { applied: false, reason: "duplicate" };
    if (updates.length !== entries.length || !isMentalHealthAuthority() || !unchanged.every(check => check())) {
      throw new Error("Ficha alterada durante a troca");
    }
    const operations = [{ action: "update", documentName: "Actor", updates }];
    if (settingUpdate) operations.push({ action: "update", documentName: "Setting", updates: [settingUpdate] });
    const results = await foundry.documents.modifyBatch(operations);
    if (results[0]?.length !== entries.length || (settingUpdate && results[1]?.length !== 1)) {
      throw new Error("Gravação da troca recusada");
    }
    return { applied: true };
  } finally {
    for (const key of keys) healthLocks.delete(key);
  }
}
