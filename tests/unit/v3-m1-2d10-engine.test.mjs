import { describe, it, expect, vi, afterEach } from "vitest";
import { RULES, SYSTEM_ID } from "../../module/constants.mjs";
import { ECHOES_CONFIG } from "../../module/config.mjs";
import {
  buildCheckFormula,
  evaluateCheckResult,
  evaluateNatural2d10Faces,
  getConfiguredNaturalCritBonusDice,
  getDifficultyMeta,
  isLegacy2d6ChatMessage
} from "../../module/services/rolls.mjs";
import { evaluateDeathSaveDie, evaluateMedicineStabilize } from "../../module/services/death-saves.mjs";
import { rerollCheckWithDetermination, registerCheckPdRerollQuery, CHECK_PD_REROLL_QUERY_KEY } from "../../module/services/determination.mjs";
import { gmRerollChatMessage, inspectRerollReconciliationCapability } from "../../module/services/chat-reroll.mjs";
import { DEFAULT_WEAPON_PRESETS } from "../../module/services/ranges.mjs";

const ORIGINAL_GLOBALS = {
  game: globalThis.game,
  ui: globalThis.ui,
  CONFIG: globalThis.CONFIG,
  foundry: globalThis.foundry,
  fromUuid: globalThis.fromUuid
};

afterEach(() => {
  globalThis.game = ORIGINAL_GLOBALS.game;
  globalThis.ui = ORIGINAL_GLOBALS.ui;
  globalThis.CONFIG = ORIGINAL_GLOBALS.CONFIG;
  globalThis.foundry = ORIGINAL_GLOBALS.foundry;
  globalThis.fromUuid = ORIGINAL_GLOBALS.fromUuid;
});

describe("Echoes v3.0 — M1: Motor de Resolução 2d10, Críticos, Shifts, Dificuldades e Compatibilidade v2", () => {
  it("M1.1 / M1.2: enumera os 100 resultados ordenados de 2d10 e confirma 3% falha crítica, 3% sucesso crítico e 94% convencional", () => {
    let fumbles = 0;
    let crits = 0;
    let normals = 0;
    const fumblePairs = [];
    const critPairs = [];

    for (let d1 = 1; d1 <= 10; d1++) {
      for (let d2 = 1; d2 <= 10; d2++) {
        const res = evaluateNatural2d10Faces([d1, d2]);
        expect(res.naturalFaces).toEqual([d1, d2]);
        expect(res.naturalSum).toBe(d1 + d2);
        // Testes não ofensivos nunca somam dado bônus de crítico (M1.2 / D6)
        expect(res.bonusDice).toBe(0);
        expect(res.bonusFormula).toBeNull();

        if (res.isNaturalFumble) {
          fumbles += 1;
          fumblePairs.push(`${d1},${d2}`);
          expect(res.isNaturalCrit).toBe(false);
          expect(res.category).toBe("fumble");
        } else if (res.isNaturalCrit) {
          crits += 1;
          critPairs.push(`${d1},${d2}`);
          expect(res.isNaturalFumble).toBe(false);
          expect(res.category).toBe("crit");
        } else {
          normals += 1;
          expect(res.category).toBe("normal");
        }
      }
    }

    expect(fumbles).toBe(3);
    expect(crits).toBe(3);
    expect(normals).toBe(94);
    expect(fumblePairs).toEqual(["1,1", "1,2", "2,1"]);
    expect(critPairs).toEqual(["9,10", "10,9", "10,10"]);

    // Faces inválidas ou fora da faixa 1..10 nunca disparam crítico/falha crítica
    expect(evaluateNatural2d10Faces([]).category).toBe("invalid");
    expect(evaluateNatural2d10Faces([10]).category).toBe("invalid");
    expect(evaluateNatural2d10Faces([0, 2]).category).toBe("invalid");
    expect(evaluateNatural2d10Faces([11, 10]).category).toBe("invalid");
    expect(evaluateNatural2d10Faces([Number.NaN, 10]).category).toBe("invalid");
  });

  it("M1.2 / M1.3: críticos prevalecem sobre modificadores extremos, sucesso crítico abaixo da CD gera 0 Shifts e falha crítica acima da CD falha", () => {
    // Sucesso crítico com modificador negativo extremo (total 9 < CD 30) -> sucesso automático com 0 Shifts!
    const critBelow = evaluateCheckResult(19 - 10, 30, { isNaturalCrit: true });
    expect(critBelow.success).toBe(true);
    expect(critBelow.shifts).toBe(0);
    expect(critBelow.margin).toBe(-21);
    expect(critBelow.autoSuccessBelowDifficulty).toBe(true);

    // Sucesso crítico acima da CD -> mantém Shifts reais sem inventar Shifts extras
    const critAbove = evaluateCheckResult(20 + 8, 22, { isNaturalCrit: true });
    expect(critAbove.success).toBe(true);
    expect(critAbove.shifts).toBe(6);
    expect(critAbove.autoSuccessBelowDifficulty).toBe(false);

    // Falha crítica com modificador positivo extremo (total 52 >= CD 8) -> falha automática com 0 Shifts!
    const fumbleAbove = evaluateCheckResult(2 + 50, 8, { isNaturalFumble: true });
    expect(fumbleAbove.success).toBe(false);
    expect(fumbleAbove.shifts).toBe(0);
    expect(fumbleAbove.autoFailAboveDifficulty).toBe(true);

    // Rolagem aberta (sem CD)
    const openCrit = evaluateCheckResult(19, null, { isNaturalCrit: true });
    expect(openCrit.hasDifficulty).toBe(false);
    expect(openCrit.success).toBe(true);
    expect(openCrit.shifts).toBe(0);

    const openFumble = evaluateCheckResult(3, null, { isNaturalFumble: true });
    expect(openFumble.success).toBe(false);
    expect(openFumble.shifts).toBe(0);
  });

  it("M1.1 / M1.4 / D1 / D6: fórmula 2d10, 11 dificuldades canônicas, Medicina CD 18 e naturalCritBonusDice sem efeito operacional", () => {
    expect(RULES.resolutionDice).toBe("2d10");
    expect(buildCheckFormula([])).toBe("2d10");
    expect(buildCheckFormula([3, 4, -2])).toBe("2d10 + 3 + 4 - 2");

    expect(RULES.difficulties).toEqual([8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 30]);
    expect(ECHOES_CONFIG.difficulties).toHaveLength(11);
    expect(getDifficultyMeta(8).id).toBe("trivial");
    expect(getDifficultyMeta(14).id).toBe("moderate");
    expect(getDifficultyMeta(18).id).toBe("hard");
    expect(getDifficultyMeta(30).id).toBe("legendary");
    expect(getDifficultyMeta(32).id).toBe("custom");
    expect(getDifficultyMeta(null).id).toBe("none");

    // D1: Medicina para estabilização recalibrada para 18, respeitando críticos 2d10
    expect(RULES.medicineStabilizeDifficulty).toBe(18);
    expect(evaluateMedicineStabilize({ total: 17 }).stabilized).toBe(false);
    expect(evaluateMedicineStabilize({ total: 18 }).stabilized).toBe(true);
    expect(evaluateMedicineStabilize({ total: 15, isNaturalCrit: true })).toMatchObject({
      stabilized: true,
      shifts: 0,
      addsFailureOnMiss: false
    });
    expect(evaluateMedicineStabilize({ total: 24, isNaturalFumble: true })).toMatchObject({
      stabilized: false,
      shifts: 0,
      addsFailureOnMiss: false
    });

    // D6: setting legado naturalCritBonusDice não tem efeito operacional na v3.0
    globalThis.game = { settings: { get: () => 2 } };
    expect(getConfiguredNaturalCritBonusDice()).toBe(0);
    expect(RULES.naturalCritBonusDiceDefault).toBe(0);
  });

  it("M1.5 / D2: detecta e bloqueia rerrolagens (1 PD e GM) em cards históricos 2d6 sem consumir PD e sem alterar Death Saves ou dano manual", async () => {
    const legacyCheckMsg = {
      id: "legacy-chk-1",
      isAuthor: true,
      rolls: [{ formula: "2d6 + 5" }],
      flags: {
        [SYSTEM_ID]: {
          cardType: "check",
          actorId: "pc1",
          actorUuid: "Actor.pc1",
          difficulty: 14,
          total: 12,
          checkCard: { formula: "2d6 + 5" }
        }
      },
      setFlag: vi.fn(),
      update: vi.fn()
    };

    const v3CheckMsg = {
      id: "v3-chk-1",
      rolls: [{ formula: "2d10 + 5" }],
      flags: {
        [SYSTEM_ID]: {
          cardType: "check",
          resolutionEngine: "2d10",
          rulesVersion: "3.0"
        }
      }
    };

    const deathSaveMsg = {
      id: "ds-1",
      rolls: [{ formula: "1d20" }],
      flags: { [SYSTEM_ID]: { cardType: "deathSave" } }
    };

    const manualDamage2d6Msg = {
      id: "dmg-1",
      rolls: [{ formula: "2d6 + 3" }],
      flags: { [SYSTEM_ID]: { cardType: "damageManual" } }
    };

    expect(isLegacy2d6ChatMessage(legacyCheckMsg)).toBe(true);
    expect(isLegacy2d6ChatMessage(v3CheckMsg)).toBe(false);
    expect(isLegacy2d6ChatMessage(deathSaveMsg)).toBe(false);
    expect(isLegacy2d6ChatMessage(manualDamage2d6Msg)).toBe(false);
    expect(inspectRerollReconciliationCapability(legacyCheckMsg)).toMatchObject({
      legacyBlocked: true,
      reason: "legacy2d6Blocked"
    });

    const pc = {
      id: "pc1",
      uuid: "Actor.pc1",
      type: "character",
      name: "Helena",
      isOwner: true,
      system: { determination: { value: 3, max: 3 } },
      testUserPermission: () => true,
      update: vi.fn()
    };
    const gm = { id: "gm1", isGM: true };
    const warn = vi.fn();
    globalThis.ui = { notifications: { warn, info: vi.fn(), error: vi.fn() } };
    globalThis.CONFIG = { queries: {} };
    globalThis.fromUuid = vi.fn(async () => pc);
    globalThis.game = {
      user: gm,
      users: { get: (id) => (id === "gm1" ? gm : null) },
      actors: { get: (id) => (id === "pc1" ? pc : null) },
      messages: { get: (id) => (id === "legacy-chk-1" ? legacyCheckMsg : null) },
      i18n: { localize: (k) => k, format: (k) => k }
    };

    // Tentativa de rerrolagem com 1 PD em card histórico 2d6 -> bloqueada, 0 PD consumido, aviso explícito
    const pdRes = await rerollCheckWithDetermination(legacyCheckMsg);
    expect(pdRes).toBeNull();
    expect(pc.update).not.toHaveBeenCalled();
    expect(pc.system.determination.value).toBe(3);
    expect(legacyCheckMsg.setFlag).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("ECHOES.V3.legacy2d6RerollBlocked");

    // Query autoritativa de 1 PD também rejeita card histórico 2d6 (após auth fail-closed) sem consumir PD
    registerCheckPdRerollQuery();
    const qRes = await globalThis.CONFIG.queries[CHECK_PD_REROLL_QUERY_KEY](
      { messageId: "legacy-chk-1", userId: "gm1" },
      { user: gm }
    );
    expect(qRes).toEqual({ ok: false, reason: "legacy2d6Blocked" });
    expect(pc.update).not.toHaveBeenCalled();

    // Tentativa de Rerrolar (GM) em card histórico 2d6 -> bloqueada sem mutar card
    warn.mockClear();
    const gmRes = await gmRerollChatMessage(legacyCheckMsg);
    expect(gmRes).toBeNull();
    expect(legacyCheckMsg.update).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("ECHOES.V3.legacy2d6RerollBlocked");
  });

  it("M1.1: preserva rolagens fora do motor convencional (Death Save 1d20 e dados de dano 2d6 do arsenal)", () => {
    expect(evaluateDeathSaveDie(1)).toMatchObject({ outcome: "critFailure", failuresDelta: 2 });
    expect(evaluateDeathSaveDie(10)).toMatchObject({ outcome: "failure", failuresDelta: 1 });
    expect(evaluateDeathSaveDie(11)).toMatchObject({ outcome: "success", successesDelta: 1 });
    expect(evaluateDeathSaveDie(20)).toMatchObject({ outcome: "critSuccess", successesDelta: 2 });
    expect(DEFAULT_WEAPON_PRESETS.longsword.damageFormula).toBe("2d6");
    expect(DEFAULT_WEAPON_PRESETS.twoHandedWeapon.damageFormula).toBe("2d6");
  });
});
