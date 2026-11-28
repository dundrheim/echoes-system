import {
  ATTRIBUTE_IDS,
  SKILL_IDS,
  DAMAGE_TYPES,
  CONSEQUENCE_SLOTS,
  RANGE_BANDS,
  NPC_CATEGORIES,
  WEAPON_CATEGORIES,
  ARMOR_COVERAGES,
  GIFT_ORIGINS,
  MANIFESTATION_INTENSITIES,
  MANIFESTATION_ACTIVATIONS,
  MANIFESTATION_AREAS,
  MANIFESTATION_EFFECT_TYPES,
  RULES
} from "./constants.mjs";

/**
 * Configuração centralizada do sistema Echoes exposta em CONFIG.ECHOES.
 */
export const ECHOES_CONFIG = {
  rules: RULES,

  difficulties: [
    { value: 7, id: "easy", label: "ECHOES.Difficulties.easy" },
    { value: 10, id: "standard", label: "ECHOES.Difficulties.standard" },
    { value: 13, id: "hard", label: "ECHOES.Difficulties.hard" },
    { value: 16, id: "extreme", label: "ECHOES.Difficulties.extreme" },
    { value: 19, id: "legendary", label: "ECHOES.Difficulties.legendary" },
    { value: 22, id: "supernatural", label: "ECHOES.Difficulties.supernatural" }
  ],

  defaultImages: {
    actor: "systems/echoes/assets/placeholder-portrait.svg",
    weapon: "systems/echoes/assets/icons/weapon.svg",
    armor: "systems/echoes/assets/icons/armor.svg",
    gear: "systems/echoes/assets/icons/gear.svg",
    gift: "systems/echoes/assets/icons/gift.svg",
    manifestation: "systems/echoes/assets/icons/manifestation.svg"
  },

  attributes: Object.fromEntries(
    ATTRIBUTE_IDS.map((id) => [
      id,
      {
        id,
        label: `ECHOES.Attributes.${id}.label`,
        short: `ECHOES.Attributes.${id}.short`,
        description: `ECHOES.Attributes.${id}.description`
      }
    ])
  ),

  skills: {
    athletics: { id: "athletics", label: "ECHOES.Skills.athletics", defaultAttribute: "physical" },
    unarmed: { id: "unarmed", label: "ECHOES.Skills.unarmed", defaultAttribute: "physical" },
    melee: { id: "melee", label: "ECHOES.Skills.melee", defaultAttribute: "physical" },
    ranged: { id: "ranged", label: "ECHOES.Skills.ranged", defaultAttribute: "reflexes" },
    stealth: { id: "stealth", label: "ECHOES.Skills.stealth", defaultAttribute: "reflexes" },
    perception: { id: "perception", label: "ECHOES.Skills.perception", defaultAttribute: "reflexes" },
    investigation: { id: "investigation", label: "ECHOES.Skills.investigation", defaultAttribute: "intellect" },
    technology: { id: "technology", label: "ECHOES.Skills.technology", defaultAttribute: "intellect" },
    medicine: { id: "medicine", label: "ECHOES.Skills.medicine", defaultAttribute: "intellect" },
    knowledge: { id: "knowledge", label: "ECHOES.Skills.knowledge", defaultAttribute: "intellect" },
    influence: { id: "influence", label: "ECHOES.Skills.influence", defaultAttribute: "presence" },
    deception: { id: "deception", label: "ECHOES.Skills.deception", defaultAttribute: "presence" },
    channeling: { id: "channeling", label: "ECHOES.Skills.channeling", defaultAttribute: "spirit" },
    survival: { id: "survival", label: "ECHOES.Skills.survival", defaultAttribute: "physical" },
    piloting: { id: "piloting", label: "ECHOES.Skills.piloting", defaultAttribute: "reflexes" }
  },

  skillOrder: SKILL_IDS,
  attributeOrder: ATTRIBUTE_IDS,

  damageTypes: Object.fromEntries(
    DAMAGE_TYPES.map((id) => [id, `ECHOES.DamageTypes.${id}`])
  ),

  consequenceSlots: Object.fromEntries(
    CONSEQUENCE_SLOTS.map((id) => [
      id,
      {
        id,
        label: `ECHOES.Consequences.${id}`,
        penalty: RULES.consequencePenalties[id]
      }
    ])
  ),

  ranges: Object.fromEntries(
    RANGE_BANDS.map((id) => [id, `ECHOES.Ranges.${id}`])
  ),

  npcCategories: Object.fromEntries(
    NPC_CATEGORIES.map((id) => [id, `ECHOES.NpcCategories.${id}`])
  ),

  weaponCategories: Object.fromEntries(
    WEAPON_CATEGORIES.map((id) => [id, `ECHOES.WeaponCategories.${id}`])
  ),

  armorCoverages: Object.fromEntries(
    ARMOR_COVERAGES.map((id) => [id, `ECHOES.ArmorCoverages.${id}`])
  ),

  giftOrigins: Object.fromEntries(
    GIFT_ORIGINS.map((id) => [id, `ECHOES.GiftOrigins.${id}`])
  ),

  manifestationIntensities: Object.fromEntries(
    MANIFESTATION_INTENSITIES.map((id) => [id, `ECHOES.ManifestationIntensities.${id}`])
  ),

  manifestationActivations: Object.fromEntries(
    MANIFESTATION_ACTIVATIONS.map((id) => [id, `ECHOES.ManifestationActivations.${id}`])
  ),

  manifestationAreas: Object.fromEntries(
    MANIFESTATION_AREAS.map((id) => [id, `ECHOES.ManifestationAreas.${id}`])
  ),

  manifestationEffectTypes: Object.fromEntries(
    MANIFESTATION_EFFECT_TYPES.map((id) => [id, `ECHOES.ManifestationEffectTypes.${id}`])
  )
};
