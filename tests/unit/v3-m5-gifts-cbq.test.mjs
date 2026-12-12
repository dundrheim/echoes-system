import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { GIFT_ORIGINS, RULES } from "../../module/constants.mjs";
import { ECHOES_CONFIG } from "../../module/config.mjs";
import {
  calculateCharacterDerived,
  calculateCharacterGiftDegreeSummary,
  calculateGiftPmMax,
  calculateGiftPmSummary,
  enforceGiftDegreePolicy
} from "../../module/services/calculations.mjs";
import {
  buildV1ActorMigrationUpdate,
  computeInitialGiftDegreeBudget
} from "../../module/services/migrations.mjs";

describe("Echoes v3.0 — M5: Dons (Graus 1–10), Orçamento Compartilhado e CBQ (D7)", () => {
  it("amplia escala convencional 1–10 (3–30 PM) e preserva valores extraordinários do GM sem clamp", () => {
    expect(RULES.giftDegreeMin).toBe(1);
    expect(RULES.giftDegreeMax).toBe(10);
    expect(RULES.pmPerDegree).toBe(3);

    for (let deg = 1; deg <= 10; deg++) {
      expect(calculateGiftPmMax(deg)).toBe(deg * 3);
    }

    // Valores extraordinários autorizados pelo GM (ex.: Grau 12 -> 36 PM)
    expect(calculateGiftPmMax(12)).toBe(36);
  });

  it("contabiliza apenas Dons (jamais Manifestações), preserva valores negativos e diferencia 0 explícito de legado null", () => {
    const giftsAndMans = [
      { id: "g1", type: "gift", system: { degree: 4, active: true } },
      { id: "g2", type: "gift", system: { degree: 3, active: true } },
      { id: "m1", type: "manifestation", system: { giftId: "g1", pmCost: 9, active: true } },
      { id: "m2", type: "manifestation", system: { giftId: "g2", pmCost: 6, active: true } }
    ];

    // Orçamento disponível
    const okSummary = calculateCharacterGiftDegreeSummary({ giftDegreeBudget: 10 }, giftsAndMans);
    expect(okSummary).toMatchObject({
      budget: 10,
      spent: 7,
      remaining: 3,
      overBudget: false,
      exceeded: 0,
      giftCount: 2,
      hasConfiguredBudget: true
    });

    // Orçamento excedido preserva resultado negativo exato
    const overSummary = calculateCharacterGiftDegreeSummary({ giftDegreeBudget: 5 }, giftsAndMans);
    expect(overSummary).toMatchObject({
      budget: 5,
      spent: 7,
      remaining: -2,
      overBudget: true,
      exceeded: 2
    });

    // Orçamento explícito = 0 NÃO é confundido com ausência de orçamento legado
    const zeroSummary = calculateCharacterGiftDegreeSummary({ giftDegreeBudget: 0 }, giftsAndMans);
    expect(zeroSummary).toMatchObject({
      budget: 0,
      spent: 7,
      remaining: -7,
      overBudget: true,
      exceeded: 7,
      hasConfiguredBudget: true,
      isLegacyUninitialized: false
    });

    // Legado (null / undefined) usa soma atual sem acusar falso excesso antes da migração
    const legacySummary = calculateCharacterGiftDegreeSummary({ giftDegreeBudget: null }, giftsAndMans);
    expect(legacySummary).toMatchObject({
      budget: 7,
      spent: 7,
      remaining: 0,
      overBudget: false,
      hasConfiguredBudget: false,
      isLegacyUninitialized: true
    });
  });

  it("orçamento compartilhado de Graus é independente do Nível de Agente", () => {
    const items = [
      { id: "g1", type: "gift", system: { degree: 6, active: true } },
      { id: "m1", type: "manifestation", system: { giftId: "g1", pmCost: 12, active: true } }
    ];
    const d1 = calculateCharacterDerived({ level: 1, giftDegreeBudget: 8 }, items);
    const d10 = calculateCharacterDerived({ level: 10, giftDegreeBudget: 8 }, items);

    expect(d1.giftDegrees).toEqual(d10.giftDegrees);
    expect(d1.giftDegrees.budget).toBe(8);
    expect(d1.giftDegrees.spent).toBe(6);
    expect(d1.giftDegrees.remaining).toBe(2);
  });

  it("PM permanece isolado por Dom, sem transferência entre Dons e preservando Manifestações ao reduzir Grau", () => {
    const giftAMans = [
      { id: "m1", type: "manifestation", system: { giftId: "gA", pmCost: 8, active: true } },
      { id: "m2", type: "manifestation", system: { giftId: "gA", pmCost: 7, active: true } }
    ];
    const giftBMans = [
      { id: "m3", type: "manifestation", system: { giftId: "gB", pmCost: 3, active: true } }
    ];

    // Dom A no Grau 6 (18 PM) -> reduz para Grau 3 (9 PM): 15 PM preservados, sem apagar ou transferir de Dom B!
    const beforeA = calculateGiftPmSummary(6, giftAMans);
    const afterA = calculateGiftPmSummary(3, giftAMans);
    const pmB = calculateGiftPmSummary(4, giftBMans);

    expect(beforeA).toMatchObject({ max: 18, spent: 15, remaining: 3, overBudget: false });
    expect(afterA).toMatchObject({ max: 9, spent: 15, remaining: -6, overBudget: true });
    expect(pmB).toMatchObject({ max: 12, spent: 3, remaining: 9, overBudget: false });
    expect(giftAMans).toHaveLength(2);
    expect(giftAMans[0].system.pmCost).toBe(8);
    expect(giftAMans[1].system.pmCost).toBe(7);
  });

  it("enforceGiftDegreePolicy: jogador respeita 1–10 e orçamento, enquanto GM edita livremente sem clamps destrutivos", () => {
    // Jogador pode subir dentro do orçamento e até 10
    expect(
      enforceGiftDegreePolicy({
        currentDegree: 4,
        nextDegree: 8,
        isGM: false,
        actorGiftDegreeBudget: 10,
        otherGiftsSpent: 2
      })
    ).toMatchObject({ allowed: true, sanitizedValue: 8 });

    // Jogador bloqueado ao exceder orçamento compartilhado
    expect(
      enforceGiftDegreePolicy({
        currentDegree: 4,
        nextDegree: 9,
        isGM: false,
        actorGiftDegreeBudget: 10,
        otherGiftsSpent: 2
      })
    ).toMatchObject({ allowed: false, code: "giftDegreeOverBudget", sanitizedValue: 4 });

    // Jogador bloqueado acima do teto convencional 10
    expect(
      enforceGiftDegreePolicy({
        currentDegree: 10,
        nextDegree: 11,
        isGM: false,
        actorGiftDegreeBudget: 20,
        otherGiftsSpent: 0
      })
    ).toMatchObject({ allowed: false, code: "exceedsConventionalMax", sanitizedValue: 10 });

    // Jogador preserva valor extraordinário concedido pelo GM e pode reduzir
    expect(
      enforceGiftDegreePolicy({
        currentDegree: 12,
        nextDegree: 12,
        isGM: false,
        actorGiftDegreeBudget: 10,
        otherGiftsSpent: 0
      })
    ).toMatchObject({ allowed: true, sanitizedValue: 12 });
    expect(
      enforceGiftDegreePolicy({
        currentDegree: 12,
        nextDegree: 10,
        isGM: false,
        actorGiftDegreeBudget: 10,
        otherGiftsSpent: 0
      })
    ).toMatchObject({ allowed: true, sanitizedValue: 10 });

    // GM tem liberdade total acima de 10 e do orçamento
    expect(
      enforceGiftDegreePolicy({
        currentDegree: 8,
        nextDegree: 14,
        isGM: true,
        actorGiftDegreeBudget: 5,
        otherGiftsSpent: 3
      })
    ).toMatchObject({ allowed: true, sanitizedValue: 14 });
  });

  it("D7: inclui origem canônica extraordinaryTraining localizada como Treinamento Extraordinário sem alterar origens legadas", () => {
    expect(GIFT_ORIGINS).toContain("extraordinaryTraining");
    expect(ECHOES_CONFIG.giftOrigins.extraordinaryTraining).toBe("ECHOES.GiftOrigins.extraordinaryTraining");
    for (const legacyOrigin of ["pact", "magic", "relic", "innate", "mutation", "technology", "other"]) {
      expect(GIFT_ORIGINS).toContain(legacyOrigin);
    }

    const ptBr = JSON.parse(fs.readFileSync(path.resolve("lang/pt-BR.json"), "utf8"));
    expect(ptBr.ECHOES.GiftOrigins.extraordinaryTraining).toBe("Treinamento Extraordinário");
  });

  it("Migração idempotente: inicializa giftDegreeBudget para legados sem sobrescrever 0 ou valor do GM", () => {
    const legacyActor = {
      type: "character",
      _source: { system: { schemaVersion: 4 } },
      items: [
        { type: "gift", system: { degree: 4 } },
        { type: "gift", system: { degree: 2 } },
        { type: "manifestation", system: { pmCost: 9 } }
      ]
    };
    expect(computeInitialGiftDegreeBudget(legacyActor)).toBe(6);
    const migUpdate = buildV1ActorMigrationUpdate(legacyActor);
    expect(migUpdate["system.giftDegreeBudget"]).toBe(6);

    // Orçamento explícito 0 ou já configurado pelo GM jamais é sobrescrito
    const explicitZeroActor = {
      type: "character",
      _source: { system: { schemaVersion: 4, giftDegreeBudget: 0 } },
      items: [{ type: "gift", system: { degree: 5 } }]
    };
    expect(computeInitialGiftDegreeBudget(explicitZeroActor)).toBeNull();
    const zeroUpdate = buildV1ActorMigrationUpdate(explicitZeroActor);
    expect("system.giftDegreeBudget" in zeroUpdate).toBe(false);

    const gmConfiguredActor = {
      type: "character",
      _source: { system: { schemaVersion: 4, giftDegreeBudget: 12 } },
      items: [{ type: "gift", system: { degree: 5 } }]
    };
    expect(computeInitialGiftDegreeBudget(gmConfiguredActor)).toBeNull();
  });

  it("Templates e documentos protegem orçamento GM-only, escala 1–10 e tokens sintéticos", () => {
    const giftsHbs = fs.readFileSync(path.resolve("templates/actor/parts/character-gifts.hbs"), "utf8");
    expect(giftsHbs).toContain('data-testid="pc-gift-degree-budget-bar"');
    expect(giftsHbs).toContain('data-testid="pc-gift-degree-budget-input"');
    expect(giftsHbs).toContain('data-testid="pc-gift-degree-budget-readonly"');
    expect(giftsHbs).toContain('data-testid="pc-gift-degree-over-alert"');
    expect(giftsHbs).toContain("(1–{{../giftDegreeMax}})");
    expect(giftsHbs).not.toContain('max="5"');

    const giftSheetHbs = fs.readFileSync(path.resolve("templates/item/gift.hbs"), "utf8");
    expect(giftSheetHbs).toContain("(1–{{giftDegreeMax}})");
    expect(giftSheetHbs).toContain('data-testid="gift-sheet-pm-over-alert"');
    expect(giftSheetHbs).not.toContain('max="5"');

    const actorSrc = fs.readFileSync(path.resolve("module/documents/echoes-actor.mjs"), "utf8");
    expect(actorSrc).toContain('if ("giftDegreeBudget" in changed.system)');
    expect(actorSrc).toContain("delete changed.system.giftDegreeBudget");

    const itemSrc = fs.readFileSync(path.resolve("module/documents/echoes-item.mjs"), "utf8");
    expect(itemSrc).toContain("enforceGiftDegreePolicy");
    expect(itemSrc).toContain("calculateCharacterGiftDegreeSummary");
  });
});
