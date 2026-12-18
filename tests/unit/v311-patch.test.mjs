import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import ptBr from "../../lang/pt-BR.json" with { type: "json" };
import { COMMON_DAMAGE_TAG_CODES, DAMAGE_TAG_CODES, EXOTIC_DAMAGE_TAG_CODES } from "../../module/constants.mjs";
import { collectDefensiveAffinities } from "../../module/services/affinities.mjs";
import { planWeaponReload, setWeaponAmmoCurrent } from "../../module/services/ammunition.mjs";
import { archiveChatRolls } from "../../module/services/chat.mjs";
import { collectLateTargetPickerOptions, renderAttackCardContent } from "../../module/services/combat.mjs";
import { rollManualCollapseTest } from "../../module/services/mental-health.mjs";
import { prepareProtectionsTabData, toggleProtection } from "../../module/ui/health.mjs";
import { describeDamageTags } from "../../module/ui/lucide-icons.mjs";

function getNestedValue(obj, dotted) {
  return dotted.split(".").reduce((acc, key) => (acc && typeof acc === "object" ? acc[key] : undefined), obj);
}

function stubFoundry({ isGM = true } = {}) {
  const renderTemplate = vi.fn(async (_tpl, ctx) => ctx);
  const createChat = vi.fn(async (data) => data);
  vi.stubGlobal("game", {
    user: { id: isGM ? "gm-1" : "player-1", isGM },
    users: { activeGM: { id: "gm-1", isGM: true } },
    settings: { get: () => "public" },
    i18n: {
      has: (key) => typeof getNestedValue(ptBr, key) === "string",
      localize: (key) => getNestedValue(ptBr, key) ?? key
    }
  });
  vi.stubGlobal("foundry", {
    utils: { escapeHTML: (v) => v, deepClone: structuredClone, randomID: () => "rnd-1" },
    dice: { Roll: class { constructor(f) { this.formula = f; } async evaluate() { this.total = 10; return this; } } },
    applications: { handlebars: { renderTemplate } },
    documents: {
      ChatMessage: class {
        applyMode(mode) { this.whisper = mode === "gm" ? ["gm-1"] : []; }
        static getSpeaker() { return {}; }
        static create(data) { return createChat(data); }
      }
    }
  });
  return { renderTemplate, createChat };
}

afterEach(() => vi.unstubAllGlobals());

describe("Echoes Patch v3.1.1", () => {
  it("Fase 1 (Virtudes): GM ativa Virtude manualmente limpando Aflição e preservando Lucidez; bloqueia não-GM e Virtude já ativa", async () => {
    const { createChat } = stubFoundry({ isGM: true });
    const mentalHealth = { affliction: 2, virtue: false, collapsed: false, processedEvents: [] };
    const actor = {
      uuid: "Actor.pc-1",
      name: "Agente",
      type: "character",
      system: { lucidity: { value: 4, max: 6 }, mentalHealth },
      update: vi.fn(async (upd) => {
        if (upd["system.mentalHealth"]) actor.system.mentalHealth = upd["system.mentalHealth"];
      })
    };

    const first = await rollManualCollapseTest(actor, { mode: "virtue" });
    expect(first).toMatchObject({ applied: true, outcome: "virtue" });
    expect(actor.system.mentalHealth.virtue).toBe(true);
    expect(actor.system.mentalHealth.affliction).toBeNull();
    expect(actor.system.lucidity.value).toBe(4);
    expect(createChat).toHaveBeenCalledTimes(1);

    const duplicate = await rollManualCollapseTest(actor, { mode: "virtue" });
    expect(duplicate).toMatchObject({ applied: false, reason: "virtueAlreadyActive" });

    stubFoundry({ isGM: false });
    const denied = await rollManualCollapseTest(actor, { mode: "virtue" });
    expect(denied).toMatchObject({ applied: false, reason: "gmOnly" });
  });

  it("Fase 1 (Forçar o Limite): archiveChatRolls preserva histórico de todas as rolagens anteriores", () => {
    const msg = {
      rolls: [{ formula: "2d10 + 5", total: 12, dice: [{ results: [{ result: 3 }, { result: 4 }] }] }],
      flags: { echoes: { rollHistory: [[{ formula: "2d10 + 5", total: 9, faces: [2, 2] }]] } }
    };
    const nextHistory = archiveChatRolls(msg);
    expect(nextHistory).toHaveLength(2);
    expect(nextHistory[0]).toEqual([{ formula: "2d10 + 5", total: 9, faces: [2, 2] }]);
    expect(nextHistory[1]).toEqual([{ formula: "2d10 + 5", total: 12, faces: [3, 4] }]);
  });

  it("Fase 2 (Munições): permite recarregar com carga > 0 preservando custos e GM ajusta carga dentro de [0, effectiveMax]", async () => {
    stubFoundry({ isGM: true });
    const weapon = {
      id: "w-1",
      type: "weapon",
      name: "Carabina",
      system: { ammo: { usesAmmo: true, category: "light", max: 5, current: 2 } },
      update: vi.fn(async (upd) => {
        if ("system.ammo.current" in upd) weapon.system.ammo.current = upd["system.ammo.current"];
      })
    };
    const ammoItem = {
      id: "a-1",
      type: "gear",
      name: "Cartuchos Leves",
      system: { quantity: 2, ammo: { isAmmo: true, category: "light" } }
    };

    const plan = planWeaponReload({ weapon, ammoItem, combatResources: { mainActionUsed: false }, inCombat: true });
    expect(plan.allowed).toBe(true);
    expect(plan.discardedCharges).toBe(2);
    expect(plan.weaponUpdate["system.ammo.current"]).toBe(5);
    expect(plan.ammoItemUpdate.nextQuantity).toBe(1);
    expect(plan.nextCombatResources.mainActionUsed).toBe(true);

    const blocked = planWeaponReload({ weapon, ammoItem, combatResources: { mainActionUsed: true }, inCombat: true });
    expect(blocked).toMatchObject({ allowed: false, reason: "actionUnavailable" });

    weapon.actor = { id: "pc-1", items: { get: () => weapon, [Symbol.iterator]: () => [weapon].values() } };
    await setWeaponAmmoCurrent(weapon, 9);
    expect(weapon.system.ammo.current).toBe(5);
    await setWeaponAmmoCurrent(weapon, -3);
    expect(weapon.system.ammo.current).toBe(0);

    stubFoundry({ isGM: false });
    const nonGm = await setWeaponAmmoCurrent(weapon, 3);
    expect(nonGm).toBeNull();
  });

  it("Fase 3 (Armaduras e Proteções): projeta armaduras sem duplicar, exclui inativas do cálculo e inclui bônus de LR legado", () => {
    stubFoundry({ isGM: true });
    const armorAff = {
      id: "armor-1",
      name: "Colete Balístico",
      type: "armor",
      system: {
        equipped: false,
        isPhysicalArmor: true,
        defensiveAffinities: [{ id: "plate", name: "Placas", kind: "protection", origin: "equipment", nature: "physical", damageTags: ["BA"], value: 3 }]
      }
    };
    const armorLegacy = {
      id: "armor-2",
      name: "Jaqueta Reforçada",
      type: "armor",
      system: { equipped: true, isPhysicalArmor: false, physicalThresholdBonus: 2, mentalThresholdBonus: 0 }
    };
    const itemsMap = new Map([[armorAff.id, armorAff], [armorLegacy.id, armorLegacy]]);
    const actor = {
      id: "pc-1",
      type: "character",
      limited: false,
      flags: { echoes: { disabledProtections: { innate: true } } },
      items: { get: (id) => itemsMap.get(id), [Symbol.iterator]: () => itemsMap.values(), values: () => itemsMap.values() },
      system: {
        attributes: { physical: 3, reflexes: 3, intellect: 3, presence: 2, spirit: 3 },
        overrides: {},
        defensiveProfile: {
          unbreakableGuard: false,
          affinities: [{ id: "innate", name: "Pele de Jade", kind: "protection", origin: "natural", nature: "physical", damageTags: ["CO"], value: 2 }]
        }
      }
    };

    const tab = prepareProtectionsTabData(actor, { isGM: true, isEditable: true });
    expect(tab.protections.map((p) => p.id)).toEqual(["innate", "eq:armor-1:plate", "armor:armor-2"]);
    expect(tab.protections.find((p) => p.id === "armor:armor-2")?.intensityLabel).toBe("+2 LR");
    expect(collectDefensiveAffinities(actor)).toEqual([]);

    armorAff.system.equipped = true;
    const active = collectDefensiveAffinities(actor);
    expect(active.map((a) => a.id)).toEqual(["eq:armor-1:plate"]);

    itemsMap.delete(armorAff.id);
    const afterRemoval = prepareProtectionsTabData(actor, { isGM: true, isEditable: true });
    expect(afterRemoval.protections.map((p) => p.id)).toEqual(["innate", "armor:armor-2"]);
    expect(collectDefensiveAffinities(actor)).toEqual([]);
  });

  it("Fase 4 (Editores): separa 4 afinidades comuns e 11 exóticas com ícones e rótulos oficiais", () => {
    expect(COMMON_DAMAGE_TAG_CODES).toHaveLength(4);
    expect(EXOTIC_DAMAGE_TAG_CODES).toHaveLength(11);
    const combined = [...COMMON_DAMAGE_TAG_CODES, ...EXOTIC_DAMAGE_TAG_CODES];
    expect(new Set(combined).size).toBe(15);
    expect(new Set(combined)).toEqual(new Set(DAMAGE_TAG_CODES));

    const described = describeDamageTags(DAMAGE_TAG_CODES);
    expect(described).toHaveLength(15);
    for (const tag of described) {
      expect(tag.icon).toBeTruthy();
      expect(tag.color).toMatch(/^#/);
      expect(tag.labelKey).toBe(`ECHOES.AttackModes.tags.${tag.code}`);
    }
  });

  it("Fase 5 (Cards de dano): exibe ícones da munição carregada mesmo quando attackMode.damageTags está vazio", async () => {
    const { renderTemplate } = stubFoundry({ isGM: true });
    const ctx = await renderAttackCardContent({
      damageType: "physical",
      damageState: "pending",
      attackMode: { label: "Padrão", damageTags: [] },
      loadedAmmo: { name: "Incendiária", damageTags: ["IG"] },
      hitInfo: { hasTarget: false, hit: null }
    });
    expect(renderTemplate).toHaveBeenCalledTimes(1);
    expect(ctx.damageAffinities.map((t) => t.code)).toEqual(["IG"]);
  });

  it("Follow-up v3.1.1: weapon.hbs usa pílulas de propriedades, armor.hbs remove seletores legados e aba Proteções alterna Imunidade/Vulnerabilidade", async () => {
    const read = (rel) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    const weaponHbs = read("templates/item/weapon.hbs");
    expect(weaponHbs).toContain('name="standardAttackProperties"');
    expect(weaponHbs).not.toContain("<select multiple");

    const armorHbs = read("templates/item/armor.hbs");
    expect(armorHbs).not.toContain("armor-preset-section");
    expect(armorHbs).not.toContain("coverageChoice");
    expect(armorHbs).not.toContain("ThresholdBonus");
    expect(armorHbs).toContain("armor-defensive-affinities");
    for (const field of ["equipped", "isPhysicalArmor", "unbreakableGuard"]) {
      expect(armorHbs).toContain(`name="system.${field}"`);
    }

    stubFoundry({ isGM: true });
    vi.stubGlobal("foundry", {
      ...globalThis.foundry,
      applications: {
        ...globalThis.foundry.applications,
        api: { HandlebarsApplicationMixin: (b) => b, ApplicationV2: class {}, DialogV2: { confirm: vi.fn() } },
        sheets: { ActorSheetV2: class {} }
      },
      documents: { ...globalThis.foundry.documents, Actor: class { async _preUpdate() {} } }
    });

    const actor = {
      id: "pc-2",
      type: "character",
      limited: false,
      isOwner: true,
      flags: { echoes: { disabledProtections: {} } },
      items: new Map(),
      system: {
        attributes: { physical: 3, reflexes: 3, intellect: 3, presence: 2, spirit: 3 },
        overrides: {},
        defensiveProfile: {
          unbreakableGuard: false,
          affinities: [
            { id: "vuln-1", name: "Fraqueza Ígnea", kind: "vulnerable", origin: "natural", nature: "physical", damageTags: ["IG"] },
            { id: "imm-1", name: "Imune Elétrico", kind: "immune", origin: "natural", nature: "physical", damageTags: ["EL"] }
          ]
        }
      },
      update: vi.fn(async (upd) => {
        for (const [k, v] of Object.entries(upd)) {
          if (k.startsWith("flags.echoes.disabledProtections.")) {
            actor.flags.echoes.disabledProtections[k.split(".").at(-1)] = v;
          }
        }
      })
    };

    const tab = prepareProtectionsTabData(actor, { isGM: true, isEditable: true });
    expect(tab.vulnerabilities[0]).toMatchObject({ id: "vuln-1", canToggle: true, toggleActive: true });
    expect(tab.immunities[0]).toMatchObject({ id: "imm-1", canToggle: true, toggleActive: true });

    const btn = (id, active) => ({
      disabled: false,
      dataset: { affinityId: id },
      getAttribute: () => (active ? "true" : "false")
    });
    await toggleProtection.call({ document: actor, isEditable: true }, null, btn("vuln-1", true));
    await toggleProtection.call({ document: actor, isEditable: true }, null, btn("imm-1", true));
    expect(collectDefensiveAffinities(actor)).toEqual([]);

    const { EchoesActor } = await import("../../module/documents/echoes-actor.mjs");
    const doc = Object.assign(new EchoesActor(), actor);
    doc._source = { system: actor.system };
    doc.testUserPermission = (u, lvl) => u.id === "owner" && lvl === "OWNER";
    const payload = (id) => ({ flags: { echoes: { disabledProtections: { [id]: true } } } });
    expect(await doc._preUpdate(payload("imm-1"), {}, { id: "gm", isGM: true })).toBeUndefined();
    expect(await doc._preUpdate(payload("vuln-1"), {}, { id: "gm", isGM: true })).toBeUndefined();
    expect(await doc._preUpdate(payload("imm-1"), {}, { id: "owner", isGM: false })).toBe(false);
    expect(await doc._preUpdate(payload("vuln-1"), {}, { id: "owner", isGM: false })).toBe(false);
  });

  it("Alvo tardio (não-GM): exibe apenas tokens visíveis da cena ou atores com permissão >= LIMITED; GM vê todos", () => {
    const gmUser = { id: "gm-1", isGM: true };
    const playerUser = { id: "player-1", isGM: false };
    const makeActor = (id, name, perm = false) => ({ id, name, testUserPermission: () => perm });

    const sceneVisible = { id: "t1", name: "Guarda Visível", visible: true, document: { id: "t1", hidden: false }, actor: makeActor("a1", "Guarda Visível", false) };
    const sceneHidden = { id: "t2", name: "Oculto GM", visible: true, document: { id: "t2", hidden: true }, actor: makeActor("a2", "Oculto GM", false) };
    const sceneInvisible = { id: "t3", name: "Fora de Visão", visible: false, document: { id: "t3", hidden: false }, actor: makeActor("a3", "Fora de Visão", false) };
    const worldLimited = makeActor("a4", "Aliado Limited", true);
    const worldSecret = makeActor("a5", "NPC Secreto", false);

    const playerRes = collectLateTargetPickerOptions({
      user: playerUser,
      targets: [sceneVisible],
      placeables: [sceneVisible, sceneHidden, sceneInvisible],
      actors: [sceneVisible.actor, worldLimited, worldSecret],
      targetedTagLabel: "Alvo"
    });
    expect(playerRes.options.map((o) => o.key)).toEqual(["tok:t1", "act:a4"]);
    expect(playerRes.options[0].label).toBe("Guarda Visível [Alvo]");

    const gmRes = collectLateTargetPickerOptions({
      user: gmUser,
      targets: [],
      placeables: [sceneVisible, sceneHidden, sceneInvisible],
      actors: [sceneVisible.actor, worldLimited, worldSecret]
    });
    expect(gmRes.options.map((o) => o.key)).toEqual(["tok:t1", "tok:t2", "tok:t3", "act:a4", "act:a5"]);
  });
});
