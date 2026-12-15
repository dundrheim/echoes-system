import { describe, expect, it, vi } from "vitest";
import { auditV312Transition } from "../../module/services/migrations.mjs";

describe("Echoes 3.1.2 — M8: Auditoria Somente-Leitura e Compatibilidade (I06, I08)", () => {
  it("I06/I08: detecta VT numérica legada, Guarda Aberta, múltiplas fontes de Ataque Adicional, tokens sintéticos e combates ativos sem mutar documentos", () => {
    const updateSpy = vi.fn();
    const pcLegacyVt = {
      id: "pc-vt",
      uuid: "Actor.pc-vt",
      name: "Agente VT Legada",
      type: "character",
      system: { tacticalAdvantage: 3, guard: { high: false } },
      items: [],
      update: updateSpy
    };
    const pcMultiEa = {
      id: "pc-ea",
      uuid: "Actor.pc-ea",
      name: "Agente Múltiplas Fontes",
      type: "character",
      system: { tacticalAdvantage: 0, guard: { high: true } },
      items: [
        { id: "g1", type: "gift", system: { active: true } },
        { id: "m1", type: "manifestation", system: { giftId: "g1", active: true, effectInstances: [{ type: "extraAttack", enabled: true }] } },
        { id: "m2", type: "manifestation", system: { giftId: "g1", active: true, effectInstances: [{ type: "extraAttack", enabled: true }] } }
      ],
      update: updateSpy
    };
    const synthTokenActor = {
      id: "npc-base",
      uuid: "Scene.1.Token.t1.Actor.npc-base",
      name: "Capanga Sintético",
      type: "npc",
      isToken: true,
      token: { actorLink: false },
      system: { guard: { high: false } },
      items: [],
      update: updateSpy
    };
    const combat = {
      id: "comb-1",
      started: true,
      round: 2,
      combatants: [{ id: "c1", getFlag: () => undefined }]
    };

    const first = auditV312Transition({ actors: [pcLegacyVt, pcMultiEa, synthTokenActor], combats: [combat] });
    const second = auditV312Transition({ actors: [pcLegacyVt, pcMultiEa, synthTokenActor], combats: [combat] });

    expect(first.readOnly).toBe(true);
    expect(first.counts).toEqual({
      legacyNumericVt: 1,
      openGuard: 2,
      multiExtraAttack: 1,
      syntheticTokens: 1,
      activeCombats: 1
    });
    expect(first).toEqual(second);
    expect(updateSpy).not.toHaveBeenCalled();
    expect(pcLegacyVt.system.tacticalAdvantage).toBe(3);
    expect(pcLegacyVt.system.guard.high).toBe(false);
  });
});
