import { describe, it, expect, afterEach, vi } from "vitest";
import { updateCombatantResources } from "../../module/services/tactics.mjs";
import { resolveTargetDefense } from "../../module/services/combat.mjs";

const savedGame = globalThis.game;

describe("Onda 1 — Regressões de Estabilização Funcional (ECH-08 e ECH-09)", () => {
  afterEach(() => {
    if (savedGame === undefined) delete globalThis.game;
    else globalThis.game = savedGame;
    vi.restoreAllMocks();
  });

  it("ECH-08: updateCombatantResources reseta extraAttackUsedThisTurn quando resetExtraAttackTurn: true", async () => {
    globalThis.game = { user: { isGM: true } };
    const actor = {
      isOwner: true,
      update: vi.fn(async () => {})
    };
    const combatant = {
      actor,
      setFlag: vi.fn(async () => {})
    };

    await updateCombatantResources(combatant, {
      mainActionUsed: false,
      movementUsed: false,
      reactionUsed: false,
      resetExtraAttackTurn: true
    });

    expect(actor.update).toHaveBeenCalledWith(
      expect.objectContaining({
        "system.combatResources.extraAttackUsedThisTurn": false
      })
    );
  });

  it("ECH-09: resolveTargetDefense preserva Defesa 0 em NPC e aplica amplifyDefense (defensePhysicalBonus)", () => {
    const gift = { id: "g1", type: "gift", system: { active: true } };
    const manif = {
      id: "m1",
      type: "manifestation",
      name: "Escudo Sombrio",
      system: {
        giftId: "g1",
        active: true,
        effectInstances: [
          { type: "amplifyDefense", enabled: true, config: { target: "physical", bonus: 2 } }
        ]
      }
    };

    const npcZero = {
      type: "npc",
      items: [],
      system: { defenses: { physical: 0, mental: 10 } }
    };
    const resZero = resolveTargetDefense(npcZero, { damageType: "physical" });
    expect(resZero.base).toBe(0);
    expect(resZero.total).toBe(0);

    const npcBuffed = {
      type: "npc",
      items: [gift, manif],
      system: { defenses: { physical: 12, mental: 10 } }
    };
    const resBuffed = resolveTargetDefense(npcBuffed, { damageType: "physical" });
    expect(resBuffed.base).toBe(12);
    expect(resBuffed.manifestationBonus).toBe(2);
    expect(resBuffed.total).toBe(14);
  });
});
