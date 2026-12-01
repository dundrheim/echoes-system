import { describe, it, expect } from "vitest";
import {
  canUserGmRerollMessage,
  extractMessageVisibility,
  inspectRerollReconciliationCapability
} from "../../module/services/chat-reroll.mjs";
import {
  buildUntargetedAttackSnapshot,
  transitionDeferredDamageState
} from "../../module/services/combat.mjs";
import {
  buildWeaponMacroCommand,
  isEchoesEmbeddedWeaponDrop
} from "../../module/services/hotbar.mjs";

describe("Echoes v1.0 — Gate G3: Rerrolar (GM), Ataque Sem Alvo (Dano Diferido) e Hotbar de Armas", () => {
  it("D1–D5: canUserGmRerollMessage (somente cards Echoes), preservação de visibilidade (blind/gm/self) e capacidade de reconciliação", () => {
    const rollMsg = {
      id: "m1",
      rolls: [{ formula: "2d6 + 3", total: 10 }],
      whisper: [],
      blind: false,
      flags: { echoes: { cardType: "check" } }
    };
    const foreignMsg = { id: "m_ext", rolls: [{ formula: "1d20", total: 14 }], whisper: [], blind: false, flags: {} };
    const textMsg = { id: "m2", rolls: [], whisper: [], blind: false, flags: { echoes: { cardType: "check" } } };

    // Somente GM, somente cards do Echoes e somente mensagens com Roll real
    expect(canUserGmRerollMessage(rollMsg, { isGM: true })).toBe(true);
    expect(canUserGmRerollMessage(rollMsg, { isGM: false })).toBe(false);
    expect(canUserGmRerollMessage(foreignMsg, { isGM: true })).toBe(false);
    expect(canUserGmRerollMessage(textMsg, { isGM: true })).toBe(false);

    // Preserva exatamente whisper + blind sem vazar
    const blindMsg = { whisper: ["gmId1"], blind: true };
    expect(extractMessageVisibility(blindMsg)).toEqual({
      whisper: ["gmId1"],
      blind: true,
      isPrivate: true
    });
    const selfMsg = { whisper: ["userA"], blind: false };
    expect(extractMessageVisibility(selfMsg)).toEqual({
      whisper: ["userA"],
      blind: false,
      isPrivate: true
    });
    const pubMsg = { whisper: [], blind: false };
    expect(extractMessageVisibility(pubMsg)).toEqual({
      whisper: [],
      blind: false,
      isPrivate: false
    });

    // Reconciliação segura vs bloqueada
    const dsMsg = {
      flags: {
        echoes: {
          cardType: "deathSave",
          actorUuid: "Actor.abc",
          deathSaveBeforeSnapshot: { successes: 1, failures: 1, stabilized: false, dead: false }
        }
      }
    };
    expect(inspectRerollReconciliationCapability(dsMsg)).toMatchObject({
      hasAppliedEffects: true,
      canSafelyReconcile: true,
      kind: "deathSave"
    });

    const unsupportedApplied = {
      flags: {
        echoes: {
          cardType: "attack",
          consequenceApplied: true
        }
      }
    };
    expect(inspectRerollReconciliationCapability(unsupportedApplied)).toMatchObject({
      hasAppliedEffects: true,
      canSafelyReconcile: false,
      reason: "manualReconciliationRequired"
    });
  });

  it("E1–E6: Ataque sem alvo cria snapshot imutável, reserva 6,6 / bloqueia 1,1 e transita estado atômico (uso único)", () => {
    const snap = buildUntargetedAttackSnapshot({
      actor: { id: "a1", uuid: "Actor.a1" },
      weapon: {
        id: "w1",
        name: "Pistola Pesada",
        img: "icons/svg/sword.svg",
        system: { damageFormula: "2d6", flatDamageBonus: 1, damageType: "physical" }
      },
      preview: { damageDice: "2d6", damageFlat: 1 },
      damageModsTotal: 2,
      situationalDamageBonus: 1,
      surprise: true,
      attackTotal: 16,
      natEval: { isNaturalCrit: true, isNaturalFumble: false, bonusFormula: "1d6", naturalFaces: [6, 6] },
      messageMode: "gm"
    });

    expect(snap.state).toBe("ATTACK_ROLLED_UNTARGETED");
    expect(snap.isNaturalCrit).toBe(true);
    expect(snap.critBonusFormula).toBe("1d6");
    expect(snap.messageMode).toBe("gm");

    // Transição atômica: 1º clique -> DAMAGE_PENDING; 2º clique -> bloqueado!
    const t1 = transitionDeferredDamageState(snap.state, "start");
    expect(t1).toEqual({ allowed: true, nextState: "DAMAGE_PENDING", reason: null });

    const tDup = transitionDeferredDamageState("DAMAGE_PENDING", "start");
    expect(tDup.allowed).toBe(false);

    const tDone = transitionDeferredDamageState("DAMAGE_PENDING", "complete");
    expect(tDone).toEqual({ allowed: true, nextState: "DAMAGE_ROLLED_UNTARGETED", reason: null });

    const tAfter = transitionDeferredDamageState("DAMAGE_ROLLED_UNTARGETED", "start");
    expect(tAfter.allowed).toBe(false);
  });

  it("F1–F6: Drag-to-Hotbar intercepta EXCLUSIVAMENTE armas embutidas e gera comando JSON seguro", () => {
    const embeddedWeapon = {
      type: "weapon",
      uuid: "Actor.a1.Item.w1",
      parent: { documentName: "Actor", uuid: "Actor.a1" }
    };
    const embeddedArmor = {
      type: "armor",
      uuid: "Actor.a1.Item.ar1",
      parent: { documentName: "Actor", uuid: "Actor.a1" }
    };
    const worldWeapon = {
      type: "weapon",
      uuid: "Item.w99",
      parent: null
    };

    expect(isEchoesEmbeddedWeaponDrop({ type: "Item" }, embeddedWeapon)).toBe(true);
    expect(isEchoesEmbeddedWeaponDrop({ type: "Item" }, embeddedArmor)).toBe(false);
    expect(isEchoesEmbeddedWeaponDrop({ type: "Item" }, worldWeapon)).toBe(false);
    expect(isEchoesEmbeddedWeaponDrop({ type: "Actor" }, embeddedWeapon)).toBe(false);

    const cmd = buildWeaponMacroCommand({
      actorUuid: 'Scene.s1.Token.t1.Actor.a1',
      itemUuid: 'Scene.s1.Token.t1.Actor.a1.Item.w1'
    });
    expect(cmd).toContain("game.echoes.executeWeaponMacro(");
    expect(cmd).toContain("Scene.s1.Token.t1.Actor.a1.Item.w1");
    expect(cmd).not.toContain("eval(");
  });
});
