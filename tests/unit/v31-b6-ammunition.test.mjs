import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderElementIcon } from "../../module/ui/lucide-icons.mjs";
import {
  AMMO_CATEGORIES,
  AMMO_SPECIAL_TYPES,
  DEFAULT_WEAPON_AMMO_PROFILES
} from "../../module/constants.mjs";
import {
  applyLoadedAmmoToAttackSnapshot,
  buildLoadedAmmoSnapshot,
  consumeWeaponAmmo,
  doesAttackModeUseAmmo,
  evaluateWeaponAmmoForAttack,
  findCompatibleAmmoItems,
  getWeaponAmmoConfig,
  hasPrivilegedAmmoGrants,
  isAuthorizedWeaponReloadUpdate,
  planWeaponAmmoConsumption,
  planWeaponReload,
  reloadWeapon,
  requestWeaponReload,
  resolveSpecialAmmoPreset,
  withWeaponAmmoLock
} from "../../module/services/ammunition.mjs";
import { getAttackGrants, resolveWeaponAttackMode } from "../../module/services/attack-modes.mjs";
import {
  assignTargetToAttackCard,
  computeManualWeaponDamage,
  rerollMissedAttackWithDetermination,
  rollAttackCardDamageInPlace,
  rollWeaponAttack
} from "../../module/services/combat.mjs";
import { applyAttackConsequenceDirect } from "../../module/services/consequences.mjs";
import { buildV31AmmoMigrationUpdate } from "../../module/services/migrations.mjs";

function makeStatefulItem(data) {
  const doc = {
    ...data,
    system: structuredClone(data.system ?? {}),
    flags: structuredClone(data.flags ?? {}),
    update: vi.fn(async (upd) => {
      for (const [path, val] of Object.entries(upd ?? {})) {
        const parts = path.split(".");
        let cursor = doc;
        for (let i = 0; i < parts.length - 1; i += 1) {
          cursor[parts[i]] ??= {};
          cursor = cursor[parts[i]];
        }
        cursor[parts[parts.length - 1]] = structuredClone(val);
      }
      return doc;
    })
  };
  return doc;
}

function makeActor({ id = "pc-1", items = [], attributes = { reflexes: 4, physical: 3 }, skills = { ranged: 4, melee: 3 }, combatResources = {} } = {}) {
  const itemList = items.map((item) => {
    item.actor = null;
    return item;
  });
  const itemsCollection = [...itemList];
  itemsCollection.get = (itemId) => itemsCollection.find((i) => i.id === itemId) ?? null;

  const actor = {
    id,
    uuid: `Actor.${id}`,
    type: "character",
    name: "Agente Teste",
    isOwner: true,
    items: itemsCollection,
    system: {
      attributes,
      skills,
      guard: { high: true },
      hp: { base: 6, value: 6, max: 6 },
      determination: { value: 3, max: 3 },
      combatResources: {
        mainActionUsed: false,
        movementUsed: false,
        reactionUsed: false,
        extraActionsTotal: 0,
        extraActionsUsed: 0,
        ...combatResources
      }
    },
    update: vi.fn(async () => actor)
  };
  for (const item of itemsCollection) {
    item.actor = actor;
  }
  return actor;
}

function makeFirearmWeapon({
  id = "wpn-pistol",
  name = "Pistola de Serviço",
  category = "firearm",
  ammoCategory = "light",
  max = 5,
  current = 5,
  loadedSnapshot = null,
  withMeleeMode = false
} = {}) {
  const attackModes = [
    {
      id: "shot",
      label: "Disparo",
      damageTags: ["BA"],
      properties: [],
      optionalDamageTags: [],
      optionalProperties: [],
      penetrationOrigins: [],
      bypassImmunityIds: [],
      usesAmmo: true
    }
  ];
  if (withMeleeMode) {
    attackModes.push({
      id: "pistolWhip",
      label: "Coronhada",
      damageTags: ["CT"],
      properties: [],
      optionalDamageTags: [],
      optionalProperties: [],
      penetrationOrigins: [],
      bypassImmunityIds: [],
      skillId: "melee",
      damageFormula: "1d6",
      flatDamageBonus: 2,
      lethality: 2,
      range: "immediate",
      usesAmmo: false
    });
  }
  return makeStatefulItem({
    id,
    uuid: `Actor.pc-1.Item.${id}`,
    name,
    type: "weapon",
    system: {
      presetId: "servicePistol",
      category,
      firearmSize: "short",
      attributeId: "reflexes",
      skillId: "ranged",
      damageFormula: "2d8",
      flatDamageBonus: 1,
      lethality: 5,
      attackBonus: 0,
      range: "medium",
      damageType: "physical",
      attackModes,
      ammo: {
        usesAmmo: true,
        category: ammoCategory,
        max,
        current,
        loadedSnapshot
      }
    }
  });
}

function makeAmmoGear({
  id = "ammo-1",
  name = "Munição Leve",
  category = "light",
  specialType = "conventional",
  quantity = 2,
  overrides = {}
} = {}) {
  const preset = resolveSpecialAmmoPreset(specialType);
  return makeStatefulItem({
    id,
    name,
    type: "gear",
    system: {
      quantity,
      ammo: {
        isAmmo: true,
        category,
        specialType: preset.specialType,
        damageTags: overrides.damageTags ?? preset.damageTags,
        properties: overrides.properties ?? preset.properties,
        penetrationOrigins: overrides.penetrationOrigins ?? preset.penetrationOrigins,
        bypassImmunityIds: overrides.bypassImmunityIds ?? preset.bypassImmunityIds
      }
    }
  });
}

function stubFoundryForRolls({ attackFaces = [6, 7], isGM = true, actors = [] } = {}) {
  const actorMap = new Map(actors.map((a) => [a.id, a]));
  vi.stubGlobal("fromUuid", vi.fn(async (uuid) => actors.find((a) => a.uuid === uuid) ?? null));
  vi.stubGlobal("game", {
    user: { id: "u1", isGM },
    actors: { get: (id) => actorMap.get(id) ?? null },
    i18n: { localize: (k) => k, format: (k) => k, has: () => true },
    settings: { get: () => "public" },
    combats: null,
    combat: null
  });
  vi.stubGlobal("ui", { notifications: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } });
  vi.stubGlobal("foundry", {
    utils: { deepClone: structuredClone },
    applications: { handlebars: { renderTemplate: vi.fn(async () => "<div>card</div>") } },
    documents: {
      ChatMessage: class {
        static getSpeaker() { return {}; }
        static async create(data) {
          return {
            ...data,
            id: "msg-1",
            update: vi.fn(async (upd) => ({ ...data, ...upd }))
          };
        }
      }
    },
    dice: {
      Roll: class {
        static validate(formula) { return typeof formula === "string" && /^\d+d\d+/.test(formula.trim()); }
        constructor(formula) {
          this.formula = formula;
          const is2d10 = formula.startsWith("2d10");
          const faces = is2d10 ? attackFaces : [4, 5];
          const sum = faces.reduce((a, b) => a + b, 0);
          const bonusMatch = formula.match(/[+-]\s*\d+/g);
          const mod = (bonusMatch ?? []).reduce((acc, term) => acc + Number(term.replace(/\s+/g, "")), 0);
          this.total = sum + mod;
          this.dice = [{ results: faces.map((result) => ({ result, active: true })) }];
        }
        async evaluate() { return this; }
        toJSON() { return { formula: this.formula, total: this.total }; }
      }
    }
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("B6 — Infraestrutura de Munição, Recarga, Snapshots e Segurança", () => {
  it("preserva BA da munição carregada em escopeta legada e anula o crítico contra testerson", async () => {
    const weapon = makeFirearmWeapon({
      ammoCategory: "shells",
      current: 4,
      max: 4,
      loadedSnapshot: buildLoadedAmmoSnapshot(makeAmmoGear({
        category: "shells", overrides: { damageTags: ["BA"] }
      }))
    });
    Object.assign(weapon.system, { presetId: "shotgun", attackModes: null, damageFormula: "3d6" });
    const attacker = makeActor({ items: [weapon] });
    const defender = {
      ...makeActor({ id: "testerson" }),
      type: "npc",
      name: "testerson",
      ownership: { default: 2 },
      testUserPermission: () => true
    };
    Object.assign(defender.system, {
      defenses: { physical: 15 },
      thresholds: { physical: { lr: 12 } },
      defensiveProfile: {
        affinities: [
          { id: "vest", kind: "protection", nature: "physical", damageTags: ["BA"], value: 2 },
          { id: "ballistic", kind: "immune", nature: "physical", damageTags: ["BA"] }
        ]
      }
    });
    stubFoundryForRolls({ attackFaces: [10, 10], actors: [attacker, defender], isGM: false });

    const shot = await rollWeaponAttack(attacker, weapon, {
      targetActor: defender, situationalDamageBonus: 24
    });
    expect(shot.naturalCrit.isNaturalCrit).toBe(true);
    expect(shot.hitInfo).toMatchObject({ hit: true, shiftDamageBonus: 5 });
    expect(shot.damageCalc.total).toBeGreaterThan(24);
    expect(shot.consequencePreview).toMatchObject({
      tier: "immune", pvLossPreview: 0, guardOpens: false, triggersImmediateDowned: false, triggersSequela: false
    });
    const card = shot.message.flags.echoes.attackCard;
    expect(card.attackMode.damageTags).toEqual(["BA"]);
    expect(card).toMatchObject({
      consequencePreview: null, targetThresholdsInfo: null, targetStateSnapshot: null,
      qualitativeFeedback: [], canApplyConsequence: false
    });
    expect(foundry.applications.handlebars.renderTemplate.mock.lastCall[1]).toMatchObject({
      hitInfo: { hit: true }, indifferentHit: true, showApplyAction: false
    });

    const deferred = await rollWeaponAttack(attacker, weapon, { rollDamageOnNoTarget: true });
    weapon.system.ammo.loadedSnapshot.damageTags = ["IG"];
    const late = await assignTargetToAttackCard(deferred.message, { targetActor: defender });
    expect(late.consequencePreview.tier).toBe("immune");
    expect(await applyAttackConsequenceDirect({
      targetActor: defender,
      attackMessage: { ...shot.message, getFlag: (scope, key) => shot.message.flags[scope][key] }
    })).toBeNull();
    expect(defender.update).not.toHaveBeenCalled();
    expect(weapon.system.ammo.current).toBe(2);
  });

  it("consome exatamente 1 carga por ataque (acerto, erro, crítico, falha crítica, ataque adicional, reação/AoO e golpe decisivo)", async () => {
    const scenarios = [
      { label: "acerto", faces: [6, 7], opts: {} },
      { label: "erro", faces: [4, 4], opts: { defenseOverride: 30 } },
      { label: "crítico natural", faces: [10, 10], opts: {} },
      { label: "falha crítica", faces: [1, 1], opts: {} },
      { label: "ataque adicional", faces: [6, 6], opts: { extraAttack: true } },
      { label: "reação / AoO", faces: [7, 7], opts: { attackContext: "aoo" } },
      { label: "golpe decisivo convencional", faces: [8, 7], opts: { attackContext: "decisiveBlow" } }
    ];

    for (const sc of scenarios) {
      stubFoundryForRolls({ attackFaces: sc.faces });
      const extraGift = makeStatefulItem({
        id: "man-ea",
        name: "Tiro Rápido",
        type: "manifestation",
        system: {
          active: true,
          effectInstances: [{ id: "e1", type: "extraAttack", enabled: true, intensity: "minor", config: {} }]
        }
      });
      const weapon = makeFirearmWeapon({ current: 4, max: 5 });
      const actor = makeActor({ items: [weapon, extraGift] });
      const target = makeActor({ id: "npc-1" });

      const res = await rollWeaponAttack(actor, weapon, {
        targetActor: target,
        attackSelection: { modeId: "shot" },
        ...sc.opts
      });

      expect(res, sc.label).toBeTruthy();
      expect(weapon.system.ammo.current, sc.label).toBe(3);
      expect(res.ammoConsumed.spent, sc.label).toBe(true);
    }
  });

  it("bloqueia modo dependente com carga 0, mas preserva modo corpo a corpo sem consumir munição", async () => {
    stubFoundryForRolls({ attackFaces: [7, 7] });
    const weapon = makeFirearmWeapon({ current: 0, max: 5, withMeleeMode: true });
    const actor = makeActor({ items: [weapon] });

    const shotEval = evaluateWeaponAmmoForAttack(weapon, { mode: { id: "shot", usesAmmo: true } });
    expect(shotEval.canAttack).toBe(false);
    expect(shotEval.reason).toBe("outOfAmmo");

    const blockedShot = await rollWeaponAttack(actor, weapon, { attackSelection: { modeId: "shot" } });
    expect(blockedShot).toBeNull();
    expect(weapon.system.ammo.current).toBe(0);

    const meleeMode = { id: "pistolWhip", skillId: "melee", usesAmmo: false };
    expect(doesAttackModeUseAmmo(weapon, meleeMode)).toBe(false);
    const meleeEval = evaluateWeaponAmmoForAttack(weapon, { mode: meleeMode });
    expect(meleeEval.usesAmmo).toBe(false);
    expect(meleeEval.canAttack).toBe(true);

    const meleeRes = await rollWeaponAttack(actor, weapon, { attackSelection: { modeId: "pistolWhip" } });
    expect(meleeRes).toBeTruthy();
    expect(meleeRes.ammoConsumed.spent).toBe(false);
    expect(weapon.system.ammo.current).toBe(0);
  });

  it("não consome munição em rerrolagem, dano manual/adiado, troca de duelo ou contextos não-gastantes", async () => {
    const weapon = makeFirearmWeapon({ current: 3, max: 5 });
    const actor = makeActor({ items: [weapon] });
    stubFoundryForRolls({ actors: [actor] });

    // Dano manual isolado
    const manualDmg = computeManualWeaponDamage({ actor, weapon, weaponRollTotal: 10, shifts: 2 });
    expect(manualDmg.damageCalc.total).toBeGreaterThan(0);
    expect(weapon.system.ammo.current).toBe(3);

    // Contexto de troca de duelo
    const duelEval = evaluateWeaponAmmoForAttack(weapon, { mode: { id: "shot", usesAmmo: true }, attackContext: "duelExchange" });
    expect(duelEval.usesAmmo).toBe(false);
    expect(duelEval.canAttack).toBe(true);

    // Rerrolagem de ataque errado com PD não consome munição
    const msg = {
      id: "msg-miss",
      author: { id: "u1" },
      flags: {
        echoes: {
          cardType: "attack",
          actorId: actor.id,
          actorUuid: actor.uuid,
          weaponId: weapon.id,
          damageType: "physical",
          pdUsed: false,
          hit: false,
          attackCard: {
            actorId: actor.id,
            actorUuid: actor.uuid,
            weaponId: weapon.id,
            damageType: "physical",
            hitInfo: { hasTarget: true, hit: false },
            pdUsed: false,
            attackFormula: "2d10 + 8",
            targetDefenseInfo: { total: 20 }
          }
        }
      },
      update: vi.fn(async () => msg)
    };
    const rerollRes = await rerollMissedAttackWithDetermination(msg);
    expect(rerollRes).toBeTruthy();
    expect(weapon.system.ammo.current).toBe(3);

    // Dano adiado in-place não consome munição adicional
    const deferredMsg = {
      id: "msg-def",
      author: { id: "u1" },
      rolls: [],
      flags: {
        echoes: {
          cardType: "attack",
          actorId: actor.id,
          actorUuid: actor.uuid,
          weaponId: weapon.id,
          damageState: "awaitingDamage",
          attackCard: {
            actorId: actor.id,
            actorUuid: actor.uuid,
            weaponId: weapon.id,
            damageState: "awaitingDamage",
            damageFormula: "2d8",
            flatDamageBonus: 1,
            effectiveLethality: 5,
            hitInfo: { hasTarget: false, hit: null, shifts: 0 },
            attackMode: { id: "shot", label: "Disparo", damageTags: ["BA"], properties: [] }
          }
        }
      },
      update: vi.fn(async () => deferredMsg)
    };
    await rollAttackCardDamageInPlace(deferredMsg);
    expect(weapon.system.ammo.current).toBe(3);
  });

  it("recarrega consumindo unidade compatível e Ação Principal em combate, descartando carga parcial sem microgerenciamento", async () => {
    stubFoundryForRolls();
    const weapon = makeFirearmWeapon({ current: 2, max: 5, ammoCategory: "light" });
    const lightAmmo = makeAmmoGear({ id: "ammo-light", category: "light", quantity: 2 });
    const heavyAmmo = makeAmmoGear({ id: "ammo-heavy", name: "Pesada", category: "heavy", quantity: 3 });
    const emptyAmmo = makeAmmoGear({ id: "ammo-empty", name: "Vazia", category: "light", quantity: 0 });
    const actor = makeActor({ items: [weapon, lightAmmo, heavyAmmo, emptyAmmo] });

    expect(findCompatibleAmmoItems(actor, weapon).map((i) => i.id)).toEqual(["ammo-light"]);

    // Categoria incompatível e reserva vazia são rejeitadas
    expect(planWeaponReload({ weapon, ammoItem: heavyAmmo }).reason).toBe("incompatibleCategory");
    expect(planWeaponReload({ weapon, ammoItem: emptyAmmo }).reason).toBe("emptyReserve");

    // Recarga antecipada (2/5 -> 5/5) em combate consome 1 unidade + Ação Principal e descarta 2 cargas
    const combatant = {
      id: "comb-1",
      actor,
      getFlag: () => ({ mainActionUsed: false, movementUsed: false, reactionUsed: false, extraActionsTotal: 0, extraActionsUsed: 0 }),
      setFlag: vi.fn(async () => {})
    };
    const combat = { started: true, combatants: [combatant] };

    const reloadRes = await reloadWeapon(actor, weapon, { ammoItem: lightAmmo, combat, combatant });
    expect(reloadRes.reloaded).toBe(true);
    expect(reloadRes.discardedCharges).toBe(2);
    expect(weapon.system.ammo.current).toBe(5);
    expect(lightAmmo.system.quantity).toBe(1);
    expect(combatant.setFlag).toHaveBeenCalledTimes(1);

    // Sem Ação Principal disponível em combate bloqueia recarga
    const exhaustedCombatant = {
      id: "comb-1",
      actor,
      getFlag: () => ({ mainActionUsed: true, movementUsed: false, reactionUsed: false, extraActionsTotal: 0, extraActionsUsed: 0 }),
      setFlag: vi.fn(async () => {})
    };
    const blockedReload = await reloadWeapon(actor, weapon, { ammoItem: lightAmmo, combat, combatant: exhaustedCombatant });
    expect(blockedReload.reloaded).toBe(false);
    expect(blockedReload.reason).toBe("actionUnavailable");
    expect(lightAmmo.system.quantity).toBe(1);

    // Fora de combate continua consumindo inventário
    const outOfCombatRes = await reloadWeapon(actor, weapon, { ammoItem: lightAmmo, combat: { started: false, combatants: [] } });
    expect(outOfCombatRes.reloaded).toBe(true);
    expect(lightAmmo.system.quantity).toBe(0);
  });

  it("munição especial aplica apenas efeitos autorizados sem bônus de dano e snapshot independe da pilha de reserva", async () => {
    stubFoundryForRolls({ attackFaces: [7, 7] });
    const silverAmmo = makeAmmoGear({ id: "ammo-silver", name: "Balas de Prata", category: "light", specialType: "silver", quantity: 1 });
    const incendiaryAmmo = makeAmmoGear({ id: "ammo-ig", name: "Incendiária", category: "light", specialType: "incendiary", quantity: 1 });
    const apAmmo = makeAmmoGear({ id: "ammo-ap", name: "Penetrante", category: "light", specialType: "armorPiercing", quantity: 1 });
    const weapon = makeFirearmWeapon({ current: 0, max: 5, ammoCategory: "light" });
    const actor = makeActor({ items: [weapon, silverAmmo, incendiaryAmmo, apAmmo] });

    // Verifica que todos os tipos especiais têm 0 bônus numérico de dano no preset
    for (const type of AMMO_SPECIAL_TYPES) {
      const preset = resolveSpecialAmmoPreset(type);
      expect(preset.damageBonus).toBeUndefined();
    }

    // Carrega Balas de Prata
    const reloadRes = await reloadWeapon(actor, weapon, { ammoItem: silverAmmo });
    expect(reloadRes.reloaded).toBe(true);
    expect(weapon.system.ammo.loadedSnapshot.properties).toEqual(["silver"]);

    // Altera e remove o item original da reserva — o snapshot carregado na arma NÃO muda
    silverAmmo.system.ammo.properties = [];
    silverAmmo.name = "Alterada";
    const idx = actor.items.findIndex((i) => i.id === "ammo-silver");
    actor.items.splice(idx, 1);

    expect(weapon.system.ammo.loadedSnapshot.name).toBe("Balas de Prata");
    expect(weapon.system.ammo.loadedSnapshot.properties).toEqual(["silver"]);

    // Ataque usa o snapshot preservado e mantém o mesmo dano base (sem bônus de munição)
    const attackRes = await rollWeaponAttack(actor, weapon, {
      attackSelection: { modeId: "shot" },
      rollDamageOnNoTarget: true
    });
    expect(attackRes.message.flags.echoes.attackCard.attackMode.properties).toContain("silver");
    expect(attackRes.damageCalc.total).toBe(10); // 4+5 + flat 1, sem bônus extra de munição

    // Verifica merge puro de Incendiária (IG) e Penetrante (equipment)
    const baseMode = resolveWeaponAttackMode(weapon, { modeId: "shot" }).snapshot;
    const igSnap = applyLoadedAmmoToAttackSnapshot(baseMode, buildLoadedAmmoSnapshot(incendiaryAmmo));
    expect(igSnap.damageTags).toEqual(["BA", "IG"]);
    const apSnap = applyLoadedAmmoToAttackSnapshot(baseMode, buildLoadedAmmoSnapshot(apAmmo));
    expect(apSnap.penetrationOrigins).toEqual(["equipment"]);
  });

  it("impõe fail-closed para criação/edição de munição especial e falsificação de loadedSnapshot por não-GM", () => {
    const silverAmmo = makeAmmoGear({ id: "ammo-silver", specialType: "silver", quantity: 1 });
    expect(hasPrivilegedAmmoGrants(silverAmmo.system.ammo)).toBe(true);
    expect(getAttackGrants("gear", silverAmmo.system).length).toBe(1);

    const conventionalAmmo = makeAmmoGear({ id: "ammo-conv", specialType: "conventional", quantity: 1 });
    expect(hasPrivilegedAmmoGrants(conventionalAmmo.system.ammo)).toBe(false);
    expect(getAttackGrants("gear", conventionalAmmo.system)).toEqual([]);

    const weapon = makeFirearmWeapon({ current: 0, max: 5, ammoCategory: "light" });
    const actor = makeActor({ items: [weapon, silverAmmo] });

    const forgedSnapshot = {
      sourceItemId: "ammo-silver",
      name: "Forjada",
      category: "light",
      specialType: "silver",
      damageTags: [],
      properties: ["silver"],
      penetrationOrigins: [],
      bypassImmunityIds: []
    };

    // Sem echoesAuthorizedReload: bloqueado!
    expect(isAuthorizedWeaponReloadUpdate(weapon, { system: { ammo: { loadedSnapshot: forgedSnapshot } } }, {})).toBe(false);

    // Com echoesAuthorizedReload, mas propriedades adulteradas: bloqueado!
    expect(isAuthorizedWeaponReloadUpdate(
      weapon,
      { system: { ammo: { loadedSnapshot: { ...forgedSnapshot, properties: ["silver", "antimagic"] } } } },
      { echoesAuthorizedReload: true }
    )).toBe(false);

    // Recarga legítima correspondente ao item real no ator: autorizada!
    expect(isAuthorizedWeaponReloadUpdate(
      weapon,
      { system: { ammo: { loadedSnapshot: buildLoadedAmmoSnapshot(silverAmmo) } } },
      { echoesAuthorizedReload: true }
    )).toBe(true);
  });

  it("impede recarga duplicada e disparo duplo em concorrência com trava por arma", async () => {
    stubFoundryForRolls();
    const weapon = makeFirearmWeapon({ current: 1, max: 5, ammoCategory: "light" });
    const ammo = makeAmmoGear({ id: "ammo-1", category: "light", quantity: 2 });
    const actor = makeActor({ items: [weapon, ammo] });

    // Simula operação concorrente já segurando a trava da arma
    let concurrentBlocked = null;
    await withWeaponAmmoLock(actor, weapon, async () => {
      concurrentBlocked = await reloadWeapon(actor, weapon, { ammoItem: ammo });
      const concurrentConsume = await consumeWeaponAmmo(actor, weapon);
      expect(concurrentConsume.allowed).toBe(false);
      expect(concurrentConsume.reason).toBe("concurrentOperation");
    });

    expect(concurrentBlocked.reloaded).toBe(false);
    expect(concurrentBlocked.reason).toBe("concurrentOperation");
    expect(ammo.system.quantity).toBe(2);
  });

  it("permite apenas ao GM repor a CAP sem reserva e descarta efeitos da carga anterior", async () => {
    const weapon = makeFirearmWeapon({ current: 0, loadedSnapshot: { specialType: "silver" } });
    const actor = makeActor({ items: [weapon] });
    const options = { gmReload: true, expected: { current: 0, loadedAt: null } };
    stubFoundryForRolls({ isGM: false });
    expect(await requestWeaponReload(actor, weapon, options)).toMatchObject({ reloaded: false });
    expect(weapon.system.ammo.current).toBe(0);
    stubFoundryForRolls();
    expect(await requestWeaponReload(actor, weapon, options)).toMatchObject({ reloaded: true });
    expect(weapon.system.ammo).toMatchObject({ current: 5, loadedSnapshot: null });
  });

  it("rejeita uma segunda confirmação com o estado de carga anterior", async () => {
    stubFoundryForRolls();
    const weapon = makeFirearmWeapon({ current: 2 });
    const ammoItem = makeAmmoGear({ quantity: 2 });
    const actor = makeActor({ items: [weapon, ammoItem] });
    const expected = { current: 2, loadedAt: null };
    expect(await reloadWeapon(actor, weapon, { ammoItem, expected })).toMatchObject({ reloaded: true, discardedCharges: 2 });
    expect(await reloadWeapon(actor, weapon, { ammoItem, expected })).toEqual({ reloaded: false, reason: "reloadStateChanged" });
    expect(ammoItem.system.quantity).toBe(1);
  });

  it("migra armas de fogo oficiais existentes de forma idempotente e preserva corpo a corpo, arco e homebrew", () => {
    const servicePistol = {
      id: "w1",
      type: "weapon",
      system: { presetId: "servicePistol", category: "firearm" },
      flags: {}
    };
    const shotgun = {
      id: "w2",
      type: "weapon",
      system: { presetId: "shotgun", category: "firearm" },
      flags: {}
    };
    const sword = {
      id: "w3",
      type: "weapon",
      system: { presetId: "longsword", category: "melee" },
      flags: {}
    };
    const bow = {
      id: "w4",
      type: "weapon",
      system: { presetId: "compoundBow", category: "rangedSpecial" },
      flags: {}
    };
    const homebrew = {
      id: "w5",
      type: "weapon",
      system: { presetId: "", category: "firearm" },
      flags: {}
    };

    const pUpd = buildV31AmmoMigrationUpdate(servicePistol);
    expect(pUpd).toEqual({
      "system.ammo.usesAmmo": true,
      "system.ammo.category": DEFAULT_WEAPON_AMMO_PROFILES.servicePistol.category,
      "system.ammo.max": DEFAULT_WEAPON_AMMO_PROFILES.servicePistol.max,
      "system.ammo.current": DEFAULT_WEAPON_AMMO_PROFILES.servicePistol.max,
      "system.ammo.loadedSnapshot": null,
      "flags.echoes.v31AmmoMigrated": true
    });

    const sUpd = buildV31AmmoMigrationUpdate(shotgun);
    expect(sUpd["system.ammo.category"]).toBe("shells");
    expect(sUpd["system.ammo.max"]).toBe(4);

    // Idempotência na segunda passada
    const migratedPistol = {
      ...servicePistol,
      flags: { echoes: { v31AmmoMigrated: true } }
    };
    expect(buildV31AmmoMigrationUpdate(migratedPistol)).toBeNull();

    // Corpo a corpo, arco e homebrew não são alterados
    expect(buildV31AmmoMigrationUpdate(sword)).toBeNull();
    expect(buildV31AmmoMigrationUpdate(bow)).toBeNull();
    expect(buildV31AmmoMigrationUpdate(homebrew)).toBeNull();
    expect(AMMO_CATEGORIES.length).toBe(7);
  });

  it("renderiza ícone Lucide refresh-cw para recarga e mantém microbarra 3px e barras de recurso 6px no CSS", () => {
    const reloadSvg = renderElementIcon("reload", { size: 13 });
    expect(reloadSvg).toContain("<svg");
    expect(reloadSvg).toContain("M3 12a9 9 0 0 1 9-9");

    const css = readFileSync(resolve(process.cwd(), "styles/actor-character.css"), "utf8");
    expect(css).toMatch(/\.echoes-character-sheet \.echoes-res-seg\s*\{[\s\S]*?height:\s*6px;[\s\S]*?min-height:\s*0;/);
    expect(css).toMatch(/\.echoes-character-sheet \.echoes-weapon-ammo-seg\s*\{[\s\S]*?height:\s*3px;[\s\S]*?background:\s*#383B42;/);
    expect(css).toMatch(/\.echoes-character-sheet \.echoes-weapon-ammo-seg\.is-filled\s*\{[\s\S]*?background:\s*#E5C45C;/);
  });
});
