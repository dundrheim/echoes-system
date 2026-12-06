import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  openActorSheet,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes Fase H2 (Foundry v14) — Níveis de Agente 1–10 e Rerrolagem de Death Save por 2 PD", () => {
  test("valida níveis 1→10, Skill 5 no nível 2+, redução não destrutiva de nível, preservação de classe MI13 e reroll de Death Save exigindo 2 PD", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const agent = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente H2 Progressão`,
        type: "character",
        system: {
          level: 1,
          bio: { rank: "Agente Classe B", division: "C.O.P.S." },
          attributes: { physical: 3, reflexes: 3, intellect: 2, presence: 2, spirit: 2 }, // 12 (v1.1)
          skills: { ranged: 4, perception: 3, melee: 3, investigation: 3, athletics: 3, stealth: 2 }, // 18
          determination: { value: 1, max: 3 },
          downed: { active: true, lethal: true, reason: "manual" }
        }
      });
      createdActorIds.push(agent.id);

      await openActorSheet(page, agent.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();

      // Garante exatamente 4 abas principais (invariante)
      await expect(sheet.locator("nav.echoes-tabs [data-tab]")).toHaveCount(4);

      // Aba Atributos e Skills
      await sheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      await expect(sheet.locator('[data-testid="pc-level-input"]')).toHaveValue("1");
      await expect(sheet.locator('[data-testid="pc-attr-budget"]')).toContainText("12 / 12");
      await expect(sheet.locator('[data-testid="pc-skill-budget"]')).toContainText("18 / 18");

      // Avança Nível 1 -> 2 -> 3 e verifica atualização de orçamento v1.1 (L2: 12/20, L3: 13/22)
      await sheet.locator('[data-testid="pc-level-inc"]').click();
      await expect(sheet.locator('[data-testid="pc-level-input"]')).toHaveValue("2");
      await expect(sheet.locator('[data-testid="pc-attr-budget"]')).toContainText("12 / 12");
      await expect(sheet.locator('[data-testid="pc-skill-budget"]')).toContainText("18 / 20");

      await sheet.locator('[data-testid="pc-level-inc"]').click();
      await expect(sheet.locator('[data-testid="pc-level-input"]')).toHaveValue("3");
      await expect(sheet.locator('[data-testid="pc-attr-budget"]')).toContainText("12 / 13");
      await expect(sheet.locator('[data-testid="pc-skill-budget"]')).toContainText("18 / 22");

      // No nível 3, compra 1 Atributo (+1 -> 13/13) e eleva Pontaria para 5 (Skill 5 liberada no nível 2+)
      await sheet.locator('[data-testid="pc-attr-inc-intellect"]').click();
      await expect(sheet.locator('[data-testid="pc-attr-input-intellect"]')).toHaveValue("3");
      await expect(sheet.locator('[data-testid="pc-attr-budget"]')).toContainText("13 / 13");

      await sheet.locator('[data-testid="pc-skill-inc-ranged"]').click();
      await expect(sheet.locator('[data-testid="pc-skill-input-ranged"]')).toHaveValue("5");
      await expect(sheet.locator('[data-testid="pc-skill-budget"]')).toContainText("19 / 22");

      // Reduz nível para 1: NÃO apaga pontos nem altera Classe MI13; exibe alerta "orçamento excedido"
      await sheet.locator('[data-testid="pc-level-input"]').fill("1");
      await sheet.locator('[data-testid="pc-level-input"]').press("Enter");
      await expect(sheet.locator('[data-testid="pc-level-input"]')).toHaveValue("1");
      await expect(sheet.locator('[data-testid="pc-attr-input-intellect"]')).toHaveValue("3");
      await expect(sheet.locator('[data-testid="pc-skill-input-ranged"]')).toHaveValue("5");
      await expect(sheet.locator('[data-testid="pc-attr-budget-over"]')).toBeVisible();
      await expect(sheet.locator('[data-testid="pc-skill-budget-over"]')).toBeVisible();
      await expect(sheet.locator('[data-testid="pc-budget-exceeded-alert"]')).toBeVisible();

      // Verifica que bio.rank / bio.division permanecem 100% independentes do nível
      const bioCheck = await page.evaluate((id) => {
        const a = game.actors.get(id);
        return { rank: a.system.bio.rank, division: a.system.bio.division };
      }, agent.id);
      expect(bioCheck).toEqual({ rank: "Agente Classe B", division: "C.O.P.S." });

      // Eleva nível para 10 -> 18 Atributos / 36 Skills (v1.1)
      await sheet.locator('[data-testid="pc-level-input"]').fill("10");
      await sheet.locator('[data-testid="pc-level-input"]').press("Enter");
      await expect(sheet.locator('[data-testid="pc-attr-budget"]')).toContainText("13 / 18");
      await expect(sheet.locator('[data-testid="pc-skill-budget"]')).toContainText("19 / 36");

      // Abre aba de chat para validar Death Save direto no chat (v2.0.1 — sem modal)
      const chatTabBtn = page.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTabBtn.isVisible().catch(() => false)) await chatTabBtn.click();

      // H2.2 / v2.0.1: Death Save com 1 PD -> envia direto ao chat, botão Rerrolar (2 PD) desabilitado
      await sheet.locator('[data-testid="open-death-save"]').click();
      await expect(page.locator('[data-testid="death-save-panel"]')).toHaveCount(0);
      await expect(page.locator('[data-testid="death-save-confirm-dialog"]')).toHaveCount(0);
      const dsCard1 = page.locator('[data-testid="chat-death-save-card"]').last();
      await expect(dsCard1).toBeVisible();
      await expect(dsCard1.locator('[data-testid="chat-death-save-reroll-pd"]')).toBeDisabled();

      // Com 3 PD -> novo Death Save oferece "Rerrolar (2 PD)", deduz exatamente 2 PD (3 -> 1) no mesmo card e bloqueia 2ª rerrolagem
      await page.evaluate(async (id) => {
        await game.actors.get(id).update({ "system.determination.value": 3 });
      }, agent.id);
      await expect(sheet.locator('[data-testid="pd-count"]')).toHaveText("3/3");

      await sheet.locator('[data-testid="open-death-save"]').click();
      const dsCard2 = page.locator('[data-testid="chat-death-save-card"]').last();
      await expect(dsCard2).toBeVisible();
      const rerollBtn = dsCard2.locator('[data-testid="chat-death-save-reroll-pd"]');
      await expect(rerollBtn).toBeEnabled();
      await expect(rerollBtn).toContainText("2 PD");
      await rerollBtn.click();

      // Mesmo card atualizado in-place com tag "Rerrolado (2 PD)", sem novo botão de reroll, e PD = 1/3
      await expect(dsCard2.locator('[data-testid="chat-death-save-rerolled-pd-badge"]')).toBeVisible();
      await expect(dsCard2.locator('[data-testid="chat-death-save-reroll-pd"]')).toHaveCount(0);
      await expect(sheet.locator('[data-testid="pd-count"]')).toHaveText("1/3");
      await dsCard2.locator('[data-testid="chat-death-save-register"]').click();
      await expect(dsCard2.locator('[data-testid="chat-death-save-registered-banner"]')).toBeVisible();

      // Verifica persistência pós-reload (F5)
      await page.reload({ waitUntil: "domcontentloaded" });
      await loginToFoundryWorld(page);
      const afterReload = await page.evaluate((id) => {
        const a = game.actors.get(id);
        return {
          level: a.system.level,
          pd: a.system.determination.value,
          ranged: a.system.skills.ranged,
          intellect: a.system.attributes.intellect,
          rank: a.system.bio.rank
        };
      }, agent.id);

      expect(afterReload).toEqual({
        level: 10,
        pd: 1,
        ranged: 5,
        intellect: 3,
        rank: "Agente Classe B"
      });

      errors.assertNoErrors("phase-h2-levels-and-deathsave-2pd");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds, clearMessages: true });
    }
  });
});
