import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { SCHEMA_VERSION, SYSTEM_VERSION } from "../../module/constants.mjs";
import { calculateCharacterDerived, calculateMaxPV } from "../../module/services/calculations.mjs";
import { evaluateMissGuardRestoration } from "../../module/services/combat.mjs";
import {
  applyDeathSaveCardPdReroll,
  evaluateDeathSaveDie,
  evaluateDeathSaveRerollEligibility
} from "../../module/services/death-saves.mjs";
import {
  EFFECT_CATALOG,
  EFFECT_PM_TIER_BY_ID,
  getIntensityLabel,
  getIntensityOptions
} from "../../module/services/effects-catalog.mjs";
import { calculateSuggestedPMCost } from "../../module/services/gifts.mjs";
import { buildV2ActorMigrationUpdate } from "../../module/services/migrations.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

describe("Echoes v2.0.1 — 7.1.1 Modelo C de PV Máximo", () => {
  it("calcula exatamente todos os valores de referência do Modelo C (4 + floor((Fís + Esp) / 3))", () => {
    expect(calculateMaxPV({ fisico: 0, espirito: 0 }).max).toBe(4);
    expect(calculateMaxPV({ fisico: 2, espirito: 1 }).max).toBe(5);
    expect(calculateMaxPV({ fisico: 3, espirito: 3 }).max).toBe(6);
    expect(calculateMaxPV({ fisico: 5, espirito: 4 }).max).toBe(7);
    expect(calculateMaxPV({ fisico: 5, espirito: 5 }).max).toBe(7);
    expect(calculateMaxPV({ fisico: 6, espirito: 6 }).max).toBe(8);
  });

  it("soma Ampliar PV Maior (+2) e pvGmBonus (+1) em Fís 2 + Esp 1 resultando em 8 PV, e respeita piso mínimo 1", () => {
    expect(calculateMaxPV({ fisico: 2, espirito: 1, bonusDons: 2, gmBonus: 1 }).max).toBe(8);
    expect(calculateMaxPV({ fisico: 0, espirito: 0, bonusDons: 0, gmBonus: -10 }).max).toBe(1);
    expect(calculateMaxPV({ fisico: 2, espirito: 1, bonusDons: 0, gmBonus: -50 }).max).toBe(1);
  });

  it("Atributo Efetivo temporário em Físico/Espírito NÃO altera pvMax; subir pvMax não cura; reduzir pvMax faz clamp", () => {
    const gift = { id: "g1", type: "gift", name: "Força Momentânea", system: { active: true, degree: 2 } };
    const effAttrMan = {
      id: "m1",
      type: "manifestation",
      name: "Vigor Temporário",
      system: {
        giftId: "g1",
        active: true,
        effectInstances: [
          {
            id: "ea1",
            type: "effectiveAttribute",
            enabled: true,
            config: { attributeId: "physical", intensity: "extreme", appliesToThresholds: true }
          },
          {
            id: "ea2",
            type: "effectiveAttribute",
            enabled: true,
            config: { attributeId: "spirit", intensity: "extreme", appliesToThresholds: true }
          }
        ]
      }
    };

    // Base Fís 2 + Esp 1 = 3 -> 5 PV mesmo com +3 Atributo Efetivo em ambos!
    const derived = calculateCharacterDerived(
      {
        attributes: { physical: 2, reflexes: 1, intellect: 1, presence: 1, spirit: 1 },
        skills: {},
        pvGmBonus: 0,
        hp: { value: 2 }
      },
      [gift, effAttrMan]
    );
    expect(derived.hp.max).toBe(5);
    expect(derived.hp.value).toBe(2);

    // Elevar pvMax via pvGmBonus (+3 -> 8 PV) NÃO cura PV reduzido (continua 2)
    const raised = calculateCharacterDerived(
      {
        attributes: { physical: 2, reflexes: 1, intellect: 1, presence: 1, spirit: 1 },
        skills: {},
        pvGmBonus: 3,
        hp: { value: 2 }
      },
      []
    );
    expect(raised.hp.max).toBe(8);
    expect(raised.hp.value).toBe(2);

    // Reduzir pvMax via pvGmBonus (-3 -> 2 PV) limita hp.value de 5 para 2
    const lowered = calculateCharacterDerived(
      {
        attributes: { physical: 2, reflexes: 1, intellect: 1, presence: 1, spirit: 1 },
        skills: {},
        pvGmBonus: -3,
        hp: { value: 5 }
      },
      []
    );
    expect(lowered.hp.max).toBe(2);
    expect(lowered.hp.value).toBe(2);
  });

  it("migração v2.0.1 inicializa pvGmBonus=0, faz clamp se pv.value > novoMax sem curar, e preserva NPCs", () => {
    expect(SYSTEM_VERSION).toBe("2.0.3");
    expect(SCHEMA_VERSION).toBe(5);

    // PC da v2.0 com Fís 0 + Esp 0 (novoMax 4) e 5/5 PV -> clamp para 4, pvGmBonus = 0
    const pcOver = {
      type: "character",
      system: {
        schemaVersion: 4,
        attributes: { physical: 0, spirit: 0 },
        hp: { base: 5, value: 5, modifier: 0 },
        guard: { high: true },
        sequelas: []
      },
      items: []
    };
    const updOver = buildV2ActorMigrationUpdate(pcOver);
    expect(updOver["system.pvGmBonus"]).toBe(0);
    expect(updOver["system.hp.value"]).toBe(4);

    // PC ferido (2 PV) com Fís 3 + Esp 3 (novoMax 6) -> NÃO cura para 6 (hp.value intocado!)
    const pcWounded = {
      type: "character",
      system: {
        schemaVersion: 4,
        attributes: { physical: 3, spirit: 3 },
        hp: { base: 5, value: 2, modifier: 0 },
        guard: { high: true },
        sequelas: []
      },
      items: []
    };
    const updWounded = buildV2ActorMigrationUpdate(pcWounded);
    expect(updWounded["system.pvGmBonus"]).toBe(0);
    expect(updWounded["system.hp.value"]).toBeUndefined();

    // NPC preserva integralmente hp.base e hp.value
    const npc = {
      type: "npc",
      system: {
        schemaVersion: 4,
        hp: { base: 12, value: 9, modifier: 0 },
        guard: { high: true },
        sequelas: [],
        npc: { category: "boss", supernaturalResilience: true },
        thresholds: { physical: { lr: 15 }, mental: { lr: 12 } }
      }
    };
    const updNpc = buildV2ActorMigrationUpdate(npc);
    expect(updNpc["system.hp.base"]).toBeUndefined();
    expect(updNpc["system.hp.value"]).toBeUndefined();
  });
});

describe("Echoes v2.0.1 — 7.1.2 Intensidade com Bônus, 6 Dimensões e Calculadora de PM Sugerido", () => {
  it("formata rótulos de Intensidade com (+1)/(+2)/(+3) para efeitos padrão e frequências para Ataque Adicional", () => {
    expect(getIntensityLabel("minor", ["amplifyDamage"])).toBe("Menor (+1)");
    expect(getIntensityLabel("major", ["amplifyLethality"])).toBe("Maior (+2)");
    expect(getIntensityLabel("extreme", ["increaseMaxHP"])).toBe("Extrema (+3)");

    expect(getIntensityLabel("minor", ["extraAttack"])).toBe("Menor (1 uso/cena)");
    expect(getIntensityLabel("major", ["extraAttack"])).toBe("Maior (2 usos/cena)");
    expect(getIntensityLabel("extreme", ["extraAttack"])).toBe("Extrema (1 uso/turno)");

    const eaOpts = getIntensityOptions("extraAttack");
    expect(eaOpts.map((o) => o.label)).toEqual([
      "Menor (1 uso/cena)",
      "Maior (2 usos/cena)",
      "Extrema (1 uso/turno)",
      "Personalizada"
    ]);
  });

  it("cobre todos os 33 efeitos canônicos na tabela de tiers da Calculadora e remove Intensidade das Dimensões", () => {
    expect(EFFECT_CATALOG).toHaveLength(33);
    for (const effect of EFFECT_CATALOG) {
      expect(EFFECT_PM_TIER_BY_ID[effect.id], `tier ausente para ${effect.id}`).toBeDefined();
    }

    const manModelSrc = fs.readFileSync(path.join(REPO_ROOT, "module/data/item-manifestation.mjs"), "utf8");
    const manTplSrc = fs.readFileSync(path.join(REPO_ROOT, "templates/item/manifestation.hbs"), "utf8");
    expect(manTplSrc).not.toContain('data-testid="dim-intensity"');
    expect(manTplSrc).not.toContain("system.dimensions.intensity");
    expect(manModelSrc).toContain("migrateData(source)");
  });

  it("calcula exatamente os cenários da Calculadora de PM Sugerido (incluindo anti-dupla cobrança e piso 1 PM)", () => {
    // 1. Amplificar Dano Maior (3) + Alcance Curta (+1) + Duração Cena (+1) -> 5 PM
    const r1 = calculateSuggestedPMCost({
      effectInstances: [
        { id: "e1", type: "amplifyDamage", enabled: true, config: { intensity: "major" } }
      ],
      dimensions: { range: "short", duration: "scene", activation: "action" }
    });
    expect(r1.sugerido).toBe(5);
    expect(r1.breakdown.length).toBeGreaterThanOrEqual(3);

    // 2. Ampliar Pontos de Vida Menor (2) + Ativação Passiva -> 2 PM (sem +2 duplicado!)
    const r2 = calculateSuggestedPMCost({
      effectInstances: [
        { id: "e2", type: "increaseMaxHP", enabled: true, config: { intensity: "minor" } }
      ],
      dimensions: { activation: "passive" }
    });
    expect(r2.sugerido).toBe(2);
    expect(r2.breakdown.some((row) => String(row.nota || "").includes("já incluído"))).toBe(true);

    // 3. Ataque Adicional Extrema (9) + Ativação Livre/Passiva -> 9 PM (sem dupla cobrança!)
    const r3 = calculateSuggestedPMCost({
      effectInstances: [
        { id: "e3", type: "extraAttack", enabled: true, config: { intensity: "extreme" } }
      ],
      dimensions: { activation: "free" }
    });
    expect(r3.sugerido).toBe(9);

    // 4. Múltiplos efeitos somam corretamente: Amplificar Teste Menor (1) + Teletransporte Maior (4) + Área Pequena (+1) = 6 PM
    const r4 = calculateSuggestedPMCost({
      effectInstances: [
        { id: "e4a", type: "amplifyTest", enabled: true, config: { intensity: "minor" } },
        { id: "e4b", type: "teleportation", enabled: true, config: { intensity: "major" } }
      ],
      dimensions: { area: "small", activation: "action" }
    });
    expect(r4.sugerido).toBe(6);

    // 5. Limitação Severa (-2) sobre efeito de 1 PM respeita piso mínimo de 1 PM
    const r5 = calculateSuggestedPMCost({
      effectInstances: [
        { id: "e5", type: "amplifyTest", enabled: true, config: { intensity: "minor" } }
      ],
      dimensions: { activation: "action" },
      pmCalculator: { controlTier: "standard", versatilityTier: "single", limitationTier: "severe" }
    });
    expect(r5.sugerido).toBe(1);

    // 6. Sem efeitos -> 0 PM
    const rEmpty = calculateSuggestedPMCost({ effectInstances: [] });
    expect(rEmpty.sugerido).toBe(0);
  });
});

describe("Echoes v2.0.1 — 7.1.3 Guarda em Ataque Errado e 7.1.4 Death Save no Card", () => {
  it("evaluateMissGuardRestoration sinaliza restauração apenas em erro contra Guarda Aberta", () => {
    expect(evaluateMissGuardRestoration({ hit: false, targetGuardHigh: false })).toEqual({
      podeRestaurarGuarda: true,
      proximaGuarda: true
    });
    expect(evaluateMissGuardRestoration({ hit: false, targetGuardHigh: true })).toEqual({
      podeRestaurarGuarda: false,
      proximaGuarda: true
    });
    expect(evaluateMissGuardRestoration({ hit: true, targetGuardHigh: false })).toEqual({
      podeRestaurarGuarda: false,
      proximaGuarda: false
    });
    expect(evaluateMissGuardRestoration({ hit: false, targetGuardHigh: false, ignoreGuard: true })).toEqual({
      podeRestaurarGuarda: false,
      proximaGuarda: false
    });
  });

  it("classifica 1 / 2–10 / 11–19 / 20 e gerencia Rerrolagem de 2 PD no card bloqueando 2º uso e uso pós-registro", () => {
    expect(evaluateDeathSaveDie(1)).toMatchObject({ outcome: "critFailure", failuresDelta: 2, successesDelta: 0 });
    expect(evaluateDeathSaveDie(2)).toMatchObject({ outcome: "failure", failuresDelta: 1, successesDelta: 0 });
    expect(evaluateDeathSaveDie(10)).toMatchObject({ outcome: "failure", failuresDelta: 1, successesDelta: 0 });
    expect(evaluateDeathSaveDie(11)).toMatchObject({ outcome: "success", successesDelta: 1, failuresDelta: 0 });
    expect(evaluateDeathSaveDie(19)).toMatchObject({ outcome: "success", successesDelta: 1, failuresDelta: 0 });
    expect(evaluateDeathSaveDie(20)).toMatchObject({ outcome: "critSuccess", successesDelta: 2, failuresDelta: 0 });

    // Rerrolagem válida: consome 2 PD, substitui resultado e marca rerolledWithPd = true
    const reroll1 = applyDeathSaveCardPdReroll({
      registered: false,
      isPc: true,
      currentPd: 3,
      rerolledWithPd: false,
      newDieResult: 18,
      currentSaves: { successes: 1, failures: 1 }
    });
    expect(reroll1.allowed).toBe(true);
    expect(reroll1.cost).toBe(2);
    expect(reroll1.nextPd).toBe(1);
    expect(reroll1.dieResult).toBe(18);
    expect(reroll1.rerolledWithPd).toBe(true);
    expect(reroll1.preview.next.successes).toBe(2);

    // 2ª rerrolagem por PD no mesmo card -> bloqueada!
    const reroll2 = applyDeathSaveCardPdReroll({
      registered: false,
      isPc: true,
      currentPd: 3,
      rerolledWithPd: true,
      newDieResult: 20,
      currentSaves: { successes: 1, failures: 1 }
    });
    expect(reroll2.allowed).toBe(false);
    expect(reroll2.reason).toBe("alreadyRerolled");

    // Rerrolagem após registro -> bloqueada!
    const afterReg = evaluateDeathSaveRerollEligibility({
      isPc: true,
      currentPd: 3,
      alreadyRerolled: false,
      registered: true
    });
    expect(afterReg.allowed).toBe(false);
    expect(afterReg.reason).toBe("alreadyRegistered");
  });

  it("valida UI de Duelo sem parênteses de tipo e renomeação 'Rolagem Rápida'", () => {
    const duelAppSrc = fs.readFileSync(path.join(REPO_ROOT, "module/ui/duel-app.mjs"), "utf8");
    const ptBr = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "lang/pt-BR.json"), "utf8"));
    const consTpl = fs.readFileSync(path.join(REPO_ROOT, "templates/actor/parts/consequences.hbs"), "utf8");
    const npcTpl = fs.readFileSync(path.join(REPO_ROOT, "templates/actor/npc.hbs"), "utf8");

    expect(duelAppSrc).not.toContain("TYPES.Actor.");
    expect(ptBr.ECHOES.Header.quickTest).toBe("Rolagem Rápida");
    expect(consTpl).not.toContain('data-testid="hp-base-input"');
    expect(npcTpl).not.toContain('data-testid="npc-hp-base"');
  });
});
