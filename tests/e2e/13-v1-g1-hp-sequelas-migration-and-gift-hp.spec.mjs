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

test.describe("Echoes v1.0 Gate G1 (Foundry v14) — PV Unificados, Limiares M/S/R, Sequelas, Dom +PV e Migração", () => {
  test("PV unificados (Físico + Mental), Limiares M/S/R com Armadura passiva, Sequela, Downed sem mitigação PD e Dom +PV não-curativo", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const attacker = await createTestActor(page, {
        name: `${E2E_PREFIX} Atacante G1`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 8, intellect: 1, presence: 1, spirit: 1 },
          skills: { ranged: 8, perception: 2 }
        }
      });
      const target = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente G1`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 1, intellect: 1, presence: 1, spirit: 1 },
          skills: { perception: 2 },
          determination: { value: 3, max: 3 }
        }
      });
      createdActorIds.push(attacker.id, target.id);

      // Equipa armadura +2 nos Limiares Físicos (Físico 2 + 2 -> 13/16/19; Defesa Física continua 10)
      await page.evaluate(async (targetId) => {
        const actor = game.actors.get(targetId);
        await actor.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Colete Pesado G1",
            type: "armor",
            system: {
              equipped: true,
              physicalThresholdBonus: 2,
              mentalThresholdBonus: 0,
              coverage: ["ballistic", "melee"]
            }
          }
        ]);
      }, target.id);

      await openActorSheet(page, target.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();

      // Verifica 3/3 PV, Guarda Alta, Defesa 10, Limiares Físicos v1.1 (Físico 2 -> R=1 + armadura 2 -> 12/15/18), Mentais 10/13/16
      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("3 / 3");
      await expect(sheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Alta");
      await expect(sheet.locator('[data-testid="pc-defense-physical-value"]')).toHaveText("10");
      await expect(sheet.locator('[data-testid="pc-thresholds-physical"]')).toContainText("12");
      await expect(sheet.locator('[data-testid="pc-thresholds-physical"]')).toContainText("15");
      await expect(sheet.locator('[data-testid="pc-thresholds-physical"]')).toContainText("18");
      await expect(sheet.locator('[data-testid="pc-thresholds-mental"]')).toContainText("10");
      await expect(sheet.locator('[data-testid="pc-thresholds-mental"]')).toContainText("13");
      await expect(sheet.locator('[data-testid="pc-thresholds-mental"]')).toContainText("16");

      // Verifica efeito #31 increaseMaxHP (+2 PV): nunca cura ao ativar e faz clamp ao desativar
      const hpGiftCheck = await page.evaluate(async (targetId) => {
        const actor = game.actors.get(targetId);
        const [gift] = await actor.createEmbeddedDocuments("Item", [
          { name: "[E2E] Dom Vitalidade", type: "gift", system: { active: true, degree: 3 } }
        ]);
        const [man] = await actor.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Vigor +2 PV",
            type: "manifestation",
            system: {
              giftId: gift.id,
              active: true,
              pmCost: 7,
              dimensions: { activation: "passive", intensity: "major" },
              effectInstances: [
                {
                  id: "inst-hp-2",
                  type: "increaseMaxHP",
                  enabled: true,
                  config: { intensity: "major", bonus: 2 }
                }
              ]
            }
          }
        ]);
        // Ativar em 3/3 -> max 5, value CONTINUA 3 (não cura!)
        const afterEnable = {
          value: actor.system.derived.hp.value,
          max: actor.system.derived.hp.max
        };
        // Cura narrativa para 5/5, depois desativa o Dom -> clamp para 3/3
        await actor.update({ "system.hp.value": 5 });
        await gift.update({ "system.active": false });
        // Aguarda hook assíncrono de clamping persistir
        await new Promise((r) => setTimeout(r, 150));
        const afterDisable = {
          value: actor.system.hp.value,
          max: actor.system.derived.hp.max
        };
        // Reativa o Dom -> max volta a 5, value CONTINUA 3 (sem exploit de cura!)
        await gift.update({ "system.active": true });
        await new Promise((r) => setTimeout(r, 100));
        const afterReEnable = {
          value: actor.system.hp.value,
          max: actor.system.derived.hp.max
        };
        // Limpa o Dom para voltar a 3/3 para o teste de dano
        await actor.deleteEmbeddedDocuments("Item", [man.id, gift.id]);
        await new Promise((r) => setTimeout(r, 100));
        return { afterEnable, afterDisable, afterReEnable };
      }, target.id);

      expect(hpGiftCheck.afterEnable).toEqual({ value: 3, max: 5 });
      expect(hpGiftCheck.afterDisable).toEqual({ value: 3, max: 3 });
      expect(hpGiftCheck.afterReEnable).toEqual({ value: 3, max: 5 });

      // Abre aba de chat
      const chatTabBtn = page.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTabBtn.isVisible().catch(() => false)) await chatTabBtn.click();

      // 1. Ataque físico (Maior = -1 PV): 3/3 -> 2/3, sem opção de mitigação por PD no diálogo
      await page.evaluate(
        async ({ attackerId, targetId }) => {
          const atkActor = game.actors.get(attackerId);
          const tgtActor = game.actors.get(targetId);
          const [weapon] = await atkActor.createEmbeddedDocuments("Item", [
            {
              name: "[E2E] Pistola G1",
              type: "weapon",
              system: {
                category: "firearm",
                firearmSize: "short",
                range: "short",
                attributeId: "reflexes",
                skillId: "ranged",
                damageFormula: "1d6",
                flatDamageBonus: 12,
                damageType: "physical"
              }
            }
          ]);
          const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
          for (let attempt = 0; attempt < 6; attempt++) {
            const res = await rollWeaponAttack(atkActor, weapon, {
              targetActor: tgtActor,
              targetRange: "short",
              armorApplicable: true
            });
            if (res?.hitInfo?.hit === true) break;
          }
        },
        { attackerId: attacker.id, targetId: target.id }
      );

      // 1. Botão de engrenagem ("Configurar aplicação") abre o diálogo manual de configuração
      const gearBtn1 = page.locator('[data-testid="chat-configure-consequence"]').last();
      await expect(gearBtn1).toBeVisible();
      await expect(gearBtn1).toHaveAttribute("title", "Configurar aplicação");
      await gearBtn1.click();

      const dlg1 = page.locator(".echoes-dialog").last();
      await expect(dlg1.locator('[data-testid="apply-consequence-dialog"]')).toBeVisible();
      // Garante ausência de mitigação por PD em v1.0
      await expect(dlg1.locator('[data-testid="apply-mitigate-pd"]')).toHaveCount(0);
      await dlg1.locator('[data-testid="apply-severity-select"]').selectOption("major");
      await dlg1.locator('button[data-action="apply"]').click();

      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("2 / 3");

      // Verifica edição livre de PV Base pelo GM em PC (sem curar automaticamente e sem teto)
      const baseHpInput = sheet.locator('[data-testid="hp-base-input"]');
      await expect(baseHpInput).toBeVisible();
      await baseHpInput.fill("6");
      await baseHpInput.press("Enter");
      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("2 / 6");
      // Restaura base para 3 (PV atual 2 permanece intacto)
      await baseHpInput.fill("3");
      await baseHpInput.press("Enter");
      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("2 / 3");

      // 2. Ataque mental (Severa = -2 PV + Downed simultâneo): fluxo direto de 1 clique aplica imediatamente
      //    e abre APENAS UMA janela compacta perguntando se deseja registrar Sequela
      await page.evaluate(
        async ({ attackerId, targetId }) => {
          const atkActor = game.actors.get(attackerId);
          const tgtActor = game.actors.get(targetId);
          const [mentalWep] = await atkActor.createEmbeddedDocuments("Item", [
            {
              name: "[E2E] Golpe Psíquico G1",
              type: "weapon",
              system: {
                category: "supernatural",
                range: "short",
                attributeId: "reflexes",
                skillId: "ranged",
                damageFormula: "1d6",
                flatDamageBonus: 12,
                damageType: "mental"
              }
            }
          ]);
          const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
          for (let attempt = 0; attempt < 6; attempt++) {
            const res = await rollWeaponAttack(atkActor, mentalWep, {
              targetActor: tgtActor,
              targetRange: "short",
              armorApplicable: false
            });
            if (res?.hitInfo?.hit === true) break;
          }
        },
        { attackerId: attacker.id, targetId: target.id }
      );

      const applyBtn2 = page.locator('[data-testid="chat-apply-consequence"]').last();
      await expect(applyBtn2).toBeVisible();
      await applyBtn2.click();

      // Dano aplicado IMEDIATAMENTE antes de responder a janela de Sequela (sem janela intermediária de config)
      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("0 / 3");
      await expect(sheet.locator('[data-testid="status-downed-badge"]')).toBeVisible();
      await expect(sheet.locator('[data-testid="critical-injuries-bar"]')).toBeVisible();
      await expect(page.locator('[data-testid="apply-consequence-dialog"]')).toHaveCount(0);

      // Apenas 1 janela compacta de Sequela aberta (mesmo com Severa + Downed simultâneos)
      const seqPrompt = page.locator('[data-testid="post-damage-sequela-dialog"]');
      await expect(seqPrompt).toHaveCount(1);
      await expect(seqPrompt).toBeVisible();
      await seqPrompt.locator('[data-testid="sequela-prompt-description"]').fill("Choque dissociativo severo");
      await seqPrompt.locator('[data-testid="sequela-prompt-attribute"]').selectOption("intellect");
      await seqPrompt.locator("..").locator("..").locator('button[data-action="register"]').click();

      await expect(sheet.locator('[data-testid="sequelas-list"] input').first()).toHaveValue("Choque dissociativo severo");
      await expect(sheet.locator('[data-testid="sequelas-list"] select[data-sequela-field="affectedAttribute"]').first()).toHaveValue("intellect");

      // Recarrega e confirma persistência real
      await reloadAndWaitReady(page);
      await openActorSheet(page, target.id);
      const reloadedSheet = page.locator(".echoes-character-sheet").last();
      await expect(reloadedSheet.locator('[data-testid="hp-count"]')).toHaveText("0 / 3");
      await expect(reloadedSheet.locator('[data-testid="sequelas-list"] input').first()).toHaveValue("Choque dissociativo severo");

      expect(errors.consoleErrors, `Console errors: ${errors.consoleErrors.join("; ")}`).toEqual([]);
      expect(errors.pageErrors, `Page errors: ${errors.pageErrors.join("; ")}`).toEqual([]);
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });

  test("Migração não destrutiva: preserva Consequências legadas em backup, bloqueia dano automático e conclui pelo Wizard do GM", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const legacyActor = await createTestActor(page, {
        name: `${E2E_PREFIX} Legado G1`,
        type: "character",
        system: {
          schemaVersion: 2,
          wounds: {
            light: { occupied: true, kind: "physical", description: "Corte legado no antebraço" },
            moderate: { occupied: false, kind: "physical", description: "" },
            severe: { occupied: true, kind: "mental", description: "Trauma legado da Operação Zero" }
          }
        }
      });
      createdActorIds.push(legacyActor.id);

      // Executa migração v1.0 e verifica backup + flag needsHpMigration + idempotência
      const migCheck = await page.evaluate(async (actorId) => {
        const { buildV1ActorMigrationUpdate } = await import("/systems/echoes/module/services/migrations.mjs");
        const actor = game.actors.get(actorId);
        const upd1 = buildV1ActorMigrationUpdate(actor);
        if (upd1) await actor.update(upd1);
        const upd2 = buildV1ActorMigrationUpdate(actor);
        return {
          needsMigration: actor.system.migration.needsHpMigration,
          backup: actor.getFlag("echoes", "legacyConsequenceBackup"),
          secondPassIsNoop: upd2 === null
        };
      }, legacyActor.id);

      expect(migCheck.needsMigration).toBe(true);
      expect(migCheck.secondPassIsNoop).toBe(true);
      expect(migCheck.backup?.wounds?.light?.description).toBe("Corte legado no antebraço");
      expect(migCheck.backup?.wounds?.severe?.description).toBe("Trauma legado da Operação Zero");

      // Abre ficha e confirma banner de migração pendente + Wizard GM
      await openActorSheet(page, legacyActor.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet.locator('[data-testid="hp-migration-pending-banner"]')).toBeVisible();

      await sheet.locator('[data-testid="open-hp-migration-wizard"]').click();
      const wizard = page.locator(".echoes-dialog").last();
      await expect(wizard.locator('[data-testid="legacy-hp-migration-wizard"]')).toBeVisible();
      await expect(wizard).toContainText("Corte legado no antebraço");
      await expect(wizard).toContainText("Trauma legado da Operação Zero");

      await wizard.locator('[data-testid="mig-hp-value"]').fill("1");
      await expect(wizard.locator('[data-testid="mig-sequela-desc"]')).toHaveValue(/Trauma legado da Operação Zero/);
      await wizard.locator('button[data-action="confirm"]').click();

      // Banner desaparece, PV = 1/3, Sequela criada e backup preservado!
      await expect(sheet.locator('[data-testid="hp-migration-pending-banner"]')).toHaveCount(0);
      await expect(sheet.locator('[data-testid="hp-count"]')).toHaveText("1 / 3");
      await expect(sheet.locator('[data-testid="sequelas-list"] input').first()).toContainText("");

      const afterWizard = await page.evaluate((actorId) => {
        const actor = game.actors.get(actorId);
        return {
          needsMigration: actor.system.migration.needsHpMigration,
          hp: actor.system.hp.value,
          sequelaDesc: actor.system.sequelas?.[0]?.description ?? "",
          backupStillExists: Boolean(actor.getFlag("echoes", "legacyConsequenceBackup")?.wounds?.severe?.description)
        };
      }, legacyActor.id);

      expect(afterWizard.needsMigration).toBe(false);
      expect(afterWizard.hp).toBe(1);
      expect(afterWizard.sequelaDesc).toContain("Trauma legado da Operação Zero");
      expect(afterWizard.backupStillExists).toBe(true);

      expect(errors.consoleErrors, `Console errors: ${errors.consoleErrors.join("; ")}`).toEqual([]);
      expect(errors.pageErrors, `Page errors: ${errors.pageErrors.join("; ")}`).toEqual([]);
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
