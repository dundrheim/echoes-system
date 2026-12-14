import { ARMOR_COVERAGES, SCHEMA_VERSION } from "../constants.mjs";
import { createItemDefensiveAffinitiesField } from "./common-fields.mjs";

/**
 * TypeDataModel v14 para Item do tipo "armor" (Echoes v0.3.0).
 *
 * Regra v0.3.0:
 * - Armadura aumenta LIMIARES (`physicalThresholdBonus` / `mentalThresholdBonus`),
 *   JAMAIS aumenta Defesa e JAMAIS reduz dano diretamente.
 * - `physicalDefenseBonus` e `mentalDefenseBonus` são mantidos somente como campos legados
 *   para leitura/migração segura, sem participar do cálculo de Defesa.
 */
export class ArmorData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;

    return {
      schemaVersion: new fields.NumberField({ required: true, integer: true, initial: SCHEMA_VERSION, min: 1 }),
      description: new fields.StringField({ required: false, blank: true, initial: "" }),
      equipped: new fields.BooleanField({ required: true, initial: false }),
      quantity: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 1, min: 0 }),
      physicalThresholdBonus: new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: 1,
        min: 0
      }),
      mentalThresholdBonus: new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: 0,
        min: 0
      }),
      // Campos legados v0.1/v0.2 (somente para migração; nunca aplicados à Defesa)
      physicalDefenseBonus: new fields.NumberField({
        required: false,
        nullable: false,
        integer: true,
        initial: 0,
        min: 0
      }),
      mentalDefenseBonus: new fields.NumberField({
        required: false,
        nullable: false,
        integer: true,
        initial: 0,
        min: 0
      }),
      coverage: new fields.ArrayField(
        new fields.StringField({ choices: ARMOR_COVERAGES }),
        { initial: ["ballistic"] }
      ),
      isPhysicalArmor: new fields.BooleanField({ required: true, initial: true }),
      defensiveAffinities: createItemDefensiveAffinitiesField(),
      unbreakableGuard: new fields.BooleanField({ required: true, initial: false }),
      limitations: new fields.StringField({ required: false, blank: true, initial: "" }),
      traits: new fields.ArrayField(new fields.StringField({ blank: false }), { initial: [] }),
      notes: new fields.StringField({ required: false, blank: true, initial: "" })
    };
  }

  /**
   * Compatibilidade em leitura para armaduras legadas pré-v0.3 (copia Defense -> Threshold em memória
   * sem somar ambos e sem alterar schemaVersion até a migração persistente).
   */
  static migrateData(source) {
    if (source && source.physicalThresholdBonus === undefined && source.physicalDefenseBonus !== undefined) {
      source.physicalThresholdBonus = Math.max(0, Math.trunc(Number(source.physicalDefenseBonus) || 0));
    }
    if (source && source.mentalThresholdBonus === undefined && source.mentalDefenseBonus !== undefined) {
      source.mentalThresholdBonus = Math.max(0, Math.trunc(Number(source.mentalDefenseBonus) || 0));
    }
    return super.migrateData(source);
  }
}
