import { NPC_CATEGORIES, CONSEQUENCE_SLOTS, RULES, SCHEMA_VERSION } from "../constants.mjs";
import { collectActiveManifestationModifiers, resolveStackedModifiers } from "../services/modifiers.mjs";
import {
  createHealthSchemaField,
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
          major: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 9, min: 0 }),
          severe: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 12, min: 0 }),
          rupture: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 15, min: 0 }),
          // Legado preservado para leitura compatível de fichas v0.1–v0.3
          light: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 6, min: 0 }),
          moderate: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 9, min: 0 }),
          critical: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 15, min: 0 })
        }),
        mental: new fields.SchemaField({
          major: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 9, min: 0 }),
          severe: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 12, min: 0 }),
          rupture: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 15, min: 0 }),
          light: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 6, min: 0 }),
          moderate: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 9, min: 0 }),
          critical: new fields.NumberField({ required: false, nullable: false, integer: true, initial: 15, min: 0 })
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

      hp: createHealthSchemaField({ initialBase: RULES.hpBaseDefault }),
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
   * Compatibilidade em leitura para NPCs v0.1–v0.3 (mapeia moderate->major e critical->rupture).
   * Não altera schemaVersion (persistência definitiva ocorre na migração idempotente).
   */
  static migrateData(source) {
    for (const kind of ["physical", "mental"]) {
      const grp = source?.thresholds?.[kind];
      if (!grp) continue;
      if (grp.major === undefined && grp.moderate !== undefined) {
        grp.major = Number(grp.moderate);
      }
      if (grp.rupture === undefined) {
        if (grp.critical !== undefined) {
          grp.rupture = Number(grp.critical);
        } else {
          const sev = Number(grp.severe ?? RULES.thresholdBases.severe);
          grp.rupture = sev + RULES.ruptureThresholdStep;
        }
      }
      if (grp.critical === undefined) {
        grp.critical = grp.rupture;
      }
      if (grp.moderate === undefined) {
        grp.moderate = grp.major ?? RULES.thresholdBases.major;
      }
    }
    return super.migrateData(source);
  }

  prepareDerivedData() {
    const items = this.parent?.items ? Array.from(this.parent.items) : [];
    const maxHpMods = resolveStackedModifiers(
      collectActiveManifestationModifiers(items, { effectTypes: ["maxHpBonus"] })
    );
    const hpBase = Math.max(0, Math.trunc(Number(this.hp?.base ?? RULES.hpBaseDefault)));
    const hpModifier = Math.trunc(Number(this.hp?.modifier ?? 0));
    const hpGiftBonus = Math.max(0, Math.trunc(Number(maxHpMods.total) || 0));
    const hpMax = Math.max(0, hpBase + hpGiftBonus + hpModifier);
    const hpValue = Math.min(hpMax, Math.max(0, Math.trunc(Number(this.hp?.value ?? hpMax))));
    const activeSequelas = Array.isArray(this.sequelas)
      ? this.sequelas.filter((s) => s && s.active !== false)
      : [];

    this.derived = {
      isExtra: this.npc.category === "extra",
      usesSharedSlots: false,
      hp: {
        base: hpBase,
        modifier: hpModifier,
        giftBonus: hpGiftBonus,
        max: hpMax,
        value: hpValue
      },
      guard: {
        high: this.guard?.high !== false,
        ignoreGuard: Boolean(this.guard?.ignoreGuard)
      },
      sequelas: {
        activeCount: activeSequelas.length,
        maxPenalty: activeSequelas.length > 0 ? RULES.sequelaMaxPenalty : 0
      }
    };
  }
}
