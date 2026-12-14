import {
  AFFINITY_NATURES,
  AFFINITY_PLAYTEST,
  ATTACK_PROPERTIES,
  COMMON_DAMAGE_TAG_CODES,
  DAMAGE_AFFINITY_KINDS,
  DAMAGE_TAG_CODES,
  EXOTIC_DAMAGE_TAG_CODES,
  PROTECTION_ORIGINS,
  RULES
} from "../constants.mjs";
import { resolveProtectionBonus } from "./effects-catalog.mjs";

function validChoices(list, choices) {
  return Array.isArray(list) && list.every((entry) => choices.includes(entry));
}

export function isPlayerToggleProtection(entry) {
  return entry?.playerToggle === true && entry.kind === "protection" && !entry.sourceItemId
    && typeof entry.id === "string" && /^[A-Za-z0-9_-]+$/.test(entry.id)
    && !["__proto__", "constructor", "prototype"].includes(entry.id);
}

export function isProtectionToggleId(id) {
  return typeof id === "string" && /^[A-Za-z0-9_:-]+$/.test(id)
    && !["__proto__", "constructor", "prototype"].includes(id);
}

function isAffinityRecord(entry) {
  return entry && typeof entry.id === "string" && entry.id.trim()
    && DAMAGE_AFFINITY_KINDS.includes(entry.kind)
    && PROTECTION_ORIGINS.includes(entry.origin ?? "natural")
    && AFFINITY_NATURES.includes(entry.nature ?? "both")
    && validChoices(entry.damageTags, DAMAGE_TAG_CODES)
    && validChoices(entry.requiresProperties ?? [], ATTACK_PROPERTIES)
    && validChoices(entry.exceptProperties ?? [], ATTACK_PROPERTIES)
    && (entry.damageTags.length > 0 || (entry.kind === "immune" && entry.wholeAttack === true))
    && (entry.playerToggle === undefined || entry.playerToggle === false || isPlayerToggleProtection(entry))
    && (entry.kind !== "protection" || (Number.isSafeInteger(entry.value) && entry.value > 0));
}

export function isValidDefensiveProfile(profile) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return false;
  const { affinities = [], unbreakableGuard = false } = profile;
  return typeof unbreakableGuard === "boolean" && Array.isArray(affinities)
    && affinities.every(isAffinityRecord) && new Set(affinities.map(({ id }) => id)).size === affinities.length;
}

function isSourceActive(entry, items) {
  if (!entry.sourceItemId) return true;
  const source = items.get(entry.sourceItemId);
  if (source?.type === "armor" || source?.type === "gear") return source.system?.equipped === true;
  if (source?.type !== "manifestation" || source.system?.active !== true) return false;
  if (!source.system.giftId) return true;
  const gift = items.get(source.system.giftId);
  return gift?.type === "gift" && gift.system?.active === true;
}

function filterUniqueChoices(list, allowed) {
  if (!Array.isArray(list)) return [];
  const allowedSet = new Set(allowed);
  return [...new Set(list.filter((entry) => allowedSet.has(entry)))];
}

function readActorItemsList(actor) {
  const items = actor?.items;
  if (!items) return [];
  if (items instanceof Map) return Array.from(items.values());
  if (typeof items.values === "function" && !Array.isArray(items)) return Array.from(items.values());
  return Array.from(items);
}

function getActiveManifestations(actor) {
  const itemsList = readActorItemsList(actor);
  const itemsMap = new Map(itemsList.map((item) => [item.id ?? item._id, item]));
  const active = [];
  for (const item of itemsList) {
    if (item?.type !== "manifestation" || item.system?.active !== true) continue;
    if (item.system.giftId) {
      const gift = itemsMap.get(item.system.giftId);
      if (!gift || gift.type !== "gift" || gift.system?.active !== true) continue;
    }
    active.push(item);
  }
  return active;
}

/**
 * Retorna a única armadura física atualmente ativa do ator (máximo 1 armadura física por vez).
 */
export function getActivePhysicalArmor(actor) {
  for (const item of readActorItemsList(actor)) {
    if (item?.type === "armor" && item.system?.equipped === true && item.system?.isPhysicalArmor !== false) {
      return item;
    }
  }
  return null;
}

/**
 * Lista os equipamentos defensivos ativos (no máximo 1 armadura física + armaduras não-físicas e gears equipados).
 */
export function getActiveDefensiveEquipmentItems(actor) {
  const itemsList = readActorItemsList(actor);
  const activePhysical = getActivePhysicalArmor(actor);
  const active = [];
  const seen = new Set();

  if (activePhysical) {
    const id = activePhysical.id ?? activePhysical._id;
    seen.add(id ?? activePhysical);
    active.push(activePhysical);
  }

  for (const item of itemsList) {
    if (!item || item.system?.equipped !== true) continue;
    if (item.type !== "armor" && item.type !== "gear") continue;
    if (item.type === "armor" && item.system?.isPhysicalArmor !== false) continue;
    const key = item.id ?? item._id ?? item;
    if (seen.has(key)) continue;
    seen.add(key);
    active.push(item);
  }
  return active;
}

/**
 * Planeja atualizações de `system.equipped` respeitando a regra de 1 armadura física equipada por vez.
 */
export function planPhysicalArmorEquipUpdates(actor, targetItemId, nextEquipped, { isPhysicalArmor } = {}) {
  const target = readActorItemsList(actor).find((item) => (item.id ?? item._id) === targetItemId);
  const equip = Boolean(nextEquipped);
  if (!target) return [];
  if (!equip || target.type !== "armor" || (isPhysicalArmor ?? target.system?.isPhysicalArmor) === false) {
    return [{ _id: targetItemId, "system.equipped": equip }];
  }

  const updates = [];
  for (const item of readActorItemsList(actor)) {
    const itemId = item.id ?? item._id;
    if (!itemId || itemId === targetItemId) continue;
    if (item.type === "armor" && item.system?.equipped === true && item.system?.isPhysicalArmor !== false) {
      updates.push({ _id: itemId, "system.equipped": false });
    }
  }
  updates.push({ _id: targetItemId, "system.equipped": true });
  return updates;
}

/**
 * Projeta afinidades defensivas de equipamentos ativos (`armor` e `gear`), preservando
 * explicitamente `origin` e `nature` definidos na fonte (nunca atribui Natureza pela tag).
 */
export function collectEquipmentDefensiveAffinities(actor, { includeInactive = false } = {}) {
  if (!actor) return [];
  const projected = [];
  const items = includeInactive ? readActorItemsList(actor) : getActiveDefensiveEquipmentItems(actor);

  for (const item of items) {
    if (item?.type !== "armor" && item?.type !== "gear") continue;
    const itemId = item.id ?? item._id ?? item.name;
    const rawList = Array.isArray(item.system?.defensiveAffinities) ? item.system.defensiveAffinities : [];
    for (let idx = 0; idx < rawList.length; idx += 1) {
      const raw = rawList[idx];
      if (!raw || typeof raw !== "object") continue;
      const rawId = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `aff-${idx + 1}`;
      const kind = DAMAGE_AFFINITY_KINDS.includes(raw.kind) ? raw.kind : "protection";
      const origin = PROTECTION_ORIGINS.includes(raw.origin) ? raw.origin : "equipment";
      const nature = AFFINITY_NATURES.includes(raw.nature) ? raw.nature : "physical";
      const damageTags = filterUniqueChoices(raw.damageTags, DAMAGE_TAG_CODES);
      const requiresProperties = filterUniqueChoices(raw.requiresProperties, ATTACK_PROPERTIES);
      const exceptProperties = filterUniqueChoices(raw.exceptProperties, ATTACK_PROPERTIES);
      const wholeAttack = kind === "immune" && raw.wholeAttack === true;
      const value = kind === "protection" ? Math.trunc(Number(raw.value ?? 0)) : null;

      const entryId = kind === "immune" && typeof raw.id === "string" && raw.id.trim()
        ? raw.id.trim()
        : `eq:${itemId}:${rawId}`;

      const entry = {
        id: entryId,
        name: String(raw.name ?? "").trim() || item.name || rawId,
        kind,
        origin,
        nature,
        value,
        damageTags,
        requiresProperties,
        exceptProperties,
        wholeAttack,
        sourceItemId: itemId
      };
      if (isAffinityRecord(entry)) {
        projected.push(entry);
      }
    }
  }
  return projected;
}

/**
 * Extrai concessões defensivas privilegiadas de um item (`armor` ou `gear`) para validação fail-closed.
 */
export function getItemDefensiveGrants(itemType, system = {}) {
  if (itemType !== "armor" && itemType !== "gear") return [];
  const grants = [];
  if (system?.unbreakableGuard === true) {
    grants.push("unbreakableGuard");
  }
  const affinities = Array.isArray(system?.defensiveAffinities) ? system.defensiveAffinities : [];
  for (const entry of affinities) {
    if (!entry || typeof entry !== "object") continue;
    grants.push(JSON.stringify({
      id: entry.id ?? "",
      kind: entry.kind ?? "protection",
      origin: entry.origin ?? "equipment",
      nature: entry.nature ?? "physical",
      value: entry.value ?? null,
      damageTags: entry.damageTags ?? [],
      requiresProperties: entry.requiresProperties ?? [],
      exceptProperties: entry.exceptProperties ?? [],
      wholeAttack: Boolean(entry.wholeAttack)
    }));
  }
  return grants;
}

/**
 * Projeta instâncias defensivas de Manifestações ativas (Proteção Comum/Exótica,
 * Imunidade Comum/Exótica e Vulnerabilidade) para o mesmo formato de registro de `affinities`.
 */
export function collectManifestationDefensiveAffinities(actor, { includeInactive = false } = {}) {
  if (!actor) return [];
  const projected = [];
  const items = includeInactive ? readActorItemsList(actor) : getActiveManifestations(actor);

  for (const item of items) {
    if (item?.type !== "manifestation") continue;
    const itemId = item.id ?? item._id ?? item.name;
    const instances = Array.isArray(item.system?.effectInstances) ? item.system.effectInstances : [];
    for (const inst of instances) {
      if (!inst || inst.enabled === false) continue;
      const cfg = inst.config ?? {};
      const origin = PROTECTION_ORIGINS.includes(cfg.origin) ? cfg.origin : "supernatural";
      const nature = AFFINITY_NATURES.includes(cfg.nature) ? cfg.nature : "both";
      const requiresProperties = filterUniqueChoices(cfg.requiresProperties, ATTACK_PROPERTIES);
      const exceptProperties = filterUniqueChoices(cfg.exceptProperties, ATTACK_PROPERTIES);

      let entry = null;
      if (inst.type === "amplifyProtectionCommon" || inst.type === "amplifyProtectionExotic") {
        const allowedTags = inst.type === "amplifyProtectionCommon" ? COMMON_DAMAGE_TAG_CODES : EXOTIC_DAMAGE_TAG_CODES;
        const damageTags = filterUniqueChoices(cfg.damageTags, allowedTags);
        const value = resolveProtectionBonus(cfg);
        if (damageTags.length > 0 && value > 0) {
          entry = {
            id: `man:${itemId}:${inst.id}`,
            name: item.name || inst.id,
            kind: "protection",
            origin,
            nature,
            damageTags,
            value,
            requiresProperties,
            exceptProperties,
            sourceItemId: itemId
          };
        }
      } else if (inst.type === "immunityCommon" || inst.type === "immunityExotic") {
        const allowedTags = inst.type === "immunityCommon" ? COMMON_DAMAGE_TAG_CODES : EXOTIC_DAMAGE_TAG_CODES;
        const damageTags = filterUniqueChoices(cfg.damageTags, allowedTags);
        const wholeAttack = cfg.wholeAttack === true;
        if (damageTags.length > 0 || wholeAttack) {
          const customImmunityId = typeof cfg.immunityId === "string" && cfg.immunityId.trim()
            ? cfg.immunityId.trim()
            : `man:${itemId}:${inst.id}`;
          entry = {
            id: customImmunityId,
            name: item.name || inst.id,
            kind: "immune",
            origin,
            nature,
            damageTags,
            wholeAttack,
            requiresProperties,
            exceptProperties,
            sourceItemId: itemId
          };
        }
      } else if (inst.type === "vulnerability") {
        const damageTags = filterUniqueChoices(cfg.damageTags, DAMAGE_TAG_CODES);
        const kind = ["vulnerable", "severe", "extreme"].includes(cfg.severity) ? cfg.severity : "vulnerable";
        if (damageTags.length > 0) {
          entry = {
            id: `man:${itemId}:${inst.id}`,
            name: item.name || inst.id,
            kind,
            origin: "natural",
            nature,
            damageTags,
            requiresProperties,
            exceptProperties,
            sourceItemId: itemId
          };
        }
      }

      if (entry && isAffinityRecord(entry)) {
        projected.push(entry);
      }
    }
  }

  return projected;
}

export function collectDefensiveAffinities(actor) {
  const entries = actor.system?.defensiveProfile?.affinities ?? [];
  const items = new Map(readActorItemsList(actor).map((item) => [item.id ?? item._id, item]));
  const activePhysical = getActivePhysicalArmor(actor);
  const profileEntries = Array.isArray(entries)
    ? entries.filter((entry) => isAffinityRecord(entry) && isSourceActive(entry, items)
      && (!entry.sourceItemId || items.get(entry.sourceItemId)?.type !== "armor"
        || items.get(entry.sourceItemId).system?.isPhysicalArmor === false
        || items.get(entry.sourceItemId) === activePhysical))
    : [];
  const equipmentEntries = collectEquipmentDefensiveAffinities(actor);
  const manifestationEntries = collectManifestationDefensiveAffinities(actor);

  const seenIds = new Set();
  const combined = [];
  for (const entry of [...profileEntries, ...equipmentEntries, ...manifestationEntries]) {
    if (seenIds.has(entry.id)) continue;
    seenIds.add(entry.id);
    if (actor.flags?.echoes?.disabledProtections?.[entry.id] === true
      && (!entry.sourceItemId || items.get(entry.sourceItemId)?.type === "manifestation")) continue;
    combined.push(entry);
  }
  return combined;
}

/**
 * Verifica se o ator possui Guarda Inquebrável via perfil defensivo, equipamento ativo ou Manifestação ativa.
 */
export function hasUnbreakableGuard(actor) {
  if (!actor) return false;
  if (actor.system?.defensiveProfile?.unbreakableGuard === true) return true;
  if (getActiveDefensiveEquipmentItems(actor).some((item) => item.system?.unbreakableGuard === true)) {
    return true;
  }
  for (const item of getActiveManifestations(actor)) {
    const instances = Array.isArray(item.system?.effectInstances) ? item.system.effectInstances : [];
    if (instances.some((inst) => inst && inst.enabled !== false && inst.type === "unbreakableGuard")) {
      return true;
    }
  }
  return false;
}

const REGENERATION_RANK = Object.freeze({
  custom: 0,
  scene: 1,
  every3Turns: 2,
  perTurn: 3
});

/**
 * Resolve a capacidade efetiva de Regeneração de um ator (prevalece a maior frequência ativa, sem empilhar).
 */
export function resolveActorRegeneration(actor) {
  if (!actor) {
    return { active: false, frequency: null, allowWhileDowned: false, instanceCount: 0, sourceName: "" };
  }
  let bestRank = -1;
  let bestFreq = null;
  let allowWhileDowned = false;
  let instanceCount = 0;
  let sourceName = "";

  for (const item of getActiveManifestations(actor)) {
    const instances = Array.isArray(item.system?.effectInstances) ? item.system.effectInstances : [];
    for (const inst of instances) {
      if (!inst || inst.enabled === false || inst.type !== "regeneration") continue;
      instanceCount += 1;
      const freq = inst.config?.frequency in REGENERATION_RANK ? inst.config.frequency : "scene";
      if (inst.config?.allowWhileDowned === true) allowWhileDowned = true;
      const rank = REGENERATION_RANK[freq];
      if (rank > bestRank) {
        bestRank = rank;
        bestFreq = freq;
        sourceName = item.name || "Regeneração";
      }
    }
  }

  return {
    active: instanceCount > 0,
    frequency: bestFreq,
    allowWhileDowned,
    instanceCount,
    sourceName
  };
}

/**
 * Calcula o efeito determinístico de um pulso de Regeneração (+1 VIT até o máximo).
 * Bloqueado em estado morto ou Downed/0 VIT (salvo `allowWhileDowned: true`).
 * Nunca cura Sequelas nem altera Lucidez.
 */
export function computeRegenerationTick(actor) {
  const regen = resolveActorRegeneration(actor);
  const defaultHp = actor?.type === "npc" ? RULES.npcHpBaseDefault : RULES.hpBaseDefault;
  const hpBefore = Number(actor?.system?.derived?.hp?.value ?? actor?.system?.hp?.value ?? defaultHp);
  const maxHp = Number(actor?.system?.derived?.hp?.max ?? actor?.system?.hp?.max ?? actor?.system?.hp?.base ?? defaultHp);

  if (!regen.active) {
    return { applied: false, reason: "noRegeneration", hpBefore, hpAfter: hpBefore, healed: 0 };
  }

  const isDead = Boolean(actor?.system?.deathSaves?.dead || actor?.system?.status?.dead || actor?.system?.conditions?.dead);
  if (isDead) {
    return { applied: false, reason: "dead", hpBefore, hpAfter: hpBefore, healed: 0 };
  }

  const isDowned = Boolean(actor?.system?.downed?.active || actor?.system?.conditions?.downed || actor?.system?.status?.downed || hpBefore <= 0);
  if (isDowned && !regen.allowWhileDowned) {
    return { applied: false, reason: "downed", hpBefore, hpAfter: hpBefore, healed: 0 };
  }

  if (hpBefore >= maxHp) {
    return { applied: false, reason: "atMaxHp", hpBefore, hpAfter: hpBefore, healed: 0 };
  }

  const hpAfter = Math.min(maxHp, hpBefore + 1);
  return {
    applied: hpAfter > hpBefore,
    reason: null,
    hpBefore,
    hpAfter,
    healed: hpAfter - hpBefore,
    frequency: regen.frequency
  };
}

/** Filtra imunidades antes de comparar os bônus e penalidades incidentes. */
export function resolveDamageAffinities({ entries = [], damageType, attackMode } = {}) {
  const tags = new Set(validChoices(attackMode?.damageTags, DAMAGE_TAG_CODES) ? attackMode.damageTags : []);
  const properties = new Set(validChoices(attackMode?.properties, ATTACK_PROPERTIES) ? attackMode.properties : []);
  const penetration = validChoices(attackMode?.penetrationOrigins, PROTECTION_ORIGINS) ? attackMode.penetrationOrigins : [];
  const bypassedImmunities = Array.isArray(attackMode?.bypassImmunityIds) ? attackMode.bypassImmunityIds : [];
  const remaining = new Set(tags);
  const allowed = entries.filter(isAffinityRecord).filter((entry) => {
    const nature = entry.nature ?? "both";
    return (nature === "both" || nature === damageType)
      && (entry.requiresProperties ?? []).every((property) => properties.has(property))
      && !(entry.exceptProperties ?? []).some((property) => properties.has(property));
  });

  let wholeAttackImmune = false;
  for (const entry of allowed) {
    if (entry.kind !== "immune" || bypassedImmunities.includes(entry.id)) continue;
    if (entry.wholeAttack === true && (!entry.damageTags.length || entry.damageTags.some((tag) => tags.has(tag)))) {
      wholeAttackImmune = true;
      remaining.clear();
      break;
    }
    for (const tag of entry.damageTags) remaining.delete(tag);
  }
  const immune = wholeAttackImmune || (tags.size > 0 && remaining.size === 0);
  let protection = 0;
  let vulnerability = 0;
  let extreme = false;
  if (!immune) {
    for (const entry of allowed) {
      if (!entry.damageTags.some((tag) => remaining.has(tag))) continue;
      if (entry.kind === "protection" && !penetration.includes(entry.origin ?? "natural")) {
        protection = Math.max(protection, entry.value);
      }
      const value = AFFINITY_PLAYTEST.vulnerability[entry.kind] ?? 0;
      vulnerability = Math.max(vulnerability, value);
      extreme ||= entry.kind === "extreme";
    }
  }
  return { immune, remainingDamageTags: remaining, protection, vulnerability, extreme };
}

/**
 * Gera feedback qualitativo de afinidades para o chat (B8 §13) sem expor valores numéricos secretos.
 * Se Proteção e Vulnerabilidade se anulam (`protectionDelta === vulnerabilityDelta`), evita mensagens contraditórias.
 */
export function resolveAffinityQualitativeFeedback({
  immune = false,
  protectionDelta = 0,
  vulnerabilityDelta = 0,
  unbreakableGuardTriggered = false,
  suppressed = false
} = {}) {
  if (suppressed) return [];
  const cues = [];
  if (immune) {
    cues.push({ id: "immune", key: "ECHOES.Combat.qualitativeFeedback.immune" });
  } else {
    const prot = Number(protectionDelta) || 0;
    const vuln = Number(vulnerabilityDelta) || 0;
    if (prot > vuln) {
      cues.push({ id: "protection", key: "ECHOES.Combat.qualitativeFeedback.protection" });
    } else if (vuln > prot) {
      cues.push({ id: "vulnerability", key: "ECHOES.Combat.qualitativeFeedback.vulnerability" });
    }
  }
  if (unbreakableGuardTriggered) {
    cues.push({ id: "unbreakableGuard", key: "ECHOES.Combat.qualitativeFeedback.unbreakableGuard" });
  }
  return cues;
}
