/**
 * Utilitário puro + adapter Foundry v14 (Fase H1.4) para:
 * - Derivar nome atualizado de Actor/Token sem cachear strings obsoletas.
 * - Ordenar listas localizadas alfabeticamente (pt-BR com acentuação).
 * - Sincronizar janelas/diálogos abertos quando um Actor ou Token é renomeado,
 *   SEM perder campos preenchidos pelo usuário e SEM alterar mensagens históricas no chat.
 */

/**
 * Ordena entradas `{ value/id, label }` alfabeticamente respeitando acentuação e caixa do idioma.
 * Função pura: não muta o array original nem altera IDs internos.
 */
export function sortLocalizedEntries(entries = [], locale = "pt-BR") {
  const collator = new Intl.Collator(locale || "pt-BR", {
    sensitivity: "base",
    numeric: true
  });
  return [...entries].sort((a, b) => collator.compare(String(a?.label ?? ""), String(b?.label ?? "")));
}

/**
 * Resolve o nome de exibição atual de um participante (Token sintético/alias se houver, senão Actor).
 * Sempre lê a referência viva do documento em vez de strings salvas no passado.
 */
export function resolveLiveDisplayName({ actor = null, token = null, fallback = "" } = {}) {
  const liveTokenName = token?.name ? String(token.name).trim() : "";
  if (liveTokenName) return liveTokenName;
  const liveActorName = actor?.name ? String(actor.name).trim() : "";
  if (liveActorName) return liveActorName;
  return String(fallback ?? "");
}

/**
 * Sincroniza `prototypeToken.name` quando o nome de um Actor do mundo é alterado,
 * garantindo que os PRÓXIMOS tokens arrastados para a cena herdem o novo nome
 * SEM alterar tokens que já estejam posicionados em cenas nem sobrescrever alterações
 * explícitas de `prototypeToken.name` na mesma atualização.
 */
export function syncPrototypeTokenNameOnRename(changed, { currentName = "", isToken = false } = {}) {
  if (isToken || !changed || typeof changed !== "object") return false;
  if (typeof changed.name !== "string") return false;
  const nextName = changed.name.trim();
  if (!nextName || changed.name === currentName) return false;

  const hasExplicitProtoName =
    Object.prototype.hasOwnProperty.call(changed, "prototypeToken.name") ||
    (changed.prototypeToken &&
      typeof changed.prototypeToken === "object" &&
      Object.prototype.hasOwnProperty.call(changed.prototypeToken, "name"));
  if (hasExplicitProtoName) return false;

  changed.prototypeToken = {
    ...(changed.prototypeToken && typeof changed.prototypeToken === "object" ? changed.prototypeToken : {}),
    name: changed.name
  };
  return true;
}

/**
 * Resolve um Actor vivo no Foundry v14 a partir de ID/UUID (suportando Actors vinculados e Tokens sintéticos).
 */
export function resolveLiveActorSync({ actorId = null, actorUuid = null, tokenUuid = null } = {}) {
  if (tokenUuid && typeof fromUuidSync === "function") {
    try {
      const tok = fromUuidSync(tokenUuid);
      if (tok?.actor) return { actor: tok.actor, token: tok };
    } catch {
      // fallback abaixo
    }
  }
  if (actorUuid && typeof fromUuidSync === "function") {
    try {
      const doc = fromUuidSync(actorUuid);
      if (doc?.actor) return { actor: doc.actor, token: doc };
      if (doc) return { actor: doc, token: null };
    } catch {
      // fallback abaixo
    }
  }
  if (actorId && globalThis.game?.actors) {
    const a = game.actors.get(actorId) ?? null;
    return { actor: a, token: a?.token ?? null };
  }
  return { actor: null, token: null };
}

/**
 * Vincula listeners `updateActor` e `updateToken` a um DialogV2 aberto para atualizar títulos,
 * seletores de alvo e textos de cabeçalho ao vivo quando um ator/token for renomeado,
 * removendo automaticamente os hooks quando o diálogo fechar.
 */
export function bindDialogRenameHooks(dialog, onDocumentChange) {
  if (!dialog || typeof onDocumentChange !== "function") return () => {};

  const actorHookId = Hooks.on("updateActor", (actor, changed) => {
    if (!dialog.rendered) return;
    if ("name" in (changed ?? {})) {
      onDocumentChange({ actor, token: null });
    }
  });

  const tokenHookId = Hooks.on("updateToken", (tokenDoc, changed) => {
    if (!dialog.rendered) return;
    if ("name" in (changed ?? {}) || changed?.delta?.name) {
      onDocumentChange({ actor: tokenDoc.actor ?? null, token: tokenDoc });
    }
  });

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    Hooks.off("updateActor", actorHookId);
    Hooks.off("updateToken", tokenHookId);
  };

  if (typeof dialog.addEventListener === "function") {
    dialog.addEventListener("close", cleanup, { once: true });
  }
  return cleanup;
}
