import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createDuel, concede, resolveExchange, interrupt } from "../../module/services/duel-lab/engine.mjs";
import { configFor, EXPERIMENT } from "../../module/services/duel-lab/config.mjs";
import { chatView, momentumView } from "../../module/services/duel-lab/presentation.mjs";

const phrases = JSON.parse(readFileSync(new URL("../../lang/pt-BR.json", import.meta.url))).ECHOES.DuelLab.phrases;
const fighter = { initiative: 1, luc: 1, maxLuc: 4 };
const state = createDuel({ config: configFor("classico", EXPERIMENT), fighters: {
  A: { ...fighter, id: "Ana" }, B: { ...fighter, id: "Bia" }
} });
const choice = { posture: "Técnica", approach: "Teste", competence: 3, bet: 0 };
const view = s => chatView(s, phrases);

test.each([4, 6, 8, 10, 17, 1000])("escala bilateral ±%i", threshold => {
  for (const momentum of [-threshold, 0, threshold]) {
    const track = momentumView({ ...state, momentum, config: { threshold } });
    expect(track.count).toBe(2 * threshold + 1);
    expect(track.halves.map(h => h.percent)).toEqual([momentum > 0 ? 100 : 0, momentum < 0 ? 100 : 0]);
    expect(track.extreme).toBe(momentum !== 0);
  }
});

test.each([["A", "Ana", "Bia"], ["B", "Bia", "Ana"]])("desistência de %s", (side, quitter, winnerName) => {
  expect(view(concede(state, side))).toMatchObject({ quitter, winnerName });
  expect(view(interrupt(state)).winnerName).toBeUndefined();
});

test("inversão exige cruzar zero e o avanço respeita a saturação", () => {
  const win = momentum => view(resolveExchange({ ...state, momentum }, { A: choice, B: choice },
    { A: [10, 10], B: [4, 4] })).exchange;
  expect(win(-1).lines[0]).toContain("vira");
  expect(win(0).lines[0]).toContain("crítico");
  expect(win(5).delta).toBe(1);
});

test("empate e dois eventos mentais simultâneos", () => {
  const bet = { ...choice, bet: 1 };
  const s = resolveExchange(state, { A: bet, B: bet }, { A: [4, 4], B: [4, 4], collapseDice: { A: 1, B: 20 } });
  expect(view(s).exchange.lines).toEqual([phrases.tie[0], phrases.aflição[0].replace("{name}", "Ana"),
    phrases.virtude[0].replace("{name}", "Bia")]);
  for (const field of ["choices", "rolls", "collapse", "lucAfter"]) delete s.history[0][field].B;
  expect(view(s).exchange.lines).toHaveLength(2);
});
