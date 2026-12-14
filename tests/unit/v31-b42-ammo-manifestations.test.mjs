import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CANONICAL_EFFECT_IDS,
  EFFECT_CATALOG,
  createEffectInstance,
  getIntensityOptions,
  resolveEffectPmCost,
  resolveInstanceAutomationStatus
} from "../../module/services/effects-catalog.mjs";
import {
  buildManifestedAmmoSnapshot,
  consumeWeaponAmmo,
  getWeaponAmmoConfig,
  isAuthorizedWeaponReloadUpdate,
  planWeaponReload,
  reloadWeapon,
  resolveActorWeaponAmmoManifestations,
  resolveEffectiveReloadActionCost,
  withWeaponAmmoLock
} from "../../module/services/ammunition.mjs";
import { getAttackGrants } from "../../module/services/attack-modes.mjs";
import {
  consumeCombatResource,
  normalizeCombatResources,
  resetTurnResources
} from "../../module/services/tactics.mjs";

function makeStatefulItem({ id, name, type, system, actor = null }) {
  const item = {
    id,
    _id: id,
    uuid: actor ? `Actor.${actor.id}.Item.${id}` : `Item.${id}`,
    name,
    type,
    actor,
    system: structuredClone(system),
    _source: { system: structuredClone(system) },
    async update(patch = {}) {
      for (const [key, val] of Object.entries(patch)) {
        const parts = key.split(".");
        let target = item;
        for (let i = 0; i < parts.length - 1; i++) {
          target[parts[i]] ??= {};
          target = target[parts[i]];
        }
        target[parts[parts.length - 1]] = structuredClone(val);
      }
      return item;
    }
  };
  return item;
}

function makeActor({ id = "actor1", items = [] } = {}) {
  const byId = new Map();
  const collection = {
    get: (itemId) => byId.get(itemId),
    [Symbol.iterator]: () => byId.values()
  };
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name: "Agente Teste",
    type: "character",
    isOwner: true,
    items: collection,
    system: { attributes: { reflexes: { value: 2 }, spirit: { value: 1 } } },
    async update() {
      return actor;
    }
  };
  for (const raw of items) {
    const it = makeStatefulItem({ ...raw, actor });
    byId.set(it.id, it);
  }
  return actor;
}

function makeCombatAndCombatant(actor, initialResources = {}) {
  const flags = {
    echoes: {
      resources: normalizeCombatResources(initialResources)
    }
  };
  const combatant = {
    id: `comb_${actor.id}`,
    actor,
    flags,
    getFlag(ns, key) {
      return flags?.[ns]?.[key];
    },
    async setFlag(ns, key, val) {
      flags[ns] ??= {};
      flags[ns][key] = structuredClone(val);
    }
  };
  const combat = {
    started: true,
    combatants: [combatant]
  };
  return { combat, combatant };
}

describe("v3.1 B4.2 — Manifestações de Munição e Recarga", () => {
  beforeEach(() => {
    globalThis.game = {
      user: { isGM: false },
      i18n: { has: () => false, localize: (k) => k }
    };
    globalThis.ui = {
      notifications: { warn: vi.fn() }
    };
  });

  it("registra fastReload, expandedCapacity e manifestedAmmo no catálogo com custos experimentais (sem Munição Infinita)", () => {
    expect(CANONICAL_EFFECT_IDS).not.toContain("infiniteAmmo");
    expect(EFFECT_CATALOG.some((e) => e.id === "fastReload")).toBe(true);
    expect(EFFECT_CATALOG.some((e) => e.id === "expandedCapacity")).toBe(true);
    expect(EFFECT_CATALOG.some((e) => e.id === "manifestedAmmo")).toBe(true);

    expect(resolveEffectPmCost("fastReload", "minor")).toEqual({ cost: 3, hasRule: true, tierId: "fastReload" });
    expect(resolveEffectPmCost("fastReload", "major")).toEqual({ cost: 6, hasRule: true, tierId: "fastReload" });
    expect(resolveEffectPmCost("fastReload", "custom")).toEqual({ cost: 0, hasRule: false, tierId: "fastReload" });
    expect(getIntensityOptions("fastReload").map((o) => o.value)).toEqual(["minor", "major", "custom"]);

    expect(resolveEffectPmCost("expandedCapacity", "minor", { config: { capBonus: 2 } })).toEqual({
      cost: 3,
      hasRule: true,
      tierId: "expandedCapacity"
    });
    expect(resolveEffectPmCost("expandedCapacity", "minor", { config: { capBonus: 5 } })).toEqual({
      cost: 0,
      hasRule: false,
      tierId: "expandedCapacity"
    });
    expect(resolveEffectPmCost("manifestedAmmo", "minor")).toEqual({
      cost: 4,
      hasRule: true,
      tierId: "manifestedAmmo"
    });

    const fr = createEffectInstance("fastReload", { config: { intensity: "major" } });
    const ec = createEffectInstance("expandedCapacity");
    const ma = createEffectInstance("manifestedAmmo");
    expect(resolveInstanceAutomationStatus(fr)).toBe("automated");
    expect(resolveInstanceAutomationStatus(ec)).toBe("automated");
    expect(resolveInstanceAutomationStatus(ma)).toBe("automated");
  });

  it("Capacidade Ampliada (+2 CAP) aplica bônus não cumulativo, respeita escopo e clampa ao desativar", async () => {
    const actor = makeActor({
      items: [
        {
          id: "gift1",
          name: "Armamento Arcano",
          type: "gift",
          system: { active: true, degree: 2 }
        },
        {
          id: "wpn1",
          name: "Pistola Tática",
          type: "weapon",
          system: {
            category: "firearm",
            giftId: "gift1",
            ammo: { usesAmmo: true, category: "light", max: 6, current: 6, loadedSnapshot: null }
          }
        },
        {
          id: "ammo1",
          name: "Pente Leve",
          type: "gear",
          system: { quantity: 2, ammo: { isAmmo: true, category: "light", specialType: "conventional" } }
        },
        {
          id: "man1",
          name: "Tambor Expandido A",
          type: "manifestation",
          system: {
            active: true,
            giftId: "gift1",
            effectInstances: [
              createEffectInstance("expandedCapacity", { id: "ec1", config: { capBonus: 2, ammoCategory: "light" } }),
              createEffectInstance("expandedCapacity", { id: "ec2", config: { capBonus: 2, ammoCategory: "light" } })
            ]
          }
        },
        {
          id: "manOther",
          name: "Tambor de Escopeta",
          type: "manifestation",
          system: {
            active: true,
            effectInstances: [
              createEffectInstance("expandedCapacity", { id: "ec3", config: { capBonus: 4, ammoCategory: "shells" } })
            ]
          }
        }
      ]
    });

    const weapon = actor.items.get("wpn1");
    const ammo = actor.items.get("ammo1");
    const mods = resolveActorWeaponAmmoManifestations(actor, weapon);
    expect(mods.capBonus).toBe(2);

    const cfgBefore = getWeaponAmmoConfig(weapon, { capBonus: mods.capBonus });
    expect(cfgBefore.effectiveMax).toBe(8);

    const reloadRes = await reloadWeapon(actor, weapon, { ammoItem: ammo });
    expect(reloadRes.reloaded).toBe(true);
    expect(reloadRes.effectiveMax).toBe(8);
    expect(weapon.system.ammo.current).toBe(8);

    // Desativar o Dom desativa a ampliação e clampa o CAP efetivo de volta a 6
    await actor.items.get("gift1").update({ "system.active": false });
    const modsAfter = resolveActorWeaponAmmoManifestations(actor, weapon);
    expect(modsAfter.capBonus).toBe(0);
    expect(getWeaponAmmoConfig(weapon, { capBonus: modsAfter.capBonus }).effectiveMax).toBe(6);
    expect(getWeaponAmmoConfig(weapon, { capBonus: modsAfter.capBonus }).current).toBe(6);
  });

  it("Recarga Rápida (Movimento) e Recarga Instantânea (Ação Livre 1×/turno) respeitam economia de ações e reset de turno", async () => {
    const actor = makeActor({
      items: [
        {
          id: "wpn1",
          name: "Submetralhadora",
          type: "weapon",
          system: {
            category: "firearm",
            ammo: { usesAmmo: true, category: "light", max: 6, current: 0, loadedSnapshot: null }
          }
        },
        {
          id: "ammo1",
          name: "Pente Leve",
          type: "gear",
          system: { quantity: 5, ammo: { isAmmo: true, category: "light", specialType: "conventional" } }
        },
        {
          id: "manFast",
          name: "Recarga Relâmpago",
          type: "manifestation",
          system: {
            active: true,
            effectInstances: [createEffectInstance("fastReload", { id: "fr1", config: { intensity: "major" } })]
          }
        }
      ]
    });

    const weapon = actor.items.get("wpn1");
    const ammo = actor.items.get("ammo1");
    const { combat, combatant } = makeCombatAndCombatant(actor, { mainActionUsed: true, movementUsed: false });

    // 1ª recarga no turno usa Ação Livre (1×/turno), mesmo com Ação Principal já gasta
    const first = await reloadWeapon(actor, weapon, { ammoItem: ammo, combat, combatant });
    expect(first.reloaded).toBe(true);
    expect(first.actionCost).toBe("free");
    expect(combatant.getFlag("echoes", "resources").freeReloadUsed).toBe(true);

    // 2ª recarga explícita como Ação Livre no mesmo turno é bloqueada
    const blockedFree = await reloadWeapon(actor, weapon, {
      ammoItem: ammo,
      actionCost: "free",
      combat,
      combatant
    });
    expect(blockedFree.reloaded).toBe(false);
    expect(blockedFree.reason).toBe("freeReloadUnavailable");

    // Resolução automática no mesmo turno não permite 2ª Ação Livre (recarrega somente com Ação Principal, já gasta aqui)
    const autoSecond = await reloadWeapon(actor, weapon, { ammoItem: ammo, combat, combatant });
    expect(autoSecond.reloaded).toBe(false);
    expect(autoSecond.reason).toBe("actionUnavailable");

    // Reset de turno libera nova Recarga Instantânea
    const resetState = resetTurnResources(combatant.getFlag("echoes", "resources"));
    expect(Boolean(resetState.freeReloadUsed)).toBe(false);
    expect(consumeCombatResource(resetState, "freeReload").allowed).toBe(true);

    // Intensidade menor (Recarga Rápida) consome Movimento
    await actor.items.get("manFast").update({
      "system.effectInstances": [createEffectInstance("fastReload", { id: "fr1", config: { intensity: "minor" } })]
    });
    const { combat: combat2, combatant: combatant2 } = makeCombatAndCombatant(actor, {
      mainActionUsed: true,
      movementUsed: false
    });
    const movRes = await reloadWeapon(actor, weapon, { ammoItem: ammo, combat: combat2, combatant: combatant2 });
    expect(movRes.reloaded).toBe(true);
    expect(movRes.actionCost).toBe("movement");
    expect(combatant2.getFlag("echoes", "resources").movementUsed).toBe(true);
  });

  it("Munição Manifestada dispensa reserva de inventário, mantém ação de recarga, consome 1 carga por ataque e só aplica efeitos autorizados", async () => {
    const actor = makeActor({
      items: [
        {
          id: "wpn1",
          name: "Revólver",
          type: "weapon",
          system: {
            category: "firearm",
            ammo: { usesAmmo: true, category: "heavy", max: 6, current: 0, loadedSnapshot: null }
          }
        },
        {
          id: "manAmmo",
          name: "Balas Consagradas",
          type: "manifestation",
          system: {
            active: true,
            effectInstances: [
              createEffectInstance("manifestedAmmo", {
                id: "ma1",
                config: {
                  ammoCategory: "heavy",
                  specialType: "consecrated",
                  properties: ["consecrated", "supernatural"],
                  damageTags: ["ES"]
                }
              })
            ]
          }
        }
      ]
    });

    const weapon = actor.items.get("wpn1");
    const { combat, combatant } = makeCombatAndCombatant(actor, { mainActionUsed: false });
    const mods = resolveActorWeaponAmmoManifestations(actor, weapon);
    expect(mods.hasManifestedAmmo).toBe(true);
    expect(mods.manifestedOptions).toHaveLength(1);

    const reloadRes = await reloadWeapon(actor, weapon, {
      skipInventory: true,
      manifestedOptionId: mods.manifestedOptions[0].optionId,
      combat,
      combatant
    });
    expect(reloadRes.reloaded).toBe(true);
    expect(weapon.system.ammo.current).toBe(6);
    expect(weapon.system.ammo.loadedSnapshot.sourceItemId).toBe("manifestation:manAmmo:ma1");
    expect(weapon.system.ammo.loadedSnapshot.properties).toEqual(["consecrated", "supernatural"]);
    expect(weapon.system.ammo.loadedSnapshot.damageTags).toEqual(["ES"]);
    expect(combatant.getFlag("echoes", "resources").mainActionUsed).toBe(true);

    // Ataque consome 1 unidade normalmente; rerrolagem não consome
    const atk1 = await consumeWeaponAmmo(actor, weapon);
    expect(atk1.spent).toBe(true);
    expect(weapon.system.ammo.current).toBe(5);
    const nonSpend = await withWeaponAmmoLock(actor, weapon, async () => {
      return planWeaponReload({ weapon, skipInventory: true, manifestSnapshot: null });
    });
    expect(nonSpend.allowed).toBe(true);
    expect(weapon.system.ammo.current).toBe(5);
  });

  it("segurança fail-closed protege efeitos B4.2 em getAttackGrants e impede forja de Munição Manifestada em isAuthorizedWeaponReloadUpdate", () => {
    const manSystem = {
      active: true,
      effectInstances: [
        createEffectInstance("fastReload", { id: "fr1", config: { intensity: "major" } }),
        createEffectInstance("expandedCapacity", { id: "ec1", config: { capBonus: 2 } }),
        createEffectInstance("manifestedAmmo", {
          id: "ma1",
          config: { specialType: "silver", properties: ["silver"] }
        })
      ]
    };
    const grants = getAttackGrants("manifestation", manSystem);
    expect(grants).toHaveLength(3);

    const actor = makeActor({
      items: [
        { id: "man1", name: "Prata Etérea", type: "manifestation", system: manSystem },
        {
          id: "wpn1",
          name: "Pistola",
          type: "weapon",
          system: { category: "firearm", ammo: { usesAmmo: true, category: "light", max: 6, current: 0 } }
        }
      ]
    });
    const weapon = actor.items.get("wpn1");
    const manItem = actor.items.get("man1");
    const validSnap = buildManifestedAmmoSnapshot(manItem, manSystem.effectInstances[2], weapon);

    // Sem flag echoesAuthorizedReload -> rejeitado
    expect(
      isAuthorizedWeaponReloadUpdate(weapon, { system: { ammo: { loadedSnapshot: validSnap } } }, {})
    ).toBe(false);

    // Com flag mas propriedades forjadas (antimagic não declarado) -> rejeitado
    const forgedSnap = { ...validSnap, properties: ["silver", "antimagic"] };
    expect(
      isAuthorizedWeaponReloadUpdate(
        weapon,
        { system: { ammo: { loadedSnapshot: forgedSnap } } },
        { echoesAuthorizedReload: true }
      )
    ).toBe(false);

    // Com flag e snapshot exato da Manifestação ativa -> autorizado
    expect(
      isAuthorizedWeaponReloadUpdate(
        weapon,
        { system: { ammo: { loadedSnapshot: validSnap } } },
        { echoesAuthorizedReload: true }
      )
    ).toBe(true);
  });

  it("trava de concorrência impede recarga dupla simultânea com Munição Manifestada", async () => {
    let releaseFirst;
    const gate = new Promise((res) => {
      releaseFirst = res;
    });
    const actor = makeActor({
      items: [
        {
          id: "wpn1",
          name: "Pistola",
          type: "weapon",
          system: { category: "firearm", ammo: { usesAmmo: true, category: "light", max: 6, current: 0 } }
        },
        {
          id: "man1",
          name: "Carga Etérea",
          type: "manifestation",
          system: {
            active: true,
            effectInstances: [createEffectInstance("manifestedAmmo", { id: "ma1" })]
          }
        }
      ]
    });
    const weapon = actor.items.get("wpn1");
    const origUpdate = weapon.update.bind(weapon);
    weapon.update = vi.fn(async (patch) => {
      await gate;
      return origUpdate(patch);
    });

    const p1 = reloadWeapon(actor, weapon, { skipInventory: true });
    const p2 = reloadWeapon(actor, weapon, { skipInventory: true });
    releaseFirst();

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.reloaded).toBe(true);
    expect(r2.reloaded).toBe(false);
    expect(r2.reason).toBe("concurrentOperation");
  });
});
