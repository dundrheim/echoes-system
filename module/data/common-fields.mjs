import { DAMAGE_TYPES, RULES, SEQUELA_AFFECTED_ATTRIBUTES, SKILL_IDS } from "../constants.mjs";

/**
 * Fábricas de campos reutilizáveis para DataModels do Foundry VTT v14 (Echoes v1.0.0).
 */

export function createHealthSchemaField({ initialBase = RULES.hpBaseDefault } = {}) {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    base: new fields.NumberField({ required: true, nullable: false, integer: true, initial: initialBase, min: 0 }),
    value: new fields.NumberField({ required: true, nullable: false, integer: true, initial: initialBase, min: 0 }),
    modifier: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 })
  });
}

export function createLuciditySchemaField() {
  const fields = foundry.data.fields;
  const resourceOptions = { required: true, nullable: false, integer: true, min: 0 };
  return new fields.SchemaField({
    value: new fields.NumberField({ ...resourceOptions, required: false }),
    max: new fields.NumberField(resourceOptions)
  }, { nullable: true, initial: null });
}

export function createGuardSchemaField() {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    high: new fields.BooleanField({ required: true, initial: true }),
    ignoreGuard: new fields.BooleanField({ required: true, initial: false }),
    lastEventId: new fields.StringField({ required: false, blank: true, initial: "" })
  });
}

export function createSequelasField() {
  const fields = foundry.data.fields;
  return new fields.ArrayField(
    new fields.SchemaField({
      id: new fields.StringField({ required: true, blank: false, initial: "seq" }),
      description: new fields.StringField({ required: false, blank: true, initial: "" }),
      kind: new fields.StringField({ required: true, choices: DAMAGE_TYPES, initial: "physical" }),
      affectedAttribute: new fields.StringField({
        required: true,
        choices: SEQUELA_AFFECTED_ATTRIBUTES,
        initial: "none"
      }),
      source: new fields.StringField({ required: false, blank: true, initial: "" }),
      active: new fields.BooleanField({ required: true, initial: true }),
      penaltyMax: new fields.NumberField({ required: true, integer: true, initial: RULES.sequelaMaxPenalty, max: 0 }),
      attackId: new fields.StringField({ required: false, blank: true, initial: "" }),
      createdAt: new fields.StringField({ required: false, blank: true, initial: "" }),
      resolvedAt: new fields.StringField({ required: false, blank: true, initial: "" }),
      notes: new fields.StringField({ required: false, blank: true, initial: "" })
    }),
    { initial: [] }
  );
}

export function createMigrationStateField() {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    needsHpMigration: new fields.BooleanField({ required: true, initial: false }),
    migratedFromVersion: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })
  });
}

export function createWoundSlotField() {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    id: new fields.StringField({ required: false, blank: true, initial: "" }),
    occupied: new fields.BooleanField({ required: true, initial: false }),
    kind: new fields.StringField({
      required: true,
      choices: DAMAGE_TYPES,
      initial: "physical"
    }),
    label: new fields.StringField({ required: false, blank: true, initial: "" }),
    description: new fields.StringField({ required: false, blank: true, initial: "" }),
    archivedDescription: new fields.StringField({ required: false, blank: true, initial: "" }),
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
  // Exatamente 3 slots compartilhados: Leve, Moderada e Severa (Crítico NUNCA é 4º slot)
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
    lethal: new fields.BooleanField({ required: true, initial: false }),
    reason: new fields.StringField({ required: false, blank: true, initial: "" }),
    cause: new fields.StringField({ required: false, blank: true, initial: "" }),
    eventId: new fields.StringField({ required: false, blank: true, initial: "" })
  });
}

export function createCriticalInjuriesField() {
  const fields = foundry.data.fields;
  return new fields.ArrayField(
    new fields.SchemaField({
      id: new fields.StringField({ required: true, blank: false, initial: "crit" }),
      attackId: new fields.StringField({ required: false, blank: true, initial: "" }),
      kind: new fields.StringField({ required: true, choices: DAMAGE_TYPES, initial: "physical" }),
      source: new fields.StringField({ required: false, blank: true, initial: "" }),
      damage: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      resolved: new fields.BooleanField({ required: true, initial: false }),
      resolutionNote: new fields.StringField({ required: false, blank: true, initial: "" }),
      createdAt: new fields.StringField({ required: false, blank: true, initial: "" })
    }),
    { initial: [] }
  );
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
    movementUsed: new fields.BooleanField({ required: true, initial: false }),
    extraAttackUsedThisTurn: new fields.BooleanField({ required: true, initial: false }),
    extraAttackSceneUsesSpent: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0, min: 0 })
  });
}

export function createNullableThresholdsField() {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    lr: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
    // Campos legados preservados somente para leitura/migração não destrutiva (v0.1–v1.1)
    major: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
    severe: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
    rupture: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
    light: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
    moderate: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
    critical: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 })
  });
}
