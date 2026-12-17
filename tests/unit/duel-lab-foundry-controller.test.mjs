import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { registerDuelLab, startDuelLab, recoverLostDuelLabSecretsIfNeeded } from "../../module/services/duel-lab/foundry-controller.mjs";
import { applyDuelLabMentalTransition } from "../../module/services/mental-health.mjs";
import { EXPERIMENT } from "../../module/services/duel-lab/config.mjs";

const gm = { id: "gm", isGM: true };
const a = { id: "a" }, b = { id: "b" };
const state = () => game.settings.get("echoes", "experimentalDuelState");
const submit = (user, extra = {}) => CONFIG.queries["echoes.duelLabSubmitChoice"]({
  duelId: state().duelId, revision: 0, side: user.id.toUpperCase(), posture: "Técnica",
  bet: 1, attributeId: "physical", skillId: "melee", ...extra
}, { user });

let actorA, actorB, settings;
beforeEach(async () => {
  const actor = id => ({
    id, uuid: "Actor." + id, name: id, type: "character", items: [],
    system: { attributes: { physical: 2 }, skills: { melee: 1 }, lucidity: { value: 1, max: 6 }, mentalHealth: {} },
    testUserPermission: user => user.id === id, getRollData: () => ({ initiativeBonus: 2 })
  });
  actorA = actor("a");
  actorB = actor("b");
  const users = Object.assign([gm, a, b], { activeGM: gm, get: id => users.find(u => u.id === id) });
  settings = {};
  vi.stubGlobal("CONFIG", { queries: {} });
  vi.stubGlobal("game", { user: gm, users, actors: new Map([["a", actorA], ["b", actorB]]),
    i18n: { localize: key => key }, settings: {
      register: (_, key, options) => { settings[key] = options.default; },
      get: (_, key, opts) => opts?.document ? { id: "s", value: settings[key] } : settings[key],
      set: async (_, key, value) => { settings[key] = value; }
    } });
  vi.stubGlobal("fromUuid", async uuid => [actorA, actorB].find(actor => actor.uuid === uuid));
  vi.stubGlobal("foundry", {
    utils: { randomID: () => "lab" },
    dice: { Roll: class {
      async evaluate() { return { total: 20, dice: [{ results: [{ result: 10 }, { result: 10 }] }] }; }
    } },
    documents: {
      RollTable: class { async roll() { return { results: [{}], roll: { total: 6 } }; } },
      modifyBatch: vi.fn(async operations => {
        for (const op of operations) for (const update of op.updates) {
          if (op.documentName === "Setting") settings.experimentalDuelState = JSON.parse(update.value);
          else Object.assign(game.actors.get(update._id).system, {
            mentalHealth: update["system.mentalHealth"], lucidity: update["system.lucidity"]
          });
        }
        return operations.map(op => op.updates);
      })
    }
  });
  registerDuelLab(() => {});
  expect(settings.experimentalDuels).toBe(false);
  settings.experimentalDuels = true;
  await startDuelLab({ actorA, actorB, presetId: "classico", policies: EXPERIMENT });
});
afterEach(() => vi.unstubAllGlobals());

test("autenticação nativa, autorização atual, flag e replay", async () => {
  expect((await submit(a, { userId: "b" })).reason).toBe("senderMismatch");
  expect((await submit(b, { side: "A" })).reason).toBe("noPermission");
  expect((await CONFIG.queries["echoes.duelLabSubmitChoice"]({}, {})).reason).toBe("missingTrustedSender");
  expect((await submit(a, { competence: 99 })).ok).toBe(false);
  expect((await submit(a)).ok).toBe(true);
  expect(JSON.stringify(state())).not.toContain("Técnica");
  expect((await submit(b)).ok).toBe(true);
  expect(foundry.documents.modifyBatch).toHaveBeenCalledTimes(1);
  expect(state().engineState.revision).toBe(1);
  expect(actorA.system.mentalHealth.virtue).toBe(true);
  expect((await submit(a)).ok).toBe(false);
  settings.experimentalDuels = false;
  expect((await submit(b, { revision: 1 })).reason).toBe("unavailable");
});

test("perda de autoridade e reconexão removem a trava anterior", async () => {
  await submit(a);
  game.user = b;
  await recoverLostDuelLabSecretsIfNeeded();
  game.user = gm;
  await recoverLostDuelLabSecretsIfNeeded();
  expect(state().ready.A).toBe(false);
});

test("falha do lote não publica nem debita", async () => {
  foundry.documents.modifyBatch.mockRejectedValueOnce(new Error("falha"));
  await submit(a);
  expect((await submit(b)).ok).toBe(false);
  expect(actorA.system.lucidity.value).toBe(1);
  expect(state().ready).toEqual({ A: false, B: false });
  expect(state().engineState.revision).toBe(0);
});

test.each([
  [null, 1, "aflição", 2, { affliction: 6 }],
  [7, 11, "colapso", 6, { collapsed: true }],
  [7, 12, "perseverança", 0, { affliction: 7 }],
  [7, 20, "virtude", 0, { affliction: null, virtue: true }]
])("transição idempotente de %s com 1d20 = %i", async (affliction, collapseRoll, collapseResult, newLuc, expected) => {
  actorA.system.mentalHealth.affliction = affliction;
  const plan = { actorUuid: actorA.uuid, eventId: "duel-lab:x:rev0:A", betCost: 1, collapseRoll,
    collapseResult, newLuc, virtuePolicy: "generalPlusOne" };
  expect((await applyDuelLabMentalTransition(actorA, plan)).applied).toBe(true);
  expect(actorA.system.mentalHealth).toMatchObject(expected);
  expect((await applyDuelLabMentalTransition(actorA, plan)).reason).toBe("duplicate");
  expect(actorA.system.lucidity.value).toBe(newLuc);
});

test("NPC não divulga LUC no setting e só GM pode informar bônus direto", async () => {
  await CONFIG.queries["echoes.duelLabInterrupt"]({ duelId: "lab", revision: 0 }, { user: gm });
  actorB.type = "npc";
  actorB.system.npc = { category: "boss" };
  actorB.system.bonusChecks = [{ id: "ritual", label: "Ritual", bonus: 4 }];
  await startDuelLab({ actorA, actorB, presetId: "epico", policies: EXPERIMENT });
  expect(state().engineState.fighters.B.luc).toBeUndefined();
  expect((await submit(b, { npcBonus: 100 })).reason).toBe("noPermission");
  expect((await submit(b, { skillId: "ritual" })).ok).toBe(true);
  expect((await submit(a)).ok).toBe(true);
  const record = state().engineState.history[0];
  for (const key of ["choices", "rolls", "collapse", "lucAfter"]) expect(record[key].B).toBeUndefined();
});

test("Virtude apenas no duelo mantém a Aflição geral e não dá isenção de LUC", async () => {
  actorA.system.mentalHealth.affliction = 5;
  await applyDuelLabMentalTransition(actorA, { actorUuid: actorA.uuid, eventId: "duel-lab:x:rev0:A",
    betCost: 1, collapseRoll: 20, collapseResult: "virtude", newLuc: 0, virtuePolicy: "duelOnlyPlusOne" });
  expect(actorA.system.mentalHealth).toMatchObject({ affliction: 5, virtue: false });
  expect(actorA.system.lucidity.value).toBe(0);
});

test("mudança da ficha durante a tabela aborta o lote", async () => {
  foundry.documents.RollTable = class {
    async roll() {
      actorA.system.lucidity.value = 4;
      return { results: [{}], roll: { total: 6 } };
    }
  };
  await expect(applyDuelLabMentalTransition(actorA, { actorUuid: actorA.uuid, eventId: "duel-lab:x:rev0:A",
    betCost: 1, collapseRoll: 1, collapseResult: "aflição", newLuc: 2, virtuePolicy: "generalPlusOne" }))
    .rejects.toThrow(/alterada/);
  expect(foundry.documents.modifyBatch).not.toHaveBeenCalled();
});
