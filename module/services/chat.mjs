/**
 * Serviço de mensagens de chat e modos de visibilidade para Foundry VTT v14.
 * Centraliza `CONFIG.ChatMessage.modes`, `game.settings.get("core", "messageMode")`,
 * `ChatMessage#applyMode(mode)` e o campo `author`.
 */

const LEGACY_ROLL_MODE_MAP = Object.freeze({
  publicroll: "public",
  gmroll: "gm",
  blindroll: "blind",
  selfroll: "self"
});

const DEFAULT_VISIBILITY_MODES = Object.freeze(["public", "gm", "blind", "self"]);

/**
 * Normaliza chaves legadas de rollMode (v13) para chaves v14 de CONFIG.ChatMessage.modes.
 * Função pura testável fora do Foundry.
 */
export function normalizeMessageMode(mode) {
  if (!mode || typeof mode !== "string") return "public";
  return LEGACY_ROLL_MODE_MAP[mode] ?? mode;
}

/**
 * Monta opções de seleção de modo de mensagem a partir de um mapa de configuração v14
 * (`CONFIG.ChatMessage.modes`). Função pura testável fora do Foundry.
 */
export function buildMessageModeOptions(
  modesConfig = {},
  currentMode = "public",
  localize = (key) => key
) {
  const normalizedCurrent = normalizeMessageMode(currentMode);
  const entries = Object.entries(modesConfig ?? {});

  // Prioriza modos de visibilidade de rolagem (public, gm, blind, self),
  // preservando eventuais modos customizados registrados em CONFIG.ChatMessage.modes.
  const filtered = entries.filter(([key]) => key !== "ic" && key !== "ooc");
  const list = filtered.length > 0 ? filtered : entries;

  return list.map(([value, entry]) => {
    const labelKey = typeof entry === "string" ? entry : (entry?.label ?? value);
    return {
      value,
      label: localize(labelKey),
      selected: value === normalizedCurrent
    };
  });
}

/**
 * Lê o modo de mensagem ativo no cliente Foundry VTT v14 (`core.messageMode`).
 */
export function getCurrentMessageMode() {
  const raw = game.settings?.get("core", "messageMode");
  return normalizeMessageMode(raw || "public");
}

/**
 * Retorna as opções localizadas de modo de visibilidade para dialogs v14.
 */
export function getMessageModeOptions() {
  const modes = CONFIG.ChatMessage?.modes ?? Object.fromEntries(
    DEFAULT_VISIBILITY_MODES.map((m) => [m, { label: m }])
  );
  return buildMessageModeOptions(
    modes,
    getCurrentMessageMode(),
    (key) => game.i18n.localize(key)
  );
}

/**
 * Cria uma ChatMessage no Foundry VTT v14 usando `foundry.documents.ChatMessage`,
 * campo `author`, e `ChatMessage#applyMode(messageMode)` sem APIs obsoletas da v13.
 */
export async function createEchoesChatMessage(chatData, messageMode = null) {
  const ChatMessageCls = foundry.documents.ChatMessage.implementation ?? foundry.documents.ChatMessage;
  const activeMode = normalizeMessageMode(messageMode || getCurrentMessageMode());

  const baseData = {
    author: game.user.id,
    ...chatData
  };
  delete baseData.user;

  // Instancia temporariamente para aplicar a lógica oficial v14 de `ChatMessage#applyMode`
  const previewMessage = new ChatMessageCls(baseData);
  if (typeof previewMessage.applyMode === "function") {
    previewMessage.applyMode(activeMode);
  }

  const finalData = {
    ...baseData,
    whisper: previewMessage.whisper,
    blind: previewMessage.blind
  };

  return ChatMessageCls.create(finalData);
}
