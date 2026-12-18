import {
  CONSEQUENCE_SLOTS,
  DEFAULT_WEAPON_AMMO_PROFILES,
  LEGACY_ARMOR_COVERAGE_TO_TAGS,
  RULES,
  SCHEMA_VERSION,
  SEQUELA_AFFECTED_ATTRIBUTES,
  SYSTEM_ID,
  SYSTEM_VERSION
} from "../constants.mjs";
import { calculateMaxLucidity, calculateMaxPV, effectiveLucidityMax, normalizeLucidity } from "./calculations.mjs";
import {
  collectActiveManifestationModifiers,
  resolveStackedModifiers
} from "./modifiers.mjs";
import {
  DEPRECATED_EFFECT_IDS,
  mapLegacyEffectTypeToInstances,
  normalizeEffectTypeId
} from "./effects-catalog.mjs";
import { migrateLegacyDuelState } from "./duel-engine.mjs";
import { DEFAULT_WEAPON_PRESETS, getWeaponPresetData, resolveWeaponPresetId } from "./ranges.mjs";
import { resolveFirearmSize } from "./combat.mjs";
import { ensureOfficialCompendiumsPopulated } from "./compendium-seed.mjs";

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

/**
 * Migração idempotente e incremental v3.1 (B7) para armaduras legadas:
 * - Converte bônus legados de Limiares (`physicalThresholdBonus` / `mentalThresholdBonus`,
 *   ou fallback de `DefenseBonus`) em entradas `system.defensiveAffinities` com `origin: "equipment"`.
 * - Zera os bônus legados para nunca duplicar LR.
 * - Preserva armaduras já configuradas com `defensiveAffinities` e nunca altera duas vezes.
 */
export function buildV31ArmorMigrationUpdate(armorDoc) {
  if (!armorDoc || armorDoc.type !== "armor") return null;
  const flags = armorDoc._source?.flags?.echoes ?? armorDoc.flags?.echoes ?? {};
  if (flags.v31ArmorMigrated === true) return null;

  const src = armorDoc._source?.system ?? armorDoc.system ?? {};
  if (Array.isArray(src.defensiveAffinities) && src.defensiveAffinities.length > 0) {
    return { "flags.echoes.v31ArmorMigrated": true };
  }

  const physRaw = src.physicalThresholdBonus !== undefined && src.physicalThresholdBonus !== null
    ? Number(src.physicalThresholdBonus)
    : Number(src.physicalDefenseBonus ?? 0);
  const mentRaw = src.mentalThresholdBonus !== undefined && src.mentalThresholdBonus !== null
    ? Number(src.mentalThresholdBonus)
    : Number(src.mentalDefenseBonus ?? 0);
  const physBonus = Math.max(0, Math.trunc(Number.isFinite(physRaw) ? physRaw : 0));
  const mentBonus = Math.max(0, Math.trunc(Number.isFinite(mentRaw) ? mentRaw : 0));

  if (physBonus <= 0 && mentBonus <= 0) {
    return { "flags.echoes.v31ArmorMigrated": true };
  }

  const coverage = Array.isArray(src.coverage) ? src.coverage : [];
  const affinities = [];

  if (physBonus > 0) {
    const tagSet = new Set();
    for (const cov of coverage) {
      if (cov === "mental") continue;
      for (const tag of LEGACY_ARMOR_COVERAGE_TO_TAGS[cov] ?? []) {
        tagSet.add(tag);
      }
    }
    const physTags = tagSet.size > 0 ? [...tagSet] : ["CT", "CO", "PE", "BA"];
    affinities.push({
      id: "migrated-phys",
      name: armorDoc.name || "Proteção Física",
      kind: "protection",
      origin: "equipment",
      nature: "physical",
      value: physBonus,
      damageTags: physTags,
      requiresProperties: [],
      exceptProperties: [],
      wholeAttack: false
    });
  }

  if (mentBonus > 0) {
    affinities.push({
      id: "migrated-ment",
      name: armorDoc.name || "Proteção Mental",
      kind: "protection",
      origin: "equipment",
      nature: "mental",
      value: mentBonus,
      damageTags: ["PS"],
      requiresProperties: [],
      exceptProperties: [],
      wholeAttack: false
    });
  }

  return {
    "system.defensiveAffinities": affinities,
    "system.physicalThresholdBonus": 0,
    "system.mentalThresholdBonus": 0,
    "system.physicalDefenseBonus": 0,
    "system.mentalDefenseBonus": 0,
    "flags.echoes.v31ArmorMigrated": true
  };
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
 * Migração idempotente e incremental v3.1 (B6) de Munição/CAP para armas oficiais existentes.
 * - Atualiza somente armas identificadas por `presetId` em `DEFAULT_WEAPON_AMMO_PROFILES`.
 * - Nunca sobrescreve armas corpo a corpo, arco ou homebrew/customizadas.
 * - Preserva configuração manual existente quando `ammo.usesAmmo === true` e `ammo.max > 0`.
 * - Segunda execução produz `null` (0 alterações).
 */
export function buildV31AmmoMigrationUpdate(weaponDoc) {
  if (!weaponDoc || weaponDoc.type !== "weapon") return null;
  const flags = weaponDoc._source?.flags?.echoes ?? weaponDoc.flags?.echoes ?? {};
  if (flags.v31AmmoMigrated === true) return null;

  const src = weaponDoc._source?.system ?? weaponDoc.system ?? {};
  if (src.ammo?.usesAmmo === true && Number(src.ammo?.max ?? 0) > 0) {
    return { "flags.echoes.v31AmmoMigrated": true };
  }

  const canonicalPresetId = resolveWeaponPresetId(src.presetId);
  const profile = canonicalPresetId ? DEFAULT_WEAPON_AMMO_PROFILES[canonicalPresetId] : null;
  if (!profile) return null;

  return {
    "system.ammo.usesAmmo": true,
    "system.ammo.category": profile.category,
    "system.ammo.max": profile.max,
    "system.ammo.current": profile.max,
    "system.ammo.loadedSnapshot": null,
    "flags.echoes.v31AmmoMigrated": true
  };
}

/**
 * Assinaturas oficiais v2.0 para identificar cópias NÃO customizadas durante a reconciliação B5 (v3.1).
 * Armas modificadas ou homebrew NUNCA têm fórmula, dano, letalidade ou modos sobrescritos.
 */
const OFFICIAL_V2_WEAPON_SIGNATURES = Object.freeze({
  unarmedStrike: { catalogId: "echWpnUnarmed001", formula: "1d6", flat: 4, lethality: 3, range: "immediate", category: "unarmed" },
  brassKnuckles: { catalogId: "echWpnKnuckle009", formula: "2d4", flat: 4, lethality: 3, range: "immediate", category: "unarmed" },
  combatKnife: { catalogId: "echWpnKnife00002", formula: "2d4", flat: 3, lethality: 4, range: "immediate", category: "melee" },
  tacticalBaton: { catalogId: "echWpnBaton00010", formula: "1d8", flat: 4, lethality: 3, range: "immediate", category: "melee" },
  longsword: { catalogId: "echWpnSword00003", formula: "2d6", flat: 3, lethality: 4, range: "immediate", category: "melee" },
  twoHandedWeapon: { catalogId: "echWpnAxe0000004", formula: "2d6", flat: 4, lethality: 4, range: "immediate", category: "melee" },
  compoundBow: { catalogId: "echWpnBow0000012", formula: "2d6", flat: 3, lethality: 5, range: "medium", category: "rangedSpecial" },
  compactPistol: { catalogId: "echWpnCompact013", formula: "2d6", flat: 2, lethality: 5, range: "short", category: "firearm" },
  servicePistol: { catalogId: "echWpnPistol0005", formula: "2d8", flat: 1, lethality: 5, range: "medium", category: "firearm" },
  magnumPistol: { catalogId: "echWpnMagnum0014", formula: "2d8", flat: 2, lethality: 5, range: "medium", category: "firearm" },
  submachineGun: { catalogId: "echWpnSmg0000015", formula: "2d8", flat: 2, lethality: 6, range: "medium", category: "firearm" },
  shotgun: { catalogId: "echWpnShotgun007", formula: "3d6", flat: 2, lethality: 4, range: "short", category: "firearm" },
  assaultRifle: { catalogId: "echWpnRifle00006", formula: "3d6", flat: 1, lethality: 6, range: "long", category: "firearm" },
  sniperRifle: { catalogId: "echWpnSniper0016", formula: "3d6", flat: 3, lethality: 7, range: "veryLong", category: "firearm" },
  antimaterielRifle: { catalogId: "echWpnAntiMat008", formula: "4d6", flat: 3, lethality: 8, range: "veryLong", category: "firearm" }
});

/**
 * Migração idempotente e não destrutiva v3.1 (B5) para reconciliar armas oficiais v2.0
 * com os 56 perfis canônicos e modos padrão sem jamais alterar armas personalizadas.
 */
export function buildV31ArsenalMigrationUpdate(weaponDoc) {
  if (!weaponDoc || weaponDoc.type !== "weapon") return null;
  const flags = weaponDoc._source?.flags?.echoes ?? weaponDoc.flags?.echoes ?? {};
  if (flags.v31ArsenalMigrated === true) return null;

  const src = weaponDoc._source?.system ?? weaponDoc.system ?? {};
  const rawPresetId = String(src.presetId ?? "").trim();
  const docId = String(flags.catalogId ?? weaponDoc._id ?? weaponDoc.id ?? "").trim();
  const sig = OFFICIAL_V2_WEAPON_SIGNATURES[rawPresetId]
    ?? Object.values(OFFICIAL_V2_WEAPON_SIGNATURES).find((s) => s.catalogId === docId)
    ?? null;
  if (!sig) return null;

  const formula = String(src.damageFormula ?? "").trim().toLowerCase();
  const flatBonus = Number(src.flatDamageBonus ?? 0);
  const lethality = Number(src.lethality ?? RULES.defaultLethality);
  const isUntouchedV2 =
    formula === sig.formula
    && flatBonus === sig.flat
    && lethality === sig.lethality
    && src.range === sig.range
    && src.category === sig.category
    && (src.damageType ?? "physical") === "physical";
  if (!isUntouchedV2) return null;

  const canonicalId = resolveWeaponPresetId(rawPresetId || Object.keys(OFFICIAL_V2_WEAPON_SIGNATURES).find((k) => OFFICIAL_V2_WEAPON_SIGNATURES[k] === sig));
  const presetData = getWeaponPresetData(canonicalId);
  if (!presetData) return null;

  const update = {
    "system.presetId": presetData.system.presetId,
    "system.damageFormula": presetData.system.damageFormula,
    "system.flatDamageBonus": presetData.system.flatDamageBonus,
    "system.lethality": presetData.system.lethality,
    "system.range": presetData.system.range,
    "system.firearmSize": presetData.system.firearmSize,
    "flags.echoes.v31ArsenalMigrated": true
  };
  if (src.attackModes == null && Array.isArray(presetData.system.attackModes)) {
    update["system.attackModes"] = presetData.system.attackModes;
  }
  return update;
}

/**
 * Assinaturas imutáveis das armas oficiais da v0.3–v1.1 para identificar cópias NÃO customizadas
 * durante a migração v2.0. Itens fora desta assinatura NUNCA têm fórmula/dano alterados!
 */
const OFFICIAL_V1_WEAPON_SIGNATURES = Object.freeze({
  unarmedStrike: { catalogId: "echWpnUnarmed001", formula: "1d6", flats: [1], range: "immediate", category: "unarmed", preset: "unarmedStrike" },
  combatKnife: { catalogId: "echWpnKnife00002", formula: "2d4", flats: [2], range: "immediate", category: "melee", preset: "combatKnife" },
  longsword: { catalogId: "echWpnSword00003", formula: "2d6", flats: [1], range: "immediate", category: "melee", preset: "longsword" },
  axe: { catalogId: "echWpnAxe0000004", formula: "2d6", flats: [1], range: "immediate", category: "melee", preset: "twoHandedWeapon" },
  servicePistol: { catalogId: "echWpnPistol0005", formula: "2d8", flats: [0], range: "medium", category: "firearm", preset: "servicePistol" },
  assaultRifle: { catalogId: "echWpnRifle00006", formula: "3d6", flats: [0], range: "long", category: "firearm", preset: "assaultRifle" },
  shotgun: { catalogId: "echWpnShotgun007", formula: "3d6", flats: [1, 2], range: "short", category: "firearm", preset: "shotgun" },
  antimaterielRifle: { catalogId: "echWpnAntiMat008", formula: "4d6", flats: [2], range: "veryLong", category: "firearm", preset: "antimaterielRifle" },
  antiMaterielRifle: { catalogId: "echWpnAntiMat008", formula: "4d6", flats: [2], range: "veryLong", category: "firearm", preset: "antimaterielRifle" }
});

/**
 * Migração idempotente e não destrutiva v2.0 para Armas (Spec §6.2):
 * - Armas personalizadas sem `lethality`: recebem fallback seguro `lethality = 5` SEM alterar dano/nome.
 * - Cópias oficiais identificáveis e não modificadas da v1.1: atualizam para dano + Letalidade v2.0.
 * - Executar duas vezes retorna `{ update: null, manualReviewCandidate: false }`.
 */
export function buildV2WeaponMigrationUpdate(weaponDoc) {
  if (!weaponDoc || weaponDoc.type !== "weapon") {
    return { update: null, manualReviewCandidate: false };
  }
  const src = weaponDoc._source?.system ?? weaponDoc.system ?? {};
  const flags = weaponDoc._source?.flags?.echoes ?? weaponDoc.flags?.echoes ?? {};
  const version = Number(src.schemaVersion ?? 1);
  const hasLethality = src.lethality !== undefined && src.lethality !== null && Number.isFinite(Number(src.lethality));

  if (flags.v2WeaponMigrated === true && hasLethality && version >= SCHEMA_VERSION) {
    return { update: null, manualReviewCandidate: false };
  }

  const presetKey = String(src.presetId ?? "").trim();
  const docId = String(flags.catalogId ?? weaponDoc._id ?? weaponDoc.id ?? "").trim();
  const sig = OFFICIAL_V1_WEAPON_SIGNATURES[presetKey]
    ?? Object.values(OFFICIAL_V1_WEAPON_SIGNATURES).find((s) => s.catalogId === docId)
    ?? null;

  const formula = String(src.damageFormula ?? "").trim().toLowerCase();
  const flatBonus = Number(src.flatDamageBonus ?? 0);
  const isUntouchedOfficial = Boolean(
    sig
    && formula === sig.formula
    && sig.flats.includes(flatBonus)
    && src.range === sig.range
    && src.category === sig.category
    && (src.damageType ?? "physical") === "physical"
  );

  const update = {
    "system.schemaVersion": SCHEMA_VERSION,
    "flags.echoes.v2WeaponMigrated": true
  };

  if (!flags.v2WeaponMigrated && isUntouchedOfficial && DEFAULT_WEAPON_PRESETS[sig.preset]) {
    const v2Preset = DEFAULT_WEAPON_PRESETS[sig.preset];
    update["system.damageFormula"] = v2Preset.damageFormula;
    update["system.flatDamageBonus"] = v2Preset.flatDamageBonus;
    update["system.lethality"] = v2Preset.lethality;
    update["system.range"] = v2Preset.range;
    update["system.firearmSize"] = v2Preset.firearmSize;
    return { update, manualReviewCandidate: false, updatedOfficial: true };
  }

  // Arma personalizada ou modificada: JAMAIS sobrescrever dano/fórmula/nome! Apenas garantir `lethality` fallback 5.
  if (!hasLethality) {
    update["system.lethality"] = RULES.defaultLethality;
  }

  return { update, manualReviewCandidate: false, updatedOfficial: false };
}

/**
 * Migração idempotente e não destrutiva v2.0 para Manifestações (Spec §6.3):
 * - Converte instâncias legadas `offensivePotential` / `potencialOfensivo` → `amplifyLethality`
 *   preservando integralmente intensidade, custo, escopo, filtros e notas.
 * - Preenche `lethality: 5` em `supernaturalAttack` quando ausente.
 * - Executar duas vezes retorna `null` na segunda passada.
 */
export function buildV2ManifestationMigrationUpdate(manDoc) {
  if (!manDoc || manDoc.type !== "manifestation") return null;
  const src = manDoc._source?.system ?? manDoc.system ?? {};
  const version = Number(src.schemaVersion ?? 1);
  const rawInstances = Array.isArray(src.effectInstances) ? src.effectInstances : [];

  let instancesChanged = false;
  const nextInstances = rawInstances.map((inst) => {
    if (!inst || typeof inst !== "object") return inst;
    const normalizedType = normalizeEffectTypeId(inst.type);
    const nextCfg = { ...(inst.config ?? {}) };
    let changed = normalizedType !== inst.type;

    if (normalizedType === "supernaturalAttack" && (nextCfg.lethality === undefined || nextCfg.lethality === null)) {
      nextCfg.lethality = RULES.defaultLethality;
      changed = true;
    }

    if (changed) {
      instancesChanged = true;
      return {
        ...inst,
        type: normalizedType,
        config: nextCfg
      };
    }
    return inst;
  });

  const legacyEffectTypeNeedsUpdate = src.effectType === "shiftCapBonus";
  const needsVersion = version < SCHEMA_VERSION;

  if (!instancesChanged && !legacyEffectTypeNeedsUpdate && !needsVersion) {
    return null;
  }

  const update = { "system.schemaVersion": SCHEMA_VERSION };
  if (instancesChanged) {
    update["system.effectInstances"] = nextInstances;
  }
  if (legacyEffectTypeNeedsUpdate) {
    update["system.effectType"] = "lethalityBonus";
  }
  return update;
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

/**
 * Calcula o orçamento inicial compartilhado de Graus de Dom para PCs legados sem `giftDegreeBudget`
 * definido (`null`/`undefined`), preservando orçamento explicitamente configurado como `0` ou `> 0`.
 */
export function computeInitialGiftDegreeBudget(actorDoc) {
  if (!actorDoc || actorDoc.type !== "character") return null;
  const src = actorDoc._source?.system ?? actorDoc.system ?? {};
  if (src.giftDegreeBudget !== undefined && src.giftDegreeBudget !== null) {
    return null;
  }
  const items = Array.from(actorDoc.items ?? []);
  return items
    .filter((i) => i?.type === "gift")
    .reduce((sum, gift) => {
      const deg = Math.trunc(Number(gift?.system?.degree ?? RULES.giftDegreeMin));
      return sum + (Number.isFinite(deg) && deg > 0 ? deg : 0);
    }, 0);
}

export function buildV1ActorMigrationUpdate(actorDoc) {
  const type = actorDoc?.type ?? "character";
  const src = actorDoc?._source?.system ?? actorDoc?.system ?? {};
  const flags = actorDoc?._source?.flags ?? actorDoc?.flags ?? {};
  const version = Number(src.schemaVersion ?? 1);

  const pcNeedsV201 = type === "character" && src.pvGmBonus === undefined;
  const npcNeedsLr = type === "npc" && (
    src.thresholds?.physical?.lr === undefined
    || src.thresholds?.mental?.lr === undefined
    || src.npc?.supernaturalResilience === undefined
  );
  const npcNeedsV3Defense = type === "npc"
    && version < SCHEMA_VERSION
    && flags?.echoes?.v3DefenseMigrated !== true;

  if (
    version >= SCHEMA_VERSION
    && src.hp
    && src.guard
    && Array.isArray(src.sequelas)
    && !npcNeedsLr
    && !pcNeedsV201
    && !npcNeedsV3Defense
  ) {
    return null;
  }

  const hasOccupied = hasOccupiedLegacyConsequences(src);
  const isLegacyExtra = type === "npc" && src.npc?.category === "extra" && version < 3;
  const needsManual = version < 3 && (hasOccupied || isLegacyExtra);

  const update = {
    "system.schemaVersion": SCHEMA_VERSION,
    "system.migration.migratedFromVersion": src.migration?.migratedFromVersion || version,
    "system.migration.needsHpMigration": Boolean(src.migration?.needsHpMigration || needsManual)
  };

  if (type === "character") {
    if (src.level === undefined || src.level === null) {
      update["system.level"] = RULES.agentLevelMin;
    }
    if (src.pvGmBonus === undefined || src.pvGmBonus === null) {
      update["system.pvGmBonus"] = 0;
    }
    if (src.giftDegreeBudget === undefined || src.giftDegreeBudget === null) {
      update["system.giftDegreeBudget"] = computeInitialGiftDegreeBudget(actorDoc);
    }
    if (src.tacticalAdvantage === undefined || src.tacticalAdvantage === null) {
      update["system.tacticalAdvantage"] = 0;
    }
    if (src.tacticalAnalysisLastTurnKey === undefined || src.tacticalAnalysisLastTurnKey === null) {
      update["system.tacticalAnalysisLastTurnKey"] = "";
    }
  }

  if (type === "npc") {
    if (src.npc?.supernaturalResilience === undefined) {
      update["system.npc.supernaturalResilience"] = false;
    }
    if (npcNeedsV3Defense) {
      const legacyDefaultDefense = Math.max(0, (RULES.defenseBase ?? 13) - 4);
      const rawPhys = Number(src.defenses?.physical);
      const rawMent = Number(src.defenses?.mental);
      const oldPhys = Number.isFinite(rawPhys) ? Math.trunc(rawPhys) : legacyDefaultDefense;
      const oldMent = Number.isFinite(rawMent) ? Math.trunc(rawMent) : legacyDefaultDefense;
      update["system.defenses.physical"] = Math.max(0, oldPhys + 4);
      update["system.defenses.mental"] = Math.max(0, oldMent + 4);
      update["flags.echoes.v3DefenseMigrated"] = true;
    }
    for (const kind of ["physical", "mental"]) {
      const grp = src.thresholds?.[kind] ?? {};
      const lr = Number(grp.lr ?? grp.major ?? grp.moderate ?? RULES.resistanceThresholdBase);
      if (grp.lr === undefined) {
        update[`system.thresholds.${kind}.lr`] = lr;
      }
      if (grp.major === undefined) {
        update[`system.thresholds.${kind}.major`] = lr;
      }
      if (grp.rupture === undefined) {
        update[`system.thresholds.${kind}.rupture`] = lr * RULES.debilitatingMultiplier;
      }
      if (grp.critical === undefined) {
        update[`system.thresholds.${kind}.critical`] = lr * RULES.debilitatingMultiplier;
      }
    }
  }

  // PV Modelo C (v2.0.1): para PCs existentes, recalcula pvMax pelo Modelo C preservando bônus de Dom e pv.value atual
  // (clamping somente se pv.value > novoMax; NUNCA cura PV perdidos!). NPCs preservam integralmente pv.base e pv.value.
  if (type === "character") {
    const items = actorDoc?.items ? Array.from(actorDoc.items) : [];
    const maxHpMods = resolveStackedModifiers(
      collectActiveManifestationModifiers(items, { effectTypes: ["maxHpBonus"] })
    );
    const gmBonus = Math.trunc(Number(src.pvGmBonus ?? 0)) + Math.trunc(Number(src.hp?.modifier ?? 0));
    const pvModel = calculateMaxPV({
      fisico: src.attributes?.physical ?? 0,
      espirito: src.attributes?.spirit ?? 0,
      bonusDons: maxHpMods.total,
      gmBonus
    });
    if (!src.hp || src.hp.base === undefined) {
      update["system.hp.base"] = pvModel.baseAuto;
      update["system.hp.value"] = pvModel.max;
      update["system.hp.modifier"] = 0;
    } else {
      const currentVal = Math.trunc(Number(src.hp.value ?? pvModel.max));
      if (Number.isFinite(currentVal) && currentVal > pvModel.max) {
        update["system.hp.value"] = pvModel.max;
      }
    }
  } else {
    const defaultHp = RULES.npcHpBaseDefault;
    if (!src.hp || src.hp.base === undefined) {
      update["system.hp.base"] = defaultHp;
      update["system.hp.value"] = defaultHp;
      update["system.hp.modifier"] = 0;
    }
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
    const updV03 = buildArmorMigrationUpdate(item);
    const updV31 = buildV31ArmorMigrationUpdate(item);
    const combinedArmorUpd = updV03 || updV31
      ? { ...(updV03 ?? {}), ...(updV31 ?? {}) }
      : null;
    if (combinedArmorUpd) {
      await item.update(combinedArmorUpd);
      report.migratedItems += 1;
    } else {
      report.skipped += 1;
    }
    return;
  }

  if (item.type === "weapon") {
    const res = buildWeaponMigrationUpdate(item);
    const v2Res = buildV2WeaponMigrationUpdate(item);
    const v31ArsenalUpd = buildV31ArsenalMigrationUpdate(item);
    const v31AmmoUpd = buildV31AmmoMigrationUpdate(item);
    const combinedUpdate = res?.update || v2Res?.update || v31ArsenalUpd || v31AmmoUpd
      ? { ...(res?.update ?? {}), ...(v2Res?.update ?? {}), ...(v31ArsenalUpd ?? {}), ...(v31AmmoUpd ?? {}) }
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
    return;
  }

  if (item.type === "manifestation") {
    const updV03 = buildManifestationMigrationUpdate(item);
    const updV2 = buildV2ManifestationMigrationUpdate(item);
    const auditRes = buildV31ManifestationAuditUpdate(item);
    const combinedUpd = updV03 || updV2 || auditRes?.update
      ? { ...(updV03 ?? {}), ...(updV2 ?? {}), ...(auditRes?.update ?? {}) }
      : null;
    if (auditRes?.deprecatedTypes?.length && Array.isArray(report.deprecatedManifestations)) {
      report.deprecatedManifestations.push({
        id: item.id,
        uuid: item.uuid ?? item.id,
        name: item.name,
        deprecatedTypes: auditRes.deprecatedTypes
      });
    }
    if (combinedUpd) {
      await item.update(combinedUpd);
      report.migratedItems += 1;
    } else {
      report.skipped += 1;
    }
    return;
  }

  report.skipped += 1;
}

/**
 * Auditoria não destrutiva B9 para Manifestações com efeitos depreciados (`strengthenThresholds`,
 * `specialResistance`, `immunity`): não apaga, não reprecifica nem enfraquece a Manifestação;
 * apenas marca `flags.echoes.v31DeprecatedEffectReview` para revisão explícita pelo GM.
 */
export function buildV31ManifestationAuditUpdate(manDoc) {
  if (!manDoc || manDoc.type !== "manifestation") {
    return { update: null, deprecatedTypes: [] };
  }
  const src = manDoc._source?.system ?? manDoc.system ?? {};
  const flags = manDoc._source?.flags?.echoes ?? manDoc.flags?.echoes ?? {};
  const instances = Array.isArray(src.effectInstances) ? src.effectInstances : [];

  const found = new Set();
  for (const inst of instances) {
    const typeId = normalizeEffectTypeId(inst?.type);
    if (DEPRECATED_EFFECT_IDS.includes(typeId)) found.add(typeId);
  }
  const legacyType = normalizeEffectTypeId(src.effectType);
  if (DEPRECATED_EFFECT_IDS.includes(legacyType)) found.add(legacyType);

  const deprecatedTypes = [...found].sort();
  if (deprecatedTypes.length === 0) {
    return { update: null, deprecatedTypes: [] };
  }

  const existing = flags.v31DeprecatedEffectReview;
  const sameList = Array.isArray(existing?.deprecatedTypes)
    && existing.deprecatedTypes.length === deprecatedTypes.length
    && existing.deprecatedTypes.every((t, i) => t === deprecatedTypes[i]);
  if (existing && sameList) {
    return { update: null, deprecatedTypes };
  }

  return {
    update: {
      "flags.echoes.v31DeprecatedEffectReview": {
        reviewed: false,
        deprecatedTypes,
        flaggedAt: new Date().toISOString()
      }
    },
    deprecatedTypes
  };
}

/**
 * Migração idempotente e aditiva B9 para campos de Bestiário em NPCs (`system.npc`).
 * Preserva integralmente valores existentes (`hp`, `lucidity`, `defenses`, `thresholds`, `notes`).
 */
export function buildV31NpcBestiaryMigrationUpdate(npcDoc) {
  if (!npcDoc || npcDoc.type !== "npc") return null;
  const flags = npcDoc._source?.flags?.echoes ?? npcDoc.flags?.echoes ?? {};
  if (flags.v31BestiaryMigrated === true) return null;

  const npc = npcDoc._source?.system?.npc ?? npcDoc.system?.npc ?? {};
  const update = {
    "flags.echoes.v31BestiaryMigrated": true
  };
  if (npc.classification === undefined || npc.classification === null) {
    update["system.npc.classification"] = "";
  }
  if (npc.size === undefined || npc.size === null || npc.size === "") {
    update["system.npc.size"] = "medium";
  }
  if (npc.destructionCondition === undefined || npc.destructionCondition === null) {
    update["system.npc.destructionCondition"] = "";
  }
  if (npc.genericCheckBonus === undefined || npc.genericCheckBonus === null) {
    update["system.npc.genericCheckBonus"] = 0;
  }
  if (!Array.isArray(npc.specialCapacities)) {
    update["system.npc.specialCapacities"] = [];
  }
  if (!Array.isArray(npc.traits)) {
    update["system.npc.traits"] = [];
  }
  return update;
}

async function migrateSingleActor(actor, report, { isSyntheticToken = false } = {}) {
  if (!actor) return;

  const actorUpd = buildV1ActorMigrationUpdate(actor);
  const seqAttrUpd = buildSequelasAttributeMigrationUpdate(actor);
  const npcBestiaryUpd = actor.type === "npc" ? buildV31NpcBestiaryMigrationUpdate(actor) : null;
  const combinedUpd = actorUpd || seqAttrUpd || npcBestiaryUpd
    ? { ...(actorUpd ?? {}), ...(seqAttrUpd ?? {}), ...(npcBestiaryUpd ?? {}) }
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
    migratedDuels: 0,
    skipped: 0,
    pendingManualMigration: [],
    manualReviewCandidates: [],
    deprecatedManifestations: [],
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

  // 0b. Atualiza cópias oficiais não modificadas no compêndio echoes.arsenal para v2.0 e preenche armas ausentes (sem sobrescrever custom)
  try {
    const arsenalPack = game.packs?.get(`${SYSTEM_ID}.arsenal`);
    if (arsenalPack) {
      let officialCatalogById = new Map();
      try {
        const resp = await fetch("systems/echoes/packs-src/arsenal.json");
        if (resp.ok) {
          const catalog = await resp.json();
          for (const entry of Array.isArray(catalog) ? catalog : []) {
            if (entry?._id) officialCatalogById.set(String(entry._id), entry);
          }
        }
      } catch {
        // segue apenas com presets em memória
      }

      const docs = await arsenalPack.getDocuments();
      const toMigrate = docs
        .map((doc) => {
          const res = buildV2WeaponMigrationUpdate(doc);
          const v31ArsenalUpd = buildV31ArsenalMigrationUpdate(doc);
          const v31AmmoUpd = buildV31AmmoMigrationUpdate(doc);
          const catalogId = String(doc.flags?.echoes?.catalogId ?? doc._id ?? doc.id ?? "");
          const catalogEntry = officialCatalogById.get(catalogId);
          const mergedUpdate = {
            ...(res?.update ?? {}),
            ...(v31ArsenalUpd ?? {}),
            ...(v31AmmoUpd ?? {})
          };
          if (Object.keys(mergedUpdate).length > 0 && (res?.updatedOfficial || v31ArsenalUpd) && catalogEntry) {
            mergedUpdate.name = catalogEntry.name;
            mergedUpdate["system.presetId"] = catalogEntry.system?.presetId ?? mergedUpdate["system.presetId"];
            mergedUpdate["system.description"] = catalogEntry.system?.description ?? "";
            mergedUpdate["system.notes"] = catalogEntry.system?.notes ?? "";
            mergedUpdate["flags.echoes.catalogId"] = catalogId;
            mergedUpdate["flags.echoes.officialCatalog"] = true;
          }
          return {
            doc,
            res: Object.keys(mergedUpdate).length > 0 ? { ...(res ?? {}), update: mergedUpdate } : res
          };
        })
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
      await ensureOfficialCompendiumsPopulated({ fillMissing: true });
    }
  } catch (err) {
    console.warn("Echoes | Falha ao atualizar compêndio echoes.arsenal para v2.0:", err);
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

  // 4. Reconciliação idempotente de Duelo ativo legado (v3.0 -> v3.1)
  try {
    // DUEL-LAB tem schema próprio. Migração e auditoria v3.1 só leem activeDuelState.
    const rawDuel = game.settings?.get?.(SYSTEM_ID, "activeDuelState");
    if (rawDuel && typeof rawDuel === "object" && rawDuel.rulesVersion !== "3.1") {
      const migratedDuel = migrateLegacyDuelState(rawDuel);
      await game.settings.set(SYSTEM_ID, "activeDuelState", migratedDuel);
      report.migratedDuels += 1;
    }
  } catch {
    // setting opcional em ambientes de teste isolados
  }

  if (report.errors.length === 0) {
    await game.settings.set(SYSTEM_ID, "systemMigrationVersion", SYSTEM_VERSION);
  }

  console.info(`Echoes | Relatório de migração v${SYSTEM_VERSION}:`, report);
  return report;
}

/**
 * Auditoria global read-only (dry-run) da migração v3.1 (B9):
 * inspeciona Actors, Items, Tokens sintéticos e Duelo ativo sem mutar documentos.
 */
export function auditWorldV31Migration() {
  const summary = {
    actorsPending: [],
    itemsPending: [],
    tokensPending: [],
    deprecatedManifestations: [],
    manualHpPending: [],
    duelPending: false
  };

  const inspectItem = (item) => {
    if (!item) return;
    if (item.type === "armor") {
      if (buildArmorMigrationUpdate(item) || buildV31ArmorMigrationUpdate(item)) {
        summary.itemsPending.push({ id: item.id, name: item.name, type: item.type });
      }
    } else if (item.type === "weapon") {
      if (
        buildWeaponMigrationUpdate(item)?.update
        || buildV2WeaponMigrationUpdate(item)?.update
        || buildV31ArsenalMigrationUpdate(item)
        || buildV31AmmoMigrationUpdate(item)
      ) {
        summary.itemsPending.push({ id: item.id, name: item.name, type: item.type });
      }
    } else if (item.type === "manifestation") {
      const audit = buildV31ManifestationAuditUpdate(item);
      if (audit.deprecatedTypes.length > 0) {
        summary.deprecatedManifestations.push({
          id: item.id,
          name: item.name,
          deprecatedTypes: audit.deprecatedTypes
        });
      }
      if (buildManifestationMigrationUpdate(item) || buildV2ManifestationMigrationUpdate(item) || audit.update) {
        summary.itemsPending.push({ id: item.id, name: item.name, type: item.type });
      }
    }
  };

  const inspectActor = (actor, isToken = false) => {
    if (!actor) return;
    const needsActor = Boolean(
      buildV1ActorMigrationUpdate(actor)
      || buildSequelasAttributeMigrationUpdate(actor)
      || (actor.type === "npc" && buildV31NpcBestiaryMigrationUpdate(actor))
    );
    if (needsActor) {
      const target = isToken ? summary.tokensPending : summary.actorsPending;
      target.push({ id: actor.id, name: actor.name, type: actor.type });
    }
    if (actor.system?.migration?.needsHpMigration) {
      summary.manualHpPending.push({ id: actor.id, name: actor.name, type: actor.type });
    }
    for (const item of actor.items ?? []) {
      inspectItem(item);
    }
  };

  for (const actor of game.actors ?? []) inspectActor(actor, false);
  for (const item of game.items ?? []) inspectItem(item);
  for (const scene of game.scenes ?? []) {
    for (const tokenDoc of scene.tokens ?? []) {
      if (!tokenDoc.actorLink && tokenDoc.actor) inspectActor(tokenDoc.actor, true);
    }
  }
  try {
    const rawDuel = game.settings?.get?.(SYSTEM_ID, "activeDuelState");
    if (rawDuel && typeof rawDuel === "object" && rawDuel.rulesVersion !== "3.1") {
      summary.duelPending = true;
    }
  } catch {
    // ignora quando setting não existe
  }
  return summary;
}

/** Aliases de compatibilidade preservados para scripts/macros existentes. */
export const buildV2ActorMigrationUpdate = buildV1ActorMigrationUpdate;
export const buildV3ActorMigrationUpdate = buildV1ActorMigrationUpdate;
export const migrateWorldToV2 = migrateWorldToV1;
export const migrateWorldToV3 = migrateWorldToV1;
export const migrateWorldToV31 = migrateWorldToV1;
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

/**
 * Auditoria somente-leitura para transição segura 3.1.1 → 3.1.2 (M8 / I06, I08).
 * Não muta documentos nem converte VT numérica ou fecha Guarda Aberta automaticamente.
 */
export function auditV312Transition({ actors = [], combats = [] } = {}) {
  const actorList = Array.from(actors ?? []);
  const combatList = Array.from(combats ?? []);

  const legacyNumericVtActors = [];
  const openGuardActors = [];
  const multiExtraAttackActors = [];
  const syntheticTokensPreserved = [];

  for (const actor of actorList) {
    if (!actor) continue;
    const idMeta = { id: actor.id ?? null, uuid: actor.uuid ?? null, name: actor.name ?? "" };
    if (actor.isToken || actor.token?.actorLink === false) {
      syntheticTokensPreserved.push(idMeta);
    }

    if (actor.type === "character" && (Number(actor.system?.tacticalAdvantage) || 0) > 0) {
      legacyNumericVtActors.push({ ...idMeta, tacticalAdvantage: Number(actor.system.tacticalAdvantage) });
    }

    if (actor.system?.guard?.high === false) {
      openGuardActors.push(idMeta);
    }

    const items = Array.from(actor.items ?? []);
    const activeGifts = new Set(
      items.filter((i) => i?.type === "gift" && i.system?.active).map((i) => i.id ?? i._id)
    );
    let eaSources = 0;
    for (const item of items) {
      if (item?.type !== "manifestation" || !item.system?.active) continue;
      if (item.system.giftId && !activeGifts.has(item.system.giftId)) continue;
      const instances = Array.isArray(item.system.effectInstances) ? item.system.effectInstances : [];
      if (instances.some((inst) => inst && inst.enabled !== false && inst.type === "extraAttack")) {
        eaSources += 1;
      }
    }
    if (eaSources > 1) {
      multiExtraAttackActors.push({ ...idMeta, sourcesCount: eaSources });
    }
  }

  const activeCombats = [];
  for (const combat of combatList) {
    if (!combat?.started) continue;
    const combatants = Array.from(combat.combatants ?? []);
    const incompleteCount = combatants.filter((c) => !c.getFlag?.("echoes", "resources")?.turnKey).length;
    activeCombats.push({
      id: combat.id ?? null,
      round: Number(combat.round) || 0,
      combatantsCount: combatants.length,
      incompleteCount
    });
  }

  return {
    version: "3.1.2",
    readOnly: true,
    legacyNumericVtActors,
    openGuardActors,
    multiExtraAttackActors,
    syntheticTokensPreserved,
    activeCombats,
    counts: {
      legacyNumericVt: legacyNumericVtActors.length,
      openGuard: openGuardActors.length,
      multiExtraAttack: multiExtraAttackActors.length,
      syntheticTokens: syntheticTokensPreserved.length,
      activeCombats: activeCombats.length
    }
  };
}

// A marca distingue um máximo manual que coincida com a nova curva natural.
export function lucidityMigrationPatch(actor) {
  if (actor.type !== "character" || actor._source.flags?.echoes?.lucidityManual != null) return null;
  const { level = 1, attributes, lucidity } = actor._source.system;
  const espirito = attributes?.spirit ?? 0;
  const previous = normalizeLucidity(lucidity);
  if (!previous) return null;
  const manual = previous.max !== 2 + level + espirito;
  const patch = { _id: actor.id, "flags.echoes.lucidityManual": manual };
  if (!manual) {
    const { max } = calculateMaxLucidity({ level, espirito });
    const value = Math.max(0, Math.min(lucidity.value, effectiveLucidityMax(actor, max)));
    if (previous.max !== max || value !== lucidity.value) {
      patch["system.lucidity"] = { max, value };
    }
  }
  return patch;
}
