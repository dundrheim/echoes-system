import {
  ATTRIBUTE_IDS,
  SKILL_IDS,
  WEAPON_CATEGORIES,
  RANGE_BANDS,
  DAMAGE_TYPES,
  SCHEMA_VERSION
} from "../constants.mjs";

/**
 * TypeDataModel v13 para Item do tipo "weapon".
 */
export class WeaponData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;

    return {
      schemaVersion: new fields.NumberField({ required: true, integer: true, initial: SCHEMA_VERSION, min: 1 }),
      description: new fields.StringField({ required: false, blank: true, initial: "" }),
      equipped: new fields.BooleanField({ required: true, initial: false }),
      quantity: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 1, min: 0 }),
      category: new fields.StringField({
        required: true,
        choices: WEAPON_CATEGORIES,
        initial: "firearm"
      }),
      skillId: new fields.StringField({
        required: true,
        choices: SKILL_IDS,
        initial: "ranged"
      }),
      attributeId: new fields.StringField({
        required: true,
        choices: ATTRIBUTE_IDS,
        initial: "reflexes"
      }),
      damageFormula: new fields.StringField({ required: true, blank: false, initial: "2d4" }),
      flatDamageBonus: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
      attackBonus: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null }),
      range: new fields.StringField({
        required: true,
        choices: RANGE_BANDS,
        initial: "medium"
      }),
      damageType: new fields.StringField({
        required: true,
        choices: DAMAGE_TYPES,
        initial: "physical"
      }),
      usesAttributeInDamage: new fields.BooleanField({ required: true, initial: true }),
      traits: new fields.ArrayField(new fields.StringField({ blank: false }), { initial: [] }),
      tags: new fields.ArrayField(new fields.StringField({ blank: false }), { initial: [] }),
      notes: new fields.StringField({ required: false, blank: true, initial: "" })
    };
  }
}
