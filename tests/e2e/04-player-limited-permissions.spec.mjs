import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  openActorSheet,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes v14 — Permissões de Jogador (TestBotGM + TestBotPlayer)", () => {
  test("TestBotPlayer com permissão LIMITED vê apenas aba Bio no PC e apenas descrição pública no NPC", async ({ browser }) => {
    const gmContext = await browser.newContext();
    const playerContext = await browser.newContext();
    const gmPage = await gmContext.newPage();
    const playerPage = await playerContext.newPage();

    const gmErrors = attachErrorCollectors(gmPage);
    const playerErrors = attachErrorCollectors(playerPage);

    const createdActorIds = [];

    try {
      await loginToFoundryWorld(gmPage, {
        desiredUser: process.env.FOUNDRY_USER || "TestBotGM",
        password: process.env.FOUNDRY_PASSWORD || ""
      });

      const playerMeta = await loginToFoundryWorld(playerPage, {
        desiredUser: process.env.FOUNDRY_PLAYER_USER || "TestBotPlayer",
        password: process.env.FOUNDRY_PLAYER_PASSWORD || ""
      });
      expect(playerMeta.isGM).toBe(false);

      // GM cria PC e NPC com ownership LIMITED (1) para TestBotPlayer
      const created = await gmPage.evaluate(
        async ({ prefix, playerId }) => {
          const pc = await foundry.documents.Actor.create({
            name: `${prefix} Agente Restrito`,
            type: "character",
            ownership: { default: 0, [playerId]: CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED },
            system: {
              bio: { alias: "Sigilo", division: "MI13" },
              attributes: { physical: 2, reflexes: 3, spirit: 2 }
            }
          });
          const npc = await foundry.documents.Actor.create({
            name: `${prefix} Entidade Secreta`,
            type: "npc",
            ownership: { default: 0, [playerId]: CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED },
            system: {
              npc: {
                category: "boss",
                creatureType: "Anomalia",
                description: "Sombra visível em câmeras.",
                gmNotes: "SEGREDO_GM_NAO_VAZAR"
              },
              defenses: { physical: 15, mental: 14 }
            }
          });
          return { pcId: pc.id, npcId: npc.id };
        },
        { prefix: E2E_PREFIX, playerId: playerMeta.userId }
      );
      createdActorIds.push(created.pcId, created.npcId);

      // Aguarda sincronização dos documentos no cliente do TestBotPlayer
      await playerPage.waitForFunction(
        ({ pcId, npcId }) => Boolean(game.actors.get(pcId) && game.actors.get(npcId)),
        created,
        { timeout: 15_000 }
      );

      // 1. TestBotPlayer abre ficha PC com LIMITED -> vê APENAS aba Bio, sem métricas mecânicas
      await openActorSheet(playerPage, created.pcId);
      const pcSheet = playerPage.locator(".echoes-character-sheet").last();
      await expect(pcSheet).toBeVisible();

      const visibleTabs = pcSheet.locator('nav.echoes-tabs [data-tab]');
      await expect(visibleTabs).toHaveCount(1);
      await expect(visibleTabs.first()).toHaveAttribute("data-tab", "bio");
      await expect(pcSheet.locator('section.tab[data-tab="bio"]')).toBeVisible();
      await expect(pcSheet.locator('section.tab[data-tab="stats"]')).toHaveCount(0);
      await expect(pcSheet.locator('section.tab[data-tab="gifts"]')).toHaveCount(0);
      await expect(pcSheet.locator('section.tab[data-tab="inventory"]')).toHaveCount(0);
      await expect(pcSheet.locator(".echoes-header-metrics")).toHaveCount(0);
      await expect(pcSheet.locator(".echoes-determination")).toHaveCount(0);

      // 2. TestBotPlayer abre ficha NPC com LIMITED -> sem defesas nem notas do GM no DOM
      await openActorSheet(playerPage, created.npcId);
      const npcSheet = playerPage.locator(".echoes-npc-sheet").last();
      await expect(npcSheet).toBeVisible();
      await expect(npcSheet.locator('textarea[name="system.npc.description"]')).toHaveValue("Sombra visível em câmeras.");
      await expect(npcSheet.locator('input[name="system.defenses.physical"]')).toHaveCount(0);
      await expect(npcSheet.locator('textarea[name="system.npc.gmNotes"]')).toHaveCount(0);
      const npcHtml = await npcSheet.innerHTML();
      expect(npcHtml).not.toContain("SEGREDO_GM_NAO_VAZAR");

      gmErrors.assertNoErrors("gm-limited-test");
      playerErrors.assertNoErrors("player-limited-test");
    } finally {
      await cleanupE2EDocuments(gmPage, { actorIds: createdActorIds }).catch(() => {});
      await gmContext.close();
      await playerContext.close();
    }
  });
});
