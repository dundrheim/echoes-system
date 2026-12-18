import {
  ATTACK_PROPERTIES,
  ATTRIBUTE_IDS,
  DAMAGE_TAG_CODES,
  DAMAGE_TYPES,
  PROTECTION_ORIGINS,
  RANGE_BANDS,
  RULES,
  SKILL_IDS,
  normalizeManifestationActivation
} from "../constants.mjs";
import { ECHOES_CONFIG } from "../config.mjs";
import { hasPrivilegedAmmoGrants } from "./ammunition.mjs";

const MODE_OVERRIDES = {
  damageType: (value) => DAMAGE_TYPES.includes(value),
  damageFormula: (value) => typeof value === "string" && Boolean(value.trim()),
  flatDamageBonus: Number.isSafeInteger,
  lethality: (value) => Number.isSafeInteger(value) && value >= 0,
  range: (value) => RANGE_BANDS.includes(value),
  attributeId: (value) => ATTRIBUTE_IDS.includes(value),
  skillId: (value) => SKILL_IDS.includes(value)
};

function readChoices(values, allowed) {
  if (!Array.isArray(values) || values.some((value) => !allowed.includes(value))) return null;
  return [...new Set(values)];
}

export function isAttackNatureSupported(nature) {
  return DAMAGE_TYPES.includes(nature ?? "physical");
}

const PRIVILEGED_MANIFESTATION_EFFECT_TYPES = new Set([
  "amplifyProtectionCommon",
  "amplifyProtectionExotic",
  "immunityCommon",
  "immunityExotic",
  "unbreakableGuard",
  "regeneration",
  "vulnerability",
  "penetration",
  "bypassImmunity",
  "imbueAttack",
  "alterDamageType",
  "fastReload",
  "expandedCapacity",
  "manifestedAmmo"
]);

function normalizeManifestationEffectGrant(effect) {
  if (!effect || !PRIVILEGED_MANIFESTATION_EFFECT_TYPES.has(effect.type)) return null;
  const cfg = effect.config ?? {};
  if (effect.type === "penetration") {
    const origins = Array.isArray(cfg.penetrationOrigins) ? [...new Set(cfg.penetrationOrigins)].sort() : [];
    if (origins.length === 0) return null;
    return [
      effect.id ?? "",
      effect.type,
      effect.enabled !== false,
      origins,
      cfg.weaponCategory ?? "",
      cfg.damageType ?? "",
      Boolean(cfg.giftOnly)
    ];
  }
  return [
    effect.id ?? "",
    effect.type,
    effect.enabled !== false,
    {
      intensity: cfg.intensity ?? "",
      bonus: cfg.bonus ?? 0,
      severity: cfg.severity ?? "",
      frequency: cfg.frequency ?? "",
      allowWhileDowned: Boolean(cfg.allowWhileDowned),
      origin: cfg.origin ?? "",
      nature: cfg.nature ?? "",
      wholeAttack: Boolean(cfg.wholeAttack),
      immunityId: cfg.immunityId ?? "",
      damageTags: Array.isArray(cfg.damageTags) ? [...new Set(cfg.damageTags)].sort() : [],
      properties: Array.isArray(cfg.properties) ? [...new Set(cfg.properties)].sort() : [],
      requiresProperties: Array.isArray(cfg.requiresProperties) ? [...new Set(cfg.requiresProperties)].sort() : [],
      exceptProperties: Array.isArray(cfg.exceptProperties) ? [...new Set(cfg.exceptProperties)].sort() : [],
      bypassImmunityIds: Array.isArray(cfg.bypassImmunityIds) ? [...new Set(cfg.bypassImmunityIds)].sort() : [],
      weaponCategory: cfg.weaponCategory ?? "",
      ammoCategory: cfg.ammoCategory ?? "",
      specialType: cfg.specialType ?? "",
      capBonus: cfg.capBonus ?? 0,
      damageType: cfg.damageType ?? "",
      giftOnly: Boolean(cfg.giftOnly)
    }
  ];
}

/** Identifica as autorizações explícitas de um item para proteger sua edição no documento. */
export function getAttackGrants(type, system = {}) {
  const modeGroups = type === "weapon" ? [[null, system?.attackModes]]
    : type === "manifestation" && Array.isArray(system?.effectInstances)
      ? system.effectInstances.filter((effect) => effect?.type === "supernaturalAttack")
        .map((effect) => [effect.id, effect.config?.attackModes])
      : [];
  const grants = [];
  for (const [effectId, modes] of modeGroups) {
    for (const mode of Array.isArray(modes) ? modes : []) {
      const origins = mode?.penetrationOrigins;
      const ids = mode?.bypassImmunityIds;
      if (!origins?.length && !ids?.length) continue;
      grants.push(JSON.stringify([effectId, mode.id, origins ?? [], ids ?? []]));
    }
  }
  if (type === "manifestation" && Array.isArray(system?.effectInstances)) {
    for (const effect of system.effectInstances) {
      const normalized = normalizeManifestationEffectGrant(effect);
      if (normalized) grants.push(JSON.stringify(["manEffect", ...normalized]));
    }
  }
  if (type === "gear" && system?.ammo?.isAmmo && hasPrivilegedAmmoGrants(system.ammo)) {
    const ammo = system.ammo;
    grants.push(JSON.stringify([
      "gearAmmo",
      ammo.specialType ?? "conventional",
      Array.isArray(ammo.damageTags) ? [...new Set(ammo.damageTags)].sort() : [],
      Array.isArray(ammo.properties) ? [...new Set(ammo.properties)].sort() : [],
      Array.isArray(ammo.penetrationOrigins) ? [...new Set(ammo.penetrationOrigins)].sort() : [],
      Array.isArray(ammo.bypassImmunityIds) ? [...new Set(ammo.bypassImmunityIds)].sort() : []
    ]));
  }
  if (type === "weapon" && system?.category === "supernatural"
    && (system?.supernatural?.gmAuthorized === true || Boolean(String(system?.supernatural?.manifestationId ?? "").trim()))) {
    const sup = system.supernatural ?? {};
    grants.push(JSON.stringify([
      "supernaturalWeapon",
      Boolean(sup.gmAuthorized),
      String(sup.manifestationId ?? "").trim(),
      String(sup.attackInstanceId ?? "").trim(),
      String(system.damageFormula ?? ""),
      Number(system.flatDamageBonus ?? 0),
      Number(system.lethality ?? RULES.defaultLethality),
      Number(system.attackBonus ?? 0),
      String(system.range ?? "short"),
      String(system.damageType ?? "physical"),
      String(system.attributeId ?? "spirit"),
      String(system.skillId ?? "channeling"),
      Array.isArray(system.attackModes) ? system.attackModes : null,
      Boolean(system.ammo?.usesAmmo),
      system.ammo?.category ?? null,
      Number(system.ammo?.max ?? 0)
    ]));
  }
  return grants.sort();
}

function matchesOffensiveManifestationScope(cfg, manifestation, weapon) {
  const weaponCat = weapon?.system?.category ?? "";
  const weaponDmgType = weapon?.system?.damageType ?? "";
  const weaponGiftId = weapon?.system?.giftId ?? "";
  if (cfg.weaponCategory && cfg.weaponCategory !== weaponCat) return false;
  if (cfg.damageType && cfg.damageType !== weaponDmgType) return false;
  if (cfg.giftOnly && (!weaponGiftId || manifestation?.system?.giftId !== weaponGiftId)) return false;
  return true;
}

/**
 * Coleta concessões ofensivas de Manifestações ativas compatíveis com a arma/ataque
 * (`alterDamageType`, `imbueAttack`, `penetration`, `bypassImmunity`).
 */
export function collectOffensiveManifestationGrants(actor, weapon = null) {
  const result = {
    alterDamageTags: [],
    imbueDamageTags: [],
    imbueProperties: [],
    penetrationOrigins: [],
    bypassImmunityIds: []
  };
  if (!actor) return result;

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
      if (!matchesOffensiveManifestationScope(cfg, item, weapon)) continue;

      if (inst.type === "alterDamageType") {
        const tags = readChoices(cfg.damageTags ?? [], DAMAGE_TAG_CODES);
        if (tags?.length) {
          for (const t of tags) {
            if (!result.alterDamageTags.includes(t)) result.alterDamageTags.push(t);
          }
        }
      } else if (inst.type === "imbueAttack") {
        const tags = readChoices(cfg.damageTags ?? [], DAMAGE_TAG_CODES);
        const props = readChoices(cfg.properties ?? [], ATTACK_PROPERTIES);
        if (tags?.length) {
          for (const t of tags) {
            if (!result.imbueDamageTags.includes(t)) result.imbueDamageTags.push(t);
          }
        }
        if (props?.length) {
          for (const p of props) {
            if (!result.imbueProperties.includes(p)) result.imbueProperties.push(p);
          }
        }
      } else if (inst.type === "penetration") {
        const origins = readChoices(cfg.penetrationOrigins ?? [], PROTECTION_ORIGINS);
        if (origins?.length) {
          for (const o of origins) {
            if (!result.penetrationOrigins.includes(o)) result.penetrationOrigins.push(o);
          }
        }
      } else if (inst.type === "bypassImmunity") {
        const ids = Array.isArray(cfg.bypassImmunityIds)
          ? cfg.bypassImmunityIds.map((id) => String(id ?? "").trim()).filter(Boolean)
          : [];
        for (const id of ids) {
          if (!result.bypassImmunityIds.includes(id)) result.bypassImmunityIds.push(id);
        }
      }
    }
  }

  return result;
}

/**
 * Aplica concessões ofensivas de Manifestações ativas sobre um snapshot de modo de ataque sem mutar o original.
 */
export function applyOffensiveManifestationEffectsToAttackMode(actor, weapon, snapshot) {
  const grants = collectOffensiveManifestationGrants(actor, weapon);
  const damageTags = grants.alterDamageTags.length > 0
    ? [...grants.alterDamageTags]
    : [...(snapshot?.damageTags ?? [])];
  for (const t of grants.imbueDamageTags) {
    if (!damageTags.includes(t)) damageTags.push(t);
  }
  const properties = [...new Set([...(snapshot?.properties ?? []), ...grants.imbueProperties])];
  const penetrationOrigins = [...new Set([...(snapshot?.penetrationOrigins ?? []), ...grants.penetrationOrigins])];
  const bypassImmunityIds = [...new Set([...(snapshot?.bypassImmunityIds ?? []), ...grants.bypassImmunityIds])];
  if (!snapshot && !damageTags.length && !properties.length && !penetrationOrigins.length && !bypassImmunityIds.length) {
    return null;
  }

  return {
    ...snapshot,
    damageTags,
    properties,
    ...(penetrationOrigins.length ? { penetrationOrigins } : {}),
    ...(bypassImmunityIds.length ? { bypassImmunityIds } : {})
  };
}

/** Returns the modes declared by the source. Null indicates an unusable configuration. */
export function getWeaponAttackModes(weapon) {
  const system = weapon?.system;
  if (!system || !isAttackNatureSupported(system.damageType)
    || !isAttackNatureSupported(weapon._source?.system?.damageType)) return null;
  const sourceModes = system.attackModes;
  if (sourceModes == null) return [];
  if (!Array.isArray(sourceModes) || sourceModes.length === 0) return null;

  const modes = new Map();
  for (const mode of sourceModes) {
    if (typeof mode?.id !== "string" || !mode.id.trim() || modes.has(mode.id)) return null;
    if (typeof mode.label !== "string" || !mode.label.trim()) return null;
    const damageTags = readChoices(mode.damageTags ?? [], DAMAGE_TAG_CODES);
    const properties = readChoices(mode.properties ?? [], ATTACK_PROPERTIES);
    const optionalDamageTags = readChoices(mode.optionalDamageTags ?? [], DAMAGE_TAG_CODES);
    const optionalProperties = readChoices(mode.optionalProperties ?? [], ATTACK_PROPERTIES);
    if (!damageTags || !properties || !optionalDamageTags || !optionalProperties) return null;
    const penetrationOrigins = readChoices(mode.penetrationOrigins ?? [], PROTECTION_ORIGINS);
    const bypassImmunityIds = mode.bypassImmunityIds ?? [];
    if (!penetrationOrigins || !Array.isArray(bypassImmunityIds)
      || bypassImmunityIds.some((id) => typeof id !== "string" || !id.trim())) return null;
    if (damageTags.length + optionalDamageTags.length === 0) return null;

    const overrides = {};
    for (const [key, validate] of Object.entries(MODE_OVERRIDES)) {
      const value = mode[key];
      if (value == null) continue;
      if (!validate(value)) return null;
      overrides[key] = value;
    }
    modes.set(mode.id, {
      id: mode.id,
      label: mode.label.trim(),
      overrides,
      damageTags,
      properties,
      optionalDamageTags: optionalDamageTags.filter((tag) => !damageTags.includes(tag)),
      optionalProperties: optionalProperties.filter((property) => !properties.includes(property)),
      penetrationOrigins,
      bypassImmunityIds: [...new Set(bypassImmunityIds)],
      usesAmmo: typeof mode.usesAmmo === "boolean" ? mode.usesAmmo : null
    });
  }
  return [...modes.values()];
}

export function weaponDamageChoices(modes) {
  return [...new Set(modes.flatMap(mode => [...mode.damageTags, ...mode.optionalDamageTags]))];
}

/** Resolves a choice against the source, accepting IDs only from its optional lists. */
export function resolveWeaponAttackMode(weapon, selection = {}) {
  const modes = getWeaponAttackModes(weapon);
  if (!modes) return null;
  if (selection?.damageTags !== undefined) {
    const damageTags = readChoices(selection.damageTags, weaponDamageChoices(modes));
    if (!damageTags?.length) return null;
    // A escolha livre não herda atributos ou privilégios exclusivos de um perfil.
    const common = key => modes[0][key].filter(value => modes.every(mode => mode[key].includes(value)));
    const snapshot = { id: "base", label: weapon.name, damageTags, properties: common("properties") };
    for (const key of ["penetrationOrigins", "bypassImmunityIds"]) {
      const values = common(key);
      if (values.length) snapshot[key] = values;
    }
    return { weapon, snapshot };
  }
  const { modeId = null, optionalDamageTags = [], optionalProperties = [] } = selection ?? {};
  if (modes.length === 0) {
    if (modeId != null || readChoices(optionalDamageTags, []) === null
      || readChoices(optionalProperties, []) === null) return null;
    const system = weapon.system.toObject?.() ?? weapon.system;
    return {
      weapon: system.damageType == null
        ? { id: weapon.id, name: weapon.name, img: weapon.img, system: { ...system, damageType: "physical" } }
        : weapon,
      snapshot: null
    };
  }

  const mode = modeId === null ? modes[0] : modes.find((entry) => entry.id === modeId);
  if (!mode) return null;
  const tags = readChoices(optionalDamageTags, mode.optionalDamageTags);
  const properties = readChoices(optionalProperties, mode.optionalProperties);
  if (!tags || !properties || mode.damageTags.length + tags.length === 0) return null;

  return {
    weapon: {
      id: weapon.id,
      name: weapon.name,
      img: weapon.img,
      system: { ...(weapon.system.toObject?.() ?? weapon.system), damageType: weapon.system.damageType ?? "physical", ...mode.overrides }
    },
    snapshot: {
      id: mode.id,
      label: mode.label,
      damageTags: [...mode.damageTags, ...tags],
      properties: [...mode.properties, ...properties],
      ...(mode.penetrationOrigins.length ? { penetrationOrigins: mode.penetrationOrigins } : {}),
      ...(mode.bypassImmunityIds.length ? { bypassImmunityIds: mode.bypassImmunityIds } : {}),
      ...(typeof mode.usesAmmo === "boolean" ? { usesAmmo: mode.usesAmmo } : {}),
      ...(mode.overrides.skillId ? { skillId: mode.overrides.skillId } : {})
    }
  };
}

/** Refresh an embedded weapon from the actor, including synthetic actors. */
export function getLiveAttackWeapon(actor, weapon) {
  if (!weapon?.actor) return weapon;
  if (weapon.actor !== actor && (!weapon.actor.uuid || weapon.actor.uuid !== actor?.uuid)) return null;
  if (typeof actor.items?.get === "function") return actor.items.get(weapon.id) ?? null;
  return Array.from(actor.items ?? []).find((item) => (item?.id ?? item?._id) === weapon.id) ?? null;
}

function readActorItemsList(actor) {
  if (!actor?.items) return [];
  if (actor.items instanceof Map) return Array.from(actor.items.values());
  return Array.from(actor.items);
}

function findActorItemById(actor, itemId) {
  if (!actor || !itemId) return null;
  if (typeof actor.items?.get === "function") return actor.items.get(itemId) ?? null;
  return readActorItemsList(actor).find((item) => (item?.id ?? item?._id) === itemId) ?? null;
}

function normalizeSupernaturalRange(rawRange) {
  const key = String(rawRange ?? "").trim();
  if (RANGE_BANDS.includes(key)) return key;
  if (key === "personal") return "immediate";
  return "short";
}

function resolveSupernaturalFlatDamageBonus(damageFormula, rawFlat) {
  const formula = String(damageFormula || "2d6").trim();
  if (/[+-]\s*\d+\s*$/.test(formula)) return 0;
  const parsed = Number(rawFlat);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

/**
 * Retorna todas as instâncias ativas de `supernaturalAttack` em uma Manifestação.
 */
export function findSupernaturalAttackInstances(manifestation) {
  const sys = manifestation?.system ?? {};
  const instances = Array.isArray(sys.effectInstances) ? sys.effectInstances : [];
  const activeHits = instances.filter(
    (inst) => inst && inst.enabled !== false && inst.type === "supernaturalAttack"
  );
  if (activeHits.length > 0) return activeHits;

  // Fallback legado pré-migração
  if (instances.length === 0 && Number(sys.schemaVersion ?? 1) < 2 && sys.effectType === "supernaturalAttack") {
    return [
      {
        id: "legacy_supernatural_attack",
        type: "supernaturalAttack",
        enabled: true,
        config: {
          damageType: sys.damageType || "physical",
          damageFormula: sys.damageFormula || "2d6",
          skillId: sys.skillScope?.[0] || "channeling",
          range: sys.range || "short",
          lethal: true,
          notes: sys.limitations || ""
        }
      }
    ];
  }
  return [];
}

/**
 * Verifica se a Manifestação possui instância ativa de `supernaturalAttack` pronta para rolagem ofensiva.
 */
export function findSupernaturalAttackInstance(manifestation, instanceId = null) {
  const instances = findSupernaturalAttackInstances(manifestation);
  if (instances.length === 0) return null;
  if (instanceId) {
    return instances.find((inst) => inst.id === instanceId) ?? null;
  }
  return instances[0];
}

/**
 * Constrói uma "arma virtual" compatível com `openAttackDialog` / `rollWeaponAttack`
 * a partir de uma Manifestação com efeito `supernaturalAttack`.
 */
export function buildSupernaturalAttackWeapon(manifestation, attackInstance, parentGift = null) {
  const cfg = attackInstance?.config ?? {};
  const skillId = cfg.skillId && ECHOES_CONFIG.skills[cfg.skillId] ? cfg.skillId : "channeling";
  const defaultAttr = ECHOES_CONFIG.skills[skillId]?.defaultAttribute || "spirit";
  const attributeId = cfg.attributeId && ATTRIBUTE_IDS.includes(cfg.attributeId) ? cfg.attributeId : defaultAttr;
  const rawRange = cfg.range || manifestation?.system?.dimensions?.range || "short";
  const normalizedRange = normalizeSupernaturalRange(rawRange);

  const rawLethality = Number(cfg.lethality);
  const lethality = Number.isFinite(rawLethality) && rawLethality >= 0
    ? Math.trunc(rawLethality)
    : RULES.defaultLethality;

  const damageFormula = String(cfg.damageFormula || "2d6").trim() || "2d6";
  const flatDamageBonus = resolveSupernaturalFlatDamageBonus(damageFormula, cfg.flatDamageBonus);
  const attackBonus = Number.isFinite(Number(cfg.attackBonus)) ? Math.trunc(Number(cfg.attackBonus)) : 0;
  const configuredTags = Array.isArray(cfg.damageTags)
    ? [...new Set(cfg.damageTags.filter((tag) => DAMAGE_TAG_CODES.includes(tag)))]
    : [];
  let attackModes = Array.isArray(cfg.attackModes) && cfg.attackModes.length > 0
    ? cfg.attackModes.map((mode) => ({ ...mode }))
    : null;
  if (configuredTags.length > 0) {
    if (!attackModes) {
      attackModes = [{
        id: "standard",
        label: manifestation.name || "Ataque Sobrenatural",
        damageTags: configuredTags,
        properties: [],
        optionalDamageTags: [],
        optionalProperties: []
      }];
    } else {
      attackModes[0] = {
        ...attackModes[0],
        damageTags: [...new Set([...(attackModes[0].damageTags ?? []), ...configuredTags])]
      };
    }
  }

  return {
    id: `man_atk_${manifestation.id}${attackInstance?.id ? `_${attackInstance.id}` : ""}`,
    name: parentGift ? `${manifestation.name} (${parentGift.name})` : manifestation.name,
    img: manifestation.img || parentGift?.img || "systems/echoes/assets/icons/manifestation.svg",
    type: "weapon",
    system: {
      category: "supernatural",
      firearmSize: null,
      range: normalizedRange,
      attributeId,
      skillId,
      damageFormula,
      damageType: cfg.damageType ?? "physical",
      attackModes,
      flatDamageBonus,
      lethality,
      usesAttributeInDamage: false,
      attackBonus,
      equipped: true,
      isSupernaturalAttack: true,
      giftId: manifestation.system?.giftId ?? "",
      ammo: {
        usesAmmo: false,
        category: null,
        max: 0,
        current: 0,
        loadedSnapshot: null
      },
      supernatural: {
        sourceType: "manifestation",
        manifestationId: manifestation.id ?? "",
        attackInstanceId: attackInstance?.id ?? "",
        gmAuthorized: false,
        presetKey: String(cfg.presetKey ?? "")
      },
      traits: [],
      notes: cfg.notes || manifestation.system?.limitations || ""
    }
  };
}

function evaluateManifestationSourceAvailability(manifestation, parentGift, combatResources = {}) {
  if (!manifestation || manifestation.type !== "manifestation") {
    return { available: false, reason: "sourceMissing" };
  }
  if (manifestation.system?.giftId && (!parentGift || parentGift.type !== "gift")) {
    return { available: false, reason: "parentGiftInactive" };
  }
  if (parentGift && !parentGift.system?.active) {
    return { available: false, reason: "parentGiftInactive" };
  }
  if (!manifestation.system?.active) {
    return { available: false, reason: "manifestationInactive" };
  }
  const rawAct = normalizeManifestationActivation(
    manifestation.system?.dimensions?.activation || manifestation.system?.activation || "action",
    { fallback: "action" }
  );
  if (rawAct === "reaction" && combatResources?.reactionUsed) {
    return { available: false, reason: "reactionUnavailable" };
  }
  const usesPerScene = manifestation.system?.usesPerScene;
  const usesRemaining = manifestation.system?.usesRemaining;
  if (usesPerScene !== null && usesPerScene !== undefined && usesPerScene > 0) {
    const remaining = usesRemaining !== null && usesRemaining !== undefined ? usesRemaining : usesPerScene;
    if (remaining <= 0) {
      return { available: false, reason: "noUsesRemaining" };
    }
  }
  return { available: true, reason: null };
}

/**
 * Valida fail-closed a autorização e projeção de um Ataque Sobrenatural antes de exibir diálogo ou rolar.
 */
export function resolveSupernaturalAttackSource(actor, weapon) {
  if (!weapon || weapon.system?.category !== "supernatural") {
    return { authorized: true, weapon, isProjection: false, reason: null };
  }
  if (actor?.type === "npc") {
    return { authorized: true, weapon, isProjection: false, reason: null };
  }

  const sup = weapon.system?.supernatural ?? {};
  const manifestationId = String(sup.manifestationId ?? "").trim();
  const attackInstanceId = String(sup.attackInstanceId ?? "").trim();

  if (manifestationId) {
    const manifestation = findActorItemById(actor, manifestationId);
    if (!manifestation || manifestation.type !== "manifestation") {
      return { authorized: false, weapon: null, isProjection: true, reason: "sourceMissing" };
    }
    const parentGift = manifestation.system?.giftId
      ? findActorItemById(actor, manifestation.system.giftId)
      : null;
    const avail = evaluateManifestationSourceAvailability(
      manifestation,
      parentGift,
      actor?.system?.combatResources
    );
    if (!avail.available) {
      return { authorized: false, weapon: null, isProjection: true, reason: avail.reason };
    }
    const inst = findSupernaturalAttackInstance(manifestation, attackInstanceId || null);
    if (!inst) {
      return { authorized: false, weapon: null, isProjection: true, reason: "instanceDisabled" };
    }
    return {
      authorized: true,
      weapon: buildSupernaturalAttackWeapon(manifestation, inst, parentGift),
      isProjection: true,
      reason: null
    };
  }

  if (sup.gmAuthorized === true) {
    return { authorized: true, weapon, isProjection: false, reason: null };
  }

  // Compatibilidade estrita com armas sobrenaturais legadas não classificadas pré-v3.1
  const isLegacyUnclassified = weapon.system?.attackModes == null
    && !String(weapon.system?.presetId ?? "").trim()
    && !String(sup.sourceType ?? "").trim()
    && !String(sup.presetKey ?? "").trim();
  if (isLegacyUnclassified) {
    return { authorized: true, weapon, isProjection: false, reason: null };
  }

  return { authorized: false, weapon: null, isProjection: false, reason: "unauthorizedSupernaturalOnPc" };
}

/**
 * Projeta dinamicamente (somente leitura, sem criar Item duplicado nem cobrar PM)
 * todos os Ataques Sobrenaturais derivados das Manifestações do ator.
 */
export function collectActorSupernaturalAttackProjections(actor) {
  if (!actor) return [];
  const items = readActorItemsList(actor);
  const itemsById = new Map(items.map((item) => [item.id ?? item._id, item]));
  const combatResources = actor.system?.combatResources ?? {};
  const projections = [];

  for (const item of items) {
    if (item?.type !== "manifestation") continue;
    const instances = findSupernaturalAttackInstances(item);
    if (instances.length === 0) continue;

    const parentGift = item.system?.giftId ? itemsById.get(item.system.giftId) ?? null : null;
    const avail = evaluateManifestationSourceAvailability(item, parentGift, combatResources);

    for (const inst of instances) {
      const virtualWeapon = buildSupernaturalAttackWeapon(item, inst, parentGift);
      projections.push({
        manifestation: item,
        manifestationId: item.id ?? item._id,
        parentGift,
        giftName: parentGift?.name ?? "",
        attackInstance: inst,
        instanceId: inst.id,
        virtualWeapon,
        available: avail.available,
        reason: avail.reason
      });
    }
  }

  return projections;
}
