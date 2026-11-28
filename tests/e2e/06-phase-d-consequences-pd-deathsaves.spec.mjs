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

test.describe("Echoes Fase D (Foundry v14) — Consequências, Agravamento, PD, Death Saves e Medicina", () => {
  test("fluxo de chat Aplicar Consequência -> agravamento em cadeia -> idempotência -> mitigação 2 PD -> recuperação narrativa", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const attacker = await createTestActor(page, {
        name: `${E2E_PREFIX} Atacante FaseD`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 8, intellect: 1, presence: 1, spirit: 1 },
          skills: { ranged: 8, perception: 2 }
        }
      });
      const target = await createTestActor(page, {
        name: `${E2E_PREFIX} Alvo FaseD`,
        type: "character",
        system: {
          attributes: { physical: 1, reflexes: 1, intellect: 2, presence: 1, spirit: 1 },
          skills: { medicine: 2 },
          determination: { value: 3, max: 3 }
        }
      });
      createdActorIds.push(attacker.id, target.id);

      // Garante aba Chat visível na sidebar
      const chatTabBtn = page.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTabBtn.isVisible().catch(() => false)) {
        await chatTabBtn.click();
      }

      // Cria arma com dano fixo garantido para acertar o alvo e gerar card de ataque com botão Aplicar Consequência
      await page.evaluate(
        async ({ attackerId, targetId }) => {
          const atkActor = game.actors.get(attackerId);
          const tgtActor = game.actors.get(targetId);
          const [weapon] = await atkActor.createEmbeddedDocuments("Item", [
            {
              name: "[E2E] Carabinador FaseD",
              type: "weapon",
              system: {
                category: "firearm",
                firearmSize: "short",
                range: "short",
                attributeId: "reflexes",
                skillId: "ranged",
                damageFormula: "1d6",
                flatDamageBonus: 9,
                damageType: "physical"
              }
            }
          ]);
          const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
          await rollWeaponAttack(atkActor, weapon, {
            targetActor: tgtActor,
            targetRange: "short",
            armorApplicable: false
          });
        },
        { attackerId: attacker.id, targetId: target.id }
      );

      const applyBtn = page.locator('[data-testid="chat-apply-consequence"]').last();
      await expect(applyBtn).toBeVisible();
      await expect(applyBtn).toBeEnabled();

      // 1. Clica no botão real do card de chat e aplica Moderada com descrição
      const beforeConsCards = await page.locator('[data-testid="chat-consequence-card"]').count();
      await applyBtn.click();

      const applyDialog = page.locator(".echoes-dialog").last();
      await expect(applyDialog.locator('[data-testid="apply-consequence-dialog"]')).toBeVisible();
      await applyDialog.locator('[data-testid="apply-severity-select"]').selectOption("moderate");
      await expect(applyDialog.locator('[data-testid="apply-consequence-preview"]')).toContainText("Ocupa slot Moderada");
      await applyDialog.locator('[data-testid="apply-description-input"]').fill("Corte profundo no braço");
      await applyDialog.locator('button[data-action="apply"]').click();

      await expect(page.locator('[data-testid="chat-consequence-card"]')).toHaveCount(beforeConsCards + 1);
      // Idempotência: botão no card de ataque fica desabilitado e rotulado como aplicada
      await expect(applyBtn).toBeDisabled();
      await expect(applyBtn).toContainText("Aplicada");

      // Verifica ficha do alvo
      await openActorSheet(page, target.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();
      await expect(sheet.locator('[data-testid="consequence-desc-moderate"]')).toBeEnabled();
      await expect(sheet.locator('[data-testid="consequence-desc-moderate"]')).toHaveValue("Corte profundo no braço");

      // 2. Segunda Moderada -> agrava Moderada -> Severa e libera Moderada (sem duplicar ferimento)
      await page.evaluate((targetId) => {
        const tgtActor = game.actors.get(targetId);
        void game.echoes.openApplyConsequenceDialog({
          targetActor: tgtActor,
          predictedSeverity: "moderate",
          damageTotal: 11,
          damageType: "physical",
          source: "Segundo Disparo",
          attackId: "e2e-esc-2"
        });
      }, target.id);

      const escDialog = page.locator(".echoes-dialog").last();
      await expect(escDialog.locator('[data-testid="apply-consequence-dialog"]')).toBeVisible();
      await expect(escDialog.locator('[data-testid="apply-consequence-preview"]')).toContainText("Agrava Moderada → Severa");
      await expect(escDialog.locator('[data-testid="apply-consequence-preview"]')).toContainText("Libera slot Moderada");
      await escDialog.locator('button[data-action="apply"]').click();

      await expect(sheet.locator('[data-testid="consequence-desc-severe"]')).toBeEnabled();
      await expect(sheet.locator('[data-testid="consequence-desc-severe"]')).toHaveValue("Corte profundo no braço");
      await expect(sheet.locator('[data-testid="consequence-desc-moderate"]')).toBeDisabled();

      // 3. Mitigação com 2 PD: Severa iminente -> reduz para Moderada, PD cai 3 -> 1, sem Downed
      await page.evaluate((targetId) => {
        const tgtActor = game.actors.get(targetId);
        void game.echoes.openApplyConsequenceDialog({
          targetActor: tgtActor,
          predictedSeverity: "severe",
          damageTotal: 14,
          damageType: "physical",
          source: "Disparo Pesado",
          attackId: "e2e-mit-3"
        });
      }, target.id);

      const mitDialog = page.locator(".echoes-dialog").last();
      await expect(mitDialog.locator('[data-testid="apply-mitigate-pd"]')).toBeVisible();
      await mitDialog.locator('[data-testid="apply-mitigate-pd"]').check();
      await expect(mitDialog.locator('[data-testid="apply-consequence-preview"]')).toContainText("Mitigada");
      await expect(mitDialog.locator('[data-testid="apply-consequence-preview"]')).toContainText("Moderada");
      await mitDialog.locator('button[data-action="apply"]').click();

      await expect(sheet.locator('[data-testid="pd-count"]')).toHaveText("1/3");
      await expect(sheet.locator('[data-testid="consequence-desc-moderate"]')).toBeEnabled();
      await expect(sheet.locator('[data-testid="consequence-desc-severe"]')).toBeEnabled();

      // 4. Recuperação narrativa individual na ficha: libera Severa preservando texto arquivado
      await sheet.locator('[data-testid="consequence-recover-severe"]').click();
      await expect(sheet.locator('[data-testid="consequence-desc-severe"]')).toBeDisabled();
      const archived = await page.evaluate((id) => game.actors.get(id)?.system.wounds.severe.archivedDescription, target.id);
      expect(archived).toBe("Corte profundo no braço");

      errors.assertNoErrors("phase-d-consequences-escalation");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });

  test("Determinação (1 PD reroll no chat, detalhe narrativo, +1 PD, Nova Sessão) + Crítico + Death Save 1d20 + Medicina Dif. 13", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const agent = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente Determinação`,
        type: "character",
        system: {
          attributes: { physical: 1, reflexes: 2, intellect: 2, presence: 1, spirit: 1 },
          skills: { perception: 3, medicine: 3 },
          determination: { value: 3, max: 3 }
        }
      });
      createdActorIds.push(agent.id);

      const chatTabBtn = page.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTabBtn.isVisible().catch(() => false)) {
        await chatTabBtn.click();
      }

      await openActorSheet(page, agent.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();

      // 1. Teste 2d6 -> botão Rerrolar (1 PD) no chat -> PD 3 -> 2 + botão desabilita
      await sheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      const beforeRolls = await page.locator('[data-testid="chat-roll-card"]').count();
      await sheet.locator('button[data-action="rollSkill"][data-skill="perception"]').click();
      const rollDialog = page.locator(".echoes-dialog").last();
      await rollDialog.locator('button[data-action="roll"]').click();
      await expect(page.locator('[data-testid="chat-roll-card"]')).toHaveCount(beforeRolls + 1);

      const rerollBtn = page.locator('[data-testid="chat-reroll-pd"]').last();
      await expect(rerollBtn).toBeVisible();
      await rerollBtn.click();

      const confirmReroll = page.locator("dialog.application, .dialog-v2, .application.dialog").last();
      await expect(confirmReroll).toBeVisible();
      await confirmReroll.locator('button[data-action="yes"]').click();

      await expect(page.locator('[data-testid="chat-roll-card"]')).toHaveCount(beforeRolls + 2);
      await expect(sheet.locator('[data-testid="pd-count"]')).toHaveText("2/3");
      await expect(rerollBtn).toBeDisabled();

      // 2. Painel PD: Detalhe Narrativo (-1 PD -> 1/3) + Complicação (+1 PD -> 2/3) + Nova Sessão (-> 3/3)
      await sheet.locator('[data-testid="open-determination"]').click();
      let pdDialog = page.locator(".echoes-dialog").last();
      await expect(pdDialog.locator('[data-testid="determination-dialog"]')).toBeVisible();
      // Valida enquadramento dos botões no footer do DialogV2 (zero vazamento de texto)
      const pdBtnOverflows = await pdDialog.locator(".form-footer button").evaluateAll((btns) =>
        btns.map((b) => ({
          text: b.textContent.trim(),
          overflowY: b.scrollHeight - b.clientHeight,
          overflowX: b.scrollWidth - b.clientWidth
        }))
      );
      for (const b of pdBtnOverflows) {
        expect(b.overflowY, `Texto vazando verticalmente no botão "${b.text}"`).toBeLessThanOrEqual(2);
        expect(b.overflowX, `Texto vazando horizontalmente no botão "${b.text}"`).toBeLessThanOrEqual(2);
      }
      await pdDialog.locator('textarea[name="narrativeDetail"]').fill("Porta de serviço destrancada");
      await pdDialog.locator('button[data-action="narrative"]').click();
      await expect(sheet.locator('[data-testid="pd-count"]')).toHaveText("1/3");
      await expect(page.locator('[data-testid="chat-determination-card"]').last()).toContainText("Porta de serviço destrancada");

      await sheet.locator('[data-testid="open-determination"]').click();
      pdDialog = page.locator(".echoes-dialog").last();
      await pdDialog.locator('button[data-action="complication"]').click();
      await expect(sheet.locator('[data-testid="pd-count"]')).toHaveText("2/3");

      await sheet.locator('[data-testid="open-determination"]').click();
      pdDialog = page.locator(".echoes-dialog").last();
      await pdDialog.locator('button[data-action="newSession"]').click();
      const confirmNewSession = page.locator("dialog.application, .dialog-v2, .application.dialog").last();
      await confirmNewSession.locator('button[data-action="yes"]').click();
      await expect(sheet.locator('[data-testid="pd-count"]')).toHaveText("3/3");

      // 3. Aplica Crítico -> Downed imediato + Pendência de Ferimento Permanente na ficha
      await page.evaluate((id) => {
        const actor = game.actors.get(id);
        void game.echoes.openApplyConsequenceDialog({
          targetActor: actor,
          predictedSeverity: "critical",
          damageTotal: 19,
          damageType: "physical",
          source: "Explosão",
          attackId: "e2e-crit-1"
        });
      }, agent.id);
      const critDialog = page.locator(".echoes-dialog").last();
      await expect(critDialog.locator('[data-testid="apply-consequence-preview"]')).toContainText("Downed");
      await critDialog.locator('button[data-action="apply"]').click();

      await expect(sheet.locator('[data-testid="status-downed-badge"]')).toBeVisible();
      await expect(sheet.locator('[data-testid="critical-injuries-bar"]')).toBeVisible();

      // 4. Painel Death Save -> Rolar 1d20 + Confirmar -> Card no chat e marca registrada
      const beforeDsCards = await page.locator('[data-testid="chat-death-save-card"]').count();
      await sheet.locator('[data-testid="open-death-save"]').click();
      const dsPanel = page.locator(".echoes-dialog").last();
      await expect(dsPanel.locator('[data-testid="death-save-panel"]')).toBeVisible();
      const dsBtnOverflows = await dsPanel.locator(".form-footer button").evaluateAll((btns) =>
        btns.map((b) => ({
          text: b.textContent.trim(),
          overflowY: b.scrollHeight - b.clientHeight,
          overflowX: b.scrollWidth - b.clientWidth
        }))
      );
      for (const b of dsBtnOverflows) {
        expect(b.overflowY, `Texto vazando verticalmente no botão "${b.text}"`).toBeLessThanOrEqual(2);
        expect(b.overflowX, `Texto vazando horizontalmente no botão "${b.text}"`).toBeLessThanOrEqual(2);
      }
      await dsPanel.locator('button[data-action="rollSave"]').click();

      const dsConfirm = page.locator(".echoes-dialog").last();
      await expect(dsConfirm.locator('[data-testid="death-save-confirm-dialog"]')).toBeVisible();
      await dsConfirm.locator('button[data-action="confirm"]').click();

      await expect(page.locator('[data-testid="chat-death-save-card"]')).toHaveCount(beforeDsCards + 1);
      const dsAfterRoll = await page.evaluate((id) => game.actors.get(id)?.system.deathSaves, agent.id);
      expect(dsAfterRoll.successes + dsAfterRoll.failures).toBeGreaterThanOrEqual(1);

      // 5. Medicina (Dif. 13) -> estabiliza o paciente (se ainda não morreu/estabilizou no d20)
      if (!dsAfterRoll.dead && !dsAfterRoll.stabilized) {
        await sheet.locator('[data-testid="open-death-save"]').click();
        const dsPanel2 = page.locator(".echoes-dialog").last();
        await dsPanel2.locator('button[data-action="medicine"]').click();

        const medDialog = page.locator(".echoes-dialog").last();
        await expect(medDialog.locator('[data-testid="medicine-stabilize-dialog"]')).toBeVisible();
        await medDialog.locator('input[name="flatBonus"]').fill("15");
        await medDialog.locator('button[data-action="roll"]').click();

        await expect(sheet.locator('[data-testid="status-stabilized-badge"]')).toBeVisible();
      }

      // 6. GM resolve pendência de ferimento permanente
      await sheet.locator('[data-testid^="resolve-critical-injury-"]').first().click();
      const resolveDialog = page.locator(".echoes-dialog").last();
      await resolveDialog.locator('textarea[name="resolutionNote"]').fill("Cicatriz permanente no ombro esquerdo");
      await resolveDialog.locator('button[data-action="resolve"]').click();
      await expect(sheet.locator('[data-testid="critical-injuries-bar"]')).toHaveCount(0);

      // 7. Recarrega (F5) e valida persistência da resolução e do estado
      await reloadAndWaitReady(page);
      const persisted = await page.evaluate((id) => {
        const a = game.actors.get(id);
        return {
          pd: a?.system.determination.value,
          injuries: a?.system.criticalInjuriesPending
        };
      }, agent.id);
      expect(persisted.pd).toBe(3);
      expect(persisted.injuries[0].resolved).toBe(true);
      expect(persisted.injuries[0].resolutionNote).toBe("Cicatriz permanente no ombro esquerdo");

      // 8. GM limpa Downed e reseta Death Saves pelo painel
      await openActorSheet(page, agent.id);
      const reloadedSheet = page.locator(".echoes-character-sheet").last();
      await reloadedSheet.locator('[data-testid="open-death-save"]').click();
      const dsPanelClear = page.locator(".echoes-dialog").last();
      await dsPanelClear.locator('button[data-action="toggleDowned"]').click();
      await expect(reloadedSheet.locator('[data-testid="status-downed-badge"]')).toHaveCount(0);

      errors.assertNoErrors("phase-d-pd-deathsaves-medicine");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
