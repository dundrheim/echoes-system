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

test.describe("Echoes Fase E (Foundry v14) — Dons Completos (Múltiplos Dons, Ativações e Ataque Sobrenatural)", () => {
  test("dois Dons independentes (Supervelocidade + Superforça) coexistem sem empilhar Defesa, executam Manifestação reativa/narrativa e Ataque Sobrenatural", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const pc = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente Dual-Dom`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 2 },
          skills: { channeling: 3, perception: 2 }
        }
      });
      createdActorIds.push(pc.id);

      // Cria 2 Dons independentes + 4 Manifestações (passiva, duplicada menor, reativa/narrativa e ataque sobrenatural)
      const ids = await page.evaluate(async (actorId) => {
        const actor = game.actors.get(actorId);
        const createdGifts = await actor.createEmbeddedDocuments("Item", [
          {
            name: "Supervelocidade",
            type: "gift",
            system: {
              origin: "innate",
              concept: "Aceleração temporal localizada",
              domain: "Movimento e reflexos",
              activation: "Passivo / Reação",
              range: "Pessoal",
              duration: "Contínuo",
              limitations: "Consome calorias extremas",
              price: "Fadiga após cenas longas",
              degree: 3,
              active: true
            }
          },
          {
            name: "Superforça",
            type: "gift",
            system: {
              origin: "mutation",
              concept: "Densidade muscular anômala",
              domain: "Força física e impacto",
              activation: "Passivo / Ação",
              range: "Imediata",
              duration: "Cena",
              limitations: "Risco de destruir estruturas frágeis",
              price: "Descontrole sob estresse",
              degree: 3,
              active: true
            }
          }
        ]);
        const giftSpeed = createdGifts.find((g) => g.name === "Supervelocidade");
        const giftStrength = createdGifts.find((g) => g.name === "Superforça");

        const createdMans = await actor.createEmbeddedDocuments("Item", [
          {
            name: "Esquiva Sobrenatural",
            type: "manifestation",
            system: {
              schemaVersion: 2,
              giftId: giftSpeed.id,
              pmCost: 6,
              active: true,
              activation: "passive",
              description: "Esquiva acelerada (+2 Defesa Física).",
              effectInstances: [
                { id: "e_def2", type: "amplifyDefense", enabled: true, config: { defense: "physical", intensity: "major", bonus: 2 } },
                { id: "e_mob1", type: "enhancedMobility", enabled: true, config: { rangeBands: 1 } }
              ]
            }
          },
          {
            name: "Desvio Instantâneo",
            type: "manifestation",
            system: {
              schemaVersion: 2,
              giftId: giftSpeed.id,
              pmCost: 3,
              active: true,
              activation: "reaction",
              usesPerScene: 2,
              usesRemaining: 2,
              description: "Reage instantaneamente para escapar de perigo narrativo.",
              effectInstances: [
                { id: "e_tel", type: "teleportation", enabled: true, config: { range: "short", scope: "Linha de visão" } }
              ]
            }
          },
          {
            name: "Postura Blindada",
            type: "manifestation",
            system: {
              schemaVersion: 2,
              giftId: giftStrength.id,
              pmCost: 3,
              active: true,
              activation: "passive",
              description: "Bônus menor (+1 Defesa Física) que NÃO deve empilhar com +2.",
              effectInstances: [
                { id: "e_def1", type: "amplifyDefense", enabled: true, config: { defense: "physical", intensity: "minor", bonus: 1 } }
              ]
            }
          },
          {
            name: "Onda de Choque",
            type: "manifestation",
            system: {
              schemaVersion: 2,
              giftId: giftStrength.id,
              pmCost: 6,
              active: true,
              activation: "action",
              description: "Disparo cinético sobrenatural.",
              effectInstances: [
                {
                  id: "e_atk",
                  type: "supernaturalAttack",
                  enabled: true,
                  config: { damageType: "physical", damageFormula: "2d8", skillId: "channeling", range: "short", lethal: true }
                }
              ]
            }
          }
        ]);

        const mDodge = createdMans.find((m) => m.name === "Esquiva Sobrenatural");
        const mReflexReact = createdMans.find((m) => m.name === "Desvio Instantâneo");
        const mDupDef = createdMans.find((m) => m.name === "Postura Blindada");
        const mBlast = createdMans.find((m) => m.name === "Onda de Choque");

        return {
          giftSpeedId: giftSpeed.id,
          giftStrengthId: giftStrength.id,
          mDodgeId: mDodge.id,
          mReflexReactId: mReflexReact.id,
          mDupDefId: mDupDef.id,
          mBlastId: mBlast.id
        };
      }, pc.id);

      const chatTabBtn = page.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTabBtn.isVisible().catch(() => false)) {
        await chatTabBtn.click();
      }

      await openActorSheet(page, pc.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();

      // Defesa Física = 9 + 2 (Reflexos) + 2 (Esquiva Sobrenatural) = 13 (NUNCA 14)
      await expect(sheet.locator('[data-testid="pc-defense-physical-value"]')).toHaveText("13");

      // Abre aba Dons e valida Resumo de Efeitos Ativos + bônus suprimido + PM independentes (9/9 cada)
      await sheet.locator('nav.echoes-tabs [data-tab="gifts"]').click();
      await expect(sheet.locator('[data-testid="gifts-active-summary"]')).toBeVisible();
      await expect(sheet.locator('[data-testid="gift-summary-defensePhysical"]')).toContainText("+2");
      await expect(sheet.locator('[data-testid="gift-summary-mobility"]')).toContainText("+1");
      await expect(sheet.locator('[data-testid="gifts-suppressed-summary"]')).toContainText("Postura Blindada");

      // Expande ambos os Dons
      await sheet.locator(`[data-testid="gift-expand-${ids.giftSpeedId}"]`).click();
      await sheet.locator(`[data-testid="gift-expand-${ids.giftStrengthId}"]`).click();

      // 1. Aciona Manifestação REATIVA (Desvio Instantâneo): consome Reação + decrementa Usos 2 -> 1 + card no chat
      const beforeManCards = await page.locator('[data-testid="chat-manifestation-card"]').count();
      await sheet.locator(`[data-testid="gift-man-use-${ids.mReflexReactId}"]`).click();
      await expect(page.locator('[data-testid="chat-manifestation-card"]')).toHaveCount(beforeManCards + 1);
      await expect(sheet.locator(`[data-testid="gift-man-uses-${ids.mReflexReactId}"]`)).toContainText("1/2");

      const reactionUsed = await page.evaluate((id) => game.actors.get(id)?.system.combatResources.reactionUsed, pc.id);
      expect(reactionUsed).toBe(true);

      // Tentar usar novamente sem Reação disponível deve bloquear (não incrementa cards nem decrementa usos)
      await sheet.locator(`[data-testid="gift-man-use-${ids.mReflexReactId}"]`).click();
      await expect(page.locator('[data-testid="chat-manifestation-card"]')).toHaveCount(beforeManCards + 1);
      await expect(sheet.locator(`[data-testid="gift-man-uses-${ids.mReflexReactId}"]`)).toContainText("1/2");

      // 2. Aciona Manifestação de Ataque Sobrenatural (Onda de Choque) -> abre DialogV2 de Ataque v0.3 e rola!
      const beforeAtkCards = await page.locator(".echoes-attack-card").count();
      await sheet.locator(`[data-testid="gift-man-use-${ids.mBlastId}"]`).click();
      const atkDialog = page.locator(".echoes-dialog").last();
      await expect(atkDialog).toBeVisible();
      await atkDialog.locator('button[data-action="attack"]').click();
      await expect(page.locator(".echoes-attack-card")).toHaveCount(beforeAtkCards + 1);
      await expect(page.locator(".echoes-attack-card").last()).toContainText("Onda de Choque");

      // 3. Desativa Dom Supervelocidade -> Defesa Física cai de 13 para 12 (passa a valer +1 da Superforça)
      await sheet.locator(`article[data-gift-id="${ids.giftSpeedId}"] button[data-action="toggleItemActive"]`).first().click();
      await expect(sheet.locator('[data-testid="pc-defense-physical-value"]')).toHaveText("12");

      // 4. Recarrega (F5) e confirma persistência dos 2 Dons e 4 Manifestações sem perda de dados
      await reloadAndWaitReady(page);
      const persisted = await page.evaluate((id) => {
        const a = game.actors.get(id);
        return {
          gifts: a.items.filter((i) => i.type === "gift").length,
          mans: a.items.filter((i) => i.type === "manifestation").length,
          defPhys: a.system.derived.defenses.physical.total
        };
      }, pc.id);
      expect(persisted).toEqual({ gifts: 2, mans: 4, defPhys: 12 });

      errors.assertNoErrors("phase-e-gifts-complete");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
