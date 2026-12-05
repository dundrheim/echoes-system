import { CONSEQUENCE_SLOTS, RULES, SCHEMA_VERSION, SEQUELA_AFFECTED_ATTRIBUTES, SYSTEM_ID, SYSTEM_VERSION } from "../constants.mjs";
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

const V03_SCHEMA_VERSION = 2;

export function buildArmorMigrationUpdate(armorDoc) {
  const src = armorDoc?._source?.system ?? armorDoc?.system ?? {};
  const version = Number(src.schemaVersion ?? 1);
  if (version >= V03_SCHEMA_VERSION && src.physicalThresholdBonus !== undefined && src.mentalThresholdBonus !== undefined) {
    return null;
  }

  const update = { "system.schemaVersion": V03_SCHEMA_VERSION };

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
  if (version >= V03_SCHEMA_VERSION && src.usesAttributeInDamage === false) {
    return null;
  }

  const update = {
    "system.schemaVersion": V03_SCHEMA_VERSION,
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
  } else if (version < V03_SCHEMA_VERSION) {
    manualReviewCandidate = true;
  }

  return { update, manualReviewCandidate };
}

/**
 * Migração segura e idempotente v1.1 para Escopeta padrão (3d6+2 → 3d6+1):
 * - Atualiza SOMENTE quando identificável como a Escopeta oficial sem personalizações
 *   (`presetId === "shotgun"` ou `flags.echoes.catalogId === "echWpnShotgun007"`, `3d6`, `flatDamageBonus === 2`,
 *   `range === "short"`, `category === "firearm"`).
 * - Nunca sobrescreve armas personalizadas pelo GM ou jogadores.
 * - Caso encontre uma arma `3d6+2` curta de fogo sem origem oficial confirmada, preserva o item
 *   e sinaliza `manualReviewCandidate = true` para aviso informativo ao GM.
 */
export function buildV11ShotgunMigrationUpdate(weaponDoc) {
  if (!weaponDoc || weaponDoc.type !== "weapon") {
    return { update: null, manualReviewCandidate: false };
  }
  const src = weaponDoc._source?.system ?? weaponDoc.system ?? {};
  const flags = weaponDoc._source?.flags?.echoes ?? weaponDoc.flags?.echoes ?? {};

  if (flags.v11ShotgunMigrated === true) {
    return { update: null, manualReviewCandidate: false };
  }

  const formula = String(src.damageFormula ?? "").trim().toLowerCase();
  const flatBonus = Number(src.flatDamageBonus);
  const isOldShotgunStats =
    formula === "3d6" &&
    flatBonus === 2 &&
    src.range === "short" &&
    src.category === "firearm" &&
    (src.damageType ?? "physical") === "physical";

  if (!isOldShotgunStats) {
    return { update: null, manualReviewCandidate: false };
  }

  const isOfficialOrigin =
    src.presetId === "shotgun" ||
    flags.catalogId === "echWpnShotgun007" ||
    weaponDoc._id === "echWpnShotgun007" ||
    weaponDoc.id === "echWpnShotgun007";

  if (isOfficialOrigin) {
    return {
      update: {
        "system.flatDamageBonus": DEFAULT_WEAPON_PRESETS.shotgun.flatDamageBonus,
        "flags.echoes.v11ShotgunMigrated": true
      },
      manualReviewCandidate: false
    };
  }

  // Origem não confirmada (possível arma personalizada): preservar e sinalizar revisão manual
  return { update: null, manualReviewCandidate: true };
}

/**
 * Detecta se um Actor legado (v0.1–v0.3) possui consequências ocupadas que exigem
 * preservação em backup e revisão manual pelo GM antes da conversão para PV/Sequelas v1.0.
 */
export function hasOccupiedLegacyConsequences(srcSystem = {}) {
  const wounds = srcSystem?.wounds ?? {};
  return CONSEQUENCE_SLOTS.some((slotId) => Boolean(wounds?.[slotId]?.occupied));
}

/**
 * Constrói o payload de migração não destrutiva e idempotente para v1.0 (schemaVersion 3)
 * para Actors (`character` e `npc`):
 * - Sem ferimentos ocupados (e não Figurante legado): inicializa PV 3/3, Guarda Alta e sequelas=[].
 * - Com ferimentos ocupados ou Figurante legado: preserva backup integral em
 *   `flags.echoes.legacyConsequenceBackup`, marca `needsHpMigration=true` e NUNCA apaga textos.
 * - Executar duas vezes sobre o documento já migrado retorna `null` (0 gravações).
 */
/**
 * Migração idempotente e não destrutiva de Sequelas antigas sem `affectedAttribute` (Etapa 3).
 * - Preserva intactos `description`, `kind` (origem do dano), `notes`, `permanentScars` e qualquer
 *   `affectedAttribute` já definido.
 * - Atribui `"physical"` apenas quando `affectedAttribute` está ausente em uma Sequela legada
 *   com origem física implícita; caso contrário atribui `"none"` (Nenhum / Contextual).
 * - Executar duas vezes retorna `null` na segunda passada.
 */
export function buildSequelasAttributeMigrationUpdate(actorDoc) {
  const src = actorDoc?._source?.system ?? actorDoc?.system ?? {};
  if (!Array.isArray(src.sequelas) || src.sequelas.length === 0) return null;

  let changed = false;
  const nextSequelas = src.sequelas.map((seq) => {
    if (!seq || typeof seq !== "object") return seq;
    const rawAttr = seq.affectedAttribute;
    if (rawAttr && SEQUELA_AFFECTED_ATTRIBUTES.includes(rawAttr)) {
      return { ...seq };
    }
    changed = true;
    const inferredAttr = seq.kind === "physical" ? "physical" : "none";
    return {
      ...seq,
      affectedAttribute: inferredAttr
    };
  });

  if (!changed) return null;
  return { "system.sequelas": nextSequelas };
}

export function buildV1ActorMigrationUpdate(actorDoc) {
  const type = actorDoc?.type ?? "character";
  const src = actorDoc?._source?.system ?? actorDoc?.system ?? {};
  const flags = actorDoc?._source?.flags ?? actorDoc?.flags ?? {};
  const version = Number(src.schemaVersion ?? 1);

  if (version >= SCHEMA_VERSION && src.hp && src.guard && Array.isArray(src.sequelas)) {
    return null;
  }

  const hasOccupied = hasOccupiedLegacyConsequences(src);
  const isLegacyExtra = type === "npc" && src.npc?.category === "extra" && version < SCHEMA_VERSION;
  const needsManual = hasOccupied || isLegacyExtra;

  const update = {
    "system.schemaVersion": SCHEMA_VERSION,
    "system.migration.migratedFromVersion": version,
    "system.migration.needsHpMigration": needsManual
  };

  if (type === "character" && (src.level === undefined || src.level === null)) {
    update["system.level"] = RULES.agentLevelMin;
  }

  if (type === "npc") {
    for (const kind of ["physical", "mental"]) {
      const grp = src.thresholds?.[kind] ?? {};
      const major = Number(grp.major ?? grp.moderate ?? RULES.thresholdBases.major);
      const severe = Number(grp.severe ?? RULES.thresholdBases.severe);
      const rupture = Number(grp.rupture ?? grp.critical ?? (severe + RULES.ruptureThresholdStep));
      update[`system.thresholds.${kind}.major`] = major;
      update[`system.thresholds.${kind}.severe`] = severe;
      update[`system.thresholds.${kind}.rupture`] = rupture;
      update[`system.thresholds.${kind}.critical`] = rupture;
    }
  }

  if (!src.hp || src.hp.base === undefined) {
    update["system.hp.base"] = RULES.hpBaseDefault;
    update["system.hp.value"] = RULES.hpBaseDefault;
    update["system.hp.modifier"] = 0;
  }
  if (!src.guard || src.guard.high === undefined) {
    update["system.guard.high"] = true;
    update["system.guard.ignoreGuard"] = false;
    update["system.guard.lastEventId"] = "";
  }
  if (!Array.isArray(src.sequelas)) {
    update["system.sequelas"] = [];
  }

  if (needsManual && !flags?.echoes?.legacyConsequenceBackup) {
    update["flags.echoes.legacyConsequenceBackup"] = {
      backedUpAt: new Date().toISOString(),
      fromSchemaVersion: version,
      actorType: type,
      npcCategory: type === "npc" ? (src.npc?.category ?? null) : null,
      legacyExtraResistance: type === "npc" ? (src.npc?.resistance ?? null) : null,
      wounds: structuredClone(src.wounds ?? {}),
      downed: structuredClone(src.downed ?? {})
    };
  }

  return update;
}

export function buildNpcMigrationUpdate(npcDoc) {
  const src = npcDoc?._source?.system ?? npcDoc?.system ?? {};
  const version = Number(src.schemaVersion ?? 1);
  const phys = src.thresholds?.physical ?? {};
  const ment = src.thresholds?.mental ?? {};

  const needsPhysCrit = phys.critical === undefined || phys.critical === null;
  const needsMentCrit = ment.critical === undefined || ment.critical === null;
  const needsVersion = version < V03_SCHEMA_VERSION;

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
    "system.schemaVersion": V03_SCHEMA_VERSION,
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

  if (version >= V03_SCHEMA_VERSION && !needsLevel && Object.keys(woundUpdates).length === 0) {
    return null;
  }

  // NUNCA faz clamp de attributes/skills existentes nem altera itens/Dons!
  const update = {
    "system.schemaVersion": V03_SCHEMA_VERSION,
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

  if (version >= V03_SCHEMA_VERSION && hasDimensions) {
    return null;
  }

  const update = {
    "system.schemaVersion": V03_SCHEMA_VERSION
  };

  if (!hasInstances && version < V03_SCHEMA_VERSION) {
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
    const v11Shotgun = buildV11ShotgunMigrationUpdate(item);
    const combinedUpdate = res?.update || v11Shotgun?.update
      ? { ...(res?.update ?? {}), ...(v11Shotgun?.update ?? {}) }
      : null;

    if (combinedUpdate) {
      await item.update(combinedUpdate);
      report.migratedItems += 1;
    } else {
      report.skipped += 1;
    }

    if (res?.manualReviewCandidate) {
      report.manualReviewCandidates.push({
        id: item.id,
        uuid: item.uuid ?? item.id,
        name: item.name,
        reason: "Arma personalizada: fórmula preservada sem sobrescrita automática"
      });
    }
    if (v11Shotgun?.manualReviewCandidate) {
      report.manualReviewCandidates.push({
        id: item.id,
        uuid: item.uuid ?? item.id,
        name: item.name,
        reason: "Possível Escopeta 3d6+2 sem origem oficial: preservada intacta (revise manualmente se desejar ajustar para 3d6+1)"
      });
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

  const actorUpd = buildV1ActorMigrationUpdate(actor);
  const seqAttrUpd = buildSequelasAttributeMigrationUpdate(actor);
  const combinedUpd = actorUpd || seqAttrUpd
    ? { ...(actorUpd ?? {}), ...(seqAttrUpd ?? {}) }
    : null;
  if (combinedUpd) {
    await actor.update(combinedUpd);
    if (isSyntheticToken) report.migratedTokens += 1;
    else report.migratedActors += 1;
    if (combinedUpd["system.migration.needsHpMigration"]) {
      report.pendingManualMigration.push({
        id: actor.id,
        uuid: actor.uuid ?? actor.id,
        name: actor.name,
        type: actor.type,
        reason: hasOccupiedLegacyConsequences(actor._source?.system ?? actor.system)
          ? "Consequências legadas ocupadas preservadas em backup"
          : "NPC Figurante legado aguardando definição de PV v1.0"
      });
    }
  } else {
    report.skipped += 1;
    if (actor.system?.migration?.needsHpMigration) {
      report.pendingManualMigration.push({
        id: actor.id,
        uuid: actor.uuid ?? actor.id,
        name: actor.name,
        type: actor.type,
        reason: "Migração manual pendente"
      });
    }
  }

  for (const item of actor.items ?? []) {
    await migrateSingleItem(item, report);
  }
}

/**
 * Executa migração idempotente do mundo ativo para Echoes v1.0 (somente GM).
 * Percorre Actors do mundo, Items soltos e Tokens não vinculados (sintéticos) nas Cenas.
 */
export async function migrateWorldToV1({ force = false } = {}) {
  const report = {
    version: SYSTEM_VERSION,
    schemaVersion: SCHEMA_VERSION,
    executed: false,
    migratedActors: 0,
    migratedItems: 0,
    migratedTokens: 0,
    skipped: 0,
    pendingManualMigration: [],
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
  console.info(`Echoes | Iniciando migração idempotente (versão alvo: ${SYSTEM_VERSION}, anterior: ${lastVersion})`);

  // 0. Atualização segura v1.1 da setting de cap base de Shifts (3 padrão antigo → 5 padrão 1.1)
  try {
    const isUpgradeToV11 = typeof foundry?.utils?.isNewerVersion === "function"
      ? foundry.utils.isNewerVersion("1.1.0", lastVersion)
      : lastVersion !== "1.1.0";
    if (isUpgradeToV11 && game.settings.get(SYSTEM_ID, "maxShiftDamageBonus") === 3) {
      await game.settings.set(SYSTEM_ID, "maxShiftDamageBonus", RULES.maxShiftDamageBonus);
    }
  } catch (err) {
    console.warn("Echoes | Falha ao ajustar maxShiftDamageBonus padrão na migração v1.1:", err);
  }

  // 0b. Atualiza Escopeta oficial não personalizada no compêndio echoes.arsenal (se ainda 3d6+2)
  try {
    const arsenalPack = game.packs?.get(`${SYSTEM_ID}.arsenal`);
    if (arsenalPack) {
      const docs = await arsenalPack.getDocuments();
      const toMigrate = docs
        .map((doc) => ({ doc, res: buildV11ShotgunMigrationUpdate(doc) }))
        .filter((entry) => Boolean(entry.res?.update));
      if (toMigrate.length > 0) {
        const wasLocked = Boolean(arsenalPack.locked);
        try {
          if (wasLocked) await arsenalPack.configure({ locked: false });
          for (const { doc, res } of toMigrate) {
            await doc.update(res.update);
            report.migratedItems += 1;
          }
        } finally {
          if (wasLocked) await arsenalPack.configure({ locked: true });
        }
      }
    }
  } catch (err) {
    console.warn("Echoes | Falha ao atualizar Escopeta oficial no compêndio echoes.arsenal:", err);
  }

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

  console.info("Echoes | Relatório de migração v1.0:", report);
  return report;
}

/** Alias de compatibilidade preservado para scripts/macros existentes. */
export const migrateWorldToV03 = migrateWorldToV1;

/**
 * Assistente interativo de migração manual (GM) para converter Actors legados
 * com Consequências ocupadas ou NPCs Figurantes v0.3 para PV + Sequelas v1.0,
 * preservando integralmente `flags.echoes.legacyConsequenceBackup`.
 */
export async function openLegacyHpMigrationWizard(actor) {
  if (!actor) return null;
  if (!game.user?.isGM) {
    ui.notifications.warn(game.i18n.localize("ECHOES.V1.migrationGmOnly"));
    return null;
  }

  const backup = actor.getFlag(SYSTEM_ID, "legacyConsequenceBackup") ?? {
    wounds: actor.system?.wounds ?? {},
    legacyExtraResistance: actor.type === "npc" ? actor.system?.npc?.resistance ?? null : null,
    downed: actor.system?.downed ?? {}
  };

  const legacyRows = CONSEQUENCE_SLOTS
    .map((slotId) => {
      const slot = backup?.wounds?.[slotId] ?? actor.system?.wounds?.[slotId];
      if (!slot?.occupied) return null;
      return {
        slotId,
        label: game.i18n.localize(`ECHOES.Consequences.${slotId}`),
        kind: slot.kind || "physical",
        description: slot.description || slot.label || ""
      };
    })
    .filter(Boolean);

  const legacyHtml = legacyRows.length
    ? `<ul class="echoes-chat-breakdown">${legacyRows
        .map(
          (r) =>
            `<li class="echoes-breakdown-item"><strong>${foundry.utils.escapeHTML(r.label)} (${game.i18n.localize(`ECHOES.DamageTypes.${r.kind}`)})</strong><span>${foundry.utils.escapeHTML(r.description || "—")}</span></li>`
        )
        .join("")}</ul>`
    : `<p class="echoes-muted-note">${game.i18n.localize("ECHOES.V1.migrationNoLegacyWounds")}</p>`;

  const extraHint = backup.legacyExtraResistance
    ? `<p class="echoes-muted-note">${game.i18n.format("ECHOES.V1.migrationLegacyExtraHint", {
        resistance: game.i18n.localize(`ECHOES.Consequences.${backup.legacyExtraResistance}`)
      })}</p>`
    : "";

  const defaultSeqDesc = legacyRows.find((r) => r.slotId === "severe")?.description ?? "";
  const hpBaseInit = Math.max(0, Math.trunc(Number(actor.system?.hp?.base ?? RULES.hpBaseDefault)));
  const hpMaxInit = Math.max(0, Number(actor.system?.derived?.hp?.max ?? hpBaseInit));

  const content = `
    <div class="echoes-dialog-form" data-testid="legacy-hp-migration-wizard">
      <div class="echoes-card">
        <strong>${foundry.utils.escapeHTML(actor.name)}</strong>
        <p class="echoes-muted-note">${game.i18n.localize("ECHOES.V1.migrationBackupNotice")}</p>
        ${legacyHtml}
        ${extraHint}
      </div>

      <div class="echoes-form-grid echoes-cols-2">
        <label class="echoes-field">
          <span>${game.i18n.localize("ECHOES.V1.hpBaseLabel")}</span>
          <input type="number" name="hpBase" value="${hpBaseInit}" min="0" step="1" data-testid="mig-hp-base" />
        </label>
        <label class="echoes-field">
          <span>${game.i18n.localize("ECHOES.V1.hpCurrentLabel")}</span>
          <input type="number" name="hpValue" value="${Math.min(hpMaxInit, hpBaseInit)}" min="0" step="1" data-testid="mig-hp-value" />
        </label>
      </div>

      <label class="echoes-checkbox-inline">
        <input type="checkbox" name="guardHigh" checked data-testid="mig-guard-high" />
        <span>${game.i18n.localize("ECHOES.V1.guardHighLabel")}</span>
      </label>

      <label class="echoes-checkbox-inline">
        <input type="checkbox" name="downedActive" ${backup?.downed?.active ? "checked" : ""} data-testid="mig-downed" />
        <span>${game.i18n.localize("ECHOES.Header.downed")}</span>
      </label>

      <label class="echoes-field">
        <span>${game.i18n.localize("ECHOES.V1.migrationOptionalSequelaLabel")}</span>
        <input type="text" name="sequelaDescription" value="${foundry.utils.escapeHTML(defaultSeqDesc)}" placeholder="${game.i18n.localize("ECHOES.V1.sequelaPlaceholder")}" data-testid="mig-sequela-desc" />
      </label>
    </div>
  `;

  const result = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: `${game.i18n.localize("ECHOES.V1.migrationWizardTitle")} — ${actor.name}` },
    position: { width: 480 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: "confirm",
        label: game.i18n.localize("ECHOES.V1.migrationConfirmBtn"),
        icon: "fa-solid fa-check",
        default: true,
        callback: (ev, btn, dlg) => {
          const form = btn.form ?? dlg.element.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          return {
            hpBase: Math.max(0, Math.trunc(Number(fd.get("hpBase") ?? RULES.hpBaseDefault))),
            hpValue: Math.max(0, Math.trunc(Number(fd.get("hpValue") ?? RULES.hpBaseDefault))),
            guardHigh: fd.get("guardHigh") === "on",
            downedActive: fd.get("downedActive") === "on",
            sequelaDescription: String(fd.get("sequelaDescription") ?? "").trim()
          };
        }
      },
      {
        action: "cancel",
        label: game.i18n.localize("ECHOES.Common.cancel"),
        callback: () => null
      }
    ]
  });

  if (!result) return null;

  const nextSequelas = Array.isArray(actor.system?.sequelas)
    ? foundry.utils.deepClone(actor.system.sequelas)
    : [];
  if (result.sequelaDescription) {
    nextSequelas.push({
      id: `seq_mig_${foundry.utils.randomID(6)}`,
      description: result.sequelaDescription,
      kind: legacyRows.find((r) => r.slotId === "severe")?.kind || "physical",
      affectedAttribute: "none",
      source: game.i18n.localize("ECHOES.V1.migrationSequelaSource"),
      active: true,
      penaltyMax: RULES.sequelaMaxPenalty,
      attackId: "",
      createdAt: new Date().toISOString(),
      resolvedAt: "",
      notes: ""
    });
  }

  const update = {
    "system.schemaVersion": SCHEMA_VERSION,
    "system.hp.base": result.hpBase,
    "system.hp.value": result.hpValue,
    "system.guard.high": result.guardHigh,
    "system.downed.active": result.downedActive,
    "system.sequelas": nextSequelas,
    "system.migration.needsHpMigration": false
  };

  // Preserva integralmente o backup em flags.echoes.legacyConsequenceBackup para auditoria/rollback!
  if (!actor.getFlag(SYSTEM_ID, "legacyConsequenceBackup")) {
    update["flags.echoes.legacyConsequenceBackup"] = backup;
  }

  await actor.update(update);
  ui.notifications.info(
    game.i18n.format("ECHOES.V1.migrationCompletedNotice", {
      name: actor.name,
      hp: result.hpValue,
      max: result.hpBase
    })
  );
  return update;
}
