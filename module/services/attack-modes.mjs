import {
  ATTACK_PROPERTIES,
  ATTRIBUTE_IDS,
  DAMAGE_TAG_CODES,
  DAMAGE_TYPES,
  RANGE_BANDS,
  SKILL_IDS
} from "../constants.mjs";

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
      optionalProperties: optionalProperties.filter((property) => !properties.includes(property))
    });
  }
  return [...modes.values()];
}

/** Resolves a choice against the source, accepting IDs only from its optional lists. */
export function resolveWeaponAttackMode(weapon, selection = {}) {
  const modes = getWeaponAttackModes(weapon);
  if (!modes) return null;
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
      properties: [...mode.properties, ...properties]
    }
  };
}

/** Refresh an embedded weapon from the actor, including synthetic actors. */
export function getLiveAttackWeapon(actor, weapon) {
  if (!weapon?.actor) return weapon;
  if (weapon.actor !== actor && (!weapon.actor.uuid || weapon.actor.uuid !== actor?.uuid)) return null;
  return actor.items?.get?.(weapon.id) ?? null;
}
