import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  openActorSheet,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes v1.1.0 (Foundry v14) — Atualização de Balanceamento 1.1", () => {
  test("valida Atributos 0–5, Radar 0–5, Dificuldades +1, Limiares com Resistência, Potencial Ofensivo (#33), Cicatrizes sem hint e Escopeta 3d6+1", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const pc = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente v11 Balance`,
        type: "character",
        system: {
          level: 2,
          attributes: { physical: 5, reflexes: 5, intellect: 2, presence: 2, spirit: 5 },
          skills: { ranged: 4, melee: 4, perception: 3 },
          permanentScars: "Marca de queimadura no ombro esquerdo"
        }
      });
      const target = await createTestActor(page, {
        name: `${E2E_PREFIX} Alvo v11`,
        type: "npc",
        system: {
          defenses: { physical: 5, mental: 9 },
          hp: { base: 3, value: 3, modifier: 0 },
          thresholds: { physical: { major: 9, severe: 12, rupture: 15 } }
        }
      });
      createdActorIds.push(pc.id, target.id);

      // Equipa armadura +2 + arma de teste + testa migração segura de Escopeta (oficial vs custom)
      const setupCheck = await page.evaluate(async (pcId) => {
        const actor = game.actors.get(pcId);
        const createdItems = await actor.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Colete Tático v11",
            type: "armor",
            system: { equipped: true, physicalThresholdBonus: 2, mentalThresholdBonus: 0, coverage: ["ballistic", "melee"] }
          },
          {
            name: "[E2E] Rifle Precisão v11",
            type: "weapon",
            system: {
              category: "firearm",
              firearmSize: "long",
              range: "long",
              attributeId: "reflexes",
              skillId: "ranged",
              damageFormula: "2d6",
              flatDamageBonus: 0,
              damageType: "physical",
              equipped: true
            }
          },
          {
            name: "Escopeta",
            type: "weapon",
            system: {
              presetId: "shotgun",
              category: "firearm",
              firearmSize: "long",
              range: "short",
              attributeId: "reflexes",
              skillId: "ranged",
              damageFormula: "3d6",
              flatDamageBonus: 2,
              damageType: "physical"
            }
          },
          {
            name: "Escopeta Sobrenatural Custom",
            type: "weapon",
            system: {
              presetId: "shotgun",
              category: "firearm",
              firearmSize: "long",
              range: "short",
              attributeId: "reflexes",
              skillId: "ranged",
              damageFormula: "3d6",
              flatDamageBonus: 4,
              damageType: "physical"
            }
          }
        ]);
        const armor = createdItems.find((i) => i.name === "[E2E] Colete Tático v11");
        const weapon = createdItems.find((i) => i.name === "[E2E] Rifle Precisão v11");
        const oldOfficialShotgun = createdItems.find((i) => i.name === "Escopeta");
        const customShotgun = createdItems.find((i) => i.name === "Escopeta Sobrenatural Custom");

        const { buildV11ShotgunMigrationUpdate } = game.echoes;
        const offMig1 = buildV11ShotgunMigrationUpdate(oldOfficialShotgun);
        if (offMig1?.update) await oldOfficialShotgun.update(offMig1.update);
        const offMig2 = buildV11ShotgunMigrationUpdate(oldOfficialShotgun);
        const customMig = buildV11ShotgunMigrationUpdate(customShotgun);

        return {
          weaponId: weapon.id,
          armorId: armor.id,
          officialFlatAfter: oldOfficialShotgun.system.flatDamageBonus,
          officialSecondPassNoop: offMig2?.update === null,
          customFlatAfter: customShotgun.system.flatDamageBonus,
          customUntouched: customMig?.update === null,
          maxShiftSetting: game.settings.get("echoes", "maxShiftDamageBonus")
        };
      }, pc.id);

      expect(setupCheck.officialFlatAfter).toBe(2);
      expect(setupCheck.officialSecondPassNoop).toBe(true);
      expect(setupCheck.customFlatAfter).toBe(4);
      expect(setupCheck.customUntouched).toBe(true);

      await openActorSheet(page, pc.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();

      // 1. Limpeza visual de Cicatrizes Permanentes na aba Bio (título + textarea preservados, sem texto explicativo)
      const scarsTextarea = sheet.locator('[data-testid="permanent-scars-textarea"]');
      await expect(scarsTextarea).toBeVisible();
      await expect(scarsTextarea).toHaveValue("Marca de queimadura no ombro esquerdo");
      await expect(sheet.locator('[data-testid="pc-panel-bio"]')).not.toContainText("Registro narrativo livre de marcas permanentes");

      // 2. Defesas Fixas (9+5=14) e LR v2.0 com Resistência (Físico 5 -> R=3 + Armadura +2 -> LR 14 / Debil 28; Mental Espírito 5 -> LR 12 / Debil 24)
      await expect(sheet.locator('[data-testid="pc-defense-physical-value"]')).toHaveText("14");
      await expect(sheet.locator('[data-testid="pc-defense-mental-value"]')).toHaveText("14");
      await expect(sheet.locator('[data-testid="pc-thresholds-physical"]')).toContainText("14");
      await expect(sheet.locator('[data-testid="pc-thresholds-physical"]')).toContainText("28");
      await expect(sheet.locator('[data-testid="pc-thresholds-mental"]')).toContainText("12");
      await expect(sheet.locator('[data-testid="pc-thresholds-mental"]')).toContainText("24");

      // 3. Aba Atributos e Skills: Radar Chart escala 0–5 e Atributo 5 convencional (sem badge extraordinário!)
      await sheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      const radarCard = sheet.locator('[data-testid="pc-attribute-radar"]');
      await expect(radarCard).toHaveAttribute("data-scale-max", "5");
      await expect(sheet.locator('[data-testid="pc-attr-extraordinary-physical"]')).toHaveCount(0);

      // 4. Diálogo de rolagem exibe Dificuldades +1 (8 / 11 / 14 / 17 / 20 / 23)
      await sheet.locator('button[data-action="rollSkill"][data-skill="perception"]').click();
      const rollDialog = page.locator(".echoes-dialog").last();
      await expect(rollDialog).toBeVisible();
      const diffOptions = await rollDialog.locator('select[name="difficultyPreset"] option').allTextContents();
      const joinedDiff = diffOptions.join(" | ");
      expect(joinedDiff).toContain("8");
      expect(joinedDiff).toContain("11");
      expect(joinedDiff).toContain("14");
      expect(joinedDiff).toContain("17");
      expect(joinedDiff).toContain("20");
      expect(joinedDiff).toContain("23");
      await rollDialog.locator('button[data-action="cancel"]').click();

      // 5. Aba Dons: adiciona 33º efeito Ampliar Letalidade (Maior = +2 na Letalidade -> 5 + 2 = 7) via Effect Picker
      await sheet.locator('nav.echoes-tabs [data-tab="gifts"]').click();
      await sheet.locator('[data-testid="pc-add-gift"]').click();
      const giftCard = sheet.locator(".echoes-gift-card").last();
      await expect(giftCard).toBeVisible();
      await giftCard.locator('button[data-action="createItem"][data-type="manifestation"]').click();
      const manSheet = page.locator(".echoes-item-sheet").last();
      await expect(manSheet).toBeVisible();

      await manSheet.locator('[data-testid="man-add-effect"]').click();
      const picker = page.locator('[data-testid="effect-picker-dialog"]');
      await expect(picker).toBeVisible();
      await expect(picker.locator('[data-effect-card]')).toHaveCount(33);
      await picker.locator('[data-testid="effect-picker-search"]').fill("ampliar letalidade");
      await expect(picker.locator('[data-effect-card="amplifyLethality"]')).toBeVisible();
      await picker.locator('[data-testid="effect-choice-amplifyLethality"]').check();
      await page.locator('.echoes-effect-picker-dialog button[data-action="confirm"]').click();

      // Configura intensidade Maior (+2) na Manifestação
      await expect(manSheet.locator('[data-testid="man-effect-tag-amplifyLethality"]')).toBeVisible();
      await manSheet.locator('select[data-effect-field="config.intensity"]').first().selectOption("major");
      await manSheet.locator('button[data-action="close"]').click();

      // Verifica pill "Ampliar Letalidade +2" no resumo da aba Dons
      await expect(sheet.locator('[data-testid="pc-panel-gifts"]')).toContainText("Ampliar Letalidade +2");

      // 6. Rola ataque real contra Alvo com Defesa 5 (5+4+2d6 >= 11 -> >= 6 shifts) e valida Letalidade efetiva = 7 (5 + 2)
      const atkResult = await page.evaluate(async ({ pcId, weaponId, targetId }) => {
        const attacker = game.actors.get(pcId);
        const weapon = attacker.items.get(weaponId);
        const tgt = game.actors.get(targetId);
        const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
        const res = await rollWeaponAttack(attacker, weapon, {
          targetActor: tgt,
          targetRange: "short",
          armorApplicable: false
        });
        const state = res?.message?.getFlag?.("echoes", "attackCard");
        return {
          hit: res?.hitInfo?.hit,
          shifts: res?.hitInfo?.shifts,
          shiftDamageBonus: res?.hitInfo?.shiftDamageBonus,
          effectiveLethality: state?.effectiveLethality,
          baseLethality: state?.baseLethality,
          lethalityBonus: state?.lethalityBonus,
          cardContent: res?.message?.content ?? ""
        };
      }, { pcId: pc.id, weaponId: setupCheck.weaponId, targetId: target.id });

      expect(atkResult.hit).toBe(true);
      expect(atkResult.shifts).toBeGreaterThanOrEqual(6);
      expect(atkResult.baseLethality).toBe(5);
      expect(atkResult.lethalityBonus).toBe(2);
      expect(atkResult.effectiveLethality).toBe(7);
      expect(atkResult.shiftDamageBonus).toBe(Math.min(atkResult.shifts, 7));
      expect(atkResult.cardContent).toContain("Ampliar Letalidade +2");

      errors.assertNoErrors("v11-balance-update");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds, clearMessages: true });
    }
  });
});
