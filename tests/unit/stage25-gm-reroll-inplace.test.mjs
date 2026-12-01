import { describe, it, expect } from "vitest";
import {
  buildGmRerollHistoryEntry,
  canUserGmRerollMessage,
  extractMessageVisibility,
  inspectRerollReconciliationCapability
} from "../../module/services/chat-reroll.mjs";

describe("Etapa 2.5 — Rerrolar (GM) no Mesmo ChatMessage (In-Place)", () => {
  it("filtra rigorosamente cards pertencentes ao Echoes e bloqueia cards externos ou não-GM", () => {
    for (const cardType of ["check", "npcCheck", "attack", "damageManual", "deathSave", "initiative"]) {
      const msg = { id: `m_${cardType}`, rolls: [{ formula: "2d6", total: 7 }], flags: { echoes: { cardType } } };
      expect(canUserGmRerollMessage(msg, { isGM: true })).toBe(true);
      expect(canUserGmRerollMessage(msg, { isGM: false })).toBe(false);
    }

    // Cards de duelo ou consequência sem rolagem ou de terceiros NÃO entram como rerroláveis genéricos
    expect(canUserGmRerollMessage({
      id: "m_duel",
      rolls: [{ formula: "2d6", total: 9 }],
      flags: { echoes: { cardType: "duelExchange" } }
    }, { isGM: true })).toBe(false);

    expect(canUserGmRerollMessage({
      id: "m_other_module",
      rolls: [{ formula: "1d20", total: 15 }],
      flags: { someOtherModule: { foo: true } }
    }, { isGM: true })).toBe(false);
  });

  it("exige reconciliação manual para ataque/dano já aplicado (nunca re-habilita Aplicar dano)", () => {
    const appliedAttack = {
      id: "atk1",
      flags: {
        echoes: {
          cardType: "attack",
          consequenceApplied: true,
          attackCard: { damageState: "applied" }
        }
      }
    };
    const cap = inspectRerollReconciliationCapability(appliedAttack);
    expect(cap.hasAppliedEffects).toBe(true);
    expect(cap.canSafelyReconcile).toBe(false);
    expect(cap.kind).toBe("appliedAttack");
    expect(cap.reason).toBe("manualReconciliationRequired");
  });

  it("buildGmRerollHistoryEntry gera entrada auditável imutável para histórico GM", () => {
    const entry = buildGmRerollHistoryEntry({
      id: "gmrr_test1",
      rollType: "attack",
      rollIndex: 0,
      formula: "2d6 + 4",
      previousTotal: 9,
      previousFaces: [2, 3],
      newTotal: 15,
      newFaces: [5, 6],
      gmUserId: "gm123",
      gmUserName: "TestBotGM",
      manualReconciliationNeeded: true,
      note: "Reconciliação manual necessária."
    });

    expect(entry.id).toBe("gmrr_test1");
    expect(entry.previousTotal).toBe(9);
    expect(entry.previousFaces).toEqual([2, 3]);
    expect(entry.newTotal).toBe(15);
    expect(entry.newFaces).toEqual([5, 6]);
    expect(entry.manualReconciliationNeeded).toBe(true);
    expect(entry.gmUserId).toBe("gm123");
    expect(typeof entry.timestamp).toBe("string");
  });

  it("preserva visibilidade de mensagens blind/gm/self/public em Set ou Array", () => {
    expect(extractMessageVisibility({ whisper: new Set(["gm1"]), blind: true })).toEqual({
      whisper: ["gm1"],
      blind: true,
      isPrivate: true
    });
  });
});
