import {
  AMMO_CATEGORIES,
  ATTACK_PROPERTIES,
  DAMAGE_TAG_CODES,
  PROTECTION_ORIGINS,
  SCHEMA_VERSION
} from "../constants.mjs";
import { createItemDefensiveAffinitiesField } from "./common-fields.mjs";

/**
 * TypeDataModel v14 para Item do tipo "gear" (Equipamento geral e unidades de munição).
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
      ammo: new fields.SchemaField({
        isAmmo: new fields.BooleanField({ required: true, initial: false }),
        category: new fields.StringField({ required: false, nullable: true, choices: AMMO_CATEGORIES, initial: null }),
        specialType: new fields.StringField({ required: false, blank: true, initial: "conventional" }),
        damageTags: new fields.ArrayField(new fields.StringField({ choices: DAMAGE_TAG_CODES }), { initial: [] }),
        properties: new fields.ArrayField(new fields.StringField({ choices: ATTACK_PROPERTIES }), { initial: [] }),
        penetrationOrigins: new fields.ArrayField(new fields.StringField({ choices: PROTECTION_ORIGINS }), { initial: [] }),
        bypassImmunityIds: new fields.ArrayField(new fields.StringField({ blank: false }), { initial: [] })
      }),
      defensiveAffinities: createItemDefensiveAffinitiesField(),
      unbreakableGuard: new fields.BooleanField({ required: true, initial: false }),
      notes: new fields.StringField({ required: false, blank: true, initial: "" }),
      traits: new fields.ArrayField(new fields.StringField({ blank: false }), { initial: [] })
    };
  }
}
