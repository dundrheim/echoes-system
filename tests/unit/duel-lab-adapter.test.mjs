import { test, expect } from "vitest";
import { configFor, EXPERIMENT } from "../../module/services/duel-lab/config.mjs";
import { createDuel, resolveExchange } from "../../module/services/duel-lab/engine.mjs";
import {
  buildLabFighterFromActor, resolveLabCompetencyAndModifier, planLabMentalTransitions,
  filterDuelLabSnapshotForUser, buildDuelLabViewModel
} from "../../module/services/duel-lab/adapter.mjs";

const actorData = {
  id: "a", name: "Ana", type: "character", system: {
    attributes: { physical: 3 }, skills: { melee: 2 }, lucidity: { value: 2, max: 6 },
    mentalHealth: { affliction: 7, virtue: true }
  }
};
const input = { actorData, attributeId: "physical", skillId: "melee", manifestationModTotal: 1 };
const A = buildLabFighterFromActor(actorData, 12);
const B = { ...A, id: "b", afflicted: false, virtue: false };
const config = configFor("classico", EXPERIMENT);
const beforeState = createDuel({ config, fighters: { A, B } });
const choice = { posture: "Técnica", bet: 0, competence: 5, approach: "Luta" };
const afterState = resolveExchange(beforeState, { A: choice, B: { ...choice, bet: 2 } },
  { A: [5, 5], B: [3, 4], collapseDice: { B: 11 } });

test("preserva iniciativa, LUC e Virtude prévia, com Aflito aplicado uma só vez", () => {
  expect(A).toMatchObject({ initiative: 12, luc: 2, maxLuc: 6, afflicted: true, virtue: true });
  expect(afterState.history[0].rolls.A.breakdown).toMatchObject({ virtue: 1, affliction: -2 });
  expect(resolveLabCompetencyAndModifier(input)).toEqual({ competence: 5, modifier: 1 });
  expect(resolveLabCompetencyAndModifier({ ...input, healthPenaltyBreakdown: { penalty: -3 } }).modifier).toBe(0);
  const healthy = structuredClone(actorData);
  healthy.system.mentalHealth.affliction = null;
  expect(buildLabFighterFromActor(healthy, 0).afflicted).toBe(false);
  expect(resolveLabCompetencyAndModifier({ ...input, actorData: healthy, healthPenaltyBreakdown: { penalty: -1 } }).modifier).toBe(0);
});

test("NPC usa bônus autorizado e figurante é recusado", () => {
  const npc = { ...actorData, type: "npc", system: { ...actorData.system, npc: { category: "extra" } } };
  expect(() => createDuel({ config, fighters: { A: buildLabFighterFromActor(npc, 1), B } })).toThrow(/figurante/);
  npc.system.npc.category = "boss";
  expect(resolveLabCompetencyAndModifier({ actorData: npc, npcBonus: 4 }).competence).toBe(4);
  expect(() => resolveLabCompetencyAndModifier({ actorData: npc })).toThrow();
  expect(() => resolveLabCompetencyAndModifier({ ...input, skillId: "constructor" })).toThrow();
});

test.each(["vt", "forceLimit", "extraAttack"])("bloqueia %s", key => {
  expect(() => resolveLabCompetencyAndModifier({ ...input, [key]: true })).toThrow(/proibido/);
});

test("somente a aposta positiva gera evento e primeira Aflição exige tabela", () => {
  expect(planLabMentalTransitions({ duelId: "d", beforeState, afterState,
    lastHistoryEntry: afterState.history[0], actorUuidsBySide: { B: "Actor.b" } })).toEqual([{
    actorUuid: "Actor.b", eventId: "duel-lab:d:rev0:B", side: "B", betCost: 2, newLuc: 2,
    collapseRoll: 11, collapseResult: "aflição", needsAfflictionTable: true, virtuePolicy: "generalPlusOne"
  }]);
});

test("oculta NPC privado inclusive no histórico e respeita permissões da Arena", () => {
  const env = { duelId: "d", meta: { showToAll: false, actorBUuid: "Actor.b" }, engineState: afterState,
    ready: { A: true, B: false }, pending: { A: { approach: "SEGREDO" } } };
  const viewer = { canControlA: true, isActorBPrivateNpc: true };
  expect(filterDuelLabSnapshotForUser(env, {})).toBeNull();
  const snapshot = filterDuelLabSnapshotForUser(env, viewer);
  expect(JSON.stringify(snapshot)).not.toContain("SEGREDO");
  expect(snapshot.meta.actorBUuid).toBeUndefined();
  expect(snapshot.engineState.fighters.B.luc).toBeUndefined();
  for (const key of ["lucAfter", "collapse", "rolls", "choices"]) {
    expect(snapshot.engineState.history[0][key].B).toBeUndefined();
  }
  for (const access of [{ isGM: true }, { canControlB: true }]) {
    expect(filterDuelLabSnapshotForUser(env, { ...viewer, ...access }).engineState.fighters.B.luc).toBe(2);
  }
  expect(buildDuelLabViewModel(snapshot, viewer)).toMatchObject({
    hasDuel: true, revision: 1, threshold: 6, maxRounds: 5, canSubmit: false, canConcede: true, canRecordOutcome: false
  });
  expect(buildDuelLabViewModel(null, viewer).hasDuel).toBe(false);
});
