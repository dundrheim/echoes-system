import { NPC_CATEGORIES, CONSEQUENCE_SLOTS, RULES, SCHEMA_VERSION } from "../constants.mjs";
import {
  createWoundsSchemaField,
  createDownedSchemaField,
  createCriticalInjuriesField,
  createDeathSavesSchemaField,
  createCombatResourcesSchemaField
} from "./common-fields.mjs";

/**
 * TypeDataModel v14 para Actor do tipo "npc" (Ficha simplificada de NPC / Criatura — Echoes v0.3.0).
 * Não exige cadastrar 5 Atributos e 15 Skills; inclui limiar Crítico (padrão Severa + 3).
 */
export class NpcData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;

    return {
      schemaVersion: new fields.NumberField({
        required: true,
        integer: true,
        initial: SCHEMA_VERSION,
        min: 1
      }),

      npc: new fields.SchemaField({
        category: new fields.StringField({
          required: true,
          choices: NPC_CATEGORIES,
          initial: "extra"
        }),
        resistance: new fields.StringField({
          required: true,
          choices: CONSEQUENCE_SLOTS,
          initial: "moderate"
        }),
        creatureType: new fields.StringField({ required: false, blank: true, initial: "" }),
        description: new fields.StringField({ required: false, blank: true, initial: "" }),
        notes: new fields.StringField({ required: false, blank: true, initial: "" }),
        gmNotes: new fields.StringField({ required: false, blank: true, initial: "" })
      }),

      initiativeBonus: new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: 0
      }),

      defenses: new fields.SchemaField({
        physical: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 9, min: 0 }),
        mental: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 9, min: 0 })
      }),

      thresholds: new fields.SchemaField({
        physical: new fields.SchemaField({
          light: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 6, min: 0 }),
          moderate: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 9, min: 0 }),
          severe: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 12, min: 0 }),
          critical: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 15, min: 0 })
        }),
        mental: new fields.SchemaField({
          light: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 6, min: 0 }),
          moderate: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 9, min: 0 }),
          severe: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 12, min: 0 }),
          critical: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 15, min: 0 })
        })
      }),

      bonusChecks: new fields.ArrayField(
        new fields.SchemaField({
          id: new fields.StringField({ required: true, blank: false, initial: "check" }),
          label: new fields.StringField({ required: true, blank: true, initial: "" }),
          bonus: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 })
        }),
        { initial: [] }
      ),

      wounds: createWoundsSchemaField(),
      downed: createDownedSchemaField(),
      criticalInjuriesPending: createCriticalInjuriesField(),
      deathSaves: createDeathSavesSchemaField(),
      combatResources: createCombatResourcesSchemaField(),

      specialAbilities: new fields.StringField({ required: false, blank: true, initial: "" }),
      notes: new fields.StringField({ required: false, blank: true, initial: "" })
    };
  }

  /**
   * Compatibilidade em leitura para NPCs v0.1/v0.2 sem limiar `critical` gravado.
   * Não altera schemaVersion (persistência definitiva ocorre na migração idempotente).
   */
  static migrateData(source) {
    if (source?.thresholds?.physical && source.thresholds.physical.critical === undefined) {
      const sev = Number(source.thresholds.physical.severe ?? RULES.thresholdBases.severe);
      source.thresholds.physical.critical = sev + RULES.criticalThresholdStep;
    }
    if (source?.thresholds?.mental && source.thresholds.mental.critical === undefined) {
      const sev = Number(source.thresholds.mental.severe ?? RULES.thresholdBases.severe);
      source.thresholds.mental.critical = sev + RULES.criticalThresholdStep;
    }
    return super.migrateData(source);
  }

  prepareDerivedData() {
    this.derived = {
      isExtra: this.npc.category === "extra",
      usesSharedSlots: this.npc.category !== "extra"
    };
  }
}
