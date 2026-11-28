import { SCHEMA_VERSION } from "../constants.mjs";

/**
 * TypeDataModel v13 para Item do tipo "gear" (Equipamento geral).
 */
export class GearData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;

    return {
      schemaVersion: new fields.NumberField({ required: true, integer: true, initial: SCHEMA_VERSION, min: 1 }),
      description: new fields.StringField({ required: false, blank: true, initial: "" }),
      quantity: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 1, min: 0 }),
      equipped: new fields.BooleanField({ required: true, initial: false }),
      weightNote: new fields.StringField({ required: false, blank: true, initial: "" }),
      category: new fields.StringField({ required: false, blank: true, initial: "" }),
      notes: new fields.StringField({ required: false, blank: true, initial: "" }),
      traits: new fields.ArrayField(new fields.StringField({ blank: false }), { initial: [] })
    };
  }
}
