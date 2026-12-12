import { describe, it, expect } from "vitest";
import { AGENT_LEVEL_TABLE, RULES } from "../../module/constants.mjs";
import {
  getAgentLevelBudgets,
  calculateCharacterDerived
} from "../../module/services/calculations.mjs";
import {
  validateCreationRules,
  enforceStatChangePolicy
} from "../../module/services/rolls.mjs";
import { evaluateDeathSaveRerollEligibility } from "../../module/services/death-saves.mjs";
import { spendDeterminationPoints } from "../../module/services/determination.mjs";
import { buildCharacterMigrationUpdate } from "../../module/services/migrations.mjs";

describe("Fase H2.1 — Níveis de Experiência de Agente (1–10) e Orçamentos", () => {
  it("corresponde integralmente à tabela oficial de níveis 1–10 v3.0 (Atributos 12 + floor(L/2); Skills 18 + 2*(L-1))", () => {
    const expected = [
      [1, 12, 18, false, false],
      [2, 13, 20, false, false],
      [3, 13, 22, false, false],
      [4, 14, 24, true, false],
      [5, 14, 26, true, false],
      [6, 15, 28, true, true],
      [7, 15, 30, true, true],
      [8, 16, 32, true, true],
      [9, 16, 34, true, true],
      [10, 17, 36, true, true]
    ];

    for (const [lvl, attrB, skillB, allowSkill5, allowAttr5] of expected) {
      expect(AGENT_LEVEL_TABLE[lvl]).toBeDefined();
      const b = getAgentLevelBudgets(lvl);
      expect(b.level).toBe(lvl);
      expect(b.attributeBudget).toBe(attrB);
      expect(b.skillBudget).toBe(skillB);
      expect(b.allowSkillFive).toBe(allowSkill5);
      expect(b.allowAttributeFive).toBe(allowAttr5);
      expect(b.isExtraordinaryLevel).toBe(false);
    }
  });

  it("permite níveis extraordinários (>10) e overrides do GM sem clamp destrutivo", () => {
    const lvl12 = getAgentLevelBudgets(12);
    expect(lvl12.isExtraordinaryLevel).toBe(true);
    expect(lvl12.attributeBudget).toBe(18);
    expect(lvl12.skillBudget).toBe(40);

    const overridden = getAgentLevelBudgets(3, { attributeBudgetOverride: 25, skillBudgetOverride: 45 });
    expect(overridden.attributeBudget).toBe(25);
    expect(overridden.skillBudget).toBe(45);
    expect(overridden.hasOverride).toBe(true);
  });

  it("libera Skill 5 a partir do Nível 4 mantendo bloqueio nos Níveis 1–3", () => {
    const attrs = { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 };
    const skillsWithFive = { ranged: 5, perception: 3, melee: 2 };

    // Nível 3: Skill 5 bloqueada para jogador
    const v3 = validateCreationRules(attrs, skillsWithFive, { attributeBudget: 13, skillBudget: 22, level: 3 });
    expect(v3.isValid).toBe(false);
    expect(v3.errors.some((e) => e.code === "skillFiveNotAllowed")).toBe(true);

    const policyL3 = enforceStatChangePolicy({
      currentValue: 4,
      nextValue: 5,
      kind: "skill",
      statId: "ranged",
      isGM: false,
      creationMode: true,
      attributes: attrs,
      skills: { ranged: 4, perception: 2 },
      budgets: { level: 3, attributeBudget: 13, skillBudget: 22 }
    });
    expect(policyL3.allowed).toBe(false);
    expect(policyL3.code).toBe("skillFiveNotAllowed");

    // Nível 4: Skill 5 permitida normalmente para jogador
    const v4 = validateCreationRules(attrs, skillsWithFive, { attributeBudget: 14, skillBudget: 24, level: 4 });
    expect(v4.isValid).toBe(true);

    const policyL4 = enforceStatChangePolicy({
      currentValue: 4,
      nextValue: 5,
      kind: "skill",
      statId: "ranged",
      isGM: false,
      creationMode: true,
      attributes: attrs,
      skills: { ranged: 4, perception: 2 },
      budgets: { level: 4, attributeBudget: 14, skillBudget: 24 }
    });
    expect(policyL4.allowed).toBe(true);
    expect(policyL4.sanitizedValue).toBe(5);
  });

  it("reduzir o nível sinaliza orçamento excedido sem apagar pontos já comprados e preserva stats extraordinários do GM", () => {
    const system = {
      level: 1,
      bio: { rank: "Classe A", division: "MI13" },
      attributes: { physical: 6, reflexes: 3, intellect: 3, presence: 2, spirit: 1 }, // total 15 (> 12)
      skills: { ranged: 7, melee: 5, perception: 5, investigation: 5 } // total 22 (> 18)
    };
    const derived = calculateCharacterDerived(system, []);
    expect(derived.progression.level).toBe(1);
    expect(derived.progression.attributeBudget).toBe(12);
    expect(derived.progression.spentAttributePoints).toBe(15);
    expect(derived.progression.overAttributeBudget).toBe(true);
    expect(derived.progression.exceededAttributePoints).toBe(3);
    expect(derived.progression.overSkillBudget).toBe(true);
    expect(derived.progression.exceededSkillPoints).toBe(4);
    // Stats extraordinários e rank MI13 continuam 100% preservados
    expect(system.attributes.physical).toBe(6);
    expect(system.skills.ranged).toBe(7);
    expect(system.bio.rank).toBe("Classe A");
  });

  it("migra fichas legadas sem campo level para level=1 de forma idempotente e sem alterar stats/Dons", () => {
    const legacyChar = {
      _source: {
        system: {
          schemaVersion: 2,
          attributes: { physical: 5, reflexes: 2 },
          skills: { melee: 6 }
        }
      }
    };
    const upd1 = buildCharacterMigrationUpdate(legacyChar);
    expect(upd1).toEqual({
      "system.schemaVersion": 2,
      "system.level": 1
    });
    expect(upd1["system.attributes.physical"]).toBeUndefined();
    expect(upd1["system.skills.melee"]).toBeUndefined();

    // Segunda passagem sobre o documento já migrado retorna null (0 alterações)
    const migratedChar = {
      _source: {
        system: {
          ...legacyChar._source.system,
          level: 1
        }
      }
    };
    expect(buildCharacterMigrationUpdate(migratedChar)).toBeNull();
  });
});

describe("Fase H2.2 — Custo de Rerrolagem de Death Save = 2 PD (outros custos intactos)", () => {
  it("exige exatamente 2 PD para rerrolar Death Save e bloqueia com 0 PD ou 1 PD", () => {
    expect(RULES.determinationDeathSaveRerollCost).toBe(2);
    expect(RULES.determinationRerollCheckCost).toBe(1);
    expect(RULES.determinationNarrativeDetailCost).toBe(1);
    expect(RULES.determinationMitigateCost).toBe(2);

    expect(evaluateDeathSaveRerollEligibility({ isPc: true, currentPd: 0 })).toMatchObject({
      allowed: false,
      reason: "insufficientPD",
      cost: 2
    });
    expect(evaluateDeathSaveRerollEligibility({ isPc: true, currentPd: 1 })).toMatchObject({
      allowed: false,
      reason: "insufficientPD",
      cost: 2
    });
    expect(evaluateDeathSaveRerollEligibility({ isPc: true, currentPd: 2 })).toMatchObject({
      allowed: true,
      reason: null,
      cost: 2
    });
    expect(evaluateDeathSaveRerollEligibility({ isPc: true, currentPd: 3 })).toMatchObject({
      allowed: true,
      reason: null,
      cost: 2
    });
  });

  it("permite apenas 1 intervenção por Death Save e deduz exatamente 2 PD (2->0 e 3->1)", () => {
    expect(evaluateDeathSaveRerollEligibility({ isPc: true, currentPd: 3, alreadyRerolled: true })).toMatchObject({
      allowed: false,
      reason: "alreadyRerolled"
    });
    expect(evaluateDeathSaveRerollEligibility({ isPc: false, currentPd: 3 })).toMatchObject({
      allowed: false,
      reason: "npcNoPd"
    });

    expect(spendDeterminationPoints(2, RULES.determinationDeathSaveRerollCost)).toMatchObject({
      allowed: true,
      next: 0,
      spent: 2
    });
    expect(spendDeterminationPoints(3, RULES.determinationDeathSaveRerollCost)).toMatchObject({
      allowed: true,
      next: 1,
      spent: 2
    });
    expect(spendDeterminationPoints(1, RULES.determinationDeathSaveRerollCost)).toMatchObject({
      allowed: false,
      next: 1,
      spent: 0
    });
  });
});
