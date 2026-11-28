import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  reloadAndWaitReady,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

const PLAYER_A_USER = process.env.FOUNDRY_PLAYER_USER || "TestBotPlayer";

// 4 sessões simultâneas no mesmo Chromium headless: desliga vídeo para evitar gargalo de encoding
test.use({ video: "off" });

test.describe("Echoes Fase H3 (Foundry v14) — Duelos: Popups por Troca, Espectador em Tempo Real, Chat Controlado pelo GM e Histórico Narrativo", () => {
  test("GM + 2 Duelistas + Espectador em 4 sessões independentes: modo espectador read-only sem vazamento, popup deduplicado, toggle de chat e histórico narrativo", async ({ browser }) => {
    test.setTimeout(150_000);
    const gmContext = await browser.newContext();
    const playerAContext = await browser.newContext();
    const playerBContext = await browser.newContext();
    const spectatorContext = await browser.newContext();

    // Desabilita renderização WebGL pesada nas 3 sessões auxiliares (configuração nativa core.noCanvas do Foundry)
    for (const ctx of [playerAContext, playerBContext, spectatorContext]) {
      await ctx.addInitScript(() => {
        try {
          window.localStorage.setItem("core.noCanvas", "true");
        } catch {
          // noop
        }
      });
    }

    const gmPage = await gmContext.newPage();
    const playerAPage = await playerAContext.newPage();
    const playerBPage = await playerBContext.newPage();
    const spectatorPage = await spectatorContext.newPage();

    const gmErrors = attachErrorCollectors(gmPage);
    const pAErrors = attachErrorCollectors(playerAPage);
    const pBErrors = attachErrorCollectors(playerBPage);
    const specErrors = attachErrorCollectors(spectatorPage);

    const createdActorIds = [];
    const createdUserIds = [];

    try {
      await loginToFoundryWorld(gmPage);
      // Garante que nenhum duelo residual esteja ativo antes dos jogadores conectarem
      await gmPage.evaluate(async () => {
        await game.echoes.gmCancelOrCloseDuel({ clear: true });
      });

      // Cria 2 usuários temporários [E2E] (Duelista B + Espectador) além de TestBotPlayer (Duelista A)
      const userSetup = await gmPage.evaluate(async ({ pAName, prefix }) => {
        const pA = game.users.find((u) => u.name.toLowerCase() === pAName.toLowerCase() && !u.isGM);
        const ts = Date.now().toString(36).slice(-4);
        const uB = await foundry.documents.User.create({
          name: `${prefix} DuelistaB_${ts}`,
          role: 1
        });
        const uSpec = await foundry.documents.User.create({
          name: `${prefix} Espectador_${ts}`,
          role: 1
        });
        return {
          pAId: pA?.id ?? null,
          pBId: uB.id,
          pBName: uB.name,
          specId: uSpec.id,
          specName: uSpec.name
        };
      }, { pAName: PLAYER_A_USER, prefix: E2E_PREFIX });

      expect(userSetup.pAId).toBeTruthy();
      createdUserIds.push(userSetup.pBId, userSetup.specId);

      const duelistA = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Duelista Alfa`,
        type: "character",
        ownership: { default: 0, [userSetup.pAId]: 3 },
        system: {
          attributes: { physical: 3, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
          skills: { melee: 4, perception: 2 }
        }
      });
      const duelistB = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Duelista Beta`,
        type: "character",
        ownership: { default: 0, [userSetup.pBId]: 3 },
        system: {
          attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
          skills: { melee: 3, perception: 2 }
        }
      });
      createdActorIds.push(duelistA.id, duelistB.id);

      // Loga os 3 jogadores em paralelo nas 3 sessões independentes
      await Promise.all([
        loginToFoundryWorld(playerAPage, { desiredUser: PLAYER_A_USER }),
        loginToFoundryWorld(playerBPage, { desiredUser: userSetup.pBName }),
        loginToFoundryWorld(spectatorPage, { desiredUser: userSetup.specName })
      ]);

      // 1. GM inicia Duelo com showToAll = false e publishExchangeCards = true
      await gmPage.evaluate(async () => {
        await game.echoes.gmCancelOrCloseDuel({ clear: true });
        game.echoes.openDuelArena();
      });
      const gmArena = gmPage.locator("#echoes-duel-app");
      await expect(gmArena.locator('[data-testid="duel-setup-panel"]')).toBeVisible();
      await gmArena.locator('[data-testid="duel-setup-actor-a"]').selectOption(duelistA.id);
      await gmArena.locator('[data-testid="duel-setup-actor-b"]').selectOption(duelistB.id);
      await expect(gmArena.locator('[data-testid="duel-setup-show-to-all"]')).not.toBeChecked();
      await expect(gmArena.locator('[data-testid="duel-setup-publish-chat"]')).toBeChecked();
      await gmArena.locator('[data-testid="duel-start-btn"]').click();
      await expect(gmArena.locator('[data-testid="duel-round-indicator"]')).toContainText("Troca 1");

      // Espectador NÃO abre automaticamente enquanto showToAll = false
      await spectatorPage.waitForTimeout(400);
      await expect(spectatorPage.locator("#echoes-duel-app")).toHaveCount(0);

      // 2. GM liga "Mostrar Duelo para Todos" ao vivo -> Espectador e Duelistas abrem automaticamente!
      await gmArena.locator('[data-testid="duel-gm-toggle-show-all"]').click();

      const pAArena = playerAPage.locator("#echoes-duel-app");
      const pBArena = playerBPage.locator("#echoes-duel-app");
      const specArena = spectatorPage.locator("#echoes-duel-app");

      await expect(pAArena.locator('[data-testid="duel-round-indicator"]')).toContainText("Troca 1");
      await expect(pBArena.locator('[data-testid="duel-round-indicator"]')).toContainText("Troca 1");
      await expect(specArena.locator('[data-testid="duel-round-indicator"]')).toContainText("Troca 1");

      // Valida Modo Espectador (somente leitura: badge visível, ZERO botões de postura/aposta/confirm/GM)
      await expect(specArena.locator('[data-testid="duel-spectator-badge"]')).toBeVisible();
      await expect(specArena.locator('[data-testid="duel-A-confirm"]')).toHaveCount(0);
      await expect(specArena.locator('[data-testid="duel-B-confirm"]')).toHaveCount(0);
      await expect(specArena.locator('[data-testid="duel-gm-toggle-show-all"]')).toHaveCount(0);

      // 3. TROCA 1 — Duelista A trava escolha secreta (Agressiva + Determinado/1)
      await pAArena.locator('[data-testid="duel-A-stance-aggressive"]').click();
      await pAArena.locator('[data-testid="duel-A-bid-1"]').click();
      await pAArena.locator('[data-testid="duel-A-confirm"]').click();

      await expect(pBArena.locator('[data-testid="duel-locked-A"]')).toBeVisible();
      await expect(specArena.locator('[data-testid="duel-locked-A"]')).toBeVisible();

      // SEGURANÇA REAL: ZERO dados secretos no estado público ou DOM do Espectador e do Duelista B!
      for (const [label, targetPage] of [["Duelista B", playerBPage], ["Espectador", spectatorPage]]) {
        const leak = await targetPage.evaluate(() => ({
          json: JSON.stringify(game.settings.get("echoes", "activeDuelState")),
          domA: document.querySelector('#echoes-duel-app [data-testid="duel-choice-box-A"]')?.textContent || ""
        }));
        expect(leak.json, `${label}: vazou stance no estado público`).not.toContain("aggressive");
        expect(leak.json, `${label}: vazou stanceA`).not.toContain("stanceA");
        expect(leak.json, `${label}: vazou bidA`).not.toContain("bidA");
        expect(leak.domA, `${label}: vazou Agressiva no DOM`).not.toContain("Agressiva");
      }

      // Duelista B trava escolha secreta (Técnica + Prudente/0) -> Troca 1 resolve!
      await pBArena.locator('[data-testid="duel-B-stance-technical"]').click();
      await pBArena.locator('[data-testid="duel-B-bid-0"]').click();
      await pBArena.locator('[data-testid="duel-B-confirm"]').click();

      // 4. H3.1 + H3.4: Popup de vencedor da Troca 1 + histórico narrativo aparecem em TODAS as 4 sessões!
      for (const arena of [gmArena, pAArena, pBArena, specArena]) {
        await expect(arena.locator('[data-testid="duel-exchange-popup"]')).toBeVisible();
        await expect(arena.locator('[data-testid="duel-popup-winner"]')).toBeVisible();
        await expect(arena.locator('[data-testid="duel-history-round-1"]')).toBeVisible();
        await expect(arena.locator('[data-testid="duel-history-narrative-1"]')).toContainText("Troca 1");
      }

      // H3.3 (ON): Exatamente 1 card autoritativo de Troca 1 no chat para este duelo (idempotente) com narrativa!
      const chatAfterR1 = await gmPage.evaluate(() => {
        const duelId = game.echoes.getActiveDuelState()?.id;
        const msgs = Array.from(game.messages).filter(
          (m) => m.flags?.echoes?.cardType === "duelExchange" && m.flags?.echoes?.duelId === duelId
        );
        return {
          duelId,
          count: msgs.length,
          firstRound: msgs[0]?.flags?.echoes?.round ?? null,
          hasNarrative: (msgs[0]?.content || "").includes("chat-duel-narrative")
        };
      });
      expect(chatAfterR1.duelId).toBeTruthy();
      expect(chatAfterR1.count).toBe(1);
      expect(chatAfterR1.firstRound).toBe(1);
      expect(chatAfterR1.hasNarrative).toBe(true);

      // 5. DEDUPLICAÇÃO PÓS-F5: Espectador recarrega a página -> reabre automaticamente sem repetir o popup da Troca 1!
      await reloadAndWaitReady(spectatorPage);
      await expect(specArena.locator('[data-testid="duel-history-round-1"]')).toBeVisible();
      await expect(specArena.locator('[data-testid="duel-exchange-popup"]')).toHaveCount(0);

      // 6. RENAME AO VIVO + TOGGLE DE CHAT OFF -> Troca 2 NÃO publica novo card no chat
      const renamedA = `${E2E_PREFIX} Duelista Alfa Renomeado`;
      await gmPage.evaluate(async ({ id, nextName }) => {
        await game.actors.get(id).update({ name: nextName });
      }, { id: duelistA.id, nextName: renamedA });
      await expect(specArena.locator('[data-testid="duelist-panel-A"]')).toContainText(renamedA);

      // GM desliga "Publicar resumos das Trocas no Chat"
      await gmArena.locator('[data-testid="duel-gm-toggle-publish-chat"]').click();
      await gmPage.waitForFunction(
        () => game.echoes.getActiveDuelState()?.publishExchangeCards === false,
        null,
        { timeout: 10_000 }
      );

      // Fecha popup da Troca 1 no GM antes da Troca 2 (se ainda visível)
      if (await gmArena.locator('[data-testid="duel-popup-close"]').isVisible().catch(() => false)) {
        await gmArena.locator('[data-testid="duel-popup-close"]').click();
      }

      // Resolve Troca 2 (caso duelo ainda em waiting)
      const statusBeforeR2 = await gmPage.evaluate(() => game.echoes.getActiveDuelState()?.status);
      if (statusBeforeR2 === "waiting") {
        await pAArena.locator('[data-testid="duel-A-stance-defensive"]').click();
        await pAArena.locator('[data-testid="duel-A-bid-0"]').click();
        await pAArena.locator('[data-testid="duel-A-confirm"]').click();

        await pBArena.locator('[data-testid="duel-B-stance-aggressive"]').click();
        await pBArena.locator('[data-testid="duel-B-bid-0"]').click();
        await pBArena.locator('[data-testid="duel-B-confirm"]').click();

        await expect(specArena.locator('[data-testid="duel-history-round-2"]')).toBeVisible();
        await expect(specArena.locator('[data-testid="duel-exchange-popup"]')).toBeVisible();
        await expect(specArena.locator('[data-testid="duel-history-narrative-2"]')).toContainText(renamedA);

        // Chat continua com EXATAMENTE 1 card para este duelo (o da Troca 1) — Troca 2 respeitou toggle OFF!
        const chatAfterR2 = await gmPage.evaluate(
          (duelId) =>
            Array.from(game.messages).filter(
              (m) => m.flags?.echoes?.cardType === "duelExchange" && m.flags?.echoes?.duelId === duelId
            ).length,
          chatAfterR1.duelId
        );
        expect(chatAfterR2).toBe(1);
      }

      gmErrors.assertNoErrors("phase-h3-gm");
      pAErrors.assertNoErrors("phase-h3-playerA");
      pBErrors.assertNoErrors("phase-h3-playerB");
      specErrors.assertNoErrors("phase-h3-spectator");
    } finally {
      await gmPage.evaluate(async () => {
        await game.echoes?.gmCancelOrCloseDuel?.({ clear: true });
      }).catch(() => {});
      await Promise.all([
        playerAContext.close().catch(() => {}),
        playerBContext.close().catch(() => {}),
        spectatorContext.close().catch(() => {})
      ]);
      if (createdUserIds.length) {
        await gmPage.evaluate(async (ids) => {
          for (const id of ids) {
            await game.users.get(id)?.delete();
          }
        }, createdUserIds).catch(() => {});
      }
      await cleanupE2EDocuments(gmPage, { actorIds: createdActorIds, clearMessages: true }).catch(() => {});
      await gmContext.close().catch(() => {});
    }
  });
});
