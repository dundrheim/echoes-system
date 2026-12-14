import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach } from "vitest";
import {
  createDuelSessionState,
  resolveDuelExchange,
  buildExchangeNarrativeSummary,
  buildDuelQuickGuideData,
  migrateLegacyDuelState
} from "../../module/services/duel-engine.mjs";
import {
  resolveAffinityQualitativeFeedback
} from "../../module/services/affinities.mjs";
import {
  applyLucidityLoss,
  expireMentalSceneConditions,
  rollManualCollapseTest
} from "../../module/services/mental-health.mjs";
import {
  rerollCheckWithDetermination
} from "../../module/services/determination.mjs";
import {
  prepareAttackCardForChat
} from "../../module/services/combat.mjs";
import {
  searchEffectCatalog,
  getEffectDefinition,
  createEffectInstance
} from "../../module/services/effects-catalog.mjs";
import {
  buildSupernaturalAttackWeapon
} from "../../module/services/attack-modes.mjs";
import {
  findCompatibleAmmoItems,
  planWeaponAmmoConsumption
} from "../../module/services/ammunition.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const ptBR = JSON.parse(fs.readFileSync(path.join(ROOT, "lang", "pt-BR.json"), "utf8"));

function lookupI18n(key) {
  const parts = String(key).split(".");
  let cur = ptBR;
  for (const p of parts) {
    cur = cur?.[p];
  }
  return typeof cur === "string" ? cur : key;
}

function formatI18n(key, data = {}) {
  let text = lookupI18n(key);
  for (const [k, v] of Object.entries(data)) {
    text = text.replaceAll(`{${k}}`, String(v ?? ""));
  }
  return text;
}

function installFoundryMock({ rollValues = [15], dialogConfirmResult = true, chatMessages = [] } = {}) {
  let rollCursor = 0;
  const nextRollTotal = () => {
    const val = rollValues[Math.min(rollCursor, rollValues.length - 1)] ?? 15;
    rollCursor += 1;
    return val;
  };
  const confirmCalls = [];

  globalThis.CONFIG = {
    ECHOES: {},
    queries: {}
  };
  globalThis.ui = {
    notifications: {
      warn: () => {},
      info: () => {},
      error: () => {}
    }
  };
  globalThis.game = {
    user: { id: "gm1", isGM: true },
    users: { activeGM: { id: "gm1" } },
    actors: new Map(),
    messages: new Map(),
    settings: {
      get: (_sys, key) => (key === "qualitativeAffinityFeedback" ? true : "roll")
    },
    i18n: {
      localize: lookupI18n,
      format: formatI18n,
      has: (k) => lookupI18n(k) !== k
    }
  };
  globalThis.foundry = {
    utils: {
      escapeHTML: (s) => String(s ?? ""),
      randomID: () => "rand1234",
      mergeObject: (a, b) => ({ ...a, ...b }),
      deepClone: (v) => structuredClone(v)
    },
    documents: {
      ChatMessage: class {
        applyMode(mode) {
          this.whisper = mode === "gm" ? ["gm1"] : [];
        }
        static getSpeaker({ actor }) {
          return { actor: actor?.id, alias: actor?.name };
        }
        static async create(data) {
          const msg = { id: `msg_${chatMessages.length + 1}`, ...data };
          chatMessages.push(msg);
          return msg;
        }
      },
      RollTable: class {
        constructor(cfg) {
          this.cfg = cfg;
        }
        async roll() {
          const total = nextRollTotal();
          return {
            roll: { total, formula: "1d20", dice: [{ results: [{ result: total }] }] },
            results: [this.cfg.results[Math.max(0, Math.min(19, total - 1))]]
          };
        }
      }
    },
    dice: {
      Roll: class {
        constructor(formula) {
          this.formula = formula;
          this.total = nextRollTotal();
          this.dice = [{ results: [{ result: this.total }] }];
        }
        async evaluate() {
          return this;
        }
        toJSON() {
          return { formula: this.formula, total: this.total };
        }
      }
    },
    applications: {
      handlebars: {
        renderTemplate: async (tpl, data) => JSON.stringify({ tpl, data })
      },
      api: {
        DialogV2: {
          confirm: async (opts) => {
            confirmCalls.push(opts);
            return dialogConfirmResult;
          }
        }
      }
    }
  };

  return { confirmCalls, chatMessages };
}

function makeActor({ id = "pc1", name = "Agente", type = "character", lucidity = { value: 6, max: 6 }, mentalHealth = {} } = {}) {
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name,
    img: "icons/svg/mystery-man.svg",
    type,
    isOwner: true,
    system: {
      lucidity,
      mentalHealth: {
        affliction: null,
        virtue: false,
        collapsed: false,
        processedEvents: [],
        ...mentalHealth
      },
      determination: { value: 2, max: 3 },
      hp: { value: 5, max: 5 },
      sequelas: [{ id: "seq1", kind: "mental", active: true }],
      attributes: { physical: 2, reflexes: 2, spirit: 2, mind: 2, endurance: 2 },
      skills: {}
    },
    async update(patch) {
      if (patch?.system?.lucidity !== undefined) this.system.lucidity = patch.system.lucidity;
      if (patch?.system?.mentalHealth !== undefined) this.system.mentalHealth = patch.system.mentalHealth;
      if (patch?.["system.mentalHealth"] !== undefined) this.system.mentalHealth = patch["system.mentalHealth"];
      if (patch?.["system.lucidity.value"] !== undefined) this.system.lucidity.value = patch["system.lucidity.value"];
      return this;
    }
  };
  globalThis.game.actors.set(id, actor);
  return actor;
}

describe("v3.1 B8 — Duelos, Investigação, Off-Time e Ajustes UX", () => {
  beforeEach(() => {
    installFoundryMock();
  });

  it("Duelos v3.1 não possuem Tensão isolada nem drenagem automática, registram aposta voluntária de LUC e preservam Momentum", () => {
    const state = createDuelSessionState({
      id: "duel_v31_1",
      actorAUuid: "Actor.a",
      actorBUuid: "Actor.b",
      baseInitiativeA: 5,
      baseInitiativeB: 4
    });
    expect(state.rulesVersion).toBe("3.1");

    const { state: next, result } = resolveDuelExchange(state, {
      stanceA: "aggressive",
      bidA: 2,
      roll2d10A: 12,
      facesA: [6, 6],
      competencyBonusA: 3,
      stanceB: "technical",
      bidB: 0,
      roll2d10B: 10,
      facesB: [5, 5],
      competencyBonusB: 3
    });

    expect(result.tensionA).toBe(0);
    expect(result.tensionB).toBe(0);
    expect(next.tensionA).toBe(0);
    expect(next.tensionB).toBe(0);
    expect(result.luciditySpentA).toBe(2);
    expect(result.luciditySpentB).toBe(0);
    expect(next.status).toBe("waiting");
    expect(next.momentumA).toBeGreaterThan(0);
  });

  it("Duelo v3.1: Aflição ao zerar LUC em Duelo concede Golpe Decisivo ao adversário sem restaurar LUC, e Virtude não impede vitória por Momentum", async () => {
    const { chatMessages } = installFoundryMock({ rollValues: [4] }); // 4 <= 11 => affliction
    const actor = makeActor({ id: "duelistA", lucidity: { value: 2, max: 6 } });

    const lossRes = await applyLucidityLoss(actor, {
      eventId: "duel:d1:r1:A",
      amount: 2,
      involuntary: false,
      duelContext: true
    });

    expect(lossRes.applied).toBe(true);
    expect(lossRes.outcome).toBe("duelAffliction");
    expect(actor.system.lucidity.value).toBe(0);
    expect(actor.system.mentalHealth.affliction).toBeNull();
    expect(actor.system.mentalHealth.collapsed).toBe(false);
    expect(chatMessages.length).toBe(1);

    const state = createDuelSessionState({ id: "d1", actorAUuid: "Actor.a", actorBUuid: "Actor.b" });
    const { state: afterCollapse } = resolveDuelExchange(state, {
      stanceA: "defensive",
      bidA: 2,
      roll2d10A: 10,
      facesA: [5, 5],
      stanceB: "defensive",
      bidB: 0,
      roll2d10B: 10,
      facesB: [5, 5],
      collapseAfflictionA: true
    });
    expect(afterCollapse.status).toBe("decisiveStrike");
    expect(afterCollapse.winnerSide).toBe("B");
    expect(afterCollapse.victoryReason).toBe("duelCollapseA");
    expect(buildExchangeNarrativeSummary(afterCollapse.lastResult, { nameA: "Alice", nameB: "Bob" })).toContain("Golpe Decisivo");

    // Virtude não impede vitória por Momentum
    const momState = { ...createDuelSessionState({ id: "d2", actorAUuid: "Actor.a", actorBUuid: "Actor.b" }), momentumB: 9 };
    const { state: afterMom } = resolveDuelExchange(momState, {
      stanceA: "defensive",
      bidA: 0,
      roll2d10A: 8,
      facesA: [4, 4],
      stanceB: "defensive",
      bidB: 0,
      roll2d10B: 12,
      facesB: [6, 6],
      collapseAfflictionA: true
    });
    expect(afterMom.status).toBe("decisiveStrike");
    expect(afterMom.winnerSide).toBe("B");
    expect(afterMom.victoryReason).toBe("momentum10");
  });

  it("Guia rápido e migração idempotente de Duelo legado para v3.1 funcionam corretamente", () => {
    const guide = buildDuelQuickGuideData({ rulesVersion: "3.1" });
    expect(guide.isV31).toBe(true);
    expect(guide.bids.map((b) => b.lucidityCost)).toEqual([0, 1, 2]);

    const legacy = { id: "old", rulesVersion: "3.0", tensionA: 4, tensionB: 7, momentumA: 3, momentumB: 2 };
    const migrated = migrateLegacyDuelState(legacy);
    expect(migrated.rulesVersion).toBe("3.1");
    expect(migrated.tensionA).toBe(0);
    expect(migrated.tensionB).toBe(0);
    expect(migrated.momentumA).toBe(3);
    expect(migrateLegacyDuelState(migrated)).toBe(migrated);
  });

  it("Off-Time / fim de cena expira Aflito, Virtude e Colapso preservando LUC, VIT e Sequelas", async () => {
    const actor = makeActor({
      lucidity: { value: 2, max: 6 },
      mentalHealth: { affliction: 3, virtue: true, collapsed: true }
    });
    const changed = await expireMentalSceneConditions(actor);
    expect(changed).toBe(true);
    expect(actor.system.mentalHealth.affliction).toBeNull();
    expect(actor.system.mentalHealth.virtue).toBe(false);
    expect(actor.system.mentalHealth.collapsed).toBe(false);
    expect(actor.system.lucidity.value).toBe(2);
    expect(actor.system.hp.value).toBe(5);
    expect(actor.system.sequelas).toHaveLength(1);
  });

  it("Feedback qualitativo de afinidades cobre imunidade, proteção, vulnerabilidade, cancelamento, Guarda Inquebrável, supressão GM e oculta segredos", () => {
    expect(resolveAffinityQualitativeFeedback({ immune: true, protectionDelta: 2 }).map((c) => c.id)).toEqual(["immune"]);
    expect(resolveAffinityQualitativeFeedback({ protectionDelta: 2, vulnerabilityDelta: 0 }).map((c) => c.id)).toEqual(["protection"]);
    expect(resolveAffinityQualitativeFeedback({ protectionDelta: 0, vulnerabilityDelta: 2 }).map((c) => c.id)).toEqual(["vulnerability"]);
    expect(resolveAffinityQualitativeFeedback({ protectionDelta: 2, vulnerabilityDelta: 2 })).toEqual([]);
    expect(resolveAffinityQualitativeFeedback({ unbreakableGuardTriggered: true }).map((c) => c.id)).toEqual(["unbreakableGuard"]);
    expect(resolveAffinityQualitativeFeedback({ immune: true, suppressed: true })).toEqual([]);

    const privateNpc = { type: "npc", isOwner: false, limited: false, ownership: { default: 0 } };
    const prepared = prepareAttackCardForChat({
      useAffinityRules: true,
      hasTarget: true,
      hasDamage: true,
      hitInfo: { hit: true, targetDefense: 18 },
      damageCalc: { total: 10 },
      targetThresholdsInfo: { lr: 12, protectionDelta: 4, vulnerabilityDelta: 0 },
      targetStateSnapshot: { lr: 12 },
      consequencePreview: { thresholds: { lr: 12, protectionDelta: 4, vulnerabilityDelta: 0 }, impact: {} },
      resolvedSummary: { showApplyButton: true }
    }, privateNpc);
    expect(prepared.targetThresholdsInfo).toBeNull();
    expect(prepared.consequencePreview).toBeNull();
    expect(prepared.qualitativeFeedback).toEqual([{ id: "protection", text: "O impacto parece amortecido." }]);
  });

  it("Card narrativo de Colapso e botão manual (rollManualCollapseTest) funcionam e publicam resultado no chat", async () => {
    const { chatMessages } = installFoundryMock({ rollValues: [7, 12] }); // 7 => affliction, 12 => Desorientação
    const actor = makeActor({ lucidity: { value: 4, max: 6 } });
    const res = await rollManualCollapseTest(actor, { mode: "collapse" });
    expect(res.applied).toBe(true);
    expect(res.outcome).toBe("affliction");
    expect(res.affliction).toBe(12);
    expect(chatMessages).toHaveLength(1);
    expect(chatMessages[0].flags.echoes.cardType).toBe("mentalHealth");
    expect(chatMessages[0].flags.echoes.collapseCard.dieResult).toBe(7);
    expect(chatMessages[0].flags.echoes.collapseCard.afflictionIndex).toBe(12);
  });

  it("Janela de confirmação ao rerrolar com Forçar o Limite não menciona 1 PD", async () => {
    const { confirmCalls } = installFoundryMock({ rollValues: [14], dialogConfirmResult: false });
    const actor = makeActor({ lucidity: { value: 6, max: 6 } });
    const chatMessage = {
      id: "msgCheck1",
      isAuthor: true,
      rolls: [{ formula: "2d10 + 3" }],
      flags: {
        echoes: {
          cardType: "check",
          actorId: actor.id,
          actorUuid: actor.uuid,
          forceLimit: true,
          checkCard: { formula: "2d10 + 3" }
        }
      }
    };
    await rerollCheckWithDetermination(chatMessage);
    expect(confirmCalls).toHaveLength(1);
    expect(confirmCalls[0].window.title).not.toContain("PD");
    expect(confirmCalls[0].content).not.toContain("PD");
    expect(confirmCalls[0].content).toContain("LUC");
  });

  it("Compêndio de equipamentos inclui 10 munições com quantidade > 0 compatíveis com armas e dedução automática", () => {
    const gear = JSON.parse(fs.readFileSync(path.join(ROOT, "packs-src", "gear.json"), "utf8"));
    expect(gear).toHaveLength(18);
    const ammoItems = gear.filter((g) => g.system?.ammo?.isAmmo === true);
    expect(ammoItems).toHaveLength(10);
    for (const item of ammoItems) {
      expect(item._id).toMatch(/^[A-Za-z0-9]{16}$/);
      expect(item.system.quantity).toBeGreaterThan(0);
    }

    const pistol = {
      id: "wpn1",
      name: "Pistola",
      type: "weapon",
      system: { category: "firearm", skillId: "firearms", ammo: { usesAmmo: true, category: "light", max: 12, current: 5 } }
    };
    const compatible = findCompatibleAmmoItems({ items: ammoItems }, pistol);
    expect(compatible.length).toBeGreaterThanOrEqual(2);

    const spendPlan = planWeaponAmmoConsumption(pistol);
    expect(spendPlan.allowed).toBe(true);
    expect(spendPlan.spent).toBe(true);
    expect(spendPlan.nextCurrent).toBe(4);
  });

  it("Manifestações legado ficam ocultas do catálogo de busca e Ataque Sobrenatural propaga damageTags", () => {
    const searchRes = searchEffectCatalog("Fortalecer Limiares");
    expect(searchRes.some((e) => e.id === "strengthenThresholds")).toBe(false);
    expect(searchEffectCatalog("Imunidade", { includeDeprecated: false }).some((e) => e.id === "immunity")).toBe(false);
    expect(getEffectDefinition("strengthenThresholds")?.deprecated).toBe(true);

    const inst = createEffectInstance("supernaturalAttack", {
      config: { damageType: "physical", damageTags: ["IG", "RA"], damageFormula: "2d8" }
    });
    const virtualWeapon = buildSupernaturalAttackWeapon(
      { id: "man1", name: "Raio Solar", system: { active: true } },
      inst
    );
    expect(virtualWeapon.system.attackModes).toBeTruthy();
    expect(virtualWeapon.system.attackModes[0].damageTags).toEqual(["IG", "RA"]);
  });
});
