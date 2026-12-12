import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  PASSIVE_COMPETENCY_IDS,
  PASSIVE_COMPETENCY_SPECS,
  PASSIVE_COMPETENCY_TIERS
} from "../../module/constants.mjs";
import {
  calculateCharacterDerived,
  calculateCharacterInitiativeBonus,
  calculatePassiveCompetencies,
  classifyPassiveCompetency
} from "../../module/services/calculations.mjs";
import { rollActorInitiative } from "../../module/services/rolls.mjs";

const ORIGINAL_GLOBALS = {
  game: globalThis.game,
  CONFIG: globalThis.CONFIG,
  foundry: globalThis.foundry,
  ChatMessage: globalThis.ChatMessage
};

afterEach(() => {
  globalThis.game = ORIGINAL_GLOBALS.game;
  globalThis.CONFIG = ORIGINAL_GLOBALS.CONFIG;
  globalThis.foundry = ORIGINAL_GLOBALS.foundry;
  globalThis.ChatMessage = ORIGINAL_GLOBALS.ChatMessage;
});

describe("Echoes v3.0 — M6: Iniciativa (REF + INT) e Competências Passivas", () => {
  it("calcula Iniciativa como Reflexos + Intelecto (+ modificadores), ignorando Percepção", () => {
    expect(calculateCharacterInitiativeBonus(3, 4)).toBe(7);
    expect(calculateCharacterInitiativeBonus(3, 4, 2)).toBe(9);

    const system = {
      attributes: { physical: 2, reflexes: 4, intellect: 3, presence: 1, spirit: 2 },
      skills: { perception: 5 }
    };
    const items = [
      { id: "g1", type: "gift", name: "Reflexo", system: { active: true } },
      {
        id: "m1",
        type: "manifestation",
        name: "Aceleração",
        system: {
          schemaVersion: 2,
          giftId: "g1",
          active: true,
          effectInstances: [
            { id: "e1", type: "amplifyInitiative", enabled: true, config: { intensity: "major", bonus: 2 } }
          ]
        }
      }
    ];

    const derived = calculateCharacterDerived(system, items);
    expect(derived.initiativeBase).toBe(7); // 4 + 3 (Percepção 5 não soma!)
    expect(derived.initiativeManifestation).toBe(2);
    expect(derived.initiativeBonus).toBe(9);
  });

  it("rollActorInitiative rola 2d10 + Reflexos + Intelecto + modificadores sem depender de Percepção", async () => {
    const FakeChatMessageCls = class FakeChatMessage {
      constructor(data) { Object.assign(this, data); }
      applyMode() {}
      static async create(data) { return { id: "m1", ...data }; }
    };
    let capturedFormula = "";
    let capturedContext = null;

    globalThis.CONFIG = { ChatMessage: { modes: { PUBLIC: "publicroll" } } };
    globalThis.ChatMessage = FakeChatMessageCls;
    globalThis.game = {
      combat: null,
      user: { id: "u1", isGM: true },
      settings: { get: () => "publicroll" },
      i18n: { localize: (k) => k }
    };
    globalThis.foundry = {
      documents: {
        ChatMessage: {
          implementation: FakeChatMessageCls,
          getSpeaker: ({ actor: a }) => ({ alias: a?.name ?? "Actor" })
        }
      },
      dice: {
        Roll: class FakeRoll {
          constructor(formula) {
            capturedFormula = formula;
            this.formula = formula;
            this.total = 19;
            this.dice = [{ results: [{ result: 6, active: true }, { result: 6, active: true }] }];
          }
          async evaluate() { return this; }
        }
      },
      applications: {
        handlebars: {
          renderTemplate: vi.fn(async (_tpl, ctx) => {
            capturedContext = ctx;
            return "<div>init</div>";
          })
        }
      }
    };

    const actor = {
      id: "pc1",
      name: "Vance",
      img: "v.png",
      type: "character",
      system: {
        attributes: { reflexes: 4, intellect: 3 },
        skills: { perception: 5 },
        derived: { initiativeManifestation: 0 }
      },
      getRollData: () => ({ initiativeBonus: 7 })
    };

    const res = await rollActorInitiative(actor);
    expect(capturedFormula).toBe("2d10 + 7");
    expect(res.roll.total).toBe(19);
    expect(capturedContext.breakdown).toEqual([
      { label: "ECHOES.Attributes.reflexes.label", value: 4, signed: "+4" },
      { label: "ECHOES.Attributes.intellect.label", value: 3, signed: "+3" }
    ]);
  });

  it("calcula Traquejo (PRE+Influência), Erudição (INT+Conhecimento) e Atenção (REF+Percepção) sem mutar persistência", () => {
    expect(PASSIVE_COMPETENCY_IDS).toEqual(["poise", "erudition", "awareness"]);
    expect(PASSIVE_COMPETENCY_SPECS.poise).toEqual({ id: "poise", attributeId: "presence", skillId: "influence" });
    expect(PASSIVE_COMPETENCY_SPECS.erudition).toEqual({ id: "erudition", attributeId: "intellect", skillId: "knowledge" });
    expect(PASSIVE_COMPETENCY_SPECS.awareness).toEqual({ id: "awareness", attributeId: "reflexes", skillId: "perception" });

    const attrs = { physical: 2, reflexes: 4, intellect: 3, presence: 5, spirit: 2 };
    const skills = { influence: 4, knowledge: 5, perception: 2 };
    const snapshot = structuredClone({ attrs, skills });

    const passive = calculatePassiveCompetencies(attrs, skills);
    expect(passive.poise.value).toBe(9);      // 5 + 4
    expect(passive.erudition.value).toBe(8);  // 3 + 5
    expect(passive.awareness.value).toBe(6);  // 4 + 2

    // Recalcula reativamente quando Atributos/Skills mudam e jamais muta entrada
    const updated = calculateCharacterDerived(
      { attributes: { ...attrs, presence: 7 }, skills: { ...skills, influence: 6 } },
      []
    );
    expect(updated.passiveCompetencies.poise.value).toBe(13);
    expect(updated.passiveCompetencies.poise.tierId).toBe("superhuman");
    expect(attrs).toEqual(snapshot.attrs);
    expect(skills).toEqual(snapshot.skills);
  });

  it("cobre todas as fronteiras da escala de classificação (0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11+)", () => {
    const cases = [
      [0, "inexistent", "Inexistente"],
      [1, "rudimentary", "Rudimentar"],
      [2, "rudimentary", "Rudimentar"],
      [3, "basic", "Básica"],
      [4, "basic", "Básica"],
      [5, "competent", "Competente"],
      [6, "competent", "Competente"],
      [7, "exceptional", "Excepcional"],
      [8, "exceptional", "Excepcional"],
      [9, "masterful", "Magistral"],
      [10, "masterful", "Magistral"],
      [11, "superhuman", "Extra-humana"],
      [15, "superhuman", "Extra-humana"]
    ];

    const ptBr = JSON.parse(fs.readFileSync(path.resolve("lang/pt-BR.json"), "utf8"));
    for (const [val, expectedId, expectedPt] of cases) {
      const cls = classifyPassiveCompetency(val);
      expect(cls.id).toBe(expectedId);
      expect(cls.isSuperhuman).toBe(val >= 11);
      expect(ptBr.ECHOES.PassiveCompetencies.tiers[cls.id]).toBe(expectedPt);
    }
    expect(PASSIVE_COMPETENCY_TIERS).toHaveLength(7);
  });

  it("interface exibe seção somente leitura de Competências Passivas e preserva sistema de abas/LIMITED", () => {
    const statsHbs = fs.readFileSync(path.resolve("templates/actor/parts/character-stats.hbs"), "utf8");
    expect(statsHbs).toContain('data-testid="pc-passive-competencies"');
    expect(statsHbs).toContain('data-testid="pc-passive-{{pc.id}}"');
    expect(statsHbs).toContain('data-testid="pc-passive-val-{{pc.id}}"');
    expect(statsHbs).toContain('data-testid="pc-passive-tier-{{pc.id}}"');
    expect(statsHbs).not.toContain("passiveCompetencies.poise"); // somente derivado em memória, sem input editável
  });
});
