import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  advanceTacticalScene,
  clearSceneTacticalAdvantages,
  consumeBinaryTacticalAdvantage,
  evaluateVtGenerationMode,
  getTacticalAdvantageCount,
  getTacticalSceneState,
  grantBinaryTacticalAdvantage,
  hasBinaryTacticalAdvantage
} from "../../module/services/tactical-analysis.mjs";
import { handleCombatTurnStart, updateCombatantResources } from "../../module/services/tactics.mjs";

function makeCollection(entries = []) {
  const map = new Map(entries);
  map[Symbol.iterator] = () => map.values();
  return map;
}

function makeActor({ id = "pc-1", level = 10, pd = 1, legacyVt = 0 } = {}) {
  const flags = {};
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name: `Agente ${id}`,
    type: "character",
    isOwner: true,
    flags: { echoes: flags },
    system: {
      level,
      determination: { value: pd, max: 3 },
      tacticalAdvantage: legacyVt,
      combatResources: { mainTotal: 3, mainUsed: 0 }
    },
    getFlag: vi.fn((scope, key) => (scope === "echoes" ? flags[key] : undefined)),
    setFlag: vi.fn(async (scope, key, val) => {
      if (scope === "echoes") flags[key] = val;
    }),
    update: vi.fn(async (patch) => {
      for (const [k, v] of Object.entries(patch)) {
        const parts = k.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
    })
  };
  return actor;
}

function makeCombatant(id, actor) {
  const flags = {};
  return {
    id,
    name: actor.name,
    actorId: actor.id,
    tokenId: null,
    token: { id: null, actorLink: true },
    actor,
    getFlag: vi.fn((scope, key) => (scope === "echoes" ? flags[key] : undefined)),
    setFlag: vi.fn(async (scope, key, val) => {
      if (scope === "echoes") flags[key] = val;
    })
  };
}

function installMocks({ activeCombat = null, actors = [] } = {}) {
  const settingsStore = {
    "echoes.tacticalScene": { sceneId: "scene-1", revision: 1, phase: "open" }
  };
  const gm = { id: "gm-1", isGM: true };
  globalThis.game = {
    user: gm,
    users: { activeGM: gm },
    actors: makeCollection(actors.map((a) => [a.id, a])),
    combats: activeCombat
      ? { viewed: activeCombat, active: activeCombat, get: () => activeCombat, [Symbol.iterator]: () => [activeCombat][Symbol.iterator]() }
      : { viewed: null, active: null, get: () => null, [Symbol.iterator]: () => [][Symbol.iterator]() },
    combat: activeCombat,
    settings: {
      get: (ns, key) => settingsStore[`${ns}.${key}`],
      set: vi.fn(async (ns, key, val) => { settingsStore[`${ns}.${key}`] = val; })
    }
  };
}

describe("Echoes 3.1.2 — M6: Estoque Binário de VT, Dupla Ativação e Cena Narrativa (V01–V05, V13–V14)", () => {
  beforeEach(() => {
    installMocks();
  });

  it("V04/V13: concessão empilha sem restrição (1 -> 2 -> 3), consome 1 por vez, e encerrar cena limpa tudo", async () => {
    const ally = makeActor({ id: "ally-1", legacyVt: 2 });
    installMocks({ actors: [ally] });

    const g1 = await grantBinaryTacticalAdvantage(ally);
    expect(g1.granted).toBe(true);
    expect(g1.count).toBe(1);
    expect(getTacticalAdvantageCount(ally)).toBe(1);

    // Novas concessões acumulam sem teto
    const g2 = await grantBinaryTacticalAdvantage(ally);
    expect(g2.granted).toBe(true);
    expect(g2.alreadyHasVt).toBe(true);
    expect(g2.count).toBe(2);
    const g3 = await grantBinaryTacticalAdvantage(ally);
    expect(g3.count).toBe(3);
    expect(getTacticalAdvantageCount(ally)).toBe(3);

    // Consumo decrementa 1 por vez mantendo saldo restante
    const c1 = await consumeBinaryTacticalAdvantage(ally);
    expect(c1.consumed).toBe(true);
    expect(c1.count).toBe(2);
    expect(hasBinaryTacticalAdvantage(ally)).toBe(true);

    // Encerrar cena limpa VT e legada e avança sceneId
    const res = await clearSceneTacticalAdvantages([ally]);
    expect(res.clearedCount).toBe(1);
    expect(hasBinaryTacticalAdvantage(ally)).toBe(false);
    expect(getTacticalAdvantageCount(ally)).toBe(0);
    expect(ally.system.tacticalAdvantage).toBe(0);
    expect(getTacticalSceneState().sceneId).toBe("scene-2");

    // Consumo falha após expiração
    const cons = await consumeBinaryTacticalAdvantage(ally);
    expect(cons.consumed).toBe(false);
  });

  it("V01/V02/V03/V14: Livre (1 PD) e Principal (0 PD) partilham 1 tentativa por turno; L10 não renova tentativa", async () => {
    const actor = makeActor({ id: "pc-vt", level: 10, pd: 1 });
    const combatant = makeCombatant("c-vt", actor);
    const combat = { id: "comb-vt", round: 1, started: true, combatant, combatants: makeCollection([[combatant.id, combatant]]) };
    installMocks({ activeCombat: combat, actors: [actor] });
    await handleCombatTurnStart(combat, combatant);

    // Principal com 0 PD é válida; aqui L10 tem 3 Principais
    const actEval = evaluateVtGenerationMode({ mode: "action", actor });
    expect(actEval.allowed).toBe(true);
    expect(actEval.pdCost).toBe(0);
    await updateCombatantResources(combatant, actEval.nextResources);

    // Segunda tentativa no mesmo turno (por Livre) é bloqueada mesmo com 1 PD e 2 Principais restantes (V14)
    const freeEval = evaluateVtGenerationMode({ mode: "free", actor });
    expect(freeEval.allowed).toBe(false);
    expect(freeEval.reason).toBe("vtAlreadyAttemptedThisTurn");

    // Novo turno libera nova tentativa
    combat.round = 2;
    await handleCombatTurnStart(combat, combatant);
    const freeEvalNextTurn = evaluateVtGenerationMode({ mode: "free", actor });
    expect(freeEvalNextTurn.allowed).toBe(true);
    expect(freeEvalNextTurn.pdCost).toBe(1);
    expect(await advanceTacticalScene([actor])).toBeTruthy();
  });
});
