import { chatView } from "./presentation.mjs";
import { SYSTEM_ID, DUEL_LAB_SETTING_FLAG as FLAG, DUEL_LAB_STATE_KEY as KEY } from "../../constants.mjs";
import { authorizeQuerySender } from "../query-auth.mjs";
import { createEchoesChatMessage } from "../chat.mjs";
import { collectActiveManifestationModifiers, resolveStackedModifiers } from "../modifiers.mjs";
import { applyDuelLabMentalBatch, isMentalHealthAuthority, readMentalHealth } from "../mental-health.mjs";
import { resolveActorLucidity } from "../calculations.mjs";
import { buildLabFighterFromActor, resolveLabCompetencyAndModifier, filterDuelLabSnapshotForUser } from "./adapter.mjs";
import { DuelLabCoordinator } from "./coordinator.mjs";
import { createDuel } from "./engine.mjs";
import { configFor } from "./config.mjs";

const sides = ["A", "B"];
const queries = { submitChoice: "echoes.duelLabSubmitChoice", concede: "echoes.duelLabConcede",
  recordOutcome: "echoes.duelLabRecordOutcome", interrupt: "echoes.duelLabInterrupt" };
export const labEnabled = () => game.settings.get(SYSTEM_ID, FLAG) === true;
const current = () => game.settings.get(SYSTEM_ID, KEY);
const actorFor = (env, side) => fromUuid(env.meta[`actor${side}Uuid`]);
const controls = (user, actor) => Boolean(user?.isGM || actor?.testUserPermission(user, "OWNER"));
let session;
let starting = false;

function requireAuthority() {
  if (!labEnabled() || !isMentalHealthAuthority()) throw new Error("Mestre ativo necessário");
}

export function registerDuelLab(refresh) {
  game.settings.register(SYSTEM_ID, FLAG, { scope: "world", config: true, type: Boolean, default: false,
    name: "ECHOES.DuelLab.title", hint: "ECHOES.DuelLab.hint", onChange: () => {
      session = null;
      refresh();
      void recoverLostDuelLabSecretsIfNeeded();
    } });
  game.settings.register(SYSTEM_ID, KEY, { scope: "world", config: false, type: Object, default: null, onChange: refresh });
  for (const [action, name] of Object.entries(queries)) {
    CONFIG.queries[name] = (payload, options) => receive(action, payload, options);
  }
}

async function roll(formula) {
  const rollObj = await new foundry.dice.Roll(formula).evaluate();
  return { rollObj, faces: rollObj.dice[0].results.map(r => r.result), face: rollObj.total };
}

export async function startDuelLab({ actorA, actorB, presetId, policies, overrides, context, showToAll, publishExchangeCards }) {
  requireAuthority();
  if (starting || current()?.engineState.status === "active") throw new Error("Já existe um duelo em andamento");
  starting = true;
  try {
    const config = configFor(presetId, policies, overrides);
    const meta = { presetId, policies, showToAll: !!showToAll, publishExchangeCards: !!publishExchangeCards };
    const fighters = {};
    for (const side of sides) {
      const actor = side === "A" ? actorA : actorB;
      if (!actor || game.actors.get(actor.id) !== actor || actor.system.mentalHealth?.collapsed) {
        throw new Error("Selecione duas fichas disponíveis");
      }
      const initiative = (await roll("2d10")).face + actor.getRollData().initiativeBonus;
      fighters[side] = buildLabFighterFromActor(actor, initiative);
      meta[`actor${side}Id`] = actor.id;
      meta[`actor${side}Uuid`] = actor.uuid;
      meta[`token${side}Uuid`] = null;
      meta[`owner${side}UserId`] = game.users.find(u => !u.isGM && controls(u, actor))?.id ?? "";
      meta[`privateNpc${side}`] = actor.type === "npc";
    }
    const engineState = createDuel({ fighters, config, context });
    const env = { schema: 1, experimental: true, duelId: foundry.utils.randomID(), engineState, meta,
      ready: { A: false, B: false } };
    requireAuthority();
    await game.settings.set(SYSTEM_ID, KEY, publicState(env));
    session = makeSession(env);
  } finally {
    starting = false;
  }
}

// Um setting world é distribuído a todos. LUC e detalhes privados do NPC vêm da ficha autorizada.
function publicState(env) {
  const copy = structuredClone(env);
  for (const side of sides) {
    if (!copy.meta[`privateNpc${side}`]) continue;
    const f = copy.engineState.fighters[side];
    for (const key of ["luc", "maxLuc", "afflicted", "virtue", "collapsed"]) delete f[key];
    for (const rec of copy.engineState.history) {
      if (rec.type !== "exchange") continue;
      for (const key of ["lucAfter", "collapse", "rolls", "choices"]) delete rec[key][side];
    }
  }
  return copy;
}

export async function duelLabSnapshot() {
  const env = current();
  const viewer = { isGM: game.user.isGM };
  if (!env) return { viewer, envelope: null };
  const copy = structuredClone(env);
  for (const side of sides) {
    const actor = await actorFor(env, side);
    viewer[`canControl${side}`] = controls(game.user, actor);
    viewer[`isActor${side}PrivateNpc`] = env.meta[`privateNpc${side}`];
    if (actor && controls(game.user, actor)) {
      const f = copy.engineState.fighters[side];
      Object.assign(f, buildLabFighterFromActor(actor, f.initiative));
    }
  }
  return { viewer, envelope: filterDuelLabSnapshotForUser(copy, viewer) };
}

export function npcApproaches(actor) {
  return [
    ...(actor.system.bonusChecks ?? []).map(c => ({ id: c.id, label: c.label || c.id, bonus: c.bonus })),
    ...Array.from(actor.items ?? []).filter(i => i.type === "weapon")
      .map(i => ({ id: i.id, label: i.name, bonus: i.system.attackBonus }))
  ];
}

async function resolveModifiers(side, env, input) {
  const actorData = await actorFor(env, side);
  const npc = actorData.type === "npc";
  const attributeId = npc ? null : input.attributeId;
  const skillId = npc ? null : input.skillId;
  const check = npc && (input.npcBonus != null
    ? { label: game.i18n.localize("ECHOES.DuelLab.direct"), bonus: input.npcBonus }
    : npcApproaches(actorData).find(c => c.id === input.skillId));
  if (npc && !check) throw new Error("Escolha uma competência cadastrada na ficha");
  const manifestationModTotal = resolveStackedModifiers(collectActiveManifestationModifiers(
    Array.from(actorData.items), { effectTypes: ["testBonus", "effectiveAttribute"], attributeId, skillId }
  )).total;
  const values = resolveLabCompetencyAndModifier({ actorData, attributeId, skillId, npcBonus: check?.bonus, manifestationModTotal });
  const localize = key => game.i18n.localize(key);
  const approachLabel = npc ? check.label
    : `${localize(`ECHOES.Attributes.${attributeId}.short`)} · ${localize(`ECHOES.Skills.${skillId}`)}`;
  return { ...values, approachLabel };
}

function makeSession(env) {
  const expected = {};
  let committed;
  const coordinator = new DuelLabCoordinator(env, {
    roll2d10: () => roll("2d10"), roll1d20: () => roll("1d20"),
    authorizeSide: async (user, state, side) => {
      requireAuthority();
      return controls(game.users.get(user.id), await actorFor(state, side));
    },
    resolveLiveFighter: async (side, state) => {
      const actor = await actorFor(state, side);
      expected[side] = JSON.stringify([resolveActorLucidity(actor), readMentalHealth(actor)]);
      return buildLabFighterFromActor(actor, state.engineState.fighters[side].initiative);
    },
    resolveChoiceModifiers: resolveModifiers,
    persistMentalTransitions: async (plans, next) => {
      const entries = await Promise.all(plans.map(async plan => ({
        plan, actor: await actorFor(next, plan.side), expected: expected[plan.side]
      })));
      requireAuthority();
      const doc = game.settings.get(SYSTEM_ID, KEY, { document: true });
      if (!doc.id || doc.value.duelId !== next.duelId || doc.value.engineState.revision !== next.engineState.revision - 1) {
        throw new Error("Duelo alterado");
      }
      const result = await applyDuelLabMentalBatch(entries, { _id: doc.id, value: JSON.stringify(publicState(next)) });
      if (!result.applied) throw new Error("Troca já processada");
      committed = next.engineState.revision;
    },
    saveEnvelope: async next => {
      if (committed === next.engineState.revision) {
        committed = undefined;
        return;
      }
      requireAuthority();
      if (current()?.duelId !== next.duelId || current().engineState.revision > next.engineState.revision) throw new Error("Duelo alterado");
      await game.settings.set(SYSTEM_ID, KEY, publicState(next));
    },
    publishChat: () => publishExchange(current())
  });
  return { id: env.duelId, coordinator };
}

async function publishExchange(env) {
  const content = await foundry.applications.handlebars.renderTemplate("systems/echoes/templates/chat/duel-lab-card.hbs",
    chatView(env.engineState, game.i18n.translations.ECHOES.DuelLab.phrases));
  const whisper = game.users.filter(u => u.isGM || sides.some(side => controls(u, game.actors.get(env.meta[`actor${side}Id`]))))
    .map(u => u.id);
  await createEchoesChatMessage({ content }, null, env.meta.showToAll ? null : { whisper, blind: false });
}

function authoritySession() {
  const env = current();
  if (!env) throw new Error("Duelo ausente");
  if (session?.id !== env.duelId) session = makeSession(env);
  return session.coordinator;
}

export async function recoverLostDuelLabSecretsIfNeeded() {
  if (!labEnabled() || !isMentalHealthAuthority()) {
    session = null;
    return;
  }
  if (current()) await authoritySession().recoverLostLocks();
  else session = null;
}

async function receive(action, payload, queryOptions) {
  if (!labEnabled() || !isMentalHealthAuthority() || !current() || starting) return { ok: false, reason: "unavailable" };
  if (!payload || typeof payload !== "object") return { ok: false, reason: "invalid" };
  const env = current();
  const auth = await authorizeQuerySender({ payload, queryOptions, canExecute: async user =>
    action === "interrupt" ? user.isGM : sides.includes(payload.side) && controls(user, await actorFor(env, payload.side))
  });
  if (!auth.ok) return { ok: false, reason: auth.reason };
  const { duelId, revision, side, text, reason } = payload;
  if (payload.npcBonus != null && !auth.user.isGM) return { ok: false, reason: "noPermission" };
  if (action === "recordOutcome" && (typeof text !== "string" || text.length > 2000)) {
    return { ok: false, reason: "Desfecho inválido" };
  }
  try {
    await authoritySession()[action]({ duelId, revision, side, senderContext: auth.user, choice: payload, text, reason });
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

export async function sendDuelLabAction(action, payload) {
  const gm = game.users.activeGM;
  if (!gm || !Object.hasOwn(queries, action)) throw new Error("Mestre ativo necessário");
  const response = gm.id === game.user.id ? await receive(action, payload, { user: game.user })
    : await gm.query(queries[action], payload);
  if (!response?.ok) throw new Error(response?.reason || "Ação recusada");
}
