import {
  ANCHOR_WEAPON_PRESET_IDS,
  DEFAULT_WEAPON_AMMO_PROFILES,
  RANGE_BANDS,
  RULES,
  WEAPON_PRESET_ALIASES,
  resolveWeaponPresetId
} from "../constants.mjs";

export { ANCHOR_WEAPON_PRESET_IDS, WEAPON_PRESET_ALIASES, resolveWeaponPresetId };

/**
 * Serviços de distâncias abstratas (5 faixas ordenadas) e Arsenal Expandido v3.1 (56 perfis canônicos:
 * 51 armas/ataques concretos + 5 presets modulares de Ataque Sobrenatural; 7 âncoras † preservadas).
 * Sem dependência de globais do Foundry para testes unitários isolados.
 */

function makeMode(id, label, damageTags, extra = {}) {
  return Object.freeze({
    id,
    label,
    damageType: extra.damageType ?? null,
    damageFormula: extra.damageFormula ?? null,
    flatDamageBonus: extra.flatDamageBonus ?? null,
    lethality: extra.lethality ?? null,
    range: extra.range ?? null,
    attributeId: extra.attributeId ?? null,
    skillId: extra.skillId ?? null,
    damageTags: Object.freeze([...damageTags]),
    optionalDamageTags: Object.freeze([...(extra.optionalDamageTags ?? [])]),
    properties: Object.freeze([...(extra.properties ?? [])]),
    optionalProperties: Object.freeze([...(extra.optionalProperties ?? [])]),
    penetrationOrigins: Object.freeze([...(extra.penetrationOrigins ?? [])]),
    bypassImmunityIds: Object.freeze([...(extra.bypassImmunityIds ?? [])]),
    usesAmmo: typeof extra.usesAmmo === "boolean" ? extra.usesAmmo : null
  });
}

function makePreset({
  id,
  name,
  group,
  category,
  firearmSize = null,
  attributeId = "physical",
  skillId = "melee",
  damageFormula,
  flatDamageBonus,
  lethality,
  range,
  damageType = "physical",
  anchor = false,
  damageTags = [],
  attackModes = null,
  suggestedRanges = null,
  gmOnlyRecommended = false
}) {
  const ammoProfile = DEFAULT_WEAPON_AMMO_PROFILES[id] ?? null;
  const resolvedModes = Array.isArray(attackModes)
    ? Object.freeze(attackModes)
    : category === "supernatural"
      ? Object.freeze([])
      : Object.freeze([
          makeMode("standard", "Padrão", damageTags, {
            usesAmmo: ammoProfile ? true : null
          })
        ]);

  return Object.freeze({
    id,
    name,
    group,
    anchor,
    category,
    firearmSize,
    attributeId,
    skillId,
    damageFormula,
    flatDamageBonus,
    lethality,
    range,
    damageType,
    attackBonus: 0,
    attackModes: resolvedModes,
    ammo: ammoProfile ? Object.freeze({ ...ammoProfile }) : null,
    ...(suggestedRanges ? { suggestedRanges: Object.freeze([...suggestedRanges]) } : {}),
    ...(gmOnlyRecommended ? { gmOnlyRecommended: true } : {})
  });
}

export const DEFAULT_WEAPON_PRESETS = Object.freeze({
  // 1. Desarmado e improvisado (5)
  unarmedStrike: makePreset({
    id: "unarmedStrike",
    name: "Soco / Chute",
    group: "unarmedImprovised",
    category: "unarmed",
    attributeId: "physical",
    skillId: "unarmed",
    damageFormula: "1d6",
    flatDamageBonus: 4,
    lethality: 3,
    range: "immediate",
    anchor: true,
    damageTags: ["CT"]
  }),
  brassKnuckles: makePreset({
    id: "brassKnuckles",
    name: "Soco Inglês / Manopla",
    group: "unarmedImprovised",
    category: "unarmed",
    attributeId: "physical",
    skillId: "unarmed",
    damageFormula: "1d6",
    flatDamageBonus: 5,
    lethality: 3,
    range: "immediate",
    damageTags: ["CT"]
  }),
  brokenBottle: makePreset({
    id: "brokenBottle",
    name: "Garrafa Quebrada",
    group: "unarmedImprovised",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "1d6",
    flatDamageBonus: 3,
    lethality: 3,
    range: "immediate",
    damageTags: ["CO", "PE"]
  }),
  improvisedLight: makePreset({
    id: "improvisedLight",
    name: "Objeto Improvisado Leve",
    group: "unarmedImprovised",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "1d6",
    flatDamageBonus: 3,
    lethality: 2,
    range: "immediate",
    damageTags: ["CT"]
  }),
  improvisedHeavy: makePreset({
    id: "improvisedHeavy",
    name: "Objeto Improvisado Pesado",
    group: "unarmedImprovised",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 1,
    lethality: 3,
    range: "immediate",
    damageTags: ["CT"]
  }),

  // 2. Armas brancas (12)
  combatKnife: makePreset({
    id: "combatKnife",
    name: "Faca / Adaga",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "1d6",
    flatDamageBonus: 5,
    lethality: 4,
    range: "immediate",
    attackModes: [
      makeMode("slash", "Corte", ["CO"]),
      makeMode("thrust", "Estocada", ["PE"])
    ]
  }),
  shortBaton: makePreset({
    id: "shortBaton",
    name: "Bastão Curto / Tonfa",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "1d8",
    flatDamageBonus: 4,
    lethality: 3,
    range: "immediate",
    damageTags: ["CT"]
  }),
  tacticalBaton: makePreset({
    id: "tacticalBaton",
    name: "Bastão Longo",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 2,
    lethality: 3,
    range: "immediate",
    damageTags: ["CT"]
  }),
  longsword: makePreset({
    id: "longsword",
    name: "Espada / Machete",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 4,
    range: "immediate",
    anchor: true,
    attackModes: [
      makeMode("slash", "Corte", ["CO"]),
      makeMode("thrust", "Estocada", ["PE"])
    ]
  }),
  rapier: makePreset({
    id: "rapier",
    name: "Rapieira",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 2,
    lethality: 5,
    range: "immediate",
    damageTags: ["PE"]
  }),
  katana: makePreset({
    id: "katana",
    name: "Katana / Sabre",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 4,
    range: "immediate",
    attackModes: [
      makeMode("slash", "Corte", ["CO"]),
      makeMode("thrust", "Estocada", ["PE"])
    ]
  }),
  battleAxe: makePreset({
    id: "battleAxe",
    name: "Machado de Combate",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d8",
    flatDamageBonus: 2,
    lethality: 3,
    range: "immediate",
    damageTags: ["CO"]
  }),
  warhammer: makePreset({
    id: "warhammer",
    name: "Martelo de Combate",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d8",
    flatDamageBonus: 2,
    lethality: 3,
    range: "immediate",
    damageTags: ["CT"]
  }),
  spear: makePreset({
    id: "spear",
    name: "Lança",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 5,
    range: "immediate",
    damageTags: ["PE"]
  }),
  halberd: makePreset({
    id: "halberd",
    name: "Alabarda / Arma de Haste",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "3d6",
    flatDamageBonus: 1,
    lethality: 4,
    range: "immediate",
    attackModes: [
      makeMode("cleave", "Golpe Cortante", ["CO"]),
      makeMode("thrust", "Estocada", ["PE"], {
        damageFormula: "2d6",
        flatDamageBonus: 3,
        lethality: 5
      })
    ]
  }),
  greatsword: makePreset({
    id: "greatsword",
    name: "Espada Pesada",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "3d6",
    flatDamageBonus: 1,
    lethality: 4,
    range: "immediate",
    damageTags: ["CO"]
  }),
  chainsaw: makePreset({
    id: "chainsaw",
    name: "Motosserra (Ficcional)",
    group: "meleeWeapons",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "3d6",
    flatDamageBonus: 2,
    lethality: 3,
    range: "immediate",
    damageTags: ["CO"]
  }),

  // 3. Arremesso e disparo mecânico (4)
  throwingKnife: makePreset({
    id: "throwingKnife",
    name: "Faca de Arremesso",
    group: "thrownMechanical",
    category: "rangedSpecial",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "1d6",
    flatDamageBonus: 4,
    lethality: 3,
    range: "short",
    damageTags: ["PE"]
  }),
  throwingAxe: makePreset({
    id: "throwingAxe",
    name: "Machadinha de Arremesso",
    group: "thrownMechanical",
    category: "rangedSpecial",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d6",
    flatDamageBonus: 1,
    lethality: 3,
    range: "short",
    damageTags: ["CO"]
  }),
  bow: makePreset({
    id: "bow",
    name: "Arco",
    group: "thrownMechanical",
    category: "rangedSpecial",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d6",
    flatDamageBonus: 2,
    lethality: 4,
    range: "medium",
    damageTags: ["PE"]
  }),
  crossbow: makePreset({
    id: "crossbow",
    name: "Besta",
    group: "thrownMechanical",
    category: "rangedSpecial",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 3,
    lethality: 5,
    range: "medium",
    damageTags: ["PE"]
  }),

  // 4. Armas de fogo (14)
  derringer: makePreset({
    id: "derringer",
    name: "Derringer",
    group: "firearms",
    category: "firearm",
    firearmSize: "short",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "1d8",
    flatDamageBonus: 4,
    lethality: 3,
    range: "short",
    damageTags: ["BA"]
  }),
  compactPistol: makePreset({
    id: "compactPistol",
    name: "Pistola Compacta",
    group: "firearms",
    category: "firearm",
    firearmSize: "short",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 4,
    range: "short",
    damageTags: ["BA"]
  }),
  servicePistol: makePreset({
    id: "servicePistol",
    name: "Pistola de Serviço",
    group: "firearms",
    category: "firearm",
    firearmSize: "short",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 1,
    lethality: 5,
    range: "medium",
    anchor: true,
    damageTags: ["BA"]
  }),
  heavyPistol: makePreset({
    id: "heavyPistol",
    name: "Pistola Pesada",
    group: "firearms",
    category: "firearm",
    firearmSize: "short",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 3,
    lethality: 4,
    range: "medium",
    damageTags: ["BA"]
  }),
  revolver: makePreset({
    id: "revolver",
    name: "Revólver",
    group: "firearms",
    category: "firearm",
    firearmSize: "short",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 2,
    lethality: 5,
    range: "medium",
    damageTags: ["BA"]
  }),
  submachineGun: makePreset({
    id: "submachineGun",
    name: "Submetralhadora",
    group: "firearms",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 2,
    lethality: 4,
    range: "medium",
    damageTags: ["BA"]
  }),
  doubleBarrelShotgun: makePreset({
    id: "doubleBarrelShotgun",
    name: "Escopeta de Cano Duplo",
    group: "firearms",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 3,
    lethality: 4,
    range: "short",
    damageTags: ["BA"]
  }),
  shotgun: makePreset({
    id: "shotgun",
    name: "Escopeta Convencional",
    group: "firearms",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 2,
    lethality: 4,
    range: "short",
    anchor: true,
    damageTags: ["BA"]
  }),
  carbine: makePreset({
    id: "carbine",
    name: "Carabina",
    group: "firearms",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 2,
    lethality: 5,
    range: "medium",
    damageTags: ["BA"]
  }),
  assaultRifle: makePreset({
    id: "assaultRifle",
    name: "Rifle de Assalto",
    group: "firearms",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 1,
    lethality: 6,
    range: "long",
    anchor: true,
    damageTags: ["BA"]
  }),
  battleRifle: makePreset({
    id: "battleRifle",
    name: "Rifle de Batalha",
    group: "firearms",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 2,
    lethality: 6,
    range: "long",
    damageTags: ["BA"]
  }),
  machineGun: makePreset({
    id: "machineGun",
    name: "Metralhadora",
    group: "firearms",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 2,
    lethality: 5,
    range: "long",
    damageTags: ["BA"]
  }),
  sniperRifle: makePreset({
    id: "sniperRifle",
    name: "Rifle de Precisão",
    group: "firearms",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 3,
    lethality: 7,
    range: "veryLong",
    anchor: true,
    damageTags: ["BA"]
  }),
  antimaterielRifle: makePreset({
    id: "antimaterielRifle",
    name: "Rifle Antimaterial",
    group: "firearms",
    category: "firearm",
    firearmSize: "long",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "4d6",
    flatDamageBonus: 3,
    lethality: 8,
    range: "veryLong",
    anchor: true,
    damageTags: ["BA"]
  }),

  // 5. Tecnologia especial e contenção (10)
  stunBaton: makePreset({
    id: "stunBaton",
    name: "Bastão de Eletrochoque",
    group: "specialTech",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 2,
    lethality: 3,
    range: "immediate",
    attackModes: [
      makeMode("shock", "Descarga Elétrica", ["CT", "EL"], { usesAmmo: true }),
      makeMode("unpowered", "Impacto Desligado", ["CT"], { usesAmmo: false })
    ]
  }),
  electroshockProjector: makePreset({
    id: "electroshockProjector",
    name: "Projetor de Eletrochoque",
    group: "specialTech",
    category: "rangedSpecial",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d6",
    flatDamageBonus: 2,
    lethality: 4,
    range: "short",
    damageTags: ["EL"]
  }),
  thermalProjector: makePreset({
    id: "thermalProjector",
    name: "Projetor Térmico",
    group: "specialTech",
    category: "rangedSpecial",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 1,
    lethality: 3,
    range: "short",
    damageTags: ["IG"]
  }),
  cryogenicProjector: makePreset({
    id: "cryogenicProjector",
    name: "Projetor Criogênico",
    group: "specialTech",
    category: "rangedSpecial",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 1,
    lethality: 4,
    range: "short",
    damageTags: ["CR"]
  }),
  acousticEmitter: makePreset({
    id: "acousticEmitter",
    name: "Emissor Acústico",
    group: "specialTech",
    category: "rangedSpecial",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 4,
    range: "medium",
    damageTags: ["SO"]
  }),
  corrosiveProjector: makePreset({
    id: "corrosiveProjector",
    name: "Projetor Corrosivo",
    group: "specialTech",
    category: "rangedSpecial",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 1,
    lethality: 4,
    range: "short",
    damageTags: ["AC"]
  }),
  toxinInjector: makePreset({
    id: "toxinInjector",
    name: "Injetor de Toxina Fictícia",
    group: "specialTech",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 2,
    lethality: 3,
    range: "immediate",
    damageTags: ["TO"]
  }),
  radiantEmitter: makePreset({
    id: "radiantEmitter",
    name: "Emissor Radiante",
    group: "specialTech",
    category: "rangedSpecial",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d8",
    flatDamageBonus: 2,
    lethality: 4,
    range: "medium",
    damageTags: ["RA"]
  }),
  spiritualContainmentProjector: makePreset({
    id: "spiritualContainmentProjector",
    name: "Projetor de Contenção Espiritual",
    group: "specialTech",
    category: "rangedSpecial",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 4,
    range: "medium",
    damageTags: ["ES"]
  }),
  echoRadiationEmitter: makePreset({
    id: "echoRadiationEmitter",
    name: "Emissor de Radiação Eco",
    group: "specialTech",
    category: "rangedSpecial",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "3d6",
    flatDamageBonus: 2,
    lethality: 5,
    range: "medium",
    damageTags: ["EC"]
  }),

  // 6. Ataques naturais (modelos NPC) (6)
  naturalClaws: makePreset({
    id: "naturalClaws",
    name: "Garras",
    group: "naturalNpc",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 4,
    range: "immediate",
    damageTags: ["CO"]
  }),
  naturalBite: makePreset({
    id: "naturalBite",
    name: "Presas / Mordida",
    group: "naturalNpc",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 4,
    lethality: 4,
    range: "immediate",
    damageTags: ["PE"]
  }),
  naturalTail: makePreset({
    id: "naturalTail",
    name: "Cauda / Tentáculo",
    group: "naturalNpc",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 3,
    range: "immediate",
    damageTags: ["CT"]
  }),
  naturalColossalCharge: makePreset({
    id: "naturalColossalCharge",
    name: "Investida / Esmagamento Colossal",
    group: "naturalNpc",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "4d6",
    flatDamageBonus: 3,
    lethality: 6,
    range: "immediate",
    damageTags: ["CT"]
  }),
  naturalAcidSpit: makePreset({
    id: "naturalAcidSpit",
    name: "Cuspe Ácido",
    group: "naturalNpc",
    category: "rangedSpecial",
    attributeId: "reflexes",
    skillId: "ranged",
    damageFormula: "2d6",
    flatDamageBonus: 2,
    lethality: 3,
    range: "short",
    damageTags: ["AC"]
  }),
  naturalVenomSting: makePreset({
    id: "naturalVenomSting",
    name: "Ferrão Venenoso",
    group: "naturalNpc",
    category: "melee",
    attributeId: "physical",
    skillId: "melee",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 4,
    range: "immediate",
    damageTags: ["PE", "TO"]
  }),

  // 7. Ataque Sobrenatural Modular — 5 perfis sugeridos (não são 5 Dons distintos)
  supernaturalLight: makePreset({
    id: "supernaturalLight",
    name: "Manifestação Leve",
    group: "supernaturalModular",
    category: "supernatural",
    attributeId: "spirit",
    skillId: "channeling",
    damageFormula: "1d6",
    flatDamageBonus: 4,
    lethality: 3,
    range: "short",
    suggestedRanges: ["immediate", "short"]
  }),
  supernaturalStandard: makePreset({
    id: "supernaturalStandard",
    name: "Manifestação Padrão",
    group: "supernaturalModular",
    category: "supernatural",
    attributeId: "spirit",
    skillId: "channeling",
    damageFormula: "2d6",
    flatDamageBonus: 3,
    lethality: 4,
    range: "medium",
    suggestedRanges: ["immediate", "short", "medium"]
  }),
  supernaturalSpecialized: makePreset({
    id: "supernaturalSpecialized",
    name: "Manifestação Especializada",
    group: "supernaturalModular",
    category: "supernatural",
    attributeId: "spirit",
    skillId: "channeling",
    damageFormula: "2d8",
    flatDamageBonus: 2,
    lethality: 5,
    range: "medium",
    suggestedRanges: ["immediate", "short", "medium"]
  }),
  supernaturalIntense: makePreset({
    id: "supernaturalIntense",
    name: "Manifestação Intensa",
    group: "supernaturalModular",
    category: "supernatural",
    attributeId: "spirit",
    skillId: "channeling",
    damageFormula: "3d6",
    flatDamageBonus: 2,
    lethality: 5,
    range: "medium",
    suggestedRanges: ["immediate", "short", "medium", "long"]
  }),
  supernaturalDevastating: makePreset({
    id: "supernaturalDevastating",
    name: "Manifestação Devastadora",
    group: "supernaturalModular",
    category: "supernatural",
    attributeId: "spirit",
    skillId: "channeling",
    damageFormula: "4d6",
    flatDamageBonus: 3,
    lethality: 6,
    range: "medium",
    suggestedRanges: RANGE_BANDS,
    gmOnlyRecommended: true
  })
});

export const SUPERNATURAL_ATTACK_PRESETS = Object.freeze(
  Object.fromEntries(
    Object.entries(DEFAULT_WEAPON_PRESETS).filter(([, preset]) => preset.category === "supernatural")
  )
);

export function getSupernaturalAttackPreset(presetId) {
  const canonicalId = resolveWeaponPresetId(presetId);
  return SUPERNATURAL_ATTACK_PRESETS[canonicalId] ?? null;
}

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
 * Retorna os dados completos de um preset oficial de arma (aceita aliases legados v2.0).
 * `usesAttributeInDamage` permanece sempre `false`.
 */
export function getWeaponPresetData(presetId) {
  const canonicalId = resolveWeaponPresetId(presetId);
  const preset = DEFAULT_WEAPON_PRESETS[canonicalId];
  if (!preset) return null;

  const clonedModes = Array.isArray(preset.attackModes)
    ? preset.attackModes.map((mode) => ({
        ...mode,
        damageTags: [...(mode.damageTags ?? [])],
        optionalDamageTags: [...(mode.optionalDamageTags ?? [])],
        properties: [...(mode.properties ?? [])],
        optionalProperties: [...(mode.optionalProperties ?? [])],
        penetrationOrigins: [...(mode.penetrationOrigins ?? [])],
        bypassImmunityIds: [...(mode.bypassImmunityIds ?? [])]
      }))
    : null;

  const ammo = preset.ammo
    ? {
        usesAmmo: true,
        category: preset.ammo.category,
        max: preset.ammo.max,
        current: preset.ammo.max,
        loadedSnapshot: null
      }
    : {
        usesAmmo: false,
        category: null,
        max: 0,
        current: 0,
        loadedSnapshot: null
      };

  const system = {
    presetId: preset.id,
    category: preset.category,
    firearmSize: preset.firearmSize,
    attributeId: preset.attributeId,
    skillId: preset.skillId,
    attackBonus: 0,
    damageFormula: preset.damageFormula,
    flatDamageBonus: preset.flatDamageBonus,
    lethality: preset.lethality,
    range: preset.range,
    damageType: preset.damageType,
    attackModes: clonedModes,
    ammo,
    usesAttributeInDamage: false
  };

  if (preset.category === "supernatural") {
    system.supernatural = {
      sourceType: "",
      manifestationId: "",
      attackInstanceId: "",
      gmAuthorized: false,
      presetKey: preset.id
    };
  }

  return {
    name: preset.category === "supernatural" ? "Ataque Sobrenatural Modular" : preset.name,
    type: "weapon",
    system
  };
}
