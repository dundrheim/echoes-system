import { describe, it, expect, vi, afterEach } from "vitest";
import { RULES, SYSTEM_ID } from "../../module/constants.mjs";
import { calculateCharacterDerived, calculateDefenseBase } from "../../module/services/calculations.mjs";
import {
  ATTACK_PD_REROLL_QUERY_KEY,
  assignTargetToAttackCard,
  buildCriticalDamageFormula,
  calculateDamage,
  calculateHit,
  computeAttackPdRerollCardState,
  evaluateAttackPdRerollEligibility,
  registerAttackPdRerollQuery,
  rerollMissedAttackWithDetermination,
  resolveAttackCardEffectiveLethality,
  resolveAttackDamageFormula,
  resolveDamageImpact,
  resolveTargetDefense,
  rollAttackCardDamageInPlace,
  rollWeaponAttack
} from "../../module/services/combat.mjs";
import { buildSupernaturalAttackWeapon } from "../../module/services/gifts.mjs";
import { gmRerollChatMessage } from "../../module/services/chat-reroll.mjs";
import { evaluateNatural2d10Faces } from "../../module/services/rolls.mjs";
import { evaluateDeathSaveDie } from "../../module/services/death-saves.mjs";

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

function createSequencedRollClass(sequence) {
  let idx = 0;
  return class FakeRoll {
    constructor(formula) {
      this.formula = formula;
      this._spec = sequence[idx++] ?? { total: 10, faces: [5, 5] };
      this.total = this._spec.total;
      this.dice = [{ results: (this._spec.faces ?? []).map((r) => ({ result: r, active: true })) }];
    }
    async evaluate() {
      return this;
    }
    toJSON() {
      return { formula: this.formula, total: this.total, dice: this.dice };
    }
  };
}

describe("Echoes v3.0 — M2: Defesas 13+REF/ESP, Ataques Críticos 2d10, Dano Crítico Dobrado e Determinação", () => {
  it("M2.1: Defesas base 13 + Reflexos/Espírito, preserva modificadores defensivos e mantém LR/PV intocados", () => {
    expect(RULES.defenseBase).toBe(13);
    expect(calculateDefenseBase(0)).toBe(13);
    expect(calculateDefenseBase(3)).toBe(16);
    expect(calculateDefenseBase(5)).toBe(18);

    const items = [
      { type: "armor", name: "Colete Balístico", system: { equipped: true, physicalThresholdBonus: 2, mentalThresholdBonus: 0 } },
      { id: "g1", type: "gift", name: "Reflexos", system: { active: true } },
      {
        id: "m1",
        type: "manifestation",
        name: "Barreira",
        system: {
          giftId: "g1",
          active: true,
          effectInstances: [
            { id: "e1", type: "amplifyDefense", enabled: true, config: { defense: "physical", intensity: "major", bonus: 2 } },
            { id: "e2", type: "amplifyDefense", enabled: true, config: { defense: "mental", intensity: "minor", bonus: 1 } }
          ]
        }
      }
    ];
    const derived = calculateCharacterDerived(
      { attributes: { physical: 3, reflexes: 3, intellect: 2, presence: 2, spirit: 2 }, skills: {} },
      items
    );

    // Defesa Física = 13 + 3 + 2 = 18 (armadura nunca soma na Defesa!)
    expect(derived.defenses.physical.total).toBe(18);
    expect(derived.defenses.physical.armor).toBe(0);
    // Defesa Mental = 13 + 2 + 1 = 16
    expect(derived.defenses.mental.total).toBe(16);
    // LR preservado (Físico 3 -> RF=2 -> 9+2+2=13; Debilitante 26) e PV Modelo C preservado (4 + floor(5/3) = 5)
    expect(derived.thresholds.physical.lr).toBe(13);
    expect(derived.thresholds.physical.debilitating).toBe(26);
    expect(derived.hp.max).toBe(5);
  });

  it("M2.2: Crítico 19 e 20 acerta automaticamente (0 Shifts se abaixo da Defesa), Falha Crítica 2 e 3 erra acima da Defesa e duplo 6 é convencional", () => {
    // 19 (9+10) e 20 (10+10) => crítico natural
    expect(evaluateNatural2d10Faces([9, 10]).isNaturalCrit).toBe(true);
    expect(evaluateNatural2d10Faces([10, 9]).isNaturalCrit).toBe(true);
    expect(evaluateNatural2d10Faces([10, 10]).isNaturalCrit).toBe(true);

    // 2 (1+1) e 3 (1+2 / 2+1) => falha crítica natural
    expect(evaluateNatural2d10Faces([1, 1]).isNaturalFumble).toBe(true);
    expect(evaluateNatural2d10Faces([1, 2]).isNaturalFumble).toBe(true);
    expect(evaluateNatural2d10Faces([2, 1]).isNaturalFumble).toBe(true);

    // Duplo 6 (soma 12) é resultado convencional na v3.0 (jamais crítico!)
    const doubleSix = evaluateNatural2d10Faces([6, 6]);
    expect(doubleSix.isNaturalCrit).toBe(false);
    expect(doubleSix.isNaturalFumble).toBe(false);
    expect(doubleSix.category).toBe("normal");

    // Crítico abaixo da Defesa => acerto automático com 0 Shifts!
    const critBelowDef = calculateHit({
      attackTotal: 19,
      targetDefense: 25,
      lethality: 6,
      isNaturalCrit: true
    });
    expect(critBelowDef.hit).toBe(true);
    expect(critBelowDef.shifts).toBe(0);
    expect(critBelowDef.shiftDamageBonus).toBe(0);
    expect(critBelowDef.autoHitBelowDefense).toBe(true);

    // Crítico acima da Defesa => Shifts limitados pela Letalidade individual
    const critAboveDef = calculateHit({
      attackTotal: 27,
      targetDefense: 16,
      lethality: 5,
      isNaturalCrit: true
    });
    expect(critAboveDef.hit).toBe(true);
    expect(critAboveDef.shifts).toBe(11);
    expect(critAboveDef.shiftDamageBonus).toBe(5);
    expect(critAboveDef.autoHitBelowDefense).toBe(false);

    // Falha crítica superando numericamente a Defesa => erro automático com 0 Shifts!
    const fumbleAboveDef = calculateHit({
      attackTotal: 25,
      targetDefense: 14,
      lethality: 6,
      isNaturalFumble: true
    });
    expect(fumbleAboveDef.hit).toBe(false);
    expect(fumbleAboveDef.shifts).toBe(0);
    expect(fumbleAboveDef.shiftDamageBonus).toBe(0);
    expect(fumbleAboveDef.autoMissAboveDefense).toBe(true);

    // Consistência de versionamento interno: rulesVersion "3.0" e "2.0" usam Letalidade individual
    expect(resolveAttackCardEffectiveLethality({
      card: { effectiveLethality: 6, baseLethality: 5, lethalityBonus: 1 },
      rulesVersion: "3.0"
    })).toEqual({ effectiveLethality: 6, baseLethality: 5, lethalityBonus: 1, isHistoricalCap: false });
  });

  it("M2.3: Dobra exclusivamente a quantidade de dados elegíveis de dano (simples e compostos), sem dobrar fixos, Shifts, Letalidade ou flavor", () => {
    expect(buildCriticalDamageFormula("1d6")).toEqual({ baseFormula: "1d6", effectiveFormula: "2d6", doubledDice: true });
    expect(buildCriticalDamageFormula("d6")).toEqual({ baseFormula: "d6", effectiveFormula: "2d6", doubledDice: true });
    expect(buildCriticalDamageFormula("1d8+2")).toEqual({ baseFormula: "1d8+2", effectiveFormula: "2d8+2", doubledDice: true });
    expect(buildCriticalDamageFormula("2d8+2")).toEqual({ baseFormula: "2d8+2", effectiveFormula: "4d8+2", doubledDice: true });
    expect(buildCriticalDamageFormula("3d6+3")).toEqual({ baseFormula: "3d6+3", effectiveFormula: "6d6+3", doubledDice: true });
    expect(buildCriticalDamageFormula("2d6+1d8+4")).toEqual({ baseFormula: "2d6+1d8+4", effectiveFormula: "4d6+2d8+4", doubledDice: true });
    expect(buildCriticalDamageFormula("2d10kh1 + 3")).toEqual({ baseFormula: "2d10kh1 + 3", effectiveFormula: "4d10kh1 + 3", doubledDice: true });
    expect(buildCriticalDamageFormula("2d6[perfurante 1d4] + 2")).toEqual({
      baseFormula: "2d6[perfurante 1d4] + 2",
      effectiveFormula: "4d6[perfurante 1d4] + 2",
      doubledDice: true
    });
    expect(buildCriticalDamageFormula("5")).toEqual({ baseFormula: "5", effectiveFormula: "5", doubledDice: false });

    // Ataque normal não dobra dados
    expect(resolveAttackDamageFormula("2d8+2", { isCritical: false })).toEqual({
      baseFormula: "2d8+2",
      effectiveFormula: "2d8+2",
      isCritical: false,
      doubledDice: false
    });

    // Bônus fixos, Shifts e Manifestações planas jamais são dobrados em calculateDamage
    const dmg = calculateDamage({
      weaponRollTotal: 16, // ex.: resultado rolado de 4d8
      flatDamageBonus: 2,
      shifts: 7,
      lethality: 5,
      manifestationDamageBonus: 2,
      situationalDamageBonus: 1
    });
    expect(dmg.total).toBe(16 + 2 + 5 + 2 + 1);
    expect(dmg.critBonusTotal).toBe(0);
  });

  it("M2.2 / M2.3: rollWeaponAttack executa ataques de arma (com attackBonus + Amplificar Teste) e ataques de Manifestação dobrando apenas os dados no crítico", async () => {
    const rolledFormulas = [];
    const createdMessages = [];
    const RollBase = createSequencedRollClass([
      // 1º ataque (arma): natural 19 (9+10) + 7 = 26 vs Def 16 -> crítico! Dano rola 4d8 (base 2d8) = 19
      { total: 26, faces: [9, 10] },
      { total: 19, faces: [5, 4, 6, 4] },
      // 2º ataque (manifestação): natural 20 (10+10) + 6 = 26 vs Def 30 -> crítico abaixo da Defesa (0 Shifts)! Dano rola 4d6+2 (base 2d6+2) = 16
      { total: 26, faces: [10, 10] },
      { total: 16, faces: [4, 3, 4, 3] }
    ]);
    class SpyRoll extends RollBase {
      constructor(formula) {
        super(formula);
        rolledFormulas.push(formula);
      }
    }

    globalThis.foundry = {
      utils: { deepClone: (o) => structuredClone(o) },
      applications: {
        handlebars: { renderTemplate: vi.fn(async (_tpl, ctx) => JSON.stringify(ctx)) }
      },
      documents: {
        ChatMessage: class {
          constructor(data) { Object.assign(this, data); }
          applyMode() {}
          toObject() { return { ...this }; }
          static getSpeaker() { return { alias: "Helena" }; }
          static async create(data) {
            const m = { id: `m_${createdMessages.length + 1}`, ...data };
            createdMessages.push(m);
            return m;
          }
        }
      },
      dice: { Roll: SpyRoll }
    };
    globalThis.CONFIG = { ChatMessage: { modes: { PUBLIC: "public" } } };
    globalThis.game = {
      user: { id: "gm1", isGM: true },
      i18n: { localize: (k) => k, format: (k) => k },
      settings: { get: () => "public" }
    };

    const gift = { id: "g1", type: "gift", name: "Foco Balístico", system: { active: true } };
    const ampMan = {
      id: "mAmp",
      type: "manifestation",
      name: "Mira Cirúrgica",
      system: {
        schemaVersion: 5,
        giftId: "g1",
        active: true,
        effectInstances: [
          { id: "e1", type: "amplifyTest", enabled: true, config: { skillId: "ranged", intensity: "minor", bonus: 1 } }
        ]
      }
    };
    const supAttackMan = {
      id: "mSup",
      type: "manifestation",
      name: "Raio Psíquico",
      system: {
        schemaVersion: 5,
        giftId: "g1",
        active: true,
        effectInstances: [
          {
            id: "eSup",
            type: "supernaturalAttack",
            enabled: true,
            config: {
              attributeId: "spirit",
              skillId: "channeling",
              damageFormula: "2d6+2",
              flatDamageBonus: 1,
              lethality: 5,
              range: "short",
              damageType: "mental"
            }
          }
        ]
      }
    };

    const pc = {
      id: "pc1",
      uuid: "Actor.pc1",
      type: "character",
      name: "Helena",
      img: "",
      isOwner: true,
      system: {
        attributes: { reflexes: 3, spirit: 3, physical: 2 },
        skills: { ranged: 3, channeling: 3 },
        guard: { high: true },
        determination: { value: 3, max: 3 }
      },
      items: [gift, ampMan, supAttackMan],
      update: vi.fn()
    };

    const targetPc = {
      id: "tgt1",
      uuid: "Actor.tgt1",
      type: "character",
      name: "Agente Alvo",
      system: {
        attributes: { physical: 2, reflexes: 3, spirit: 2 },
        overrides: {},
        hp: { base: 4, value: 4, modifier: 0 },
        guard: { high: true, ignoreGuard: false }
      },
      items: [],
      testUserPermission: () => true
    };

    const pistol = {
      id: "w1",
      name: "Pistola de Serviço",
      type: "weapon",
      img: "",
      system: {
        category: "firearm",
        firearmSize: "short",
        attributeId: "reflexes",
        skillId: "ranged",
        attackBonus: 1,
        damageFormula: "2d8",
        flatDamageBonus: 1,
        lethality: 5,
        range: "medium",
        damageType: "physical"
      }
    };

    // 1. Ataque de arma com attackBonus (+1) + Amplificar Teste (+1) -> 2d10 + 3 + 3 + 1 + 1 = 2d10 + 8; dano crítico 4d8!
    const atkRes = await rollWeaponAttack(pc, pistol, {
      targetActor: targetPc,
      selectedAttackManifestationIds: ["mAmp"]
    });
    expect(rolledFormulas[0]).toBe("2d10 + 3 + 3 + 1 + 1");
    expect(rolledFormulas[1]).toBe("4d8");
    expect(atkRes.critDamageRoll).toBeNull(); // sem dado bônus antigo!
    expect(atkRes.hitInfo.hit).toBe(true);
    expect(atkRes.hitInfo.shifts).toBe(10); // 26 - 16
    expect(atkRes.hitInfo.shiftDamageBonus).toBe(5); // limitado pela Letalidade 5
    // Dano = 19 (4d8) + 1 (flat não dobra!) + 5 (shifts capped) = 25
    expect(atkRes.damageCalc.total).toBe(25);
    expect(atkRes.message.flags.echoes.resolutionEngine).toBe("2d10");
    expect(atkRes.message.flags.echoes.rulesVersion).toBe("3.0");
    expect(atkRes.message.flags.echoes.attackCard.weaponDamageFormula).toBe("2d8");
    expect(atkRes.message.flags.echoes.attackCard.damageFormula).toBe("4d8");
    expect(atkRes.message.flags.echoes.attackCard.isCriticalDamage).toBe(true);

    // 2. Ataque de Manifestação (supernaturalAttack) com crítico abaixo da Defesa -> 0 Shifts + 4d6+2!
    const virtualWeapon = buildSupernaturalAttackWeapon(supAttackMan, supAttackMan.system.effectInstances[0], gift);
    const supRes = await rollWeaponAttack(pc, virtualWeapon, {
      targetActor: targetPc,
      defenseOverride: 30
    });
    expect(rolledFormulas[2]).toBe("2d10 + 3 + 3");
    expect(rolledFormulas[3]).toBe("4d6+2"); // dobra apenas os dados, preserva +2 fixo da fórmula!
    expect(supRes.hitInfo.hit).toBe(true);
    expect(supRes.hitInfo.shifts).toBe(0);
    expect(supRes.hitInfo.autoHitBelowDefense).toBe(true);
    expect(supRes.damageCalc.total).toBe(16); // 16 (4d6+2) + 0 flat + 0 Shifts
  });

  it("M2.5 / D2: bloqueia cards históricos 2d6 (reroll 1 PD, query, dano pendente e alvo tardio) sem consumir PD, e valida reroll 2d10 + token sintético + concorrência", async () => {
    const warn = vi.fn();
    const pc = {
      id: "pc1",
      uuid: "Actor.pc1",
      type: "character",
      name: "Helena",
      isOwner: true,
      system: { determination: { value: 3, max: 3 } },
      testUserPermission: (u) => u.id === "pA" || u.isGM,
      update: vi.fn(async (upd) => {
        if (upd["system.determination.value"] !== undefined) {
          pc.system.determination.value = upd["system.determination.value"];
        }
      })
    };
    const syntheticTokenActor = {
      id: "npcSyn1",
      uuid: "Scene.s1.Token.t1.Actor.npcSyn1",
      type: "npc",
      name: "Sentinela Sintético",
      system: {
        defenses: { physical: 16, mental: 14 },
        thresholds: { physical: { lr: 11 }, mental: { lr: 10 } },
        hp: { base: 4, value: 4, modifier: 0 },
        guard: { high: true, ignoreGuard: false },
        npc: { supernaturalResilience: false }
      },
      items: [],
      testUserPermission: () => true
    };

    const gm = { id: "gm1", isGM: true };
    const playerOwner = { id: "pA", isGM: false };
    const intruder = { id: "pX", isGM: false };

    const legacyAttackMsg = {
      id: "legacy-atk-1",
      isAuthor: true,
      rolls: [{ formula: "2d6 + 5", total: 10 }],
      flags: {
        [SYSTEM_ID]: {
          cardType: "attack",
          rulesVersion: "2.0",
          actorId: "pc1",
          actorUuid: "Actor.pc1",
          hit: false,
          damageState: "notRolled",
          attackCard: {
            actorId: "pc1",
            actorUuid: "Actor.pc1",
            attackFormula: "2d6 + 5",
            weaponDamageFormula: "2d8",
            hasTarget: true,
            hitInfo: { hasTarget: true, hit: false, shifts: 0 },
            damageState: "notRolled"
          }
        }
      },
      getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
      update: vi.fn()
    };

    const v3MissedAttackMsg = {
      id: "v3-atk-1",
      isAuthor: true,
      rolls: [{ formula: "2d10 + 6", total: 9 }],
      flags: {
        [SYSTEM_ID]: {
          cardType: "attack",
          resolutionEngine: "2d10",
          rulesVersion: "3.0",
          actorId: "pc1",
          actorUuid: "Actor.pc1",
          hit: false,
          damageState: "notRolled",
          pdUsed: false,
          attackCard: {
            actorId: "pc1",
            actorUuid: "Actor.pc1",
            attackFormula: "2d10 + 6",
            resolutionEngine: "2d10",
            weaponDamageFormula: "2d8+1",
            weaponFlatDamageBonus: 2,
            damageModsTotal: 1,
            situationalDamageBonus: 0,
            effectiveLethality: 5,
            baseLethality: 5,
            lethalityBonus: 0,
            damageType: "physical",
            weaponCategory: "firearm",
            armorApplicable: true,
            hasTarget: true,
            targetTokenUuid: "Scene.s1.Token.t1",
            targetActorId: "npcSyn1",
            targetActorUuid: syntheticTokenActor.uuid,
            hitInfo: { hasTarget: true, hit: false, targetDefense: 16, shifts: 0, shiftDamageBonus: 0 },
            damageState: "notRolled",
            pdUsed: false
          }
        }
      },
      getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
      update: vi.fn(async (upd) => {
        if (upd["flags.echoes"]) v3MissedAttackMsg.flags.echoes = upd["flags.echoes"];
        if (upd.rolls) v3MissedAttackMsg.rolls = upd.rolls;
      })
    };

    const rerollFormulas = [];
    const RollBase = createSequencedRollClass([
      // Reroll 1 PD no v3: 10+9+6 = 25 (crítico 19!) -> dano dobrado 4d8+1 = 18
      { total: 25, faces: [10, 9] },
      { total: 18, faces: [4, 5, 4, 4] },
      // GM reroll apenas do dano (safeIndex 1): continua usando 4d8+1 (NUNCA 8d8+1!) = 20
      { total: 20, faces: [5, 5, 5, 4] }
    ]);
    class SpyRoll extends RollBase {
      constructor(formula) {
        super(formula);
        rerollFormulas.push(formula);
      }
    }

    globalThis.CONFIG = { queries: {} };
    globalThis.ui = { notifications: { warn, info: vi.fn(), error: vi.fn() } };
    globalThis.foundry = {
      utils: { deepClone: (o) => structuredClone(o), randomID: () => "gmrr1" },
      applications: { handlebars: { renderTemplate: vi.fn(async () => "<div>card</div>") } },
      dice: { Roll: SpyRoll }
    };
    globalThis.fromUuid = vi.fn(async (uuid) => {
      if (uuid === "Actor.pc1") return pc;
      if (uuid === "Scene.s1.Token.t1") return { actor: syntheticTokenActor };
      return null;
    });
    globalThis.game = {
      user: gm,
      users: { get: (id) => ({ gm1: gm, pA: playerOwner, pX: intruder }[id] ?? null) },
      actors: { get: (id) => (id === "pc1" ? pc : null) },
      messages: { get: (id) => ({ "legacy-atk-1": legacyAttackMsg, "v3-atk-1": v3MissedAttackMsg }[id] ?? null) },
      i18n: { localize: (k) => k, format: (k) => k }
    };

    // 1. D2: Bloqueio de card histórico 2d6 em reroll 1 PD, query, dano pendente e alvo tardio — ZERO PD gasto!
    expect(evaluateAttackPdRerollEligibility({ attackerActor: pc, hitInfo: { hasTarget: true, hit: false }, isLegacy2d6: true })).toEqual({
      eligible: false,
      reason: "legacy2d6Blocked",
      pdAvailable: 0
    });
    expect(await rerollMissedAttackWithDetermination(legacyAttackMsg)).toBeNull();
    expect(pc.system.determination.value).toBe(3);
    expect(legacyAttackMsg.update).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("ECHOES.V3.legacy2d6RerollBlocked");

    // Dano pendente (card sem alvo da v2) e alvo tardio em card histórico 2d6 são bloqueados explicitamente
    const legacyPendingUntargetedMsg = {
      id: "legacy-atk-pending",
      isAuthor: true,
      rolls: [{ formula: "2d6 + 5", total: 14 }],
      flags: {
        [SYSTEM_ID]: {
          cardType: "attack",
          rulesVersion: "2.0",
          actorId: "pc1",
          actorUuid: "Actor.pc1",
          damageState: "notRolled",
          attackCard: {
            actorId: "pc1",
            actorUuid: "Actor.pc1",
            attackFormula: "2d6 + 5",
            weaponDamageFormula: "2d8",
            hasTarget: false,
            hitInfo: { hasTarget: false, hit: null, shifts: 0 },
            damageState: "notRolled"
          }
        }
      },
      getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
      update: vi.fn()
    };
    warn.mockClear();
    expect(await rollAttackCardDamageInPlace(legacyPendingUntargetedMsg)).toBeNull();
    expect(warn).toHaveBeenCalledWith("ECHOES.V3.legacy2d6PendingOpBlocked");
    expect(legacyPendingUntargetedMsg.update).not.toHaveBeenCalled();
    warn.mockClear();
    expect(await assignTargetToAttackCard(legacyPendingUntargetedMsg, { targetActor: syntheticTokenActor })).toBeNull();
    expect(warn).toHaveBeenCalledWith("ECHOES.V3.legacy2d6PendingOpBlocked");
    expect(legacyPendingUntargetedMsg.update).not.toHaveBeenCalled();

    // Query autoritativa: intruso falha fail-closed (noPermission) ANTES da checagem de legado; dono recebe legacy2d6Blocked sem gastar PD
    registerAttackPdRerollQuery();
    expect(await globalThis.CONFIG.queries[ATTACK_PD_REROLL_QUERY_KEY](
      { messageId: "legacy-atk-1", userId: "pX" },
      { user: intruder }
    )).toEqual({ ok: false, reason: "noPermission" });
    expect(await globalThis.CONFIG.queries[ATTACK_PD_REROLL_QUERY_KEY](
      { messageId: "legacy-atk-1", userId: "pA" },
      { user: playerOwner }
    )).toEqual({ ok: false, reason: "legacy2d6Blocked" });
    expect(pc.system.determination.value).toBe(3);

    // 2. Concorrência na rerrolagem 1 PD de ataque v3 com token sintético: apenas 1 executa e consome 1 PD
    const [q1, q2] = await Promise.all([
      globalThis.CONFIG.queries[ATTACK_PD_REROLL_QUERY_KEY]({ messageId: "v3-atk-1", userId: "pA" }, { user: playerOwner }),
      globalThis.CONFIG.queries[ATTACK_PD_REROLL_QUERY_KEY]({ messageId: "v3-atk-1", userId: "pA" }, { user: playerOwner })
    ]);
    expect([q1.ok, q2.ok].filter(Boolean)).toHaveLength(1);
    expect(pc.system.determination.value).toBe(2);
    expect(rerollFormulas[0]).toBe("2d10 + 6"); // preserva modificadores originais
    expect(rerollFormulas[1]).toBe("4d8+1"); // crítico dobrou apenas 2d8 -> 4d8, preservou +1!
    expect(v3MissedAttackMsg.flags.echoes.isNaturalCrit).toBe(true);
    expect(v3MissedAttackMsg.flags.echoes.isCriticalDamage).toBe(true);
    // Dano = 18 (4d8+1) + 2 (flat) + 1 (Dom) + 5 (9 Shifts limitados pela Letalidade 5) = 26
    expect(v3MissedAttackMsg.flags.echoes.damageTotal).toBe(26);

    // 3. Rerrolar (GM) apenas o dano (safeIndex 1) recalcula a partir da fórmula BASE (4d8+1), NUNCA 8d8+1!
    const gmDmgReroll = await gmRerollChatMessage(v3MissedAttackMsg, { rollIndex: 1, skipDialog: true });
    expect(gmDmgReroll.sameMessageId).toBe("v3-atk-1");
    expect(rerollFormulas[2]).toBe("4d8+1");
    expect(v3MissedAttackMsg.flags.echoes.damageTotal).toBe(20 + 2 + 1 + 5);
    expect(pc.system.determination.value).toBe(2); // GM reroll custou 0 PD!
  });

  it("M2.4: preserva Guarda Alta/Aberta, LR, Golpe Debilitante (2×LR), Sequelas e Death Saves (1d20)", () => {
    // Abaixo do LR com Guarda Alta -> 0 PV e abre Guarda
    const highGuard = resolveDamageImpact({ hit: true, dano: 10, lr: 11, guardHigh: true, currentHp: 5 });
    expect(highGuard).toMatchObject({ pvPerdidos: 0, guardOpens: true, proximaGuarda: false, golpeDebilitante: false });

    // Acima do LR (11..21) -> degrau de 3
    const normalHit = resolveDamageImpact({ hit: true, dano: 17, lr: 11, guardHigh: true, currentHp: 5 });
    expect(normalHit).toMatchObject({ pvPerdidos: 3, disparaSequela: true, golpeDebilitante: false });

    // Golpe Debilitante (2×LR = 22) -> Incapacitado imediato
    const debilHit = resolveDamageImpact({ hit: true, dano: 22, lr: 11, guardHigh: true, currentHp: 5 });
    expect(debilHit).toMatchObject({ golpeDebilitante: true, causaDowned: true, disparaSequela: true, disparaCicatriz: true });

    // Death Save 1d20 preservado
    expect(evaluateDeathSaveDie(20)).toMatchObject({ outcome: "critSuccess", successesDelta: 2 });
  });
});
