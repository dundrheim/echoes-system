import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes 3.1.2 (Foundry v14) — Guarda no Chat e Vantagem Tática no Forçar o Limite", () => {
  test("erro contra Guarda Aberta não exibe Restaurar Guarda Alta e Forçar o Limite permite gastar VT em vez de Lucidez", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    const createdMessageIds = [];

    try {
      const attacker = await createTestActor(page, {
        name: `${E2E_PREFIX} Atacante VT`,
        type: "character",
        system: {
          level: 3,
          attributes: { physical: 2, reflexes: 2, intellect: 2, presence: 1, spirit: 1 },
          skills: { melee: 1, investigation: 1 },
          lucidity: { value: 0, max: 10 }
        }
      });
      createdActorIds.push(attacker.id);

      const defender = await createTestActor(page, {
        name: `${E2E_PREFIX} Alvo Guarda Aberta`,
        type: "character",
        system: {
          level: 1,
          guard: { high: false, ignoreGuard: false }
        }
      });
      createdActorIds.push(defender.id);

      // 1. Concede VT ao atacante (com 0 Lucidez) e rola ataque errado (-100) contra alvo com Guarda Aberta
      const missMsgId = await page.evaluate(async ({ attackerId, defenderId }) => {
        const atkActor = game.actors.get(attackerId);
        const defActor = game.actors.get(defenderId);
        await game.echoes.grantBinaryTacticalAdvantage(atkActor, { opId: "e2e-vt-atk" });
        const [weapon] = await atkActor.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Lâmina Teste",
            type: "weapon",
            system: {
              category: "melee",
              range: "immediate",
              attributeId: "physical",
              skillId: "melee",
              damageFormula: "1d6",
              flatDamageBonus: 0,
              damageType: "physical"
            }
          }
        ]);
        const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
        const direct = await rollWeaponAttack(atkActor, weapon, {
          targetActor: defActor,
          situationalAttackBonus: -100
        });
        return direct?.message?.id ?? null;
      }, { attackerId: attacker.id, defenderId: defender.id });

      expect(missMsgId).toBeTruthy();
      createdMessageIds.push(missMsgId);

      // Abre aba de Chat e verifica o card do ataque errado (sem Restaurar Guarda Alta e com Forçar o Limite -> VT)
      await page.locator('[data-tab="chat"]').first().click();
      const missCard = page.locator(`#chat li.chat-message[data-message-id="${missMsgId}"]`);
      await expect(missCard).toBeVisible();
      await expect(missCard.locator('[data-testid="chat-apply-consequence"]')).toHaveCount(0);
      await expect(missCard).not.toContainText("Restaurar Guarda Alta");

      const guardStillOpen = await page.evaluate((id) => game.actors.get(id).system.guard.high, defender.id);
      expect(guardStillOpen).toBe(false);

      // Clica em Forçar o Limite no card de ataque e gasta VT (0 LUC), respeitando limite de 1 rerrolagem
      const atkRerollBtn = missCard.locator('[data-testid="chat-reroll-attack-pd"]');
      await expect(atkRerollBtn).toBeVisible();
      await atkRerollBtn.click();
      const atkVtBtn = page.locator('.echoes-dialog button[data-action="vt"]').last();
      await expect(atkVtBtn).toBeVisible();
      await atkVtBtn.click();
      await expect(missCard.locator('[data-testid="chat-reroll-attack-pd"]')).toHaveCount(0, { timeout: 10000 });

      const afterAtkState = await page.evaluate((attackerId) => {
        const a = game.actors.get(attackerId);
        return {
          hasVt: game.echoes.hasBinaryTacticalAdvantage(a),
          lucidity: a.system.lucidity.value
        };
      }, attacker.id);
      expect(afterAtkState.hasVt).toBe(false);
      expect(afterAtkState.lucidity).toBe(0);

      // 2. Concede 2 VTs ao atacante e dá 6 Lucidez para testar escolha explícita (-2 LUC vs 1 VT)
      const checkMsgId = await page.evaluate(async (attackerId) => {
        const atkActor = game.actors.get(attackerId);
        await atkActor.update({ "system.lucidity.value": 6 });
        await game.echoes.grantBinaryTacticalAdvantage(atkActor, { opId: "e2e-vt-1" });
        await game.echoes.grantBinaryTacticalAdvantage(atkActor, { opId: "e2e-vt-2" });
        const { rollCharacterCheck } = await import("/systems/echoes/module/services/rolls.mjs");
        const res = await rollCharacterCheck(atkActor, {
          attributeId: "intellect",
          skillId: "investigation",
          difficulty: 20
        });
        return res?.message?.id ?? null;
      }, attacker.id);

      expect(checkMsgId).toBeTruthy();
      createdMessageIds.push(checkMsgId);

      const vtCountBefore = await page.evaluate((id) => game.echoes.getTacticalAdvantageCount(game.actors.get(id)), attacker.id);
      expect(vtCountBefore).toBe(2);

      const checkCard = page.locator(`#chat li.chat-message[data-message-id="${checkMsgId}"]`);
      await expect(checkCard).toBeVisible();
      const rerollBtn = checkCard.locator('[data-testid="chat-reroll-pd"]');
      await expect(rerollBtn).toBeVisible();
      await expect(rerollBtn).toBeEnabled();

      // Clica em Forçar o Limite: ambos os botões (VT e Lucidez -2 LUC) devem aparecer; escolhe Lucidez (-2 LUC)
      await rerollBtn.click();
      const vtOptionBtn = page.locator('.echoes-dialog button[data-action="vt"]').last();
      const lucOptionBtn = page.locator('.echoes-dialog button[data-action="lucidity"]').last();
      await expect(vtOptionBtn).toBeVisible();
      await expect(lucOptionBtn).toBeVisible();
      await lucOptionBtn.click();

      // Aguarda conclusão do reroll no card (botão é removido após 1 reroll, Lucidez cai 6 -> 4 e 2 VTs permanecem intactas)
      await expect(checkCard.locator('[data-testid="chat-reroll-pd"]')).toHaveCount(0, { timeout: 10000 });

      const afterState = await page.evaluate((attackerId) => {
        const a = game.actors.get(attackerId);
        return {
          vtCount: game.echoes.getTacticalAdvantageCount(a),
          lucidity: a.system.lucidity.value
        };
      }, attacker.id);
      expect(afterState.vtCount).toBe(2);
      expect(afterState.lucidity).toBe(4);

      expect(errors.consoleErrors).toEqual([]);
      expect(errors.pageErrors).toEqual([]);
    } finally {
      await page.evaluate(async (msgIds) => {
        for (const id of msgIds) {
          await game.messages.get(id)?.delete().catch(() => {});
        }
      }, createdMessageIds);
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
