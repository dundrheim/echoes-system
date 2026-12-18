import { authorizeQuerySender } from "./query-auth.mjs";
import { normalizeMessageMode } from "./chat.mjs";
import { rollCharacterCheck } from "./rolls.mjs";

const QUERY = "echoes.stealth";
const RECORDS = "stealthDifficulties";

export function stealthDifficulty(observer) {
  let value = observer?.system?.derived?.passiveCompetencies?.awareness?.value;
  if (value == null && observer?.type === "npc") {
    const checks = observer.system.bonusChecks?.filter(check => check.label.trim().toLowerCase() === "atenção");
    if (checks?.length === 1) value = checks[0].bonus;
  }
  return Number.isSafeInteger(value) && value >= 0 ? 8 + 2 * value : null;
}

// Flags de chat são transmitidas mesmo quando o HTML oculta a CD.
export function originalDifficulty(message) {
  const flags = message.flags.echoes;
  if (!flags.checkCard?.observer) return flags.difficulty ?? flags.checkCard?.difficulty ?? null;
  const saved = game.user.isGM && game.settings.get("echoes", RECORDS)[message.id];
  if (saved && saved.world === game.world.id && saved.gm === game.user.id &&
      saved.actor === flags.actorUuid && saved.token === flags.checkCard.observer.uuid) return saved.difficulty;
  ui.notifications.warn(game.i18n.localize("ECHOES.Stealth.missingRecord"));
  return null;
}

export function resolveObserver(scene, user, tokenUuid) {
  const token = scene?.tokens.find(t => t.uuid === tokenUuid);
  if (!token?.actor) return null;
  if (!user.isGM && (token.hidden || user.targets.size !== 1 ||
      ![...user.targets].some(t => t.document.uuid === tokenUuid))) return null;
  return token;
}

async function executeStealth(payload, user) {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return null;
  const { actorUuid, tokenUuid, messageMode, situationalBonus, includeManifestations, applyConsequencePenalty } = payload;
  if (typeof actorUuid !== "string" || !/^(Actor\.\w+|Scene\.\w+\.Token\.\w+\.Actor\.\w+)$/.test(actorUuid)) return null;
  const actor = await fromUuid(actorUuid);
  if (actor?.type !== "character" || (!user.isGM && !actor.testUserPermission(user, "OWNER"))) return null;
  const scene = user.isGM ? game.scenes.get(user.viewedScene) : game.scenes.active;
  const token = resolveObserver(scene, user, tokenUuid);
  if (!token) return null;
  const difficulty = stealthDifficulty(token.actor);
  if (difficulty === null) return null;
  const mode = normalizeMessageMode(messageMode);
  if (!["public", "gm", "blind", "self"].includes(mode)) return null;
  const observer = { uuid: token.uuid, name: token.name };
  const result = await rollCharacterCheck(actor, {
    attributeId: "reflexes", skillId: "stealth", difficulty, observer,
    situationalBonus: Math.max(-20, Math.min(20, Math.trunc(Number(situationalBonus) || 0))),
    includeManifestations: includeManifestations !== false,
    applyConsequencePenalty: applyConsequencePenalty === true,
    messageMode: mode,
    visibility: mode === "self" ? { whisper: [user.id] } :
      mode === "gm" ? { whisper: [...new Set([user.id, ...game.users.filter(u => u.isGM).map(u => u.id)])] } : null
  });
  if (!result?.message) return null;
  const records = { ...game.settings.get("echoes", RECORDS) };
  for (const id of Object.keys(records)) {
    if (records[id].world === game.world.id && !game.messages.has(id)) delete records[id];
  }
  records[result.message.id] = { world: game.world.id, gm: game.user.id, actor: actor.uuid, token: token.uuid, difficulty };
  await game.settings.set("echoes", RECORDS, records);
  return result.message.id;
}

export function registerStealthQuery() {
  game.settings.register("echoes", RECORDS, { scope: "client", config: false, type: Object, default: {} });
  CONFIG.queries[QUERY] = async (payload, queryOptions) => {
    const auth = await authorizeQuerySender({ payload, queryOptions, canExecute: user => user.active === true });
    return auth.ok ? executeStealth(payload, auth.user) : null;
  };
}

export async function rollTargetedStealth(actor, options) {
  const gm = game.users.activeGM;
  const payload = { ...options, actorUuid: actor.uuid };
  const id = gm?.id === game.user.id ? await executeStealth(payload, game.user) : await gm?.query(QUERY, payload);
  if (!id) {
    ui.notifications.warn(game.i18n.localize(gm ? "ECHOES.Stealth.invalid" : "ECHOES.Stealth.noGM"));
    return null;
  }
  return { message: game.messages.get(id) };
}
