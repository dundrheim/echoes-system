import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  dismissHeadlessWarnings,
  createTestActor,
  openActorSheet,
  closeAllWindows,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

const SCREENSHOT_DIR = path.resolve(process.cwd(), "tests/e2e/screenshots");

test.describe("Echoes v14 — Verificações Visuais e Screenshots de Referência", () => {
  test("valida tema preto/grafite/vermelho, 4 abas PC, ficha NPC compacta e captura referências", async ({ page }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const pc = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente Visual`,
        type: "character",
        system: {
          bio: { alias: "Sombra", division: "MI13", rank: "Agente de Campo", affiliation: "MI13" },
          attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
          skills: { ranged: 3, perception: 3, investigation: 2 }
        }
      });
      createdActorIds.push(pc.id);

      const npc = await createTestActor(page, {
        name: `${E2E_PREFIX} Espectro Visual`,
        type: "npc",
        system: {
          npc: { category: "relevant", resistance: "moderate", creatureType: "Entidade" },
          initiativeBonus: 3,
          defenses: { physical: 11, mental: 12 }
        }
      });
      createdActorIds.push(npc.id);

      await openActorSheet(page, pc.id);
      const pcSheet = page.locator(".echoes-character-sheet").last();
      await expect(pcSheet).toBeVisible();

      const themeTokens = await pcSheet.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          bg: style.getPropertyValue("--e-bg").trim(),
          surface: style.getPropertyValue("--e-surface").trim(),
          red: style.getPropertyValue("--e-red").trim(),
          redBright: style.getPropertyValue("--e-red-bright").trim(),
          text: style.getPropertyValue("--e-text").trim()
        };
      });

      expect(themeTokens.bg.toLowerCase()).toBe("#0b0c0f");
      expect(themeTokens.surface.toLowerCase()).toBe("#14161b");
      expect(themeTokens.red.toLowerCase()).toBe("#b51f30");
      expect(themeTokens.redBright.toLowerCase()).toBe("#e03849");
      expect(themeTokens.text.toLowerCase()).toBe("#f0edf0");

      // Verifica localização pt-BR ativa (nenhuma chave ECHOES.* crua visível)
      const pcSheetText = await pcSheet.innerText();
      expect(pcSheetText).not.toContain("ECHOES.");
      expect(pcSheetText).toMatch(/bio/i);
      expect(pcSheetText).toMatch(/atributos e skills/i);
      expect(pcSheetText).toMatch(/dons/i);
      expect(pcSheetText).toMatch(/inventário/i);

      // Verifica que os pips de Determinação (PD) são circulares (não distorcidos pelo CSS base v14)
      const pipBox = await pcSheet.locator(".echoes-pd-pip").first().boundingBox();
      expect(pipBox).not.toBeNull();
      expect(Math.abs(pipBox.width - pipBox.height)).toBeLessThanOrEqual(2);

      // Captura screenshots das 4 abas da ficha PC
      await dismissHeadlessWarnings(page);
      await pcSheet.screenshot({ path: path.join(SCREENSHOT_DIR, "pc-tab-bio.png") });

      await pcSheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      await expect(pcSheet.locator('section.tab[data-tab="stats"]')).toBeVisible();
      await expect(pcSheet.locator('button[data-action="rollSkill"][data-skill="ranged"]')).toBeEnabled();
      await pcSheet.screenshot({ path: path.join(SCREENSHOT_DIR, "pc-tab-stats.png") });

      await pcSheet.locator('nav.echoes-tabs [data-tab="gifts"]').click();
      await expect(pcSheet.locator('section.tab[data-tab="gifts"]')).toBeVisible();
      await pcSheet.screenshot({ path: path.join(SCREENSHOT_DIR, "pc-tab-gifts.png") });

      await pcSheet.locator('nav.echoes-tabs [data-tab="inventory"]').click();
      await expect(pcSheet.locator('section.tab[data-tab="inventory"]')).toBeVisible();
      await pcSheet.screenshot({ path: path.join(SCREENSHOT_DIR, "pc-tab-inventory.png") });

      // Fecha a ficha PC e verifica fechamento limpo
      await pcSheet.locator('button[data-action="close"]').click();
      await expect(page.locator(".echoes-character-sheet")).toHaveCount(0);

      // Abre ficha NPC compacta e captura screenshot de referência
      await openActorSheet(page, npc.id);
      const npcSheet = page.locator(".echoes-npc-sheet").last();
      await expect(npcSheet).toBeVisible();

      const npcBox = await npcSheet.boundingBox();
      expect(npcBox.width).toBeGreaterThanOrEqual(520);
      expect(npcBox.width).toBeLessThanOrEqual(760);

      const npcSheetText = await npcSheet.innerText();
      expect(npcSheetText).not.toContain("ECHOES.");

      await npcSheet.screenshot({ path: path.join(SCREENSHOT_DIR, "npc-compact.png") });

      await closeAllWindows(page);
      await expect(page.locator(".echoes-npc-sheet")).toHaveCount(0);

      errors.assertNoErrors("visual-regression");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
