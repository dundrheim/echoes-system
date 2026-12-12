import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  reloadAndWaitReady,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes v1.0 Etapas 2, 2.5 e G3 (Foundry v14) — Card Único de Dano, Rerrolar (GM) In-Place e Hotbar de Armas", () => {
  test("valida dano no mesmo ChatMessage (sem 2ª mensagem), escolha tardia de alvo, Rerrolar (GM) no mesmo ChatMessage (a–i) com sync multiplayer e Hotbar de armas", async ({ browser }) => {
    test.setTimeout(150_000);
    const gmContext = await browser.newContext();
    const playerContext = await browser.newContext();
    const gmPage = await gmContext.newPage();
    const playerPage = await playerContext.newPage();

    const gmErrors = attachErrorCollectors(gmPage);
    const playerErrors = attachErrorCollectors(playerPage);

    const createdActorIds = [];
    const createdMacroIds = [];

    try {
      await loginToFoundryWorld(gmPage, { desiredUser: "TestBotGM" });
      await loginToFoundryWorld(playerPage, { desiredUser: "TestBotPlayer" });

      const actor = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Agente G3`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 3, intellect: 1, presence: 1, spirit: 1 },
          skills: { ranged: 3, melee: 2, perception: 2 },
          determination: { value: 3, max: 3 },
          downed: { active: true, lethal: true, reason: "rupture" },
          deathSaves: { successes: 1, failures: 1, stabilized: false, dead: false }
        }
      });
      createdActorIds.push(actor.id);

      const targetNpc = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Alvo Etapa 2`,
        type: "npc",
        system: {
          defenses: { physical: 8, mental: 9 },
          hp: { base: 3, value: 3, modifier: 0 },
          guard: { high: true, ignoreGuard: false },
          thresholds: { physical: { major: 9, severe: 12, rupture: 15 } }
        }
      });
      createdActorIds.push(targetNpc.id);

      for (const p of [gmPage, playerPage]) {
        const chatBtn = p.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
        if (await chatBtn.isVisible().catch(() => false)) await chatBtn.click();
      }

      const itemsInfo = await gmPage.evaluate(async (actorId) => {
        const a = game.actors.get(actorId);
        const [wep, arm] = await a.createEmbeddedDocuments("Item", [
          {
            name: "[E2E] Pistola G3",
            type: "weapon",
            system: {
              category: "firearm",
              firearmSize: "short",
              range: "short",
              attributeId: "reflexes",
              skillId: "ranged",
              damageFormula: "2d6",
              flatDamageBonus: 1,
              damageType: "physical"
            }
          },
          {
            name: "[E2E] Colete G3",
            type: "armor",
            system: { equipped: true, physicalThresholdBonus: 1 }
          }
        ]);
        return { weaponId: wep.id, weaponUuid: wep.uuid, armorUuid: arm.uuid };
      }, actor.id);

      // === ETAPA 2: ATAQUE SEM ALVO => Rola SÓ ataque; clicar Rolar dano atualiza o MESMO ChatMessage (ZERO 2ª mensagem!) ===
      const untargetedRes = await gmPage.evaluate(async ({ actorId, weaponId }) => {
        const a = game.actors.get(actorId);
        const w = a.items.get(weaponId);
        const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
        const res = await rollWeaponAttack(a, w, {
          targetActor: null,
          targetRange: "short"
        });
        return {
          messageId: res.message.id,
          msgCountAfterAttack: game.messages.size,
          rollsCount: res.message.rolls.length,
          hasDamageCalc: Boolean(res.damageCalc),
          damageState: res.message.flags?.echoes?.attackCard?.damageState,
          isFumble: Boolean(res.naturalCrit?.isNaturalFumble)
        };
      }, { actorId: actor.id, weaponId: itemsInfo.weaponId });

      expect(untargetedRes.rollsCount).toBe(1);
      expect(untargetedRes.hasDamageCalc).toBe(false);
      expect(untargetedRes.damageState).toBe("notRolled");

      if (!untargetedRes.isFumble) {
        const msgEl = gmPage.locator(`[data-message-id="${untargetedRes.messageId}"]`);
        const rollDmgBtn = msgEl.locator('[data-testid="chat-roll-deferred-damage"]');
        await expect(rollDmgBtn).toBeVisible();
        await rollDmgBtn.click();

        // Aguarda atualização IN-PLACE no MESMO card!
        await expect(msgEl.locator('[data-testid="chat-damage-section"]')).toBeVisible();
        await expect(msgEl.locator('[data-testid="chat-resolved-damage-summary"]')).toContainText("Perda de VIT não determinada");
        await expect(msgEl).not.toContainText("Efeito previsto");

        const afterDamageInfo = await gmPage.evaluate((msgId) => {
          const m = game.messages.get(msgId);
          return {
            msgCount: game.messages.size,
            rollsLen: m.rolls.length,
            damageState: m.flags?.echoes?.attackCard?.damageState,
            damageTotal: m.flags?.echoes?.damageTotal
          };
        }, untargetedRes.messageId);

        // Critério absoluto Etapa 2: ZERO nova mensagem criada no chat!
        expect(afterDamageInfo.msgCount).toBe(untargetedRes.msgCountAfterAttack);
        expect(afterDamageInfo.rollsLen).toBeGreaterThanOrEqual(2);
        expect(afterDamageInfo.damageState).toBe("damageRolled");
        expect(afterDamageInfo.damageTotal).toBeGreaterThan(0);

        // Segundo disparo programático também bloqueado pela máquina de estados
        const secondAttempt = await gmPage.evaluate(async (msgId) => {
          const m = game.messages.get(msgId);
          return (await game.echoes.rollAttackCardDamageInPlace(m)) === null;
        }, untargetedRes.messageId);
        expect(secondAttempt).toBe(true);

        // Escolha tardia de alvo no MESMO ChatMessage (sem criar 2ª mensagem!)
        const lateTargetInfo = await gmPage.evaluate(async ({ msgId, targetId }) => {
          const m = game.messages.get(msgId);
          const tgt = game.actors.get(targetId);
          const countBefore = game.messages.size;
          await game.echoes.assignTargetToAttackCard(m, { targetActor: tgt, armorApplicable: true });
          return {
            countBefore,
            countAfter: game.messages.size,
            hasTarget: m.flags?.echoes?.attackCard?.hasTarget,
            targetName: m.flags?.echoes?.attackCard?.targetName,
            hit: m.flags?.echoes?.hit
          };
        }, { msgId: untargetedRes.messageId, targetId: targetNpc.id });

        expect(lateTargetInfo.countAfter).toBe(lateTargetInfo.countBefore);
        expect(lateTargetInfo.hasTarget).toBe(true);
        expect(lateTargetInfo.targetName).toContain("Alvo Etapa 2");

        // === ETAPA 2.5: Rerrolar ataque NO MESMO CARD invalida dano pendente e NÃO cria nova mensagem! ===
        const rerollAtkInfo = await gmPage.evaluate(async (msgId) => {
          const m = game.messages.get(msgId);
          const countBefore = game.messages.size;
          const prevAtkTotal = m.rolls[0].total;
          const res = await game.echoes.gmRerollChatMessage(m, {
            rollIndex: 0,
            skipDialog: true
          });
          return {
            countBefore,
            countAfter: game.messages.size,
            sameId: res?.sameMessageId === msgId,
            prevAtkTotal,
            newAtkTotal: m.rolls[0].total,
            rollsLenAfter: m.rolls.length,
            damageStateAfter: m.flags?.echoes?.attackCard?.damageState,
            historyLen: m.flags?.echoes?.gmRerollHistory?.length ?? 0
          };
        }, untargetedRes.messageId);

        expect(rerollAtkInfo.sameId).toBe(true);
        expect(rerollAtkInfo.countAfter).toBe(rerollAtkInfo.countBefore); // (b) número de mensagens NÃO aumenta!
        expect(rerollAtkInfo.damageStateAfter).toBe("notRolled"); // (g) rerrolar ataque invalida dano pendente!
        expect(rerollAtkInfo.rollsLenAfter).toBe(1);
        expect(rerollAtkInfo.historyLen).toBe(1);

        // Confirma selo discreto "Rerrolado (GM)" no GM e no Player, mas histórico só para o GM!
        await expect(msgEl.locator('[data-testid="chat-gm-rerolled-badge"]')).toBeVisible();
        await expect(msgEl.locator('[data-testid="chat-gm-reroll-history-btn"]')).toBeVisible();
        const playerMsgEl = playerPage.locator(`[data-message-id="${untargetedRes.messageId}"]`);
        await expect(playerMsgEl.locator('[data-testid="chat-gm-rerolled-badge"]')).toBeVisible();
        await expect(playerMsgEl.locator('[data-testid="chat-gm-reroll-history-btn"]')).toHaveCount(0);
      }

      // === ETAPA 2.5 (e): Visibilidade Blind preservada NO MESMO CARD sem vazar para Player ===
      const blindRerollCheck = await gmPage.evaluate(async (actorId) => {
        const a = game.actors.get(actorId);
        const { rollCharacterCheck } = await import("/systems/echoes/module/services/rolls.mjs");
        const { message: origMsg } = await rollCharacterCheck(a, {
          attributeId: "reflexes",
          skillId: "ranged",
          difficulty: 10,
          messageMode: "blind"
        });
        const countBefore = game.messages.size;
        const res = await game.echoes.gmRerollChatMessage(origMsg, { skipDialog: true });
        return {
          origId: origMsg.id,
          sameId: res?.sameMessageId === origMsg.id,
          countBefore,
          countAfter: game.messages.size,
          blindAfter: Boolean(origMsg.blind),
          whisperLenAfter: origMsg.whisper instanceof Set ? origMsg.whisper.size : (origMsg.whisper?.length ?? 0),
          historyLen: origMsg.flags?.echoes?.gmRerollHistory?.length ?? 0
        };
      }, actor.id);

      expect(blindRerollCheck.sameId).toBe(true);
      expect(blindRerollCheck.countAfter).toBe(blindRerollCheck.countBefore);
      expect(blindRerollCheck.blindAfter).toBe(true);
      expect(blindRerollCheck.whisperLenAfter).toBeGreaterThan(0);
      expect(blindRerollCheck.historyLen).toBe(1);

      // Player NÃO vê conteúdo do card blind nem pode executar gmRerollChatMessage!
      const playerPermCheck = await playerPage.evaluate(async ({ blindId, origAttackId }) => {
        const msg = game.messages.get(blindId);
        const contentVisible = Boolean(msg?.isContentVisible);
        const atkMsg = game.messages.get(origAttackId);
        const nonGmBlocked = atkMsg ? (await game.echoes.gmRerollChatMessage(atkMsg, { skipDialog: true })) === null : true;
        return { contentVisible, nonGmBlocked };
      }, { blindId: blindRerollCheck.origId, origAttackId: untargetedRes.messageId });

      expect(playerPermCheck.contentVisible).toBe(false);
      expect(playerPermCheck.nonGmBlocked).toBe(true);

      // Menu de contexto real (botão direito) exibe "Rerrolar (GM)" para GM em card Echoes
      const targetMsgLi = gmPage.locator(`[data-message-id="${untargetedRes.messageId}"]`);
      await targetMsgLi.click({ button: "right" });
      await expect(gmPage.locator("#context-menu")).toContainText("Rerrolar (GM)");
      await gmPage.keyboard.press("Escape");

      // === ETAPA 2.5 (f): Death Save GM Reroll in-place custa 0 PD e mantém mesmo ChatMessage.id ===
      const dsReconcileCheck = await gmPage.evaluate(async (actorId) => {
        const a = game.actors.get(actorId);
        const pdBefore = a.system.determination.value;
        const dsBefore = foundry.utils.deepClone(a.system.deathSaves);
        const r = new foundry.dice.Roll("1d20");
        await r.evaluate();
        const { applyDeathSaveOutcome } = await import("/systems/echoes/module/services/death-saves.mjs");
        const applied = applyDeathSaveOutcome(dsBefore, r.total);
        await a.update({ "system.deathSaves": applied.next });

        const dsMsg = await foundry.documents.ChatMessage.implementation.create({
          author: game.user.id,
          speaker: foundry.documents.ChatMessage.getSpeaker({ actor: a }),
          rolls: [r],
          content: "<p>[E2E] Death Save G3</p>",
          flags: {
            echoes: {
              cardType: "deathSave",
              actorId: a.id,
              actorUuid: a.uuid,
              deathSaveBeforeSnapshot: dsBefore
            }
          }
        });
        const countBefore = game.messages.size;
        const reroll = await game.echoes.gmRerollChatMessage(dsMsg, {
          skipDialog: true,
          mode: "replace"
        });
        const expectedNext = applyDeathSaveOutcome(dsBefore, reroll.newRoll.total).next;
        return {
          sameId: reroll.sameMessageId === dsMsg.id,
          countBefore,
          countAfter: game.messages.size,
          pdBefore,
          pdAfter: a.system.determination.value,
          actualSuccesses: a.system.deathSaves.successes,
          actualFailures: a.system.deathSaves.failures,
          expectedSuccesses: expectedNext.successes,
          expectedFailures: expectedNext.failures,
          historyLen: dsMsg.flags?.echoes?.gmRerollHistory?.length ?? 0
        };
      }, actor.id);

      expect(dsReconcileCheck.sameId).toBe(true);
      expect(dsReconcileCheck.countAfter).toBe(dsReconcileCheck.countBefore);
      expect(dsReconcileCheck.pdAfter).toBe(dsReconcileCheck.pdBefore);
      expect(dsReconcileCheck.actualSuccesses).toBe(dsReconcileCheck.expectedSuccesses);
      expect(dsReconcileCheck.actualFailures).toBe(dsReconcileCheck.expectedFailures);
      expect(dsReconcileCheck.historyLen).toBe(1);

      // === ETAPA 2.5 (h): Refresh (F5) mantém resultado atualizado in-place ===
      await reloadAndWaitReady(gmPage);
      const afterReload = await gmPage.evaluate((msgId) => {
        const m = game.messages.get(msgId);
        return {
          exists: Boolean(m),
          gmRerolled: Boolean(m?.flags?.echoes?.gmRerolled),
          historyLen: m?.flags?.echoes?.gmRerollHistory?.length ?? 0
        };
      }, blindRerollCheck.origId);
      expect(afterReload.exists).toBe(true);
      expect(afterReload.gmRerolled).toBe(true);
      expect(afterReload.historyLen).toBe(1);

      // === G3.3: HOTBAR DE ARMA (intercepta só weapon; executa ataque; sobrevive rename e deleção) ===
      const hotbarRes = await gmPage.evaluate(async ({ weaponUuid, armorUuid }) => {
        const weapon = await fromUuid(weaponUuid);
        const armor = await fromUuid(armorUuid);
        const { isEchoesEmbeddedWeaponDrop } = await import("/systems/echoes/module/services/hotbar.mjs");

        const weaponIntercepted = isEchoesEmbeddedWeaponDrop({ type: "Item", uuid: weaponUuid }, weapon);
        const armorIntercepted = isEchoesEmbeddedWeaponDrop({ type: "Item", uuid: armorUuid }, armor);

        const macro = await game.echoes.createAndAssignWeaponMacro(weapon, 9);
        await weapon.update({ name: "[E2E] Pistola G3 Renomeada" });
        await weapon.parent.update({ name: "[E2E] Agente G3 Renomeado" });
        return {
          weaponIntercepted,
          armorIntercepted,
          macroId: macro?.id ?? null,
          macroFlag: Boolean(macro?.flags?.echoes?.weaponAttackMacro)
        };
      }, { weaponUuid: itemsInfo.weaponUuid, armorUuid: itemsInfo.armorUuid });

      expect(hotbarRes.weaponIntercepted).toBe(true);
      expect(hotbarRes.armorIntercepted).toBe(false);
      expect(hotbarRes.macroId).toBeTruthy();
      expect(hotbarRes.macroFlag).toBe(true);
      createdMacroIds.push(hotbarRes.macroId);

      await gmPage.evaluate((macroId) => {
        const m = game.macros.get(macroId);
        void m.execute();
      }, hotbarRes.macroId);

      const atkDlg = gmPage.locator(".echoes-dialog").last();
      await expect(atkDlg.locator('[data-testid="attack-dialog"]')).toBeVisible();
      await expect(atkDlg).toContainText("[E2E] Pistola G3 Renomeada");
      await expect(gmPage.locator(".echoes-item-sheet")).toHaveCount(0);
      await atkDlg.locator('button[data-action="cancel"]').click();

      expect(gmErrors.consoleErrors, `GM console errors: ${gmErrors.consoleErrors.join("; ")}`).toEqual([]);
      expect(gmErrors.pageErrors, `GM page errors: ${gmErrors.pageErrors.join("; ")}`).toEqual([]);
      expect(playerErrors.consoleErrors, `Player console errors: ${playerErrors.consoleErrors.join("; ")}`).toEqual([]);
      expect(playerErrors.pageErrors, `Player page errors: ${playerErrors.pageErrors.join("; ")}`).toEqual([]);
    } finally {
      if (createdMacroIds.length > 0) {
        await gmPage.evaluate(async (ids) => {
          const valid = ids.filter((id) => game.macros.has(id));
          if (valid.length) await foundry.documents.Macro.implementation.deleteDocuments(valid);
        }, createdMacroIds).catch(() => {});
      }
      await cleanupE2EDocuments(gmPage, { actorIds: createdActorIds });
      await gmContext.close();
      await playerContext.close();
    }
  });
});
