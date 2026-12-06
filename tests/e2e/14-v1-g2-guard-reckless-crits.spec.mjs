import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  openActorSheet,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes v1.0 Gate G2 (Foundry v14) — Guarda Alta, Ataque Inconsequente e Críticos Naturais 2d6", () => {
  test("Guarda Alta (abrir, garantir Maior no 2º acerto, restaurar em erro), Ataque Inconsequente (cancelar preserva Guarda; rolar abre; desabilitado quando Aberta) e settings 6,6/1,1", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const attacker = await createTestActor(page, {
        name: `${E2E_PREFIX} Atacante G2`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 6, intellect: 1, presence: 1, spirit: 1 },
          skills: { melee: 6, perception: 2 }
        }
      });
      const defender = await createTestActor(page, {
        name: `${E2E_PREFIX} Defensor G2`,
        type: "character",
        system: {
          attributes: { physical: 3, reflexes: 1, intellect: 1, presence: 1, spirit: 1 },
          skills: { perception: 1 }
        }
      });
      createdActorIds.push(attacker.id, defender.id);

      // Verifica configurações de mundo registradas no Foundry v14
      const settingsCheck = await page.evaluate(() => ({
        recklessDefault: game.settings.get("echoes", "recklessAttackBonus"),
        critDiceDefault: game.settings.get("echoes", "naturalCritBonusDice")
      }));
      expect(settingsCheck.recklessDefault).toBe(2);
      expect(settingsCheck.critDiceDefault).toBe(1);

      // Cria arma branca para o atacante
      const weaponId = await page.evaluate(async (attackerId) => {
        const atk = game.actors.get(attackerId);
        const [wep] = await atk.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Bastão G2",
            type: "weapon",
            system: {
              category: "melee",
              range: "immediate",
              attributeId: "reflexes",
              skillId: "melee",
              damageFormula: "1d6",
              flatDamageBonus: 0,
              damageType: "physical"
            }
          }
        ]);
        return wep.id;
      }, attacker.id);

      // 1. Abrir diálogo de ataque, marcar Ataque Inconsequente e CANCELAR -> Guarda do atacante PERMANECE ALTA!
      await openActorSheet(page, attacker.id);
      const atkSheet = page.locator(".echoes-character-sheet").last();
      await expect(atkSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Alta");
      await atkSheet.locator('[data-testid="pc-tab-inventory"]').click();
      await atkSheet.locator(`[data-action="attackWeapon"][data-item-id="${weaponId}"]`).click();

      const dlgCancel = page.locator(".echoes-dialog").last();
      await expect(dlgCancel.locator('[data-testid="attack-reckless-checkbox"]')).toBeEnabled();
      await dlgCancel.locator('[data-testid="attack-reckless-checkbox"]').check();
      // Prévia do ataque inclui +2 (2d6 + 12 + 2), dano NÃO ganha +2 fixo
      await expect(dlgCancel.locator("[data-attack-preview]")).toHaveText("2d6 + 12 + 2");
      await expect(dlgCancel.locator("[data-damage-preview]")).toHaveText("1d6");
      await dlgCancel.locator('button[data-action="cancel"]').click();

      // Guarda do atacante continua Alta após cancelar!
      await expect(atkSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Alta");

      // 2. Abrir diálogo novamente, marcar Ataque Inconsequente e ROLAR -> Guarda do atacante vira ABERTA e tag aparece no chat!
      const chatTabBtn = page.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTabBtn.isVisible().catch(() => false)) await chatTabBtn.click();

      await atkSheet.locator(`[data-action="attackWeapon"][data-item-id="${weaponId}"]`).click();
      const dlgRoll = page.locator(".echoes-dialog").last();
      await dlgRoll.locator('[data-testid="attack-reckless-checkbox"]').check();
      await dlgRoll.locator('button[data-action="attack"]').click();

      await expect(atkSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Aberta");
      await expect(page.locator('[data-testid="chat-reckless-tag"]').last()).toContainText("Inconsequente +2");

      // 3. Reabrir diálogo enquanto Guarda está Aberta -> checkbox Ataque Inconsequente está DESABILITADO!
      await atkSheet.locator(`[data-action="attackWeapon"][data-item-id="${weaponId}"]`).click();
      const dlgDisabled = page.locator(".echoes-dialog").last();
      await expect(dlgDisabled.locator('[data-testid="attack-reckless-checkbox"]')).toBeDisabled();
      await dlgDisabled.locator('button[data-action="cancel"]').click();

      // 4. Sequência real de Guarda Alta no Defensor via applyV1DamagePlan + persistência + erro restaurando Guarda
      const guardFlow = await page.evaluate(async (defenderId) => {
        const def = game.actors.get(defenderId);
        const { applyV1DamagePlan } = await import("/systems/echoes/module/services/consequences.mjs");

        // Acerto 1 abaixo de Maior -> abre Guarda (3/3 PV)
        const p1 = applyV1DamagePlan({
          hp: { base: def.system.hp.base, value: def.system.hp.value, max: def.system.derived.hp.max },
          guard: def.system.guard,
          tier: "belowMajor",
          hit: true,
          attackId: "g2-hit-1"
        });
        await def.update({ "system.hp.value": p1.hpAfter, "system.guard.high": p1.guardAfter });
        const after1 = { hp: def.system.hp.value, guardHigh: def.system.guard.high };

        // Acerto 2 abaixo de Maior com Guarda Aberta -> garante Maior (-1 PV => 2/3) e restaura Guarda Alta!
        const p2 = applyV1DamagePlan({
          hp: { base: def.system.hp.base, value: def.system.hp.value, max: def.system.derived.hp.max },
          guard: def.system.guard,
          tier: "belowMajor",
          hit: true,
          attackId: "g2-hit-2"
        });
        await def.update({ "system.hp.value": p2.hpAfter, "system.guard.high": p2.guardAfter });
        const after2 = { hp: def.system.hp.value, guardHigh: def.system.guard.high };

        // Abre novamente e recebe ERRO -> restaura Guarda Alta sem perder PV!
        await def.update({ "system.guard.high": false });
        const p3 = applyV1DamagePlan({
          hp: { base: def.system.hp.base, value: def.system.hp.value, max: def.system.derived.hp.max },
          guard: def.system.guard,
          tier: "belowMajor",
          hit: false,
          attackId: "g2-miss-3"
        });
        await def.update({ "system.hp.value": p3.hpAfter, "system.guard.high": p3.guardAfter });
        const after3 = { hp: def.system.hp.value, guardHigh: def.system.guard.high };

        return { after1, after2, after3 };
      }, defender.id);

      expect(guardFlow.after1).toEqual({ hp: 5, guardHigh: false });
      expect(guardFlow.after2).toEqual({ hp: 4, guardHigh: true });
      expect(guardFlow.after3).toEqual({ hp: 4, guardHigh: true });

      expect(errors.consoleErrors, `Console errors: ${errors.consoleErrors.join("; ")}`).toEqual([]);
      expect(errors.pageErrors, `Page errors: ${errors.pageErrors.join("; ")}`).toEqual([]);
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
