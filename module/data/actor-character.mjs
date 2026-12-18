import { ATTRIBUTE_IDS, SKILL_IDS, RULES, SCHEMA_VERSION } from "../constants.mjs";
import { calculateCharacterDerived, calculateMaxLucidity } from "../services/calculations.mjs";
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
  createCombatResourcesSchemaField,
  createNullableThresholdsField
} from "./common-fields.mjs";

/**
 * TypeDataModel v14 para Actor do tipo "character" (Personagem Jogador — Echoes v0.3.0).
 *
 * Regra v0.3.0 (Parte II, seção 8):
 * Atributos e Skills NÃO possuem `max` artificial no DataModel para permitir valores excepcionais
 * editados pelo GM (ex.: Físico 7, Espírito 10, Armas Brancas 8) sem clamp silencioso.
 * Os limites convencionais (0..3 e 0..5) são aplicados pela interface/política para não-GMs.
 */
export class CharacterData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;

    const attributeFields = {};
    for (const id of ATTRIBUTE_IDS) {
      attributeFields[id] = new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: 0,
        min: RULES.attributeMin
      });
    }

    const skillFields = {};
    for (const id of SKILL_IDS) {
      skillFields[id] = new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: 0,
        min: RULES.skillMin
      });
    }

    return {
      schemaVersion: new fields.NumberField({
        required: true,
        integer: true,
        initial: SCHEMA_VERSION,
        min: 1
      }),

      // Nível de Experiência do Agente (1–10 convencional; sem teto artificial para GM; separado de bio.rank)
      level: new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: RULES.agentLevelMin,
        min: RULES.agentLevelMin
      }),

      // Orçamento compartilhado de Graus de Dom (v3.0 M5; exclusivo do GM; null = legado não inicializado)
      giftDegreeBudget: new fields.NumberField({
        required: false,
        nullable: true,
        integer: true,
        initial: null,
        min: 0
      }),

      // Vantagem Tática ativa (v3.0 M7; 0 = ausente; dura até uso ou fim da cena)
      tacticalAdvantage: new fields.NumberField({
        required: true,
        nullable: false,
        integer: true,
        initial: 0,
        min: 0
      }),

      // Chave de turno da última Análise Tática em combate (combatId:rX:tY:combatantId)
      tacticalAnalysisLastTurnKey: new fields.StringField({
        required: false,
        blank: true,
        initial: ""
      }),

      bio: new fields.SchemaField({
        alias: new fields.StringField({ required: false, blank: true, initial: "" }),
        age: new fields.StringField({ required: false, blank: true, initial: "" }),
        origin: new fields.StringField({ required: false, blank: true, initial: "" }),
        rank: new fields.StringField({ required: false, blank: true, initial: "" }),
        division: new fields.StringField({ required: false, blank: true, initial: "" }),
        affiliation: new fields.StringField({ required: false, blank: true, initial: "MI13" }),
        occupation: new fields.StringField({ required: false, blank: true, initial: "" }),
        hobby: new fields.StringField({ required: false, blank: true, initial: "" }),
        socialCircle: new fields.StringField({ required: false, blank: true, initial: "" }),
        appearance: new fields.StringField({ required: false, blank: true, initial: "" }),
        personality: new fields.StringField({ required: false, blank: true, initial: "" }),
        history: new fields.StringField({ required: false, blank: true, initial: "" }),
        notes: new fields.StringField({ required: false, blank: true, initial: "" }),
        portraitNotes: new fields.StringField({ required: false, blank: true, initial: "" })
      }),

      attributes: new fields.SchemaField(attributeFields),
      skills: new fields.SchemaField(skillFields),

      determination: new fields.SchemaField({
        value: new fields.NumberField({
          required: true,
          nullable: false,
          integer: true,
          initial: RULES.determinationInitial,
          min: 0,
          max: 10
        }),
        max: new fields.NumberField({
          required: true,
          nullable: false,
          integer: true,
          initial: RULES.determinationMax,
          min: 0,
          max: 10
        })
      }),

      hp: createHealthSchemaField({ initialBase: RULES.hpBaseDefault }),
      lucidity: createLuciditySchemaField(),
      mentalHealth: createMentalHealthField(),
      defensiveProfile: createDefensiveProfileField(),
      pvGmBonus: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
      guard: createGuardSchemaField(),
      sequelas: createSequelasField(),
      permanentScars: new fields.StringField({ required: false, blank: true, initial: "" }),
      migration: createMigrationStateField(),
      wounds: createWoundsSchemaField(),
      downed: createDownedSchemaField(),
      criticalInjuriesPending: createCriticalInjuriesField(),
      deathSaves: createDeathSavesSchemaField(),
      combatResources: createCombatResourcesSchemaField(),

      characterCreation: new fields.SchemaField({
        attributeBudget: new fields.NumberField({
          required: true,
          integer: true,
          initial: RULES.creationAttributeBudget,
          min: 0
        }),
        skillBudget: new fields.NumberField({
          required: true,
          integer: true,
          initial: RULES.creationSkillBudget,
          min: 0
        }),
        attributeBudgetOverride: new fields.NumberField({
          required: false,
          nullable: true,
          integer: true,
          initial: null,
          min: 0
        }),
        skillBudgetOverride: new fields.NumberField({
          required: false,
          nullable: true,
          integer: true,
          initial: null,
          min: 0
        }),
        creationMode: new fields.BooleanField({ required: true, initial: false })
      }),

      overrides: new fields.SchemaField({
        physicalDefense: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
        mentalDefense: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
        physicalThresholds: createNullableThresholdsField(),
        mentalThresholds: createNullableThresholdsField()
      })
    };
  }

  /**
   * Calcula dados derivados em memória sem alterar _source e sem truncar stats excepcionais.
   */
  prepareDerivedData() {
    const items = this.parent?.items ? Array.from(this.parent.items) : [];
    const source = this.parent?._source;
    const base = source?.system;
    if (this.lucidity && base && !source.flags?.echoes?.lucidityManual
      && (this.level !== base.level || this.attributes.spirit !== base.attributes.spirit)) {
      const natural = calculateMaxLucidity({ level: base.level, espirito: base.attributes.spirit }).max;
      if (base.lucidity?.max === natural) {
        const effective = calculateMaxLucidity({ level: this.level, espirito: this.attributes.spirit }).max;
        this.lucidity.max = Math.max(0, this.lucidity.max + effective - natural);
      }
    }
    const derived = calculateCharacterDerived(this, items);
    this.derived = derived;
    this.initiativeBonus = derived.initiativeBonus;
  }
}
