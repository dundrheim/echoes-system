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
      await l10Sheet.locator('[data-testid="pc-tab-inventory"]').click();
      await l10Sheet.locator(`[data-item-id="${oocRes.weaponId}"] [data-action="attackWeapon"]`).click();
      const attackDialog = page.locator('[data-testid="attack-dialog"]');
      await expect(attackDialog).toBeVisible();
      await page.locator('.echoes-dialog button[data-action="attack"]').last().click();
      await expect(attackDialog).toBeHidden();

      const afterOocUsed = await page.evaluate((actorId) => game.actors.get(actorId).system.combatResources.mainUsed, actorsByLevel[10]);
      expect(afterOocUsed).toBe(oocRes.beforeUsed);

      // 2. Combate com os 5 níveis e verificação de renovação no Combat Tracker
      const combatSetup = await page.evaluate(async (idsByLevel) => {
        for (const old of Array.from(game.combats ?? [])) {
          if (old.combatants.some((cb) => String(cb.name || "").startsWith("[E2E]"))) {
            await old.delete();
          }
        }
        const combat = await foundry.documents.Combat.create({
          scene: canvas.scene?.id ?? null,
          active: true
        });
        await combat.activate();
        if (ui.combat) {
          ui.combat.viewed = combat;
          ui.combat.render();
        }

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
        await page.evaluate(async ({ combatId, combatantId }) => {
          const combat = game.combats.get(combatId);
          const idx = combat.turns.findIndex((c) => c.id === combatantId);
          if (combat.turn !== idx) {
            await combat.update({ turn: idx });
          }
        }, { combatId: createdCombatId, combatantId: cid });

        await expect.poll(async () => {
          return page.evaluate(({ combatId, combatantId }) => {
            const c = game.combats.get(combatId)?.combatants.get(combatantId);
            return c?.getFlag("echoes", "resources")?.mainTotal ?? null;
          }, { combatId: createdCombatId, combatantId: cid });
        }, { timeout: 10_000 }).toBe(expectedTotals[lvl]);

        const state = await page.evaluate(({ combatId, combatantId }) => {
          const c = game.combats.get(combatId).combatants.get(combatantId);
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
      await l10Sheet.locator('[data-testid="pc-tactical-popover-trigger"]').click();
      await l10Sheet.locator('[data-testid="pc-open-tactical"]').click();
      const panel = page.locator("#echoes-tactical-panel");
      await expect(panel.locator(`[data-testid="tactical-res-action-${l10Cid}"]`)).toContainText("(0/3)");

      // Gasta 3 ações via ataques confirmados
      for (let i = 1; i <= 3; i++) {
        await page.evaluate((id) => game.actors.get(id).sheet.bringToFront(), actorsByLevel[10]);
        await l10Sheet.locator(`[data-item-id="${oocRes.weaponId}"] [data-action="attackWeapon"]`).click();
        await expect(attackDialog).toBeVisible();
        await page.locator('.echoes-dialog button[data-action="attack"]').last().click();
        await expect(attackDialog).toBeHidden();
        await expect(panel.locator(`[data-testid="tactical-res-action-${l10Cid}"]`)).toContainText(`(${i}/3)`);
      }

      // 4. Ataque fora do turno (ou sem ações): aviso + override GM e autorização no Painel Tático
      await page.evaluate((id) => game.actors.get(id).sheet.bringToFront(), actorsByLevel[10]);
      await l10Sheet.locator(`[data-item-id="${oocRes.weaponId}"] [data-action="attackWeapon"]`).click();
      await expect(page.locator('[data-testid="attack-action-blocked-warning"]')).toBeVisible();
      await expect(page.locator('[data-testid="attack-gm-action-override"]')).toBeVisible();
      await page.locator('[data-testid="attack-gm-action-override"]').check();
      await page.locator('.echoes-dialog button[data-action="attack"]').last().click();
      await expect(attackDialog).toBeHidden();

      // Autorização extraordinária no Painel Tático
      await page.evaluate(() => foundry.applications.instances.get("echoes-tactical-panel")?.bringToFront());
      await panel.locator(`[data-testid="tactical-gm-auth-${l10Cid}"]`).click();
      await expect(panel.locator(`[data-testid="tactical-gm-auth-${l10Cid}"]`)).toHaveClass(/echoes-btn-primary/);

      // 5. M4: Recompor Guarda Aberta em combate consome 1 Ação Principal e restaura Guarda Alta
      const recomporRes = await page.evaluate(async ({ actorId, combatId, combatantId }) => {
        const actor = game.actors.get(actorId);
        const combat = game.combats.get(combatId);
        const combatant = combat.combatants.get(combatantId);
        await actor.update({ "system.guard.high": false });
        const cur = combatant.getFlag("echoes", "resources");
        await combatant.setFlag("echoes", "resources", { ...cur, mainUsed: 0, mainActionUsed: false });
        const { performRecoverGuardAction } = await import("/systems/echoes/module/services/tactics.mjs");
        const res = await performRecoverGuardAction(actor, { combat, combatant });
        return {
          recovered: Boolean(res?.recovered),
          guardHigh: actor.system.guard.high,
          mainUsed: combatant.getFlag("echoes", "resources").mainUsed
        };
      }, { actorId: actorsByLevel[10], combatId: createdCombatId, combatantId: l10Cid });
      expect(recomporRes).toEqual({ recovered: true, guardHigh: true, mainUsed: 1 });

      errors.assertNoErrors("v312-m1-m2-actions");
    } finally {
      if (createdCombatId) {
        await page.evaluate(async (cid) => {
          await game.combats.get(cid)?.delete();
        }, createdCombatId).catch(() => {});
      }
      await cleanupE2EDocuments(page, {
        actorIds: createdActorIds
      });
    }
  });
});
