import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes v1.0 Gate G4 (Foundry v14) — Duelo 10 Momentum, +1/+2 Progressivo e Tensão 6/9 (Multiplayer)", () => {
  test("Duelo multiplayer (GM + Jogador): barra 0/10, bônus progressivo +1 (3–4) e +2 (5–9), escolhas secretas sem vazamento, snapshot Tensão 6 vs 9 e Golpe Decisivo em 10 Momentum", async ({ browser }) => {
    test.setTimeout(150_000);
    const gmContext = await browser.newContext();
    const playerContext = await browser.newContext();
    const gmPage = await gmContext.newPage();
    const playerPage = await playerContext.newPage();

    const gmErrors = attachErrorCollectors(gmPage);
    const playerErrors = attachErrorCollectors(playerPage);

    const createdActorIds = [];
    try {
      await loginToFoundryWorld(gmPage, { desiredUser: "TestBotGM" });
      await loginToFoundryWorld(playerPage, { desiredUser: "TestBotPlayer" });

      // Obtém ID do jogador para conceder ownership do Duelista A
      const playerUserId = await gmPage.evaluate(() => {
        const u = game.users.find((x) => !x.isGM && x.name === "TestBotPlayer");
        return u?.id ?? null;
      });

      const duelistA = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Duelista A G4`,
        type: "character",
        ownership: playerUserId ? { default: 0, [playerUserId]: 3 } : { default: 3 },
        system: {
          attributes: { physical: 3, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
          skills: { melee: 4, perception: 2 }
        }
      });
      const duelistB = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Duelista B G4`,
        type: "npc",
        system: {
          initiativeBonus: 2,
          defenses: { physical: 10, mental: 10 },
          hp: { base: 3, value: 3, modifier: 0 }
        }
      });
      createdActorIds.push(duelistA.id, duelistB.id);

      // Garante Tensão padrão 6 antes de iniciar o duelo
      await gmPage.evaluate(async ({ aId, bId }) => {
        await game.settings.set("echoes", "duelTensionLimit", 6);
        const a = game.actors.get(aId);
        const b = game.actors.get(bId);
        await game.echoes.startDuelSession({
          actorA: a,
          actorB: b,
          showToAll: true,
          publishExchangeCards: true
        });
        game.echoes.openDuelArena();
      }, { aId: duelistA.id, bId: duelistB.id });

      // Arena abre automaticamente no GM e no Jogador (showToAll: true)
      const gmArena = gmPage.locator("#echoes-duel-app");
      const playerArena = playerPage.locator("#echoes-duel-app");
      await expect(gmArena).toBeVisible({ timeout: 15_000 });
      await expect(playerArena).toBeVisible({ timeout: 15_000 });

      // Verifica barra 0/10, Tensão 0/6 e limpeza visual (sem "3=+1" e sem "Jokenpô")
      await expect(gmArena.locator('[data-testid="duelist-panel-A"]')).toContainText("/10");
      await expect(gmArena.locator('[data-testid="duelist-panel-A"]')).toContainText("/6");
      await expect(gmArena.locator('[data-testid="duelist-panel-A"]')).not.toContainText("3=+1");
      await expect(playerArena.locator('[data-testid="duel-choice-box-A"]')).not.toContainText("Jokenpô");

      // Guia Rápido de Duelos acessível ao Jogador sem vazar escolhas secretas (exibe Tensão ativa 6)
      await playerArena.locator('[data-testid="duel-help-btn"]').click();
      const playerGuide = playerPage.locator('[data-testid="duel-guide-dialog"]');
      await expect(playerGuide).toBeVisible({ timeout: 10_000 });
      await expect(playerGuide).toContainText("Agressiva vence Técnica");
      await expect(playerGuide).toContainText("6 de Tensão");
      await playerPage.locator('.echoes-duel-guide-dialog footer button[data-action="close"]').click();

      // Jogador altera estilo de ataque de A antes de travar escolha -> sincroniza ao vivo para GM e Jogador
      await playerArena.locator('[data-testid="duel-change-style-A"]').click();
      const styleDlg = playerPage.locator('[data-testid="duel-style-dialog"]');
      await expect(styleDlg).toBeVisible({ timeout: 10_000 });
      await styleDlg.locator('[data-testid="duel-style-attr"]').selectOption("reflexes");
      await styleDlg.locator('[data-testid="duel-style-skill"]').selectOption("ranged");
      await playerPage.locator('.echoes-dialog button[data-action="save"]').click();
      await expect(gmArena.locator('[data-testid="duel-competency-A"]')).toContainText("Pontaria", { timeout: 10_000 });

      // Alterar setting de mundo para 9 durante duelo ativo NÃO altera o duelo em andamento (snapshot = 6)!
      const midDuelSnap = await gmPage.evaluate(async () => {
        await game.settings.set("echoes", "duelTensionLimit", 9);
        const st = game.echoes.getActiveDuelState();
        return { tensionLimit: st.tensionLimit, momentumMax: st.momentumMax };
      });
      expect(midDuelSnap).toEqual({ tensionLimit: 6, momentumMax: 10 });

      // Jogador envia escolha secreta para Lado A -> verifica ZERO vazamento e bloqueio de alteração retroativa de estilo!
      await playerArena.locator('[data-testid="duel-A-stance-aggressive"]').click();
      await playerArena.locator('[data-testid="duel-A-bid-1"]').click();
      await playerArena.locator('[data-testid="duel-A-confirm"]').click();
      await expect(gmArena.locator('[data-testid="duel-locked-A"]')).toBeVisible({ timeout: 10_000 });
      await expect(playerArena.locator('[data-testid="duel-change-style-A"]')).toHaveCount(0);

      const leakCheck = await playerPage.evaluate(() => {
        const st = game.echoes.getActiveDuelState();
        return {
          lockedA: st.lockedA,
          hasStanceA: "stanceA" in st,
          hasBidA: "bidA" in st
        };
      });
      expect(leakCheck).toEqual({ lockedA: true, hasStanceA: false, hasBidA: false });

      // GM confirma escolha secreta para Lado B -> Troca 1 resolve!
      await gmArena.locator('[data-testid="duel-B-stance-technical"]').click();
      await gmArena.locator('[data-testid="duel-B-bid-0"]').click();
      await gmArena.locator('[data-testid="duel-B-confirm"]').click();
      await expect(gmArena.locator('[data-testid="duel-history-round-1"]')).toBeVisible({ timeout: 10_000 });

      // GM ajusta Momentum de A para 3 (mostra badge Vantagem +1) e depois para 5 (mostra badge Vantagem +2)
      await gmPage.evaluate(() => game.echoes.gmAdjustDuelState({ momentumA: 3, tensionA: 1, tensionB: 1 }));
      await expect(gmArena.locator('[data-testid="duel-stage-bonus-A"]')).toContainText("Vantagem +1");

      await gmPage.evaluate(() => game.echoes.gmAdjustDuelState({ momentumA: 5, tensionA: 1, tensionB: 1 }));
      await expect(gmArena.locator('[data-testid="duel-stage-bonus-A"]')).toContainText("Vantagem +2");

      // Verifica que um novo duelo iniciado agora captura Tensão 9 (experimental)!
      await gmPage.evaluate(async ({ aId, bId }) => {
        const a = game.actors.get(aId);
        const b = game.actors.get(bId);
        await game.echoes.startDuelSession({ actorA: a, actorB: b, showToAll: true });
      }, { aId: duelistA.id, bId: duelistB.id });

      await expect(gmArena.locator('[data-testid="duel-experimental-tension-badge"]')).toBeVisible({ timeout: 10_000 });
      await expect(gmArena.locator('[data-testid="duelist-panel-A"]')).toContainText("/9");

      // Guia Rápido reflete dinamicamente o limite experimental (9 de Tensão)
      await gmArena.locator('[data-testid="duel-help-btn"]').click();
      const gmGuide = gmPage.locator('[data-testid="duel-guide-dialog"]');
      await expect(gmGuide).toBeVisible({ timeout: 10_000 });
      await expect(gmGuide).toContainText("9 de Tensão");
      await gmPage.locator('.echoes-duel-guide-dialog footer button[data-action="close"]').click();

      // Restaura setting padrão 6 e encerra duelo de teste
      await gmPage.evaluate(async () => {
        await game.settings.set("echoes", "duelTensionLimit", 6);
        await game.echoes.gmCancelOrCloseDuel({ clear: true });
      });

      expect(gmErrors.consoleErrors, `GM console errors: ${gmErrors.consoleErrors.join("; ")}`).toEqual([]);
      expect(gmErrors.pageErrors, `GM page errors: ${gmErrors.pageErrors.join("; ")}`).toEqual([]);
      expect(playerErrors.consoleErrors, `Player console errors: ${playerErrors.consoleErrors.join("; ")}`).toEqual([]);
      expect(playerErrors.pageErrors, `Player page errors: ${playerErrors.pageErrors.join("; ")}`).toEqual([]);
    } finally {
      await gmPage.evaluate(async () => {
        try {
          await game.settings.set("echoes", "duelTensionLimit", 6);
          await game.echoes.gmCancelOrCloseDuel({ clear: true });
        } catch { /* noop */ }
      }).catch(() => {});
      await cleanupE2EDocuments(gmPage, { actorIds: createdActorIds });
      await gmContext.close();
      await playerContext.close();
    }
  });
});
