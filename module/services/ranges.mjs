import { RANGE_BANDS, RULES } from "../constants.mjs";

/**
 * Serviços puros de distâncias abstratas (5 faixas ordenadas) e tabela oficial do Arsenal v2.0 (15 armas).
 * Sem dependência de globais do Foundry para testes unitários isolados.
 *
 * Tabela oficial v2.0 (Spec §2.6):
 * - `damageFormula` contém apenas os dados; `flatDamageBonus` separado (nunca somar Atributo no dano).
 * - Cada arma define sua própria `lethality` (limite individual de conversão de Shifts em dano).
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
    flatDamageBonus: 4,
    lethality: 3,
    range: "immediate",
    damageType: "physical"
  }),
  brassKnuckles: Object.freeze({
    id: "brassKnuckles",
    name: "Soco Inglês / Luva Tática",
    category: "unarmed",
    firearmSize: null,
    attributeId: "physical",
    skillId: "unarmed",
    damageFormula: "2d4",
    flatDamageBonus: 4,
    lethality: 3,
    range: "immediate",
    damageType: "physical"
  }),
  combatKnife: Object.freeze({
    id: "combatKnife",
    name: "Faca de Combate / Adaga",
    category: "melee",
    firearmSize: null,
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d4",
    flatDamageBonus: 3,
    lethality: 4,
    range: "immediate",
    damageType: "physical"
  }),
  tacticalBaton: Object.freeze({
    id: "tacticalBaton",
    name: "Bastão Tático / Porrete",
    category: "melee",
    firearmSize: null,
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "1d8",
    flatDamageBonus: 4,
    lethality: 3,
    range: "immediate",
    damageType: "physical"
  }),
  longsword: Object.freeze({
    id: "longsword",
    name: "Espada / Machete / Machado",
    category: "melee",
    firearmSize: null,
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 4,
    range: "immediate",
    damageType: "physical"
  }),
  twoHandedWeapon: Object.freeze({
    id: "twoHandedWeapon",
    name: "Machado 2M / Marreta / Lança",
    category: "melee",
    firearmSize: null,
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 4,
    lethality: 4,
    range: "immediate",
    damageType: "physical"
  }),
  compoundBow: Object.freeze({
    id: "compoundBow",
    name: "Arco Composto / Besta",
    category: "rangedSpecial",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 5,
    range: "medium",
    damageType: "physical"
  }),
  compactPistol: Object.freeze({
    id: "compactPistol",
    name: "Pistola Compacta / Revólver .38",
    category: "firearm",
    firearmSize: "short",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d6",
    flatDamageBonus: 2,
    lethality: 5,
    range: "short",
    damageType: "physical"
  }),
  servicePistol: Object.freeze({
    id: "servicePistol",
    name: "Pistola de Serviço (9mm / .45)",
    category: "firearm",
    firearmSize: "short",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 1,
    lethality: 5,
    range: "medium",
    damageType: "physical"
  }),
  magnumPistol: Object.freeze({
    id: "magnumPistol",
    name: "Pistola Magnum (.357 / .44)",
    category: "firearm",
    firearmSize: "short",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 2,
    lethality: 5,
    range: "medium",
    damageType: "physical"
  }),
  submachineGun: Object.freeze({
    id: "submachineGun",
    name: "Submetralhadora (SMG)",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 2,
    lethality: 6,
    range: "medium",
    damageType: "physical"
  }),
  shotgun: Object.freeze({
    id: "shotgun",
    name: "Escopeta (Calibre 12)",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 2,
    lethality: 4,
    range: "short",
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
    flatDamageBonus: 1,
    lethality: 6,
    range: "long",
    damageType: "physical"
  }),
  sniperRifle: Object.freeze({
    id: "sniperRifle",
    name: "Rifle de Precisão (Sniper)",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 3,
    lethality: 7,
    range: "veryLong",
    damageType: "physical"
  }),
  antimaterielRifle: Object.freeze({
    id: "antimaterielRifle",
    name: "Rifle Antimaterial (.50)",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "4d6",
    flatDamageBonus: 3,
    lethality: 8,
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
 * Retorna os dados completos de um preset oficial de arma v2.0.0.
 * `usesAttributeInDamage` permanece sempre `false`.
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
      lethality: preset.lethality,
      range: preset.range,
      damageType: preset.damageType,
      usesAttributeInDamage: false
    }
  };
}
