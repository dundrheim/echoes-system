import {
  ATTRIBUTE_IDS,
  SKILL_IDS,
  DAMAGE_TYPES,
  MANIFESTATION_INTENSITIES,
  MANIFESTATION_ACTIVATIONS,
  MANIFESTATION_AREAS,
  MANIFESTATION_EFFECT_TYPES,
  SCHEMA_VERSION
} from "../constants.mjs";

/**
 * TypeDataModel v13 para Item do tipo "manifestation".
 * Armazenado como item embutido irmão no mesmo Actor e vinculado ao Dom via giftId.
 */
export class ManifestationData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;

    return {
      schemaVersion: new fields.NumberField({ required: true, integer: true, initial: SCHEMA_VERSION, min: 1 }),
      giftId: new fields.StringField({ required: false, blank: true, initial: "" }),
      effectType: new fields.StringField({
        required: true,
        choices: MANIFESTATION_EFFECT_TYPES,
        initial: "narrativePermission"
      }),
      label: new fields.StringField({ required: false, blank: true, initial: "" }),
      description: new fields.StringField({ required: false, blank: true, initial: "" }),
      active: new fields.BooleanField({ required: true, initial: true }),
      intensity: new fields.StringField({
        required: true,
        choices: MANIFESTATION_INTENSITIES,
        initial: "minor"
      }),
      bonus: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
      pmCost: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 1, min: 0 }),
      activation: new fields.StringField({
        required: true,
        choices: MANIFESTATION_ACTIVATIONS,
        initial: "action"
      }),
      range: new fields.StringField({ required: false, blank: true, initial: "personal" }),
      area: new fields.StringField({
        required: true,
        choices: MANIFESTATION_AREAS,
        initial: "single"
      }),
      duration: new fields.StringField({ required: false, blank: true, initial: "" }),
      control: new fields.StringField({ required: false, blank: true, initial: "" }),
      limitations: new fields.StringField({ required: false, blank: true, initial: "" }),
      price: new fields.StringField({ required: false, blank: true, initial: "" }),
      attributeScope: new fields.StringField({
        required: false,
        blank: true,
        choices: ["", ...ATTRIBUTE_IDS],
        initial: ""
      }),
      skillScope: new fields.ArrayField(
        new fields.StringField({ choices: SKILL_IDS }),
        { initial: [] }
      ),
      damageType: new fields.StringField({
        required: false,
        nullable: true,
        choices: DAMAGE_TYPES,
        initial: null
      }),
      damageFormula: new fields.StringField({ required: false, blank: true, initial: "" }),
      usesPerScene: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
      usesRemaining: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
      isAutomated: new fields.BooleanField({ required: true, initial: false }),
      metadata: new fields.ObjectField({ required: false, initial: {} })
    };
  }
}
