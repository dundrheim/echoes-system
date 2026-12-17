import { test, expect, vi } from "vitest";
import { configFor, EXPERIMENT } from "../../module/services/duel-lab/config.mjs";
import { createDuel } from "../../module/services/duel-lab/engine.mjs";
import { DuelLabCoordinator } from "../../module/services/duel-lab/coordinator.mjs";

const request = (side, bet = 0) => ({
  duelId: "d", revision: 0, side, senderContext: { side },
  choice: { posture: "Agressiva", bet, attributeId: "physical", skillId: "melee" }
});

function setup() {
  const fighter = { luc: 2, maxLuc: 6, initiative: 10, afflicted: false, virtue: false };
  const live = { A: { ...fighter, id: "a" }, B: { ...fighter, id: "b" } };
  const env = {
    schema: 1, experimental: true, duelId: "d", ready: { A: false, B: false },
    meta: { actorAUuid: "Actor.a", actorBUuid: "Actor.b", publishExchangeCards: true },
    engineState: createDuel({ config: configFor("classico", EXPERIMENT), fighters: live })
  };
  const ports = {
    authorizeSide: async (user, _, side) => user.isGM || user.side === side,
    resolveLiveFighter: async side => live[side],
    resolveChoiceModifiers: vi.fn(async (_, env, input) => ({ competence: 4, modifier: 1, approachLabel: input.skillId })),
    roll2d10: vi.fn(async () => ({ faces: [4, 6] })),
    roll1d20: vi.fn(async () => ({ face: 20 })),
    persistMentalTransitions: vi.fn(async () => {}),
    saveEnvelope: vi.fn(async next => { Object.assign(env, next); }),
    publishChat: vi.fn(async () => {})
  };
  return { env, live, ports, duel: new DuelLabCoordinator(env, ports) };
}

test("serializa confirmações, revalida modificadores e revela só após o débito", async () => {
  const { env, ports, duel } = setup();
  const first = duel.submitChoice(request("A", 2));
  const duplicate = duel.submitChoice(request("A"));
  await first;
  await expect(duplicate).rejects.toThrow(/travada/);
  expect(env.ready).toEqual({ A: true, B: false });
  expect(ports.persistMentalTransitions).not.toHaveBeenCalled();
  ports.resolveChoiceModifiers.mockImplementation(async side => ({ competence: side === "A" ? 7 : 2, modifier: 0, approachLabel: "Luta" }));
  await duel.submitChoice(request("B", 1));
  for (const [saved] of ports.saveEnvelope.mock.calls.slice(0, 2)) {
    expect(JSON.stringify(saved)).not.toMatch(/Agressiva|melee|physical|competence|approach|"bet"/);
  }
  expect(env.engineState.history[0].choices.A.competence).toBe(7);
  expect(ports.roll2d10).toHaveBeenCalledTimes(2);
  expect(ports.roll1d20).toHaveBeenCalledTimes(1);
  expect(ports.persistMentalTransitions.mock.calls[0][0]).toEqual([
    expect.objectContaining({ eventId: "duel-lab:d:rev0:A", collapseResult: "virtude", newLuc: 0 }),
    expect.objectContaining({ eventId: "duel-lab:d:rev0:B", collapseResult: null, newLuc: 1 })
  ]);
  expect(ports.persistMentalTransitions.mock.invocationCallOrder[0]).toBeLessThan(ports.saveEnvelope.mock.invocationCallOrder[2]);
  expect(ports.publishChat.mock.invocationCallOrder[0]).toBeGreaterThan(ports.saveEnvelope.mock.invocationCallOrder[2]);
  await expect(duel.submitChoice(request("B"))).rejects.toThrow(/desatualizada/);
});

test("barra remetente incorreto, outro duelo e campos injetados antes de rolar", async () => {
  const { ports, duel } = setup();
  await expect(duel.submitChoice({ ...request("A"), side: "B" })).rejects.toThrow(/permissão/);
  await expect(duel.submitChoice({ ...request("A"), duelId: "x" })).rejects.toThrow(/permissão/);
  for (const field of ["competence", "modifier", "vt", "forceLimit", "extraAttack"]) {
    const req = request("A");
    req.choice[field] = 1;
    await expect(duel.submitChoice(req)).rejects.toThrow();
  }
  expect(ports.saveEnvelope).not.toHaveBeenCalled();
  expect(ports.roll2d10).not.toHaveBeenCalled();
});

test("saldo mudou durante a espera, libera ambos sem rolar nem debitar", async () => {
  const { live, env, duel, ports } = setup();
  await duel.submitChoice(request("A", 2));
  live.A.luc = 1;
  await expect(duel.submitChoice(request("B"))).rejects.toThrow(/insuficiente/);
  expect(env.ready).toEqual({ A: false, B: false });
  expect(ports.roll2d10).not.toHaveBeenCalled();
  expect(ports.persistMentalTransitions).not.toHaveBeenCalled();
  await expect(duel.submitChoice(request("A", 2))).rejects.toThrow(/insuficiente/);
});

test("falha atômica não avança revisão, não publica e não envenena fila", async () => {
  const { env, duel, ports } = setup();
  ports.persistMentalTransitions.mockRejectedValueOnce(new Error("falha"));
  await duel.submitChoice(request("B", 1));
  await expect(duel.submitChoice(request("A", 1))).rejects.toThrow("falha");
  expect(env.ready).toEqual({ A: false, B: false });
  expect(env.engineState.revision).toBe(0);
  expect(env.engineState.fighters.A.luc).toBe(2);
  expect(ports.publishChat).not.toHaveBeenCalled();
  await Promise.all(["A", "B"].map(side => duel.submitChoice(request(side))));
  expect(env.engineState.revision).toBe(1);
  expect(ports.persistMentalTransitions).toHaveBeenCalledTimes(1);
  expect(ports.roll1d20).not.toHaveBeenCalled();
});

test("recupera gravação após débito sem duplicar rolagem ou custo", async () => {
  const { env, duel, ports } = setup();
  await duel.submitChoice(request("A", 1));
  ports.saveEnvelope.mockImplementationOnce(async next => Object.assign(env, next)).mockRejectedValueOnce(new Error("disco"));
  await expect(duel.submitChoice(request("B"))).rejects.toThrow("disco");
  await expect(duel.concede(request("B"))).rejects.toThrow(/gravação/);
  await duel.recoverLostLocks();
  expect(env.engineState.revision).toBe(1);
  expect(ports.persistMentalTransitions).toHaveBeenCalledTimes(1);
  expect(ports.roll2d10).toHaveBeenCalledTimes(2);
  expect(ports.publishChat).toHaveBeenCalledTimes(1);
});

test("erro de chat não desfaz troca confirmada", async () => {
  const { env, duel, ports } = setup();
  ports.publishChat.mockRejectedValueOnce(new Error("chat"));
  await duel.submitChoice(request("A"));
  await expect(duel.submitChoice(request("B"))).rejects.toThrow("chat");
  expect(env.engineState.revision).toBe(1);
  await expect(duel.submitChoice(request("A"))).rejects.toThrow(/desatualizada/);
});

test("F5 libera apenas travas órfãs e interrupção exige GM", async () => {
  const { env, duel, ports } = setup();
  await duel.submitChoice(request("B"));
  await duel.recoverLostLocks();
  expect(env.ready.B).toBe(true);
  const restored = new DuelLabCoordinator(env, ports);
  await restored.recoverLostLocks();
  expect(env.ready.B).toBe(false);
  await expect(restored.interrupt(request("A"))).rejects.toThrow(/permissão/);
  await restored.interrupt({ ...request("A"), senderContext: { isGM: true }, reason: "Interferência" });
  expect(env.engineState.status).toBe("interrupted");
});

test("desistência libera as escolhas e só o vencedor registra desfecho", async () => {
  const { env, duel, ports } = setup();
  await duel.submitChoice(request("B", 2));
  await duel.concede(request("A"));
  expect(env.ready.B).toBe(false);
  await expect(duel.recordOutcome({ ...request("A"), revision: 1, text: "Fim" })).rejects.toThrow();
  await duel.recordOutcome({ ...request("B"), revision: 1, text: "Poupar" });
  expect(env.engineState.outcome).toBe("Poupar");
  expect(ports.roll2d10).not.toHaveBeenCalled();
  expect(ports.persistMentalTransitions).not.toHaveBeenCalled();
});

test("perda de permissão antes da revelação invalida a confirmação anterior", async () => {
  const { duel, ports, env } = setup();
  await duel.submitChoice(request("A", 1));
  ports.authorizeSide = async (_, env, side) => side === "B";
  await expect(duel.submitChoice(request("B"))).rejects.toThrow(/permissão/);
  expect(env.ready).toEqual({ A: false, B: false });
  expect(ports.roll2d10).not.toHaveBeenCalled();
});

test("apostas simultâneas em saldo exato geram dois testes e um único lote", async () => {
  const { duel, ports, env } = setup();
  ports.roll1d20.mockResolvedValueOnce({ face: 1 }).mockResolvedValueOnce({ face: 12 });
  await Promise.all(["A", "B"].map(side => duel.submitChoice(request(side, 2))));
  expect(ports.persistMentalTransitions).toHaveBeenCalledTimes(1);
  expect(ports.persistMentalTransitions.mock.calls[0][0]).toEqual([
    expect.objectContaining({ side: "A", collapseResult: "aflição", newLuc: 2 }),
    expect.objectContaining({ side: "B", collapseResult: "perseverança", newLuc: 0 })
  ]);
  expect(env.engineState.revision).toBe(1);
});
