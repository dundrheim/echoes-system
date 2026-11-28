import { CONSEQUENCE_SLOTS, RULES } from "../constants.mjs";

/**
 * Serviços puros para coleta e resolução de modificadores rastreáveis.
 * Sem dependência de globais do Foundry para permitir testes unitários isolados.
 */

/**
 * Coleta Manifestações ativas e aplicáveis de um conjunto de itens de Actor.
 * Respeita escopo (attributeScope / skillScope) e estado ativo do Dom pai.
 *
 * @param {Array<object>} items
 * @param {object} [options]
 * @param {string[]} [options.effectTypes]
 * @param {string|null} [options.attributeId]
 * @param {string|null} [options.skillId]
 * @returns {Array<{sourceId: string, label: string, value: number, effectType: string, giftId: string, giftName: string}>}
 */
export function collectActiveManifestationModifiers(
  items = [],
  { effectTypes = ["testBonus", "effectiveAttribute"], attributeId = null, skillId = null } = {}
) {
  const giftMap = new Map();
  for (const item of items) {
    if (item?.type === "gift") {
      giftMap.set(item.id ?? item._id, item);
    }
  }

  const allowedTypes = new Set(effectTypes);
  const modifiers = [];

  for (const item of items) {
    if (item?.type !== "manifestation") continue;
    const sys = item.system ?? {};
    if (!sys.active) continue;
    if (!allowedTypes.has(sys.effectType)) continue;

    // Se vinculada a um Dom pai, o Dom pai precisa estar ativo (SPEC 15.4)
    let giftName = "";
    if (sys.giftId) {
      const parentGift = giftMap.get(sys.giftId);
      if (parentGift) {
        if (!parentGift.system?.active) continue;
        giftName = parentGift.name ?? "";
      }
    }

    // Verificação de escopo (SPEC 15.5)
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
 * magnitude positiva (e a maior penalidade negativa, se houver) por categoria,
 * evitando empilhamento acidental de fontes equivalentes (SPEC seção 8 e 15.4).
 *
 * @param {Array<{sourceId: string, label: string, value: number, effectType: string}>} modifiers
 * @returns {{ total: number, applied: Array<object>, suppressed: Array<object> }}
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
      suppressed.push(list[i]);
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
 * Calcula a penalidade contextual de Consequências ativas (Leve 0, Moderada -1, Severa -2),
 * respeitando o limite agregado de -2 por teste (SPEC seção 12).
 *
 * @param {object} wounds
 * @param {string|null} [skillId]
 * @returns {{ penalty: number, sources: Array<{slot: string, label: string, penalty: number, matchesSkill: boolean}>, autoRecommended: boolean }}
 */
export function getConsequencePenalty(wounds = {}, skillId = null) {
  let rawSum = 0;
  const sources = [];
  let autoRecommended = false;

  for (const slotId of CONSEQUENCE_SLOTS) {
    const slot = wounds?.[slotId];
    if (!slot?.occupied) continue;
    const pen = RULES.consequencePenalties[slotId] ?? 0;
    if (pen === 0) continue;

    const appliesTo = Array.isArray(slot.appliesTo) ? slot.appliesTo : [];
    const matchesSkill = Boolean(skillId && appliesTo.includes(skillId));
    if (matchesSkill) autoRecommended = true;

    rawSum += pen;
    sources.push({
      slot: slotId,
      label: slot.label || slotId,
      penalty: pen,
      matchesSkill
    });
  }

  const penalty = Math.max(RULES.maxConsequencePenalty, rawSum);
  return { penalty, sources, autoRecommended };
}
