/**
 * Autorização fail-closed compartilhada para handlers de Foundry VTT v14 `CONFIG.queries`.
 *
 * Regras de segurança:
 * - Identidade confiável vem exclusivamente de `queryOptions` (fornecido pelo mecanismo nativo
 *   de User Queries do Foundry v14: `user`, `userId`, `sender` ou `senderId`), JAMAIS apenas do payload.
 * - Se a identidade confiável estiver ausente ou não corresponder a um User real, rejeita (`missingTrustedSender`).
 * - Se o payload declarar `userId` ou `senderUserId` divergente da identidade confiável, rejeita (`senderMismatch`).
 * - Autorização de domínio é fail-closed: exige retorno estritamente `true` de `canExecute(trustedUser)`.
 */

/**
 * Extrai e valida o documento User confiável exclusivamente a partir de `queryOptions`.
 */
export function resolveTrustedQueryUser(queryOptions, users = globalThis.game?.users) {
  if (!queryOptions || typeof queryOptions !== "object") return null;

  const rawUser = queryOptions.user ?? queryOptions.sender ?? null;
  const rawId = typeof rawUser === "string"
    ? rawUser
    : (rawUser?.id ?? queryOptions.userId ?? queryOptions.senderId ?? null);

  if (typeof rawId !== "string" || !rawId.trim()) return null;
  const trustedId = rawId.trim();

  if (users && typeof users.get === "function") {
    return users.get(trustedId) ?? null;
  }

  return rawUser && typeof rawUser === "object" && rawUser.id === trustedId ? rawUser : null;
}

/**
 * Valida identidade confiável, consistência com eventual ID declarado no payload e permissão efetiva.
 */
export async function authorizeQuerySender({
  payload = {},
  queryOptions = null,
  users = globalThis.game?.users,
  canExecute
} = {}) {
  const trustedUser = resolveTrustedQueryUser(queryOptions, users);
  if (!trustedUser) {
    return { ok: false, reason: "missingTrustedSender", user: null };
  }

  const declaredIds = [payload?.userId, payload?.senderUserId].filter(
    (v) => v !== undefined && v !== null && String(v).trim() !== ""
  );
  for (const declared of declaredIds) {
    if (String(declared).trim() !== trustedUser.id) {
      return { ok: false, reason: "senderMismatch", user: null };
    }
  }

  if (typeof canExecute !== "function") {
    return { ok: false, reason: "noPermission", user: trustedUser };
  }

  const allowed = await canExecute(trustedUser);
  if (allowed !== true) {
    return { ok: false, reason: "noPermission", user: trustedUser };
  }

  return { ok: true, reason: null, user: trustedUser };
}
