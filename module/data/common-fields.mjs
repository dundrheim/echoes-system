import { DAMAGE_TYPES, SKILL_IDS } from "../constants.mjs";

/**
 * Fábricas de campos reutilizáveis para DataModels do Foundry VTT v13.
 */

export function createWoundSlotField() {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    occupied: new fields.BooleanField({ required: true, initial: false }),
    kind: new fields.StringField({
      required: true,
      choices: DAMAGE_TYPES,
      initial: "physical"
    }),
    label: new fields.StringField({ required: false, blank: true, initial: "" }),
    description: new fields.StringField({ required: false, blank: true, initial: "" }),
    source: new fields.StringField({ required: false, blank: true, initial: "" }),
    appliesTo: new fields.ArrayField(
      new fields.StringField({ choices: [...SKILL_IDS, "defensePhysical", "defenseMental"] }),
      { initial: [] }
    ),
    createdAt: new fields.StringField({ required: false, blank: true, initial: "" }),
    notes: new fields.StringField({ required: false, blank: true, initial: "" })
  });
}

export function createWoundsSchemaField() {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    light: createWoundSlotField(),
    moderate: createWoundSlotField(),
    severe: createWoundSlotField()
  });
}

export function createDownedSchemaField() {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    active: new fields.BooleanField({ required: true, initial: false }),
    lethal: new fields.BooleanField({ required: true, initial: false })
  });
}

export function createDeathSavesSchemaField() {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    successes: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0, max: 3 }),
    failures: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0, max: 3 }),
    stabilized: new fields.BooleanField({ required: true, initial: false }),
    dead: new fields.BooleanField({ required: true, initial: false })
  });
}

export function createCombatResourcesSchemaField() {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    reactionUsed: new fields.BooleanField({ required: true, initial: false }),
    mainActionUsed: new fields.BooleanField({ required: true, initial: false }),
    movementUsed: new fields.BooleanField({ required: true, initial: false })
  });
}

export function createNullableThresholdsField() {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    light: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
    moderate: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
    severe: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 })
  });
}
