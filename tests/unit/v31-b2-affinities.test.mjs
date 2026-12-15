import { afterEach, describe, expect, it, vi } from "vitest";
import { isValidDefensiveProfile } from "../../module/services/affinities.mjs";
import { applyOffensiveManifestationEffectsToAttackMode, resolveWeaponAttackMode } from "../../module/services/attack-modes.mjs";
import {
  computeAttackPdRerollCardState,
  evaluateTargetConsequencePreview,
  formatResolvedDamageSummary,
  getAttackDefenseOptions,
  INDIFFERENT_HIT_KEY,
  prepareAttackCardForChat,
  resolveDamageImpact,
  resolveTargetThresholds
} from "../../module/services/combat.mjs";
import { applyAttackConsequenceDirect, openApplyConsequenceDialog } from "../../module/services/consequences.mjs";

const affinity = (id, kind, damageTags, details = {}) => ({ id, kind, damageTags, ...details });
const options = (damageTags, details = {}) => ({
  useAffinityRules: true,
  damageType: "physical",
  weaponCategory: "melee",
  attackMode: { damageTags, ...details }
});

function target(affinities = [], details = {}) {
  return {
    id: "npc",
    uuid: "Scene.test.Token.synthetic.Actor.npc",
    type: "npc",
    name: "Alvo",
    items: [],
    isOwner: true,
    testUserPermission: () => true,
    system: {
      defenses: { physical: 15, mental: 17 },
      thresholds: { physical: { lr: 12 }, mental: { lr: 16 } },
      hp: { base: 4, value: 4 },
      lucidity: { max: 8, value: 5 },
      guard: { high: true },
      defensiveProfile: { affinities },
      ...details
    },
    update: vi.fn()
  };
}

function stubChat() {
  vi.stubGlobal("game", { user: { id: "gm", isGM: true }, i18n: { localize: (key) => key } });
  vi.stubGlobal("ui", { notifications: { info: vi.fn(), warn: vi.fn() } });
  vi.stubGlobal("foundry", {
    utils: { deepClone: structuredClone },
    applications: { handlebars: { renderTemplate: vi.fn() } },
    documents: { ChatMessage: class {
      static getSpeaker() { return {}; }
      static async create(data) { return data; }
    } }
  });
}

function attackMessage(damageType, attackMode) {
  const flags = { echoes: { attackCard: {
    useAffinityRules: true, damageType, attackMode, hasTarget: true, canRevealTargetStats: true
  } } };
  return {
    id: "b2-attack",
    flags,
    getFlag: (scope, key) => flags[scope][key],
    update: vi.fn(async (update) => {
      Object.assign(flags.echoes, update["flags.echoes"]);
      if (update["flags.echoes.attackCard"]) flags.echoes.attackCard = update["flags.echoes.attackCard"];
    })
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("B2 — Afinidades e Guarda", () => {
  it("seleciona apenas o maior bônus e a maior vulnerabilidade entre tags válidas e na natureza correta", () => {
    const actor = target([
      affinity("blade", "protection", ["CO"], { value: 4 }),
      affinity("fire", "protection", ["IG"], { value: 3 }),
      affinity("mental", "protection", ["IG"], { nature: "mental", value: 15 }),
      affinity("weakFire", "severe", ["IG"]),
      affinity("weakBlade", "vulnerable", ["CO"])
    ]);
    expect(resolveTargetThresholds(actor, options(["CO", "IG", "CO"]))).toMatchObject({ lr: 12, debilitating: 24 });
    expect(resolveTargetThresholds(actor, options(["IG"]))).toMatchObject({ lr: 11 });
    expect(resolveTargetThresholds(actor, { ...options(["IG"]), damageType: "mental" })).toMatchObject({ lr: 27 });
  });

  it("filtra imunidades por natureza e propriedade antes de avaliar Proteção ou Extrema", () => {
    const actor = target([
      affinity("fireImmunity", "immune", ["IG"], { nature: "physical", exceptProperties: ["consecrated"] }),
      affinity("fireWeakness", "extreme", ["IG"]),
      affinity("fireWard", "protection", ["IG"], { value: 8 }),
      affinity("bladeWard", "protection", ["CO"], { value: 2, requiresProperties: ["silver"] })
    ]);
    expect(resolveTargetThresholds(actor, options(["CO", "IG"]))).toMatchObject({ lr: 12, immune: false, extreme: false });
    expect(resolveTargetThresholds(actor, options(["CO", "IG"], { properties: ["silver", "consecrated"] })))
      .toMatchObject({ lr: 16, immune: false, extreme: true });
  });

  it("distingue imunidade integral, imunidade por tipos e Superar Imunidade explícita", () => {
    const actor = target([
      affinity("ward", "immune", ["IG"], { wholeAttack: true }),
      affinity("fire", "immune", ["IG"]),
      affinity("blade", "immune", ["CO"])
    ]);
    expect(resolveTargetThresholds(actor, options(["CO", "IG"])).immune).toBe(true);
    expect(resolveTargetThresholds(actor, options(["CO", "IG"], { bypassImmunityIds: ["ward"] })).immune).toBe(true);
    expect(resolveTargetThresholds(actor, options(["CO", "IG"], { bypassImmunityIds: ["ward", "blade"] })).immune).toBe(false);
    expect(resolveTargetThresholds(actor, options([])).immune).toBe(false);
  });

  it("remove só a origem autorizada e evita duplicar armadura convertida", () => {
    const actor = target([
      affinity("armor", "protection", ["CO"], { origin: "equipment", value: 4, sourceItemId: "armor" }),
      affinity("relic", "protection", ["CO"], { origin: "supernatural", value: 3, sourceItemId: "relic" }),
      affinity("hide", "protection", ["CO"], { origin: "natural", value: 2 })
    ]);
    actor.items = [
      { id: "armor", type: "armor", system: { equipped: true, physicalThresholdBonus: 9, coverage: ["melee"] } },
      { id: "relic", type: "gear", system: { equipped: true } }
    ];
    expect(resolveTargetThresholds(actor, options(["CO"])).lr).toBe(16);
    expect(resolveTargetThresholds(actor, options(["CO"], { penetrationOrigins: ["equipment"] })).lr).toBe(15);
    expect(resolveTargetThresholds(actor, options(["CO"], { properties: ["antimagic"] })).lr).toBe(16);
    actor.items[1].system.equipped = false;
    expect(resolveTargetThresholds(actor, options(["CO"], { penetrationOrigins: ["equipment"] })).lr).toBe(14);
    expect(resolveTargetThresholds(actor, options([])).lr).toBe(21);
  });

  it("aplica exceções explícitas a imunidade integral, inclusive em ataque sem tags", () => {
    const actor = target([
      affinity("ward", "immune", [], {
        wholeAttack: true, nature: "physical", exceptProperties: ["consecrated"]
      })
    ]);
    const attack = options([], { penetrationOrigins: ["natural", "equipment", "supernatural"] });
    expect(resolveTargetThresholds(actor, attack).immune).toBe(true);
    expect(resolveTargetThresholds(actor, { ...attack, damageType: "mental" }).immune).toBe(false);
    expect(resolveTargetThresholds(actor, options(["BA", "IG"], { properties: ["consecrated"] })).immune).toBe(false);

    const bypass = (id) => applyOffensiveManifestationEffectsToAttackMode({ items: [{
      type: "manifestation",
      system: { active: true, effectInstances: [{ type: "bypassImmunity", config: { bypassImmunityIds: [id] } }] }
    }] }, null, null);
    expect(resolveTargetThresholds(actor, { ...attack, attackMode: bypass("other") }).immune).toBe(true);
    expect(resolveTargetThresholds(actor, { ...attack, attackMode: bypass("ward") }).immune).toBe(false);
  });

  it("resolve BA + IG na íntegra pelas afinidades de IG e descarta cobertura legada só de BA", () => {
    const actor = target([
      affinity("ballistic", "immune", ["BA"]),
      affinity("weakBallistic", "extreme", ["BA"]),
      affinity("fireWard", "protection", ["IG"], { value: 3 })
    ]);
    actor.items = [{
      id: "vest", type: "armor", system: { equipped: true, coverage: ["ballistic"], physicalThresholdBonus: 9 }
    }];
    const attack = { ...options(["BA", "IG"]), weaponCategory: "firearm" };
    const preview = evaluateTargetConsequencePreview(actor, 24, attack);
    expect(preview).toMatchObject({ tier: "normal", lr: 15, pvLossPreview: 4, thresholds: { extreme: false } });
    expect(preview.impact.damage).toBe(24);
    expect(evaluateTargetConsequencePreview(actor, 24, options(["BA"], { penetrationOrigins: ["natural"] })).tier)
      .toBe("immune");
  });

  it("usa piso de playtest para ataque classificado e preserva a regra de cards antigos", () => {
    const actor = target([affinity("weak", "severe", ["CO"])], { thresholds: { physical: { lr: 3 } } });
    expect(resolveTargetThresholds(actor, options(["CO"]))).toMatchObject({ lr: 2, debilitating: 4 });
    expect(resolveTargetThresholds(actor, getAttackDefenseOptions({ attackMode: { damageTags: ["CO"] } })))
      .toMatchObject({ lr: 3, debilitating: 6 });
  });

  it("mantém uma única transição de Guarda e garante o mínimo de Extrema apenas em acerto não anulado", () => {
    const input = { damage: 11, lr: 12, currentHp: 4, guardHigh: true };
    expect(resolveDamageImpact(input)).toMatchObject({ pvLost: 0, guardOpens: true });
    expect(resolveDamageImpact({ ...input, unbreakableGuard: true })).toMatchObject({ pvLost: 0, guardOpens: false, nextGuardHigh: true });
    expect(resolveDamageImpact({ ...input, extreme: true, unbreakableGuard: true })).toMatchObject({ pvLost: 1, guardOpens: false });
    expect(resolveDamageImpact({ ...input, guardHigh: false, extreme: true })).toMatchObject({ pvLost: 1, guardRestores: true });
    expect(resolveDamageImpact({ ...input, damage: 15, extreme: true })).toMatchObject({ pvLost: 2 });
    expect(resolveDamageImpact({ ...input, guardHigh: false, extreme: true, hit: false })).toMatchObject({ pvLost: 0, guardRestores: false });
    expect(resolveDamageImpact({ ...input, damage: 30, guardHigh: false, immune: true, extreme: true }))
      .toMatchObject({ pvLost: 0, tier: "immune", guardRestores: false, triggersSequela: false });
  });

  it("mantém autorizadas só as opções do modo e preserva Penetração na rerrolagem", () => {
    const actor = target([affinity("ward", "protection", ["CO"], { origin: "equipment", value: 4 })]);
    const resolved = resolveWeaponAttackMode({
      system: { damageType: "physical", attackModes: [
        { id: "blade", label: "Lâmina", damageTags: ["CO"], penetrationOrigins: ["equipment"] }
      ] }
    }, { penetrationOrigins: ["natural"], bypassImmunityIds: ["other"] });
    expect(resolved.snapshot.penetrationOrigins).toEqual(["equipment"]);
    expect(resolved.snapshot).not.toHaveProperty("bypassImmunityIds");
    const card = { ...options(["CO"]), attackMode: resolved.snapshot, weaponDamageFormula: "1d6", hasTarget: true };
    const result = computeAttackPdRerollCardState({
      card, newAttackTotal: 15, newAttackFaces: [7, 8], damageRollTotal: 12, targetActor: actor
    });
    expect(result.card.attackMode).toEqual(resolved.snapshot);
    expect(result.consequencePreview).toMatchObject({ lr: 12, pvLossPreview: 1 });
  });

  it("aplica Extrema uma vez e mantém privados os dados de aplicação do NPC", async () => {
    stubChat();
    const actor = target([
      affinity("weak", "extreme", ["CO"]),
      affinity("ward", "protection", ["CO"], { value: 4 })
    ]);
    actor.ownership = { default: 0 };
    const message = attackMessage("physical", { damageTags: ["CO"] });
    const input = { targetActor: actor, attackMessage: message, damageType: "physical", damageTotal: 11 };
    const [first, second] = await Promise.all([applyAttackConsequenceDirect(input), applyAttackConsequenceDirect(input)]);
    expect(first.plan).toMatchObject({ hpAfter: 3, guardOpened: false, guardAfter: true });
    expect(second).toBeNull();
    expect(actor.update).toHaveBeenCalledTimes(1);
    expect(actor.update.mock.lastCall[0]).toHaveProperty(["system.hp.value"], 3);
    expect(actor.update.mock.lastCall[0]).not.toHaveProperty(["system.lucidity"]);
    expect(message.flags.echoes).not.toHaveProperty("appliedEffectSnapshot");
    expect(message.flags.echoes.attackCard.appliedResult).toEqual({ summary: "ECHOES.V1.cardState.applied" });
  });

  it("aplica dano Psíquico Mental não debilitante à VIT sem gastar LUC", async () => {
    stubChat();
    const actor = target();
    const message = attackMessage("mental", { damageTags: ["PS"] });
    const result = await applyAttackConsequenceDirect({
      targetActor: actor, attackMessage: message, damageType: "mental", damageTotal: 16
    });
    expect(result.plan).toMatchObject({ hpAfter: 3, triggeredDowned: false, guardAfter: true });
    expect(actor.update.mock.lastCall[0]).not.toHaveProperty(["system.lucidity"]);
  });

  it("bloqueia imunidade e ataque Mental não debilitante que zera VIT sem alterar o ator ou o card", async () => {
    stubChat();
    const immune = target([affinity("mind", "immune", ["PS"])]);
    const mental = target([], { hp: { base: 4, value: 1 } });
    for (const [actor, damageTotal, warning] of [
      [immune, 40, "noEffect"], [mental, 16, "mentalZero"]
    ]) {
      const message = attackMessage("mental", { damageTags: ["PS"] });
      const opts = getAttackDefenseOptions(message.flags.echoes.attackCard);
      const preview = evaluateTargetConsequencePreview(actor, damageTotal, opts);
      expect(formatResolvedDamageSummary({ damageTotal, hasTarget: true, hit: true, consequencePreview: preview }))
        .toMatchObject({ showApplyButton: false });
      expect(await applyAttackConsequenceDirect({
        targetActor: actor, attackMessage: message, damageTotal, damageType: "mental"
      })).toBeNull();
      expect(ui.notifications.warn).toHaveBeenLastCalledWith(`ECHOES.Affinities.${warning}`);
      expect(actor.update).not.toHaveBeenCalled();
      expect(message.update).not.toHaveBeenCalled();
    }
  });

  it.each(["character", "npc"])("revalida imunidade viva em %s ao aplicar ou configurar dano pendente", async (type) => {
    stubChat();
    const actor = { ...target([], { guard: { high: false } }), type, ownership: { default: 2 } };
    game.user.isGM = false;
    const mode = type === "npc" ? null : { damageTags: ["BA"] };
    const message = { ...attackMessage("physical", mode), isAuthor: true };
    const card = message.flags.echoes.attackCard;
    Object.assign(card, {
      hitInfo: { hit: true }, hasDamage: true, damageState: "damageRolled",
      damageCalc: { total: 60 }, resolvedSummary: { headline: "Golpe Debilitante", showApplyButton: true }
    });
    if (type === "npc") Object.assign(card, { ammoSpent: true, loadedAmmo: { damageTags: ["BA"] } });
    actor.system.defensiveProfile.affinities.push(affinity("ballistic", "immune", ["BA"], { nature: "physical" }));

    for (const apply of [applyAttackConsequenceDirect, openApplyConsequenceDialog]) {
      expect(await apply({
        targetActor: actor, attackMessage: message, predictedTier: "debilitating",
        damageType: "mental", hit: false
      })).toBeNull();
    }
    expect(actor.update).not.toHaveBeenCalled();
    expect(ui.notifications.warn).toHaveBeenLastCalledWith(INDIFFERENT_HIT_KEY);
    expect(message.update).toHaveBeenCalledTimes(1);
    expect(message.update).toHaveBeenLastCalledWith(expect.objectContaining({
      "flags.echoes.attackCard": expect.objectContaining({
        attackMode: mode, consequencePreview: null, canApplyConsequence: false,
        resolvedSummary: expect.objectContaining({ headline: INDIFFERENT_HIT_KEY, showApplyButton: false })
      }),
      "flags.echoes.predictedTier": null
    }));
  });

  it.each(["character", "npc"])("aplica à VIT de %s o valor integral do ataque com tag restante", async (type) => {
    stubChat();
    const actor = {
      ...target([affinity("ballistic", "immune", ["BA"])]),
      type,
      ownership: { default: 2 }
    };
    actor.system.overrides = { physicalThresholds: { lr: 12 } };
    const message = attackMessage("physical", { damageTags: ["BA", "IG"] });
    const result = await applyAttackConsequenceDirect({ targetActor: actor, attackMessage: message, damageTotal: 12 });
    expect(result.plan).toMatchObject({ pvLost: 1, hpAfter: 3, guardAfter: true, triggeredDowned: false });
    expect(actor.update).toHaveBeenCalledTimes(1);
  });

  it("omite estados privados do NPC no card compartilhado e preserva o botão de aplicação", () => {
    const actor = { ...target(), ownership: { default: 0 } };
    const preview = evaluateTargetConsequencePreview(actor, 12, options(["CO"]));
    const card = {
      ...options(["CO"]), hasTarget: true, canRevealTargetStats: true,
      consequencePreview: preview, damageCalc: { total: 12 },
      targetDefenseInfo: { total: 15 }, targetThresholdsInfo: preview.thresholds,
      targetStateSnapshot: { hpValue: 4 }, hitInfo: { hit: true, targetDefense: 15 },
      resolvedSummary: formatResolvedDamageSummary({ damageTotal: 12, hasTarget: true, hit: true, consequencePreview: preview })
    };
    expect(prepareAttackCardForChat(card, actor)).toMatchObject({
      canRevealTargetStats: false, consequencePreview: null, targetThresholdsInfo: null,
      targetDefenseInfo: null, targetStateSnapshot: null, hitInfo: { hit: true, targetDefense: null },
      resolvedSummary: { showApplyButton: true, pvLoss: null }
    });
    expect(card.targetStateSnapshot).toEqual({ hpValue: 4 });
  });

  it("valida dados de defesa e exige configuração do GM para perfis ou novos poderes ofensivos", async () => {
    vi.stubGlobal("foundry", { documents: {
      Actor: class { async _preUpdate() {} },
      Item: class { async _preUpdate() {} }
    } });
    const { EchoesActor } = await import("../../module/documents/echoes-actor.mjs");
    const { EchoesItem } = await import("../../module/documents/echoes-item.mjs");
    const record = affinity("ward", "protection", ["CO"], { value: 3 });
    const profile = { affinities: [record] };
    expect(isValidDefensiveProfile(profile)).toBe(true);
    expect(isValidDefensiveProfile({ affinities: [record, record] })).toBe(false);
    expect(isValidDefensiveProfile({ affinities: [affinity("invalid", "immune", [])] })).toBe(false);
    const actor = Object.assign(new EchoesActor(), { type: "npc", _source: { system: {} } });
    const item = Object.assign(new EchoesItem(), { type: "weapon", system: { attackModes: [] } });
    const actorChange = { system: { defensiveProfile: profile } };
    const itemChange = { system: { attackModes: [{ id: "blade", penetrationOrigins: ["equipment"] }] } };
    expect(await actor._preUpdate(actorChange, {}, { isGM: false })).toBe(false);
    expect(await actor._preUpdate(actorChange, {}, { isGM: true })).toBeUndefined();
    expect(await item._preUpdate(itemChange, {}, { isGM: false })).toBe(false);
    expect(await item._preUpdate(itemChange, {}, { isGM: true })).toBeUndefined();
  });
});
