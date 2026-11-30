import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  openActorSheet,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

const EVIDENCE_DIR = path.resolve("docs/evidence/v1.0.0-rc.1");

async function assertHeartInsideButton(btnLocator, label) {
  const geom = await btnLocator.evaluate((btn) => {
    const icon = btn.querySelector('[data-testid="death-save-heart-icon"]');
    const b = btn.getBoundingClientRect();
    const i = icon ? icon.getBoundingClientRect() : null;
    return {
      btn: { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height },
      icon: i ? { left: i.left, right: i.right, top: i.top, bottom: i.bottom, width: i.width, height: i.height } : null,
      overflowX: btn.scrollWidth - btn.clientWidth,
      overflowY: btn.scrollHeight - btn.clientHeight
    };
  });
  expect(geom.icon, `${label}: ícone de coração ausente`).toBeTruthy();
  expect(geom.icon.width, `${label}: largura do ícone`).toBeGreaterThan(4);
  expect(geom.icon.height, `${label}: altura do ícone`).toBeGreaterThan(4);
  expect(geom.icon.left, `${label}: vazamento à esquerda`).toBeGreaterThanOrEqual(geom.btn.left - 0.5);
  expect(geom.icon.right, `${label}: vazamento à direita`).toBeLessThanOrEqual(geom.btn.right + 0.5);
  expect(geom.icon.top, `${label}: vazamento no topo`).toBeGreaterThanOrEqual(geom.btn.top - 0.5);
  expect(geom.icon.bottom, `${label}: vazamento na base`).toBeLessThanOrEqual(geom.btn.bottom + 0.5);
  expect(geom.overflowX, `${label}: overflow horizontal do botão`).toBeLessThanOrEqual(2);
  expect(geom.overflowY, `${label}: overflow vertical do botão`).toBeLessThanOrEqual(2);
}

test.describe("Echoes v1.0 Gate G5 (Foundry v14) — Auditoria Visual do Coração Death Save e Evidências", () => {
  test("I1: ícone de coração do botão Death Save centralizado sem overflow em 100%, 125% e ficha estreita + screenshots de evidência", async ({ page }) => {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const pc = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente Visual G5`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 2, intellect: 2, presence: 1, spirit: 2 },
          skills: { melee: 3, ranged: 3, perception: 2 },
          downed: { active: true, lethal: true, reason: "rupture" },
          deathSaves: { successes: 1, failures: 2, stabilized: false, dead: false }
        }
      });
      const npc = await createTestActor(page, {
        name: `${E2E_PREFIX} Adversário Visual G5`,
        type: "npc",
        system: { initiativeBonus: 2, hp: { base: 3, value: 3, modifier: 0 } }
      });
      createdActorIds.push(pc.id, npc.id);

      await openActorSheet(page, pc.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();
      const dsBtn = sheet.locator('[data-testid="open-death-save"]');
      await expect(dsBtn).toBeVisible();

      // 1. Zoom 100% (ficha padrão)
      await assertHeartInsideButton(dsBtn, "Zoom 100%");
      await sheet.locator('[data-testid="consequences-bar"]').screenshot({
        path: path.join(EVIDENCE_DIR, "01-death-save-heart-100.png")
      });

      // 2. Zoom 125%
      await page.evaluate(() => {
        document.documentElement.style.zoom = "1.25";
      });
      await page.waitForTimeout(150);
      await assertHeartInsideButton(dsBtn, "Zoom 125%");
      await sheet.locator('[data-testid="consequences-bar"]').screenshot({
        path: path.join(EVIDENCE_DIR, "02-death-save-heart-125.png")
      });
      await page.evaluate(() => {
        document.documentElement.style.zoom = "1";
      });

      // 3. Ficha estreita (~700px)
      await page.evaluate((actorId) => {
        const a = game.actors.get(actorId);
        a?.sheet?.setPosition?.({ width: 700, height: 640 });
      }, pc.id);
      await page.waitForTimeout(150);
      await assertHeartInsideButton(dsBtn, "Ficha estreita 700px");

      // 4. Evidência: Ataque sem alvo + botão "Rolar dano" + Menu de contexto "Rerrolar (GM)"
      const chatBtn = page.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatBtn.isVisible().catch(() => false)) await chatBtn.click();

      const msgId = await page.evaluate(async (actorId) => {
        const a = game.actors.get(actorId);
        const [wep] = await a.createEmbeddedDocuments("Item", [
          {
            name: "Pistola Tática 9mm",
            type: "weapon",
            system: {
              category: "firearm",
              firearmSize: "short",
              range: "short",
              attributeId: "reflexes",
              skillId: "ranged",
              damageFormula: "2d6",
              flatDamageBonus: 0,
              damageType: "physical"
            }
          }
        ]);
        const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
        const res = await rollWeaponAttack(a, wep, { targetActor: null, targetRange: "short" });
        return res.message.id;
      }, pc.id);

      const attackLi = page.locator(`[data-message-id="${msgId}"]`);
      await expect(attackLi).toBeVisible();
      await attackLi.screenshot({
        path: path.join(EVIDENCE_DIR, "03-untargeted-attack-deferred-damage.png")
      });

      await attackLi.click({ button: "right" });
      await expect(page.locator("#context-menu")).toContainText("Rerrolar (GM)");
      await page.locator("#context-menu").screenshot({
        path: path.join(EVIDENCE_DIR, "04-gm-reroll-context-menu.png")
      });
      await page.keyboard.press("Escape");

      // 5. Evidência: Arena de Duelo 0/10 Momentum + marcos 3/5
      await page.evaluate(async ({ aId, bId }) => {
        const a = game.actors.get(aId);
        const b = game.actors.get(bId);
        await game.echoes.startDuelSession({ actorA: a, actorB: b, showToAll: false });
        await game.echoes.gmAdjustDuelState({ momentumA: 5, momentumB: 3, tensionA: 2, tensionB: 3 });
        game.echoes.openDuelArena();
      }, { aId: pc.id, bId: npc.id });

      const arena = page.locator("#echoes-duel-app");
      await expect(arena).toBeVisible();
      await arena.screenshot({
        path: path.join(EVIDENCE_DIR, "05-duel-10-momentum.png")
      });

      await page.evaluate(() => game.echoes.gmCancelOrCloseDuel({ clear: true }));

      expect(errors.consoleErrors, `Console errors: ${errors.consoleErrors.join("; ")}`).toEqual([]);
      expect(errors.pageErrors, `Page errors: ${errors.pageErrors.join("; ")}`).toEqual([]);
    } finally {
      await page.evaluate(() => {
        document.documentElement.style.zoom = "1";
        void game.echoes.gmCancelOrCloseDuel?.({ clear: true });
      }).catch(() => {});
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
