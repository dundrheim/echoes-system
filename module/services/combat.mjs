import { CONSEQUENCE_SLOTS, RULES, SYSTEM_ID } from "../constants.mjs";
import { calculateDefenseBase, calculateThresholds } from "./calculations.mjs";
import { collectActiveManifestationModifiers, resolveStackedModifiers } from "./modifiers.mjs";
import { evaluateRange } from "./ranges.mjs";
import { buildCheckFormula, formatSigned } from "./rolls.mjs";
import { createEchoesChatMessage, getCurrentMessageMode } from "./chat.mjs";

/**
 * Serviços puros de combate (Defesa com armaduras aplicáveis, acerto/shifts,
 * cálculo de dano, classificação de consequência) e adapters Foundry v13.
 */

const CATEGORY_TO_COVERAGES = Object.freeze({
  firearm: ["ballistic", "impact", "supernatural"],
  rangedSpecial: ["ballistic", "impact", "supernatural"],
  melee: ["melee", "impact", "supernatural"],
  unarmed: ["melee", "impact", "supernatural"],
  supernatural: ["supernatural", "ballistic", "melee", "impact"]
});

/**
 * Verifica se uma armadura equipada se aplica ao ataque considerando tipo de dano e cobertura.
 * Armadura balística não se soma à Defesa Mental nem contra ataques incompatíveis (SPEC seção 5).
 */
export function isArmorApplicableToAttack(
  armorItem,
  { damageType = "physical", weaponCategory = "firearm" } = {}
) {
  if (!armorItem || armorItem.type !== "armor" || !armorItem.system?.equipped) {
    return false;
  }

  const coverage = Array.isArray(armorItem.system.coverage) ? armorItem.system.coverage : [];

  if (damageType === "mental") {
    const bonus = Number(armorItem.system.mentalDefenseBonus) || 0;
    if (bonus <= 0) return false;
    if (coverage.length === 0) return true;
    return coverage.includes("mental") || coverage.includes("supernatural");
  }

  const bonus = Number(armorItem.system.physicalDefenseBonus) || 0;
  if (bonus <= 0) return false;
  if (coverage.length === 0) return true;

  const accepted = CATEGORY_TO_COVERAGES[weaponCategory] ?? ["ballistic", "melee", "impact", "supernatural"];
  return coverage.some((cov) => accepted.includes(cov));
}

/**
 * Seleciona a maior armadura equipada aplicável (não empilha múltiplos coletes por padrão).
 */
export function getBestApplicableArmor(
  items = [],
  { damageType = "physical", weaponCategory = "firearm" } = {}
) {
  const field = damageType === "mental" ? "mentalDefenseBonus" : "physicalDefenseBonus";
  let bestBonus = 0;
  let bestSource = null;

  for (const item of items) {
    if (!isArmorApplicableToAttack(item, { damageType, weaponCategory })) continue;
    const bonus = Number(item.system?.[field]) || 0;
    if (bonus > bestBonus) {
      bestBonus = bonus;
      bestSource = item.name ?? null;
    }
  }

  return { bonus: bestBonus, sourceName: bestSource };
}

/**
 * Resolve a Defesa do alvo (Física ou Mental) para um ataque específico,
 * com breakdown completo e suporte a forçar aplicabilidade da armadura pelo Mestre.
 */
export function resolveTargetDefense(
  targetActor,
  {
    damageType = "physical",
    weaponCategory = "firearm",
    armorApplicable = true,
    defenseOverride = null
  } = {}
) {
  if (!targetActor) return null;

  if (targetActor.type === "npc") {
    const base = Number(targetActor.system?.defenses?.[damageType]) || RULES.defenseBase;
    const isOverridden = defenseOverride !== null && defenseOverride !== undefined && defenseOverride !== "";
    const total = isOverridden ? Math.trunc(Number(defenseOverride)) : base;
    return {
      total,
      base,
      armorBonus: 0,
      armorSource: null,
      manifestationBonus: 0,
      appliedDefenseMods: [],
      isOverridden
    };
  }

  const sys = targetActor.system ?? {};
  const attrs = sys.attributes ?? {};
  const overrides = sys.overrides ?? {};
  const items = Array.from(targetActor.items ?? []);

  const base = damageType === "mental"
    ? (overrides.mentalDefense ?? calculateDefenseBase(attrs.spirit ?? 0))
    : (overrides.physicalDefense ?? calculateDefenseBase(attrs.reflexes ?? 0));

  const armor = armorApplicable
    ? getBestApplicableArmor(items, { damageType, weaponCategory })
    : { bonus: 0, sourceName: null };

  const defenseEffectType = damageType === "mental" ? "defenseMentalBonus" : "defensePhysicalBonus";
  const defMods = resolveStackedModifiers(
    collectActiveManifestationModifiers(items, { effectTypes: [defenseEffectType] })
  );

  const isOverridden = defenseOverride !== null && defenseOverride !== undefined && defenseOverride !== "";
  const total = isOverridden ? Math.trunc(Number(defenseOverride)) : base + armor.bonus + defMods.total;

  return {
    total,
    base,
    armorBonus: armor.bonus,
    armorSource: armor.sourceName,
    manifestationBonus: defMods.total,
    appliedDefenseMods: defMods.applied,
    isOverridden
  };
}

/**
 * Avalia acerto e shifts de um ataque contra Defesa fixa.
 * Empate (`attackTotal === targetDefense`) acerta com 0 shifts; falha não gera dano.
 */
export function calculateHit({
  attackTotal,
  targetDefense = null,
  maxShiftDamageBonus = RULES.maxShiftDamageBonus
}) {
  const total = Number(attackTotal) || 0;
  if (targetDefense === null || targetDefense === undefined) {
    return {
      hasTarget: false,
      hit: null,
      targetDefense: null,
      shifts: 0,
      shiftDamageBonus: 0
    };
  }

  const def = Number(targetDefense);
  const hit = total >= def;
  const shifts = hit ? Math.max(0, total - def) : 0;
  const shiftDamageBonus = hit ? Math.min(shifts, Math.max(0, Number(maxShiftDamageBonus) || 0)) : 0;

  return {
    hasTarget: true,
    hit,
    targetDefense: def,
    shifts,
    shiftDamageBonus
  };
}

/**
 * Calcula dano total conforme SPEC seção 11:
 * - Armadura JAMAIS é subtraída do dano.
 * - Surpresa adiciona exatamente +4 ao DANO (nunca ao ataque).
 * - Dano mental não recebe automaticamente Físico ou Reflexos.
 */
export function calculateDamage({
  weaponRollTotal = 0,
  offensiveAttributeValue = 0,
  usesAttributeInDamage = true,
  damageType = "physical",
  attributeId = null,
  flatDamageBonus = 0,
  shifts = 0,
  maxShiftDamageBonus = RULES.maxShiftDamageBonus,
  surprise = false,
  manifestationDamageBonus = 0,
  situationalDamageBonus = 0
} = {}) {
  const diceTotal = Number(weaponRollTotal) || 0;

  let attributeBonus = 0;
  if (usesAttributeInDamage) {
    const blockedMentalPhysicalAttr =
      damageType === "mental" && (attributeId === "physical" || attributeId === "reflexes");
    if (!blockedMentalPhysicalAttr) {
      attributeBonus = Number(offensiveAttributeValue) || 0;
    }
  }

  const flatBonus = Number(flatDamageBonus) || 0;
  const shiftBonus = Math.min(
    Math.max(0, Number(shifts) || 0),
    Math.max(0, Number(maxShiftDamageBonus) || 0)
  );
  const surpriseBonus = surprise ? RULES.surpriseDamageBonus : 0;
  const manBonus = Number(manifestationDamageBonus) || 0;
  const sitBonus = Number(situationalDamageBonus) || 0;

  const total = Math.max(
    0,
    diceTotal + attributeBonus + flatBonus + shiftBonus + surpriseBonus + manBonus + sitBonus
  );

  return {
    total,
    weaponRollTotal: diceTotal,
    attributeBonus,
    flatDamageBonus: flatBonus,
    shiftBonus,
    surpriseBonus,
    manifestationDamageBonus: manBonus,
    situationalDamageBonus: sitBonus
  };
}

/**
 * Classifica o dano total na maior consequência alcançada pelos limiares do alvo.
 * Um golpe não preenche consequências intermediárias; dano < Leve => null.
 */
export function classifyConsequence(damageTotal, thresholds) {
  const dmg = Number(damageTotal) || 0;
  const light = Number(thresholds?.light ?? 6);
  const moderate = Number(thresholds?.moderate ?? 9);
  const severe = Number(thresholds?.severe ?? 12);

  if (dmg < light) return null;
  if (dmg >= severe) return "severe";
  if (dmg >= moderate) return "moderate";
  return "light";
}

/**
 * Gera a prévia de consequência no alvo (incluindo regra especial de Figurantes NPC).
 */
export function evaluateTargetConsequencePreview(targetActor, damageTotal, damageType = "physical") {
  if (!targetActor) return null;

  let thresholds;
  if (targetActor.type === "npc") {
    thresholds = targetActor.system?.thresholds?.[damageType] ?? { light: 6, moderate: 9, severe: 12 };
  } else {
    const derivedThresholds = targetActor.system?.derived?.thresholds?.[damageType];
    if (derivedThresholds) {
      thresholds = derivedThresholds;
    } else {
      const attrVal = damageType === "mental"
        ? (targetActor.system?.attributes?.spirit ?? 0)
        : (targetActor.system?.attributes?.physical ?? 0);
      thresholds = calculateThresholds(attrVal);
    }
  }

  const severity = classifyConsequence(damageTotal, thresholds);
  const isExtra = targetActor.type === "npc" && targetActor.system?.npc?.category === "extra";

  if (isExtra) {
    const resistance = targetActor.system?.npc?.resistance ?? "moderate";
    const sevIdx = severity ? CONSEQUENCE_SLOTS.indexOf(severity) : -1;
    const resIdx = CONSEQUENCE_SLOTS.indexOf(resistance);
    const incapacitatesExtra = sevIdx >= 0 && sevIdx >= resIdx;
    return {
      severity,
      thresholds,
      isExtra: true,
      extraResistance: resistance,
      incapacitatesExtra
    };
  }

  return {
    severity,
    thresholds,
    isExtra: false,
    extraResistance: null,
    incapacitatesExtra: false
  };
}

/**
 * Calcula prévia do bônus de ataque e fórmula de dano de uma arma pertencente a um ator.
 */
export function computeWeaponPreview(actor, weapon) {
  const sys = weapon?.system ?? {};
  const isNpc = actor?.type === "npc";

  let attackBonus = 0;
  let offensiveAttributeValue = 0;
  let usesAttributeInDamage = Boolean(sys.usesAttributeInDamage);

  if (isNpc) {
    attackBonus = Number(sys.attackBonus ?? 0) || 0;
    usesAttributeInDamage = false;
  } else if (actor?.type === "character") {
    const attrVal = Number(actor.system?.attributes?.[sys.attributeId] ?? 0) || 0;
    const skillVal = Number(actor.system?.skills?.[sys.skillId] ?? 0) || 0;
    attackBonus = attrVal + skillVal;
    offensiveAttributeValue = attrVal;
    if (sys.damageType === "mental" && (sys.attributeId === "physical" || sys.attributeId === "reflexes")) {
      usesAttributeInDamage = false;
    }
  }

  const damageFlat = (usesAttributeInDamage ? offensiveAttributeValue : 0) + (Number(sys.flatDamageBonus) || 0);
  const dice = (sys.damageFormula || "1d4").trim();
  const damagePreview = damageFlat === 0
    ? dice
    : `${dice} ${damageFlat > 0 ? `+ ${damageFlat}` : `- ${Math.abs(damageFlat)}`}`;

  return {
    attackBonus,
    attackFormula: buildCheckFormula([attackBonus]),
    offensiveAttributeValue,
    usesAttributeInDamage,
    damageDice: dice,
    damageFlat,
    damagePreview
  };
}

/* ============================================================================
 * Adapters Foundry VTT v14 (foundry.dice.Roll + ChatMessage#applyMode)
 * ============================================================================ */

function getConfiguredMaxShiftBonus() {
  try {
    const val = game.settings?.get(SYSTEM_ID, "maxShiftDamageBonus");
    if (Number.isFinite(Number(val))) return Math.max(0, Math.trunc(Number(val)));
  } catch {
    // Fallback para default quando setting ainda não registrada (ex.: testes)
  }
  return RULES.maxShiftDamageBonus;
}

function extractDieFaces(roll) {
  const faces = [];
  for (const die of roll.dice ?? []) {
    for (const res of die.results ?? []) {
      if (res.active !== false) faces.push(res.result);
    }
  }
  return faces;
}

/**
 * Executa o fluxo completo de ataque da Fase C:
 * 1. Valida alcance abstrato;
 * 2. Calcula Defesa do alvo (com armadura aplicável e manifestações defensivas);
 * 3. Rola ataque 2d6 com `Roll` real do Foundry;
 * 4. Se acertou (ou modo sem alvo com rolagem de dano), rola dados de dano com `Roll` real;
 * 5. Classifica consequência prevista e publica card adaptado ao chat respeitando privacidade de NPC.
 */
export async function rollWeaponAttack(
  actor,
  weapon,
  {
    targetActor = null,
    targetToken = null,
    targetRange = null,
    gmRangeOverride = false,
    armorApplicable = true,
    defenseOverride = null,
    surprise = false,
    flankBonus = 0,
    situationalAttackBonus = 0,
    situationalDamageBonus = 0,
    rollDamageOnNoTarget = true,
    messageMode = null,
    rollMode = null
  } = {}
) {
  if (!actor || !weapon) {
    throw new Error("rollWeaponAttack requer Actor e Item weapon válidos.");
  }

  const sys = weapon.system;
  const effectiveRange = sys.range || "immediate";
  const chosenRange = targetRange || effectiveRange;
  const rangeEval = evaluateRange(effectiveRange, chosenRange, { gmOverride: gmRangeOverride });

  if (!rangeEval.feasible) {
    ui.notifications.warn(game.i18n.localize("ECHOES.Combat.outOfRangeBlocked"));
    return null;
  }

  const isNpc = actor.type === "npc";
  const preview = computeWeaponPreview(actor, weapon);

  // Modificadores ativos de Manifestações de ataque e dano (apenas PC por padrão; NPC usa bônus prontos)
  const items = Array.from(actor.items ?? []);
  const attackMods = isNpc
    ? { total: 0, applied: [], suppressed: [] }
    : resolveStackedModifiers(
        collectActiveManifestationModifiers(items, {
          effectTypes: ["attackBonus"],
          attributeId: sys.attributeId,
          skillId: sys.skillId
        })
      );

  const damageMods = isNpc
    ? { total: 0, applied: [], suppressed: [] }
    : resolveStackedModifiers(
        collectActiveManifestationModifiers(items, {
          effectTypes: ["damageBonus"],
          attributeId: sys.attributeId,
          skillId: sys.skillId
        })
      );

  const clampedFlank = Math.max(0, Math.min(2, Math.trunc(Number(flankBonus) || 0)));
  const sitAtk = Math.trunc(Number(situationalAttackBonus) || 0);
  const sitDmg = Math.trunc(Number(situationalDamageBonus) || 0);

  // Monta fórmula de ataque
  const attackTerms = isNpc
    ? [preview.attackBonus, rangeEval.penalty, clampedFlank, sitAtk]
    : [
        Number(actor.system.attributes[sys.attributeId] ?? 0),
        Number(actor.system.skills[sys.skillId] ?? 0),
        rangeEval.penalty,
        clampedFlank,
        attackMods.total,
        sitAtk
      ];

  const attackFormula = buildCheckFormula(attackTerms);
  const attackRoll = new foundry.dice.Roll(attackFormula);
  await attackRoll.evaluate();
  const attackFaces = extractDieFaces(attackRoll);

  // Defesa do alvo e acerto
  const maxShiftBonus = getConfiguredMaxShiftBonus();
  const targetDefenseInfo = targetActor
    ? resolveTargetDefense(targetActor, {
        damageType: sys.damageType,
        weaponCategory: sys.category,
        armorApplicable,
        defenseOverride
      })
    : null;

  const hitInfo = calculateHit({
    attackTotal: attackRoll.total,
    targetDefense: targetDefenseInfo?.total ?? null,
    maxShiftDamageBonus: maxShiftBonus
  });

  // Breakdown de ataque
  const attackBreakdown = [];
  if (isNpc) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Items.npcAttackBonus"),
      signed: formatSigned(preview.attackBonus)
    });
  } else {
    attackBreakdown.push({
      label: game.i18n.localize(`ECHOES.Attributes.${sys.attributeId}.label`),
      signed: formatSigned(actor.system.attributes[sys.attributeId] ?? 0)
    });
    attackBreakdown.push({
      label: game.i18n.localize(`ECHOES.Skills.${sys.skillId}`),
      signed: formatSigned(actor.system.skills[sys.skillId] ?? 0)
    });
  }
  if (rangeEval.penalty) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Combat.rangePenalty"),
      signed: formatSigned(rangeEval.penalty),
      isPenalty: true
    });
  }
  if (clampedFlank > 0) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Combat.flankBonus"),
      signed: formatSigned(clampedFlank)
    });
  }
  for (const mod of attackMods.applied) {
    attackBreakdown.push({
      label: mod.label,
      signed: formatSigned(mod.value),
      isGift: true
    });
  }
  if (sitAtk !== 0) {
    attackBreakdown.push({
      label: game.i18n.localize("ECHOES.Rolls.situationalBonus"),
      signed: formatSigned(sitAtk)
    });
  }

  // Rola dano se acertou (ou se rolagem sem alvo com dano habilitado)
  let damageRoll = null;
  let damageFaces = [];
  let damageCalc = null;
  let damageBreakdown = [];
  let consequencePreview = null;

  const shouldRollDamage = hitInfo.hit === true || (!hitInfo.hasTarget && rollDamageOnNoTarget);
  if (shouldRollDamage) {
    const diceFormula = (sys.damageFormula || "1d4").trim();
    damageRoll = new foundry.dice.Roll(diceFormula);
    await damageRoll.evaluate();
    damageFaces = extractDieFaces(damageRoll);

    damageCalc = calculateDamage({
      weaponRollTotal: damageRoll.total,
      offensiveAttributeValue: preview.offensiveAttributeValue,
      usesAttributeInDamage: preview.usesAttributeInDamage,
      damageType: sys.damageType,
      attributeId: sys.attributeId,
      flatDamageBonus: sys.flatDamageBonus,
      shifts: hitInfo.shifts,
      maxShiftDamageBonus: maxShiftBonus,
      surprise,
      manifestationDamageBonus: damageMods.total,
      situationalDamageBonus: sitDmg
    });

    damageBreakdown.push({
      label: `${game.i18n.localize("ECHOES.Combat.weaponDice")} (${diceFormula})`,
      signed: `${damageCalc.weaponRollTotal}`
    });
    if (damageCalc.attributeBonus !== 0) {
      damageBreakdown.push({
        label: game.i18n.localize(`ECHOES.Attributes.${sys.attributeId}.label`),
        signed: formatSigned(damageCalc.attributeBonus)
      });
    }
    if (damageCalc.flatDamageBonus !== 0) {
      damageBreakdown.push({
        label: game.i18n.localize("ECHOES.Items.flatDamageBonus"),
        signed: formatSigned(damageCalc.flatDamageBonus)
      });
    }
    if (damageCalc.shiftBonus > 0) {
      damageBreakdown.push({
        label: `${game.i18n.localize("ECHOES.Rolls.shifts")} (máx. +${maxShiftBonus})`,
        signed: formatSigned(damageCalc.shiftBonus)
      });
    }
    if (damageCalc.surpriseBonus > 0) {
      damageBreakdown.push({
        label: game.i18n.localize("ECHOES.Combat.surprise"),
        signed: formatSigned(damageCalc.surpriseBonus),
        isGift: true
      });
    }
    for (const mod of damageMods.applied) {
      damageBreakdown.push({
        label: mod.label,
        signed: formatSigned(mod.value),
        isGift: true
      });
    }
    if (damageCalc.situationalDamageBonus !== 0) {
      damageBreakdown.push({
        label: game.i18n.localize("ECHOES.Rolls.situationalBonus"),
        signed: formatSigned(damageCalc.situationalDamageBonus)
      });
    }

    if (targetActor) {
      consequencePreview = evaluateTargetConsequencePreview(targetActor, damageCalc.total, sys.damageType);
    }
  }

  // Privacidade: não vazar Defesa/Limiares exatos de NPC secreto para jogadores sem permissão OBSERVER
  const canRevealTargetStats = targetActor
    ? (game.user.isGM || targetActor.testUserPermission(game.user, "OBSERVER"))
    : false;

  const targetName = targetToken?.name ?? targetActor?.name ?? null;
  const consequenceLabel = consequencePreview?.severity
    ? game.i18n.localize(`ECHOES.Consequences.${consequencePreview.severity}`)
    : null;

  const activeMessageMode = messageMode || rollMode || getCurrentMessageMode();
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/attack-card.hbs",
    {
      actorName: actor.name,
      actorImg: actor.img,
      weaponName: weapon.name,
      weaponImg: weapon.img,
      damageType: sys.damageType,
      damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${sys.damageType}`),
      targetRangeLabel: game.i18n.localize(`ECHOES.Ranges.${chosenRange}`),
      weaponRangeLabel: game.i18n.localize(`ECHOES.Ranges.${effectiveRange}`),
      hasTarget: Boolean(targetActor),
      targetName,
      canRevealTargetStats,
      defenseLabel: game.i18n.localize(
        sys.damageType === "mental" ? "ECHOES.Header.mentalDefense" : "ECHOES.Header.physicalDefense"
      ),
      targetDefenseInfo,
      attackFormula,
      attackFaces,
      attackTotal: attackRoll.total,
      attackBreakdown,
      hitInfo,
      surprise,
      hasDamage: Boolean(damageCalc),
      damageFaces,
      damageCalc,
      damageBreakdown,
      consequencePreview,
      consequenceLabel,
      extraResistanceLabel: consequencePreview?.extraResistance
        ? game.i18n.localize(`ECHOES.Consequences.${consequencePreview.extraResistance}`)
        : null
    }
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: damageRoll ? [attackRoll, damageRoll] : [attackRoll],
      content,
      flags: {
        echoes: {
          cardType: "attack",
          actorId: actor.id,
          weaponId: weapon.id,
          targetActorUuid: targetActor?.uuid ?? null,
          targetTokenUuid: targetToken?.uuid ?? null,
          hit: hitInfo.hit,
          shifts: hitInfo.shifts,
          damageTotal: damageCalc?.total ?? null,
          damageType: sys.damageType,
          predictedSeverity: consequencePreview?.severity ?? null
        }
      }
    },
    activeMessageMode
  );

  return { attackRoll, damageRoll, hitInfo, damageCalc, consequencePreview, message };
}

/**
 * Rola dano manual de uma arma (SPEC seção 6.6 e 18: botão "Rolar dano" para uso manual).
 */
export async function rollWeaponDamageManual(
  actor,
  weapon,
  {
    shifts = 0,
    surprise = false,
    situationalDamageBonus = 0,
    messageMode = null,
    rollMode = null
  } = {}
) {
  if (!actor || !weapon) return null;

  const sys = weapon.system;
  const preview = computeWeaponPreview(actor, weapon);
  const maxShiftBonus = getConfiguredMaxShiftBonus();

  const diceFormula = (sys.damageFormula || "1d4").trim();
  const damageRoll = new foundry.dice.Roll(diceFormula);
  await damageRoll.evaluate();
  const damageFaces = extractDieFaces(damageRoll);

  const damageCalc = calculateDamage({
    weaponRollTotal: damageRoll.total,
    offensiveAttributeValue: preview.offensiveAttributeValue,
    usesAttributeInDamage: preview.usesAttributeInDamage,
    damageType: sys.damageType,
    attributeId: sys.attributeId,
    flatDamageBonus: sys.flatDamageBonus,
    shifts,
    maxShiftDamageBonus: maxShiftBonus,
    surprise,
    situationalDamageBonus
  });

  const damageBreakdown = [
    {
      label: `${game.i18n.localize("ECHOES.Combat.weaponDice")} (${diceFormula})`,
      signed: `${damageCalc.weaponRollTotal}`
    }
  ];
  if (damageCalc.attributeBonus !== 0) {
    damageBreakdown.push({
      label: game.i18n.localize(`ECHOES.Attributes.${sys.attributeId}.label`),
      signed: formatSigned(damageCalc.attributeBonus)
    });
  }
  if (damageCalc.flatDamageBonus !== 0) {
    damageBreakdown.push({
      label: game.i18n.localize("ECHOES.Items.flatDamageBonus"),
      signed: formatSigned(damageCalc.flatDamageBonus)
    });
  }
  if (damageCalc.shiftBonus > 0) {
    damageBreakdown.push({
      label: `${game.i18n.localize("ECHOES.Rolls.shifts")} (máx. +${maxShiftBonus})`,
      signed: formatSigned(damageCalc.shiftBonus)
    });
  }
  if (damageCalc.surpriseBonus > 0) {
    damageBreakdown.push({
      label: game.i18n.localize("ECHOES.Combat.surprise"),
      signed: formatSigned(damageCalc.surpriseBonus),
      isGift: true
    });
  }
  if (damageCalc.situationalDamageBonus !== 0) {
    damageBreakdown.push({
      label: game.i18n.localize("ECHOES.Rolls.situationalBonus"),
      signed: formatSigned(damageCalc.situationalDamageBonus)
    });
  }

  const activeMessageMode = messageMode || rollMode || getCurrentMessageMode();
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/chat/damage-card.hbs",
    {
      actorName: actor.name,
      actorImg: actor.img,
      weaponName: weapon.name,
      weaponImg: weapon.img,
      damageTypeLabel: game.i18n.localize(`ECHOES.DamageTypes.${sys.damageType}`),
      damageFaces,
      damageCalc,
      damageBreakdown
    }
  );

  const message = await createEchoesChatMessage(
    {
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      rolls: [damageRoll],
      content,
      flags: {
        echoes: {
          cardType: "damageManual",
          actorId: actor.id,
          weaponId: weapon.id,
          damageTotal: damageCalc.total,
          damageType: sys.damageType
        }
      }
    },
    activeMessageMode
  );

  return { damageRoll, damageCalc, message };
}
