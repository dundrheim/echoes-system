import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  openActorSheet,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes v14 — Inventário, Armaduras, Rolagens 2d6 e Ataques no Chat", () => {
  test("cria equipamentos, equipa/desequipa armadura com recálculo de Defesa e executa rolagens/ataques", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const pc = await createTestActor(page, {
        name: `${E2E_PREFIX} Operativo Tactical`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
          skills: { ranged: 3, perception: 2 }
        }
      });
      createdActorIds.push(pc.id);

      await openActorSheet(page, pc.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();

      const physDefValue = sheet.locator(".echoes-header-metrics .echoes-metric-value").nth(0);
      await expect(physDefValue).toHaveText("11");

      // Vai para aba Inventário e cria Armadura, Equipamento e Arma pela UI
      await sheet.locator('nav.echoes-tabs [data-tab="inventory"]').click();
      await expect(sheet.locator('section.tab[data-tab="inventory"]')).toBeVisible();

      // Cria Armadura pela UI, configura +2 Defesa Física na ItemSheetV2 e aguarda persistência
      await sheet.locator('button[data-action="createItem"][data-type="armor"]').click();
      const armorSheet = page.locator(".echoes-item-sheet").last();
      await expect(armorSheet).toBeVisible();
      const armorRow = sheet.locator(".echoes-item-row", { hasText: `${E2E_PREFIX} Colete Balístico` });

      await armorSheet.locator('input[name="name"]').fill(`${E2E_PREFIX} Colete Balístico`);
      await armorSheet.locator('input[name="name"]').press("Enter");
      await expect(armorRow).toBeVisible();

      const physBonusInput = armorSheet.locator('input[name="system.physicalDefenseBonus"]');
      await physBonusInput.fill("2");
      await physBonusInput.press("Enter");
      await expect(armorRow).toContainText("+2");
      await armorSheet.locator('button[data-action="close"]').click();

      // Equipa Armadura -> Defesa Física sobe de 11 para 13
      await armorRow.locator('[data-action="toggleItemActive"]').click();
      await expect(physDefValue).toHaveText("13");

      // Desequipa -> Defesa Física volta para 11
      await armorRow.locator('[data-action="toggleItemActive"]').click();
      await expect(physDefValue).toHaveText("11");

      // Cria Equipamento pela UI e aguarda persistência antes de fechar ItemSheetV2
      await sheet.locator('button[data-action="createItem"][data-type="gear"]').click();
      const gearSheet = page.locator(".echoes-item-sheet").last();
      await expect(gearSheet).toBeVisible();
      await gearSheet.locator('input[name="name"]').fill(`${E2E_PREFIX} Kit Forense`);
      await gearSheet.locator('input[name="name"]').press("Enter");
      await expect(sheet.locator(".echoes-item-row", { hasText: `${E2E_PREFIX} Kit Forense` })).toBeVisible();
      await gearSheet.locator('button[data-action="close"]').click();

      // Cria Arma pela UI, aguarda persistência e equipa
      await sheet.locator('button[data-action="createItem"][data-type="weapon"]').click();
      const weaponSheet = page.locator(".echoes-item-sheet").last();
      await expect(weaponSheet).toBeVisible();
      const weaponRow = sheet.locator(".echoes-item-row", { hasText: `${E2E_PREFIX} Pistola 9mm` });

      await weaponSheet.locator('input[name="name"]').fill(`${E2E_PREFIX} Pistola 9mm`);
      await weaponSheet.locator('input[name="name"]').press("Enter");
      await expect(weaponRow).toBeVisible();

      await weaponSheet.locator('input[name="system.damageFormula"]').fill("2d4");
      await weaponSheet.locator('input[name="system.damageFormula"]').press("Enter");
      await expect(weaponRow).toContainText("2d4");
      await weaponSheet.locator('button[data-action="close"]').click();

      await weaponRow.locator('[data-action="toggleItemActive"]').click();

      // Garante aba Chat aberta na barra lateral
      const chatTabBtn = page.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTabBtn.isVisible().catch(() => false)) {
        await chatTabBtn.click();
      }

      // 1. Executa teste 2d6 via botão da Skill Pontaria
      await sheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      const beforeRollCards = await page.locator(".echoes-roll-card").count();
      await sheet.locator('button[data-action="rollSkill"][data-skill="ranged"]').click();

      const rollDialog = page.locator(".echoes-dialog").last();
      await expect(rollDialog).toBeVisible();
      await rollDialog.locator('button[data-action="roll"]').click();

      await expect(page.locator(".echoes-roll-card")).toHaveCount(beforeRollCards + 1);

      // 2. Executa rolagem de Iniciativa pelo cabeçalho permanente
      await sheet.locator('button[data-action="rollInitiative"]').click();
      await expect(page.locator(".echoes-roll-card")).toHaveCount(beforeRollCards + 2);

      // 3. Executa Ataque completo pela aba Inventário
      await sheet.locator('nav.echoes-tabs [data-tab="inventory"]').click();
      const beforeAttackCards = await page.locator(".echoes-attack-card").count();
      await weaponRow.locator('[data-action="attackWeapon"]').click();

      const attackDialog = page.locator(".echoes-dialog").last();
      await expect(attackDialog).toBeVisible();
      await attackDialog.locator('button[data-action="attack"]').click();

      await expect(page.locator(".echoes-attack-card")).toHaveCount(beforeAttackCards + 1);
      const lastAttackCard = page.locator(".echoes-attack-card").last();
      await expect(lastAttackCard).toContainText(`${E2E_PREFIX} Pistola 9mm`);

      errors.assertNoErrors("inventory-rolls-combat");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
