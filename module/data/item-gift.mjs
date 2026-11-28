import { GIFT_ORIGINS, RULES, SCHEMA_VERSION } from "../constants.mjs";
import { calculateGiftPmMax } from "../services/calculations.mjs";

/**
 * TypeDataModel v13 para Item do tipo "gift" (Dom Sobrenatural).
 * Contém todos os campos descritivos exigidos além de Grau, PM e estado ativo.
 */
export class GiftData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;

    return {
      schemaVersion: new fields.NumberField({ required: true, integer: true, initial: SCHEMA_VERSION, min: 1 }),
      origin: new fields.StringField({
        required: true,
        choices: GIFT_ORIGINS,
        initial: "pact"
      }),
      concept: new fields.StringField({ required: false, blank: true, initial: "" }),
      domain: new fields.StringField({ required: false, blank: true, initial: "" }),
      activation: new fields.StringField({ required: false, blank: true, initial: "" }),
      range: new fields.StringField({ required: false, blank: true, initial: "personal" }),
      duration: new fields.StringField({ required: false, blank: true, initial: "" }),
      limitations: new fields.StringField({ required: false, blank: true, initial: "" }),
      price: new fields.StringField({ required: false, blank: true, initial: "" }),
      degree: new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: 1,
        min: RULES.giftDegreeMin,
        max: RULES.giftDegreeMax
      }),
      notes: new fields.StringField({ required: false, blank: true, initial: "" }),
      active: new fields.BooleanField({ required: true, initial: true })
    };
  }

  prepareDerivedData() {
    this.pmMax = calculateGiftPmMax(this.degree);
  }
}
