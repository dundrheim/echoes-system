import { RANGE_BANDS, RULES } from "../constants.mjs";

/**
 * Serviços puros de distâncias abstratas (5 faixas ordenadas) e presets iniciais de armas.
 * Sem dependência de globais do Foundry (testável isoladamente via node:test).
 */

export const DEFAULT_WEAPON_PRESETS = Object.freeze({
  unarmedStrike: Object.freeze({
    id: "unarmedStrike",
    name: "Soco / Chute",
    category: "unarmed",
    attributeId: "physical",
    skillId: "unarmed",
    damageFormula: "1d4",
    altFlatBonus: 0,
    range: "immediate",
    damageType: "physical"
  }),
  combatKnife: Object.freeze({
    id: "combatKnife",
    name: "Faca de Combate",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "1d6",
    altFlatBonus: 1, // Sugestão experimental opcional (desligada por padrão)
    range: "immediate",
    damageType: "physical"
  }),
  longsword: Object.freeze({
    id: "longsword",
    name: "Espada Longa",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d4",
    altFlatBonus: 0,
    range: "immediate",
    damageType: "physical"
  }),
  servicePistol: Object.freeze({
    id: "servicePistol",
    name: "Pistola de Serviço",
    category: "firearm",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d4",
    altFlatBonus: 1, // Sugestão experimental opcional (desligada por padrão)
    range: "medium",
    damageType: "physical"
  }),
  shotgun: Object.freeze({
    id: "shotgun",
    name: "Escopeta",
    category: "firearm",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d4",
    altFlatBonus: 0,
    range: "short",
    damageType: "physical"
  }),
  assaultRifle: Object.freeze({
    id: "assaultRifle",
    name: "Rifle de Assalto",
    category: "firearm",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d6",
    altFlatBonus: 0,
    range: "long",
    damageType: "physical"
  }),
  antimaterielRifle: Object.freeze({
    id: "antimaterielRifle",
    name: "Rifle Antimaterial",
    category: "firearm",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    altFlatBonus: 0,
    range: "veryLong",
    damageType: "physical"
  })
});

export function getRangeIndex(rangeId) {
  const idx = RANGE_BANDS.indexOf(rangeId);
  if (idx < 0) {
    throw new RangeError(`Faixa de distância abstrata inválida: ${rangeId}`);
  }
  return idx;
}

/**
 * Avalia penalidade e viabilidade de alcance entre o alcance efetivo da arma e a distância até o alvo.
 * - Mesma faixa ou mais perto: sem penalidade (0).
 * - Exatamente 1 faixa além: -2 no ataque.
 * - 2+ faixas além: inviável por padrão; GM pode aprovar exceção.
 */
export function evaluateRange(weaponRange, targetRange, { gmOverride = false } = {}) {
  const weaponIdx = getRangeIndex(weaponRange);
  const targetIdx = getRangeIndex(targetRange);
  const bandsBeyond = Math.max(0, targetIdx - weaponIdx);

  if (bandsBeyond === 0) {
    return {
      weaponRange,
      targetRange,
      bandsBeyond: 0,
      penalty: 0,
      feasible: true,
      requiresGmOverride: false
    };
  }

  if (bandsBeyond === 1) {
    return {
      weaponRange,
      targetRange,
      bandsBeyond: 1,
      penalty: RULES.outOfRangeOneBandPenalty,
      feasible: true,
      requiresGmOverride: false
    };
  }

  return {
    weaponRange,
    targetRange,
    bandsBeyond,
    penalty: gmOverride ? RULES.outOfRangeOneBandPenalty * 2 : null,
    feasible: Boolean(gmOverride),
    requiresGmOverride: true
  };
}

/**
 * Retorna os dados de dano de um preset de arma respeitando a flag de preset alternativo (desligada por padrão).
 */
export function getWeaponPresetData(presetId, { altWeaponPreset = false } = {}) {
  const preset = DEFAULT_WEAPON_PRESETS[presetId];
  if (!preset) return null;
  return {
    name: preset.name,
    type: "weapon",
    system: {
      category: preset.category,
      attributeId: preset.attributeId,
      skillId: preset.skillId,
      damageFormula: preset.damageFormula,
      flatDamageBonus: altWeaponPreset ? preset.altFlatBonus : 0,
      range: preset.range,
      damageType: preset.damageType,
      usesAttributeInDamage: true
    }
  };
}
