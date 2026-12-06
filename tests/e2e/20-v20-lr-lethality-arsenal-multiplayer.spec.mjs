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

const PLAYER_USER = process.env.FOUNDRY_PLAYER_USER || "TestBotPlayer";

test.describe("Echoes v2.0 (Foundry v14) — LR Único, Escalonamento em Degraus de 3, Letalidade, Resiliência Sobrenatural e Multiplayer", () => {
  test("valida novo PC 5 PV + LR/2×LR, Arsenal v2.0 (15 armas), Letalidade vs Shifts, sync GM↔Jogador, Golpe Debilitante, Resiliência Sobrenatural e card histórico v1.1", async ({ browser }) => {
    test.setTimeout(150_000);
    const gmContext = await browser.newContext();
    const playerContext = await browser.newContext();
    const gmPage = await gmContext.newPage();
    const playerPage = await playerContext.newPage();

    const gmErrors = attachErrorCollectors(gmPage);
    const playerErrors = attachErrorCollectors(playerPage);

    const createdActorIds = [];
    try {
      await loginToFoundryWorld(gmPage);

      const playerUserId = await gmPage.evaluate((name) => {
        const u = game.users.find((x) => x.name.toLowerCase() === name.toLowerCase() && !x.isGM);
        return u?.id ?? null;
      }, PLAYER_USER);
      expect(playerUserId).toBeTruthy();

      // 1. Aguarda prontidão + migração v2.0 idempotente e valida Arsenal v2.0 (15 armas) no compêndio oficial
      const arsenalInfo = await gmPage.evaluate(async () => {
        if (game.echoes?.readyPromise) await game.echoes.readyPromise;
        const mig1 = await game.echoes.migrateWorldToV2({ force: true });
        const mig2 = await game.echoes.migrateWorldToV2({ force: true });
        const pack = game.packs.get("echoes.arsenal");
        const docs = pack ? await pack.getDocuments() : [];
        const rifle = docs.find((d) => d.system?.presetId === "assaultRifle");
        const shotgun = docs.find((d) => d.system?.presetId === "shotgun");
        const sniper = docs.find((d) => d.system?.presetId === "sniperRifle");
        return {
          count: docs.length,
          names: docs.map((d) => d.name),
          mig1Errors: mig1.errors,
          mig2Counts: { actors: mig2.migratedActors, items: mig2.migratedItems, tokens: mig2.migratedTokens },
          rifle: rifle ? { name: rifle.name, formula: rifle.system.damageFormula, flat: rifle.system.flatDamageBonus, lethality: rifle.system.lethality } : null,
          shotgun: shotgun ? { name: shotgun.name, formula: shotgun.system.damageFormula, flat: shotgun.system.flatDamageBonus, lethality: shotgun.system.lethality } : null,
          sniper: sniper ? { name: sniper.name, formula: sniper.system.damageFormula, flat: sniper.system.flatDamageBonus, lethality: sniper.system.lethality } : null
        };
      });
      expect(arsenalInfo.mig1Errors).toEqual([]);
      expect(arsenalInfo.mig2Counts).toEqual({ actors: 0, items: 0, tokens: 0 });
      expect(arsenalInfo.count, `Arsenal atual: ${arsenalInfo.names.join(", ")}`).toBe(15);
      expect(arsenalInfo.rifle).toMatchObject({ formula: "3d6", flat: 1, lethality: 6 });
      expect(arsenalInfo.shotgun).toMatchObject({ formula: "3d6", flat: 2, lethality: 4 });
      expect(arsenalInfo.sniper).toMatchObject({ formula: "3d6", flat: 3, lethality: 7 });

      // 2. Cria novo PC (sem passar hp -> deve nascer com 5/5 PV!) e um PC Defensor controlado pelo Jogador
      const attacker = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Agente v20 Atacante`,
        type: "character",
        system: {
          attributes: { physical: 3, reflexes: 5, intellect: 2, presence: 2, spirit: 4 },
          skills: { ranged: 5, melee: 4, perception: 3 }
        }
      });
      const defender = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Agente v20 Defensor`,
        type: "character",
        ownership: { default: 0, [playerUserId]: 3 },
        system: {
          attributes: { physical: 3, reflexes: 1, intellect: 1, presence: 1, spirit: 2 },
          skills: { perception: 1 }
        }
      });
      const boss = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Chefe Sobrenatural v20`,
        type: "npc",
        system: {
          npc: { category: "boss", supernaturalResilience: false },
          defenses: { physical: 6, mental: 6 },
          hp: { base: 10, value: 10, modifier: 0 },
          thresholds: {
            physical: { lr: 15 },
            mental: { lr: 13 }
          }
        }
      });
      createdActorIds.push(attacker.id, defender.id, boss.id);

      // Equipa Colete (+1) no Defensor -> Físico 3 (RF=2) + Colete 1 -> LR 12 / Debilitante 24; Mental Espírito 2 (RM=1) -> LR 10 / Debil 20
      await gmPage.evaluate(async (defId) => {
        const def = game.actors.get(defId);
        await def.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Colete Leve v20",
            type: "armor",
            system: { equipped: true, physicalThresholdBonus: 1, mentalThresholdBonus: 0, coverage: ["ballistic", "melee"] }
          }
        ]);
      }, defender.id);

      // Abre ficha do Defensor no GM e no Jogador simultaneamente para testar sincronização multiplayer
      await openActorSheet(gmPage, defender.id);
      const gmDefSheet = gmPage.locator(".echoes-character-sheet").last();
      await expect(gmDefSheet.locator('[data-testid="hp-count"]')).toHaveText("5 / 5");
      await expect(gmDefSheet.locator('[data-testid="pc-lr-physical-value"]')).toHaveText("12");
      await expect(gmDefSheet.locator('[data-testid="pc-debilitating-physical-value"]')).toContainText("24");
      await expect(gmDefSheet.locator('[data-testid="pc-lr-mental-value"]')).toHaveText("10");
      await expect(gmDefSheet.locator('[data-testid="pc-debilitating-mental-value"]')).toContainText("20");

      await loginToFoundryWorld(playerPage, { desiredUser: PLAYER_USER });
      await openActorSheet(playerPage, defender.id);
      const playerDefSheet = playerPage.locator(".echoes-character-sheet").last();
      await expect(playerDefSheet.locator('[data-testid="hp-count"]')).toHaveText("5 / 5");
      await expect(playerDefSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Alta");
      await expect(playerDefSheet.locator('[data-testid="pc-lr-physical-value"]')).toHaveText("12");
      await expect(playerDefSheet.locator('[data-testid="pc-debilitating-physical-value"]')).toContainText("24");

      // 3. Atacante recebe arma com Letalidade 3 e dano controlado (11 -> abaixo de LR 12 -> abre Guarda sem tirar PV!)
      const chatTabBtn = gmPage.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
      if (await chatTabBtn.isVisible().catch(() => false)) await chatTabBtn.click();

      const lowHit = await gmPage.evaluate(async ({ atkId, defId }) => {
        const atk = game.actors.get(atkId);
        const def = game.actors.get(defId);
        const [wpn] = await atk.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Soco Técnico v20",
            type: "weapon",
            system: {
              category: "unarmed",
              range: "immediate",
              attributeId: "reflexes",
              skillId: "ranged",
              damageFormula: "0",
              flatDamageBonus: 8, // + max 3 shifts (Letalidade 3) = max 11 (< LR 12!)
              lethality: 3,
              damageType: "physical"
            }
          }
        ]);
        const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
        for (let i = 0; i < 8; i++) {
          const res = await rollWeaponAttack(atk, wpn, {
            targetActor: def,
            targetRange: "immediate",
            armorApplicable: true
          });
          if (res?.hitInfo?.hit === true && !res?.naturalCrit?.isNaturalCrit) {
            const card = res.message.getFlag("echoes", "attackCard");
            return {
              shifts: res.hitInfo.shifts,
              shiftDamageBonus: res.hitInfo.shiftDamageBonus,
              effectiveLethality: card?.effectiveLethality,
              damageTotal: res.damageCalc?.total,
              cardContent: res.message.content
            };
          }
        }
        return null;
      }, { atkId: attacker.id, defId: defender.id });

      expect(lowHit).not.toBeNull();
      expect(lowHit.effectiveLethality).toBe(3);
      expect(lowHit.shiftDamageBonus).toBeLessThanOrEqual(3);
      expect(lowHit.damageTotal).toBeLessThan(12);
      expect(lowHit.cardContent).toContain("LR 12");

      // Aplica no 1 clique -> Guarda do Defensor abre no GM E sincroniza no cliente do Jogador (5/5 PV, Guarda Aberta)!
      await gmPage.locator('[data-testid="chat-apply-consequence"]').last().click();
      await expect(gmDefSheet.locator('[data-testid="hp-count"]')).toHaveText("5 / 5");
      await expect(gmDefSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Aberta");
      await expect(playerDefSheet.locator('[data-testid="hp-count"]')).toHaveText("5 / 5");
      await expect(playerDefSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Aberta");

      // 4. Ataque de 3 PV (Dano 18..20 com LR 12 -> 3 PV + restaura Guarda Alta + abre janela única de Sequela!)
      await gmPage.evaluate(async ({ atkId, defId }) => {
        const atk = game.actors.get(atkId);
        const def = game.actors.get(defId);
        const [wpn] = await atk.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Rifle Preciso v20",
            type: "weapon",
            system: {
              category: "firearm",
              firearmSize: "long",
              range: "long",
              attributeId: "reflexes",
              skillId: "ranged",
              damageFormula: "0",
              flatDamageBonus: 18, // 18 + 0..1 shifts -> 18..19 (< 24, >= 18 -> 3 PV + Sequela!)
              lethality: 1,
              damageType: "physical"
            }
          }
        ]);
        const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
        for (let i = 0; i < 8; i++) {
          const res = await rollWeaponAttack(atk, wpn, {
            targetActor: def,
            targetRange: "short",
            armorApplicable: true
          });
          if (res?.hitInfo?.hit === true && !res?.naturalCrit?.isNaturalCrit) break;
        }
      }, { atkId: attacker.id, defId: defender.id });

      await gmPage.locator('[data-testid="chat-apply-consequence"]').last().click();
      // 5 - 3 = 2/5 PV, Guarda restaurada para Alta (tanto no GM quanto no Jogador!)
      await expect(gmDefSheet.locator('[data-testid="hp-count"]')).toHaveText("2 / 5");
      await expect(gmDefSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Alta");
      await expect(playerDefSheet.locator('[data-testid="hp-count"]')).toHaveText("2 / 5");
      await expect(playerDefSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Alta");

      // Janela compacta de Sequela aberta por perda >= 3 PV
      const seqPrompt = gmPage.locator('[data-testid="post-damage-sequela-dialog"]');
      await expect(seqPrompt).toBeVisible();
      await seqPrompt.locator('[data-testid="sequela-prompt-description"]').fill("Perfuração torácica v20");
      await seqPrompt.locator("..").locator("..").locator('button[data-action="register"]').click();
      await expect(playerDefSheet.locator('[data-testid="sequelas-list"] input').first()).toHaveValue("Perfuração torácica v20");

      // 5. Chefe NPC com Resiliência Sobrenatural via UI: marca checkbox, confirma 2×LR = 30, recebe Dano 30 -> 4/10 PV SEM Downed!
      await openActorSheet(gmPage, boss.id);
      const bossSheet = gmPage.locator(".echoes-npc-sheet").last();
      await expect(bossSheet).toBeVisible();
      await expect(bossSheet.locator('[data-testid="npc-phys-debilitating"]')).toHaveText("30");
      const resilienceCheckbox = bossSheet.locator('[data-testid="npc-supernatural-resilience"]');
      await resilienceCheckbox.check();
      await expect(resilienceCheckbox).toBeChecked();

      await gmPage.evaluate(async ({ atkId, bossId }) => {
        const atk = game.actors.get(atkId);
        const tgt = game.actors.get(bossId);
        const [wpn] = await atk.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Canhão Antimaterial v20",
            type: "weapon",
            system: {
              category: "firearm",
              firearmSize: "long",
              range: "veryLong",
              attributeId: "reflexes",
              skillId: "ranged",
              damageFormula: "0",
              flatDamageBonus: 30,
              lethality: 0,
              damageType: "physical"
            }
          }
        ]);
        const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
        for (let i = 0; i < 6; i++) {
          const res = await rollWeaponAttack(atk, wpn, {
            targetActor: tgt,
            targetRange: "short",
            armorApplicable: false
          });
          if (res?.hitInfo?.hit === true) break;
        }
      }, { atkId: attacker.id, bossId: boss.id });

      await gmPage.locator('[data-testid="chat-apply-consequence"]').last().click();
      // Fecha janela de Sequela sem registrar só para validar que o Chefe ficou em 4/10 PV e NÃO ficou Downed!
      const bossSeqPrompt = gmPage.locator('[data-testid="post-damage-sequela-dialog"]');
      await expect(bossSeqPrompt).toBeVisible();
      await bossSeqPrompt.locator("..").locator("..").locator('button[data-action="skip"]').click();

      await expect(bossSheet.locator('[data-testid="hp-count"]')).toHaveText("4 / 10");
      await expect(bossSheet.locator('[data-testid="status-downed-badge"]')).toHaveCount(0);
      await expect(bossSheet.locator('[data-testid="critical-injuries-bar"]')).toBeVisible();

      // 6. Renderização defensiva de card histórico v1.1 (sem lr, usando major/severe/rupture) sem erros de console
      const legacyCardCreated = await gmPage.evaluate(async () => {
        const html = await foundry.applications.handlebars.renderTemplate(
          "systems/echoes/templates/chat/attack-card.hbs",
          {
            weaponName: "Pistola Histórica v1.1",
            actorName: "Agente Legado",
            hasTarget: true,
            canRevealTargetStats: true,
            targetName: "Alvo Legado",
            defenseLabel: "Defesa Física",
            targetDefenseInfo: { total: 11 },
            targetThresholdsInfo: {
              major: 10,
              severe: 13,
              rupture: 16
            },
            hitInfo: { hasTarget: true, hit: true, shifts: 3, shiftDamageBonus: 3, effectiveLethality: 5 },
            attackTotal: 14,
            attackFormula: "2d6 + 4",
            damageState: "applied",
            appliedSummaryText: "−1 PV (3 → 2/3)"
          }
        );
        const msg = await ChatMessage.create({
          content: html,
          flags: { echoes: { cardType: "attack" } }
        });
        return {
          id: msg.id,
          containsLegacyTriple: html.includes("10") && html.includes("13") && html.includes("16") && !html.includes("LR ")
        };
      });
      expect(legacyCardCreated.containsLegacyTriple).toBe(true);

      // 7. Recarrega GM (F5) e confirma persistência de Resiliência Sobrenatural e 4/10 PV no Chefe
      await reloadAndWaitReady(gmPage);
      const persistedBoss = await gmPage.evaluate((id) => {
        const b = game.actors.get(id);
        return {
          hp: b.system.hp.value,
          max: b.system.derived.hp.max,
          resilience: b.system.npc.supernaturalResilience,
          lr: b.system.derived.lr.physical,
          debilitating: b.system.derived.debilitating.physical,
          downed: b.system.downed.active
        };
      }, boss.id);
      expect(persistedBoss).toEqual({
        hp: 4,
        max: 10,
        resilience: true,
        lr: 15,
        debilitating: 30,
        downed: false
      });

      gmErrors.assertNoErrors("v20-gm-lr-lethality-arsenal");
      playerErrors.assertNoErrors("v20-player-multiplayer-sync");
    } finally {
      await cleanupE2EDocuments(gmPage, { actorIds: createdActorIds, clearMessages: true });
      await playerContext.close();
      await gmContext.close();
    }
  });
});
