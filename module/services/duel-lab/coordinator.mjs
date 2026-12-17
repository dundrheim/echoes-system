import { validateChoice, resolveExchange, concede, interrupt, recordOutcome } from "./engine.mjs";
import { planLabMentalTransitions } from "./adapter.mjs";

const sides = ["A", "B"];
const unlocked = () => ({ A: false, B: false });

// Uma instância por duelo na autoridade GM. O transporte filtra os snapshots antes de enviá-los.
export class DuelLabCoordinator {
  #ports;
  #envelope;
  #pending = new Map();
  #queue = Promise.resolve();
  #uncommitted;

  constructor(envelope, ports) {
    this.#envelope = structuredClone(envelope);
    this.#ports = ports;
  }

  get #key() {
    return `${this.#envelope.duelId}::rev${this.#envelope.engineState.revision}`;
  }

  #enqueue(operation) {
    const result = this.#queue.then(operation);
    this.#queue = result.catch(() => {});
    return result;
  }

  async #save(next) {
    await this.#ports.saveEnvelope(structuredClone(next));
    this.#envelope = next;
  }

  async #authorize({ duelId, revision, side, senderContext }) {
    const env = this.#envelope;
    if (!sides.includes(side) || duelId !== env.duelId ||
        await this.#ports.authorizeSide(senderContext, env, side) !== true) throw new Error("Sem permissão");
    if (revision !== env.engineState.revision) throw new Error("Revisão desatualizada");
    if (this.#uncommitted) throw new Error("Recupere a gravação pendente");
  }

  async #choice(side, input, state) {
    const live = await this.#ports.resolveLiveFighter(side, this.#envelope);
    if (live.kind === "figurante" || live.collapsed || !Number.isSafeInteger(live.luc) ||
        !Number.isSafeInteger(live.maxLuc) || live.luc < 0 || live.luc > live.maxLuc || live.maxLuc < 1) {
      throw new Error("Duelista indisponível");
    }
    const fighter = state.fighters[side];
    Object.assign(fighter, { luc: live.luc, maxLuc: live.maxLuc, afflicted: live.afflicted, virtue: live.virtue });
    fighter.duelVirtue ||= live.virtue;
    const { competence, modifier, approachLabel } = await this.#ports.resolveChoiceModifiers(side, this.#envelope, input);
    return validateChoice(state, side, { posture: input.posture, bet: input.bet, competence, modifier, approach: approachLabel });
  }

  submitChoice({ duelId, revision, side, choice, senderContext }) {
    return this.#enqueue(async () => {
      await this.#authorize({ duelId, revision, side, senderContext });
      const env = this.#envelope;
      if (env.ready[side]) throw new Error("Escolha já travada");
      if (!choice || ["vt", "forceLimit", "extraAttack", "competence", "modifier"].some(k => Object.hasOwn(choice, k))
          || typeof choice.posture !== "string" || typeof choice.attributeId !== "string"
          || typeof choice.skillId !== "string" || (choice.npcBonus != null && !Number.isSafeInteger(choice.npcBonus))) throw new Error("Escolha inválida");
      const { posture, bet, attributeId, skillId, npcBonus } = choice;
      const input = { posture, bet, attributeId, skillId, npcBonus };
      await this.#choice(side, input, structuredClone(env.engineState));
      const pending = { ...this.#pending.get(this.#key), [side]: { input, senderContext } };
      await this.#save({ ...env, ready: { ...env.ready, [side]: true } });
      this.#pending.set(this.#key, pending);
      if (!pending.A || !pending.B) return;
      this.#pending.delete(this.#key);
      try {
        await this.#resolve(pending);
      } catch (error) {
        await this.#save({ ...env, ready: unlocked() });
        throw error;
      }
      await this.#commitExchange();
    });
  }

  async #resolve(pending) {
    const { duelId, engineState, meta } = this.#envelope;
    const beforeState = structuredClone(engineState);
    const choices = {};
    for (const side of sides) {
      const { input, senderContext } = pending[side];
      await this.#authorize({ duelId, revision: beforeState.revision, side, senderContext });
      choices[side] = await this.#choice(side, input, beforeState);
    }
    const rolls = { collapseDice: {} };
    for (const side of sides) rolls[side] = (await this.#ports.roll2d10()).faces;
    for (const side of sides) {
      const { bet } = choices[side];
      if (bet > 0 && bet === beforeState.fighters[side].luc) {
        rolls.collapseDice[side] = (await this.#ports.roll1d20()).face;
      }
    }
    const afterState = resolveExchange(beforeState, choices, rolls);
    const plans = planLabMentalTransitions({ duelId, beforeState, afterState,
      lastHistoryEntry: afterState.history.at(-1), actorUuidsBySide: { A: meta.actorAUuid, B: meta.actorBUuid } });
    const next = { ...this.#envelope, engineState: afterState, ready: unlocked() };
    // Foundry v14 pode gravar fichas e estado na mesma operação atômica.
    if (plans.length) await this.#ports.persistMentalTransitions(plans, structuredClone(next));
    // Após débito, repetir somente a gravação, nunca a rolagem nem o gasto.
    this.#uncommitted = next;
  }

  async #commitExchange() {
    await this.#save(this.#uncommitted);
    this.#uncommitted = null;
    if (this.#envelope.meta.publishExchangeCards) {
      await this.#ports.publishChat(structuredClone(this.#envelope.engineState.history.at(-1)));
    }
  }

  #transition(request, change) {
    return this.#enqueue(async () => {
      await this.#authorize(request);
      const key = this.#key;
      const engineState = change(this.#envelope.engineState);
      await this.#save({ ...this.#envelope, engineState, ready: unlocked() });
      this.#pending.delete(key);
      if (this.#envelope.meta.publishExchangeCards && !engineState.outcome) {
        await this.#ports.publishChat(structuredClone(engineState.history.at(-1)));
      }
    });
  }

  concede(request) {
    return this.#transition(request, state => concede(state, request.side));
  }

  interrupt(request) {
    // senderContext é produzido pela autoridade, nunca pelo payload.
    if (request.senderContext?.isGM !== true) return Promise.reject(new Error("Sem permissão"));
    return this.#transition({ ...request, side: "A" }, state => interrupt(state, request.reason));
  }

  recordOutcome(request) {
    return this.#transition(request, state => recordOutcome(state, request.side, request.text));
  }

  recoverLostLocks() {
    return this.#enqueue(async () => {
      if (this.#uncommitted) return this.#commitExchange();
      const pending = this.#pending.get(this.#key);
      const ready = { ...this.#envelope.ready };
      for (const side of sides) if (!pending?.[side]) ready[side] = false;
      if (sides.some(side => ready[side] !== this.#envelope.ready[side])) {
        await this.#save({ ...this.#envelope, ready });
      }
    });
  }
}
