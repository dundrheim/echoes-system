import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ANCHOR_WEAPON_PRESET_IDS,
  DEFAULT_WEAPON_AMMO_PROFILES,
  WEAPON_PRESET_ALIASES,
  resolveWeaponPresetId
} from "../../module/constants.mjs";
import {
  DEFAULT_WEAPON_PRESETS,
  SUPERNATURAL_ATTACK_PRESETS,
  getSupernaturalAttackPreset,
  getWeaponPresetData
} from "../../module/services/ranges.mjs";
import {
  collectActorSupernaturalAttackProjections,
  getAttackGrants,
  getWeaponAttackModes,
  resolveSupernaturalAttackSource,
  resolveWeaponAttackMode
} from "../../module/services/attack-modes.mjs";
import { buildSupernaturalAttackWeapon, calculateSuggestedPMCost } from "../../module/services/gifts.mjs";
import { rollWeaponAttack } from "../../module/services/combat.mjs";
import { buildV31AmmoMigrationUpdate, buildV31ArsenalMigrationUpdate } from "../../module/services/migrations.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

function stubFoundry() {
  const formulas = [];
  vi.stubGlobal("game", {
    user: { id: "gm", isGM: true },
    i18n: { localize: (key) => key, format: (key) => key },
    settings: { get: () => "public" }
  });
  vi.stubGlobal("ui", { notifications: { warn: vi.fn() } });
  vi.stubGlobal("foundry", {
    utils: { deepClone: structuredClone },
    applications: { handlebars: { renderTemplate: vi.fn(async () => "") } },
    documents: {
      ChatMessage: class {
        static getSpeaker() { return {}; }
        static async create(data) { return data; }
      }
    },
    dice: {
      Roll: class {
        static validate(formula) { return /^\d+d\d+([+-]\d+)?$/.test(String(formula ?? "").trim()); }
        constructor(formula) {
          formulas.push(formula);
          this.total = formula.startsWith("2d10") ? 18 : 10;
          const faces = formula.startsWith("2d10") ? [9, 9] : [5, 5];
          this.dice = [{ results: faces.map((result) => ({ result, active: true })) }];
        }
        async evaluate() { return this; }
      }
    }
  });
  return formulas;
}

afterEach(() => vi.unstubAllGlobals());

describe("B5 — Arsenal Expandido (56 perfis, 7 âncoras, modos e munição)", () => {
  it("expande DEFAULT_WEAPON_PRESETS para exatamente 56 perfis e preserva as 7 âncoras v3.0", () => {
    expect(Object.keys(DEFAULT_WEAPON_PRESETS)).toHaveLength(56);
    expect(Object.keys(SUPERNATURAL_ATTACK_PRESETS)).toHaveLength(5);
    expect(ANCHOR_WEAPON_PRESET_IDS).toHaveLength(7);

    const anchors = [
      ["unarmedStrike", "1d6", 4, 3, "immediate"],
      ["longsword", "2d6", 3, 4, "immediate"],
      ["servicePistol", "2d8", 1, 5, "medium"],
      ["shotgun", "3d6", 2, 4, "short"],
      ["assaultRifle", "3d6", 1, 6, "long"],
      ["sniperRifle", "3d6", 3, 7, "veryLong"],
      ["antimaterielRifle", "4d6", 3, 8, "veryLong"]
    ];

    for (const [id, formula, flat, lethality, range] of anchors) {
      const p = DEFAULT_WEAPON_PRESETS[id];
      expect(p.anchor).toBe(true);
      expect(p.damageFormula).toBe(formula);
      expect(p.flatDamageBonus).toBe(flat);
      expect(p.lethality).toBe(lethality);
      expect(p.range).toBe(range);
    }
  });

  it("reconcilia packs-src/arsenal.json com 51 armas concretas + 1 Ataque Sobrenatural Modular (52) preservando os 15 _ids legados", () => {
    const entries = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "packs-src", "arsenal.json"), "utf8"));
    expect(entries).toHaveLength(52);

    const ids = new Set(entries.map((e) => e._id));
    expect(ids.size).toBe(52);
    for (const id of ids) {
      expect(id).toMatch(/^[A-Za-z0-9]{16}$/);
    }

    const legacyIds = [
      "echWpnUnarmed001", "echWpnKnuckle009", "echWpnKnife00002", "echWpnBaton00010",
      "echWpnSword00003", "echWpnAxe0000004", "echWpnBow0000012", "echWpnCompact013",
      "echWpnPistol0005", "echWpnMagnum0014", "echWpnSmg0000015", "echWpnShotgun007",
      "echWpnRifle00006", "echWpnSniper0016", "echWpnAntiMat008"
    ];
    for (const legacyId of legacyIds) {
      expect(ids.has(legacyId)).toBe(true);
    }

    const modularEntries = entries.filter((e) => e.system?.category === "supernatural");
    expect(modularEntries).toHaveLength(1);
    expect(modularEntries[0]._id).toBe("echWpnSupernat01");
    expect(modularEntries[0].name).toBe("Ataque Sobrenatural Modular");
    expect(modularEntries[0].system).toMatchObject({
      presetId: "supernaturalStandard",
      damageFormula: "2d6",
      flatDamageBonus: 3,
      lethality: 4,
      range: "medium",
      damageType: "physical",
      attackModes: [],
      usesAttributeInDamage: false
    });
    expect(modularEntries[0].system.ammo.usesAmmo).toBe(false);
    expect(modularEntries[0].system.supernatural.gmAuthorized).toBe(false);

    // Todos os 26 perfis com munição/células/virotes batem exatamente com DEFAULT_WEAPON_AMMO_PROFILES
    const ammoEntries = entries.filter((e) => e.system?.ammo?.usesAmmo === true);
    expect(ammoEntries).toHaveLength(Object.keys(DEFAULT_WEAPON_AMMO_PROFILES).length);
    for (const entry of ammoEntries) {
      const profile = DEFAULT_WEAPON_AMMO_PROFILES[entry.system.presetId];
      expect(profile).toBeDefined();
      expect(entry.system.ammo.category).toBe(profile.category);
      expect(entry.system.ammo.max).toBe(profile.max);
      expect(entry.system.ammo.current).toBe(profile.max);
    }
  });

  it("resolve aliases legados e modos específicos (Alabarda estocada, Bastão de Eletrochoque, Motosserra, Arco vs Besta)", () => {
    expect(resolveWeaponPresetId("twoHandedWeapon")).toBe("battleAxe");
    expect(resolveWeaponPresetId("compoundBow")).toBe("bow");
    expect(resolveWeaponPresetId("magnumPistol")).toBe("revolver");
    expect(resolveWeaponPresetId("antiMaterielRifle")).toBe("antimaterielRifle");
    expect(resolveWeaponPresetId("supernaturalModular")).toBe("supernaturalStandard");
    expect(Object.keys(WEAPON_PRESET_ALIASES)).toHaveLength(5);

    const halberd = getWeaponPresetData("halberd");
    const halberdThrust = resolveWeaponAttackMode({ id: "h1", ...halberd }, { modeId: "thrust" });
    expect(halberdThrust.snapshot.damageTags).toEqual(["PE"]);
    expect(halberdThrust.weapon.system).toMatchObject({
      damageFormula: "2d6",
      flatDamageBonus: 3,
      lethality: 5
    });

    const stun = getWeaponPresetData("stunBaton");
    const stunModes = getWeaponAttackModes({ id: "s1", ...stun });
    expect(stunModes.map((m) => [m.id, m.damageTags, m.usesAmmo])).toEqual([
      ["shock", ["CT", "EL"], true],
      ["unpowered", ["CT"], false]
    ]);

    const chainsaw = getWeaponPresetData("chainsaw");
    expect(chainsaw.system.ammo).toMatchObject({ usesAmmo: true, category: "cells", max: 4 });
    expect(chainsaw.system.attackModes[0].usesAmmo).toBe(true);

    const bow = getWeaponPresetData("bow");
    const crossbow = getWeaponPresetData("crossbow");
    expect(bow.system.ammo.usesAmmo).toBe(false);
    expect(crossbow.system.ammo).toMatchObject({ usesAmmo: true, category: "bolts", max: 1 });
  });
});

describe("B5 — Ataque Sobrenatural Modular, projeções e segurança (§9.1)", () => {
  it("exige tag configurada antes de rolar o template modular e presets não alteram o cálculo de PM", () => {
    const modular = getWeaponPresetData("supernaturalStandard");
    expect(resolveWeaponAttackMode({ id: "mod1", ...modular })).toBeNull();
    expect(getSupernaturalAttackPreset("supernaturalDevastating")).toMatchObject({
      damageFormula: "4d6",
      flatDamageBonus: 3,
      lethality: 6,
      gmOnlyRecommended: true
    });

    const baseMan = {
      system: {
        dimensions: { range: "medium", activation: "action" },
        effectInstances: [
          {
            id: "sa1",
            type: "supernaturalAttack",
            enabled: true,
            config: { presetKey: "supernaturalLight", damageFormula: "1d6", flatDamageBonus: 4, lethality: 3 }
          }
        ]
      }
    };
    const devMan = {
      system: {
        dimensions: { range: "medium", activation: "action" },
        effectInstances: [
          {
            id: "sa1",
            type: "supernaturalAttack",
            enabled: true,
            config: { presetKey: "supernaturalDevastating", damageFormula: "4d6", flatDamageBonus: 3, lethality: 6 }
          }
        ]
      }
    };
    expect(calculateSuggestedPMCost(baseMan).sugerido).toBe(calculateSuggestedPMCost(devMan).sugerido);
  });

  it("bloqueia Ataque Sobrenatural Modular não autorizado em PC e valida projeções ao vivo de Manifestação", async () => {
    const formulas = stubFoundry();
    const modular = getWeaponPresetData("supernaturalStandard");
    modular.system.attackModes = [{ id: "std", label: "Corte", damageTags: ["CO"] }];

    const pc = {
      id: "pc1",
      uuid: "Actor.pc1",
      type: "character",
      name: "Agente",
      isOwner: true,
      items: new Map(),
      system: {
        attributes: { spirit: 3, reflexes: 2 },
        skills: { channeling: 3, ranged: 2 },
        guard: { high: true }
      },
      update: vi.fn()
    };

    // Cópia solta do compêndio sem autorização do GM nem vínculo de Manifestação -> bloqueada!
    const unauthorizedCopy = { id: "copy1", name: modular.name, type: "weapon", system: modular.system };
    expect(resolveSupernaturalAttackSource(pc, unauthorizedCopy)).toMatchObject({
      authorized: false,
      reason: "unauthorizedSupernaturalOnPc"
    });
    expect(await rollWeaponAttack(pc, unauthorizedCopy)).toBeNull();
    expect(formulas).toEqual([]);

    // NPC pode usar livremente com configuração do GM
    const npc = {
      id: "npc1",
      uuid: "Actor.npc1",
      type: "npc",
      name: "Entidade",
      isOwner: true,
      items: new Map(),
      system: { defenses: { physical: 14, mental: 14 }, thresholds: { physical: { lr: 12 }, mental: { lr: 12 } } }
    };
    expect(resolveSupernaturalAttackSource(npc, unauthorizedCopy).authorized).toBe(true);

    // Projeção de Manifestação ativa respeita alcance da fonte ("personal" -> "immediate") e desativa se Dom/Manifestação desligar
    const gift = { id: "g1", name: "Dom Eco", type: "gift", system: { active: true } };
    const man = {
      id: "m1",
      name: "Corte Impossível",
      type: "manifestation",
      system: {
        active: true,
        giftId: "g1",
        dimensions: { range: "personal", activation: "action" },
        effectInstances: [
          {
            id: "inst1",
            type: "supernaturalAttack",
            enabled: true,
            config: {
              damageType: "physical",
              damageFormula: "2d6",
              flatDamageBonus: 3,
              lethality: 4,
              skillId: "channeling",
              attackModes: [{ id: "slash", label: "Corte", damageTags: ["CO"], properties: ["supernatural"] }]
            }
          }
        ]
      }
    };
    pc.items.set("g1", gift);
    pc.items.set("m1", man);

    const projections = collectActorSupernaturalAttackProjections(pc);
    expect(projections).toHaveLength(1);
    expect(projections[0].available).toBe(true);
    expect(projections[0].virtualWeapon.system.range).toBe("immediate");

    const projCheck = resolveSupernaturalAttackSource(pc, projections[0].virtualWeapon);
    expect(projCheck.authorized).toBe(true);

    // Desativar a Manifestação bloqueia a projeção imediatamente
    man.system.active = false;
    expect(resolveSupernaturalAttackSource(pc, projections[0].virtualWeapon)).toMatchObject({
      authorized: false,
      reason: "manifestationInactive"
    });
  });

  it("autoriza a entrega pelo GM, preserva vínculos e consome CAP opcional no ataque modular", async () => {
    stubFoundry();
    foundry.documents.Item = class { async _preCreate() {} async _preUpdate() {} };
    const { EchoesItem } = await import("../../module/documents/echoes-item.mjs");
    const actor = { id: "pc", type: "character", isOwner: true, items: new Map(),
      system: { attributes: { spirit: 3 }, skills: { channeling: 2, melee: 2 }, guard: { high: true } } };
    const data = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "packs-src", "arsenal.json"), "utf8"))
      .find(entry => entry._id === "echWpnSupernat01");
    const weapon = Object.assign(new EchoesItem(), data, { id: "w", actor });
    actor.items.set(weapon.id, weapon);
    weapon.updateSource = vi.fn(changes => { weapon.system.supernatural = changes["system.supernatural"]; });
    const gm = { isGM: true };
    const linked = structuredClone(data);
    linked.system.supernatural.manifestationId = "m1";
    await weapon._preCreate(linked, {}, gm);
    await weapon._preCreate(data, {}, { isGM: false });
    expect(weapon.updateSource).not.toHaveBeenCalled();
    await weapon._preCreate(data, {}, gm);
    expect(weapon.system.supernatural).toMatchObject({ gmAuthorized: true, presetKey: "supernaturalStandard" });
    game.user = { isGM: false, id: "player" };
    expect(resolveSupernaturalAttackSource(actor, weapon).authorized).toBe(true);
    weapon.system.attackModes = [{ id: "std", label: "Pulso", damageTags: ["CO"] }];
    weapon.update = vi.fn(async change => { weapon.system.ammo.current = change["system.ammo.current"]; });
    const attack = () => rollWeaponAttack(actor, weapon, { attackSelection: { modeId: "std" } });
    expect((await attack()).ammoConsumed.spent).toBe(false);
    weapon.system.skillId = "melee";
    weapon.system.ammo = { usesAmmo: true, current: 1, max: 2 };
    expect((await attack()).ammoConsumed.spent).toBe(true);
    expect(weapon.system.ammo.current).toBe(0);
    expect(await attack()).toBeNull();
    expect(weapon.update).toHaveBeenCalledTimes(1);
  });

  it("protege grants de arma sobrenatural em _preCreate/_preUpdate contra adulteração de não-GM", async () => {
    stubFoundry();
    foundry.documents.Item = class {
      async _preCreate() {}
      async _preUpdate() {}
    };
    const { EchoesItem } = await import("../../module/documents/echoes-item.mjs");

    // Não-GM não pode criar arma sobrenatural já marcada como gmAuthorized: true
    const item = new EchoesItem();
    item.type = "weapon";
    item.system = {};
    item.updateSource = vi.fn();

    const blockedCreate = await item._preCreate(
      {
        type: "weapon",
        system: {
          category: "supernatural",
          damageFormula: "4d6",
          supernatural: { gmAuthorized: true, sourceType: "gm", manifestationId: "", attackInstanceId: "", presetKey: "" }
        }
      },
      {},
      { isGM: false }
    );
    expect(blockedCreate).toBe(false);

    // Não-GM não pode elevar ataque de arma sobrenatural autorizada ou transformar arma legada em sobrenatural
    const gmWeapon = new EchoesItem();
    gmWeapon.type = "weapon";
    gmWeapon._source = {
      system: {
        category: "supernatural",
        damageFormula: "2d6",
        flatDamageBonus: 3,
        lethality: 4,
        attackBonus: 0,
        range: "medium",
        damageType: "physical",
        attributeId: "spirit",
        skillId: "channeling",
        attackModes: [{ id: "std", label: "Padrão", damageTags: ["EC"] }],
        supernatural: { gmAuthorized: true, manifestationId: "", attackInstanceId: "", sourceType: "gm", presetKey: "" }
      }
    };
    gmWeapon.system = gmWeapon._source.system;
    expect(getAttackGrants("weapon", gmWeapon.system).length).toBeGreaterThan(0);

    const blockedUpdate = await gmWeapon._preUpdate(
      { system: { damageFormula: "6d6" } },
      {},
      { isGM: false }
    );
    expect(blockedUpdate).toBe(false);

    const legacyWpn = new EchoesItem();
    legacyWpn.type = "weapon";
    legacyWpn._source = { system: { category: "melee", attackModes: null } };
    legacyWpn.system = legacyWpn._source.system;
    expect(await legacyWpn._preUpdate({ system: { category: "supernatural" } }, {}, { isGM: false })).toBe(false);
  });
});

describe("B5 — Migrações idempotentes (buildV31ArsenalMigrationUpdate & aliases B6)", () => {
  it("atualiza armas oficiais v2.0 não modificadas com idempotência e preserva armas homebrew", () => {
    const oldKnuckles = {
      id: "w1",
      type: "weapon",
      _source: {
        system: {
          presetId: "brassKnuckles",
          category: "unarmed",
          damageFormula: "2d4",
          flatDamageBonus: 4,
          lethality: 3,
          range: "immediate",
          damageType: "physical",
          attackModes: null
        }
      },
      flags: { echoes: { catalogId: "echWpnKnuckle009" } }
    };

    const upd1 = buildV31ArsenalMigrationUpdate(oldKnuckles);
    expect(upd1).toMatchObject({
      "system.presetId": "brassKnuckles",
      "system.damageFormula": "1d6",
      "system.flatDamageBonus": 5,
      "system.lethality": 3,
      "flags.echoes.v31ArsenalMigrated": true
    });
    expect(upd1["system.attackModes"]).toHaveLength(1);

    // Segunda execução -> null
    const migrated = {
      ...oldKnuckles,
      flags: { echoes: { v31ArsenalMigrated: true } }
    };
    expect(buildV31ArsenalMigrationUpdate(migrated)).toBeNull();

    // Homebrew modificada -> nunca sobrescreve!
    const custom = {
      id: "w2",
      type: "weapon",
      _source: {
        system: {
          presetId: "brassKnuckles",
          category: "unarmed",
          damageFormula: "3d6",
          flatDamageBonus: 6,
          lethality: 5,
          range: "immediate",
          damageType: "physical"
        }
      },
      flags: {}
    };
    expect(buildV31ArsenalMigrationUpdate(custom)).toBeNull();

    // Alias legado magnumPistol -> revolver no buildV31AmmoMigrationUpdate
    const oldMagnum = {
      id: "w3",
      type: "weapon",
      system: { presetId: "magnumPistol", category: "firearm" },
      flags: {}
    };
    expect(buildV31AmmoMigrationUpdate(oldMagnum)).toMatchObject({
      "system.ammo.usesAmmo": true,
      "system.ammo.category": "heavy",
      "system.ammo.max": 3
    });
  });
});
