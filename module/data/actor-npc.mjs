import {
  CONSEQUENCE_SLOTS,
  NPC_CAPACITY_ACTIVATIONS,
  NPC_CATEGORIES,
  NPC_SIZES,
  RULES,
  SCHEMA_VERSION
} from "../constants.mjs";
import { calculateNpcDerived } from "../services/calculations.mjs";
import {
  createHealthSchemaField,
  createLuciditySchemaField,
  createMentalHealthField,
  createDefensiveProfileField,
  createGuardSchemaField,
  createSequelasField,
  createMigrationStateField,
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
        classification: new fields.StringField({ required: false, blank: true, initial: "" }),
        size: new fields.StringField({
          required: false,
          blank: true,
          choices: ["", ...NPC_SIZES],
          initial: "medium"
        }),
        humanoid: new fields.BooleanField({ initial: false }),
        supernaturalResilience: new fields.BooleanField({ required: true, initial: false }),
        description: new fields.StringField({ required: false, blank: true, initial: "" }),
        destructionCondition: new fields.StringField({ required: false, blank: true, initial: "" }),
        notes: new fields.StringField({ required: false, blank: true, initial: "" }),
        gmNotes: new fields.StringField({ required: false, blank: true, initial: "" }),
        genericCheckBonus: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
        specialCapacities: new fields.ArrayField(
          new fields.SchemaField({
            id: new fields.StringField({ required: true, blank: false, initial: "cap" }),
            name: new fields.StringField({ required: true, blank: true, initial: "" }),
            activation: new fields.StringField({
              required: true,
              choices: NPC_CAPACITY_ACTIVATIONS,
              initial: "active"
            }),
            description: new fields.StringField({ required: false, blank: true, initial: "" })
          }),
          { initial: [] }
        ),
        traits: new fields.ArrayField(
          new fields.SchemaField({
            id: new fields.StringField({ required: true, blank: false, initial: "trait" }),
            name: new fields.StringField({ required: true, blank: true, initial: "" }),
            icon: new fields.StringField({ required: false, blank: true, initial: "shield" }),
            kind: new fields.StringField({
              required: true,
              choices: ["passive", "active"],
              initial: "passive"
            }),
            description: new fields.StringField({ required: false, blank: true, initial: "" })
          }),
          { initial: [] }
        )
      }),

      initiativeBonus: new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: 0
      }),

      defenses: new fields.SchemaField({
        physical: new fields.NumberField({ required: true, nullable: false, integer: true, initial: RULES.defenseBase, min: 0 }),
        mental: new fields.NumberField({ required: true, nullable: false, integer: true, initial: RULES.defenseBase, min: 0 })
      }),

      thresholds: new fields.SchemaField({
        physical: new fields.SchemaField({
          lr: new fields.NumberField({ required: true, nullable: false, integer: true, initial: RULES.resistanceThresholdBase, min: 0 }),
          // Legado preservado para leitura compatível de fichas v0.1–v1.1
          major: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 9, min: 0 }),
          severe: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 12, min: 0 }),
          rupture: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 18, min: 0 }),
          light: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 6, min: 0 }),
          moderate: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 9, min: 0 }),
          critical: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 18, min: 0 })
        }),
        mental: new fields.SchemaField({
          lr: new fields.NumberField({ required: true, nullable: false, integer: true, initial: RULES.resistanceThresholdBase, min: 0 }),
          major: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 9, min: 0 }),
          severe: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 12, min: 0 }),
          rupture: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 18, min: 0 }),
          light: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 6, min: 0 }),
          moderate: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 9, min: 0 }),
          critical: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 18, min: 0 })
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

      hp: createHealthSchemaField({ initialBase: RULES.npcHpBaseDefault }),
      lucidity: createLuciditySchemaField(),
      mentalHealth: createMentalHealthField(),
      defensiveProfile: createDefensiveProfileField(),
      guard: createGuardSchemaField(),
      sequelas: createSequelasField(),
      permanentScars: new fields.StringField({ required: false, blank: true, initial: "" }),
      migration: createMigrationStateField(),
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
   * Compatibilidade em leitura para NPCs v0.1–v1.1 (mapeia major/moderate -> lr).
   * Não altera schemaVersion (persistência definitiva ocorre na migração idempotente).
   */
  static migrateData(source) {
    for (const kind of ["physical", "mental"]) {
      const grp = source?.thresholds?.[kind];
      if (!grp) continue;
      if (grp.lr === undefined) {
        if (grp.major !== undefined) grp.lr = Number(grp.major);
        else if (grp.moderate !== undefined) grp.lr = Number(grp.moderate);
        else grp.lr = RULES.resistanceThresholdBase;
      }
      if (grp.major === undefined) grp.major = grp.lr;
      if (grp.moderate === undefined) grp.moderate = grp.lr;
      if (grp.rupture === undefined) {
        grp.rupture = grp.critical !== undefined ? Number(grp.critical) : grp.lr * RULES.debilitatingMultiplier;
      }
      if (grp.critical === undefined) grp.critical = grp.rupture;
    }
    return super.migrateData(source);
  }

  prepareDerivedData() {
    const items = this.parent?.items ? Array.from(this.parent.items) : [];
    this.derived = calculateNpcDerived(this, items);
  }
}
