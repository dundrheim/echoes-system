import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  ACTOR_STATUS_IDS,
  applyDeathSaveOutcome,
  buildActorStatusUpdate,
  buildToggleDownedUpdate,
  resolveActorStatus,
  setActorStatus
} from "../../module/services/death-saves.mjs";
import { applyV2DamagePlan } from "../../module/services/consequences.mjs";

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf-8");

describe("Etapas 6 e 7 — Dom x Manifestação, Dimensões e Downed sem '(letal)'", () => {
  it("Etapa 6.1–6.2: Dom remove inputs visíveis de Ativação/Alcance/Duração, preservando schema legado e mantendo-os em Manifestação", () => {
    const giftItemTpl = read("templates/item/gift.hbs");
    const giftsTabTpl = read("templates/actor/parts/character-gifts.hbs");
    const giftModel = read("module/data/item-gift.mjs");
    const manTpl = read("templates/item/manifestation.hbs");

    for (const forbidden of ["system.activation", "system.range", "system.duration"]) {
      expect(giftItemTpl).not.toContain(forbidden);
      expect(giftsTabTpl).not.toContain(forbidden);
    }

    // Outros campos narrativos do Dom permanecem visíveis
    for (const kept of ["system.origin", "system.degree", "system.concept", "system.domain", "system.limitations", "system.price"]) {
      expect(giftItemTpl).toContain(kept);
      expect(giftsTabTpl).toContain(kept);
    }

    // DataModel legado preserva os 3 campos sem perda de dados
    expect(giftModel).toContain("activation:");
    expect(giftModel).toContain("range:");
    expect(giftModel).toContain("duration:");

    // Manifestação mantém as 6 dimensões (Intensidade removida das dimensões em v2.0.1)
    for (const dim of ["range", "area", "duration", "control", "activation", "versatility"]) {
      expect(manTpl).toContain(`system.dimensions.${dim}`);
    }
    expect(manTpl).not.toContain("system.dimensions.intensity");
  });

  it("Etapa 6.3: remove '(7 parâmetros independentes)' do título de Dimensões mantendo os 7 campos", () => {
    const ptBr = JSON.parse(read("lang/pt-BR.json"));
    const title = ptBr.ECHOES.Dimensions.sectionTitle;
    expect(title).toBe("Dimensões da Manifestação");
    expect(title.toLowerCase()).not.toContain("7 parâmetros");
  });

  it("Etapa 7: remove '(letal)' da sinalização visual Downed preservando downed.lethal internamente", () => {
    const consTpl = read("templates/actor/parts/consequences.hbs");
    const dsTpl = read("templates/dialogs/death-save-panel.hbs");
    const cardTpl = read("templates/chat/consequence-card.hbs");
    const commonFields = read("module/data/common-fields.mjs");
    const ptBr = JSON.parse(read("lang/pt-BR.json"));

    expect(consTpl).not.toContain("ECHOES.Header.lethal");
    expect(dsTpl).not.toContain("ECHOES.Header.lethal");
    expect(cardTpl).not.toContain("ECHOES.Header.lethal");
    expect(ptBr.ECHOES.PhaseD.markDownedLethalBtn.toLowerCase()).not.toContain("(letal)");

    // Estado interno preservado intacto!
    expect(commonFields).toContain("lethal: new fields.BooleanField");
  });

  it("Hotfix v2.0.3: gerencia Status (Ativo / Incapacitado / Morto), automações, proteção de Morto e restrição GM", async () => {
    expect(ACTOR_STATUS_IDS).toEqual(["active", "incapacitated", "dead"]);

    // 1. Fonte única de verdade (precedência dead > incapacitated > active; compatível com downed legado)
    expect(resolveActorStatus({ downed: { active: false }, deathSaves: { dead: false, stabilized: false } })).toBe("active");
    expect(resolveActorStatus({ downed: { active: true }, deathSaves: { dead: false, stabilized: false } })).toBe("incapacitated");
    expect(resolveActorStatus({ downed: { active: false }, deathSaves: { dead: false, stabilized: true } })).toBe("incapacitated");
    expect(resolveActorStatus({ downed: { active: true }, deathSaves: { dead: false, stabilized: true } })).toBe("incapacitated");
    expect(resolveActorStatus({ downed: { active: false }, deathSaves: { dead: true, stabilized: false } })).toBe("dead");
    expect(resolveActorStatus({ downed: { active: true }, deathSaves: { dead: true, stabilized: false } })).toBe("dead");

    // 2. Automação: Debilitante -> Incapacitado independentemente dos PV restantes
    const debPlan = applyV2DamagePlan({
      tier: "debilitating",
      damage: 22,
      lr: 11,
      hp: { base: 5, value: 5, max: 5 },
      guard: { high: true },
      downed: { active: false, lethal: false, reason: "" },
      sequelas: [],
      criticalInjuriesPending: []
    });
    expect(debPlan.triggeredDowned).toBe(true);
    expect(resolveActorStatus({ downed: debPlan.downed, deathSaves: { dead: false, stabilized: false } })).toBe("incapacitated");

    // 3. Automação: 3 falhas Death Save -> Morto; estabilizar -> permanece Incapacitado
    const fatalSave = applyDeathSaveOutcome({ successes: 0, failures: 2, stabilized: false, dead: false }, 5);
    expect(resolveActorStatus({ downed: { active: true }, deathSaves: fatalSave.next })).toBe("dead");
    const stabilizedSave = applyDeathSaveOutcome({ successes: 2, failures: 1, stabilized: false, dead: false }, 15);
    expect(stabilizedSave.next.stabilized).toBe(true);
    expect(resolveActorStatus({ downed: { active: true }, deathSaves: stabilizedSave.next })).toBe("incapacitated");

    // 4. Controle manual restrito ao GM (inclusive reviver de Morto) sem alterar PV
    const updates = [];
    const mockActor = {
      system: {
        hp: { value: 4, max: 6 },
        downed: { active: false, lethal: false, reason: "", cause: "", eventId: "" },
        deathSaves: { successes: 0, failures: 0, stabilized: false, dead: false }
      },
      async update(payload, options) {
        updates.push({ payload, options });
        if ("system.downed" in payload) this.system.downed = payload["system.downed"];
        if ("system.deathSaves.dead" in payload) this.system.deathSaves.dead = payload["system.deathSaves.dead"];
        if ("system.deathSaves.stabilized" in payload) this.system.deathSaves.stabilized = payload["system.deathSaves.stabilized"];
      }
    };

    const prevGame = globalThis.game;
    try {
      globalThis.game = { user: { isGM: false } };
      expect(await setActorStatus(mockActor, "incapacitated")).toBeNull();
      expect(updates).toHaveLength(0);

      globalThis.game = { user: { isGM: true } };
      expect(await setActorStatus(mockActor, "incapacitated")).toBe("incapacitated");
      expect(resolveActorStatus(mockActor.system)).toBe("incapacitated");

      expect(await setActorStatus(mockActor, "dead")).toBe("dead");
      expect(resolveActorStatus(mockActor.system)).toBe("dead");

      // GM tem autoridade manual para tirar de Morto -> Ativo
      expect(await setActorStatus(mockActor, "active")).toBe("active");
      expect(resolveActorStatus(mockActor.system)).toBe("active");
      expect(updates.every((u) => !("system.hp" in u.payload) && !("system.hp.value" in u.payload))).toBe(true);
      expect(updates.every((u) => u.options?.echoesManualStatusChange === true)).toBe(true);
    } finally {
      globalThis.game = prevGame;
    }

    // 5. Compatibilidade: buildActorStatusUpdate rejeita status inválido; buildToggleDownedUpdate preservado
    expect(() => buildActorStatusUpdate("unknown")).toThrow(RangeError);
    expect(buildToggleDownedUpdate({ active: false })["system.downed"].active).toBe(true);

    // 6. EchoesActor._preUpdate: 0 PV -> Incapacitado; Morto imune a dano/cura/PV, mas GM manual altera
    const prevFoundry = globalThis.foundry;
    try {
      globalThis.foundry = {
        documents: {
          Actor: class {
            async _preUpdate() { return true; }
          }
        }
      };
      const { EchoesActor } = await import("../../module/documents/echoes-actor.mjs");

      const living = Object.create(EchoesActor.prototype);
      living.type = "character";
      living.name = "Agente";
      living.isToken = false;
      living._source = {
        system: {
          attributes: { physical: 2, spirit: 1 },
          hp: { value: 2, base: 5, modifier: 0 },
          downed: { active: false, lethal: false, reason: "" },
          deathSaves: { dead: false, stabilized: false }
        }
      };
      living.system = { ...living._source.system, derived: { hp: { giftBonus: 0 } } };

      const toZero = { system: { hp: { value: 0 } } };
      await living._preUpdate(toZero, {}, { isGM: false });
      expect(toZero.system.downed?.active).toBe(true);
      expect(toZero.system.downed?.cause).toBe("hpZero");

      const deadActor = Object.create(EchoesActor.prototype);
      deadActor.type = "character";
      deadActor.name = "Caído";
      deadActor.isToken = false;
      deadActor._source = {
        system: {
          attributes: { physical: 2, spirit: 1 },
          hp: { value: 0, base: 5, modifier: 0 },
          downed: { active: true, lethal: true, reason: "dead" },
          deathSaves: { dead: true, stabilized: false }
        }
      };
      deadActor.system = { ...deadActor._source.system, derived: { hp: { giftBonus: 0 } } };

      const healDead = { system: { hp: { value: 5 }, downed: { active: false }, deathSaves: { dead: false } } };
      await deadActor._preUpdate(healDead, {}, { isGM: false });
      expect(healDead.system.deathSaves.dead).toBe(true);
      expect(healDead.system.downed.active).toBe(true);

      const gmRevive = { system: { downed: { active: false }, deathSaves: { dead: false } } };
      await deadActor._preUpdate(gmRevive, { echoesManualStatusChange: true }, { isGM: true });
      expect(gmRevive.system.deathSaves.dead).toBe(false);
      expect(gmRevive.system.downed.active).toBe(false);
    } finally {
      globalThis.foundry = prevFoundry;
    }

    // 7. Template & pt-BR: botão de Status acima de Death Save e ausência de "Downed" visível
    const consTpl = read("templates/actor/parts/consequences.hbs");
    expect(consTpl).toContain('data-testid="actor-status-btn"');
    expect(consTpl).toContain('data-action="setActorStatus"');
    expect(consTpl.indexOf('data-testid="actor-status-btn"')).toBeLessThan(consTpl.indexOf('data-testid="open-death-save"'));

    const ptBr = JSON.parse(read("lang/pt-BR.json"));
    expect(ptBr.ECHOES.Status.active).toBe("Ativo");
    expect(ptBr.ECHOES.Status.incapacitated).toBe("Incapacitado");
    expect(ptBr.ECHOES.Status.dead).toBe("Morto");
    expect(ptBr.ECHOES.Header.downed).toBe("Incapacitado");
  });
});
