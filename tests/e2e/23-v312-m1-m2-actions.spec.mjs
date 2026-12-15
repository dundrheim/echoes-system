import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  openActorSheet,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes 3.1.2 M1/M2 (Foundry v14) — Renovação por Nível, Consumo de Principais e Exceções do Mestre", () => {
  test("renova 1/1/2/2/3 Principais nos níveis 1/4/5/9/10, consome no combate, preserva fora de combate e respeita autorização do GM", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    let createdCombatId = null;

    try {
      const levels = [1, 4, 5, 9, 10];
      const expectedTotals = { 1: 1, 4: 1, 5: 2, 9: 2, 10: 3 };
      const actorsByLevel = {};

      for (const lvl of levels) {
        const pc = await createTestActor(page, {
          name: `${E2E_PREFIX} Agente L${lvl}`,
          type: "character",
          system: {
            level: lvl,
            attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
            skills: { melee: 2, ranged: 2 }
          }
        });
        actorsByLevel[lvl] = pc.id;
        createdActorIds.push(pc.id);
      }

      // 1. Ataque fora de combate funciona sem consumir recursos de turno
      const oocRes = await page.evaluate(async (actorId) => {
        const actor = game.actors.get(actorId);
        const [weapon] = await actor.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Pistola L10",
            type: "weapon",
            system: {
              category: "firearm",
              firearmSize: "short",
              range: "short",
              attributeId: "reflexes",
              skillId: "ranged",
              damageFormula: "2d6",
              flatDamageBonus: 0,
              damageType: "physical",
              ammo: { usesAmmo: false }
            }
          }
        ]);
        return { weaponId: weapon.id, beforeUsed: actor.system.combatResources.mainUsed };
      }, actorsByLevel[10]);

      await openActorSheet(page, actorsByLevel[10]);
      const l10Sheet = page.locator(".echoes-character-sheet").last();
      await expect(l10Sheet).toBeVisible();
      await l10Sheet.locator(`[data-item-id="${oocRes.weaponId}"] [data-action="rollWeaponAttack"]`).click();
      const attackDialog = page.locator('[data-testid="attack-dialog"]');
      await expect(attackDialog).toBeVisible();
      await attackDialog.locator("..").getByRole("button", { name: /Rolar|Atacar|Confirmar/i }).first().click();

      const afterOocUsed = await page.evaluate((actorId) => game.actors.get(actorId).system.combatResources.mainUsed, actorsByLevel[10]);
      expect(afterOocUsed).toBe(oocRes.beforeUsed);

      // 2. Combate com os 5 níveis e verificação de renovação no Combat Tracker
      const combatSetup = await page.evaluate(async (idsByLevel) => {
        const combat = await foundry.documents.Combat.create({
          scene: canvas.scene?.id ?? null,
          active: true
        });
        await combat.activate();
        await ui.combat?.view?.(combat);

        const combatantPayloads = Object.entries(idsByLevel).map(([lvl, actorId], idx) => ({
          actorId,
          name: game.actors.get(actorId).name,
          initiative: 20 - idx
        }));
        const created = await combat.createEmbeddedDocuments("Combatant", combatantPayloads);
        await combat.startCombat();

        const byLevel = {};
        for (const [lvl, actorId] of Object.entries(idsByLevel)) {
          byLevel[lvl] = created.find((c) => c.actorId === actorId).id;
        }
        return { combatId: combat.id, combatantsByLevel: byLevel };
      }, actorsByLevel);
      createdCombatId = combatSetup.combatId;

      // Avança turnos e valida mainTotal para 1, 4, 5, 9, 10
      for (const lvl of levels) {
        const cid = combatSetup.combatantsByLevel[lvl];
        const state = await page.evaluate(async ({ combatId, combatantId }) => {
          const combat = game.combats.get(combatId);
          const idx = combat.turns.findIndex((c) => c.id === combatantId);
          await combat.update({ turn: idx });
          const c = combat.combatants.get(combatantId);
          return {
            flag: c.getFlag("echoes", "resources"),
            actorProj: c.actor.system.combatResources
          };
        }, { combatId: createdCombatId, combatantId: cid });

        expect(state.flag.mainTotal).toBe(expectedTotals[lvl]);
        expect(state.flag.mainUsed).toBe(0);
        expect(state.actorProj.mainTotal).toBe(expectedTotals[lvl]);
      }

      // 3. No turno do L10, gasta 3 Principais (1/3 -> 2/3 -> 3/3), 4ª bloqueia e GM override permite
      const l10Cid = combatSetup.combatantsByLevel[10];
      await expect(l10Sheet.locator('[data-resource="mainActionUsed"]')).toContainText("(0/3)");

      // Abrir Painel Tático e validar exibição (0/3)
      await l10Sheet.locator('[data-testid="pc-open-tactical"]').click();
      const panel = page.locator("#echoes-tactical-panel");
      await expect(panel.locator(`[data-testid="tactical-res-action-${l10Cid}"]`)).toContainText("(0/3)");

      // Gasta 3 ações via ataques confirmados
      for (let i = 1; i <= 3; i++) {
        await l10Sheet.locator(`[data-item-id="${oocRes.weaponId}"] [data-action="rollWeaponAttack"]`).click();
        await expect(attackDialog).toBeVisible();
        await attackDialog.locator("..").getByRole("button", { name: /Rolar|Atacar|Confirmar/i }).first().click();
        await expect(panel.locator(`[data-testid="tactical-res-action-${l10Cid}"]`)).toContainText(`(${i}/3)`);
      }

      // 4. Ataque fora do turno (ou sem ações): aviso + override GM e autorização no Painel Tático
      await l10Sheet.locator(`[data-item-id="${oocRes.weaponId}"] [data-action="rollWeaponAttack"]`).click();
      await expect(page.locator('[data-testid="attack-action-blocked-warning"]')).toBeVisible();
      await expect(page.locator('[data-testid="attack-gm-action-override"]')).toBeVisible();
      await page.locator('[data-testid="attack-gm-action-override"]').check();
      await attackDialog.locator("..").getByRole("button", { name: /Rolar|Atacar|Confirmar/i }).first().click();

      // Autorização extraordinária no Painel Tático
      await panel.locator(`[data-testid="tactical-gm-auth-${l10Cid}"]`).click();
      await expect(panel.locator(`[data-testid="tactical-gm-auth-${l10Cid}"]`)).toHaveClass(/echoes-btn-primary/);

      errors.assertNoErrors("v312-m1-m2-actions");
    } finally {
      await cleanupE2EDocuments(page, {
        actorIds: createdActorIds,
        combatIds: createdCombatId ? [createdCombatId] : []
      });
    }
  });
});
