import {
  AFFINITY_NATURES,
  AFFINITY_PLAYTEST,
  ATTACK_PROPERTIES,
  DAMAGE_AFFINITY_KINDS,
  DAMAGE_TAG_CODES,
  DAMAGE_TYPES,
  INJURY_ZONES,
  PROTECTION_ORIGINS,
  normalizeManifestationDuration
} from "../constants.mjs";
import {
  collectDefensiveAffinities,
  collectEquipmentDefensiveAffinities,
  collectManifestationDefensiveAffinities,
  hasUnbreakableGuard,
  isPlayerToggleProtection,
  isProtectionToggleId,
  planPhysicalArmorEquipUpdates,
  isValidDefensiveProfile
} from "../services/affinities.mjs";
import { resolveTargetThresholds } from "../services/combat.mjs";
import { classifyManifestationActivation } from "../services/gifts.mjs";
import { DAMAGE_TYPE_BY_CODE } from "./lucide-icons.mjs";

const BODY_REGIONS = {
  head: "M48 6a10 12 0 1 0 0 24a10 12 0 1 0 0-24",
  torso: "M33 33h30l-3 43H36z",
  rightArm: "M30 33l-9 6-7 41 10 2 8-37z",
  leftArm: "M66 33l9 6 7 41-10 2-8-37z",
  rightLeg: "M36 79h11l-1 52H33z",
  leftLeg: "M49 79h11l3 52H50z"
};

function isNaturalProtection(entry) {
  return entry?.kind === "protection" && (!entry.origin || entry.origin === "natural") && !entry.sourceItemId;
}

export function prepareHealthPanel(actor) {
  if (actor.limited) return null;
  const label = (key) => game.i18n.localize(key);
  const injuries = (actor.system.sequelas ?? []).filter(Boolean).map((sequela) => ({
    id: sequela.id,
    description: sequela.description,
    kindLabel: label(`ECHOES.DamageTypes.${sequela.kind === "mental" ? "mental" : "physical"}`),
    active: sequela.active !== false,
    zone: INJURY_ZONES.includes(sequela.zone) ? sequela.zone : "unlocated"
  }));
  const regions = INJURY_ZONES.map((id) => ({
    id,
    label: label(`ECHOES.Health.zones.${id}`),
    count: injuries.filter((injury) => injury.zone === id).length
  }));
  const active = collectDefensiveAffinities(actor);
  const rawProfile = Array.isArray(actor.system.defensiveProfile?.affinities) ? actor.system.defensiveProfile.affinities : [];
  const equipAffinities = collectEquipmentDefensiveAffinities(actor);
  const seenPanelIds = new Set();
  const combinedPanelEntries = [];
  for (const entry of [...rawProfile, ...equipAffinities]) {
    if (!entry || seenPanelIds.has(entry.id)) continue;
    seenPanelIds.add(entry.id);
    combinedPanelEntries.push(entry);
  }
  const entries = combinedPanelEntries.map((entry) => {
    const source = actor.items?.get?.(entry.sourceItemId);
    return {
      id: entry.id,
      sourceId: source?.id,
      editableNatural: isNaturalProtection(entry),
      name: entry.name || entry.id,
      source: source?.name ?? "",
      active: active.some((candidate) => candidate.id === entry.id),
      kind: label(`ECHOES.Health.affinityKinds.${entry.kind}`),
      origin: label(`ECHOES.Health.origins.${entry.origin ?? "natural"}`),
      nature: label(`ECHOES.Health.natures.${entry.nature ?? "both"}`),
      bonus: entry.kind === "protection" ? entry.value : null,
      tags: (entry.damageTags ?? []).join(", "),
      requires: (entry.requiresProperties ?? []).map((id) => label(`ECHOES.AttackModes.properties.${id}`)).join(", "),
      except: (entry.exceptProperties ?? []).map((id) => label(`ECHOES.AttackModes.properties.${id}`)).join(", ")
    };
  });
  const columns = DAMAGE_TYPES.map((nature) => {
    const options = { damageType: nature, armorApplicable: false, useAffinityRules: true };
    const base = resolveTargetThresholds(actor, options);
    const applicable = active.filter((entry) => entry.nature == null || entry.nature === "both" || entry.nature === nature);
    const exceptions = DAMAGE_TAG_CODES.flatMap((tag) => {
      const records = applicable.filter((entry) => entry.damageTags.includes(tag) || (entry.wholeAttack && !entry.damageTags.length));
      if (!records.length) return [];
      const result = resolveTargetThresholds(actor, { ...options, attackMode: { damageTags: [tag] } });
      const isConditional = (entry) => entry.requiresProperties?.length || entry.exceptProperties?.length;
      const immunities = records.filter((entry) => entry.kind === "immune");
      const state = result.immune && immunities.some((entry) => !isConditional(entry)) ? "Ø"
        : immunities.length ? "Ø*" : result.extreme ? "!" : "";
      const sources = entries.filter((entry) => records.some((record) => record.id === entry.id)).map((entry) =>
        [entry.name, entry.kind, entry.origin, entry.source, entry.requires, entry.except].filter(Boolean).join(" · ")
      );
      return [{
        tag,
        label: label(`ECHOES.AttackModes.tags.${tag}`),
        lr: result.lr,
        debilitating: result.debilitating,
        state,
        tone: result.lr > base.lr ? "is-good" : result.lr < base.lr ? "is-alert" : "",
        conditional: records.some(isConditional),
        sources: sources.join(" / ")
      }];
    });
    return { label: label(`ECHOES.Health.natures.${nature}`), lr: base.lr, exceptions };
  });

  return {
    regions,
    body: actor.type === "character" || actor.system.npc?.humanoid === true ? regions.filter(({ id }) => BODY_REGIONS[id]).map((region) => ({
      ...region,
      path: BODY_REGIONS[region.id],
      injured: injuries.some((injury) => injury.zone === region.id && injury.active)
    })) : [],
    injuries,
    entries,
    columns,
    scars: actor.system.permanentScars ?? "",
    unbreakableGuard: hasUnbreakableGuard(actor)
  };
}

export function filterHealthRegion(event, target) {
  event.preventDefault();
  const panel = target.closest("[data-health-panel]");
  if (!panel) return;
  const region = target.dataset.healthRegion;
  for (const control of panel.querySelectorAll("[data-health-region]")) {
    control.setAttribute("aria-pressed", String(control.dataset.healthRegion === region));
  }
  for (const row of panel.querySelectorAll("[data-health-entry]")) {
    row.hidden = Boolean(region) && row.dataset.healthEntry !== region;
  }
}

export function getSelectedHealthRegion(target) {
  const selected = target?.closest("[data-health-panel]")?.querySelector('[data-health-region][aria-pressed="true"]');
  const zone = selected?.dataset.healthRegion;
  return INJURY_ZONES.includes(zone) ? zone : "unlocated";
}

export function toggleUnbreakableGuard() {
  const actor = this.document;
  if (!game.user.isGM || !this.isEditable || actor.limited) return;
  const enabled = actor.system.defensiveProfile?.unbreakableGuard === true;
  return actor.update({ "system.defensiveProfile.unbreakableGuard": !enabled });
}

export async function editNaturalProtection(event, target) {
  const actor = this.document;
  if (!game.user.isGM || !this.isEditable || actor.limited) return;
  const id = target.dataset.affinityId;
  const entry = actor.system.defensiveProfile?.affinities?.find((affinity) => affinity.id === id);
  if (!isNaturalProtection(entry)) return;

  const initial = JSON.stringify(entry);
  const label = (key) => game.i18n.localize(key);
  const { escapeHTML } = foundry.utils;
  const options = (ids, getLabel, selected) => ids.map((choice) =>
    `<option value="${choice}" ${selected?.includes(choice) ? "selected" : ""}>${escapeHTML(getLabel(choice))}</option>`
  ).join("");
  const tagOptions = options(DAMAGE_TAG_CODES, (tag) => label(`ECHOES.AttackModes.tags.${tag}`), entry.damageTags);
  const natureOptions = options(AFFINITY_NATURES, (nature) => label(`ECHOES.Health.natures.${nature}`), [entry.nature ?? "both"]);
  const propertyLabel = (property) => label(`ECHOES.AttackModes.properties.${property}`);
  const edits = await foundry.applications.api.DialogV2.prompt({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: label("ECHOES.Health.editNaturalProtection") },
    content: `<div class="echoes-form-grid echoes-cols-2">
      <label class="echoes-field">${label("ECHOES.Common.name")}<input name="name" value="${escapeHTML(entry.name ?? "")}"></label>
      <label class="echoes-field">${label("ECHOES.V2.lrShort")}<input type="number" name="value" value="${entry.value}" min="1" step="1" required></label>
      <label class="echoes-field">${label("ECHOES.Health.coverage")}<select name="damageTags" multiple required>${tagOptions}</select></label>
      <label class="echoes-field">${label("ECHOES.Health.nature")}<select name="nature">${natureOptions}</select></label>
      <label class="echoes-field">${label("ECHOES.Health.requires")}<select name="requiresProperties" multiple>${options(ATTACK_PROPERTIES, propertyLabel, entry.requiresProperties)}</select></label>
      <label class="echoes-field">${label("ECHOES.Health.except")}<select name="exceptProperties" multiple>${options(ATTACK_PROPERTIES, propertyLabel, entry.exceptProperties)}</select></label>
    </div>`,
    rejectClose: false,
    ok: {
      label: label("ECHOES.Common.save"),
      callback: (event, button, dialog) => {
        const form = button.form ?? dialog.form;
        if (!form?.checkValidity()) return null;
        const data = new FormData(form);
        return {
          name: String(data.get("name")).trim(),
          value: Number(data.get("value")),
          nature: data.get("nature"),
          damageTags: data.getAll("damageTags"),
          requiresProperties: data.getAll("requiresProperties"),
          exceptProperties: data.getAll("exceptProperties")
        };
      }
    }
  });

  if (!edits || !game.user.isGM || !this.isEditable || actor.limited) return;
  const profile = actor.system.defensiveProfile;
  const entries = profile?.affinities ?? [];
  if (JSON.stringify(entries.find((affinity) => affinity.id === id)) !== initial) {
    ui.notifications.warn(label("ECHOES.Health.stateChanged"));
    return;
  }
  const affinities = entries.map((affinity) => affinity.id === id ? { ...affinity, ...edits } : affinity);
  if (isValidDefensiveProfile({ ...profile, affinities })) {
    return actor.update({ "system.defensiveProfile.affinities": affinities });
  }
}

function getI18nLabel(key, fallback = key) {
  return game?.i18n?.has?.(key) ? game.i18n.localize(key) : fallback;
}

function formatLegacyArmorIntensity(source) {
  const phy = Math.max(0, Math.trunc(Number(source?.system?.physicalThresholdBonus ?? 0) || 0));
  const men = Math.max(0, Math.trunc(Number(source?.system?.mentalThresholdBonus ?? 0) || 0));
  const lr = getI18nLabel("ECHOES.V2.lrShort", "LR");
  if (phy > 0 && men > 0) return `+${phy}/+${men} ${lr}`;
  if (phy > 0) return `+${phy} ${lr}`;
  if (men > 0) return `+${men} ${lr}`;
  return "";
}

function formatAffinityIntensity(entry) {
  if (entry.kind === "protection") return `+${entry.value} ${getI18nLabel("ECHOES.V2.lrShort", "LR")}`;
  if (entry.kind === "vulnerable") return `−${AFFINITY_PLAYTEST.vulnerability.vulnerable} ${getI18nLabel("ECHOES.V2.lrShort", "LR")} (${getI18nLabel("ECHOES.Health.affinityKinds.vulnerable", "Vulnerável")})`;
  if (entry.kind === "severe") return `−${AFFINITY_PLAYTEST.vulnerability.severe} ${getI18nLabel("ECHOES.V2.lrShort", "LR")} (${getI18nLabel("ECHOES.Health.affinityKinds.severe", "Severa")})`;
  if (entry.kind === "extreme") return `−${AFFINITY_PLAYTEST.vulnerability.extreme} ${getI18nLabel("ECHOES.V2.lrShort", "LR")} · ×2 (${getI18nLabel("ECHOES.Health.affinityKinds.extreme", "Extrema")})`;
  if (entry.kind === "immune") return getI18nLabel("ECHOES.Health.affinityKinds.immune", "Imunidade");
  return "";
}

/**
 * Constrói as pílulas de sub-limiar de LR por natureza (Física / Mental) para o cabeçalho v3.1.
 * Reutiliza `collectDefensiveAffinities` e `resolveTargetThresholds` sem duplicar regras mecânicas.
 */
export function buildLrSubthresholdPills(actor) {
  if (!actor || actor.limited) return { physical: [], mental: [], hasAny: false };
  const active = collectDefensiveAffinities(actor);

  const buildForNature = (nature) => {
    const options = { damageType: nature, armorApplicable: false, useAffinityRules: true };
    const base = resolveTargetThresholds(actor, options);
    const applicable = active.filter((entry) => (entry.nature ?? "both") === "both" || entry.nature === nature);
    const pills = [];

    for (const code of DAMAGE_TAG_CODES) {
      const records = applicable.filter(
        (entry) => (entry.damageTags ?? []).includes(code) || (entry.wholeAttack === true && !(entry.damageTags ?? []).length)
      );
      if (!records.length) continue;

      const result = resolveTargetThresholds(actor, { ...options, attackMode: { damageTags: [code] } });
      const isConditional = (entry) => Boolean(entry.requiresProperties?.length || entry.exceptProperties?.length);
      const immunities = records.filter((entry) => entry.kind === "immune");
      const unconditionalImmune = result.immune && immunities.some((entry) => !isConditional(entry));
      const anyImmune = immunities.length > 0;

      if (!anyImmune && !result.extreme && result.lr === base.lr) continue;

      const visual = DAMAGE_TYPE_BY_CODE[code] ?? { icon: "shield", color: "#C4C8D0" };
      const tagLabel = getI18nLabel(`ECHOES.AttackModes.tags.${code}`, code);
      const sources = [...new Set(records.map((r) => r.name || r.id).filter(Boolean))].join(", ");
      const delta = result.lr - base.lr;
      const signedDelta = delta >= 0 ? `+${delta}` : `${delta}`;

      let display = `${result.lr}${result.extreme ? "×2" : ""}`;
      let compactDisplay = display;
      if (unconditionalImmune) {
        display = getI18nLabel("ECHOES.V31.immunePill", "Imune");
        compactDisplay = "Ø";
      } else if (anyImmune) {
        display = `${getI18nLabel("ECHOES.V31.immunePill", "Imune")}*`;
        compactDisplay = "Ø*";
      }

      const tooltipParts = [`${tagLabel} (${code})`];
      if (anyImmune) {
        tooltipParts.push(unconditionalImmune ? getI18nLabel("ECHOES.Health.affinityKinds.immune", "Imunidade") : getI18nLabel("ECHOES.Health.conditional", "Condicional"));
      } else {
        tooltipParts.push(`${getI18nLabel("ECHOES.V2.lrShort", "LR")} ${result.lr}${result.extreme ? " (×2)" : ""}`);
        tooltipParts.push(`Base ${base.lr} (${signedDelta})`);
      }
      if (sources) tooltipParts.push(sources);

      pills.push({
        code,
        label: tagLabel,
        icon: visual.icon,
        color: visual.color,
        isImmune: anyImmune,
        isExtreme: Boolean(result.extreme),
        conditional: records.some(isConditional),
        display,
        compactDisplay,
        tooltip: tooltipParts.join(" · ")
      });
    }
    return pills;
  };

  const physical = buildForNature("physical");
  const mental = buildForNature("mental");
  return { physical, mental, hasAny: physical.length > 0 || mental.length > 0 };
}

/**
 * Prepara os dados da aba "Proteções" da ficha de PC (v3.1).
 */
export function prepareProtectionsTabData(actor, { isGM = false, isEditable = false, affinityForm = null } = {}) {
  if (!actor || actor.limited) return null;
  const activeIds = new Set(collectDefensiveAffinities(actor).map((e) => e.id));
  const isCharacter = actor.type === "character";
  const rawProfileEntries = Array.isArray(actor.system?.defensiveProfile?.affinities)
    ? actor.system.defensiveProfile.affinities.filter((entry) =>
      entry && (!entry.sourceItemId || actor.items?.get?.(entry.sourceItemId)))
    : [];
  const includeInactive = isEditable;
  const equipEntries = collectEquipmentDefensiveAffinities(actor, { includeInactive });
  const manEntries = collectManifestationDefensiveAffinities(actor, { includeInactive });
  const sourceEntries = [...equipEntries, ...manEntries];
  const seenRowIds = new Set();
  const rawEntries = [];
  for (const entry of [...rawProfileEntries, ...sourceEntries]) {
    if (!entry || seenRowIds.has(entry.id)) continue;
    seenRowIds.add(entry.id);
    rawEntries.push(entry);
  }
  const armorsWithProtection = new Set(rawEntries.filter((entry) => entry.kind === "protection").map((entry) => entry.sourceItemId));
  for (const armor of actor.items?.values?.() ?? actor.items ?? []) {
    if (armor.type !== "armor" || armorsWithProtection.has(armor.id)) continue;
    if (!isEditable && armor.system?.equipped !== true) continue;
    rawEntries.push({ id: `armor:${armor.id}`, kind: "protection", sourceItemId: armor.id,
      name: armor.name, origin: "equipment", legacyArmor: true });
  }

  const rows = rawEntries.map((entry) => {
    const source = entry.sourceItemId ? actor.items?.get?.(entry.sourceItemId) : null;
    const sourceType = source?.type === "armor" || source?.type === "gear"
      ? "equip"
      : source?.type === "manifestation"
        ? "man"
        : "manual";
    const isManual = !entry.sourceItemId;
    const active = entry.legacyArmor ? source?.system?.equipped === true : activeIds.has(entry.id);
    const disabled = actor.flags?.echoes?.disabledProtections?.[entry.id] === true;
    let toggleField = "";
    let toggleBlockedReason = "";
    let canToggleFlag = false;
    if (isEditable) {
      if (source?.isOwner === true && sourceType === "equip") {
        toggleField = "equipped";
      } else if (source?.isOwner === true && sourceType === "man") {
        const activation = classifyManifestationActivation(source.system);
        const duration = source.system.dimensions?.duration || source.system.duration;
        const parent = source.system.giftId ? actor.items.get(source.system.giftId) : null;
        if (disabled || activation.category !== "passive" || activation.isAutomatic || Number(source.system.usesPerScene) > 0
          || (duration && normalizeManifestationDuration(duration) !== "permanent")) {
          toggleBlockedReason = "ECHOES.V31.protectionUseSource";
        } else if (source.system.giftId && (parent?.type !== "gift" || parent.system?.active !== true)) {
          toggleBlockedReason = "ECHOES.PhaseE.errors.parentGiftInactive";
        } else {
          toggleField = "active";
        }
      }
      canToggleFlag = isProtectionToggleId(entry.id) && (
        (isManual && (isGM || (isCharacter && isPlayerToggleProtection(entry))))
        || (isGM && sourceType === "man" && !toggleField && (active || disabled))
      );
    }
    const origin = entry.origin ?? "natural";
    const nature = entry.nature ?? "both";
    const damageTagBadges = (entry.damageTags ?? []).map((code) => {
      const visual = DAMAGE_TYPE_BY_CODE[code] ?? { icon: "shield", color: "#C4C8D0" };
      return {
        code,
        label: getI18nLabel(`ECHOES.AttackModes.tags.${code}`, code),
        color: visual.color,
        icon: visual.icon
      };
    });

    return {
      id: entry.id,
      name: entry.name || entry.id,
      kind: entry.kind,
      intensityLabel: entry.legacyArmor ? formatLegacyArmorIntensity(source) : formatAffinityIntensity(entry),
      intensityBadgeClass: entry.kind === "protection" ? "is-good" : entry.kind === "immune" ? "is-accent" : "is-alert",
      origin,
      originLabel: getI18nLabel(`ECHOES.Health.origins.${origin}`, origin),
      nature,
      natureLabel: getI18nLabel(`ECHOES.Health.natures.${nature}`, nature),
      sourceType,
      sourceId: source?.id ?? "",
      sourceName: source?.name ?? getI18nLabel("ECHOES.V31.sourceGm", "GM"),
      active,
      canToggle: Boolean(toggleField || canToggleFlag),
      toggleField,
      toggleActive: toggleField ? source.system[toggleField] === true : !disabled,
      toggleBlockedReason,
      isManual,
      canEditManual: Boolean(isGM && isEditable && isManual),
      canOpenSource: Boolean(isEditable && source?.id),
      damageTagBadges,
      requiresText: (entry.requiresProperties ?? []).map((id) => getI18nLabel(`ECHOES.AttackModes.properties.${id}`, id)).join(", "),
      exceptText: (entry.exceptProperties ?? []).map((id) => getI18nLabel(`ECHOES.AttackModes.properties.${id}`, id)).join(", ")
    };
  });

  const formState = affinityForm ?? {
    open: false,
    editingId: null,
    name: "",
    kind: "protection",
    value: 2,
    nature: "physical",
    origin: "natural",
    damageTags: ["BA"]
  };
  const selectedTags = new Set(Array.isArray(formState.damageTags) ? formState.damageTags : []);

  return {
    protections: rows.filter((r) => r.kind === "protection"),
    vulnerabilities: rows.filter((r) => ["vulnerable", "severe", "extreme"].includes(r.kind)),
    immunities: rows.filter((r) => r.kind === "immune"),
    form: {
      ...formState,
      isOpen: Boolean(formState.open || formState.editingId),
      isEditing: Boolean(formState.editingId),
      isProtection: formState.kind === "protection"
    },
    damageTagOptions: DAMAGE_TAG_CODES.map((code) => {
      const visual = DAMAGE_TYPE_BY_CODE[code] ?? { icon: "shield", color: "#C4C8D0" };
      return {
        code,
        label: getI18nLabel(`ECHOES.AttackModes.tags.${code}`, code),
        color: visual.color,
        icon: visual.icon,
        selected: selectedTags.has(code)
      };
    }),
    kindOptions: DAMAGE_AFFINITY_KINDS.map((id) => ({
      id,
      label: getI18nLabel(`ECHOES.Health.affinityKinds.${id}`, id),
      selected: formState.kind === id
    })),
    natureOptions: AFFINITY_NATURES.map((id) => ({
      id,
      label: getI18nLabel(`ECHOES.Health.natures.${id}`, id),
      selected: formState.nature === id
    })),
    originOptions: PROTECTION_ORIGINS.map((id) => ({
      id,
      label: getI18nLabel(`ECHOES.Health.origins.${id}`, id),
      selected: formState.origin === id
    }))
  };
}

export async function confirmArmorSwap() {
  return foundry.applications.api.DialogV2.confirm({
    classes: ["echoes-sheet", "echoes-dialog"],
    window: { title: game.i18n.localize("ECHOES.Equipment.armorSwapTitle") },
    content: `<p>${game.i18n.localize("ECHOES.Equipment.armorSwapConfirm")}</p>`,
    rejectClose: false
  });
}

export async function setInventoryArmorEquipped(actor, armor, equipped) {
  let updates = planPhysicalArmorEquipUpdates(actor, armor.id, equipped);
  if (updates.length > 1) {
    if (!await confirmArmorSwap()) return null;
    updates = planPhysicalArmorEquipUpdates(actor, armor.id, equipped);
  }
  if (updates.length > 1) return actor.updateEmbeddedDocuments("Item", updates);
  if (updates.length) return actor.items.get(armor.id)?.update({ "system.equipped": equipped });
}

export async function toggleProtection(_event, target) {
  const actor = this.document;
  if (!this.isEditable || !actor.isOwner || actor.limited || target.disabled) return;
  const data = prepareProtectionsTabData(actor, { isGM: game.user?.isGM === true, isEditable: true });
  const row = [...data.protections, ...data.vulnerabilities, ...data.immunities]
    .find((entry) => entry.id === target.dataset.affinityId);
  const nextActive = target.getAttribute("aria-pressed") === "false";
  if (!row?.canToggle || row.toggleActive === nextActive) return;

  target.disabled = true;
  try {
    if (!row.toggleField) return await actor.update({ [`flags.echoes.disabledProtections.${row.id}`]: !nextActive });
    const item = actor.items.get(row.sourceId);
    if (!item?.isOwner) return;
    if (item.type === "armor") return await setInventoryArmorEquipped(actor, item, nextActive);
    return await item.update({ [`system.${row.toggleField}`]: nextActive });
  } finally {
    target.disabled = false;
  }
}

/**
 * Cria ou atualiza uma afinidade manual na ficha do ator (somente GM, fail-closed).
 */
export async function saveManualAffinity(actor, formData = {}) {
  if (!actor || !game?.user?.isGM || actor.limited) return null;
  const profile = actor.system?.defensiveProfile ?? { unbreakableGuard: false, affinities: [] };
  const current = Array.isArray(profile.affinities) ? profile.affinities : [];
  const editingId = typeof formData.editingId === "string" && formData.editingId.trim() ? formData.editingId.trim() : null;
  const kind = DAMAGE_AFFINITY_KINDS.includes(formData.kind) ? formData.kind : "protection";
  const nature = AFFINITY_NATURES.includes(formData.nature) ? formData.nature : "both";
  const origin = PROTECTION_ORIGINS.includes(formData.origin) ? formData.origin : "natural";
  const damageTags = Array.isArray(formData.damageTags)
    ? formData.damageTags.filter((code) => DAMAGE_TAG_CODES.includes(code))
    : [];
  const rawName = String(formData.name ?? "").trim();
  const parsedValue = Math.max(1, Math.trunc(Number(formData.value) || 1));

  if (!damageTags.length && kind !== "immune") return null;

  const entry = {
    id: editingId ?? `manual-${foundry.utils.randomID()}`,
    name: rawName || getI18nLabel(`ECHOES.Health.affinityKinds.${kind}`, kind),
    kind,
    origin,
    nature,
    value: kind === "protection" ? parsedValue : null,
    damageTags,
    requiresProperties: [],
    exceptProperties: [],
    wholeAttack: kind === "immune" && damageTags.length === 0,
    playerToggle: actor.type === "character" && kind === "protection" && formData.playerToggle === true,
    sourceItemId: ""
  };

  let nextAffinities;
  if (editingId) {
    const existing = current.find((a) => a.id === editingId);
    if (!existing || existing.sourceItemId) return null;
    nextAffinities = current.map((a) => (a.id === editingId ? { ...existing, ...entry } : a));
  } else {
    nextAffinities = [...current, entry];
  }

  if (!isValidDefensiveProfile({ ...profile, affinities: nextAffinities })) return null;
  return actor.update({ "system.defensiveProfile.affinities": nextAffinities });
}

/**
 * Remove uma afinidade manual da ficha do ator (somente GM, fail-closed).
 */
export async function deleteManualAffinity(actor, affinityId) {
  if (!actor || !game?.user?.isGM || actor.limited || !affinityId) return null;
  const profile = actor.system?.defensiveProfile ?? { unbreakableGuard: false, affinities: [] };
  const current = Array.isArray(profile.affinities) ? profile.affinities : [];
  const target = current.find((a) => a.id === affinityId);
  if (!target || target.sourceItemId) return null;

  const nextAffinities = current.filter((a) => a.id !== affinityId);
  if (!isValidDefensiveProfile({ ...profile, affinities: nextAffinities })) return null;
  return actor.update({ "system.defensiveProfile.affinities": nextAffinities });
}
