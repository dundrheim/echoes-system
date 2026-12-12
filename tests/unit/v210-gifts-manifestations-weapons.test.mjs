import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  MANIFESTATION_ACTIVATIONS,
  MANIFESTATION_DURATION_OPTIONS,
  normalizeManifestationActivation,
  normalizeManifestationDuration
} from "../../module/constants.mjs";
import {
  collectWeaponAttackManifestations,
  computeAttackPdRerollCardState,
  computeWeaponPreview,
  resolveWeaponAttackBonus,
  resolveWeaponAttackManifestationModifiers
} from "../../module/services/combat.mjs";
import {
  getIntensityLabel,
  resolveEffectIntensityBonus,
  resolveEffectPmCost,
  sanitizeCustomIntensityValue
} from "../../module/services/effects-catalog.mjs";
import {
  calculateSuggestedPMCost,
  classifyManifestationActivation
} from "../../module/services/gifts.mjs";
import { collectActiveManifestationModifiers } from "../../module/services/modifiers.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function makeAgentWithAmplifyTests() {
  const giftActive = { id: "g1", type: "gift", name: "Olho de Águia", system: { active: true, degree: 3 } };
  const giftInactive = { id: "g2", type: "gift", name: "Dom Desativado", system: { active: false, degree: 2 } };

  const manRanged2 = {
    id: "m_ranged",
    type: "manifestation",
    name: "Mira Sobrenatural",
    system: {
      schemaVersion: 5,
      giftId: "g1",
      active: true,
      effectInstances: [
        {
          id: "e_r2",
          type: "amplifyTest",
          enabled: true,
          config: { intensity: "major", bonus: 2, skillId: "ranged", scope: "tiros de precisão" }
        }
      ]
    }
  };
  const manRef1 = {
    id: "m_ref",
    type: "manifestation",
    name: "Reflexo Focado",
    system: {
      schemaVersion: 5,
      giftId: "g1",
      active: true,
      effectInstances: [
        {
          id: "e_ref1",
          type: "amplifyTest",
          enabled: true,
          config: { intensity: "minor", bonus: 1, attributeId: "reflexes" }
        }
      ]
    }
  };
  const manStackable = {
    id: "m_stack",
    type: "manifestation",
    name: "Sinergia GM",
    system: {
      schemaVersion: 5,
      giftId: "g1",
      active: true,
      effectInstances: [
        {
          id: "e_st1",
          type: "amplifyTest",
          enabled: true,
          config: { intensity: "minor", bonus: 1, skillId: "ranged", gmAllowStack: true }
        }
      ]
    }
  };
  const manInactive = {
    id: "m_off",
    type: "manifestation",
    name: "Desativada",
    system: {
      schemaVersion: 5,
      giftId: "g1",
      active: false,
      effectInstances: [
        { id: "e_off", type: "amplifyTest", enabled: true, config: { intensity: "extreme", bonus: 3, skillId: "ranged" } }
      ]
    }
  };
  const manParentOff = {
    id: "m_parent_off",
    type: "manifestation",
    name: "Dom Pai Inativo",
    system: {
      schemaVersion: 5,
      giftId: "g2",
      active: true,
      effectInstances: [
        { id: "e_poff", type: "amplifyTest", enabled: true, config: { intensity: "extreme", bonus: 3, skillId: "ranged" } }
      ]
    }
  };
  const manMeleeOnly = {
    id: "m_melee",
    type: "manifestation",
    name: "Golpe Preciso",
    system: {
      schemaVersion: 5,
      giftId: "g1",
      active: true,
      effectInstances: [
        { id: "e_melee", type: "amplifyTest", enabled: true, config: { intensity: "major", bonus: 2, skillId: "melee" } }
      ]
    }
  };
  const manUnscoped = {
    id: "m_unscoped",
    type: "manifestation",
    name: "Sem Escopo",
    system: {
      schemaVersion: 5,
      giftId: "g1",
      active: true,
      effectInstances: [
        { id: "e_un", type: "amplifyTest", enabled: true, config: { intensity: "extreme", bonus: 3 } }
      ]
    }
  };

  return {
    type: "character",
    system: {
      attributes: { physical: 2, reflexes: 3, intellect: 2, presence: 1, spirit: 2 },
      skills: { ranged: 3, melee: 2 }
    },
    items: [giftActive, giftInactive, manRanged2, manRef1, manStackable, manInactive, manParentOff, manMeleeOnly, manUnscoped]
  };
}

describe("Bloco A — Amplificar Teste em Armas e Bônus de Ataque Individual", () => {
  it("A1: coleta apenas Manifestações Amplificar Teste ativas e elegíveis para a arma e respeita seleção/não-acúmulo/deduplicação", () => {
    const agent = makeAgentWithAmplifyTests();
    const pistol = {
      id: "wpn_1",
      type: "weapon",
      name: "Pistola de Serviço",
      system: { attributeId: "reflexes", skillId: "ranged", category: "firearm", damageFormula: "2d8", flatDamageBonus: 1, lethality: 5, attackBonus: 0 }
    };

    const eligible = collectWeaponAttackManifestations(agent, pistol);
    expect(eligible.map((m) => m.sourceId)).toEqual(["m_ranged:e_r2", "m_ref:e_ref1", "m_stack:e_st1"]);

    // Não selecionada -> 0 (nunca aplica automaticamente por trás do diálogo)
    const noneSelected = resolveWeaponAttackManifestationModifiers(agent, pistol, { selectedManifestationIds: [] });
    expect(noneSelected.total).toBe(0);
    expect(noneSelected.applied).toHaveLength(0);

    // Uma selecionada -> aplica +2 uma única vez (mesmo com ID duplicado no payload!)
    const oneSelected = resolveWeaponAttackManifestationModifiers(agent, pistol, {
      selectedManifestationIds: ["m_ranged:e_r2", "m_ranged:e_r2"]
    });
    expect(oneSelected.total).toBe(2);
    expect(oneSelected.applied).toHaveLength(1);
    expect(oneSelected.applied[0].label).toBe("Mira Sobrenatural");

    // Duas não acumuláveis selecionadas (+2 e +1) -> prevalece a maior (+2), +1 suprimida
    const twoNonStack = resolveWeaponAttackManifestationModifiers(agent, pistol, {
      selectedManifestationIds: ["m_ranged:e_r2", "m_ref:e_ref1"]
    });
    expect(twoNonStack.total).toBe(2);
    expect(twoNonStack.applied).toHaveLength(1);
    expect(twoNonStack.suppressed).toHaveLength(1);

    // Com exceção gmAllowStack -> acumula (+2 + +1 = +3)
    const withGmStack = resolveWeaponAttackManifestationModifiers(agent, pistol, {
      selectedManifestationIds: ["m_ranged:e_r2", "m_stack:e_st1"]
    });
    expect(withGmStack.total).toBe(3);
    expect(withGmStack.applied).toHaveLength(2);

    // Testes convencionais preservados via collectActiveManifestationModifiers
    const conventional = collectActiveManifestationModifiers(agent.items, {
      effectTypes: ["testBonus", "effectiveAttribute"],
      attributeId: "reflexes",
      skillId: "ranged"
    });
    expect(conventional.map((m) => m.sourceId)).toEqual(["m_ranged:e_r2", "m_ref:e_ref1", "m_stack:e_st1"]);
  });

  it("A2: Bônus de Ataque individual (positivo, negativo, zero e legado ausente/null) afeta apenas acerto, nunca dano/Letalidade, e preserva NPCs e rerrolagens", () => {
    expect(resolveWeaponAttackBonus({ system: {} })).toBe(0);
    expect(resolveWeaponAttackBonus({ system: { attackBonus: null } })).toBe(0);
    expect(resolveWeaponAttackBonus({ system: { attackBonus: "" } })).toBe(0);
    expect(resolveWeaponAttackBonus({ system: { attackBonus: 0 } })).toBe(0);
    expect(resolveWeaponAttackBonus({ system: { attackBonus: 2 } })).toBe(2);
    expect(resolveWeaponAttackBonus({ system: { attackBonus: -3 } })).toBe(-3);

    const pc = {
      type: "character",
      system: { attributes: { physical: 2, reflexes: 3 }, skills: { melee: 3, ranged: 2 } },
      items: []
    };

    const baseWeapon = {
      type: "weapon",
      system: { attributeId: "physical", skillId: "melee", damageFormula: "2d6", flatDamageBonus: 1, lethality: 4 }
    };
    const posWeapon = { ...baseWeapon, system: { ...baseWeapon.system, attackBonus: 2 } };
    const negWeapon = { ...baseWeapon, system: { ...baseWeapon.system, attackBonus: -2 } };
    const zeroWeapon = { ...baseWeapon, system: { ...baseWeapon.system, attackBonus: 0 } };

    // Sem campo -> 0 (2 + 3 = 5)
    expect(computeWeaponPreview(pc, baseWeapon)).toMatchObject({
      weaponAttackBonus: 0,
      attackBonus: 5,
      attackFormula: "2d10 + 5",
      damagePreview: "2d6 + 1",
      effectiveLethality: 4
    });

    // Positivo +2 -> 2 + 3 + 2 = 7 (dano e letalidade inalterados!)
    expect(computeWeaponPreview(pc, posWeapon)).toMatchObject({
      weaponAttackBonus: 2,
      attackBonus: 7,
      attackFormula: "2d10 + 7",
      damagePreview: "2d6 + 1",
      effectiveLethality: 4
    });

    // Negativo -2 -> 2 + 3 - 2 = 3 (dano e letalidade inalterados!)
    expect(computeWeaponPreview(pc, negWeapon)).toMatchObject({
      weaponAttackBonus: -2,
      attackBonus: 3,
      attackFormula: "2d10 + 3",
      damagePreview: "2d6 + 1",
      effectiveLethality: 4
    });

    // Zero -> 5
    expect(computeWeaponPreview(pc, zeroWeapon).attackBonus).toBe(5);

    // NPC preserva bônus pronto único (sem somar atributo/skill)
    const npc = { type: "npc", system: {} };
    expect(computeWeaponPreview(npc, { type: "weapon", system: { attackBonus: 4, damageFormula: "1d8", flatDamageBonus: 0, lethality: 5 } })).toMatchObject({
      weaponAttackBonus: 4,
      attackBonus: 4,
      attackFormula: "2d10 + 4"
    });

    // Rerrolagem de ataque (PD) preserva fórmula e breakdown originais (com Bônus de Ataque e Amplificar Teste)
    const originalCard = {
      hasTarget: true,
      damageType: "physical",
      weaponCategory: "firearm",
      armorApplicable: true,
      effectiveLethality: 5,
      weaponFlatDamageBonus: 1,
      damageModsTotal: 0,
      situationalDamageBonus: 0,
      attackFormula: "2d6 + 9",
      attackBreakdown: [
        { label: "Reflexos", signed: "+3" },
        { label: "Pontaria", signed: "+2" },
        { label: "Bônus de Ataque", signed: "+2" },
        { label: "Mira Sobrenatural", signed: "+2", isGift: true }
      ],
      targetDefenseInfo: { total: 12 },
      hitInfo: { hasTarget: true, hit: false, shifts: 0, shiftDamageBonus: 0 }
    };
    const rerolled = computeAttackPdRerollCardState({
      card: originalCard,
      newAttackTotal: 15,
      newAttackFaces: [3, 3]
    });
    expect(rerolled.card.attackFormula).toBe("2d6 + 9");
    expect(rerolled.card.attackBreakdown).toEqual(originalCard.attackBreakdown);
    expect(rerolled.hitInfo.hit).toBe(true);
    expect(rerolled.hitInfo.shifts).toBe(3);
  });
});

describe("Bloco B — Intensidade Personalizada, Ativação, Duração e Calculadora de PM", () => {
  it("B1: valida e persiste intensidade personalizada sem teto artificial, aplica em efeitos mecânicos e preserva intensidades predefinidas", () => {
    expect(sanitizeCustomIntensityValue("5")).toEqual({ valid: true, value: 5 });
    expect(sanitizeCustomIntensityValue("-2")).toEqual({ valid: true, value: -2 });
    expect(sanitizeCustomIntensityValue(0)).toEqual({ valid: true, value: 0 });
    expect(sanitizeCustomIntensityValue(12)).toEqual({ valid: true, value: 12 });
    expect(sanitizeCustomIntensityValue("", { fallback: 2 })).toEqual({ valid: false, value: 2 });
    expect(sanitizeCustomIntensityValue("abc", { fallback: 1 })).toEqual({ valid: false, value: 1 });
    expect(sanitizeCustomIntensityValue("2.5", { fallback: 1 })).toEqual({ valid: false, value: 1 });
    expect(sanitizeCustomIntensityValue(NaN, { fallback: 3 })).toEqual({ valid: false, value: 3 });

    // Predefinidas preservadas
    expect(resolveEffectIntensityBonus({ intensity: "minor", bonus: 99 })).toBe(1);
    expect(resolveEffectIntensityBonus({ intensity: "major", bonus: 0 })).toBe(2);
    expect(resolveEffectIntensityBonus({ intensity: "extreme", bonus: 0 })).toBe(3);
    // Personalizada usa valor numérico livre (ex.: +5 ou -1)
    expect(resolveEffectIntensityBonus({ intensity: "custom", bonus: 5 })).toBe(5);
    expect(resolveEffectIntensityBonus({ intensity: "custom", bonus: -1 })).toBe(-1);

    // Rótulo de intensidade personalizada
    expect(getIntensityLabel("custom", ["amplifyTest"])).toBe("Personalizada");
    expect(getIntensityLabel("custom", ["amplifyTest"], { customValue: 5 })).toBe("Personalizada (+5)");
    expect(getIntensityLabel("custom", ["amplifyTest"], { customValue: -1 })).toBe("Personalizada (-1)");

    // Aplicado nos efeitos mecânicos (ex.: Amplificar Teste com intensidade personalizada +5)
    const items = [
      { id: "g1", type: "gift", system: { active: true } },
      {
        id: "m1",
        type: "manifestation",
        name: "Precisão Sobrenatural",
        system: {
          schemaVersion: 5,
          giftId: "g1",
          active: true,
          effectInstances: [
            { id: "e1", type: "amplifyTest", enabled: true, config: { intensity: "custom", bonus: 5, skillId: "ranged" } }
          ]
        }
      }
    ];
    const mods = collectActiveManifestationModifiers(items, { effectTypes: ["testBonus"], skillId: "ranged" });
    expect(mods).toHaveLength(1);
    expect(mods[0].value).toBe(5);
  });

  it("B2 & B3: consolida opções redundantes de Ativação e Duração mantendo aliases legados com equivalência exata de comportamento e custo", () => {
    expect(MANIFESTATION_ACTIVATIONS).toEqual(["action", "movement", "reaction", "passive"]);
    expect(MANIFESTATION_DURATION_OPTIONS).toEqual(["instant", "round", "scene", "sustained", "permanent", "custom"]);

    // Aliases de Ativação
    expect(normalizeManifestationActivation("free")).toBe("passive");
    expect(normalizeManifestationActivation("automatic")).toBe("passive");
    expect(normalizeManifestationActivation("special")).toBe("action");
    expect(classifyManifestationActivation({ activation: "free" })).toMatchObject({ raw: "passive", category: "passive", consumesAction: false });
    expect(classifyManifestationActivation({ activation: "automatic" })).toMatchObject({ raw: "passive", category: "passive", consumesAction: false });
    expect(classifyManifestationActivation({ activation: "special" })).toMatchObject({ raw: "action", category: "active", consumesAction: true });

    // Aliases de Duração
    expect(normalizeManifestationDuration("continuous")).toBe("permanent");
    expect(normalizeManifestationDuration("extended")).toBe("permanent");
    expect(normalizeManifestationDuration("instantaneous")).toBe("instant");
    expect(normalizeManifestationDuration("sustained")).toBe("sustained");

    // Equivalência exata de custo na calculadora para Manifestações legadas
    const baseEffect = [{ id: "e1", type: "amplifyDamage", enabled: true, config: { intensity: "minor" } }];
    expect(calculateSuggestedPMCost({ effectInstances: baseEffect, dimensions: { activation: "free" } }).sugerido)
      .toBe(calculateSuggestedPMCost({ effectInstances: baseEffect, dimensions: { activation: "passive" } }).sugerido);
    expect(calculateSuggestedPMCost({ effectInstances: baseEffect, dimensions: { activation: "automatic" } }).sugerido)
      .toBe(calculateSuggestedPMCost({ effectInstances: baseEffect, dimensions: { activation: "passive" } }).sugerido);
    expect(calculateSuggestedPMCost({ effectInstances: baseEffect, dimensions: { activation: "special" } }).sugerido)
      .toBe(calculateSuggestedPMCost({ effectInstances: baseEffect, dimensions: { activation: "action" } }).sugerido);

    expect(calculateSuggestedPMCost({ effectInstances: baseEffect, dimensions: { duration: "continuous" } }).sugerido)
      .toBe(calculateSuggestedPMCost({ effectInstances: baseEffect, dimensions: { duration: "permanent" } }).sugerido);
    expect(calculateSuggestedPMCost({ effectInstances: baseEffect, dimensions: { duration: "extended" } }).sugerido)
      .toBe(calculateSuggestedPMCost({ effectInstances: baseEffect, dimensions: { duration: "permanent" } }).sugerido);
  });

  it("B4: calculadora de PM recalcula todos os parâmetros, respeita regra/aviso de intensidade personalizada e jamais sobrescreve pmCost do GM", () => {
    // Regra existente para intensidade personalizada coincidente (1/2/3 em efeito numérico)
    expect(resolveEffectPmCost("amplifyDamage", "custom", { customValue: 2 })).toMatchObject({ cost: 3, hasRule: true });
    // Sem regra para valor fora do convencional (ex.: +5): não inventa fórmula e sinaliza hasRule: false
    expect(resolveEffectPmCost("amplifyDamage", "custom", { customValue: 5 })).toMatchObject({ cost: 0, hasRule: false });

    const man = {
      pmCost: 7, // Custo personalizado pelo GM
      activation: "reaction",
      effectInstances: [
        { id: "e1", type: "amplifyTest", enabled: true, config: { intensity: "custom", bonus: 5, skillId: "ranged" } }
      ],
      dimensions: { range: "short", area: "small", duration: "sustained" },
      pmCalculator: { controlTier: "refined", versatilityTier: "broad", limitationTier: "none" }
    };
    const res = calculateSuggestedPMCost(man);
    // 0 (custom +5 sem regra) + 1 (alcance) + 1 (área) + 1 (sustentada) + 1 (reação) + 1 (controle) + 1 (versatilidade) = 6
    expect(res.sugerido).toBe(6);
    expect(res.hasCustomIntensityWithoutRule).toBe(true);
    // Jamais muta pmCost manual do GM
    expect(man.pmCost).toBe(7);

    // Recálculo mesmo antes de adicionar efeito quando há dimensões configuradas (não fica preso em 0)
    const noEffectsWithDims = calculateSuggestedPMCost({
      effectInstances: [],
      dimensions: { range: "short", duration: "permanent" },
      activation: "passive"
    });
    expect(noEffectsWithDims.sugerido).toBe(5); // +1 alcance +2 permanente +2 passiva
  });
});

describe("Validação de Templates e Contratos de UI (Blocos A, B e C)", () => {
  it("expõe checkbox de Manifestações em attack.hbs, Bônus de Ataque em weapon.hbs, intensidade condicional + reatividade PM em manifestation.hbs/item-sheet.mjs e expansão individual em character-gifts.hbs", () => {
    const attackTpl = fs.readFileSync(path.join(REPO_ROOT, "templates/dialogs/attack.hbs"), "utf8");
    const weaponTpl = fs.readFileSync(path.join(REPO_ROOT, "templates/item/weapon.hbs"), "utf8");
    const manTpl = fs.readFileSync(path.join(REPO_ROOT, "templates/item/manifestation.hbs"), "utf8");
    const itemSheetSrc = fs.readFileSync(path.join(REPO_ROOT, "module/sheets/item-sheet.mjs"), "utf8");
    const giftsTpl = fs.readFileSync(path.join(REPO_ROOT, "templates/actor/parts/character-gifts.hbs"), "utf8");
    const charSheetSrc = fs.readFileSync(path.join(REPO_ROOT, "module/sheets/character-sheet.mjs"), "utf8");

    expect(attackTpl).toContain('name="attackManifestationIds"');
    expect(attackTpl).toContain('data-testid="attack-manifestations-box"');

    expect(weaponTpl).toContain('name="system.attackBonus"');
    expect(weaponTpl).toContain('data-testid="weapon-attack-bonus-input"');

    expect(manTpl).toContain("{{#if eff.isCustomIntensity}}");
    expect(manTpl).toContain('data-effect-field="config.bonus"');
    expect(manTpl).toContain('data-testid="man-pm-custom-notice"');
    expect(itemSheetSrc).toContain("#refreshPmCalculatorFromDom");

    expect(giftsTpl).toContain('data-action="toggleManifestationExpand"');
    expect(giftsTpl).toContain('data-testid="gift-man-details-{{man.id}}"');
    expect(charSheetSrc).toContain("#expandedManifestations");
    expect(charSheetSrc).toContain("#onToggleManifestationExpand");
  });
});
