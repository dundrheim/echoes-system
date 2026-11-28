import { CONSEQUENCE_SLOTS, RULES, SCHEMA_VERSION, SYSTEM_ID, SYSTEM_VERSION } from "../constants.mjs";
import { mapLegacyEffectTypeToInstances } from "./effects-catalog.mjs";
import { DEFAULT_WEAPON_PRESETS } from "./ranges.mjs";
import { resolveFirearmSize } from "./combat.mjs";

/**
 * Migrações idempotentes e seguras para Echoes v0.3.0 (schemaVersion 1 -> 2).
 *
 * Princípios obrigatórios:
 * - Nunca sobrescrever armas/itens homebrew ou descrições existentes.
 * - Nunca fazer clamp de Atributos/Skills excepcionais.
 * - Armadura: copiar `physicalDefenseBonus -> physicalThresholdBonus` e `mentalDefenseBonus -> mentalThresholdBonus`
 *   uma única vez (jamais somar antigo + novo).
 * - NPC: preencher `thresholds.{physical,mental}.critical = severe + 3` apenas se ausente.
 * - Manifestação: migrar `effectType` legado para `effectInstances` apenas quando `effectInstances` estiver vazio
 *   e `schemaVersion < 2`, preservando campos legados sem duplicar bônus.
 * - Executar duas vezes produz exatamente 0 alterações na segunda passada.
 */

export function buildArmorMigrationUpdate(armorDoc) {
  const src = armorDoc?._source?.system ?? armorDoc?.system ?? {};
  const version = Number(src.schemaVersion ?? 1);
  if (version >= SCHEMA_VERSION && src.physicalThresholdBonus !== undefined && src.mentalThresholdBonus !== undefined) {
    return null;
  }

  const update = { "system.schemaVersion": SCHEMA_VERSION };

  const physThreshold = src.physicalThresholdBonus !== undefined && src.physicalThresholdBonus !== null
    ? Number(src.physicalThresholdBonus)
    : Number(src.physicalDefenseBonus ?? 1);
  const mentThreshold = src.mentalThresholdBonus !== undefined && src.mentalThresholdBonus !== null
    ? Number(src.mentalThresholdBonus)
    : Number(src.mentalDefenseBonus ?? 0);

  update["system.physicalThresholdBonus"] = Math.max(0, Math.trunc(Number.isFinite(physThreshold) ? physThreshold : 0));
  update["system.mentalThresholdBonus"] = Math.max(0, Math.trunc(Number.isFinite(mentThreshold) ? mentThreshold : 0));
  // Neutraliza campos legados para nunca serem aplicados por engano
  update["system.physicalDefenseBonus"] = 0;
  update["system.mentalDefenseBonus"] = 0;

  return update;
}

export function buildWeaponMigrationUpdate(weaponDoc) {
  const src = weaponDoc?._source?.system ?? weaponDoc?.system ?? {};
  const version = Number(src.schemaVersion ?? 1);
  if (version >= SCHEMA_VERSION && src.usesAttributeInDamage === false) {
    return null;
  }

  const update = {
    "system.schemaVersion": SCHEMA_VERSION,
    "system.usesAttributeInDamage": false
  };

  // Infere firearmSize apenas via traits canônicas ou presetId oficial (nunca pelo nome!)
  if (src.firearmSize === undefined || src.firearmSize === null || src.firearmSize === "") {
    if (src.presetId && DEFAULT_WEAPON_PRESETS[src.presetId]) {
      update["system.firearmSize"] = DEFAULT_WEAPON_PRESETS[src.presetId].firearmSize;
    } else {
      const inferred = resolveFirearmSize({ system: src });
      if (inferred) {
        update["system.firearmSize"] = inferred;
      }
    }
  }

  // Atualiza fórmulas SOMENTE de presets oficiais explicitamente marcados com `presetId`
  // Itens personalizados/homebrew NUNCA são reescritos silenciosamente!
  let manualReviewCandidate = false;
  if (src.presetId && DEFAULT_WEAPON_PRESETS[src.presetId]) {
    const preset = DEFAULT_WEAPON_PRESETS[src.presetId];
    update["system.damageFormula"] = preset.damageFormula;
    update["system.flatDamageBonus"] = preset.flatDamageBonus;
    update["system.range"] = preset.range;
    update["system.firearmSize"] = preset.firearmSize;
  } else if (version < SCHEMA_VERSION) {
    manualReviewCandidate = true;
  }

  return { update, manualReviewCandidate };
}

export function buildNpcMigrationUpdate(npcDoc) {
  const src = npcDoc?._source?.system ?? npcDoc?.system ?? {};
  const version = Number(src.schemaVersion ?? 1);
  const phys = src.thresholds?.physical ?? {};
  const ment = src.thresholds?.mental ?? {};

  const needsPhysCrit = phys.critical === undefined || phys.critical === null;
  const needsMentCrit = ment.critical === undefined || ment.critical === null;
  const needsVersion = version < SCHEMA_VERSION;

  const woundUpdates = {};
  for (const slotId of CONSEQUENCE_SLOTS) {
    const slot = src.wounds?.[slotId];
    if (slot && slot.description === undefined) {
      woundUpdates[`system.wounds.${slotId}.description`] = "";
    }
  }

  if (!needsPhysCrit && !needsMentCrit && !needsVersion && Object.keys(woundUpdates).length === 0) {
    return null;
  }

  const update = {
    "system.schemaVersion": SCHEMA_VERSION,
    ...woundUpdates
  };

  if (needsPhysCrit) {
    const sev = Number(phys.severe ?? RULES.thresholdBases.severe);
    update["system.thresholds.physical.critical"] = sev + RULES.criticalThresholdStep;
  }
  if (needsMentCrit) {
    const sev = Number(ment.severe ?? RULES.thresholdBases.severe);
    update["system.thresholds.mental.critical"] = sev + RULES.criticalThresholdStep;
  }

  return update;
}

export function buildCharacterMigrationUpdate(charDoc) {
  const src = charDoc?._source?.system ?? charDoc?.system ?? {};
  const version = Number(src.schemaVersion ?? 1);
  const needsLevel = src.level === undefined || src.level === null;

  const woundUpdates = {};
  for (const slotId of CONSEQUENCE_SLOTS) {
    const slot = src.wounds?.[slotId];
    if (slot && slot.description === undefined) {
      woundUpdates[`system.wounds.${slotId}.description`] = "";
    }
  }

  if (version >= SCHEMA_VERSION && !needsLevel && Object.keys(woundUpdates).length === 0) {
    return null;
  }

  // NUNCA faz clamp de attributes/skills existentes nem altera itens/Dons!
  const update = {
    "system.schemaVersion": SCHEMA_VERSION,
    ...woundUpdates
  };
  if (needsLevel) {
    update["system.level"] = RULES.agentLevelMin;
  }
  return update;
}

export function buildManifestationMigrationUpdate(manDoc) {
  const src = manDoc?._source?.system ?? manDoc?.system ?? {};
  const version = Number(src.schemaVersion ?? 1);
  const hasInstances = Array.isArray(src.effectInstances) && src.effectInstances.length > 0;
  const hasDimensions = src.dimensions && typeof src.dimensions === "object";

  if (version >= SCHEMA_VERSION && hasDimensions) {
    return null;
  }

  const update = {
    "system.schemaVersion": SCHEMA_VERSION
  };

  if (!hasInstances && version < SCHEMA_VERSION) {
    const migrated = mapLegacyEffectTypeToInstances(src);
    if (migrated.length > 0) {
      update["system.effectInstances"] = migrated;
    } else if (!Array.isArray(src.effectInstances)) {
      update["system.effectInstances"] = [];
    }
  }

  if (!hasDimensions) {
    update["system.dimensions"] = {
      intensity: src.intensity || null,
      range: src.range || null,
      area: src.area || null,
      duration: src.duration || null,
      control: src.control || null,
      activation: src.activation || null,
      versatility: null
    };
  }

  return update;
}

async function migrateSingleItem(item, report) {
  if (!item) return;

  if (item.type === "armor") {
    const upd = buildArmorMigrationUpdate(item);
    if (upd) {
      await item.update(upd);
      report.migratedItems += 1;
    } else {
      report.skipped += 1;
    }
    return;
  }

  if (item.type === "weapon") {
    const res = buildWeaponMigrationUpdate(item);
    if (res?.update) {
      await item.update(res.update);
      report.migratedItems += 1;
      if (res.manualReviewCandidate) {
        report.manualReviewCandidates.push({
          id: item.id,
          uuid: item.uuid ?? item.id,
          name: item.name,
          reason: "Arma personalizada: fórmula preservada sem sobrescrita automática"
        });
      }
    } else {
      report.skipped += 1;
    }
    return;
  }

  if (item.type === "manifestation") {
    const upd = buildManifestationMigrationUpdate(item);
    if (upd) {
      await item.update(upd);
      report.migratedItems += 1;
    } else {
      report.skipped += 1;
    }
    return;
  }

  report.skipped += 1;
}

async function migrateSingleActor(actor, report, { isSyntheticToken = false } = {}) {
  if (!actor) return;

  let actorUpd = null;
  if (actor.type === "character") {
    actorUpd = buildCharacterMigrationUpdate(actor);
  } else if (actor.type === "npc") {
    actorUpd = buildNpcMigrationUpdate(actor);
  }

  if (actorUpd) {
    await actor.update(actorUpd);
    if (isSyntheticToken) report.migratedTokens += 1;
    else report.migratedActors += 1;
  } else {
    report.skipped += 1;
  }

  for (const item of actor.items ?? []) {
    await migrateSingleItem(item, report);
  }
}

/**
 * Executa migração idempotente do mundo ativo para Echoes v0.3.0 (somente GM).
 * Percorre Actors do mundo, Items soltos e Tokens não vinculados (sintéticos) nas Cenas.
 */
export async function migrateWorldToV03({ force = false } = {}) {
  const report = {
    version: SYSTEM_VERSION,
    schemaVersion: SCHEMA_VERSION,
    executed: false,
    migratedActors: 0,
    migratedItems: 0,
    migratedTokens: 0,
    skipped: 0,
    manualReviewCandidates: [],
    errors: []
  };

  if (!game.user?.isGM) {
    return report;
  }

  const lastVersion = game.settings.get(SYSTEM_ID, "systemMigrationVersion") || "0.0.0";
  if (!force && lastVersion === SYSTEM_VERSION) {
    return report;
  }

  report.executed = true;
  console.info(`Echoes | Iniciando migração idempotente para v${SYSTEM_VERSION} (anterior: ${lastVersion})`);

  // 1. World Actors e itens embutidos
  for (const actor of game.actors ?? []) {
    try {
      await migrateSingleActor(actor, report, { isSyntheticToken: false });
    } catch (err) {
      console.error(`Echoes | Erro ao migrar Actor ${actor.name}:`, err);
      report.errors.push(`Actor ${actor.name}: ${err.message}`);
    }
  }

  // 2. World Items soltos
  for (const item of game.items ?? []) {
    try {
      await migrateSingleItem(item, report);
    } catch (err) {
      console.error(`Echoes | Erro ao migrar Item ${item.name}:`, err);
      report.errors.push(`Item ${item.name}: ${err.message}`);
    }
  }

  // 3. Tokens não vinculados (synthetic Actors) nas cenas
  for (const scene of game.scenes ?? []) {
    for (const tokenDoc of scene.tokens ?? []) {
      if (tokenDoc.actorLink || !tokenDoc.actor) continue;
      try {
        await migrateSingleActor(tokenDoc.actor, report, { isSyntheticToken: true });
      } catch (err) {
        console.error(`Echoes | Erro ao migrar Token sintético ${tokenDoc.name}:`, err);
        report.errors.push(`Token ${tokenDoc.name}: ${err.message}`);
      }
    }
  }

  if (report.errors.length === 0) {
    await game.settings.set(SYSTEM_ID, "systemMigrationVersion", SYSTEM_VERSION);
  }

  console.info("Echoes | Relatório de migração v0.3.0:", report);
  return report;
}
