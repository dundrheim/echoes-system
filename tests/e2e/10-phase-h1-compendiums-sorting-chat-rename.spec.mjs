import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  createTestActor,
  openActorSheet,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

test.describe("Echoes Fase H1 (Foundry v14) — Compêndios, Skills Alfabéticas, Modo Nativo do Chat e Propagação de Rename", () => {
  test("valida criação de arma sem preset, compêndios com drag/drop independente, skills em ordem alfabética pt-BR, core.messageMode ao vivo e rename propagado para diálogo aberto", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    const createdTokenInfo = [];

    try {
      // 1. Verifica montagem dos 3 compêndios oficiais no Foundry v14
      const packCheck = await page.evaluate(async () => {
        const ids = ["echoes.arsenal", "echoes.armors", "echoes.gear"];
        const info = {};
        for (const id of ids) {
          const pack = game.packs.get(id);
          if (!pack) {
            info[id] = null;
            continue;
          }
          const docs = await pack.getDocuments();
          info[id] = {
            title: pack.metadata.label,
            count: docs.length,
            names: docs.map((d) => d.name),
            firstUuid: docs[0]?.uuid ?? null
          };
        }
        return info;
      });

      expect(packCheck["echoes.arsenal"], "Compêndio echoes.arsenal deve estar montado no mundo").not.toBeNull();
      expect(packCheck["echoes.armors"], "Compêndio echoes.armors deve estar montado no mundo").not.toBeNull();
      expect(packCheck["echoes.gear"], "Compêndio echoes.gear deve estar montado no mundo").not.toBeNull();
      expect(packCheck["echoes.arsenal"].count).toBe(52);
      expect(packCheck["echoes.armors"].count).toBe(10);
      expect(packCheck["echoes.gear"].count).toBeGreaterThanOrEqual(18);

      // 2. Cria personagem + alvo para testar inventário, skills e ataque
      const pc = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente H1 Original`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
          skills: { ranged: 3, melee: 2, perception: 2 }
        }
      });
      createdActorIds.push(pc.id);

      const targetNpc = await createTestActor(page, {
        name: `${E2E_PREFIX} Alvo H1 Original`,
        type: "npc",
        system: {
          npc: { category: "relevant" },
          defenses: { physical: 10, mental: 9 }
        }
      });
      createdActorIds.push(targetNpc.id);

      await openActorSheet(page, pc.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();

      // 3. Verifica ordem alfabética pt-BR das 15 Skills na aba Atributos e Skills
      await sheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      const renderedSkillNames = await sheet.locator(".echoes-skills-list .echoes-skill-name").allTextContents();
      expect(renderedSkillNames.map((s) => s.trim())).toEqual([
        "Armas Brancas",
        "Atletismo",
        "Canalização",
        "Combate Desarmado",
        "Conhecimento",
        "Furtividade",
        "Influência",
        "Investigação",
        "Medicina",
        "Percepção",
        "Pilotagem",
        "Pontaria",
        "Sobrevivência",
        "Subterfúgio",
        "Tecnologia"
      ]);

      // 4. Aba Inventário: criação personalizada de arma NÃO tem preset
      await sheet.locator('nav.echoes-tabs [data-tab="inventory"]').click();
      await sheet.locator('[data-testid="pc-add-weapon"]').click();
      const weaponSheet = page.locator(".echoes-item-sheet").last();
      await expect(weaponSheet).toBeVisible();
      await expect(weaponSheet.locator('[data-testid="weapon-preset-select"]')).toHaveCount(0);
      await expect(weaponSheet.locator('[data-testid="weapon-apply-preset"]')).toHaveCount(0);
      await weaponSheet.locator('input[name="name"]').fill(`${E2E_PREFIX} Arma Custom H1`);
      await weaponSheet.locator('input[name="system.damageFormula"]').fill("2d6");
      await weaponSheet.locator('input[name="name"]').press("Enter");
      await weaponSheet.locator('button[data-action="close"]').click();
      await expect(sheet.locator(".echoes-item-row", { hasText: `${E2E_PREFIX} Arma Custom H1` })).toBeVisible();

      // 5. Drag & Drop simulado de item do Compêndio Arsenal -> Inventário da ficha
      const dropResult = await page.evaluate(async ({ actorId }) => {
        const pack = game.packs.get("echoes.arsenal");
        const docs = await pack.getDocuments();
        const pistol = docs.find((d) => d.name.startsWith("Pistola de Serviço"));
        const sheetEl = document.querySelector(".echoes-character-sheet");
        const dropZone = sheetEl?.querySelector('[data-testid="inventory-dropzone"]') || sheetEl;
        const dt = new DataTransfer();
        dt.setData("text/plain", JSON.stringify({ type: "Item", uuid: pistol.uuid }));
        const dropEvent = new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt });
        dropZone.dispatchEvent(dropEvent);
        // Aguarda criação assíncrona no banco
        await new Promise((r) => setTimeout(r, 450));
        const actor = game.actors.get(actorId);
        const copied = actor.items.find((i) => i.name.startsWith("Pistola de Serviço"));
        return {
          copiedId: copied?.id ?? null,
          copiedFormula: copied?.system?.damageFormula ?? null,
          copiedRange: copied?.system?.range ?? null,
          copiedFirearmSize: copied?.system?.firearmSize ?? null,
          packItemId: pistol.id
        };
      }, { actorId: pc.id });

      expect(dropResult.copiedId).toBeTruthy();
      expect(dropResult.copiedFormula).toBe("2d8");
      expect(dropResult.copiedRange).toBe("medium");
      expect(dropResult.copiedFirearmSize).toBe("short");

      // Edita a cópia no inventário e verifica que o compêndio permanece INTACTO + cópia sobrevive a F5
      const editedCopy = await page.evaluate(async ({ actorId, itemId }) => {
        const actor = game.actors.get(actorId);
        const item = actor.items.get(itemId);
        await item.update({ name: "Pistola Customizada do Agente" });
        const pack = game.packs.get("echoes.arsenal");
        const docs = await pack.getDocuments();
        const original = docs.find((d) => d.name.startsWith("Pistola de Serviço"));
        return {
          actorItemName: actor.items.get(itemId)?.name,
          packStillHasOriginal: Boolean(original)
        };
      }, { actorId: pc.id, itemId: dropResult.copiedId });

      expect(editedCopy.actorItemName).toBe("Pistola Customizada do Agente");
      expect(editedCopy.packStillHasOriginal).toBe(true);

      // 6. Modo de rolagem nativo do chat (core.messageMode) sem dropdown próprio
      await sheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      await sheet.locator('button[data-action="rollSkill"][data-skill="perception"]').click();
      const rollDialog = page.locator(".echoes-dialog").last();
      await expect(rollDialog).toBeVisible();
      await expect(rollDialog.locator('select[name="messageMode"]')).toHaveCount(0);

      // Altera core.messageMode nativo para 'gm' (sussurro ao GM) com o diálogo já aberto e rola
      const rollMsgInfo = await page.evaluate(async () => {
        const prevMode = game.settings.get("core", "messageMode");
        await game.settings.set("core", "messageMode", "gm");
        return { prevMode, beforeCount: game.messages.size };
      });
      await rollDialog.locator('button[data-action="roll"]').click();

      const afterGmRoll = await page.evaluate(async ({ prevMode, beforeCount }) => {
        await new Promise((r) => setTimeout(r, 350));
        const msgs = Array.from(game.messages);
        const last = msgs[msgs.length - 1];
        const whisperCount = Array.isArray(last?.whisper) ? last.whisper.length : 0;
        await game.settings.set("core", "messageMode", prevMode);
        return {
          sizeIncreased: msgs.length > beforeCount,
          whisperCount,
          blind: Boolean(last?.blind)
        };
      }, rollMsgInfo);

      expect(afterGmRoll.sizeIncreased).toBe(true);
      expect(afterGmRoll.whisperCount).toBeGreaterThan(0);

      // 7. Propagação de renomeação (Actor + Token) para diálogo de ataque já aberto sem perder campos preenchidos
      const tokenSetup = await page.evaluate(async ({ npcId }) => {
        let scene = canvas?.scene || game.scenes.active || game.scenes.contents[0] || null;
        let createdTempScene = false;
        if (!scene) {
          scene = await foundry.documents.Scene.create({ name: "[E2E] Cena H1", active: true });
          createdTempScene = true;
        } else if (!scene.active) {
          await scene.activate();
        }
        await new Promise((r) => setTimeout(r, 350));
        const npc = game.actors.get(npcId);
        const created = await scene.createEmbeddedDocuments("Token", [
          {
            name: npc.name,
            actorId: npc.id,
            actorLink: false,
            x: 300,
            y: 300
          }
        ]);
        await new Promise((r) => setTimeout(r, 250));
        return {
          sceneId: scene.id,
          tokenId: created[0].id,
          createdTempScene
        };
      }, { npcId: targetNpc.id });
      createdTokenInfo.push(tokenSetup);

      await sheet.locator('nav.echoes-tabs [data-tab="inventory"]').click();
      const pistolRow = sheet.locator(".echoes-item-row", { hasText: "Pistola Customizada do Agente" });
      await expect(pistolRow).toBeVisible();
      await pistolRow.locator('[data-action="attackWeapon"]').click();

      const attackDialog = page.locator(".echoes-dialog").last();
      await expect(attackDialog).toBeVisible();
      await expect(attackDialog.locator('select[name="messageMode"]')).toHaveCount(0);
      await expect(attackDialog.locator(".window-title")).toContainText(`${E2E_PREFIX} Agente H1 Original`);

      // Preenche campo do diálogo ANTES da renomeação para garantir preservação
      await attackDialog.locator('input[name="situationalAttackBonus"]').fill("3");
      await attackDialog.locator('[name="targetKey"]').selectOption(tokenSetup.tokenId);

      // Renomeia o Actor atacante e o Token alvo enquanto o diálogo permanece aberto
      const newAttackerName = `${E2E_PREFIX} Agente H1 Renomeado`;
      const newTargetTokenName = `${E2E_PREFIX} Alvo Token Renomeado`;
      const protoTokenCheck = await page.evaluate(async ({ pcId, npcId, sceneId, tokenId, newAttackerName, newTargetTokenName }) => {
        const pcActor = game.actors.get(pcId);
        await pcActor.update({ name: newAttackerName });
        const scene = game.scenes.get(sceneId);
        await scene.updateEmbeddedDocuments("Token", [{ _id: tokenId, name: newTargetTokenName }]);

        // Também renomeia o Actor do NPC: prototypeToken.name atualiza para PRÓXIMOS tokens,
        // mas o Token já posicionado na cena preserva seu nome!
        const npcActor = game.actors.get(npcId);
        await npcActor.update({ name: "[E2E] NPC Futuro Renomeado" });
        const existingSceneTokenName = scene.tokens.get(tokenId)?.name ?? null;
        const nextTokenDoc = await npcActor.getTokenDocument({ x: 400, y: 400 });

        return {
          pcPrototypeName: pcActor.prototypeToken.name,
          npcPrototypeName: npcActor.prototypeToken.name,
          nextTokenName: nextTokenDoc.name,
          existingSceneTokenName
        };
      }, {
        pcId: pc.id,
        npcId: targetNpc.id,
        sceneId: tokenSetup.sceneId,
        tokenId: tokenSetup.tokenId,
        newAttackerName,
        newTargetTokenName
      });

      expect(protoTokenCheck.pcPrototypeName).toBe(newAttackerName);
      expect(protoTokenCheck.npcPrototypeName).toBe("[E2E] NPC Futuro Renomeado");
      expect(protoTokenCheck.nextTokenName).toBe("[E2E] NPC Futuro Renomeado");
      expect(protoTokenCheck.existingSceneTokenName).toBe(newTargetTokenName);

      await expect(attackDialog.locator(".window-title")).toContainText(newAttackerName);
      await expect(attackDialog.locator(`[name="targetKey"] option[value="${tokenSetup.tokenId}"]`)).toContainText(newTargetTokenName);
      await expect(attackDialog.locator('input[name="situationalAttackBonus"]')).toHaveValue("3");

      // Fecha diálogo de ataque
      await attackDialog.locator('button[data-action="cancel"]').click();

      // 8. Reload (F5) comprova persistência da cópia do compêndio e da renomeação
      await page.reload({ waitUntil: "domcontentloaded" });
      await loginToFoundryWorld(page);

      const postReload = await page.evaluate(({ pcId, itemId }) => {
        const actor = game.actors.get(pcId);
        return {
          actorName: actor?.name ?? null,
          itemName: actor?.items.get(itemId)?.name ?? null
        };
      }, { pcId: pc.id, itemId: dropResult.copiedId });

      expect(postReload.actorName).toBe(newAttackerName);
      expect(postReload.itemName).toBe("Pistola Customizada do Agente");

      expect(errors.consoleErrors, `Erros de console: ${errors.consoleErrors.join(" | ")}`).toEqual([]);
      expect(errors.pageErrors, `Exceções de página: ${errors.pageErrors.join(" | ")}`).toEqual([]);
    } finally {
      if (createdTokenInfo.length) {
        await page.evaluate(async (list) => {
          for (const { sceneId, tokenId, createdTempScene } of list) {
            const scene = game.scenes.get(sceneId);
            if (!scene) continue;
            if (createdTempScene) {
              await scene.delete();
            } else {
              await scene.deleteEmbeddedDocuments("Token", [tokenId]);
            }
          }
        }, createdTokenInfo).catch(() => {});
      }
      await cleanupE2EDocuments(page, { actorIds: createdActorIds, clearMessages: true });
    }
  });
});
