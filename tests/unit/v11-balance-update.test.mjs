import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import {
  SYSTEM_VERSION,
  RULES,
  AGENT_LEVEL_TABLE
} from "../../module/constants.mjs";
import { ECHOES_CONFIG } from "../../module/config.mjs";
import {
  calculateDefenseBase,
  calculateResistance,
  calculateThresholds,
  getAgentLevelBudgets,
  calculateCharacterDerived,
  buildAttributeRadarData
} from "../../module/services/calculations.mjs";
import {
  validateAttributeValue,
  enforceStatChangePolicy,
  validateCreationRules,
  canChangeStatInCreation,
  getDifficultyMeta
} from "../../module/services/rolls.mjs";
import { evaluateMedicineStabilize } from "../../module/services/death-saves.mjs";
import {
  EFFECT_CATALOG,
  createEffectInstance,
  getEffectDefinition,
  resolveInstanceAutomationStatus,
  searchEffectCatalog
} from "../../module/services/effects-catalog.mjs";
import {
  resolveEffectiveShiftCap,
  collectActiveManifestationModifiers
} from "../../module/services/modifiers.mjs";
import {
  calculateSuggestedPmCost,
  summarizeActorGiftModifiers
} from "../../module/services/gifts.mjs";
import {
  calculateHit,
  calculateDamage,
  resolveTargetThresholds,
  buildDamageBreakdownEntries
} from "../../module/services/combat.mjs";
import { getWeaponPresetData } from "../../module/services/ranges.mjs";
import { buildV11ShotgunMigrationUpdate } from "../../module/services/migrations.mjs";
import { calculateMomentumGain } from "../../module/services/duel-engine.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

describe("Echoes v1.1.0 — 12.1 Escala de Atributos 0–5, Progressão 1–10 e Radar Chart", () => {
  it("expande escala convencional para 0–5, permite GM 6+ e valida tabela de níveis 1–10", () => {
    expect(SYSTEM_VERSION).toBe("3.0.0");
    expect(RULES.attributeMax).toBe(5);
    expect(RULES.creationAttributeBudget).toBe(12);
    expect(RULES.creationMaxAttribute).toBe(4);

    // Convencional 0..5 aceito sem extraordinary; 6 exige GM
    for (let v = 0; v <= 5; v++) {
      expect(validateAttributeValue(v, { allowExtraordinary: false })).toBe(v);
    }
    expect(() => validateAttributeValue(6, { allowExtraordinary: false })).toThrow(RangeError);
    expect(validateAttributeValue(8, { allowExtraordinary: true })).toBe(8);

    // GM livre para 6+; jogador bloqueado em 5 -> 6
    expect(enforceStatChangePolicy({ currentValue: 5, nextValue: 6, kind: "attribute", isGM: true })).toEqual({
      allowed: true,
      code: null,
      sanitizedValue: 6
    });
    expect(enforceStatChangePolicy({ currentValue: 5, nextValue: 6, kind: "attribute", isGM: false })).toMatchObject({
      allowed: false,
      code: "exceedsConventionalMax",
      sanitizedValue: 5
    });

    // Tabela completa de progressão Níveis 1–10 (v3.0 M4: Atributos 12..17, Skills 18..36, L4 Skill 5, L6 Atributo 5)
    const table = [
      [1, 12, 18, false, false],
      [2, 13, 20, false, false],
      [3, 13, 22, false, false],
      [4, 14, 24, false, true],
      [5, 14, 26, false, true],
      [6, 15, 28, true, true],
      [7, 15, 30, true, true],
      [8, 16, 32, true, true],
      [9, 16, 34, true, true],
      [10, 17, 36, true, true]
    ];
    for (const [lvl, expectedAttr, expectedSkill, allowAttr5, allowSkill5] of table) {
      expect(AGENT_LEVEL_TABLE[lvl]).toMatchObject({
        attributeBudget: expectedAttr,
        skillBudget: expectedSkill,
        allowAttributeFive: allowAttr5,
        allowSkillFive: allowSkill5
      });
      const b = getAgentLevelBudgets(lvl);
      expect(b.attributeBudget).toBe(expectedAttr);
      expect(b.skillBudget).toBe(expectedSkill);
      expect(b.allowAttributeFive).toBe(allowAttr5);
      expect(b.allowSkillFive).toBe(allowSkill5);
    }
  });

  it("criação Nível 1–5 limita Atributos a rank 4, Nível 6+ libera Atributo rank 5", () => {
    const validL1 = { physical: 4, reflexes: 3, intellect: 2, presence: 2, spirit: 1 };
    const validSkills = { ranged: 4, perception: 3, melee: 3, athletics: 2, stealth: 2, investigation: 2, technology: 2 };
    expect(validateCreationRules(validL1, validSkills, { level: 1 }).isValid).toBe(true);

    // Atributo 5 bloqueado até o Nível 5
    const attr5 = { physical: 5, reflexes: 3, intellect: 2, presence: 1, spirit: 1 };
    const resL5 = validateCreationRules(attr5, validSkills, { attributeBudget: 14, skillBudget: 26, level: 5 });
    expect(resL5.isValid).toBe(false);
    expect(resL5.errors.some((e) => e.code === "attributeFiveNotAllowed")).toBe(true);

    expect(
      canChangeStatInCreation(
        { physical: 4, reflexes: 2, intellect: 2, presence: 1, spirit: 1 },
        validSkills,
        "attribute",
        "physical",
        5,
        { level: 5 }
      )
    ).toMatchObject({ allowed: false, code: "attributeFiveNotAllowed" });

    // Nível 6 libera Atributo 5 normalmente
    const resL6 = validateCreationRules(attr5, validSkills, { attributeBudget: 15, skillBudget: 28, level: 6 });
    expect(resL6.isValid).toBe(true);
    expect(
      canChangeStatInCreation(
        { physical: 4, reflexes: 2, intellect: 2, presence: 1, spirit: 1 },
        validSkills,
        "attribute",
        "physical",
        5,
        { level: 6 }
      )
    ).toMatchObject({ allowed: true, code: null });
  });

  it("Radar Chart usa escala convencional 0–5 e expande dinamicamente para Atributos 6+", () => {
    const radar5 = buildAttributeRadarData({ physical: 5, reflexes: 4, intellect: 3, presence: 2, spirit: 1 });
    expect(radar5.conventionalMax).toBe(5);
    expect(radar5.scaleMax).toBe(5);
    expect(radar5.isExpanded).toBe(false);
    expect(radar5.rings.map((r) => r.value)).toEqual([1, 2, 3, 4, 5]);

    const radar8 = buildAttributeRadarData({ physical: 8, reflexes: 4, intellect: 3, presence: 2, spirit: 1 });
    expect(radar8.conventionalMax).toBe(5);
    expect(radar8.scaleMax).toBe(8);
    expect(radar8.isExpanded).toBe(true);
    expect(radar8.axes[0].isExtraordinary).toBe(true);
    expect(radar8.axes[1].isExtraordinary).toBe(false);
  });
});

describe("Echoes v3.0 (M1) — Tabela de Dificuldades (8..30) e Medicina Dif. 18", () => {
  it("atualiza dificuldades para 11 faixas (8..30) e preserva dificuldades customizadas", () => {
    expect(RULES.difficulties).toEqual([8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 30]);
    expect(ECHOES_CONFIG.difficulties.map((d) => [d.id, d.value])).toEqual([
      ["trivial", 8],
      ["easy", 10],
      ["simple", 12],
      ["moderate", 14],
      ["challenging", 16],
      ["hard", 18],
      ["veryHard", 20],
      ["extreme", 22],
      ["extraordinary", 24],
      ["supernatural", 26],
      ["legendary", 30]
    ]);

    expect(getDifficultyMeta(8).id).toBe("trivial");
    expect(getDifficultyMeta(10).id).toBe("easy");
    expect(getDifficultyMeta(12).id).toBe("simple");
    expect(getDifficultyMeta(14).id).toBe("moderate");
    expect(getDifficultyMeta(16).id).toBe("challenging");
    expect(getDifficultyMeta(18).id).toBe("hard");
    expect(getDifficultyMeta(20).id).toBe("veryHard");
    expect(getDifficultyMeta(22).id).toBe("extreme");
    expect(getDifficultyMeta(24).id).toBe("extraordinary");
    expect(getDifficultyMeta(26).id).toBe("supernatural");
    expect(getDifficultyMeta(30).id).toBe("legendary");
    expect(getDifficultyMeta(15).id).toBe("custom");
    expect(getDifficultyMeta(13).id).toBe("custom");

    // Medicina (Difícil) estabiliza em >= 18 (Decisão D1)
    expect(RULES.medicineStabilizeDifficulty).toBe(18);
    expect(evaluateMedicineStabilize({ total: 17 }).stabilized).toBe(false);
    expect(evaluateMedicineStabilize({ total: 18 }).stabilized).toBe(true);
  });
});

describe("Echoes v3.0 (M2) — Defesas Fixas (13 + Reflexos/Espírito, NUNCA multiplicadas por 0.6)", () => {
  it("mantém Defesa Física = 13 + Reflexos e Defesa Mental = 13 + Espírito sem fator 0.6", () => {
    expect(calculateDefenseBase(0)).toBe(13);
    expect(calculateDefenseBase(3)).toBe(16);
    expect(calculateDefenseBase(5)).toBe(18);
    expect(calculateDefenseBase(8)).toBe(21);

    const derived = calculateCharacterDerived(
      { attributes: { physical: 5, reflexes: 5, intellect: 2, presence: 2, spirit: 5 }, skills: {} },
      [
        { id: "g1", type: "gift", name: "Reflexo", system: { active: true } },
        {
          id: "m1",
          type: "manifestation",
          name: "Esquiva",
          system: {
            giftId: "g1",
            active: true,
            effectInstances: [
              { id: "e1", type: "amplifyDefense", enabled: true, config: { defense: "physical", intensity: "major", bonus: 2 } }
            ]
          }
        }
      ]
    );
    expect(derived.defenses.physical.base).toBe(18);
    expect(derived.defenses.physical.total).toBe(20);
    expect(derived.defenses.mental.base).toBe(18);
    expect(derived.defenses.mental.total).toBe(18);
  });
});

describe("Echoes v1.1/v2.0 — 12.4 Limiar de Resistência com Resistência Derivada (round(attr * 0.6))", () => {
  it("valida TODA a tabela oficial de Atributo 0..10 -> Resistência -> LR / Debilitante (2×LR)", () => {
    const expectedTable = [
      [0, 0, 9, 18],
      [1, 1, 10, 20],
      [2, 1, 10, 20],
      [3, 2, 11, 22],
      [4, 2, 11, 22],
      [5, 3, 12, 24],
      [6, 4, 13, 26],
      [7, 4, 13, 26],
      [8, 5, 14, 28],
      [9, 5, 14, 28],
      [10, 6, 15, 30]
    ];

    for (const [attr, expectedR, lr, debilitating] of expectedTable) {
      expect(calculateResistance(attr)).toBe(expectedR);
      expect(calculateThresholds(attr)).toMatchObject({
        resistance: expectedR,
        lr,
        debilitating
      });
    }
  });

  it("soma armadura e strengthenThresholds DIRETAMENTE ao LR (elevando 2×LR automaticamente)", () => {
    // Físico 5 + Armadura +2 -> RF=3 -> LR 14, Debilitante 28
    const d1 = calculateCharacterDerived(
      { attributes: { physical: 5, reflexes: 2, spirit: 5 }, skills: {} },
      [{ type: "armor", name: "Colete Tático", system: { equipped: true, physicalThresholdBonus: 2, mentalThresholdBonus: 0 } }]
    );
    expect(d1.resistance.physical).toBe(3);
    expect(d1.thresholds.physical).toMatchObject({ lr: 14, debilitating: 28 });
    // Limiar mental NÃO recebe armadura física (Espírito 5 -> RM=3 -> LR 12, Debil 24)
    expect(d1.thresholds.mental).toMatchObject({ lr: 12, debilitating: 24 });

    // Físico 8 + Armadura +3 -> RF=5 -> LR 17, Debilitante 34
    const d2 = calculateCharacterDerived(
      { attributes: { physical: 8, reflexes: 2, spirit: 2 }, skills: {} },
      [{ type: "armor", name: "Blindagem Pesada", system: { equipped: true, physicalThresholdBonus: 3, mentalThresholdBonus: 0 } }]
    );
    expect(d2.resistance.physical).toBe(5);
    expect(d2.thresholds.physical).toMatchObject({ lr: 17, debilitating: 34 });

    // strengthenThresholds (+2 direto) soma direto ao LR (Físico 5 RF=3 +2 -> LR 14, Debilitante 28)
    const d3 = calculateCharacterDerived(
      { attributes: { physical: 5, reflexes: 2, spirit: 2 }, skills: {} },
      [
        { id: "g1", type: "gift", name: "Couraça", system: { active: true } },
        {
          id: "m1",
          type: "manifestation",
          name: "Pele Férrea",
          system: {
            giftId: "g1",
            active: true,
            effectInstances: [
              { id: "e1", type: "strengthenThresholds", enabled: true, config: { thresholdKind: "physical", intensity: "major", bonus: 2 } }
            ]
          }
        }
      ]
    );
    expect(d3.thresholds.physical).toMatchObject({ lr: 14, debilitating: 28 });
  });

  it("effectiveAttribute contextual NÃO altera LR; apenas appliesToThresholds: true eleva o atributo antes de 0.6", () => {
    const gift = { id: "g1", type: "gift", name: "Força Titânica", system: { active: true } };

    // Contextual (sem appliesToThresholds): Físico 5 permanece RF=3 -> LR 12, Debilitante 24
    const contextualMan = {
      id: "m1",
      type: "manifestation",
      name: "Erguer Peso",
      system: {
        giftId: "g1",
        active: true,
        effectInstances: [
          { id: "e1", type: "effectiveAttribute", enabled: true, config: { attributeId: "physical", intensity: "extreme", bonus: 3, scope: "erguer" } }
        ]
      }
    };
    const dContextual = calculateCharacterDerived({ attributes: { physical: 5, reflexes: 2, spirit: 2 }, skills: {} }, [gift, contextualMan]);
    expect(dContextual.thresholds.physical).toMatchObject({ resistance: 3, lr: 12, debilitating: 24 });

    // Explícito appliesToThresholds: true: Físico efetivo = 5 + 3 = 8 -> RF=5 -> LR 14, Debilitante 28
    const explicitMan = {
      id: "m2",
      type: "manifestation",
      name: "Vigor Sobre-Humano",
      system: {
        giftId: "g1",
        active: true,
        effectInstances: [
          { id: "e2", type: "effectiveAttribute", enabled: true, config: { attributeId: "physical", intensity: "extreme", bonus: 3, appliesToThresholds: true } }
        ]
      }
    };
    const dExplicit = calculateCharacterDerived({ attributes: { physical: 5, reflexes: 2, spirit: 2 }, skills: {} }, [gift, explicitMan]);
    expect(dExplicit.thresholds.physical).toMatchObject({ resistance: 5, lr: 14, debilitating: 28 });

    // resolveTargetThresholds respeita a mesma regra
    const thrTarget = resolveTargetThresholds(
      { type: "character", system: { attributes: { physical: 5, spirit: 2 }, overrides: {} }, items: [gift, explicitMan] },
      { damageType: "physical" }
    );
    expect(thrTarget).toMatchObject({ resistance: 5, lr: 14, debilitating: 28 });
  });
});

describe("Echoes v2.0 — 12.5 Letalidade e 33º Efeito Ampliar Letalidade (alias offensivePotential)", () => {
  it("registra Ampliar Letalidade no catálogo (33 efeitos, Ofensiva e Controle, custos 1/3/6 PM) com alias offensivePotential", () => {
    expect(EFFECT_CATALOG).toHaveLength(33);
    const def = getEffectDefinition("amplifyLethality");
    expect(def).toBeTruthy();
    expect(def.category).toBe("offensiveControl");
    expect(getEffectDefinition("offensivePotential")?.id).toBe("amplifyLethality");
    expect(searchEffectCatalog("ampliar letalidade").some((e) => e.id === "amplifyLethality")).toBe(true);

    for (const [intensity, expectedBonus, expectedPm] of [
      ["minor", 1, 1],
      ["major", 2, 3],
      ["extreme", 3, 6]
    ]) {
      const inst = createEffectInstance("offensivePotential", { config: { intensity } });
      expect(inst.config.bonus).toBe(expectedBonus);
      expect(resolveInstanceAutomationStatus(inst)).toBe("automated");
      const pm = calculateSuggestedPmCost({ activation: "action", dimensions: { activation: "action" }, effectInstances: [inst] });
      expect(pm.base).toBe(expectedPm);
      expect(pm.totalSuggested).toBe(expectedPm);
    }
  });

  it("valida TODA a tabela de Shifts + Potencial Ofensivo, não-empilhamento, escopo e independência de bônus diretos", () => {
    const giftA = { id: "gA", type: "gift", name: "Precisão Letal", system: { active: true } };
    const giftB = { id: "gB", type: "gift", name: "Mente Afiada", system: { active: true } };
    const makeOpMan = (id, giftId, intensity, extraCfg = {}, active = true) => ({
      id,
      type: "manifestation",
      name: `OP-${intensity}`,
      system: {
        giftId,
        active,
        effectInstances: [createEffectInstance("offensivePotential", { config: { intensity, ...extraCfg } })]
      }
    });

    const mMinor = makeOpMan("m1", "gA", "minor");
    const mMajor = makeOpMan("m2", "gA", "major");
    const mExtreme = makeOpMan("m3", "gB", "extreme");

    const cases = [
      // [shifts, items, expectedEffectiveCap, expectedBonus]
      [0, [], 5, 0],
      [3, [], 5, 3],
      [4, [], 5, 4],
      [5, [], 5, 5],
      [8, [], 5, 5],
      [10, [giftA, mMinor], 6, 6],
      [10, [giftA, mMajor], 7, 7],
      [10, [giftB, mExtreme], 8, 8],
      [2, [giftB, mExtreme], 8, 2],
      // Não empilha Menor (+1) + Extrema (+3) -> prevalece maior (+3 -> cap 8, NUNCA 9!)
      [12, [giftA, giftB, mMinor, mExtreme], 8, 8]
    ];

    for (const [shifts, items, expectedCap, expectedShiftDamage] of cases) {
      const capInfo = resolveEffectiveShiftCap(items, { baseCap: 5, damageType: "physical", weaponCategory: "melee", skillId: "melee" });
      expect(capInfo.effectiveCap).toBe(expectedCap);

      const hit = calculateHit({ attackTotal: 10 + shifts, targetDefense: 10, maxShiftDamageBonus: capInfo.effectiveCap });
      expect(hit.hit).toBe(true);
      expect(hit.shifts).toBe(shifts);
      expect(hit.shiftDamageBonus).toBe(expectedShiftDamage);

      const dmg = calculateDamage({
        weaponRollTotal: 8,
        flatDamageBonus: 1,
        shifts: hit.shifts,
        maxShiftDamageBonus: capInfo.effectiveCap,
        manifestationDamageBonus: 2,
        critBonusTotal: 4
      });
      // Bônus diretos (amplifyDamage +2) e crítico (+4) NÃO sofrem cap de Shifts!
      expect(dmg.shiftBonus).toBe(expectedShiftDamage);
      expect(dmg.total).toBe(8 + 1 + expectedShiftDamage + 2 + 4);
    }

    // Erro / falha crítica gera 0 shifts e 0 bônus
    const miss = calculateHit({ attackTotal: 9, targetDefense: 12, maxShiftDamageBonus: 8 });
    expect(miss).toMatchObject({ hit: false, shifts: 0, shiftDamageBonus: 0 });
    const fumble = calculateHit({ attackTotal: 25, targetDefense: 10, maxShiftDamageBonus: 8, isNaturalFumble: true });
    expect(fumble).toMatchObject({ hit: false, shifts: 0, shiftDamageBonus: 0 });

    // Respeita escopo (weaponCategory / damageType / skillId) e estado ativo/inativo
    const scopedFirearm = makeOpMan("mFire", "gA", "major", { weaponCategory: "firearm", damageType: "physical", skillId: "ranged" });
    expect(resolveEffectiveShiftCap([giftA, scopedFirearm], { weaponCategory: "firearm", damageType: "physical", skillId: "ranged" }).effectiveCap).toBe(7);
    expect(resolveEffectiveShiftCap([giftA, scopedFirearm], { weaponCategory: "melee", damageType: "physical", skillId: "melee" }).effectiveCap).toBe(5);
    expect(resolveEffectiveShiftCap([giftA, scopedFirearm], { weaponCategory: "firearm", damageType: "mental", skillId: "ranged" }).effectiveCap).toBe(5);

    // Manifestação inativa ou Dom pai inativo não eleva o teto
    const inactiveMan = makeOpMan("mOff", "gA", "extreme", {}, false);
    expect(resolveEffectiveShiftCap([giftA, inactiveMan], {}).effectiveCap).toBe(5);
    expect(resolveEffectiveShiftCap([{ ...giftA, system: { active: false } }, mMajor], {}).effectiveCap).toBe(5);

    // Breakdown de dano e resumo da aba Dons expõem Ampliar Letalidade corretamente
    const summary = summarizeActorGiftModifiers([giftA, giftB, mMinor, mExtreme]);
    expect(summary.categories.lethality.total).toBe(3);
    expect(summary.suppressed.some((s) => s.effectType === "lethalityBonus" && s.value === 1)).toBe(true);

    const ptBR = JSON.parse(fs.readFileSync(path.join(ROOT, "lang", "pt-BR.json"), "utf8"));
    const resolveKey = (k) => k.split(".").reduce((acc, part) => acc?.[part], ptBR) ?? k;
    const prevGame = globalThis.game;
    globalThis.game = { i18n: { localize: resolveKey } };
    try {
      const breakdown = buildDamageBreakdownEntries({
        damageFormula: "2d6",
        damageCalc: {
          weaponRollTotal: 8,
          flatDamageBonus: 1,
          shiftBonus: 7,
          shifts: 9,
          manifestationDamageBonus: 0,
          situationalDamageBonus: 0,
          critBonusTotal: 0
        },
        hasTarget: true,
        shifts: 9,
        effectiveLethality: 7,
        baseLethality: 5,
        lethalityBonus: 2
      });
      const shiftLine = breakdown.find((e) => e.signed === "+7");
      expect(shiftLine).toBeTruthy();
      expect(shiftLine.label).toContain("Ampliar Letalidade +2");
      expect(shiftLine.label).toContain("Letalidade 7");
      expect(shiftLine.isGift).toBe(true);
    } finally {
      globalThis.game = prevGame;
    }
  });

  it("coleta shiftCapBonus via collectActiveManifestationModifiers sem afetar Momentum de Duelos", () => {
    const gift = { id: "g1", type: "gift", name: "Lâmina", system: { active: true } };
    const man = {
      id: "m1",
      type: "manifestation",
      name: "Corte Preciso",
      system: {
        giftId: "g1",
        active: true,
        effectInstances: [createEffectInstance("offensivePotential", { config: { intensity: "major" } })]
      }
    };
    const mods = collectActiveManifestationModifiers([gift, man], { effectTypes: ["shiftCapBonus"] });
    expect(mods).toHaveLength(1);
    expect(mods[0].value).toBe(2);

    // Tabela de Momentum de Duelo inalterada (1–2=+1, 3–4=+2, 5+=+3)
    expect(calculateMomentumGain(0)).toBe(0);
    expect(calculateMomentumGain(1)).toBe(1);
    expect(calculateMomentumGain(2)).toBe(1);
    expect(calculateMomentumGain(3)).toBe(2);
    expect(calculateMomentumGain(4)).toBe(2);
    expect(calculateMomentumGain(5)).toBe(3);
    expect(calculateMomentumGain(8)).toBe(3);
  });
});

describe("Echoes v2.0 — 12.6 Arsenal v2.0 (Escopeta 3d6+2 Letalidade 4, Rifle 3d6+1 Letalidade 6, Pistola 2d8+1 Letalidade 5)", () => {
  it("valida presets e compêndio oficial v2.0 de Escopeta, Rifle de Assalto e Pistola de Serviço", () => {
    const shotgun = getWeaponPresetData("shotgun");
    expect(shotgun.system.damageFormula).toBe("3d6");
    expect(shotgun.system.flatDamageBonus).toBe(2);
    expect(shotgun.system.lethality).toBe(4);

    const rifle = getWeaponPresetData("assaultRifle");
    expect(rifle.system.damageFormula).toBe("3d6");
    expect(rifle.system.flatDamageBonus).toBe(1);
    expect(rifle.system.lethality).toBe(6);

    const pistol = getWeaponPresetData("servicePistol");
    expect(pistol.system.damageFormula).toBe("2d8");
    expect(pistol.system.flatDamageBonus).toBe(1);
    expect(pistol.system.lethality).toBe(5);

    const arsenal = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src", "arsenal.json"), "utf8"));
    const packShotgun = arsenal.find((w) => w.system?.presetId === "shotgun");
    expect(packShotgun.system.damageFormula).toBe("3d6");
    expect(packShotgun.system.flatDamageBonus).toBe(2);
    expect(packShotgun.system.lethality).toBe(4);
  });

  it("migra SOMENTE escopetas oficiais não modificadas (idempotente) e nunca sobrescreve armas customizadas", () => {
    // 1. Escopeta oficial antiga (presetId: shotgun, 3d6+2) -> retorna update idempotente com flag v11ShotgunMigrated
    const officialOld = {
      name: "Escopeta",
      type: "weapon",
      _source: {
        system: {
          presetId: "shotgun",
          category: "firearm",
          damageFormula: "3d6",
          flatDamageBonus: 2,
          range: "short",
          firearmSize: "long"
        }
      },
      flags: {}
    };
    const r1 = buildV11ShotgunMigrationUpdate(officialOld);
    expect(r1.manualReviewCandidate).toBe(false);
    expect(r1.update).toMatchObject({
      "system.flatDamageBonus": 2,
      "flags.echoes.v11ShotgunMigrated": true
    });

    // 2. Segunda passagem após migração -> idempotente (update: null)
    const alreadyMigrated = {
      ...officialOld,
      _source: { system: { ...officialOld._source.system, flatDamageBonus: 1 } },
      flags: { echoes: { v11ShotgunMigrated: true } }
    };
    expect(buildV11ShotgunMigrationUpdate(alreadyMigrated)).toEqual({ update: null, manualReviewCandidate: false });

    // 3. Escopeta modificada pelo GM (ex.: 3d6+4 ou fórmula 4d6) -> NÃO sobrescreve!
    const customShotgun = {
      name: "Escopeta Sobrenatural do Boss",
      type: "weapon",
      _source: {
        system: {
          presetId: "shotgun",
          category: "firearm",
          damageFormula: "3d6",
          flatDamageBonus: 4,
          range: "short",
          firearmSize: "long"
        }
      },
      flags: {}
    };
    expect(buildV11ShotgunMigrationUpdate(customShotgun)).toEqual({ update: null, manualReviewCandidate: false });

    // 4. Arma homebrew incerta com 3d6+2 e nome diferente -> NÃO altera dano, apenas sinaliza revisão manual
    const uncertainHomebrew = {
      name: "Canhão de Mão Experimental",
      type: "weapon",
      _source: {
        system: {
          presetId: "",
          category: "firearm",
          damageFormula: "3d6",
          flatDamageBonus: 2,
          range: "short",
          firearmSize: "long"
        }
      },
      flags: {}
    };
    const r4 = buildV11ShotgunMigrationUpdate(uncertainHomebrew);
    expect(r4.manualReviewCandidate).toBe(true);
    expect(r4.update).toBeNull();
  });
});

describe("Echoes v1.1.0 — 12.7 Limpeza Visual de Cicatrizes Permanentes", () => {
  it("remove o texto explicativo permanente abaixo de Cicatrizes Permanentes mantendo título e textarea", () => {
    const bioHbs = fs.readFileSync(path.join(ROOT, "templates", "actor", "parts", "character-bio.hbs"), "utf8");
    const ptBR = JSON.parse(fs.readFileSync(path.join(ROOT, "lang", "pt-BR.json"), "utf8"));

    expect(bioHbs).toContain("ECHOES.V1.permanentScarsTitle");
    expect(bioHbs).toContain('name="system.permanentScars"');
    expect(bioHbs).not.toContain("permanentScarsHint");
    expect(ptBR.ECHOES.V1.permanentScarsHint).toBeUndefined();
    expect(bioHbs).not.toContain("Registro narrativo livre de marcas permanentes");
  });
});
