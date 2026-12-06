import { test, expect } from "@playwright/test";
import path from "node:path";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  openActorSheet,
  reloadAndWaitReady,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

const SHOT_DIR = path.resolve(process.cwd(), "tests/e2e/screenshots");

test.describe("Echoes v1.0 Ajustes (Etapas 1, 3, 4, 6, 7 + Capturas UX-1) no Foundry VTT v14", () => {
  test("valida Ataque Adicional (#32), Sequelas por Atributo + Cicatrizes, Surpresa +4 no acerto, Dom/Dimensões/Downed e captura screenshots reais UX-1", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    const createdActorIds = [];

    try {
      await loginToFoundryWorld(page, { desiredUser: "TestBotGM" });

      // 1. Cria PC e 2 alvos NPC
      const pc = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente v1 Ajustes`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 3, intellect: 2, presence: 1, spirit: 2 },
          skills: { melee: 3, ranged: 3, perception: 2, medicine: 2 },
          hp: { base: 3, value: 2, modifier: 0 },
          downed: { active: true, lethal: true, reason: "rupture" },
          permanentScars: "Cicatriz prateada no antebraço (incidente MI13-07)"
        }
      });
      createdActorIds.push(pc.id);

      const npc1 = await createTestActor(page, {
        name: `${E2E_PREFIX} Alvo Alfa`,
        type: "npc",
        system: {
          defenses: { physical: 8, mental: 9 },
          hp: { base: 3, value: 3, modifier: 0 },
          thresholds: { physical: { major: 9, severe: 12, rupture: 15 } }
        }
      });
      createdActorIds.push(npc1.id);

      const npc2 = await createTestActor(page, {
        name: `${E2E_PREFIX} Alvo Beta`,
        type: "npc",
        system: {
          defenses: { physical: 8, mental: 9 },
          hp: { base: 3, value: 3, modifier: 0 },
          thresholds: { physical: { major: 9, severe: 12, rupture: 15 } }
        }
      });
      createdActorIds.push(npc2.id);

      // 2. Cria Arma + Dom (com campos legados preenchidos!) + Manifestação com 32º efeito Ataque Adicional (Menor = 1/cena, 3 PM)
      const setupData = await page.evaluate(async (pcId) => {
        const actor = game.actors.get(pcId);
        const [weapon, gift] = await actor.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Pistola Tática",
            type: "weapon",
            system: {
              category: "firearm",
              firearmSize: "short",
              range: "medium",
              attributeId: "reflexes",
              skillId: "ranged",
              damageFormula: "2d6",
              flatDamageBonus: 1,
              damageType: "physical",
              equipped: true
            }
          },
          {
            name: "[E2E] Reflexos Cronais",
            type: "gift",
            system: {
              origin: "innate",
              degree: 2,
              active: true,
              concept: "Distorção temporal curta",
              domain: "Tempo",
              limitations: "Cansaço pós-cena",
              price: "Sangramento nasal",
              // Campos legados preservados no DB (Etapa 6.2)!
              activation: "Legado Ativação",
              range: "Legado Alcance",
              duration: "Legado Duração"
            }
          }
        ]);

        const [man] = await actor.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Disparo Duplo",
            type: "manifestation",
            system: {
              giftId: gift.id,
              active: true,
              pmCost: 3,
              activation: "passive",
              dimensions: { activation: "passive", intensity: "minor" },
              effectInstances: [
                {
                  id: "eff_ea_1",
                  type: "extraAttack",
                  enabled: true,
                  customName: "",
                  config: { intensity: "minor", scope: "Armas de fogo", notes: "" }
                }
              ]
            }
          }
        ]);

        return { weaponId: weapon.id, giftId: gift.id, manId: man.id };
      }, pc.id);

      // === ETAPA 7: Badge Downed SEM "(letal)" preservando system.downed.lethal === true ===
      await openActorSheet(page, pc.id);
      const pcSheet = page.locator(".echoes-character-sheet").last();
      await expect(pcSheet).toBeVisible();
      const downedBadge = pcSheet.locator('[data-testid="status-downed-badge"]');
      await expect(downedBadge).toBeVisible();
      const downedText = (await downedBadge.textContent()).trim();
      expect(downedText).toMatch(/^downed$/i);
      expect(downedText.toLowerCase()).not.toContain("letal");

      // === ETAPA 3: Sequela manual por atributo (Intelecto/Mental) + Cicatrizes Permanentes sobrevive Recuperar PV ===
      await pcSheet.locator('[data-testid="add-sequela-btn"]').click();
      const seqRow = pcSheet.locator('[data-testid^="sequela-row-"]').first();
      await expect(seqRow).toBeVisible();
      await seqRow.locator('[data-sequela-field="kind"]').selectOption("mental");
      await seqRow.locator('[data-sequela-field="affectedAttribute"]').selectOption("intellect");
      const descInput = seqRow.locator('[data-sequela-field="description"]');
      await descInput.fill("Vertigem cronal persistente");
      await descInput.press("Enter");

      // Verifica Cicatrizes Permanentes na aba Bio + captura UX-1 Bio
      const scarsTextarea = pcSheet.locator('[data-testid="permanent-scars-textarea"]');
      await expect(scarsTextarea).toBeVisible();
      await expect(scarsTextarea).toHaveValue("Cicatriz prateada no antebraço (incidente MI13-07)");

      // Recuperar PV NÃO apaga Cicatrizes Permanentes (Fís 2 + Esp 2 -> Modelo C 5/5 PV)!
      await pcSheet.locator('[data-testid="hp-recover-all"]').click();
      await expect(pcSheet.locator('[data-testid="hp-count"]')).toContainText("5 / 5");
      await expect(scarsTextarea).toHaveValue("Cicatriz prateada no antebraço (incidente MI13-07)");

      await pcSheet.screenshot({ path: path.join(SHOT_DIR, "ux1-pc-bio.png") });

      // Captura UX-1 Atributos e Skills
      await pcSheet.locator('[data-testid="pc-tab-stats"]').click();
      await expect(pcSheet.locator('[data-testid="pc-panel-stats"]')).toBeVisible();
      await pcSheet.screenshot({ path: path.join(SHOT_DIR, "ux1-pc-stats.png") });

      // === ETAPA 6: Dom sem Ativação/Alcance/Duração visíveis (dados legados preservados!) + Etapa 1 Status Bar ===
      await pcSheet.locator('[data-testid="pc-tab-gifts"]').click();
      await expect(pcSheet.locator('[data-testid="pc-panel-gifts"]')).toBeVisible();
      await expect(pcSheet.locator('[data-testid="extra-attack-status-bar"]')).toBeVisible();
      await expect(pcSheet.locator('[data-testid="extra-attack-availability-badge"]')).toContainText("1/1 na cena");

      await pcSheet.locator(`[data-testid="gift-expand-${setupData.giftId}"]`).click();
      await expect(pcSheet.locator('[data-embedded-field="system.activation"]')).toHaveCount(0);
      await expect(pcSheet.locator('[data-embedded-field="system.range"]')).toHaveCount(0);
      await expect(pcSheet.locator('[data-embedded-field="system.duration"]')).toHaveCount(0);
      await pcSheet.screenshot({ path: path.join(SHOT_DIR, "ux1-pc-gifts.png") });

      // Confirma preservação não destrutiva dos campos legados no banco após edição do Dom
      const legacyPreserved = await page.evaluate(async ({ pcId, giftId }) => {
        const a = game.actors.get(pcId);
        const g = a.items.get(giftId);
        await g.update({ "system.concept": "Distorção temporal atualizada" });
        return {
          activation: g.system.activation,
          range: g.system.range,
          duration: g.system.duration,
          downedLethal: a.system.downed.lethal
        };
      }, { pcId: pc.id, giftId: setupData.giftId });
      expect(legacyPreserved.activation).toBe("Legado Ativação");
      expect(legacyPreserved.range).toBe("Legado Alcance");
      expect(legacyPreserved.duration).toBe("Legado Duração");
      expect(legacyPreserved.downedLethal).toBe(true);

      // Abre editor de Manifestação -> confirma título Dimensões SEM "(7 Parâmetros Independentes)" e captura UX-1
      await page.evaluate(({ pcId, manId }) => {
        game.actors.get(pcId).items.get(manId).sheet.render({ force: true });
      }, { pcId: pc.id, manId: setupData.manId });
      const manSheet = page.locator(".echoes-item-sheet").last();
      await expect(manSheet).toBeVisible();
      await expect(manSheet).toContainText("Dimensões da Manifestação");
      await expect(manSheet).not.toContainText("7 Parâmetros Independentes");
      await manSheet.screenshot({ path: path.join(SHOT_DIR, "ux1-manifestation-editor.png") });
      await manSheet.locator('button[data-action="close"]').click().catch(() => {});

      // Captura UX-1 Inventário
      await pcSheet.locator('[data-testid="pc-tab-inventory"]').click();
      await expect(pcSheet.locator('[data-testid="pc-panel-inventory"]')).toBeVisible();
      await pcSheet.screenshot({ path: path.join(SHOT_DIR, "ux1-pc-inventory.png") });

      // === ETAPA 4 + ETAPA 1: Surpresa +4 no acerto (0 no dano) + Ataque Adicional (-2 acerto, 2º alvo, limite 1/cena e Nova Cena) ===
      const combatChecks = await page.evaluate(async ({ pcId, weaponId, npc1Id, npc2Id }) => {
        const attacker = game.actors.get(pcId);
        const weapon = attacker.items.get(weaponId);
        const t1 = game.actors.get(npc1Id);
        const t2 = game.actors.get(npc2Id);
        const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");

        // 1º ataque com Surpresa (+4 no ACERTO, 0 no DANO) contra Alvo Alfa
        const atk1 = await rollWeaponAttack(attacker, weapon, {
          targetActor: t1,
          targetRange: "medium",
          surprise: true
        });

        // 2º ataque (Ataque Adicional -2 no acerto) contra Alvo Beta (outro alvo!)
        const atk2 = await rollWeaponAttack(attacker, weapon, {
          targetActor: t2,
          targetRange: "medium",
          extraAttack: true
        });

        // Tentativa de 3º ataque (2º Ataque Adicional no mesmo turno) -> BLOQUEADA!
        const atk3Blocked = await rollWeaponAttack(attacker, weapon, {
          targetActor: t2,
          targetRange: "medium",
          extraAttack: true
        });

        // Resetar apenas turno (sem Nova Cena) -> ainda BLOQUEADO pois Menor é 1/cena!
        await game.echoes.resetActorExtraAttackTurn(attacker);
        const atk4SceneBlocked = await rollWeaponAttack(attacker, weapon, {
          targetActor: t2,
          targetRange: "medium",
          extraAttack: true
        });

        // Nova Cena -> libera novamente!
        await game.echoes.resetActorExtraAttackSceneUses(attacker);
        const atk5AfterScene = await rollWeaponAttack(attacker, weapon, {
          targetActor: t2,
          targetRange: "medium",
          extraAttack: true
        });

        // Tentativa em contexto AoO -> BLOQUEADA!
        await game.echoes.resetActorExtraAttackSceneUses(attacker);
        const atkAooBlocked = await rollWeaponAttack(attacker, weapon, {
          targetActor: t1,
          targetRange: "immediate",
          extraAttack: true,
          attackContext: "aoo"
        });

        return {
          atk1Formula: atk1.attackRoll.formula,
          atk1SurpriseBonusOnDamage: atk1.damageCalc?.surpriseBonus ?? 0,
          atk1MsgId: atk1.message.id,
          atk2Formula: atk2?.attackRoll?.formula ?? "",
          atk2ExtraApplied: Boolean(atk2?.extraAttackApplied),
          atk2MsgId: atk2?.message?.id ?? null,
          atk3WasBlocked: atk3Blocked === null,
          atk4WasBlocked: atk4SceneBlocked === null,
          atk5Succeeded: Boolean(atk5AfterScene?.extraAttackApplied),
          atkAooWasBlocked: atkAooBlocked === null
        };
      }, { pcId: pc.id, weaponId: setupData.weaponId, npc1Id: npc1.id, npc2Id: npc2.id });

      expect(combatChecks.atk1Formula).toContain("+ 4"); // Surpresa +4 no acerto!
      expect(combatChecks.atk1SurpriseBonusOnDamage).toBe(0); // ZERO no dano!
      expect(combatChecks.atk2Formula).toContain("- 2"); // Ataque Adicional -2 no acerto!
      expect(combatChecks.atk2ExtraApplied).toBe(true);
      expect(combatChecks.atk3WasBlocked).toBe(true);
      expect(combatChecks.atk4WasBlocked).toBe(true);
      expect(combatChecks.atk5Succeeded).toBe(true);
      expect(combatChecks.atkAooWasBlocked).toBe(true);

      // Captura UX-1 Chat Card (ataque unificado)
      const chatTab = page.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTab.isVisible().catch(() => false)) await chatTab.click();
      const atkCardEl = page.locator(`#chat-log [data-message-id="${combatChecks.atk2MsgId}"], .chat-log [data-message-id="${combatChecks.atk2MsgId}"]`).last();
      await expect(atkCardEl).toBeVisible();
      await expect(atkCardEl.locator('[data-testid="chat-extra-attack-tag"]')).toBeVisible();
      await atkCardEl.screenshot({ path: path.join(SHOT_DIR, "ux1-chat-attack-card.png") });

      // Captura UX-1 NPC Sheet (com Sequelas + Cicatrizes Permanentes)
      await openActorSheet(page, npc1.id);
      const npcSheet = page.locator(".echoes-npc-sheet").last();
      await expect(npcSheet).toBeVisible();
      await expect(npcSheet.locator('[data-testid="permanent-scars-textarea"]')).toBeVisible();
      await npcSheet.screenshot({ path: path.join(SHOT_DIR, "ux1-npc-sheet.png") });

      // Captura UX-1 Arena de Duelos
      await page.evaluate(() => {
        game.echoes.openDuelArena();
      });
      const duelWin = page.locator(".echoes-duel-app").last();
      await expect(duelWin).toBeVisible();
      await duelWin.screenshot({ path: path.join(SHOT_DIR, "ux1-duel-arena.png") });

      // Reload (F5) confirma persistência de Sequela por atributo + Cicatrizes Permanentes
      await reloadAndWaitReady(page);
      const persisted = await page.evaluate((pcId) => {
        const a = game.actors.get(pcId);
        return {
          permanentScars: a.system.permanentScars,
          sequelas: a.system.sequelas.map((s) => ({
            kind: s.kind,
            affectedAttribute: s.affectedAttribute,
            description: s.description
          }))
        };
      }, pc.id);
      expect(persisted.permanentScars).toBe("Cicatriz prateada no antebraço (incidente MI13-07)");
      expect(persisted.sequelas.some((s) => s.kind === "mental" && s.affectedAttribute === "intellect" && s.description === "Vertigem cronal persistente")).toBe(true);

      expect(errors.consoleErrors, `Console errors: ${errors.consoleErrors.join("; ")}`).toEqual([]);
      expect(errors.pageErrors, `Page errors: ${errors.pageErrors.join("; ")}`).toEqual([]);
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
