import {
  AMMO_CATEGORIES,
  AMMO_SPECIAL_PRESETS,
  AMMO_SPECIAL_TYPES,
  ATTACK_PROPERTIES,
  DAMAGE_TAG_CODES,
  EXPANDED_CAPACITY_CAP_BONUS,
  PROTECTION_ORIGINS,
  SYSTEM_ID
} from "../constants.mjs";
import { authorizeQuerySender } from "./query-auth.mjs";
import {
  consumeCombatResource,
  findCombatantForActor,
  getActiveEchoesCombat,
  getCombatantResourceState,
  updateCombatantResources
} from "./tactics.mjs";

const NON_SPENDING_ATTACK_CONTEXTS = new Set(["duelExchange", "reroll", "damageOnly"]);
const MELEE_SKILL_IDS = new Set(["melee", "unarmed"]);

const ammoOperationLocks = new Set();
const ammoReloadLocks = new Set();
const plannedAmmoWrites = new WeakMap();
const reloadWeaponQuery = `${SYSTEM_ID}.reloadWeapon`;

function resolveLiveOwnedItem(actor, item) {
  if (!item?.actor) return item ?? null;
  if (item.actor !== actor && (!item.actor.uuid || item.actor.uuid !== actor?.uuid)) return null;
  return actor.items?.get?.(item.id) ?? null;
}

function resolveWeaponAmmoLockKey(actor, weapon) {
  if (weapon?.uuid) return String(weapon.uuid);
  const actorKey = actor?.uuid || actor?.id || "actor";
  const weaponKey = weapon?.id || "weapon";
  return `${actorKey}::${weaponKey}`;
}

function normalizeStringList(values, allowed = null) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(values) ? values : []) {
    const val = String(raw ?? "").trim();
    if (!val || seen.has(val)) continue;
    if (allowed && !allowed.includes(val)) continue;
    seen.add(val);
    out.push(val);
  }
  return out;
}

function resolveSpecialType(specialType) {
  const normalized = String(specialType ?? "conventional").trim();
  return AMMO_SPECIAL_TYPES.includes(normalized) ? normalized : "conventional";
}

/**
 * Executa uma operação assíncrona sob trava de concorrência por arma.
 */
export async function withWeaponAmmoLock(actor, weapon, fn) {
  const lockKey = resolveWeaponAmmoLockKey(actor, weapon);
  if (ammoOperationLocks.has(lockKey)) {
    return { locked: true, reason: "concurrentOperation" };
  }
  ammoOperationLocks.add(lockKey);
  try {
    return await fn();
  } finally {
    ammoOperationLocks.delete(lockKey);
  }
}

export function isPlannedWeaponAmmoWrite(weapon, current) {
  return Number.isSafeInteger(current) && plannedAmmoWrites.get(weapon) === current;
}

async function withPlannedAmmoWrite(weapon, current, update) {
  plannedAmmoWrites.set(weapon, current);
  try {
    return await update();
  } finally {
    plannedAmmoWrites.delete(weapon);
  }
}

/**
 * Retorna uma cópia mutável das propriedades autorizadas de um tipo especial de munição.
 * Nunca concede bônus automático de dano.
 */
export function resolveSpecialAmmoPreset(specialType = "conventional") {
  const key = resolveSpecialType(specialType);
  const preset = AMMO_SPECIAL_PRESETS[key] ?? AMMO_SPECIAL_PRESETS.conventional;
  return {
    specialType: key,
    damageTags: [...preset.damageTags],
    properties: [...preset.properties],
    penetrationOrigins: [...preset.penetrationOrigins],
    bypassImmunityIds: [...preset.bypassImmunityIds]
  };
}

/**
 * Lê a configuração efetiva de munição/CAP de uma arma.
 */
export function getWeaponAmmoConfig(weapon, { capBonus = 0 } = {}) {
  const ammo = weapon?.system?.ammo ?? {};
  const usesAmmo = Boolean(ammo.usesAmmo);
  const category = AMMO_CATEGORIES.includes(ammo.category) ? ammo.category : null;
  const baseMax = Math.max(0, Math.trunc(Number(ammo.max ?? 0) || 0));
  const bonus = Math.max(0, Math.trunc(Number(capBonus ?? 0) || 0));
  const effectiveMax = usesAmmo ? Math.max(0, baseMax + bonus) : 0;
  const rawCurrent = Math.max(0, Math.trunc(Number(ammo.current ?? 0) || 0));
  const current = effectiveMax > 0 ? Math.min(rawCurrent, effectiveMax) : rawCurrent;
  return {
    usesAmmo,
    category,
    baseMax,
    effectiveMax,
    current,
    loadedSnapshot: ammo.loadedSnapshot ?? null
  };
}

/**
 * Indica se um modo de ataque específico consome munição da arma.
 */
export function doesAttackModeUseAmmo(weapon, mode = null) {
  if (!weapon?.system?.ammo?.usesAmmo || weapon?.system?.isSupernaturalAttack) return false;
  if (typeof mode?.usesAmmo === "boolean") return mode.usesAmmo;
  // CAP de um ataque modular independente representa cargas, inclusive na perícia corpo a corpo.
  if (weapon.system.category === "supernatural" && !weapon.system.supernatural?.manifestationId) return true;
  const effectiveSkill = mode?.skillId ?? mode?.overrides?.skillId ?? weapon?.system?.skillId;
  if (MELEE_SKILL_IDS.has(effectiveSkill)) return false;
  return true;
}

/**
 * Avalia se a arma pode atacar no modo/contexto informado e retorna o status atual de carga.
 */
export function evaluateWeaponAmmoForAttack(weapon, { mode = null, attackContext = "mainAttack", capBonus = 0 } = {}) {
  const cfg = getWeaponAmmoConfig(weapon, { capBonus });
  if (!cfg.usesAmmo || NON_SPENDING_ATTACK_CONTEXTS.has(attackContext) || !doesAttackModeUseAmmo(weapon, mode)) {
    return {
      usesAmmo: false,
      canAttack: true,
      current: cfg.current,
      max: cfg.effectiveMax,
      category: cfg.category,
      loadedSnapshot: cfg.loadedSnapshot,
      reason: null
    };
  }
  const canAttack = cfg.current > 0;
  return {
    usesAmmo: true,
    canAttack,
    current: cfg.current,
    max: cfg.effectiveMax,
    category: cfg.category,
    loadedSnapshot: cfg.loadedSnapshot,
    reason: canAttack ? null : "outOfAmmo"
  };
}

/**
 * Constrói snapshot imutável e autossuficiente a partir de um item `gear` de munição.
 * Alterações ou exclusões posteriores na pilha de reserva não afetam este snapshot.
 */
export function buildLoadedAmmoSnapshot(ammoItem, { now = Date.now() } = {}) {
  const ammo = ammoItem?.system?.ammo ?? {};
  const specialType = resolveSpecialType(ammo.specialType);
  const category = AMMO_CATEGORIES.includes(ammo.category) ? ammo.category : null;
  const damageTags = normalizeStringList(ammo.damageTags, DAMAGE_TAG_CODES);
  const properties = normalizeStringList(ammo.properties, ATTACK_PROPERTIES);
  const penetrationOrigins = normalizeStringList(ammo.penetrationOrigins, PROTECTION_ORIGINS);
  const bypassImmunityIds = normalizeStringList(ammo.bypassImmunityIds);

  return {
    sourceItemId: String(ammoItem?.id ?? ammoItem?._id ?? ""),
    name: String(ammoItem?.name ?? ""),
    category,
    specialType,
    damageTags,
    properties,
    penetrationOrigins,
    bypassImmunityIds,
    loadedAt: Number.isSafeInteger(now) ? now : Date.now()
  };
}

/**
 * Mescla o snapshot de munição carregada sobre um snapshot de modo de ataque (imutável).
 * Não concede bônus numérico de dano.
 */
export function applyLoadedAmmoToAttackSnapshot(snapshot, loadedSnapshot) {
  if (!loadedSnapshot) return snapshot;
  const damageTags = [...new Set([...(snapshot?.damageTags ?? []), ...normalizeStringList(loadedSnapshot.damageTags, DAMAGE_TAG_CODES)])];
  const properties = [...new Set([...(snapshot?.properties ?? []), ...normalizeStringList(loadedSnapshot.properties, ATTACK_PROPERTIES)])];
  const penetrationOrigins = [
    ...new Set([...(snapshot?.penetrationOrigins ?? []), ...normalizeStringList(loadedSnapshot.penetrationOrigins, PROTECTION_ORIGINS)])
  ];
  const bypassImmunityIds = [
    ...new Set([...(snapshot?.bypassImmunityIds ?? []), ...normalizeStringList(loadedSnapshot.bypassImmunityIds)])
  ];
  if (!snapshot && !damageTags.length && !properties.length && !penetrationOrigins.length && !bypassImmunityIds.length) {
    return null;
  }

  return {
    ...snapshot,
    damageTags,
    properties,
    ...(penetrationOrigins.length ? { penetrationOrigins } : {}),
    ...(bypassImmunityIds.length ? { bypassImmunityIds } : {}),
    loadedAmmo: {
      name: String(loadedSnapshot.name ?? ""),
      specialType: resolveSpecialType(loadedSnapshot.specialType),
      category: loadedSnapshot.category ?? null
    }
  };
}

/**
 * Verifica se a configuração de uma instância de Manifestação de munição/recarga se aplica à arma.
 */
export function matchesWeaponAmmoManifestationScope(cfg = {}, manifestation = null, weapon = null) {
  const weaponCat = weapon?.system?.category ?? "";
  const ammoCat = weapon?.system?.ammo?.category ?? "";
  const weaponGiftId = weapon?.system?.giftId ?? "";
  if (cfg.weaponCategory && cfg.weaponCategory !== weaponCat) return false;
  if (cfg.ammoCategory && cfg.ammoCategory !== ammoCat) return false;
  if (cfg.giftOnly && (!weaponGiftId || manifestation?.system?.giftId !== weaponGiftId)) return false;
  return true;
}

/**
 * Constrói o snapshot autorizado de munição manifestada a partir de uma Manifestação ativa.
 * Nunca gera munição especial arbitrária fora das propriedades declaradas no efeito.
 */
export function buildManifestedAmmoSnapshot(manifestation, effectInstance, weapon, { now = Date.now() } = {}) {
  const cfg = effectInstance?.config ?? {};
  const manId = String(manifestation?.id ?? manifestation?._id ?? "");
  const effId = String(effectInstance?.id ?? "");
  const weaponCategory = AMMO_CATEGORIES.includes(weapon?.system?.ammo?.category) ? weapon.system.ammo.category : null;
  const specialType = resolveSpecialType(cfg.specialType);
  const damageTags = normalizeStringList(cfg.damageTags, DAMAGE_TAG_CODES);
  const properties = normalizeStringList(cfg.properties, ATTACK_PROPERTIES);
  const penetrationOrigins = normalizeStringList(cfg.penetrationOrigins, PROTECTION_ORIGINS);
  const bypassImmunityIds = normalizeStringList(cfg.bypassImmunityIds);

  return {
    sourceItemId: `manifestation:${manId}:${effId}`,
    name: String(manifestation?.name ?? ""),
    category: weaponCategory,
    specialType,
    damageTags,
    properties,
    penetrationOrigins,
    bypassImmunityIds,
    loadedAt: Number.isSafeInteger(now) ? now : Date.now()
  };
}

/**
 * Resolve todas as Manifestações ativas de munição e recarga aplicáveis à arma (`B4.2`).
 */
export function resolveActorWeaponAmmoManifestations(actor, weapon) {
  const result = {
    capBonus: 0,
    hasFastReload: false,
    hasInstantReload: false,
    hasManifestedAmmo: false,
    manifestedOptions: []
  };
  if (!actor || !weapon?.system?.ammo?.usesAmmo || weapon?.system?.isSupernaturalAttack) {
    return result;
  }

  const itemsList = Array.from(actor.items ?? []);
  const itemsMap = new Map(itemsList.map((item) => [item.id ?? item._id, item]));

  for (const item of itemsList) {
    if (item?.type !== "manifestation" || item.system?.active !== true) continue;
    if (item.system.giftId) {
      const gift = itemsMap.get(item.system.giftId);
      if (!gift || gift.type !== "gift" || gift.system?.active !== true) continue;
    }

    const instances = Array.isArray(item.system?.effectInstances) ? item.system.effectInstances : [];
    for (const inst of instances) {
      if (!inst || inst.enabled === false) continue;
      const cfg = inst.config ?? {};
      if (!matchesWeaponAmmoManifestationScope(cfg, item, weapon)) continue;

      if (inst.type === "expandedCapacity") {
        const bonus = Math.trunc(Number(cfg.capBonus ?? EXPANDED_CAPACITY_CAP_BONUS));
        if (Number.isSafeInteger(bonus) && bonus > result.capBonus) {
          result.capBonus = bonus;
        }
      } else if (inst.type === "fastReload") {
        if (cfg.intensity === "major") {
          result.hasInstantReload = true;
        } else if (cfg.intensity === "minor") {
          result.hasFastReload = true;
        }
      } else if (inst.type === "manifestedAmmo") {
        result.hasManifestedAmmo = true;
        const manId = String(item.id ?? item._id ?? "");
        const effId = String(inst.id ?? "");
        result.manifestedOptions.push({
          optionId: `${manId}:${effId}`,
          manifestationId: manId,
          effectId: effId,
          name: String(item.name ?? ""),
          snapshot: buildManifestedAmmoSnapshot(item, inst, weapon)
        });
      }
    }
  }

  return result;
}

/**
 * Determina o custo de ação efetivo da recarga considerando Recarga Instantânea (1×/turno) e Recarga Rápida.
 */
export function resolveEffectiveReloadActionCost(ammoManifestations, combatResources = null) {
  if (ammoManifestations?.hasInstantReload && !combatResources?.freeReloadUsed) {
    return "free";
  }
  if (ammoManifestations?.hasFastReload) {
    return "movement";
  }
  return "action";
}

/**
 * Lista itens `gear` do ator compatíveis para recarregar a arma informada.
 */
export function findCompatibleAmmoItems(actor, weapon) {
  const cfg = getWeaponAmmoConfig(weapon);
  if (!actor || !cfg.usesAmmo || !cfg.category) return [];
  return Array.from(actor.items ?? []).filter((item) => {
    if (item?.type !== "gear") return false;
    const ammo = item.system?.ammo;
    if (!ammo?.isAmmo || ammo.category !== cfg.category) return false;
    return Math.trunc(Number(item.system?.quantity ?? 0)) > 0;
  });
}

/**
 * Planeja o consumo de carga de uma arma (puro).
 */
export function planWeaponAmmoConsumption(weapon, { mode = null, amount = 1, capBonus = 0 } = {}) {
  const evalRes = evaluateWeaponAmmoForAttack(weapon, { mode, capBonus });
  if (!evalRes.usesAmmo) {
    return {
      allowed: true,
      spent: false,
      reason: null,
      previousCurrent: evalRes.current,
      nextCurrent: evalRes.current,
      max: evalRes.max,
      update: null,
      loadedSnapshot: evalRes.loadedSnapshot
    };
  }
  const units = Math.max(1, Math.trunc(Number(amount ?? 1) || 1));
  if (evalRes.current < units) {
    return {
      allowed: false,
      spent: false,
      reason: "outOfAmmo",
      previousCurrent: evalRes.current,
      nextCurrent: evalRes.current,
      max: evalRes.max,
      update: null,
      loadedSnapshot: evalRes.loadedSnapshot
    };
  }
  const nextCurrent = evalRes.current - units;
  return {
    allowed: true,
    spent: true,
    reason: null,
    previousCurrent: evalRes.current,
    nextCurrent,
    max: evalRes.max,
    update: { "system.ammo.current": nextCurrent },
    loadedSnapshot: evalRes.loadedSnapshot
  };
}

/**
 * Planeja uma recarga completa (puro).
 * Recarga antecipada descarta cargas parciais sem microgerenciar carregadores incompletos.
 */
export function planWeaponReload({
  weapon,
  ammoItem = null,
  capBonus = 0,
  inCombat = false,
  combatResources = null,
  actionCost = "action",
  skipInventory = false,
  manifestSnapshot = null,
  now = Date.now()
} = {}) {
  const cfg = getWeaponAmmoConfig(weapon, { capBonus });
  if (!cfg.usesAmmo || cfg.effectiveMax <= 0 || !cfg.category) {
    return { allowed: false, reason: "weaponUsesNoAmmo" };
  }

  let nextLoadedSnapshot = null;
  let ammoItemUpdate = null;

  if (skipInventory) {
    if (manifestSnapshot) {
      nextLoadedSnapshot = buildLoadedAmmoSnapshot(
        {
          id: manifestSnapshot.sourceItemId ?? "",
          name: manifestSnapshot.name ?? "",
          system: {
            ammo: {
              ...manifestSnapshot,
              category: AMMO_CATEGORIES.includes(manifestSnapshot.category) ? manifestSnapshot.category : cfg.category
            }
          }
        },
        { now }
      );
    }
  } else {
    if (!ammoItem || ammoItem.type !== "gear" || !ammoItem.system?.ammo?.isAmmo) {
      return { allowed: false, reason: "noCompatibleAmmo" };
    }
    if (ammoItem.system.ammo.category !== cfg.category) {
      return { allowed: false, reason: "incompatibleCategory" };
    }
    const qty = Math.trunc(Number(ammoItem.system.quantity ?? 0));
    if (qty < 1) {
      return { allowed: false, reason: "emptyReserve" };
    }
    nextLoadedSnapshot = buildLoadedAmmoSnapshot(ammoItem, { now });
    ammoItemUpdate = {
      id: ammoItem.id ?? ammoItem._id,
      nextQuantity: qty - 1
    };
  }

  let nextCombatResources = null;
  if (inCombat) {
    const resourceKind = actionCost === "free" ? "freeReload" : actionCost;
    const actionRes = consumeCombatResource(combatResources ?? {}, resourceKind);
    if (!actionRes.allowed) {
      return {
        allowed: false,
        reason: actionRes.reason || (actionCost === "free" ? "freeReloadUnavailable" : "actionUnavailable")
      };
    }
    nextCombatResources = actionRes.next;
  }

  const discardedCharges = Math.max(0, cfg.current);
  return {
    allowed: true,
    reason: null,
    effectiveMax: cfg.effectiveMax,
    previousCurrent: cfg.current,
    discardedCharges,
    loadedSnapshot: nextLoadedSnapshot,
    ammoName: ammoItem?.name ?? nextLoadedSnapshot?.name ?? "",
    weaponUpdate: {
      "system.ammo.current": cfg.effectiveMax,
      "system.ammo.loadedSnapshot": nextLoadedSnapshot
    },
    ammoItemUpdate,
    nextCombatResources
  };
}

/**
 * Indica se um bloco de munição ou snapshot contém propriedades especiais privilegiadas (GM-only para criar/forjar).
 */
export function hasPrivilegedAmmoGrants(ammoData) {
  if (!ammoData || typeof ammoData !== "object") return false;
  const specialType = resolveSpecialType(ammoData.specialType);
  if (specialType !== "conventional") return true;
  if (Array.isArray(ammoData.damageTags) && ammoData.damageTags.length > 0) return true;
  if (Array.isArray(ammoData.properties) && ammoData.properties.length > 0) return true;
  if (Array.isArray(ammoData.penetrationOrigins) && ammoData.penetrationOrigins.length > 0) return true;
  if (Array.isArray(ammoData.bypassImmunityIds) && ammoData.bypassImmunityIds.length > 0) return true;
  return false;
}

function normalizeSnapshotComparable(snap) {
  if (!snap) return null;
  return {
    sourceItemId: String(snap.sourceItemId ?? ""),
    category: snap.category ?? null,
    specialType: resolveSpecialType(snap.specialType),
    damageTags: normalizeStringList(snap.damageTags, DAMAGE_TAG_CODES).sort(),
    properties: normalizeStringList(snap.properties, ATTACK_PROPERTIES).sort(),
    penetrationOrigins: normalizeStringList(snap.penetrationOrigins, PROTECTION_ORIGINS).sort(),
    bypassImmunityIds: normalizeStringList(snap.bypassImmunityIds).sort()
  };
}

/**
 * Validação fail-closed em `_preUpdate` de arma quando um não-GM altera `system.ammo.loadedSnapshot`.
 * Exige autorização explícita (`echoesAuthorizedReload`) + correspondência exata com item `gear` real do ator.
 */
export function isAuthorizedWeaponReloadUpdate(weaponDoc, changed, options) {
  const prevSnap = weaponDoc?._source?.system?.ammo?.loadedSnapshot ?? weaponDoc?.system?.ammo?.loadedSnapshot ?? null;
  const nextSnap = changed?.system?.ammo?.loadedSnapshot;
  if (nextSnap === undefined) return true;
  if (nextSnap === null || !hasPrivilegedAmmoGrants(nextSnap)) return true;

  const prevNorm = normalizeSnapshotComparable(prevSnap);
  const nextNorm = normalizeSnapshotComparable(nextSnap);
  if (prevNorm && JSON.stringify(prevNorm) === JSON.stringify(nextNorm)) return true;

  if (options?.echoesAuthorizedReload !== true) return false;
  const actor = weaponDoc?.actor;
  const weaponCategory = changed?.system?.ammo?.category ?? weaponDoc?._source?.system?.ammo?.category ?? weaponDoc?.system?.ammo?.category;
  if (!actor || !nextNorm.sourceItemId || !weaponCategory) return false;

  if (nextNorm.sourceItemId.startsWith("manifestation:")) {
    const parts = nextNorm.sourceItemId.split(":");
    if (parts.length !== 3 || !parts[1] || !parts[2]) return false;
    const [, manId, effId] = parts;
    const manItem = actor.items?.get?.(manId);
    if (!manItem || manItem.type !== "manifestation" || manItem.system?.active !== true) return false;
    if (manItem.system.giftId) {
      const gift = actor.items?.get?.(manItem.system.giftId);
      if (!gift || gift.type !== "gift" || gift.system?.active !== true) return false;
    }
    const instances = Array.isArray(manItem.system?.effectInstances) ? manItem.system.effectInstances : [];
    const effInst = instances.find((inst) => inst?.id === effId && inst.enabled !== false && inst.type === "manifestedAmmo");
    if (!effInst || !matchesWeaponAmmoManifestationScope(effInst.config ?? {}, manItem, weaponDoc)) return false;
    const expectedNorm = normalizeSnapshotComparable(buildManifestedAmmoSnapshot(manItem, effInst, weaponDoc));
    return JSON.stringify(nextNorm) === JSON.stringify(expectedNorm);
  }

  const sourceItem = actor.items?.get?.(nextNorm.sourceItemId);
  if (!sourceItem || sourceItem.type !== "gear") return false;
  const srcAmmo = sourceItem.system?.ammo;
  if (!srcAmmo?.isAmmo || srcAmmo.category !== weaponCategory) return false;
  if (Math.trunc(Number(sourceItem.system?.quantity ?? 0)) < 1) return false;

  const expectedNorm = normalizeSnapshotComparable(buildLoadedAmmoSnapshot(sourceItem));
  return JSON.stringify(nextNorm) === JSON.stringify(expectedNorm);
}

/**
 * Consome 1 unidade de carga da arma após rolagem de ataque confirmada.
 */
export async function consumeWeaponAmmo(actor, weapon, { mode = null, amount = 1, capBonus = 0, alreadyLocked = false } = {}) {
  const execute = async () => {
    const liveWeapon = resolveLiveOwnedItem(actor, weapon);
    if (!liveWeapon) return { allowed: false, spent: false, reason: "missingWeapon" };
    const plan = planWeaponAmmoConsumption(liveWeapon, { mode, amount, capBonus });
    if (!plan.allowed || !plan.spent) return plan;
    if (plan.update && (game.user?.isGM || actor?.isOwner)) {
      const updated = await withPlannedAmmoWrite(liveWeapon, plan.nextCurrent, () => liveWeapon.update(plan.update));
      if (updated === null || updated === false) return { allowed: false, spent: false, reason: "reloadUnavailable" };
    }
    return plan;
  };
  if (alreadyLocked) return execute();
  const lockedRes = await withWeaponAmmoLock(actor, weapon, execute);
  return lockedRes?.locked ? { allowed: false, spent: false, reason: "concurrentOperation" } : lockedRes;
}

export async function setWeaponAmmoCurrent(weapon, value) {
  if (!game.user?.isGM || weapon?.type !== "weapon" || !weapon.system?.ammo?.usesAmmo) return null;
  const result = await withWeaponAmmoLock(weapon.actor, weapon, async () => {
    const live = resolveLiveOwnedItem(weapon.actor, weapon);
    if (!live) return null;
    const { capBonus } = resolveActorWeaponAmmoManifestations(live.actor, live);
    const { effectiveMax } = getWeaponAmmoConfig(live, { capBonus });
    const next = Math.min(effectiveMax, Math.max(0, Math.trunc(Number(value) || 0)));
    await live.update({ "system.ammo.current": next });
    return next;
  });
  return result?.locked ? null : result;
}

export async function requestWeaponReload(actor, weapon, { ammoItem, manifestedOptionId, gmReload = false, expected } = {}) {
  if (!actor?.isOwner || actor.limited || weapon?.type !== "weapon") return null;
  const activeGM = game.users?.activeGM;
  const result = activeGM && activeGM.id !== game.user?.id
    ? await activeGM.query(reloadWeaponQuery, { actorUuid: actor.uuid, weaponId: weapon.id, ammoId: ammoItem?.id, manifestedOptionId, gmReload, expected })
    : await reloadWeapon(actor, weapon, { ammoItem, skipInventory: Boolean(manifestedOptionId || (gmReload && game.user.isGM)), manifestedOptionId, expected });
  if (result && !result.reloaded) {
    const key = `ECHOES.Ammo.errors.${result.reason}`;
    ui.notifications?.warn?.(game.i18n.localize(game.i18n.has(key) ? key : "ECHOES.Ammo.errors.reloadUnavailable"));
  }
  return result;
}

export function registerWeaponReloadQuery() {
  if (!CONFIG?.queries) return;
  CONFIG.queries[reloadWeaponQuery] = async (payload = {}, queryOptions = {}) => {
    if (!game.user?.isGM || (game.users?.activeGM && game.users.activeGM.id !== game.user.id)) {
      return { reloaded: false, reason: "reloadUnavailable" };
    }
    const { actorUuid, weaponId, ammoId, manifestedOptionId, expected } = payload;
    const doc = typeof actorUuid === "string" ? await fromUuid(actorUuid).catch(() => null) : null;
    const actor = doc?.actor ?? doc;
    const auth = await authorizeQuerySender({
      payload, queryOptions,
      canExecute: (user) => Boolean(actor?.testUserPermission?.(user, "OWNER"))
    });
    const weapon = auth.ok ? actor.items?.get(weaponId) : null;
    if (weapon?.type !== "weapon" || !Number.isSafeInteger(expected?.current)) {
      return { reloaded: false, reason: "reloadUnavailable" };
    }
    return reloadWeapon(actor, weapon, {
      ammoItem: ammoId ? actor.items.get(ammoId) : null,
      skipInventory: Boolean(manifestedOptionId || (payload.gmReload && auth.user?.isGM)),
      manifestedOptionId,
      expected,
      allowGmBypass: Boolean(auth.user?.isGM)
    });
  };
}

/**
 * Recarrega a arma com uma unidade de munição compatível do inventário, com trava contra duplo clique.
 */
export async function reloadWeapon(
  actor,
  weapon,
  {
    ammoItem = null,
    capBonus = undefined,
    actionCost = undefined,
    skipInventory = false,
    manifestSnapshot = null,
    manifestedOptionId = null,
    combat = null,
    combatant = null,
    expected = null,
    allowGmBypass = Boolean(globalThis.game?.user?.isGM)
  } = {}
) {
  if (!actor || !weapon) return { reloaded: false, reason: "missingWeapon" };

  const lockKey = actor.uuid ?? actor.id ?? actor;
  if (ammoReloadLocks.has(lockKey)) return { reloaded: false, reason: "concurrentOperation" };
  ammoReloadLocks.add(lockKey);
  try {
    return await executeWeaponReload(actor, weapon, {
      ammoItem, capBonus, actionCost, skipInventory, manifestSnapshot, manifestedOptionId, combat, combatant, expected, allowGmBypass
    });
  } finally {
    ammoReloadLocks.delete(lockKey);
  }
}

async function executeWeaponReload(actor, weapon, {
  ammoItem, capBonus, actionCost, skipInventory, manifestSnapshot, manifestedOptionId, combat, combatant, expected, allowGmBypass
}) {
  const lockedResult = await withWeaponAmmoLock(actor, weapon, async () => {
    const liveWeapon = resolveLiveOwnedItem(actor, weapon);
    const liveAmmoItem = ammoItem ? resolveLiveOwnedItem(actor, ammoItem) : null;
    if (!liveWeapon) return { reloaded: false, reason: "missingWeapon" };
    if (expected) {
      const ammo = liveWeapon.system?.ammo;
      if (expected.current !== ammo?.current || expected.loadedAt !== (ammo?.loadedSnapshot?.loadedAt ?? null)) {
        return { reloaded: false, reason: "reloadStateChanged" };
      }
    }

    const activeCombat = combat ?? getActiveEchoesCombat();
    const liveCombatant = combatant ?? (activeCombat ? findCombatantForActor(activeCombat, actor) : null);
    const inCombat = Boolean(activeCombat?.started && liveCombatant);
    const combatResources = liveCombatant ? getCombatantResourceState(liveCombatant) : null;

    const ammoMods = resolveActorWeaponAmmoManifestations(actor, liveWeapon);
    const effectiveCapBonus = capBonus !== undefined ? capBonus : ammoMods.capBonus;
    const effectiveActionCost = actionCost !== undefined
      ? actionCost
      : resolveEffectiveReloadActionCost(ammoMods, combatResources);

    let effectiveManifestSnapshot = manifestSnapshot;
    if (skipInventory && !effectiveManifestSnapshot) {
      const chosenOption = manifestedOptionId
        ? ammoMods.manifestedOptions.find((opt) => opt.optionId === manifestedOptionId)
        : ammoMods.manifestedOptions[0];
      if (chosenOption) {
        effectiveManifestSnapshot = chosenOption.snapshot;
      } else if (!allowGmBypass) {
        if (globalThis.game?.i18n?.has?.("ECHOES.Ammo.errors.noManifestedAmmo")) {
          globalThis.ui?.notifications?.warn?.(globalThis.game.i18n.localize("ECHOES.Ammo.errors.noManifestedAmmo"));
        }
        return { reloaded: false, reason: "noManifestedAmmo" };
      }
    }

    const plan = planWeaponReload({
      weapon: liveWeapon,
      ammoItem: liveAmmoItem,
      capBonus: effectiveCapBonus,
      inCombat,
      combatResources,
      actionCost: effectiveActionCost,
      skipInventory,
      manifestSnapshot: effectiveManifestSnapshot
    });

    if (!plan.allowed) {
      const msgKey = `ECHOES.Ammo.errors.${plan.reason}`;
      if (!expected && globalThis.game?.i18n?.has?.(msgKey)) {
        globalThis.ui?.notifications?.warn?.(globalThis.game.i18n.localize(msgKey));
      }
      return { reloaded: false, reason: plan.reason };
    }

    const reloaded = await withPlannedAmmoWrite(liveWeapon, plan.effectiveMax, async () => {
      const options = { echoesAuthorizedReload: true };
      if (plan.ammoItemUpdate && liveWeapon.parent === actor && liveAmmoItem.parent === actor) {
        const updates = await actor.updateEmbeddedDocuments("Item", [
          { _id: liveWeapon.id, ...plan.weaponUpdate },
          { _id: liveAmmoItem.id, "system.quantity": plan.ammoItemUpdate.nextQuantity }
        ], options);
        return updates.some((item) => item.id === liveWeapon.id);
      }
      const updated = await liveWeapon.update(plan.weaponUpdate, options);
      if (updated === null || updated === false) return false;
      if (plan.ammoItemUpdate) await liveAmmoItem.update({ "system.quantity": plan.ammoItemUpdate.nextQuantity });
      return true;
    });
    if (!reloaded) return { reloaded: false, reason: "reloadUnavailable" };

    if (inCombat && liveCombatant && plan.nextCombatResources) {
      await updateCombatantResources(liveCombatant, plan.nextCombatResources);
    }

    return {
      reloaded: true,
      effectiveMax: plan.effectiveMax,
      discardedCharges: plan.discardedCharges,
      loadedSnapshot: plan.loadedSnapshot,
      ammoName: plan.ammoName,
      actionCost: effectiveActionCost
    };
  });

  if (lockedResult?.locked) {
    if (!expected) globalThis.ui?.notifications?.warn?.(globalThis.game?.i18n?.localize?.("ECHOES.Ammo.errors.concurrentOperation"));
    return { reloaded: false, reason: "concurrentOperation" };
  }
  return lockedResult;
}
