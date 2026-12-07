import {
  ATTRIBUTE_IDS,
  SKILL_IDS,
  DAMAGE_TYPES,
  MANIFESTATION_INTENSITIES,
  ALL_MANIFESTATION_ACTIVATIONS,
  LEGACY_MANIFESTATION_ACTIVATION_ALIASES,
  LEGACY_MANIFESTATION_DURATION_ALIASES,
  MANIFESTATION_AREAS,
  MANIFESTATION_CONTROL_TIERS,
  MANIFESTATION_VERSATILITY_TIERS,
  MANIFESTATION_LIMITATION_TIERS,
  MANIFESTATION_EFFECT_TYPES,
  SCHEMA_VERSION
} from "../constants.mjs";
import { EFFECT_INSTANCE_TYPES } from "../services/effects-catalog.mjs";

/**
 * TypeDataModel v14 para Item do tipo "manifestation" (Echoes v0.3.0).
 *
 * - Permanece item embutido irmão no mesmo Actor, vinculado ao Dom via `giftId`.
 * - Armazena `effectInstances` (tags da biblioteca modular de 30 efeitos + `custom` manual)
 *   e `dimensions` (7 dimensões independentes opcionais).
 * - Preserva campos legados (v0.1/v0.2) para migração segura sem perda de dados.
 */
export class ManifestationData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;

    return {
      schemaVersion: new fields.NumberField({ required: true, integer: true, initial: SCHEMA_VERSION, min: 1 }),
      giftId: new fields.StringField({ required: false, blank: true, initial: "" }),

      // Biblioteca modular v0.3.0 — seleção múltipla de efeitos com IDs estáveis
      effectInstances: new fields.ArrayField(
        new fields.SchemaField({
          id: new fields.StringField({ required: true, blank: false, initial: "eff" }),
          type: new fields.StringField({
            required: true,
            choices: EFFECT_INSTANCE_TYPES,
            initial: "amplifyTest"
          }),
          enabled: new fields.BooleanField({ required: true, initial: true }),
          customName: new fields.StringField({ required: false, blank: true, initial: "" }),
          config: new fields.ObjectField({ required: false, initial: {} })
        }),
        { initial: [] }
      ),

      // 6 Dimensões independentes dos Efeitos (todas opcionais — Intensidade removida em v2.0.1)
      dimensions: new fields.SchemaField({
        range: new fields.StringField({ required: false, nullable: true, blank: true, initial: null }),
        area: new fields.StringField({ required: false, nullable: true, blank: true, initial: null }),
        duration: new fields.StringField({ required: false, nullable: true, blank: true, initial: null }),
        control: new fields.StringField({ required: false, nullable: true, blank: true, initial: null }),
        activation: new fields.StringField({ required: false, nullable: true, blank: true, initial: null }),
        versatility: new fields.StringField({ required: false, nullable: true, blank: true, initial: null })
      }),

      // Perfil opcional leve para a Calculadora de PM Sugerido (guia não restritivo — defaults em +0)
      pmCalculator: new fields.SchemaField({
        controlTier: new fields.StringField({
          required: true,
          choices: MANIFESTATION_CONTROL_TIERS,
          initial: "standard"
        }),
        versatilityTier: new fields.StringField({
          required: true,
          choices: MANIFESTATION_VERSATILITY_TIERS,
          initial: "single"
        }),
        limitationTier: new fields.StringField({
          required: true,
          choices: MANIFESTATION_LIMITATION_TIERS,
          initial: "none"
        })
      }),

      // Campos base e legados preservados
      effectType: new fields.StringField({
        required: true,
        choices: MANIFESTATION_EFFECT_TYPES,
        initial: "narrativePermission"
      }),
      label: new fields.StringField({ required: false, blank: true, initial: "" }),
      description: new fields.StringField({ required: false, blank: true, initial: "" }),
      active: new fields.BooleanField({ required: true, initial: true }),
      intensity: new fields.StringField({
        required: true,
        choices: MANIFESTATION_INTENSITIES,
        initial: "minor"
      }),
      bonus: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
      pmCost: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 1, min: 0 }),
      activation: new fields.StringField({
        required: true,
        choices: ALL_MANIFESTATION_ACTIVATIONS,
        initial: "action"
      }),
      range: new fields.StringField({ required: false, blank: true, initial: "personal" }),
      area: new fields.StringField({
        required: true,
        choices: MANIFESTATION_AREAS,
        initial: "single"
      }),
      duration: new fields.StringField({ required: false, blank: true, initial: "" }),
      control: new fields.StringField({ required: false, blank: true, initial: "" }),
      limitations: new fields.StringField({ required: false, blank: true, initial: "" }),
      price: new fields.StringField({ required: false, blank: true, initial: "" }),
      attributeScope: new fields.StringField({
        required: false,
        blank: true,
        choices: ["", ...ATTRIBUTE_IDS],
        initial: ""
      }),
      skillScope: new fields.ArrayField(
        new fields.StringField({ choices: SKILL_IDS }),
        { initial: [] }
      ),
      damageType: new fields.StringField({
        required: false,
        nullable: true,
        choices: DAMAGE_TYPES,
        initial: null
      }),
      damageFormula: new fields.StringField({ required: false, blank: true, initial: "" }),
      usesPerScene: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
      usesRemaining: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
      isAutomated: new fields.BooleanField({ required: true, initial: false }),
      metadata: new fields.ObjectField({ required: false, initial: {} })
    };
  }

  /**
   * Tolerância defensiva v2.0.1+:
   * - Aceita Manifestações legadas que contenham `dimensions.intensity` sem lançar erro de schema.
   * - Normaliza em memória aliases consolidados de Ativação (`free`/`automatic` → `passive`, `special` → `action`)
   *   e Duração (`continuous`/`extended` → `permanent`, `instantaneous` → `instant`) sem sobrescrever `pmCost`.
   * @override
   */
  static migrateData(source) {
    if (source?.activation && LEGACY_MANIFESTATION_ACTIVATION_ALIASES[source.activation]) {
      source.activation = LEGACY_MANIFESTATION_ACTIVATION_ALIASES[source.activation];
    }
    if (source?.dimensions && typeof source.dimensions === "object") {
      if ("intensity" in source.dimensions) {
        const legacyDimIntensity = source.dimensions.intensity;
        if (legacyDimIntensity && (!source.intensity || source.intensity === "minor")) {
          if (MANIFESTATION_INTENSITIES.includes(legacyDimIntensity)) {
            source.intensity = legacyDimIntensity;
          }
        }
        delete source.dimensions.intensity;
      }
      if (source.dimensions.activation && LEGACY_MANIFESTATION_ACTIVATION_ALIASES[source.dimensions.activation]) {
        source.dimensions.activation = LEGACY_MANIFESTATION_ACTIVATION_ALIASES[source.dimensions.activation];
      }
      if (source.dimensions.duration && LEGACY_MANIFESTATION_DURATION_ALIASES[source.dimensions.duration]) {
        source.dimensions.duration = LEGACY_MANIFESTATION_DURATION_ALIASES[source.dimensions.duration];
      }
    }
    return super.migrateData(source);
  }
}
