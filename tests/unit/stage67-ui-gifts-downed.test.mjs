import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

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
});
