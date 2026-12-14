import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ptBr from "../../lang/pt-BR.json" with { type: "json" };
import {
  DAMAGE_TYPES_VISUAL,
  ELEMENT_ICONS,
  LUCIDE_SVG_PATHS,
  renderDamageIcon,
  renderElementIcon,
  renderLucideIcon
} from "../../module/ui/lucide-icons.mjs";
import {
  buildLrSubthresholdPills,
  deleteManualAffinity,
  prepareProtectionsTabData,
  saveManualAffinity
} from "../../module/ui/health.mjs";

const REPO_ROOT = path.resolve(process.cwd());

function getNestedValue(obj, dotted) {
  return dotted.split(".").reduce((acc, key) => (acc && typeof acc === "object" ? acc[key] : undefined), obj);
}

function installFoundryMocks({ isGM = true } = {}) {
  globalThis.game = {
    user: { isGM },
    i18n: {
      has: (key) => typeof getNestedValue(ptBr, key) === "string",
      localize: (key) => getNestedValue(ptBr, key) ?? key
    }
  };
  globalThis.foundry = {
    utils: {
      randomID: () => "rnd123"
    },
    applications: {
      api: {
        HandlebarsApplicationMixin: (base) => base,
        ApplicationV2: class {},
        DialogV2: { confirm: vi.fn(async () => true) }
      },
      sheets: { ActorSheetV2: class {} }
    },
    documents: { Actor: class { async _preUpdate() {} } }
  };
}

function makeActor({ affinities = [], items = [], limited = false } = {}) {
  const itemMap = new Map(items.map((i) => [i.id, i]));
  return {
    id: "actor-1",
    type: "character",
    limited,
    items: {
      get: (id) => itemMap.get(id),
      [Symbol.iterator]: () => itemMap.values()
    },
    system: {
      attributes: { physical: 3, reflexes: 3, intellect: 3, presence: 2, spirit: 3 },
      overrides: {},
      defensiveProfile: {
        unbreakableGuard: false,
        affinities
      }
    },
    update: vi.fn(async (data) => data)
  };
}

describe("v3.1 B3.1 — Sheet UX, Lucide local, Pílulas LR e Aba Proteções", () => {
  beforeEach(() => {
    installFoundryMocks({ isGM: true });
  });

  it("lucide-icons.mjs exporta 25 SVGs locais, 15 tipos de dano, 13 ícones de elemento, sem URLs externas e com escape seguro", () => {
    expect(Object.keys(LUCIDE_SVG_PATHS)).toHaveLength(25);
    expect(DAMAGE_TYPES_VISUAL).toHaveLength(15);
    expect(Object.keys(ELEMENT_ICONS)).toHaveLength(13);

    const svg = renderLucideIcon("shield-check", { size: 14, title: 'A"B<C>&' });
    expect(svg).toContain("<svg");
    expect(svg).toContain("A&quot;B&lt;C&gt;&amp;");
    expect(svg).not.toMatch(/https?:\/\//i);

    const dmg = renderDamageIcon("BA", { size: 12 });
    expect(dmg).toContain("echoes-dmg-icon");
    expect(dmg).toContain("#D7B57B");

    expect(renderElementIcon("lucidity", { size: 13 })).toContain("<svg");
    expect(renderLucideIcon("nonexistent")).toBe("");
  });

  it("buildLrSubthresholdPills respeita escopo Física/Mental, imunidade, extrema ×2 e itens ativos", () => {
    const armor = { id: "arm-1", type: "armor", name: "Colete MI13", system: { equipped: true } };
    const inactiveMan = { id: "man-off", type: "manifestation", name: "Selo", system: { active: false, giftId: "" } };
    const actor = makeActor({
      items: [armor, inactiveMan],
      affinities: [
        { id: "af-ba", name: "Colete MI13", kind: "protection", origin: "equipment", nature: "physical", value: 4, damageTags: ["BA"], sourceItemId: "arm-1" },
        { id: "af-ig", name: "Fraqueza Ígnea", kind: "extreme", origin: "natural", nature: "both", value: null, damageTags: ["IG"], sourceItemId: "" },
        { id: "af-ps", name: "Mente Blindada", kind: "immune", origin: "supernatural", nature: "mental", value: null, damageTags: ["PS"], sourceItemId: "" },
        { id: "af-off", name: "Inativa", kind: "protection", origin: "supernatural", nature: "physical", value: 5, damageTags: ["EL"], sourceItemId: "man-off" }
      ]
    });

    const pills = buildLrSubthresholdPills(actor);
    expect(pills.hasAny).toBe(true);

    // Física: BA (+4 => 11 + 4 = 15) e IG (extrema -4 => 11 - 4 = 7×2); PS é mental; EL está inativa
    expect(pills.physical.map((p) => [p.code, p.display])).toEqual([
      ["BA", "15"],
      ["IG", "7×2"]
    ]);
    // Mental: IG (7×2) e PS (Imune); BA é física
    expect(pills.mental.map((p) => [p.code, p.display])).toEqual([
      ["IG", "7×2"],
      ["PS", "Imune"]
    ]);

    expect(buildLrSubthresholdPills(makeActor({ limited: true })).hasAny).toBe(false);
  });

  it("prepareProtectionsTabData agrupa Proteções/Vulnerabilidades/Imunidades e identifica origens", () => {
    const armor = { id: "arm-1", type: "armor", name: "Colete", system: { equipped: true } };
    const actor = makeActor({
      items: [armor],
      affinities: [
        { id: "p1", name: "Colete", kind: "protection", origin: "equipment", nature: "physical", value: 3, damageTags: ["BA"], sourceItemId: "arm-1" },
        { id: "v1", name: "Sensível a Frio", kind: "vulnerable", origin: "natural", nature: "physical", value: null, damageTags: ["CR"], sourceItemId: "" },
        { id: "i1", name: "Imune a Tóxico", kind: "immune", origin: "supernatural", nature: "physical", value: null, damageTags: ["TO"], sourceItemId: "" }
      ]
    });

    const data = prepareProtectionsTabData(actor, { isGM: true, isEditable: true });
    expect(data.protections).toHaveLength(1);
    expect(data.protections[0].sourceType).toBe("equip");
    expect(data.protections[0].canOpenSource).toBe(true);
    expect(data.protections[0].canEditManual).toBe(false);

    expect(data.vulnerabilities).toHaveLength(1);
    expect(data.vulnerabilities[0].sourceType).toBe("manual");
    expect(data.vulnerabilities[0].canEditManual).toBe(true);

    expect(data.immunities).toHaveLength(1);
  });

  it("alterna equipamento e proteção manual autorizada na ficha do jogador e atualiza as pílulas de LR", async () => {
    installFoundryMocks({ isGM: false });
    const { EchoesCharacterSheet } = await import("../../module/sheets/character-sheet.mjs");
    const protection = { kind: "protection", nature: "physical", damageTags: ["BA"] };
    const makeArmor = (id, equipped, value) => {
      const system = { equipped, defensiveAffinities: [{ ...protection, id: "ward", value }] };
      return {
        id, type: "armor", isOwner: true, system,
        update: vi.fn(async (change) => { system.equipped = change["system.equipped"]; })
      };
    };
    const previousArmor = makeArmor("vest", true, 2);
    const nextArmor = makeArmor("coat", false, 4);
    const actor = makeActor({
      items: [previousArmor, nextArmor],
      affinities: [
        { ...protection, id: "manual-ward", damageTags: ["EL"], value: 3, playerToggle: true },
        { ...protection, id: "innate", damageTags: ["IG"], value: 2 }
      ]
    });
    actor.isOwner = true;
    actor.flags = { echoes: { disabledProtections: {} } };
    actor.update.mockImplementation(async (change) => {
      actor.flags.echoes.disabledProtections["manual-ward"] = change["flags.echoes.disabledProtections.manual-ward"];
    });
    actor.updateEmbeddedDocuments = vi.fn(async (_type, updates) => {
      for (const change of updates) actor.items.get(change._id).system.equipped = change["system.equipped"];
    });

    const sheet = Object.assign(new EchoesCharacterSheet(), { document: actor, isEditable: true });
    const toggle = (id, active) => EchoesCharacterSheet.DEFAULT_OPTIONS.actions.toggleProtection.call(sheet, null, {
      dataset: { affinityId: id }, getAttribute: () => String(active)
    });
    const pills = () => buildLrSubthresholdPills(actor).physical.map(({ code, display }) => [code, display]);
    const rows = () => prepareProtectionsTabData(actor, { isEditable: true }).protections;
    expect(rows().find(({ id }) => id === "eq:coat:ward")).toMatchObject({ active: false, canToggle: true });
    expect(pills()).toEqual([["BA", "13"], ["IG", "13"], ["EL", "14"]]);

    foundry.applications.api.DialogV2.confirm.mockResolvedValueOnce(false);
    await toggle("eq:coat:ward", false);
    expect(actor.updateEmbeddedDocuments).not.toHaveBeenCalled();
    await toggle("eq:coat:ward", false);
    expect(actor.updateEmbeddedDocuments).toHaveBeenCalledExactlyOnceWith("Item", [
      { _id: "vest", "system.equipped": false },
      { _id: "coat", "system.equipped": true }
    ]);
    expect(pills()).toEqual([["BA", "15"], ["IG", "13"], ["EL", "14"]]);
    await toggle("eq:coat:ward", true);
    expect(nextArmor.update).toHaveBeenCalledExactlyOnceWith({ "system.equipped": false });

    await toggle("innate", true);
    expect(actor.update).not.toHaveBeenCalled();
    await toggle("manual-ward", true);
    expect(actor.update).toHaveBeenLastCalledWith({ "flags.echoes.disabledProtections.manual-ward": true });
    expect(rows().find(({ id }) => id === "manual-ward")).toMatchObject({ active: false, canToggle: true });
    expect(pills()).toEqual([["IG", "13"]]);
    await toggle("manual-ward", false);
    expect(pills()).toEqual([["IG", "13"], ["EL", "14"]]);

    actor.limited = true;
    await toggle("manual-ward", true);
    expect(actor.update).toHaveBeenCalledTimes(2);
  });

  it("mostra a Manifestação passiva inativa e encaminha efeitos com custo, duração ou Dom inativo", () => {
    const gift = { id: "gift", type: "gift", system: { active: false } };
    const makeManifestation = (id, config) => ({
      id, type: "manifestation", isOwner: true,
      system: {
        active: false, activation: "passive", ...config,
        effectInstances: [{
          id: "ward", type: "amplifyProtectionCommon", config: { intensity: "minor", damageTags: ["BA"] }
        }]
      }
    });
    const actor = makeActor({ items: [
      gift,
      makeManifestation("passive", {}),
      makeManifestation("reaction", { activation: "reaction" }),
      makeManifestation("limited", { usesPerScene: 1 }),
      makeManifestation("sustained", { dimensions: { duration: "sustained" } }),
      makeManifestation("linked", { giftId: gift.id })
    ] });
    const rows = prepareProtectionsTabData(actor, { isEditable: true }).protections;
    expect(rows.map(({ sourceId, canToggle }) => [sourceId, canToggle])).toEqual([
      ["passive", true], ["reaction", false], ["limited", false], ["sustained", false], ["linked", false]
    ]);
    expect(rows.at(-1).toggleBlockedReason).toBe("ECHOES.PhaseE.errors.parentGiftInactive");
    expect(prepareProtectionsTabData(actor).protections).toHaveLength(0);
  });

  it("projeta armadura legada de NPC e omite a proteção vinculada após remover o item", () => {
    const legacy = { id: "legacy", name: "Colete legado", type: "armor", isOwner: true, system: { equipped: false } };
    const linked = { id: "linked", name: "Máscara", kind: "protection", value: 3, damageTags: ["PS"], sourceItemId: "removed" };
    const manual = { id: "innate", name: "Carapaça", kind: "protection", value: 4, damageTags: ["BA"] };
    const actor = Object.assign(makeActor({ items: [legacy], affinities: [linked, manual] }), { type: "npc" });
    const rows = () => prepareProtectionsTabData(actor, { isGM: true, isEditable: true }).protections;
    expect(rows()).toMatchObject([
      { id: "innate", active: true, canToggle: true },
      { id: "armor:legacy", active: false, canToggle: true }
    ]);
    actor.flags = { echoes: { disabledProtections: { innate: true } } };
    legacy.system.equipped = true;
    expect(rows()).toMatchObject([
      { id: "innate", active: false },
      { id: "armor:legacy", active: true }
    ]);
  });

  it("protege o estado manual no documento contra afinidades não autorizadas e usuários sem posse", async () => {
    const { EchoesActor } = await import("../../module/documents/echoes-actor.mjs");
    const actor = Object.assign(new EchoesActor(), makeActor({ affinities: [
      { id: "manual-ward", kind: "protection", damageTags: ["BA"], value: 2, playerToggle: true },
      { id: "innate", kind: "protection", damageTags: ["IG"], value: 2 },
      { id: "immune", kind: "immune", damageTags: ["EL"] }
    ] }));
    actor._source = { system: actor.system };
    actor.testUserPermission = (user, level) => user.id === "owner" && level === "OWNER";
    const change = (id) => ({ flags: { echoes: { disabledProtections: { [id]: true } } } });
    expect(await actor._preUpdate(change("manual-ward"), {}, { id: "owner" })).toBeUndefined();
    expect(await actor._preUpdate(change("manual-ward"), {}, { id: "observer" })).toBe(false);
    expect(await actor._preUpdate(change("innate"), {}, { id: "owner" })).toBe(false);
    expect(await actor._preUpdate(change("immune"), {}, { id: "owner" })).toBe(false);
  });

  it("saveManualAffinity e deleteManualAffinity aplicam fail-closed para não-GM e validam DefensiveProfile", async () => {
    const actor = makeActor();
    installFoundryMocks({ isGM: false });
    expect(await saveManualAffinity(actor, { name: "Teste", kind: "protection", value: 2, nature: "physical", origin: "natural", damageTags: ["BA"] })).toBeNull();
    expect(actor.update).not.toHaveBeenCalled();

    installFoundryMocks({ isGM: true });
    await saveManualAffinity(actor, {
      name: "Pele Férrea", kind: "protection", value: 3, nature: "physical", origin: "natural",
      damageTags: ["CT"], playerToggle: true
    });
    expect(actor.update).toHaveBeenCalledWith({
      "system.defensiveProfile.affinities": [
        expect.objectContaining({
          id: "manual-rnd123", name: "Pele Férrea", kind: "protection", value: 3,
          damageTags: ["CT"], sourceItemId: "", playerToggle: true
        })
      ]
    });

    const withExisting = makeActor({
      affinities: [
        { id: "m1", name: "Manual", kind: "vulnerable", origin: "natural", nature: "both", value: null, damageTags: ["IG"], requiresProperties: [], exceptProperties: [], wholeAttack: false, sourceItemId: "" },
        { id: "item1", name: "Item", kind: "protection", origin: "equipment", nature: "physical", value: 2, damageTags: ["BA"], requiresProperties: [], exceptProperties: [], wholeAttack: false, sourceItemId: "arm-1" }
      ]
    });
    // Não pode deletar afinidade vinda de item
    expect(await deleteManualAffinity(withExisting, "item1")).toBeNull();
    // Pode deletar afinidade manual
    await deleteManualAffinity(withExisting, "m1");
    expect(withExisting.update).toHaveBeenCalledWith({
      "system.defensiveProfile.affinities": [expect.objectContaining({ id: "item1" })]
    });
  });

  it("contratos de templates e CharacterSheet preservam 5 abas, LIMITED, grid v3.1, Sequelas na Bio e NPC intacto", () => {
    const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
    const sheetSrc = read("module/sheets/character-sheet.mjs");
    const headerHbs = read("templates/actor/parts/character-header.hbs");
    const consHbs = read("templates/actor/parts/consequences.hbs");
    const statsHbs = read("templates/actor/parts/character-stats.hbs");
    const bioHbs = read("templates/actor/parts/character-bio.hbs");
    const protHbs = read("templates/actor/parts/character-protections.hbs");
    const invHbs = read("templates/actor/parts/character-inventory.hbs");
    const npcHbs = read("templates/actor/npc.hbs");

    // 5 abas e LIMITED restrito a bio
    expect(sheetSrc).toContain('id: "protections"');
    expect(sheetSrc).toContain("this.document.limited");
    expect(sheetSrc).toContain("bio: parts.bio");

    // Header: popover Tática com Vantagem Tática + acesso ao Painel Tático
    expect(headerHbs).toContain('data-action="toggleTacticalPopover"');
    expect(headerHbs).toContain('data-testid="pc-tactical-advantage-card"');
    expect(headerHbs).toContain('data-action="openTactical"');

    // Consequences: grid 12 cols no PC, pílulas LR, Passivas horizontais, Guarda/Status/Death Save, sem Sequelas no ramo PC
    const npcMarker = "<!-- Vitalidade e Lucidez (NPC) -->";
    const splitIdx = consHbs.indexOf(npcMarker);
    expect(splitIdx).toBeGreaterThan(0);
    const pcBranch = consHbs.slice(0, splitIdx);
    const npcBranch = consHbs.slice(splitIdx);
    expect(pcBranch).toContain("echoes-v31-grid");
    expect(pcBranch).toContain("echoes-profile-pills");
    expect(pcBranch).toContain("echoes-passive-strip");
    expect(pcBranch).toContain('data-testid="guard-status-toggle"');
    expect(pcBranch).not.toContain('data-testid="sequelas-section"');
    expect(npcBranch).toContain('data-testid="sequelas-section"');

    // Stats sem Passivas, sem Tática e sem health.hbs
    expect(statsHbs).not.toContain("pc-passive-competencies");
    expect(statsHbs).not.toContain("pc-tactical-advantage-card");
    expect(statsHbs).not.toContain("parts/health.hbs");

    // Bio com Sequelas Ativas fora de LIMITED
    expect(bioHbs).toContain('data-testid="sequelas-section"');

    // Aba Proteções com 3 grupos
    expect(protHbs).toContain('data-testid="pc-protections-group"');
    expect(protHbs).toContain('data-testid="pc-vulnerabilities-group"');
    expect(protHbs).toContain('data-testid="pc-immunities-group"');

    // Inventário com chips de dano nas armas
    expect(invHbs).toContain("echoes-dmg-chip");

    // NPC v3.1 removeu aba Saúde, health.hbs e mapa corporal humanoide
    expect(npcHbs).not.toContain("parts/health.hbs");
    expect(npcHbs).not.toContain("system.npc.humanoid");
    expect(npcHbs).toContain('data-testid="npc-panel-gifts"');
  });
});
