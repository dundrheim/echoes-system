import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyLucidityLoss,
  applyMentalDebilitating,
  expireMentalSceneConditions,
  getForceLimitPayment,
  rollManualCollapseTest,
  resolveCollapseOutcome
} from "../../module/services/mental-health.mjs";
import { getActorHealthPenalty } from "../../module/services/modifiers.mjs";
import { filterHealthRegion, prepareHealthPanel } from "../../module/ui/health.mjs";
import { performSprintAction } from "../../module/services/tactics.mjs";
import { canReadChatRoll } from "../../module/services/chat.mjs";
import { applyAttackConsequenceDirect } from "../../module/services/consequences.mjs";
import { canUserGmRerollMessage } from "../../module/services/chat-reroll.mjs";

const gm = { id: "gm", isGM: true };

function setUp(totals = []) {
  const roll = vi.fn(() => totals.shift());
  const createChat = vi.fn();
  const table = vi.fn();
  class Roll {
    constructor(formula) { this.formula = formula; }
    async evaluate() {
      this.total = roll(this.formula);
      return this;
    }
  }
  vi.stubGlobal("foundry", {
    utils: { escapeHTML: (value) => value, deepClone: structuredClone },
    dice: { Roll },
    applications: { handlebars: { renderTemplate: vi.fn(async () => "") } },
    documents: {
      RollTable: class {
        constructor(data) { table(data); }
        async roll() {
          const evaluated = await new Roll("1d20").evaluate();
          return { roll: evaluated, results: [{ range: [evaluated.total, evaluated.total] }] };
        }
      },
      ChatMessage: class {
        applyMode(mode) { this.whisper = mode === "gm" ? [gm.id] : []; }
        static getSpeaker() { return {}; }
        static create(data) { return createChat(data); }
      }
    }
  });
  vi.stubGlobal("game", {
    user: gm,
    users: { activeGM: gm },
    settings: { get: () => "public" },
    i18n: { localize: (key) => key }
  });
  vi.stubGlobal("ui", { notifications: { warn: vi.fn() } });
  return { roll, createChat, table };
}

function makeActor({ type = "character", value = 1, category, ...conditions } = {}) {
  const system = {
    hp: { value: 2, base: 7 },
    guard: { high: true },
    lucidity: { max: 10, value },
    mentalHealth: conditions,
    npc: { category },
    sequelas: []
  };
  return {
    uuid: "Scene.test.Token.test.Actor.test",
    name: "Agente",
    type,
    system,
    update: vi.fn(async (data) => {
      Object.assign(system, data.system);
      if ("system.mentalHealth" in data) system.mentalHealth = data["system.mentalHealth"];
    })
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("B3 — Saúde mental", () => {
  it("ativa Virtude manualmente apenas pelo GM e mantém Lucidez, Sequelas e outros estados", async () => {
    const { roll, createChat } = setUp();
    const actor = makeActor({ value: 3, type: "npc", affliction: 5, collapsed: true });
    actor.system.sequelas.push({ id: "s1" });
    game.user = { id: "player", isGM: false };
    expect(await rollManualCollapseTest(actor, { mode: "virtue" })).toMatchObject({ applied: false, reason: "gmOnly" });
    expect(actor.update).not.toHaveBeenCalled();

    game.user = gm;
    expect(await rollManualCollapseTest(actor, { mode: "virtue" })).toMatchObject({ applied: true, outcome: "virtue" });
    expect(actor.system.mentalHealth).toMatchObject({ virtue: true, affliction: null, collapsed: true });
    expect(actor.system.lucidity.value).toBe(3);
    expect(actor.system.sequelas).toEqual([{ id: "s1" }]);
    expect(roll).not.toHaveBeenCalled();
    expect(createChat.mock.calls[0][0]).toMatchObject({
      rolls: [], whisper: [gm.id],
      flags: { echoes: { collapseCard: { outcome: "virtue", dieResult: null } } }
    });
  });

  it("usa os limites do d20 bruto", () => {
    expect([1, 11, 12, 19, 20].map(resolveCollapseOutcome)).toEqual([
      "affliction", "affliction", "perseverance", "perseverance", "virtue"
    ]);
  });

  it("sorteia uma descrição na primeira Aflição e restaura toda a LUC na segunda", async () => {
    const { roll, table, createChat } = setUp([11, 3, 1]);
    const actor = makeActor();
    await applyLucidityLoss(actor, { eventId: "first", amount: 3 });
    expect(actor.system.lucidity.value).toBe(2);
    expect(actor.system.mentalHealth).toMatchObject({ affliction: 3, collapsed: false });
    expect(table).toHaveBeenCalledWith(expect.objectContaining({ formula: "1d20", replacement: true }));
    expect(table.mock.calls[0][0].results.map(({ range }) => range)).toEqual(
      Array.from({ length: 20 }, (_, i) => [i + 1, i + 1])
    );
    await applyLucidityLoss(actor, { eventId: "second", amount: 2 });
    expect(actor.system.lucidity.value).toBe(10);
    expect(actor.system.mentalHealth).toMatchObject({ affliction: 3, collapsed: true });
    expect(roll.mock.calls).toEqual([["1d20"], ["1d20"], ["1d20"]]);
    expect(table).toHaveBeenCalledTimes(1);
    expect(createChat.mock.calls[0][0].flags.echoes.cardType).toBe("mentalHealth");
    expect(await performSprintAction({}, { actor })).toBeNull();
    expect(ui.notifications.warn).toHaveBeenCalledWith("ECHOES.Health.collapsedAction");
  });

  it("testa perdas distintas em zero uma vez por evento, inclusive com cliques concorrentes", async () => {
    const { roll } = setUp([12, 19]);
    const actor = makeActor({ value: 0 });
    const loss = { eventId: "same", amount: 5 };
    const results = await Promise.all([applyLucidityLoss(actor, loss), applyLucidityLoss(actor, loss)]);
    expect(results.map(({ applied }) => applied)).toEqual([true, false]);
    expect(await applyLucidityLoss(actor, loss)).toEqual({ applied: false, reason: "duplicate" });
    expect((await applyLucidityLoss(actor, { ...loss, eventId: "other" })).outcome).toBe("perseverance");
    expect(actor.system.lucidity.value).toBe(0);
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it("gera Virtude em 20, preserva Sequelas e permite Forçar o Limite em zero uma vez", async () => {
    const { roll } = setUp([20]);
    const actor = makeActor({ affliction: 7 });
    actor.system.sequelas.push({ id: "old", description: "Cicatriz", active: false });
    await applyLucidityLoss(actor, { eventId: "loss", amount: 1 });
    expect(actor.system.mentalHealth).toMatchObject({ affliction: null, virtue: true });
    expect(await applyLucidityLoss(actor, { eventId: "protected", amount: 5 })).toMatchObject({ reason: "virtueProtected" });
    const payment = { eventId: "reroll:A", forceLimit: true };
    expect(await applyLucidityLoss(actor, payment)).toMatchObject({ applied: true, cost: 0 });
    expect(await applyLucidityLoss(actor, payment)).toMatchObject({ reason: "duplicate" });
    expect(await expireMentalSceneConditions(actor)).toBe(true);
    expect(await expireMentalSceneConditions(actor)).toBe(false);
    expect(actor.system.mentalHealth).toMatchObject({ affliction: null, virtue: false, collapsed: false });
    expect(actor.system.lucidity).toEqual({ max: 10, value: 0 });
    expect(actor.system.hp.value).toBe(2);
    expect(actor.system.guard.high).toBe(true);
    expect(actor.system.sequelas).toHaveLength(1);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("debita exatamente 2 LUC e mantém o sigilo da rolagem original ao zerar", async () => {
    const { createChat } = setUp([12]);
    const actor = makeActor();
    const payment = { eventId: "reroll:B", forceLimit: true, visibility: { whisper: ["original"], blind: true } };
    expect(await applyLucidityLoss(actor, payment)).toMatchObject({ reason: "insufficientLucidity" });
    actor.system.lucidity.value = 2;
    expect(await applyLucidityLoss(actor, payment)).toMatchObject({ applied: true, cost: 2, outcome: "perseverance" });
    expect(createChat).toHaveBeenCalledWith(expect.objectContaining({ whisper: ["original"], blind: true }));
    expect(actor.system.lucidity.value).toBe(0);
    actor.system.lucidity.value = 2;
    actor.system.mentalHealth.affliction = 9;
    expect(getForceLimitPayment(actor)).toMatchObject({ allowed: false, reason: "rerollP03" });
    expect(actor.system.lucidity.value).toBe(2);
  });

  it("restringe rerrolagens delegadas de cards sussurrados aos destinatários", () => {
    const player = { id: "player", isGM: false };
    const other = { id: "other", isGM: false };
    const message = { author: gm, whisper: new Set(["player"]) };
    expect(canReadChatRoll(message, player)).toBe(true);
    expect(canReadChatRoll(message, other)).toBe(false);
    expect(canReadChatRoll({ ...message, blind: true }, player)).toBe(false);
    expect(canReadChatRoll({ ...message, blind: true }, gm)).toBe(true);
  });

  it("reserva Quebra de Moral de figurante ao GM e rola normalmente para NPC relevante", async () => {
    const { roll, createChat } = setUp([12]);
    const extra = makeActor({ type: "npc", category: "extra" });
    expect((await applyLucidityLoss(extra, { eventId: "loss", amount: 2 })).outcome).toBe("moralBreak");
    expect(extra.system.mentalHealth).toMatchObject({ affliction: null, collapsed: false });
    expect(roll).not.toHaveBeenCalled();
    expect(createChat).toHaveBeenCalledWith(expect.objectContaining({ whisper: [gm.id] }));
    const relevant = makeActor({ type: "npc", category: "relevant" });
    expect((await applyLucidityLoss(relevant, { eventId: "loss", amount: 2 })).outcome).toBe("perseverance");
    expect(roll).toHaveBeenCalledWith("1d20");
  });

  it("restringe mutações ao GM ativo e aplica uma Sequela obrigatória mesmo com Virtude", async () => {
    const { roll } = setUp();
    const actor = makeActor({ virtue: true });
    const loss = { eventId: "loss", amount: 1 };
    game.user = { id: "secondary", isGM: true };
    expect(await applyLucidityLoss(actor, loss)).toMatchObject({ reason: "gmOnly" });
    expect(await applyMentalDebilitating(actor, { eventId: "attack" })).toBeNull();
    expect(await expireMentalSceneConditions(actor)).toBe(false);
    expect(actor.update).not.toHaveBeenCalled();
    game.user = gm;
    expect(await applyMentalDebilitating(actor, { eventId: "attack" })).toMatchObject({ applied: true });
    expect(await applyMentalDebilitating(actor, { eventId: "attack" })).toMatchObject({ duplicate: true });
    expect(actor.system.mentalHealth).toMatchObject({ collapsed: true, virtue: true });
    expect(actor.system.sequelas).toEqual([expect.objectContaining({ kind: "mental", active: true, penaltyMax: -2, attackId: "attack" })]);
    expect(actor.system).toMatchObject({ hp: { value: 2 }, lucidity: { value: 1 }, guard: { high: true } });
    expect(actor.update).toHaveBeenCalledTimes(1);
    expect(roll).not.toHaveBeenCalled();
  });

  it("aplica o Debilitante Mental pelo card uma vez e oculta a condição de NPC privado", async () => {
    const { roll } = setUp();
    const actor = makeActor({ type: "npc", virtue: true });
    actor.isOwner = true;
    actor.ownership = { default: 0 };
    actor.system.thresholds = { mental: { lr: 10 } };
    const message = {
      id: "private-attack",
      isAuthor: true,
      rolls: [{ formula: "2d10" }],
      flags: { echoes: {
        cardType: "attack",
        attackCard: {
          useAffinityRules: true, damageType: "mental", attackMode: { damageTags: ["PS"] },
          damageState: "damageRolled", hasTarget: true, canRevealTargetStats: false
        }
      } },
      getFlag: (scope, key) => message.flags[scope]?.[key],
      update: vi.fn(async (data) => { message.flags.echoes = data["flags.echoes"]; })
    };
    const input = { targetActor: actor, attackMessage: message, damageTotal: 20, damageType: "mental" };
    game.user = { id: "owner", isGM: false };
    expect(await applyAttackConsequenceDirect(input)).toBeNull();
    expect(actor.update).not.toHaveBeenCalled();
    game.user = gm;
    expect(canUserGmRerollMessage(message, { isGM: true })).toBe(true);
    const [first, repeated] = await Promise.all([applyAttackConsequenceDirect(input), applyAttackConsequenceDirect(input)]);
    expect(first.plan).toMatchObject({ applied: true, mentalOnly: true });
    expect(repeated).toBeNull();
    expect(await applyAttackConsequenceDirect(input)).toBeNull();
    expect(actor.update).toHaveBeenCalledTimes(1);
    expect(actor.system).toMatchObject({ hp: { value: 2 }, lucidity: { value: 1 }, mentalHealth: { collapsed: true } });
    expect(message.flags.echoes).toMatchObject({
      mentalConsequenceApplied: true,
      attackCard: { resolvedSummary: { headline: "ECHOES.Health.consequenceApplied", showApplyButton: false } }
    });
    expect(canUserGmRerollMessage(message, { isGM: true })).toBe(false);
    expect(roll).not.toHaveBeenCalled();
  });

  it("empilha uma Sequela por categoria pertinente e Aflito, preservando as cicatrizes", () => {
    const actor = makeActor({ affliction: 2 });
    actor.system.sequelas = [
      { id: "p1", kind: "physical", affectedAttribute: "physical" },
      { id: "p2", kind: "physical", affectedAttribute: "physical" },
      { id: "m", kind: "mental", affectedAttribute: "none" },
      { id: "scar", kind: "mental", affectedAttribute: "intellect", active: false }
    ];
    expect(getActorHealthPenalty(actor, { attributeId: "physical" }).penalty).toBe(-4);
    expect(getActorHealthPenalty(actor, { attributeId: "physical", includeContextual: true }).penalty).toBe(-6);
    expect(getActorHealthPenalty(actor, { attributeId: "intellect" }).penalty).toBe(-2);
    expect(getActorHealthPenalty(actor, { attributeId: "intellect", includeContextual: true }).penalty).toBe(-4);
  });

  it("mantém Sequelas antigas sem localização, preserva LIMITED e usa lista em NPCs", () => {
    setUp();
    const actor = makeActor();
    actor.system.sequelas = [
      { id: "legacy", description: "Corte antigo" },
      { id: "new", description: "Corte recente", zone: "rightArm" }
    ];
    const panel = prepareHealthPanel(actor);
    expect(panel.body).toHaveLength(6);
    expect(panel.body.find(({ id }) => id === "rightArm")?.count).toBe(1);
    expect(panel.injuries).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "legacy", zone: "unlocated", description: "Corte antigo" })
    ]));
    expect(prepareHealthPanel({ ...actor, type: "npc" }).body).toEqual([]);
    expect(prepareHealthPanel({ ...actor, type: "npc", system: { ...actor.system, npc: { humanoid: true } } }).body).toHaveLength(6);
    expect(prepareHealthPanel({ ...actor, limited: true })).toBeNull();

    const entries = ["rightArm", "unlocated"].map((healthEntry) => ({ dataset: { healthEntry }, hidden: false }));
    const control = { dataset: { healthRegion: "rightArm" }, setAttribute: vi.fn() };
    control.closest = () => ({ querySelectorAll: (selector) => selector.includes("region") ? [control] : entries });
    filterHealthRegion({ preventDefault: vi.fn() }, control);
    expect(control.setAttribute).toHaveBeenCalledWith("aria-pressed", "true");
    expect(entries.map(({ hidden }) => hidden)).toEqual([false, true]);
  });
});
