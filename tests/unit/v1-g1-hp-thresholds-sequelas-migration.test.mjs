import { describe, it, expect } from "vitest";
import { RULES, SCHEMA_VERSION, RULES_SCHEMA_VERSION } from "../../module/constants.mjs";
import { calculateCharacterDerived, calculateThresholds } from "../../module/services/calculations.mjs";
import { classifyDamageTier, evaluateTargetConsequencePreview } from "../../module/services/combat.mjs";
import { applyV1DamagePlan } from "../../module/services/consequences.mjs";
import { calculateSuggestedPmCost, summarizeActorGiftModifiers } from "../../module/services/gifts.mjs";
import { getConsequencePenalty } from "../../module/services/modifiers.mjs";
import {
  createEffectInstance,
  getEffectDefinition,
  resolveInstanceAutomationStatus
} from "../../module/services/effects-catalog.mjs";
import {
  buildV1ActorMigrationUpdate,
  hasOccupiedLegacyConsequences
} from "../../module/services/migrations.mjs";

describe("Echoes v1.0 — Gate G1: PV Unificados (3), Limiares M/S/R, Sequelas, Dom +PV e Migração", () => {
  it("A1: calcula PV base 3 unificado e Limiares Maior (9+attr), Severa (12+attr), Ruptura (15+attr) com armadura passiva", () => {
    const armor = {
      type: "armor",
      name: "Colete Balístico Pesado",
      system: { equipped: true, physicalThresholdBonus: 2, mentalThresholdBonus: 0 }
    };
    const derived = calculateCharacterDerived(
      {
        attributes: { physical: 2, reflexes: 1, intellect: 1, presence: 1, spirit: 1 },
        skills: { perception: 2 },
        hp: { base: 3, value: 3, modifier: 0 },
        guard: { high: true }
      },
      [armor]
    );

    // PV Modelo C (v2.0.1): Físico 2 + Espírito 1 = 3 -> 4 + floor(3/3) = 5 PV; hp.value 3 preservado (nunca cura)
    expect(derived.hp.max).toBe(5);
    expect(derived.hp.value).toBe(3);

    // Defesa Física não recebe armadura (v3.0: 13 + Reflexos 1 = 14)
    expect(derived.defenses.physical.total).toBe(14);
    expect(derived.defenses.physical.armor).toBe(0);

    // v2.0: Físico 2 -> RF = round(2 * 0.6) = 1; LR = 9 + 1 + armadura 2 = 12; Debilitante = 24
    expect(derived.thresholds.physical.lr).toBe(12);
    expect(derived.thresholds.physical.debilitating).toBe(24);

    // Espírito 1 -> RM = round(1 * 0.6) = 1 -> LR Mental 10, Debilitante 20 (sem armadura física)
    expect(derived.thresholds.mental.lr).toBe(10);
    expect(derived.thresholds.mental.debilitating).toBe(20);

    // Classificação exata v2.0 (belowLr / normal / debilitating para LR 12 / Debil 24)
    expect(classifyDamageTier(11, derived.thresholds.physical)).toBe("belowLr");
    expect(classifyDamageTier(12, derived.thresholds.physical)).toBe("normal");
    expect(classifyDamageTier(23, derived.thresholds.physical)).toBe("normal");
    expect(classifyDamageTier(24, derived.thresholds.physical)).toBe("debilitating");
    expect(classifyDamageTier(30, derived.thresholds.physical)).toBe("debilitating");
  });

  it("A2: dano físico e dano mental consomem a MESMA reserva de PV até Downed (0 PV) e Ruptura derruba instantaneamente", () => {
    // 1. Maior físico (-1 PV): 3 -> 2
    const step1 = applyV1DamagePlan({
      hp: { base: 3, value: 3, max: 3 },
      guard: { high: true },
      tier: "major",
      hit: true,
      damageType: "physical",
      damage: 13,
      source: "Faca",
      attackId: "atk-1"
    });
    expect(step1.applied).toBe(true);
    expect(step1.pvLost).toBe(1);
    expect(step1.hpAfter).toBe(2);
    expect(step1.triggeredDowned).toBe(false);
    expect(step1.createdSequela).toBeNull();

    // 2. Severa mental (-2 PV + Sequela) na MESMA reserva: 2 -> 0 -> Downed + Ferimento Permanente pendente
    const step2 = applyV1DamagePlan({
      hp: { base: 3, value: step1.hpAfter, max: 3 },
      guard: step1.nextGuard,
      sequelas: step1.sequelas,
      downed: step1.downed,
      criticalInjuriesPending: step1.criticalInjuriesPending,
      tier: "severe",
      hit: true,
      damageType: "mental",
      damage: 14,
      lethal: true,
      source: "Sussurro Abissal",
      description: "Vertigem dissociativa",
      attackId: "atk-2"
    });
    expect(step2.applied).toBe(true);
    expect(step2.pvLost).toBe(2);
    expect(step2.hpAfter).toBe(0);
    expect(step2.createdSequela?.kind).toBe("mental");
    expect(step2.createdSequela?.description).toBe("Vertigem dissociativa");
    expect(step2.triggeredDowned).toBe(true);
    expect(step2.downedCause).toBe("hpZero");
    expect(step2.createdPermanentInjuryPending).toBe(true);

    // 3. Ruptura em alvo com PV cheio (5/5 PV) -> Downed instantâneo + 1 pendência (sem absorção por armadura)
    const step3 = applyV1DamagePlan({
      hp: { base: 3, value: 5, max: 5 },
      guard: { high: true },
      tier: "rupture",
      hit: true,
      damageType: "physical",
      damage: 20,
      lethal: true,
      source: "Escopeta",
      attackId: "atk-3"
    });
    expect(step3.hpAfter).toBe(0);
    expect(step3.triggeredDowned).toBe(true);
    expect(step3.downedCause).toBe("rupture");
    expect(step3.createdPermanentInjuryPending).toBe(true);
    expect(step3.criticalInjuriesPending).toHaveLength(1);

    // 4. Idempotência: reaplicar mesmo attackId não duplica perda de PV nem pendência
    const dup = applyV1DamagePlan({
      hp: { base: 3, value: 3, max: 3 },
      guard: { high: true, lastEventId: "atk-1" },
      tier: "major",
      hit: true,
      attackId: "atk-1",
      appliedAttackIds: ["atk-1"]
    });
    expect(dup.applied).toBe(false);
    expect(dup.duplicate).toBe(true);
  });

  it("A4: Sequelas múltiplas respeitam teto contextual máximo -2 (nunca empilham -4 ou -6)", () => {
    const sequelas = [
      { id: "s1", description: "Costela trincada", kind: "physical", active: true, penaltyMax: -2 },
      { id: "s2", description: "Braço rasgado", kind: "physical", active: true, penaltyMax: -2 },
      { id: "s3", description: "Trauma psíquico", kind: "mental", active: true, penaltyMax: -2 }
    ];
    expect(getConsequencePenalty(sequelas).penalty).toBe(-2);
    expect(getConsequencePenalty([{ ...sequelas[0], active: false }]).penalty).toBe(0);
  });

  it("A5: PD não oferece mitigação de dano/gravidade em v1.0", () => {
    expect(RULES.determinationMitigateEnabled).toBe(false);
    const pc = {
      type: "character",
      system: {
        attributes: { physical: 1, spirit: 1 },
        hp: { base: 3, value: 3 },
        guard: { high: true },
        derived: { thresholds: { physical: calculateThresholds(1), mental: calculateThresholds(1) } }
      },
      items: []
    };
    const preview = evaluateTargetConsequencePreview(pc, 20, { damageType: "physical" });
    expect(preview.tier).toBe("debilitating");
    expect(preview.canMitigateWithDetermination).toBe(false);
  });

  it("A3: Efeito #31 increaseMaxHP amplia PV máximo (+1/+2/+3, custo experimental v2.0 2/5/9 PM sem duplicar passivo), nunca cura ao ativar e faz clamp ao desativar", () => {
    const def = getEffectDefinition("increaseMaxHP");
    expect(def).toBeTruthy();
    expect(def.includesPassiveCost).toBe(true);

    const inst1 = createEffectInstance("increaseMaxHP", { config: { intensity: "minor", bonus: 1 } });
    const inst2 = createEffectInstance("increaseMaxHP", { config: { intensity: "major", bonus: 2 } });
    const inst3 = createEffectInstance("increaseMaxHP", { config: { intensity: "extreme", bonus: 3 } });
    expect(resolveInstanceAutomationStatus(inst2)).toBe("automated");

    // Custo experimental sugerido v2.0: 2 / 5 / 9 PM (incluindo custo passivo, SEM somar +3 novamente!)
    expect(calculateSuggestedPmCost({ dimensions: { activation: "passive" }, effectInstances: [inst1] }).totalSuggested).toBe(2);
    expect(calculateSuggestedPmCost({ dimensions: { activation: "passive" }, effectInstances: [inst2] }).totalSuggested).toBe(5);
    expect(calculateSuggestedPmCost({ dimensions: { activation: "passive" }, effectInstances: [inst3] }).totalSuggested).toBe(9);

    const gift = { id: "g1", type: "gift", name: "Vitalidade Sobrenatural", system: { active: true, degree: 3 } };
    const man = {
      id: "m1",
      type: "manifestation",
      name: "Vigor Titânico",
      system: { giftId: "g1", active: true, pmCost: 7, effectInstances: [inst2] }
    };
    const manSecond = {
      id: "m2",
      type: "manifestation",
      name: "Pele de Aço",
      system: { giftId: "g1", active: true, pmCost: 3, effectInstances: [inst1] }
    };

    // Não empilha +2 com +1 por padrão (maior prevalece: +2 -> max 5)
    const summary = summarizeActorGiftModifiers([gift, man, manSecond]);
    expect(summary.categories.maxHp.total).toBe(2);
    expect(summary.suppressed.length).toBeGreaterThanOrEqual(1);

    // Ativar +2 PV com Fís 1 + Esp 1 (base auto 4) e 3 PV atuais -> máximo sobe para 6, PV atual PERMANECE 3 (nunca cura!)
    const afterEnable = calculateCharacterDerived(
      { attributes: { physical: 1, reflexes: 1, spirit: 1 }, skills: {}, pvGmBonus: 0, hp: { base: 4, value: 3, modifier: 0 } },
      [gift, man]
    );
    expect(afterEnable.hp.max).toBe(6);
    expect(afterEnable.hp.value).toBe(3);

    // Se estava em 6/6 e desativa o Dom -> máximo volta a 4 e PV atual sofre clamp para 4 (4/4)
    const afterDisable = calculateCharacterDerived(
      { attributes: { physical: 1, reflexes: 1, spirit: 1 }, skills: {}, pvGmBonus: 0, hp: { base: 4, value: 6, modifier: 0 } },
      [{ ...gift, system: { ...gift.system, active: false } }, man]
    );
    expect(afterDisable.hp.max).toBe(4);
    expect(afterDisable.hp.value).toBe(4);

    // Ao reativar após clamp para 4, continua em 4/6 (sem exploit de cura!)
    const afterReEnable = calculateCharacterDerived(
      { attributes: { physical: 1, reflexes: 1, spirit: 1 }, skills: {}, pvGmBonus: 0, hp: { base: 4, value: afterDisable.hp.value, modifier: 0 } },
      [gift, man]
    );
    expect(afterReEnable.hp.max).toBe(6);
    expect(afterReEnable.hp.value).toBe(4);
  });

  it("G1–G3: migração não destrutiva e idempotente preserva Consequências ocupadas em backup e bloqueia dano até revisão GM", () => {
    // 1. Ator limpo (sem slots ocupados) -> migra direto sem bloquear
    const cleanActor = {
      type: "character",
      system: {
        schemaVersion: 2,
        wounds: {
          light: { occupied: false, description: "" },
          moderate: { occupied: false, description: "" },
          severe: { occupied: false, description: "" }
        }
      },
      flags: {}
    };
    expect(hasOccupiedLegacyConsequences(cleanActor.system)).toBe(false);
    const cleanUpdate = buildV1ActorMigrationUpdate(cleanActor);
    expect(cleanUpdate["system.schemaVersion"]).toBe(SCHEMA_VERSION);
    expect(cleanUpdate["system.migration.migratedFromVersion"]).toBe(2);
    expect(cleanUpdate["system.hp.base"]).toBe(RULES.hpBaseDefault);
    expect(cleanUpdate["system.hp.value"]).toBe(RULES.hpBaseDefault);
    expect(cleanUpdate["system.migration.needsHpMigration"]).toBe(false);

    // 2ª passagem sobre ator já migrado -> idempotente (null)
    const alreadyMigrated = {
      type: "character",
      system: {
        schemaVersion: SCHEMA_VERSION,
        pvGmBonus: 0,
        migration: { migratedFromVersion: 2, needsHpMigration: false },
        hp: { base: 4, value: 2 },
        guard: { high: true },
        sequelas: []
      },
      flags: {}
    };
    expect(buildV1ActorMigrationUpdate(alreadyMigrated)).toBeNull();

    // 2. Ator legado COM slots ocupados -> preserva backup + marca needsHpMigration = true
    const woundedLegacyActor = {
      type: "character",
      system: {
        schemaVersion: 2,
        wounds: {
          light: { occupied: true, kind: "physical", description: "Corte no rosto" },
          moderate: { occupied: false, description: "" },
          severe: { occupied: true, kind: "mental", description: "Paranoia severa" }
        }
      },
      flags: {}
    };
    expect(hasOccupiedLegacyConsequences(woundedLegacyActor.system)).toBe(true);
    const legacyUpdate = buildV1ActorMigrationUpdate(woundedLegacyActor);
    expect(legacyUpdate["system.migration.needsHpMigration"]).toBe(true);
    expect(legacyUpdate["flags.echoes.legacyConsequenceBackup"].wounds.light.description).toBe("Corte no rosto");
    expect(legacyUpdate["flags.echoes.legacyConsequenceBackup"].wounds.severe.description).toBe("Paranoia severa");

    // Enquanto needsHpMigration === true, applyV1DamagePlan bloqueia aplicação automática
    const blocked = applyV1DamagePlan({
      hp: { base: 3, value: 3, max: 3 },
      tier: "major",
      hit: true,
      needsHpMigration: true
    });
    expect(blocked.applied).toBe(false);
    expect(blocked.blockedReason).toBe("needsHpMigration");
  });
});
