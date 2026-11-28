import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  reloadAndWaitReady,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

const PLAYER_USER = process.env.FOUNDRY_PLAYER_USER || "TestBotPlayer";

test.describe("Echoes Fase G (Foundry v14) — Duelos 1.0 Multiplayer (Segredo, Revelação Simultânea, Reconexão e Golpe Decisivo)", () => {
  test("GM e Jogador concluem duelo completo em navegadores distintos sem vazamento de escolhas secretas, sobrevivem a F5 e executam Golpe Decisivo v0.3", async ({ browser }) => {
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

      const duelistA = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Duelista Player`,
        type: "character",
        ownership: { default: 0, [playerUserId]: 3 },
        system: {
          attributes: { physical: 3, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
          skills: { melee: 4, perception: 2 }
        }
      });
      const duelistB = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Rival GM`,
        type: "npc",
        system: {
          npc: { category: "boss", resistance: "severe" },
          defenses: { physical: 11, mental: 10 },
          initiativeBonus: 2
        }
      });
      createdActorIds.push(duelistA.id, duelistB.id);

      // Adiciona espada para o Golpe Decisivo Letal
      await gmPage.evaluate(async (id) => {
        const a = game.actors.get(id);
        await a.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Lâmina de Duelo",
            type: "weapon",
            system: {
              category: "melee",
              range: "immediate",
              attributeId: "physical",
              skillId: "melee",
              damageFormula: "2d6",
              flatDamageBonus: 1,
              damageType: "physical"
            }
          }
        ]);
      }, duelistA.id);

      // Jogador entra em seu próprio navegador
      await loginToFoundryWorld(playerPage, { desiredUser: PLAYER_USER });

      // GM abre Arena de Duelo (garantindo estado limpo) e inicia duelo A (Player) vs B (GM)
      await gmPage.evaluate(async () => {
        await game.echoes.gmCancelOrCloseDuel({ clear: true });
        game.echoes.openDuelArena();
      });
      const gmArena = gmPage.locator("#echoes-duel-app");
      await expect(gmArena.locator('[data-testid="duel-setup-panel"]')).toBeVisible();
      await gmArena.locator('[data-testid="duel-setup-actor-a"]').selectOption(duelistA.id);
      await gmArena.locator('[data-testid="duel-setup-actor-b"]').selectOption(duelistB.id);
      await gmArena.locator('[data-testid="duel-start-btn"]').click();

      await expect(gmArena.locator('[data-testid="duel-round-indicator"]')).toContainText("Troca 1");

      // Jogador abre Arena de Duelo em seu navegador e confirma sincronização
      await playerPage.evaluate(() => {
        game.echoes.openDuelArena();
      });
      const playerArena = playerPage.locator("#echoes-duel-app");
      await expect(playerArena.locator('[data-testid="duel-round-indicator"]')).toContainText("Troca 1");
      // Jogador vê controles para seu lado A, e NÃO vê controles para o lado B (do GM)
      await expect(playerArena.locator('[data-testid="duel-A-confirm"]')).toBeVisible();
      await expect(playerArena.locator('[data-testid="duel-B-confirm"]')).toHaveCount(0);

      // 1. SEGURANÇA: GM escolhe e trava lado B (Defensiva + Temerário/2) ANTES do Jogador escolher
      await gmArena.locator('[data-testid="duel-B-stance-defensive"]').click();
      await gmArena.locator('[data-testid="duel-B-bid-2"]').click();
      await gmArena.locator('[data-testid="duel-B-confirm"]').click();

      // Jogador vê apenas o cadeado ("Escolha travada em segredo"), ZERO vazamento da postura/aposta do GM!
      await expect(playerArena.locator('[data-testid="duel-locked-B"]')).toBeVisible();
      const leakedOnPlayer = await playerPage.evaluate(() => {
        const pub = game.settings.get("echoes", "activeDuelState");
        const panelBText = document.querySelector('#echoes-duel-app [data-testid="duel-choice-box-B"]')?.textContent || "";
        return {
          json: JSON.stringify(pub),
          panelBText
        };
      });
      expect(leakedOnPlayer.json).not.toContain("defensive");
      expect(leakedOnPlayer.json).not.toContain("stanceB");
      expect(leakedOnPlayer.json).not.toContain("bidB");
      expect(leakedOnPlayer.panelBText).not.toContain("Defensiva");
      expect(leakedOnPlayer.panelBText).not.toContain("Temerário");

      // 2. Jogador envia sua escolha secreta (Técnica + Temerário/2) via CONFIG.queries ponto-a-ponto ao GM!
      await playerArena.locator('[data-testid="duel-A-stance-technical"]').click();
      await playerArena.locator('[data-testid="duel-A-bid-2"]').click();
      await playerArena.locator('[data-testid="duel-A-confirm"]').click();

      // Ambos os navegadores recebem revelação simultânea da Troca 1 (Tensão vai para 3/6 cada) e avançam para Troca 2!
      await expect(gmArena.locator('[data-testid="duel-history-round-1"]')).toBeVisible();
      await expect(playerArena.locator('[data-testid="duel-history-round-1"]')).toBeVisible();
      await expect(playerArena.locator('[data-testid="duel-tension-A"]')).toHaveText("3");
      await expect(playerArena.locator('[data-testid="duel-tension-B"]')).toHaveText("3");

      // 3. RECONEXÃO (F5): Jogador recarrega o navegador no meio do duelo e reabre a Arena
      await reloadAndWaitReady(playerPage);
      await playerPage.evaluate(() => {
        game.echoes.openDuelArena();
      });
      await expect(playerArena.locator('[data-testid="duel-history-round-1"]')).toBeVisible();
      await expect(playerArena.locator('[data-testid="duel-tension-A"]')).toHaveText("3");

      // 4. Troca 2 (ambos Temerário/+2 -> Tensão sobe para 6/6, garantindo Golpe Decisivo ou Tiebreaker!)
      const statusBeforeR2 = await gmPage.evaluate(() => game.echoes.getActiveDuelState()?.status);
      if (statusBeforeR2 === "waiting") {
        await playerArena.locator('[data-testid="duel-A-stance-aggressive"]').click();
        await playerArena.locator('[data-testid="duel-A-bid-2"]').click();
        await playerArena.locator('[data-testid="duel-A-confirm"]').click();
        await expect(gmArena.locator('[data-testid="duel-locked-A"]')).toBeVisible();

        await gmArena.locator('[data-testid="duel-B-stance-technical"]').click();
        await gmArena.locator('[data-testid="duel-B-bid-2"]').click();
        await gmArena.locator('[data-testid="duel-B-confirm"]').click();
      }

      // Se cair em tiebreaker por dupla exposição empatada, GM resolve desempate
      await gmPage.waitForFunction(
        () => ["decisiveStrike", "tiebreaker"].includes(game.echoes.getActiveDuelState()?.status),
        null,
        { timeout: 15_000 }
      );
      const postR2Status = await gmPage.evaluate(() => game.echoes.getActiveDuelState()?.status);
      if (postR2Status === "tiebreaker") {
        await gmArena.locator('[data-testid="duel-run-tiebreaker"]').click();
      }

      // 5. Banner de Golpe Decisivo visível em ambos os navegadores!
      await expect(gmArena.locator('[data-testid="duel-decisive-banner"]')).toBeVisible();
      await expect(playerArena.locator('[data-testid="duel-decisive-banner"]')).toBeVisible();

      // 6. Testa integração do Golpe Decisivo Letal com o combate v0.3 (+2 acerto / +4 dano)
      await gmArena.locator('[data-testid="duel-decisive-lethal"]').click();
      const decisiveAtkDialog = gmPage.locator(".echoes-dialog").last();
      await expect(decisiveAtkDialog.locator('[data-testid="attack-dialog"]')).toBeVisible();
      await expect(decisiveAtkDialog.locator('input[name="situationalAttackBonus"]')).toHaveValue("2");
      await expect(decisiveAtkDialog.locator('input[name="situationalDamageBonus"]')).toHaveValue("4");
      await decisiveAtkDialog.locator('button[data-action="attack"]').click();

      // Duelo finalizado em ambos os navegadores!
      await expect(gmArena.locator('[data-testid="duel-status-badge"]')).toContainText("Finalizado");
      await expect(playerArena.locator('[data-testid="duel-status-badge"]')).toContainText("Finalizado");

      gmErrors.assertNoErrors("phase-g-duel-gm");
      playerErrors.assertNoErrors("phase-g-duel-player");
    } finally {
      await gmPage.evaluate(async () => {
        await game.echoes?.gmCancelOrCloseDuel?.({ clear: true });
      }).catch(() => {});
      await cleanupE2EDocuments(gmPage, { actorIds: createdActorIds }).catch(() => {});
      await playerContext.close();
      await gmContext.close();
    }
  });
});
