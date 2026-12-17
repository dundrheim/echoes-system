import { rank } from "./engine.mjs";

const signed = n => n > 0 ? "+" + n : String(n);
const sides = ["A", "B"];

export function momentumView(state) {
  const { momentum, fighters, config: { threshold } } = state;
  const side = momentum > 0 ? "A" : momentum < 0 ? "B" : null;
  // Escalas personalizadas muito grandes usam o mesmo padrão repetido em CSS, sem criar milhares de nós.
  return { threshold, value: signed(momentum), leader: fighters[side]?.name, side,
    extreme: Math.abs(momentum) === threshold, count: 2 * threshold + 1,
    halves: sides.map(id => ({ id, percent: side === id ? 100 * Math.abs(momentum) / threshold : 0 })) };
}

export function finishView(state) {
  const event = state.history.findLast(e => e.type === "concede");
  return { winnerName: state.fighters[state.winner]?.name, quitter: state.fighters[event?.side]?.name,
    reasonLabel: state.reason && "ECHOES.DuelLab.end." + state.reason,
    interrupted: state.status === "interrupted" };
}

export function exchangeView(state, event, index, phrases) {
  const { opposed, momentumBefore: before, momentumAfter: after, rolls } = event;
  const winner = opposed.winner;
  const loser = winner === "A" ? "B" : "A";
  const name = side => state.fighters[side].name;
  const both = rolls.A && rolls.B;
  const reversal = before * after < 0;
  const initiative = both && winner && !opposed.automatic &&
    (rolls.A.total === rolls.B.total || (event.final && rank(rolls.A.natural) !== 1));
  const kind = !winner ? "tie" : initiative ? "initiative" : reversal ? "reverse"
    : opposed.successCritical ? "critical" : opposed.automatic ? "failure"
    : opposed.margin <= 3 ? "close" : "wide";
  const phrase = (key, side) => {
    const variants = phrases[key];
    return variants[index % variants.length].replace(/\{(name|loser)\}/g, (_, k) => name(k === "loser" ? loser : side));
  };
  const lines = [phrase(kind, winner)];
  const results = sides.map(side => {
    const roll = rolls[side], collapse = event.collapse[side];
    if (collapse) lines.push(phrase(collapse.result, side));
    return { side, name: name(side), roll, choice: event.choices[side], collapse, luc: event.lucAfter[side],
      critical: roll && ["Falha crítica", "", "Sucesso crítico"][rank(roll.natural)] };
  });
  return { results, lines, number: index + 1, limit: state.config.maxRounds,
    final: event.final, initiative, margin: opposed.margin, winner: winner && name(winner),
    before: signed(before), after: signed(after), delta: Math.abs(after - before) };
}

export function chatView(state, phrases) {
  const event = state.history.at(-1);
  const exchanges = state.history.filter(e => e.type === "exchange");
  const finish = finishView(state);
  const ending = [];
  for (const [key, value] of [["quit", finish.quitter], ["victory", finish.winnerName]]) {
    if (value) ending.push(phrases[key][exchanges.length % phrases[key].length].replace("{name}", () => value));
  }
  return { ...finish, ending, track: momentumView(state), fighters: state.fighters,
    exchange: event.type === "exchange" && exchangeView(state, event, exchanges.length - 1, phrases) };
}
