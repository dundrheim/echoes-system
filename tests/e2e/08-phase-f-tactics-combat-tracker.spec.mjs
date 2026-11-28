import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  openActorSheet,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes Fase F (Foundry v14) — Tática, Combat Tracker, Flanco (+1/+2), Reações, AoO, Corrida e Recuo", () => {
  test("3 agentes cercam um monstro (+2 Flanco automático no diálogo de ataque), executam AoO consumindo Reação, Corrida e Recuo Cuidadoso com reset de turno", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    let createdCombatId = null;

    try {
      const pc1 = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente Alfa`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
          skills: { melee: 3, perception: 2 }
        }
      });
      const pc2 = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente Bravo`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 1, intellect: 1, presence: 1, spirit: 1 },
          skills: { melee: 2, perception: 2 }
        }
      });
      const pc3 = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente Charlie`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
          skills: { melee: 2, perception: 1 }
        }
      });
      const monster = await createTestActor(page, {
        name: `${E2E_PREFIX} Aberração Chefe`,
        type: "npc",
        system: {
          npc: { category: "boss", resistance: "severe" },
          defenses: { physical: 11, mental: 10 },
          initiativeBonus: 2
        }
      });
      createdActorIds.push(pc1.id, pc2.id, pc3.id, monster.id);

      // Adiciona espada em Agente Alfa e cria um Combat ativo com os 4 combatentes (sem precisar depender de pixels de grid)
      const setup = await page.evaluate(
        async ({ p1, p2, p3, mob }) => {
          const a1 = game.actors.get(p1);
          const [sword] = await a1.createEmbeddedDocuments("Item", [
            {
              name: "[E2E] Espada Tática",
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

          const combat = await foundry.documents.Combat.create({
            scene: canvas.scene?.id ?? null,
            active: true
          });
          await combat.activate();
          await ui.combat?.view?.(combat);
          const combatants = await combat.createEmbeddedDocuments("Combatant", [
            { actorId: p1, name: a1.name },
            { actorId: p2, name: game.actors.get(p2).name },
            { actorId: p3, name: game.actors.get(p3).name },
            { actorId: mob, name: game.actors.get(mob).name }
          ]);
          await combat.rollAll();
          await combat.startCombat();

          const c1 = combatants.find((c) => c.actorId === p1);
          const c2 = combatants.find((c) => c.actorId === p2);
          const c3 = combatants.find((c) => c.actorId === p3);
          const cMob = combatants.find((c) => c.actorId === mob);

          return {
            combatId: combat.id,
            swordId: sword.id,
            c1: c1.id,
            c2: c2.id,
            c3: c3.id,
            cMob: cMob.id
          };
        },
        { p1: pc1.id, p2: pc2.id, p3: pc3.id, mob: monster.id }
      );
      createdCombatId = setup.combatId;

      // Abre o Painel Tático pelo botão na ficha do Agente Alfa
      await openActorSheet(page, pc1.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();
      await sheet.locator('[data-testid="pc-open-tactical"]').click();

      const panel = page.locator("#echoes-tactical-panel");
      await expect(panel.locator('[data-testid="tactical-panel-body"]')).toBeVisible();

      // 1. Engaja explicitamente 2 agentes no monstro -> Flanco +1
      await panel.locator('[data-testid="tactical-engage-a"]').selectOption(setup.c1);
      await panel.locator('[data-testid="tactical-engage-b"]').selectOption(setup.cMob);
      await panel.locator('[data-testid="tactical-engage-btn"]').click();
      await expect(panel.locator('[data-testid="tactical-engagements-list"]')).toContainText("Agente Alfa");

      await panel.locator('[data-testid="tactical-engage-a"]').selectOption(setup.c2);
      await panel.locator('[data-testid="tactical-engage-b"]').selectOption(setup.cMob);
      await panel.locator('[data-testid="tactical-engage-btn"]').click();
      await expect(panel.locator('[data-testid="tactical-engagements-list"]')).toContainText("Agente Bravo");

      await expect(panel.locator(`[data-testid="tactical-flank-badge-${setup.cMob}"]`)).toContainText("+1");

      // 2. Engaja 3º agente no monstro -> Flanco +2 (Superioridade Numérica!)
      await panel.locator('[data-testid="tactical-engage-a"]').selectOption(setup.c3);
      await panel.locator('[data-testid="tactical-engage-b"]').selectOption(setup.cMob);
      await panel.locator('[data-testid="tactical-engage-btn"]').click();

      await expect(panel.locator(`[data-testid="tactical-flank-badge-${setup.cMob}"]`)).toContainText("+2");

      // 3. Confirma que o diálogo de ataque de Agente Alfa contra o monstro pré-carrega Flanco +2 e Engajado!
      await page.evaluate(
        async ({ attackerId, weaponId, targetId }) => {
          const { openAttackDialog } = await import("/systems/echoes/module/ui/dialogs.mjs");
          const atk = game.actors.get(attackerId);
          const wpn = atk.items.get(weaponId);
          const tgt = game.actors.get(targetId);
          void openAttackDialog(atk, wpn, { preselectedTargetActor: tgt });
        },
        { attackerId: pc1.id, weaponId: setup.swordId, targetId: monster.id }
      );
      const atkDialog = page.locator(".echoes-dialog").last();
      await expect(atkDialog.locator('[data-testid="attack-dialog"]')).toBeVisible();
      await expect(atkDialog.locator('select[name="flankBonus"]')).toHaveValue("2");
      await expect(atkDialog.locator('[data-testid="attack-engaged-checkbox"]')).toBeChecked();
      await atkDialog.locator('button[data-action="cancel"]').click();

      // 4. Ataque de Oportunidade: Agente Alfa consome sua Reação contra o monstro; 2º AoO bloqueado na mesma rodada
      await panel.locator('[data-testid="tactical-aoo-reactor"]').selectOption(setup.c1);
      await panel.locator('[data-testid="tactical-aoo-target"]').selectOption(setup.cMob);
      await panel.locator('[data-testid="tactical-aoo-btn"]').click();

      await expect(panel.locator(`[data-testid="tactical-res-reaction-${setup.c1}"]`)).toHaveClass(/is-used/);
      const aooSecondResult = await page.evaluate(
        async ({ combatId, rId, tId }) => {
          const combat = game.combats.get(combatId);
          return game.echoes.performOpportunityAttack(combat, combat.combatants.get(rId), combat.combatants.get(tId));
        },
        { combatId: setup.combatId, rId: setup.c1, tId: setup.cMob }
      );
      expect(aooSecondResult).toBeNull();

      // 5. Corrida no Agente Bravo: consome Ação + Movimento
      await panel.locator(`[data-testid="tactical-sprint-${setup.c2}"]`).click();
      await expect(panel.locator(`[data-testid="tactical-res-action-${setup.c2}"]`)).toHaveClass(/is-used/);
      await expect(panel.locator(`[data-testid="tactical-res-move-${setup.c2}"]`)).toHaveClass(/is-used/);

      // 6. Recuo Cuidadoso no Agente Charlie: consome Ação + Movimento e remove engajamento SEM AoO
      await panel.locator(`[data-testid="tactical-careful-disengage-${setup.c3}"]`).click();
      await expect(panel.locator(`[data-testid="tactical-res-action-${setup.c3}"]`)).toHaveClass(/is-used/);
      await expect(panel.locator(`[data-testid="tactical-res-move-${setup.c3}"]`)).toHaveClass(/is-used/);
      // Como Charlie saiu, o flanco no monstro volta de +2 para +1!
      await expect(panel.locator(`[data-testid="tactical-flank-badge-${setup.cMob}"]`)).toContainText("+1");

      // 7. Reset de turno pelo GM restaura A/M/R do Agente Alfa
      await panel.locator(`[data-testid="tactical-reset-${setup.c1}"]`).click();
      await expect(panel.locator(`[data-testid="tactical-res-reaction-${setup.c1}"]`)).not.toHaveClass(/is-used/);

      errors.assertNoErrors("phase-f-tactics-combat-tracker");
    } finally {
      if (createdCombatId) {
        await page.evaluate(async (cid) => {
          const c = game.combats.get(cid);
          if (c) await c.delete();
        }, createdCombatId).catch(() => {});
      }
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
