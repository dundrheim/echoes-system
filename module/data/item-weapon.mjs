import {
  ATTRIBUTE_IDS,
  SKILL_IDS,
  WEAPON_CATEGORIES,
  FIREARM_SIZES,
  RANGE_BANDS,
  DAMAGE_TYPES,
  DAMAGE_TAG_CODES,
  ATTACK_PROPERTIES,
  RULES,
  SCHEMA_VERSION
} from "../constants.mjs";

/**
 * TypeDataModel v14 para Item do tipo "weapon" (Echoes v0.3.0).
 * - `attributeId` é utilizado somente para a rolagem de ATAQUE (nunca no dano).
 * - `firearmSize` ("short" | "long" | null) controla penalidade de disparo enquanto Engajado.
 * - `usesAttributeInDamage` mantido apenas para leitura legada (default false, ignorado no motor v0.3).
 */
export class WeaponData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;

    return {
      schemaVersion: new fields.NumberField({ required: true, integer: true, initial: SCHEMA_VERSION, min: 1 }),
      presetId: new fields.StringField({ required: false, blank: true, initial: "" }),
      description: new fields.StringField({ required: false, blank: true, initial: "" }),
      equipped: new fields.BooleanField({ required: true, initial: false }),
      quantity: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 1, min: 0 }),
      category: new fields.StringField({
        required: true,
        choices: WEAPON_CATEGORIES,
        initial: "melee"
      }),
      firearmSize: new fields.StringField({
        required: false,
        nullable: true,
        choices: FIREARM_SIZES,
        initial: null
      }),
      skillId: new fields.StringField({
        required: true,
        choices: SKILL_IDS,
        initial: "melee"
      }),
      attributeId: new fields.StringField({
        required: true,
        choices: ATTRIBUTE_IDS,
        initial: "physical"
      }),
      damageFormula: new fields.StringField({ required: true, blank: false, initial: "1d6" }),
      flatDamageBonus: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
      lethality: new fields.NumberField({ required: true, nullable: false, integer: true, initial: RULES.defaultLethality, min: 0 }),
      attackBonus: new fields.NumberField({ required: false, nullable: true, integer: true, initial: 0 }),
      range: new fields.StringField({
        required: true,
        choices: RANGE_BANDS,
        initial: "immediate"
      }),
      damageType: new fields.StringField({
        required: true,
        choices: DAMAGE_TYPES,
        initial: "physical"
      }),
      attackModes: new fields.ArrayField(
        new fields.SchemaField({
          id: new fields.StringField({ required: true, blank: false }),
          label: new fields.StringField({ required: true, blank: false }),
          damageType: new fields.StringField({ nullable: true, choices: DAMAGE_TYPES, initial: null }),
          damageFormula: new fields.StringField({ nullable: true, blank: false, initial: null }),
          flatDamageBonus: new fields.NumberField({ nullable: true, integer: true, initial: null }),
          lethality: new fields.NumberField({ nullable: true, integer: true, min: 0, initial: null }),
          range: new fields.StringField({ nullable: true, choices: RANGE_BANDS, initial: null }),
          attributeId: new fields.StringField({ nullable: true, choices: ATTRIBUTE_IDS, initial: null }),
          skillId: new fields.StringField({ nullable: true, choices: SKILL_IDS, initial: null }),
          damageTags: new fields.ArrayField(new fields.StringField({ choices: DAMAGE_TAG_CODES }), { initial: [] }),
          optionalDamageTags: new fields.ArrayField(new fields.StringField({ choices: DAMAGE_TAG_CODES }), { initial: [] }),
          properties: new fields.ArrayField(new fields.StringField({ choices: ATTACK_PROPERTIES }), { initial: [] }),
          optionalProperties: new fields.ArrayField(new fields.StringField({ choices: ATTACK_PROPERTIES }), { initial: [] })
        }),
        { nullable: true, initial: null }
      ),
      // Depreciado na v0.3.0: mantido no schema para compatibilidade de carga, NUNCA aplicado ao dano
      usesAttributeInDamage: new fields.BooleanField({ required: true, initial: false }),
      traits: new fields.ArrayField(new fields.StringField({ blank: false }), { initial: [] }),
      tags: new fields.ArrayField(new fields.StringField({ blank: false }), { initial: [] }),
      notes: new fields.StringField({ required: false, blank: true, initial: "" })
    };
  }

  /**
   * Normaliza armas existentes sem `attackBonus` definido (ou `null`) para valor padrão `0`.
   * @override
   */
  static migrateData(source) {
    if (source && (source.attackBonus === undefined || source.attackBonus === null || source.attackBonus === "")) {
      source.attackBonus = 0;
    }
    return super.migrateData(source);
  }
}
