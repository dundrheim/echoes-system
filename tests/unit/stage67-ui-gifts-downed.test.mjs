import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildToggleDownedUpdate, toggleActorDowned } from "../../module/services/death-saves.mjs";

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

  it("Hotfix v2.0.2: alternância manual de Downed é restrita ao GM e não altera PV nem Death Saves", async () => {
    const activate = buildToggleDownedUpdate({ active: false });
    expect(Object.keys(activate)).toEqual(["system.downed"]);
    expect(activate["system.downed"]).toEqual({
      active: true,
      lethal: true,
      reason: "manual",
      cause: "manual",
      eventId: ""
    });

    const deactivate = buildToggleDownedUpdate({ active: true, lethal: true, reason: "manual" });
    expect(Object.keys(deactivate)).toEqual(["system.downed"]);
    expect(deactivate["system.downed"]).toEqual({
      active: false,
      lethal: false,
      reason: "",
      cause: "",
      eventId: ""
    });

    const updates = [];
    const mockActor = {
      system: { downed: { active: false } },
      async update(payload) {
        updates.push(payload);
        this.system.downed = payload["system.downed"];
      }
    };

    const prevGame = globalThis.game;
    try {
      globalThis.game = { user: { isGM: false } };
      expect(await toggleActorDowned(mockActor)).toBeNull();
      expect(updates).toHaveLength(0);

      globalThis.game = { user: { isGM: true } };
      const first = await toggleActorDowned(mockActor);
      expect(first.active).toBe(true);
      const second = await toggleActorDowned(mockActor);
      expect(second.active).toBe(false);
      expect(updates).toHaveLength(2);
      expect(updates.every((u) => !("system.hp" in u) && !("system.deathSaves" in u))).toBe(true);
    } finally {
      globalThis.game = prevGame;
    }

    const consTpl = read("templates/actor/parts/consequences.hbs");
    expect(consTpl).toContain('data-action="toggleDowned"');
    expect(consTpl).toContain('data-testid="toggle-downed-btn"');
  });
});
