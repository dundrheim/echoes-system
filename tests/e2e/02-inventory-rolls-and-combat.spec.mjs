import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  openActorSheet,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes v0.3 (Foundry v14) — Inventário, Armaduras nos Limiares, Engajamento e Ataques", () => {
  test("equipa/desequipa armadura alterando Limiares (nunca Defesa), aplica preset v0.3 e executa rolagens/ataques", async ({ page }) => {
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

      const physDefValue = sheet.locator('[data-testid="pc-defense-physical-value"]');
      const physThresholds = sheet.locator('[data-testid="pc-thresholds-physical"]');
      await expect(physDefValue).toHaveText("11");
      await expect(physThresholds).toContainText("8");
      await expect(physThresholds).toContainText("11");
      await expect(physThresholds).toContainText("14");
      await expect(physThresholds).toContainText("17");

      // Vai para aba Inventário
      await sheet.locator('nav.echoes-tabs [data-tab="inventory"]').click();
      await expect(sheet.locator('section.tab[data-tab="inventory"]')).toBeVisible();

      // Cria Armadura v0.3 (+2 Limiares Físicos)
      await sheet.locator('button[data-action="createItem"][data-type="armor"]').click();
      const armorSheet = page.locator(".echoes-item-sheet").last();
      await expect(armorSheet).toBeVisible();
      const armorRow = sheet.locator(".echoes-item-row", { hasText: `${E2E_PREFIX} Colete Balístico` });

      await armorSheet.locator('input[name="name"]').fill(`${E2E_PREFIX} Colete Balístico`);
      await armorSheet.locator('input[name="name"]').press("Enter");
      await expect(armorRow).toBeVisible();

      const physBonusInput = armorSheet.locator('input[name="system.physicalThresholdBonus"]');
      await physBonusInput.fill("2");
      await physBonusInput.press("Enter");
      await expect(armorRow).toContainText("+2");
      await armorSheet.locator('button[data-action="close"]').click();

      // Equipa Armadura -> Defesa Física PERMANECE 11; Limiares Físicos sobem +2 (10 / 13 / 16 / 19)
      await armorRow.locator('[data-action="toggleItemActive"]').click();
      await expect(physDefValue).toHaveText("11");
      await expect(physThresholds).toContainText("10");
      await expect(physThresholds).toContainText("13");
      await expect(physThresholds).toContainText("16");
      await expect(physThresholds).toContainText("19");

      // Desequipa -> Limiares Físicos voltam para 8 / 11 / 14 / 17 e Defesa continua 11
      await armorRow.locator('[data-action="toggleItemActive"]').click();
      await expect(physDefValue).toHaveText("11");
      await expect(physThresholds).toContainText("8");
      await expect(physThresholds).toContainText("17");

      // Cria Equipamento pela UI
      await sheet.locator('button[data-action="createItem"][data-type="gear"]').click();
      const gearSheet = page.locator(".echoes-item-sheet").last();
      await expect(gearSheet).toBeVisible();
      await gearSheet.locator('input[name="name"]').fill(`${E2E_PREFIX} Kit Forense`);
      await gearSheet.locator('input[name="name"]').press("Enter");
      await expect(sheet.locator(".echoes-item-row", { hasText: `${E2E_PREFIX} Kit Forense` })).toBeVisible();
      await gearSheet.locator('button[data-action="close"]').click();

      // Cria Arma e aplica preset oficial v0.3 (Pistola de Serviço: 2d8, short firearm)
      await sheet.locator('button[data-action="createItem"][data-type="weapon"]').click();
      const weaponSheet = page.locator(".echoes-item-sheet").last();
      await expect(weaponSheet).toBeVisible();

      await weaponSheet.locator('[data-testid="weapon-preset-select"]').selectOption("servicePistol");
      await weaponSheet.locator('[data-testid="weapon-apply-preset"]').click();
      await expect(weaponSheet.locator('input[name="name"]')).toHaveValue("Pistola de Serviço");
      await expect(weaponSheet.locator('input[name="system.damageFormula"]')).toHaveValue("2d8");
      await expect(weaponSheet.locator('[data-testid="weapon-firearm-size"]')).toHaveValue("short");

      await weaponSheet.locator('input[name="name"]').fill(`${E2E_PREFIX} Pistola 9mm`);
      await weaponSheet.locator('input[name="name"]').press("Enter");
      const weaponRow = sheet.locator(".echoes-item-row", { hasText: `${E2E_PREFIX} Pistola 9mm` });
      await expect(weaponRow).toBeVisible();
      await expect(weaponRow).toContainText("2d8");
      await weaponSheet.locator('button[data-action="close"]').click();

      // Garante aba Chat aberta na barra lateral
      const chatTabBtn = page.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTabBtn.isVisible().catch(() => false)) {
        await chatTabBtn.click();
      }

      // 1. Teste 2d6 via botão da Skill Pontaria
      await sheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      const beforeRollCards = await page.locator(".echoes-roll-card").count();
      await sheet.locator('button[data-action="rollSkill"][data-skill="ranged"]').click();

      const rollDialog = page.locator(".echoes-dialog").last();
      await expect(rollDialog).toBeVisible();
      await rollDialog.locator('button[data-action="roll"]').click();
      await expect(page.locator(".echoes-roll-card")).toHaveCount(beforeRollCards + 1);

      // 2. Iniciativa pelo cabeçalho permanente
      await sheet.locator('button[data-action="rollInitiative"]').click();
      await expect(page.locator(".echoes-roll-card")).toHaveCount(beforeRollCards + 2);

      // 3. Ataque com disparo Engajado (-1 para pistola curta)
      await sheet.locator('nav.echoes-tabs [data-tab="inventory"]').click();
      const beforeAttackCards = await page.locator(".echoes-attack-card").count();
      await weaponRow.locator('[data-action="attackWeapon"]').click();

      const attackDialog = page.locator(".echoes-dialog").last();
      await expect(attackDialog).toBeVisible();
      await attackDialog.locator('[data-testid="attack-engaged-checkbox"]').check();
      await expect(attackDialog.locator("[data-attack-preview]")).toContainText("- 1");
      await attackDialog.locator('button[data-action="attack"]').click();

      await expect(page.locator(".echoes-attack-card")).toHaveCount(beforeAttackCards + 1);
      const lastAttackCard = page.locator(".echoes-attack-card").last();
      await expect(lastAttackCard).toContainText(`${E2E_PREFIX} Pistola 9mm`);
      await expect(lastAttackCard).toContainText("-1");

      errors.assertNoErrors("inventory-rolls-combat-v03");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
