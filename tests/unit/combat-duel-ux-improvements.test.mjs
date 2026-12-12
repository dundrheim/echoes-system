import { describe, it, expect } from "vitest";
import { calculateCharacterDerived } from "../../module/services/calculations.mjs";
import {
  applyV1DamagePlan,
  formatAppliedDamageSummary,
  shouldPromptPostDamageSequela
} from "../../module/services/consequences.mjs";
import {
  buildDuelQuickGuideData,
  createDuelSessionState,
  validateCompetencyChange
} from "../../module/services/duel-engine.mjs";

describe("Melhorias incrementais — PV Base livre, Aplicação direta + Sequela e Duelos", () => {
  it("diferencia PV base, PV máximo efetivo (com Dom) e PV atuais sem curar ao elevar base nem impor teto", () => {
    const giftItem = {
      id: "g1",
      type: "gift",
      name: "Vigor Titânico",
      system: { active: true, degree: 3 }
    };
    const manItem = {
      id: "m1",
      type: "manifestation",
      name: "Vitalidade Maior",
      system: {
        active: true,
        giftId: "g1",
        activation: "passive",
        pmCost: 7,
        effectInstances: [{ id: "e1", type: "increaseMaxHP", enabled: true, config: { intensity: "major" } }]
      }
    };

    // GM ajusta pvGmBonus = +45 sem teto arbitrário (Fís 2 + Esp 1 -> base auto 5 + Dom 2 + GM 45 = 52); PV atual 2 NÃO cura
    const derived = calculateCharacterDerived(
      {
        attributes: { physical: 2, reflexes: 1, intellect: 1, presence: 1, spirit: 1 },
        skills: {},
        pvGmBonus: 45,
        hp: { base: 5, value: 2, modifier: 0 }
      },
      [giftItem, manItem]
    );

    expect(derived.hp.base).toBe(5);
    expect(derived.hp.giftBonus).toBe(2);
    expect(derived.hp.gmBonus).toBe(45);
    expect(derived.hp.max).toBe(52);
    expect(derived.hp.value).toBe(2);
  });

  it("fluxo direto aplica dano imediatamente sem criar Sequela vazia e decide janela única para Severa/Downed", () => {
    // Severa + Downed simultâneo (2 PV -> 0 PV): createSequela=false aplica dano/Downed e sinaliza 1 janela
    const severeDowned = applyV1DamagePlan({
      hp: { base: 3, max: 3, value: 2 },
      guard: { high: true, ignoreGuard: false, lastEventId: "" },
      tier: "severe",
      hit: true,
      damageType: "physical",
      damage: 13,
      attackId: "atk_sev_down",
      createSequela: false
    });
    expect(severeDowned.applied).toBe(true);
    expect(severeDowned.hpAfter).toBe(0);
    expect(severeDowned.triggeredDowned).toBe(true);
    expect(severeDowned.createdSequela).toBeNull();
    expect(severeDowned.sequelas).toHaveLength(0);
    expect(shouldPromptPostDamageSequela(severeDowned)).toBe(true);
    expect(formatAppliedDamageSummary(severeDowned)).toContain("−2 VIT (2 → 0/3)");
    expect(formatAppliedDamageSummary(severeDowned)).toContain("Incapacitado");
    expect(formatAppliedDamageSummary(severeDowned, { sequelaRegistered: true })).toContain("Sequela registrada");

    // Maior sem cair (3 PV -> 2 PV): NÃO abre janela de Sequela
    const majorOnly = applyV1DamagePlan({
      hp: { base: 3, max: 3, value: 3 },
      guard: { high: true, ignoreGuard: false, lastEventId: "" },
      tier: "major",
      hit: true,
      damageType: "physical",
      damage: 10,
      attackId: "atk_maj",
      createSequela: false
    });
    expect(shouldPromptPostDamageSequela(majorOnly)).toBe(false);

    // Maior que zera PV (1 PV -> 0 PV -> Downed): ABRE janela de Sequela
    const majorDowned = applyV1DamagePlan({
      hp: { base: 3, max: 3, value: 1 },
      guard: { high: true, ignoreGuard: false, lastEventId: "" },
      tier: "major",
      hit: true,
      damageType: "physical",
      damage: 10,
      attackId: "atk_maj_down",
      createSequela: false
    });
    expect(majorDowned.triggeredDowned).toBe(true);
    expect(shouldPromptPostDamageSequela(majorDowned)).toBe(true);

    // Ruptura: ABRE janela de Sequela
    const rupture = applyV1DamagePlan({
      hp: { base: 3, max: 3, value: 3 },
      guard: { high: true, ignoreGuard: false, lastEventId: "" },
      tier: "rupture",
      hit: true,
      damageType: "physical",
      damage: 16,
      attackId: "atk_rup",
      createSequela: false
    });
    expect(rupture.triggeredDowned).toBe(true);
    expect(shouldPromptPostDamageSequela(rupture)).toBe(true);
    expect(formatAppliedDamageSummary(rupture)).toContain("Golpe Debilitante • Incapacitado");

    // Abrir Guarda: NÃO abre janela de Sequela
    const guardOpen = applyV1DamagePlan({
      hp: { base: 3, max: 3, value: 3 },
      guard: { high: true, ignoreGuard: false, lastEventId: "" },
      tier: "belowMajor",
      hit: true,
      damageType: "physical",
      damage: 6,
      attackId: "atk_grd",
      createSequela: false
    });
    expect(guardOpen.guardOpened).toBe(true);
    expect(shouldPromptPostDamageSequela(guardOpen)).toBe(false);
  });

  it("valida alteração de estilo de ataque no Duelo entre Trocas e bloqueia alteração retroativa", () => {
    const state = createDuelSessionState({
      id: "duel_style_test",
      actorAUuid: "Actor.a",
      actorBUuid: "Actor.b"
    });

    // Válido antes de travar escolha
    expect(
      validateCompetencyChange(state, {
        duelId: state.id,
        round: 1,
        stateVersion: state.stateVersion,
        side: "A",
        attributeId: "reflexes",
        skillId: "ranged"
      })
    ).toEqual({ valid: true });

    // Bloqueado para A após A travar escolha (sem alteração retroativa)
    const lockedA = { ...state, lockedA: true };
    expect(
      validateCompetencyChange(lockedA, {
        duelId: state.id,
        round: 1,
        stateVersion: state.stateVersion,
        side: "A",
        attributeId: "spirit",
        skillId: "channeling"
      })
    ).toEqual({ valid: false, reason: "alreadyLocked" });

    // Lado B ainda destravado pode ajustar seu estilo antes de confirmar
    expect(
      validateCompetencyChange(lockedA, {
        duelId: state.id,
        round: 1,
        stateVersion: state.stateVersion,
        side: "B",
        attributeId: "reflexes",
        skillId: "unarmed"
      })
    ).toEqual({ valid: true });

    // Bloqueado fora do estado waiting (ex.: Golpe Decisivo / finalizado)
    expect(
      validateCompetencyChange({ ...state, status: "decisiveStrike" }, {
        duelId: state.id,
        round: 1,
        stateVersion: state.stateVersion,
        side: "A",
        attributeId: "physical",
        skillId: "melee"
      })
    ).toEqual({ valid: false, reason: "duelNotWaiting" });

    // Rejeita atributo ou skill inválida
    expect(
      validateCompetencyChange(state, {
        duelId: state.id,
        round: 1,
        stateVersion: state.stateVersion,
        side: "A",
        attributeId: "invalidAttr",
        skillId: "melee"
      })
    ).toEqual({ valid: false, reason: "invalidAttribute" });
  });

  it("gera dados do Guia Rápido de Duelos a partir das constantes e da configuração ativa (Tensão 9 padrão D8 vs 6 curta)", () => {
    const shortGuide = buildDuelQuickGuideData({ tensionLimit: 6 });
    expect(shortGuide.stanceWinBonus).toBe(2);
    expect(shortGuide.bids).toHaveLength(3);
    expect(shortGuide.bids[1]).toMatchObject({ value: 1, tensionDelta: 1, initBonus: 1, rollBonus: 2 });
    expect(shortGuide.bids[2]).toMatchObject({ value: 2, tensionDelta: 2, initBonus: 2, rollBonus: 4 });
    expect(shortGuide.momentum).toMatchObject({
      margin1to2: 1,
      margin3to4: 2,
      margin5Plus: 3,
      stage1Threshold: 3,
      stage1Bonus: 1,
      stage2Threshold: 5,
      stage2Bonus: 2,
      victoryTarget: 10
    });
    expect(shortGuide.tension).toMatchObject({
      naturalPerExchange: 1,
      limit: 6,
      defaultLimit: 9,
      shortLimit: 6,
      isShort: true,
      isNonDefault: true,
      isExperimental: false,
      decisiveAttackBonus: 2,
      decisiveDamageBonus: 4
    });

    const stdGuide = buildDuelQuickGuideData({ tensionLimit: 9 });
    expect(stdGuide.tension.limit).toBe(9);
    expect(stdGuide.tension.isShort).toBe(false);
    expect(stdGuide.tension.isNonDefault).toBe(false);
    expect(stdGuide.tension.isExperimental).toBe(false);
  });
});
