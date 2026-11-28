import { RANGE_BANDS, RULES } from "../constants.mjs";

/**
 * Serviços puros de distâncias abstratas (5 faixas ordenadas) e tabela de presets de armas v0.3.0.
 * Sem dependência de globais do Foundry para testes unitários isolados.
 *
 * Tabela oficial v0.3 (Parte I, seção 1.4):
 * - damageFormula contém apenas os dados; flatDamageBonus separado (nunca somar Atributo no dano).
 */

export const DEFAULT_WEAPON_PRESETS = Object.freeze({
  unarmedStrike: Object.freeze({
    id: "unarmedStrike",
    name: "Soco / Chute",
    category: "unarmed",
    firearmSize: null,
    attributeId: "physical",
    skillId: "unarmed",
    damageFormula: "1d6",
    flatDamageBonus: 1,
    range: "immediate",
    damageType: "physical"
  }),
  combatKnife: Object.freeze({
    id: "combatKnife",
    name: "Faca de Combate",
    category: "melee",
    firearmSize: null,
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d4",
    flatDamageBonus: 2,
    range: "immediate",
    damageType: "physical"
  }),
  longsword: Object.freeze({
    id: "longsword",
    name: "Espada Longa / Machado",
    category: "melee",
    firearmSize: null,
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 1,
    range: "immediate",
    damageType: "physical"
  }),
  servicePistol: Object.freeze({
    id: "servicePistol",
    name: "Pistola de Serviço",
    category: "firearm",
    firearmSize: "short",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 0,
    range: "medium",
    damageType: "physical"
  }),
  assaultRifle: Object.freeze({
    id: "assaultRifle",
    name: "Rifle de Assalto",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 0,
    range: "long",
    damageType: "physical"
  }),
  shotgun: Object.freeze({
    id: "shotgun",
    name: "Escopeta",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 2,
    range: "short",
    damageType: "physical"
  }),
  antimaterielRifle: Object.freeze({
    id: "antimaterielRifle",
    name: "Rifle Antimaterial",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "4d6",
    flatDamageBonus: 2,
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
 * Retorna os dados completos de um preset oficial de arma v0.3.0.
 * `usesAttributeInDamage` permanece sempre `false` na v0.3.
 */
export function getWeaponPresetData(presetId) {
  const preset = DEFAULT_WEAPON_PRESETS[presetId];
  if (!preset) return null;
  return {
    name: preset.name,
    type: "weapon",
    system: {
      presetId: preset.id,
      category: preset.category,
      firearmSize: preset.firearmSize,
      attributeId: preset.attributeId,
      skillId: preset.skillId,
      damageFormula: preset.damageFormula,
      flatDamageBonus: preset.flatDamageBonus,
      range: preset.range,
      damageType: preset.damageType,
      usesAttributeInDamage: false
    }
  };
}
