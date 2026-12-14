import {
  ATTRIBUTE_IDS,
  SKILL_IDS,
  DAMAGE_TYPES,
  CONSEQUENCE_SLOTS,
  CONSEQUENCE_DEGREES,
  RANGE_BANDS,
  MANIFESTATION_RANGE_OPTIONS,
  MANIFESTATION_DURATION_OPTIONS,
  NPC_CATEGORIES,
  NPC_SIZES,
  NPC_CAPACITY_ACTIVATIONS,
  WEAPON_CATEGORIES,
  FIREARM_SIZES,
  ARMOR_COVERAGES,
  GIFT_ORIGINS,
  MANIFESTATION_INTENSITIES,
  MANIFESTATION_ACTIVATIONS,
  MANIFESTATION_AREAS,
  MANIFESTATION_EFFECT_TYPES,
  AMMO_CATEGORIES,
  AMMO_SPECIAL_TYPES,
  RULES
} from "./constants.mjs";
import { EFFECT_CATEGORIES, EFFECT_CATALOG } from "./services/effects-catalog.mjs";

/**
 * Configuração centralizada do sistema Echoes exposta em CONFIG.ECHOES (v0.3.0).
 */
export const ECHOES_CONFIG = {
  rules: RULES,

  difficulties: [
    { value: RULES.difficulties[0], id: "trivial", label: "ECHOES.Difficulties.trivial" },
    { value: RULES.difficulties[1], id: "easy", label: "ECHOES.Difficulties.easy" },
    { value: RULES.difficulties[2], id: "simple", label: "ECHOES.Difficulties.simple" },
    { value: RULES.difficulties[3], id: "moderate", label: "ECHOES.Difficulties.moderate" },
    { value: RULES.difficulties[4], id: "challenging", label: "ECHOES.Difficulties.challenging" },
    { value: RULES.difficulties[5], id: "hard", label: "ECHOES.Difficulties.hard" },
    { value: RULES.difficulties[6], id: "veryHard", label: "ECHOES.Difficulties.veryHard" },
    { value: RULES.difficulties[7], id: "extreme", label: "ECHOES.Difficulties.extreme" },
    { value: RULES.difficulties[8], id: "extraordinary", label: "ECHOES.Difficulties.extraordinary" },
    { value: RULES.difficulties[9], id: "supernatural", label: "ECHOES.Difficulties.supernatural" },
    { value: RULES.difficulties[10], id: "legendary", label: "ECHOES.Difficulties.legendary" }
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

  consequenceDegrees: Object.fromEntries(
    CONSEQUENCE_DEGREES.map((id) => [id, `ECHOES.Consequences.${id}`])
  ),

  ranges: Object.fromEntries(
    RANGE_BANDS.map((id) => [id, `ECHOES.Ranges.${id}`])
  ),

  manifestationRanges: Object.fromEntries(
    MANIFESTATION_RANGE_OPTIONS.map((id) => [id, `ECHOES.Dimensions.Ranges.${id}`])
  ),

  manifestationDurations: Object.fromEntries(
    MANIFESTATION_DURATION_OPTIONS.map((id) => [id, `ECHOES.Dimensions.Durations.${id}`])
  ),

  npcCategories: Object.fromEntries(
    NPC_CATEGORIES.map((id) => [id, `ECHOES.NpcCategories.${id}`])
  ),

  npcSizes: Object.fromEntries(
    NPC_SIZES.map((id) => [id, `ECHOES.NpcSizes.${id}`])
  ),

  npcCapacityActivations: Object.fromEntries(
    NPC_CAPACITY_ACTIVATIONS.map((id) => [id, `ECHOES.NpcActivations.${id}`])
  ),

  weaponCategories: Object.fromEntries(
    WEAPON_CATEGORIES.map((id) => [id, `ECHOES.WeaponCategories.${id}`])
  ),

  firearmSizes: Object.fromEntries(
    FIREARM_SIZES.map((id) => [id, `ECHOES.FirearmSizes.${id}`])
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
  ),

  ammoCategories: Object.fromEntries(
    AMMO_CATEGORIES.map((id) => [id, `ECHOES.Ammo.categories.${id}`])
  ),

  ammoSpecialTypes: Object.fromEntries(
    AMMO_SPECIAL_TYPES.map((id) => [id, `ECHOES.Ammo.specialTypes.${id}`])
  ),

  effectCategories: EFFECT_CATEGORIES,
  effectCatalog: EFFECT_CATALOG
};
