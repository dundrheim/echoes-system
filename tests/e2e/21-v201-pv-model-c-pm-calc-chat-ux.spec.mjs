import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  openActorSheet,
  reloadAndWaitReady,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

const PLAYER_USER = process.env.FOUNDRY_PLAYER_USER || "TestBotPlayer";

test.describe("Echoes v2.0.1 (Foundry v14) — PV Modelo C, Clique Direito GM, Calculadora PM, Guarda em Erro, Death Save no Chat e UX", () => {
  test("valida PV Modelo C, clique esquerdo/direito GM, Rolagem Rápida, Manifestação (6 Dimensões, Intensidade, Calculadora PM), Death Save direto no chat e Duelo sem tipo", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    const createdActorIds = [];

    try {
      await loginToFoundryWorld(page);

      const agent = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente v201`,
        type: "character",
        system: {
          attributes: { physical: 0, reflexes: 4, intellect: 2, presence: 2, spirit: 0 },
          skills: { perception: 2 },
          determination: { value: 3, max: 3 }
        }
      });
      const npc = await createTestActor(page, {
        name: `${E2E_PREFIX} Inimigo v201`,
        type: "npc",
        system: {
          npc: { category: "relevant" },
          defenses: { physical: 9, mental: 9 },
          hp: { base: 3, value: 3, modifier: 0 }
        }
      });
      createdActorIds.push(agent.id, npc.id);

      // 1. PV Modelo C + ausência de input de PV máx + clique esquerdo/direito GM + "Rolagem Rápida"
      await openActorSheet(page, agent.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();

      await expect(sheet.locator('[data-testid="pc-quick-test"]')).toHaveText("Rolagem Rápida");
      await expect(sheet).not.toContainText(/Teste rápido/i);
      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("4 / 4");
      await expect(sheet.locator('[data-testid="hp-base-input"]')).toHaveCount(0);

      // Altera Físico 3 + Espírito 3 -> 6 PV máx (não cura PV atual 4!)
      await sheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      await sheet.locator('[data-testid="pc-attr-input-physical"]').fill("3");
      await sheet.locator('[data-testid="pc-attr-input-physical"]').press("Enter");
      await sheet.locator('[data-testid="pc-attr-input-spirit"]').fill("3");
      await sheet.locator('[data-testid="pc-attr-input-spirit"]').press("Enter");
      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("4 / 6");

      // Clique esquerdo altera PV atual (4 -> 3 -> 4)
      await sheet.locator('[data-testid="hp-dec"]').click();
      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("3 / 6");
      await sheet.locator('[data-testid="hp-inc"]').click();
      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("4 / 6");

      // Clique direito (GM) altera PV máximo sem curar (4/6 -> 4/7 -> 4/6)
      await sheet.locator('[data-testid="hp-inc"]').click({ button: "right" });
      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("4 / 7");
      await expect(sheet.locator('[data-testid="hp-gm-bonus-pill"]')).toContainText("GM +1");
      await sheet.locator('[data-testid="hp-dec"]').click({ button: "right" });
      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("4 / 6");

      // 2. Manifestação: 6 Dimensões (sem Intensidade), bônus mecânico em Intensidade, Calculadora PM e edição livre
      await sheet.locator('nav.echoes-tabs [data-tab="gifts"]').click();
      await sheet.locator('[data-testid="pc-add-gift"]').click();
      const giftCard = sheet.locator(".echoes-gift-card").last();
      await giftCard.locator('button[data-action="createItem"][data-type="manifestation"]').click();
      const manSheet = page.locator(".echoes-item-sheet").last();
      await expect(manSheet).toBeVisible();
      await expect(manSheet.locator('[data-testid="dim-intensity"]')).toHaveCount(0);

      await manSheet.locator('[data-testid="man-add-effect"]').click();
      const picker = page.locator('[data-testid="effect-picker-dialog"]');
      await expect(picker).toBeVisible();
      await picker.locator('[data-testid="effect-choice-amplifyDamage"]').check();
      await page.locator('.echoes-effect-picker-dialog button[data-action="confirm"]').click();

      const intSelect = manSheet.locator('[data-testid="man-effect-intensity-amplifyDamage"]');
      await expect(intSelect).toBeVisible();
      const intOpts = await intSelect.locator("option").allTextContents();
      expect(intOpts.join(" | ")).toContain("Menor (+1)");
      expect(intOpts.join(" | ")).toContain("Maior (+2)");
      expect(intOpts.join(" | ")).toContain("Extrema (+3)");

      await intSelect.selectOption("major");
      await expect(manSheet.locator('[data-testid="man-pm-suggested-value"]')).toContainText("3 PM");
      await manSheet.locator('[data-testid="dim-range"]').selectOption("short");
      await expect(manSheet.locator('[data-testid="man-pm-suggested-value"]')).toContainText("4 PM");
      await manSheet.locator('[data-testid="dim-duration"]').selectOption("scene");
      await expect(manSheet.locator('[data-testid="man-pm-suggested-value"]')).toContainText("5 PM");

      await manSheet.locator('[data-testid="man-apply-suggested-pm"]').click();
      await expect(manSheet.locator('[data-testid="man-pm-cost"]')).toHaveValue("5");
      await manSheet.locator('[data-testid="man-pm-cost"]').fill("2");
      await manSheet.locator('[data-testid="man-pm-cost"]').press("Enter");
      await expect(manSheet.locator('[data-testid="man-pm-cost"]')).toHaveValue("2");
      await manSheet.locator('button[data-action="close"]').click();

      // 3. Death Save direto no chat (zero modal) + Rerrolar (2 PD) no mesmo card + Registrar Resultado
      const chatTab = page.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTab.isVisible().catch(() => false)) await chatTab.click();

      const countBeforeDs = await page.evaluate(() => game.messages.size);
      await sheet.locator('[data-testid="open-death-save"]').click();

      await expect(page.locator('[data-testid="death-save-panel"]')).toHaveCount(0);
      await expect(page.locator('[data-testid="death-save-confirm-dialog"]')).toHaveCount(0);

      const dsCard = page.locator('[data-testid="chat-death-save-card"]').last();
      await expect(dsCard).toBeVisible();
      await expect(dsCard.locator('[data-testid="chat-death-save-register"]')).toBeEnabled();
      await expect(dsCard.locator('[data-testid="chat-death-save-reroll-pd"]')).toBeEnabled();

      // Rerrolar (2 PD) atualiza o MESMO card (3 -> 1 PD, 0 card extra)
      await dsCard.locator('[data-testid="chat-death-save-reroll-pd"]').click();
      await expect(dsCard.locator('[data-testid="chat-death-save-rerolled-pd-badge"]')).toBeVisible();
      await expect(dsCard.locator('[data-testid="chat-death-save-reroll-pd"]')).toHaveCount(0);
      await expect(sheet.locator('[data-testid="pd-count"]')).toHaveText("1/3");
      expect(await page.evaluate(() => game.messages.size)).toBe(countBeforeDs + 1);

      // Registrar Resultado aplica na ficha e finaliza o MESMO card
      await dsCard.locator('[data-testid="chat-death-save-register"]').click();
      await expect(dsCard.locator('[data-testid="chat-death-save-registered-banner"]')).toBeVisible();
      await expect(dsCard.locator('[data-testid="chat-death-save-register"]')).toHaveCount(0);

      const dsMarks = await page.evaluate((id) => {
        const ds = game.actors.get(id).system.deathSaves;
        return ds.successes + ds.failures;
      }, agent.id);
      expect(dsMarks).toBeGreaterThanOrEqual(1);

      // 4. Janela de Duelo: selects exibem SOMENTE o nome do ator (sem tipo entre parênteses)
      await page.evaluate(async () => {
        if (game.echoes.getActiveDuelState()) await game.echoes.gmCancelOrCloseDuel();
        game.echoes.openDuelArena();
      });
      const duelWin = page.locator(".echoes-duel-app").last();
      await expect(duelWin).toBeVisible();
      const duelistOptions = await duelWin.locator('[data-testid="duel-setup-actor-a"] option').allTextContents();
      const duelistBOptions = await duelWin.locator('[data-testid="duel-setup-actor-b"] option').allTextContents();
      expect(duelistOptions.find((t) => t.includes("Agente v201"))?.trim()).toBe(`${E2E_PREFIX} Agente v201`);
      expect(duelistOptions.find((t) => t.includes("Inimigo v201"))?.trim()).toBe(`${E2E_PREFIX} Inimigo v201`);
      expect(duelistOptions.join(" | ")).not.toContain("(Personagem)");
      expect(duelistOptions.join(" | ")).not.toContain("(NPC)");
      expect(duelistBOptions.join(" | ")).not.toContain("(Personagem)");
      expect(duelistBOptions.join(" | ")).not.toContain("(NPC)");

      await reloadAndWaitReady(page);
      errors.assertNoErrors("v201-single");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds, clearMessages: true });
    }
  });

  test("multiplayer (GM + Jogador): bloqueio de clique direito em PV máximo para Jogador e restauração de Guarda em ataque errado no MESMO card", async ({ browser }) => {
    const gmContext = await browser.newContext();
    const playerContext = await browser.newContext();
    const gmPage = await gmContext.newPage();
    const playerPage = await playerContext.newPage();

    const gmErrors = attachErrorCollectors(gmPage);
    const playerErrors = attachErrorCollectors(playerPage);

    const createdActorIds = [];
    try {
      await loginToFoundryWorld(gmPage);

      const playerUserId = await gmPage.evaluate((name) => {
        const u = game.users.find((x) => x.name.toLowerCase() === name.toLowerCase() && !x.isGM);
        return u?.id ?? null;
      }, PLAYER_USER);
      expect(playerUserId).toBeTruthy();

      const agent = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Agente MP v201`,
        type: "character",
        ownership: { default: 0, [playerUserId]: 3 },
        system: {
          attributes: { physical: 3, reflexes: 4, intellect: 1, presence: 1, spirit: 3 },
          guard: { high: false }
        }
      });
      const attacker = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Atacante MP v201`,
        type: "npc",
        system: { defenses: { physical: 9, mental: 9 }, hp: { base: 3, value: 3, modifier: 0 } }
      });
      createdActorIds.push(agent.id, attacker.id);

      await openActorSheet(gmPage, agent.id);
      const gmSheet = gmPage.locator(".echoes-character-sheet").last();
      await expect(gmSheet.locator('[data-testid="hp-count"]')).toHaveText("6 / 6");
      await expect(gmSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Aberta");

      await loginToFoundryWorld(playerPage, { desiredUser: PLAYER_USER });
      await openActorSheet(playerPage, agent.id);
      const playerSheet = playerPage.locator(".echoes-character-sheet").last();
      await expect(playerSheet.locator('[data-testid="hp-count"]')).toHaveText("6 / 6");
      await expect(playerSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Aberta");

      // Jogador NÃO consegue alterar PV máximo com clique direito
      await playerSheet.locator('[data-testid="hp-inc"]').click({ button: "right" });
      await playerPage.waitForTimeout(300);
      await expect(playerSheet.locator('[data-testid="hp-count"]')).toHaveText("6 / 6");

      // Ataque errado contra alvo com Guarda Aberta -> botão no mesmo card restaura Guarda Alta sem criar card duplicado!
      const chatTab = gmPage.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTab.isVisible().catch(() => false)) await chatTab.click();

      const missSetup = await gmPage.evaluate(async ({ atkId, defId }) => {
        const atk = game.actors.get(atkId);
        const def = game.actors.get(defId);
        const [wpn] = await atk.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Golpe Impreciso MP v201",
            type: "weapon",
            system: {
              category: "melee",
              range: "immediate",
              attackBonus: -20,
              damageFormula: "1d6",
              flatDamageBonus: 0,
              damageType: "physical"
            }
          }
        ]);
        const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
        const beforeCount = game.messages.size;
        const res = await rollWeaponAttack(atk, wpn, {
          targetActor: def,
          targetRange: "immediate"
        });
        return {
          beforeCount,
          afterAttackCount: game.messages.size,
          messageId: res.message.id,
          hit: res.hitInfo.hit,
          targetGuardOpenOnMiss: res.message.flags?.echoes?.attackCard?.targetGuardOpenOnMiss
        };
      }, { atkId: attacker.id, defId: agent.id });

      expect(missSetup.hit).toBe(false);
      expect(missSetup.targetGuardOpenOnMiss).toBe(true);
      expect(missSetup.afterAttackCount).toBe(missSetup.beforeCount + 1);

      const missCard = gmPage.locator(`#chat-log [data-message-id="${missSetup.messageId}"], .chat-log [data-message-id="${missSetup.messageId}"]`).last();
      await expect(missCard.locator('[data-testid="chat-apply-consequence"]')).toBeVisible();
      await missCard.locator('[data-testid="chat-apply-consequence"]').click();

      // Sincroniza Guarda Alta em GM e Jogador + MESMO card atualizado + ZERO novo card!
      await expect(gmSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Alta");
      await expect(playerSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Alta");
      await expect(missCard.locator('[data-testid="chat-damage-applied-banner"]')).toBeVisible();
      await expect(missCard.locator('[data-testid="chat-apply-consequence"]')).toBeDisabled();
      expect(await gmPage.evaluate(() => game.messages.size)).toBe(missSetup.afterAttackCount);

      gmErrors.assertNoErrors("v201-mp-gm");
      playerErrors.assertNoErrors("v201-mp-player");
    } finally {
      await cleanupE2EDocuments(gmPage, { actorIds: createdActorIds, clearMessages: true });
      await playerContext.close();
      await gmContext.close();
    }
  });
});
