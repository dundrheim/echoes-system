import { ARMOR_COVERAGES, SCHEMA_VERSION } from "../constants.mjs";

/**
 * TypeDataModel v13 para Item do tipo "armor".
 * Armadura aumenta Defesa, jamais reduz dano.
 */
export class ArmorData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;

    return {
      schemaVersion: new fields.NumberField({ required: true, integer: true, initial: SCHEMA_VERSION, min: 1 }),
      description: new fields.StringField({ required: false, blank: true, initial: "" }),
      equipped: new fields.BooleanField({ required: true, initial: false }),
      quantity: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 1, min: 0 }),
      physicalDefenseBonus: new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: 1,
        min: 0,
        max: 10
      }),
      mentalDefenseBonus: new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: 0,
        min: 0,
        max: 10
      }),
      coverage: new fields.ArrayField(
        new fields.StringField({ choices: ARMOR_COVERAGES }),
        { initial: ["ballistic"] }
      ),
      limitations: new fields.StringField({ required: false, blank: true, initial: "" }),
      traits: new fields.ArrayField(new fields.StringField({ blank: false }), { initial: [] }),
      notes: new fields.StringField({ required: false, blank: true, initial: "" })
    };
  }
}
