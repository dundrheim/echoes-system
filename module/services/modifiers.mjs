import { CONSEQUENCE_SLOTS, RULES, SEQUELA_AFFECTED_ATTRIBUTES } from "../constants.mjs";
import { resolveEffectIntensityBonus } from "./effects-catalog.mjs";

/**
 * Serviços puros para coleta e resolução de modificadores rastreáveis (v0.3.0).
 * Sem dependência de globais do Foundry para testes unitários isolados.
 *
 * Regras de composição (SPEC v0.3.0 seção 14.3):
 * - Efeitos só atuam quando o Dom pai e a Manifestação estão ativos.
 * - Benefícios da mesma categoria/natureza não se acumulam: aplica-se apenas o maior.
 * - Quando `effectInstances` está presente (ou schemaVersion >= 2), NUNCA aplica o caminho legado
 *   `effectType` simultaneamente para impedir duplicação de bônus.
 * - Efeitos condicionais (`amplifyTest`) sem escopo explícito (atributo ou skill) NÃO concedem
 *   bônus global automático (`scope: all`).
 */

const LEGACY_TO_CANONICAL_REQUEST = Object.freeze({
  testBonus: "testBonus",
  attackBonus: "attackBonus",
  damageBonus: "damageBonus",
  defensePhysicalBonus: "defensePhysicalBonus",
  defenseMentalBonus: "defenseMentalBonus",
  thresholdPhysicalBonus: "thresholdPhysicalBonus",
  thresholdMentalBonus: "thresholdMentalBonus",
  initiativeBonus: "initiativeBonus",
  mobilityBonus: "mobilityBonus",
  maxHpBonus: "maxHpBonus",
  effectiveAttribute: "effectiveAttribute",
  // Aliases v0.3 / v1.0
  amplifyTest: "testBonus",
  amplifyDamage: "damageBonus",
  amplifyDefensePhysical: "defensePhysicalBonus",
  amplifyDefenseMental: "defenseMentalBonus",
  strengthenThresholdsPhysical: "thresholdPhysicalBonus",
  strengthenThresholdsMental: "thresholdMentalBonus",
  amplifyInitiative: "initiativeBonus",
  enhancedMobility: "mobilityBonus",
  increaseMaxHP: "maxHpBonus"
});

function normalizeRequestedEffectTypes(effectTypes = []) {
  const set = new Set();
  for (const t of effectTypes) {
    set.add(t);
    if (LEGACY_TO_CANONICAL_REQUEST[t]) {
      set.add(LEGACY_TO_CANONICAL_REQUEST[t]);
    }
  }
  return set;
}

/**
 * Coleta modificadores ativos de Manifestações (suportando instâncias v0.3 e legado v0.1/v0.2 sem duplicação).
 */
export function collectActiveManifestationModifiers(
  items = [],
  {
    effectTypes = ["testBonus", "effectiveAttribute"],
    attributeId = null,
    skillId = null,
    damageType = null,
    weaponCategory = null
  } = {}
) {
  const giftMap = new Map();
  for (const item of items) {
    if (item?.type === "gift") {
      giftMap.set(item.id ?? item._id, item);
    }
  }

  const allowedTypes = normalizeRequestedEffectTypes(effectTypes);
  const modifiers = [];

  for (const item of items) {
    if (item?.type !== "manifestation") continue;
    const sys = item.system ?? {};
    if (!sys.active) continue;

    // Se vinculada a um Dom pai, o Dom pai precisa estar ativo
    let giftName = "";
    if (sys.giftId) {
      const parentGift = giftMap.get(sys.giftId);
      if (parentGift) {
        if (!parentGift.system?.active) continue;
        giftName = parentGift.name ?? "";
      }
    }

    const instances = Array.isArray(sys.effectInstances) ? sys.effectInstances : [];
    const useInstancesPath = instances.length > 0 || Number(sys.schemaVersion ?? 1) >= 2;

    if (useInstancesPath) {
      for (const inst of instances) {
        if (!inst || inst.enabled === false) continue;
        const cfg = inst.config ?? {};
        const bonus = inst.type === "enhancedMobility"
          ? Math.max(0, Math.trunc(Number(cfg.rangeBands) || 0))
          : resolveEffectIntensityBonus(cfg);
        if (bonus === 0) continue;

        const baseLabel = sys.label || item.name || "Manifestação";
        const sourceId = `${item.id ?? item._id ?? item.name}:${inst.id}`;

        if (inst.type === "amplifyDefense") {
          const defKind = cfg.defense === "mental" ? "defenseMentalBonus" : "defensePhysicalBonus";
          if (!allowedTypes.has(defKind)) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: defKind,
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "strengthenThresholds") {
          const thrKind = cfg.thresholdKind === "mental" ? "thresholdMentalBonus" : "thresholdPhysicalBonus";
          if (!allowedTypes.has(thrKind)) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: thrKind,
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "amplifyInitiative") {
          if (!allowedTypes.has("initiativeBonus")) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: "initiativeBonus",
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "increaseMaxHP") {
          if (!allowedTypes.has("maxHpBonus")) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: "maxHpBonus",
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "amplifyDamage") {
          if (!allowedTypes.has("damageBonus")) continue;
          if (cfg.damageType && damageType && cfg.damageType !== damageType) continue;
          if (cfg.weaponCategory && weaponCategory && cfg.weaponCategory !== weaponCategory) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: "damageBonus",
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "amplifyTest") {
          const acceptsTest = allowedTypes.has("testBonus") || allowedTypes.has("attackBonus");
          if (!acceptsTest) continue;
          // Regra 14.3: sem escopo configurado (nem atributo nem skill), não aplica bônus global irrestrito
          if (!cfg.attributeId && !cfg.skillId) continue;
          if (cfg.attributeId && cfg.attributeId !== attributeId) continue;
          if (cfg.skillId && cfg.skillId !== skillId) continue;

          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: allowedTypes.has("attackBonus") && !allowedTypes.has("testBonus") ? "attackBonus" : "testBonus",
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "effectiveAttribute") {
          // Atributo Efetivo atua somente como bônus contextual em testes do atributo delimitado
          // (NUNCA em Defesa, Limiares ou Dano automaticamente — SPEC v0.3 seção 1.3 e 14.3)
          if (!allowedTypes.has("effectiveAttribute")) continue;
          if (!cfg.attributeId || cfg.attributeId !== attributeId) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bonus,
            effectType: "effectiveAttribute",
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
          continue;
        }

        if (inst.type === "enhancedMobility") {
          if (!allowedTypes.has("mobilityBonus")) continue;
          const bands = Math.max(0, Math.trunc(Number(cfg.rangeBands) || 0));
          if (bands === 0) continue;
          modifiers.push({
            sourceId,
            label: baseLabel,
            value: bands,
            effectType: "mobilityBonus",
            giftId: sys.giftId ?? "",
            giftName,
            gmAllowStack: Boolean(cfg.gmAllowStack)
          });
        }
      }
      continue;
    }

    // Caminho legado (v0.1/v0.2 pré-migração apenas; nunca executado junto com effectInstances)
    if (!allowedTypes.has(sys.effectType)) continue;

    if (sys.attributeScope && attributeId && sys.attributeScope !== attributeId) {
      continue;
    }
    if (sys.attributeScope && !attributeId) {
      continue;
    }

    const skillScope = Array.isArray(sys.skillScope) ? sys.skillScope : [];
    if (skillScope.length > 0 && (!skillId || !skillScope.includes(skillId))) {
      continue;
    }

    const bonus = Number(sys.bonus) || 0;
    if (bonus === 0) continue;

    modifiers.push({
      sourceId: item.id ?? item._id ?? item.name,
      label: sys.label || item.name || "Manifestação",
      value: bonus,
      effectType: sys.effectType,
      giftId: sys.giftId ?? "",
      giftName
    });
  }

  return modifiers;
}

/**
 * Resolve modificadores da mesma categoria (`effectType`) aplicando apenas a maior
 * magnitude positiva (e a maior penalidade negativa, se houver) por categoria.
 */
export function resolveStackedModifiers(modifiers = []) {
  const positivesByCategory = new Map();
  const negativesByCategory = new Map();

  for (const mod of modifiers) {
    const val = Number(mod?.value) || 0;
    if (val === 0) continue;
    const cat = mod.effectType || "generic";
    const bucket = val > 0 ? positivesByCategory : negativesByCategory;
    if (!bucket.has(cat)) bucket.set(cat, []);
    bucket.get(cat).push({ ...mod, value: val });
  }

  const applied = [];
  const suppressed = [];

  for (const list of positivesByCategory.values()) {
    list.sort((a, b) => b.value - a.value);
    applied.push(list[0]);
    for (let i = 1; i < list.length; i++) {
      if (list[i].gmAllowStack) {
        applied.push(list[i]);
      } else {
        suppressed.push(list[i]);
      }
    }
  }

  for (const list of negativesByCategory.values()) {
    list.sort((a, b) => a.value - b.value);
    applied.push(list[0]);
    for (let i = 1; i < list.length; i++) {
      suppressed.push(list[i]);
    }
  }

  const total = applied.reduce((sum, mod) => sum + mod.value, 0);
  return { total, applied, suppressed };
}

/**
 * Calcula a penalidade contextual de Sequelas ativas (v1.0: teto -2, não acumula;
 * recomenda aplicação automática quando o atributo afetado coincide com `attributeId`)
 * ou de Consequências legadas (v0.3: Leve 0, Moderada -1, Severa -2).
 */
export function getConsequencePenalty(sequelasOrWounds = {}, skillId = null, { attributeId = null } = {}) {
  let worstPenalty = 0;
  const sources = [];
  let autoRecommended = false;

  // Caminho v1.0: array de Sequelas descritivas contextuais (máx. -2 total, sem empilhar)
  if (Array.isArray(sequelasOrWounds)) {
    for (const seq of sequelasOrWounds) {
      if (!seq || seq.active === false) continue;
      const pen = Number.isFinite(Number(seq.penaltyMax))
        ? Math.min(0, Math.max(RULES.sequelaMaxPenalty, Math.trunc(Number(seq.penaltyMax))))
        : RULES.sequelaMaxPenalty;
      const affectedAttribute = SEQUELA_AFFECTED_ATTRIBUTES.includes(seq.affectedAttribute)
        ? seq.affectedAttribute
        : "none";
      const matchesAttribute = Boolean(
        attributeId && affectedAttribute !== "none" && affectedAttribute === attributeId
      );
      if (matchesAttribute) autoRecommended = true;
      if (pen < worstPenalty) worstPenalty = pen;
      sources.push({
        slot: seq.id || "sequela",
        label: seq.description || seq.source || "Sequela",
        kind: seq.kind === "mental" ? "mental" : "physical",
        affectedAttribute,
        penalty: pen,
        matchesSkill: false,
        matchesAttribute
      });
    }
    const penalty = Math.max(RULES.sequelaMaxPenalty, worstPenalty);
    return { penalty, sources, autoRecommended };
  }

  // Fallback legado v0.3: objeto wounds { light, moderate, severe }
  for (const slotId of CONSEQUENCE_SLOTS) {
    const slot = sequelasOrWounds?.[slotId];
    if (!slot?.occupied) continue;
    const pen = RULES.consequencePenalties[slotId] ?? 0;
    if (pen === 0) continue;

    const appliesTo = Array.isArray(slot.appliesTo) ? slot.appliesTo : [];
    const matchesSkill = Boolean(skillId && appliesTo.includes(skillId));
    if (matchesSkill) autoRecommended = true;

    if (pen < worstPenalty) {
      worstPenalty = pen;
    }
    sources.push({
      slot: slotId,
      label: slot.description || slot.label || slotId,
      penalty: pen,
      matchesSkill
    });
  }

  const penalty = Math.max(RULES.maxConsequencePenalty, worstPenalty);
  return { penalty, sources, autoRecommended };
}
