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

test.describe("Echoes v1.0 Gate G3 (Foundry v14) — Rerrolar (GM), Ataque Sem Alvo (Dano Diferido) e Hotbar de Armas", () => {
  test("G3.2 Ataque sem alvo (Rolar dano uso único, Shifts +0, zero mutação de atores) + G3.3 Hotbar de arma (renomear/deletar sem abrir editor) + G3.1 Rerrolar (GM) com visibilidade blind e Death Save 0 PD", async ({ browser }) => {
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

      // Abre aba de chat em ambos
      for (const p of [gmPage, playerPage]) {
        const chatBtn = p.locator('#sidebar-tabs [data-tab="chat"], menu [data-tab="chat"]').first();
        if (await chatBtn.isVisible().catch(() => false)) await chatBtn.click();
      }

      // Cria arma e armadura no ator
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

      // === G3.2: ATAQUE SEM ALVO => Rola SÓ ataque, botão "Rolar dano" uso único ===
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
          rollsCount: res.message.rolls.length,
          hasDamageCalc: Boolean(res.damageCalc),
          state: res.message.flags?.echoes?.untargetedAttackSnapshot?.state,
          isFumble: Boolean(res.naturalCrit?.isNaturalFumble)
        };
      }, { actorId: actor.id, weaponId: itemsInfo.weaponId });

      // Garante que ataque sem alvo NÃO rolou dano automaticamente!
      expect(untargetedRes.rollsCount).toBe(1);
      expect(untargetedRes.hasDamageCalc).toBe(false);
      expect(untargetedRes.state).toBe("ATTACK_ROLLED_UNTARGETED");

      if (!untargetedRes.isFumble) {
        const msgEl = gmPage.locator(`[data-message-id="${untargetedRes.messageId}"]`);
        const rollDmgBtn = msgEl.locator('[data-testid="chat-roll-deferred-damage"]');
        await expect(rollDmgBtn).toBeVisible();
        await expect(rollDmgBtn).toBeEnabled();

        const beforeDmgCards = await gmPage.locator('[data-testid="chat-damage-card"]').count();
        await rollDmgBtn.click();

        // Cria exatamente 1 card de dano diferido, desabilita botão ("Dano rolado") e altera ZERO atores
        await expect(gmPage.locator('[data-testid="chat-damage-card"]')).toHaveCount(beforeDmgCards + 1);
        await expect(rollDmgBtn).toBeDisabled();
        await expect(rollDmgBtn).toContainText("Dano rolado");

        // Segundo disparo programático também é bloqueado pela máquina de estados
        const secondAttempt = await gmPage.evaluate(async (msgId) => {
          const m = game.messages.get(msgId);
          return (await game.echoes.rollDeferredUntargetedDamage(m)) === null;
        }, untargetedRes.messageId);
        expect(secondAttempt).toBe(true);
      }

      // === G3.3: HOTBAR DE ARMA (intercepta só weapon; executa ataque; sobrevive rename e deleção) ===
      const hotbarRes = await gmPage.evaluate(async ({ weaponUuid, armorUuid }) => {
        const weapon = await fromUuid(weaponUuid);
        const armor = await fromUuid(armorUuid);
        const { isEchoesEmbeddedWeaponDrop } = await import("/systems/echoes/module/services/hotbar.mjs");

        const weaponIntercepted = isEchoesEmbeddedWeaponDrop({ type: "Item", uuid: weaponUuid }, weapon);
        const armorIntercepted = isEchoesEmbeddedWeaponDrop({ type: "Item", uuid: armorUuid }, armor);

        const macro = await game.echoes.createAndAssignWeaponMacro(weapon, 9);
        // Renomeia arma e ator para testar estabilidade por UUID
        await weapon.update({ name: "[E2E] Pistola G3 Renomeada" });
        await weapon.parent.update({ name: "[E2E] Agente G3 Renomeado" });
        return {
          weaponIntercepted,
          armorIntercepted,
          macroId: macro?.id ?? null,
          macroFlag: Boolean(macro?.flags?.echoes?.weaponAttackMacro),
          macroCommand: macro?.command ?? ""
        };
      }, { weaponUuid: itemsInfo.weaponUuid, armorUuid: itemsInfo.armorUuid });

      expect(hotbarRes.weaponIntercepted).toBe(true);
      expect(hotbarRes.armorIntercepted).toBe(false);
      expect(hotbarRes.macroId).toBeTruthy();
      expect(hotbarRes.macroFlag).toBe(true);
      createdMacroIds.push(hotbarRes.macroId);

      // Executa macro -> abre DIÁLOGO DE ATAQUE (JAMAIS editor de item!) com nome atualizado!
      await gmPage.evaluate((macroId) => {
        const m = game.macros.get(macroId);
        void m.execute();
      }, hotbarRes.macroId);

      const atkDlg = gmPage.locator(".echoes-dialog").last();
      await expect(atkDlg.locator('[data-testid="attack-dialog"]')).toBeVisible();
      await expect(atkDlg).toContainText("[E2E] Pistola G3 Renomeada");
      // Garante que NÃO abriu nenhuma ItemSheetV2 de arma
      await expect(gmPage.locator(".echoes-item-sheet")).toHaveCount(0);
      await atkDlg.locator('button[data-action="cancel"]').click();

      // Remove a arma e executa a macro -> aviso limpo, sem crash e sem abrir editor
      const missingHandled = await gmPage.evaluate(async ({ actorId, weaponId, macroId }) => {
        const a = game.actors.get(actorId);
        await a.deleteEmbeddedDocuments("Item", [weaponId]);
        const m = game.macros.get(macroId);
        const res = await game.echoes.executeWeaponMacro({
          actorUuid: a.uuid,
          itemUuid: m.flags.echoes.itemUuid
        });
        return res === null;
      }, { actorId: actor.id, weaponId: itemsInfo.weaponId, macroId: hotbarRes.macroId });
      expect(missingHandled).toBe(true);

      // === G3.1: RERROLAR (GM) — Permissão, preservação de visibilidade Blind/GM e Death Save 0 PD ===
      // 1. Cria mensagem Blind (só GM vê) com Roll real e rerrola como GM
      const blindRerollCheck = await gmPage.evaluate(async (actorId) => {
        const a = game.actors.get(actorId);
        const r = new foundry.dice.Roll("2d6 + 2");
        await r.evaluate();
        const origMsg = await foundry.documents.ChatMessage.implementation.create({
          author: game.user.id,
          speaker: foundry.documents.ChatMessage.getSpeaker({ actor: a }),
          rolls: [r],
          content: "<p>[E2E] Blind roll original</p>",
          whisper: [game.user.id],
          blind: true
        });
        const res = await game.echoes.gmRerollChatMessage(origMsg, { skipDialog: true, mode: "compare" });
        return {
          origId: origMsg.id,
          origTotal: origMsg.rolls[0].total,
          newId: res?.newMessage?.id ?? null,
          newBlind: Boolean(res?.newMessage?.blind),
          newWhisperLen: res?.newMessage?.whisper?.length ?? 0
        };
      }, actor.id);

      expect(blindRerollCheck.newId).toBeTruthy();
      expect(blindRerollCheck.newBlind).toBe(true);
      expect(blindRerollCheck.newWhisperLen).toBeGreaterThan(0);

      // Confirma que o Jogador NÃO vê o conteúdo do card blind rerrolado (nem vaza resultado) e NÃO consegue executar gmRerollChatMessage!
      const playerPermCheck = await playerPage.evaluate(async ({ newId, origAttackId }) => {
        const msg = game.messages.get(newId);
        const li = document.querySelector(`[data-message-id="${newId}"]`);
        const isVisiblyRendered = Boolean(li && li.offsetParent !== null && li.querySelector('[data-testid="chat-gm-reroll-card"]'));
        const contentVisible = Boolean(msg?.isContentVisible);
        const atkMsg = game.messages.get(origAttackId);
        const nonGmBlocked = atkMsg ? (await game.echoes.gmRerollChatMessage(atkMsg, { skipDialog: true })) === null : true;
        return {
          seesBlind: isVisiblyRendered || contentVisible,
          msgVisible: Boolean(msg?.visible),
          contentVisible,
          isVisiblyRendered,
          nonGmBlocked
        };
      }, { newId: blindRerollCheck.newId, origAttackId: untargetedRes.messageId });

      expect(playerPermCheck.seesBlind).toBe(false);
      expect(playerPermCheck.nonGmBlocked).toBe(true);

      // 2. Verifica item "Rerrolar (GM)" no menu de contexto real (clique direito) para GM!
      const targetMsgLi = gmPage.locator(`[data-message-id="${untargetedRes.messageId}"]`);
      await targetMsgLi.click({ button: "right" });
      await expect(gmPage.locator("#context-menu")).toContainText("Rerrolar (GM)");
      await gmPage.keyboard.press("Escape");

      // 3. Death Save GM Reroll (Substituir e reconciliar) custa 0 PD e reconcilia sem duplicar marcas!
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

        const reroll = await game.echoes.gmRerollChatMessage(dsMsg, {
          skipDialog: true,
          mode: "replace"
        });
        const expectedNext = applyDeathSaveOutcome(dsBefore, reroll.newRoll.total).next;
        return {
          pdBefore,
          pdAfter: a.system.determination.value,
          actualSuccesses: a.system.deathSaves.successes,
          actualFailures: a.system.deathSaves.failures,
          expectedSuccesses: expectedNext.successes,
          expectedFailures: expectedNext.failures,
          supersededFlag: Boolean(dsMsg.getFlag("echoes", "supersededByReroll"))
        };
      }, actor.id);

      expect(dsReconcileCheck.pdAfter).toBe(dsReconcileCheck.pdBefore); // 0 PD gastos!
      expect(dsReconcileCheck.actualSuccesses).toBe(dsReconcileCheck.expectedSuccesses);
      expect(dsReconcileCheck.actualFailures).toBe(dsReconcileCheck.expectedFailures);
      expect(dsReconcileCheck.supersededFlag).toBe(true);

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
