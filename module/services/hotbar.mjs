import { SYSTEM_ID } from "../constants.mjs";
import { openAttackDialog } from "../ui/dialogs.mjs";

/**
 * Serviço de Hotbar para Armas (Echoes v1.0 — Seção 12 / Foundry VTT v14):
 * - Intercepta via hook `hotbarDrop` EXCLUSIVAMENTE itens `weapon` embutidos em um Actor.
 * - Armaduras, equipamentos, Dons, Manifestações e itens soltos preservam o comportamento padrão.
 * - Gera Macro segura via JSON (sem `eval` nem injeção de string) referenciando `actorUuid` + `itemUuid`,
 *   suportando personagens vinculados, NPCs e tokens sintéticos não vinculados, mesmo após renomeação.
 * - Clicar na macro executa o fluxo de ataque (JAMAIS abre a ficha de edição do item!).
 */

export function isEchoesEmbeddedWeaponDrop(data, resolvedItem) {
  if (!data || data.type !== "Item") return false;
  if (!resolvedItem || resolvedItem.type !== "weapon") return false;
  return Boolean(resolvedItem.parent && resolvedItem.parent.documentName === "Actor");
}

export function buildWeaponMacroCommand({ actorUuid, itemUuid }) {
  const payload = JSON.stringify({
    actorUuid: String(actorUuid || ""),
    itemUuid: String(itemUuid || "")
  });
  return `game.echoes.executeWeaponMacro(${payload});`;
}

/**
 * Cria (ou reutiliza) uma Macro de ataque para a arma embutida e associa ao slot da Hotbar.
 */
export async function createAndAssignWeaponMacro(item, slot) {
  if (!item || item.type !== "weapon" || !item.parent) return null;

  const actorUuid = item.parent.uuid;
  const itemUuid = item.uuid;
  const command = buildWeaponMacroCommand({ actorUuid, itemUuid });

  // Reutiliza macro existente do mesmo usuário para a mesma arma (evita duplicação desnecessária)
  let macro = game.macros?.find((m) =>
    m.type === "script"
    && m.flags?.[SYSTEM_ID]?.weaponAttackMacro === true
    && m.flags?.[SYSTEM_ID]?.itemUuid === itemUuid
    && (m.isOwner || m.author?.id === game.user?.id)
  ) ?? null;

  if (!macro) {
    macro = await foundry.documents.Macro.implementation.create({
      name: item.name,
      type: "script",
      img: item.img || "icons/svg/sword.svg",
      command,
      flags: {
        [SYSTEM_ID]: {
          weaponAttackMacro: true,
          actorUuid,
          actorId: item.parent.id,
          itemUuid,
          itemId: item.id
        }
      }
    });
  } else if (macro.name !== item.name || macro.img !== item.img || macro.command !== command) {
    await macro.update({
      name: item.name,
      img: item.img || macro.img,
      command
    });
  }

  if (macro && game.user?.assignHotbarMacro) {
    await game.user.assignHotbarMacro(macro, slot);
  }
  return macro;
}

/**
 * Executa a macro de arma da Hotbar resolvendo o documento vivo (Actor/Token sintético + Weapon)
 * e abrindo o fluxo de ataque (JAMAIS a folha de edição da arma).
 */
export async function executeWeaponMacro({ actorUuid = "", itemUuid = "" } = {}) {
  if (!itemUuid) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.hotbarWeaponMissing"));
    return null;
  }

  let weapon = null;
  try {
    weapon = await fromUuid(itemUuid);
  } catch {
    weapon = null;
  }

  if (!weapon || weapon.type !== "weapon") {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.hotbarWeaponMissing"));
    return null;
  }

  let actor = weapon.parent ?? null;
  if (!actor && actorUuid) {
    try {
      const resolved = await fromUuid(actorUuid);
      actor = resolved?.actor ?? resolved;
    } catch {
      actor = null;
    }
  }

  if (!actor) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.hotbarActorMissing"));
    return null;
  }

  if (!game.user?.isGM && !actor.isOwner) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.hotbarNoPermission"));
    return null;
  }

  return openAttackDialog(actor, weapon);
}

/**
 * Registra o hook Foundry v14 `hotbarDrop`.
 * Retorna `false` sincronamente apenas para armas embutidas de Echoes para cancelar o comportamento padrão.
 */
export function registerWeaponHotbarHook() {
  Hooks.on("hotbarDrop", (bar, data, slot) => {
    if (!data || data.type !== "Item" || !data.uuid) return;
    let resolved = null;
    try {
      resolved = foundry.utils?.fromUuidSync
        ? foundry.utils.fromUuidSync(data.uuid)
        : (typeof fromUuidSync === "function" ? fromUuidSync(data.uuid) : null);
    } catch {
      resolved = null;
    }

    if (!isEchoesEmbeddedWeaponDrop(data, resolved)) {
      return;
    }

    void createAndAssignWeaponMacro(resolved, slot);
    return false;
  });
}
