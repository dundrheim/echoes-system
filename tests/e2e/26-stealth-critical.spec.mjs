import { test, expect } from "@playwright/test";
import { loginToFoundryWorld, createTestActor, E2E_PREFIX } from "./helpers/foundry-session.mjs";

test("Furtividade e dano crítico em duas sessões", async ({ browser }) => {
  const gm = await browser.newPage();
  const player = await browser.newPage();
  const ids = [];
  let tokenId, secondId;
  try {
    await loginToFoundryWorld(gm);
    await loginToFoundryWorld(player, { desiredUser: process.env.FOUNDRY_PLAYER_USER || "TestBotPlayer" });
    const user = await player.evaluate(() => game.user.id);
    const pc = await createTestActor(gm, { name: E2E_PREFIX + " Espião", type: "character", system: { lucidity: { value: 6, max: 10 } }, ownership: { [user]: 3 } });
    ids.push(pc.id);
    const target = await createTestActor(gm, { name: E2E_PREFIX + " Vigia", type: "npc",
      system: { bonusChecks: [{ id: "awareness", label: "Atenção", bonus: 4 }] } });
    ids.push(target.id);
    [tokenId, secondId] = await gm.evaluate(async id => {
      const scene = game.scenes.active;
      const token = await game.actors.get(id).getTokenDocument({ x: scene.dimensions.sceneX, y: scene.dimensions.sceneY, actorLink: false });
      const docs = await scene.createEmbeddedDocuments("Token", [token.toObject(), { ...token.toObject(), x: token.x + scene.grid.size }]);
      return docs.map(doc => doc.id);
    }, target.id);
    await player.waitForFunction(id => canvas.tokens?.get(id), tokenId);
    await player.evaluate(async id => {
      const { openCharacterCheckDialog } = await import("/systems/echoes/module/ui/dialogs.mjs");
      void openCharacterCheckDialog(game.actors.get(id), { skillId: "stealth" });
    }, pc.id);
    const dialog = player.locator(".echoes-dialog").last();
    await dialog.locator('[name="stealthMode"]').selectOption("target");
    await expect(dialog.locator('[data-action="roll"]')).toBeDisabled();
    await player.evaluate(id => canvas.tokens.get(id).setTarget(true, { releaseOthers: true }), tokenId);
    await expect(dialog.locator("[data-observer]")).toContainText("Vigia");
    await player.evaluate(id => canvas.tokens.get(id).setTarget(true, { releaseOthers: false }), secondId);
    await expect(dialog.locator('[data-action="roll"]')).toBeDisabled();
    await player.evaluate(id => canvas.tokens.get(id).setTarget(false, { releaseOthers: false }), secondId);
    const deleted = await gm.evaluate(async id => {
      const doc = game.scenes.active.tokens.get(id);
      const uuid = doc.uuid;
      await doc.delete();
      return uuid;
    }, secondId);
    expect(await player.evaluate(({ id, deleted }) => game.users.activeGM.query("echoes.stealth", {
      actorUuid: game.actors.get(id).uuid, tokenUuid: deleted
    }), { id: pc.id, deleted })).toBeNull();
    await dialog.locator('[name="stealthMode"]').selectOption("conventional");
    await expect(dialog.locator('[name="difficultyPreset"]')).toBeVisible();
    await dialog.locator('[name="stealthMode"]').selectOption("target");
    await expect(dialog.locator('[name="difficultyPreset"]')).toBeHidden();
    await dialog.locator('[name="situationalBonus"]').fill("3");
    await dialog.locator('[data-action="roll"]').click();
    await expect.poll(() => player.evaluate(id => game.messages.find(m => m.flags.echoes?.actorId === id)?.id, pc.id)).toBeTruthy();
    const flags = await player.evaluate(id => game.messages.find(m => m.flags.echoes?.actorId === id).flags.echoes, pc.id);
    expect(flags.checkCard.observer.uuid).toContain(tokenId);
    expect(flags.difficulty).toBeNull();
    expect(flags.checkCard.shifts).toBeNull();
    expect(flags.checkCard.formula).toContain("+ 3");
    expect(await gm.evaluate(async ({ id, tokenId }) => {
      const { originalDifficulty } = await import("/systems/echoes/module/services/stealth.mjs");
      const msg = game.messages.find(m => m.flags.echoes?.actorId === id);
      await game.scenes.active.tokens.get(tokenId).actor.update({ "system.bonusChecks": [{ id: "awareness", label: "Atenção", bonus: 8 }] });
      await game.echoes.grantBinaryTacticalAdvantage(game.actors.get(id), { opId: msg.id });
      return originalDifficulty(msg);
    }, { id: pc.id, tokenId })).toBe(16);
    await player.waitForFunction(id => game.actors.get(id).flags.echoes?.tacticalBenefit?.available, pc.id);
    expect(await player.evaluate(async id => {
      const { rerollCheckWithDetermination } = await import("/systems/echoes/module/services/determination.mjs");
      const msg = game.messages.find(m => m.flags.echoes?.actorId === id);
      return (await rerollCheckWithDetermination(msg, { paymentMode: "vt", skipConfirm: true }))?.vtUsed;
    }, pc.id)).toBe(true);
    const after = await gm.evaluate(async id => {
      const msg = game.messages.find(m => m.flags.echoes?.actorId === id);
      const { originalDifficulty } = await import("/systems/echoes/module/services/stealth.mjs");
      const { rerollCheckWithDetermination } = await import("/systems/echoes/module/services/determination.mjs");
      const again = await rerollCheckWithDetermination(msg, { paymentMode: "lucidity", skipConfirm: true });
      return [originalDifficulty(msg), msg.flags.echoes.checkCard.observer.uuid, Boolean(again), msg.flags.echoes.difficulty];
    }, pc.id);
    expect(after).toEqual([16, flags.checkCard.observer.uuid, false, null]);
    const forcedId = await player.evaluate(async ({ id, tokenId }) => {
      const token = game.scenes.active.tokens.get(tokenId);
      return game.users.activeGM.query("echoes.stealth", {
        actorUuid: game.actors.get(id).uuid, tokenUuid: token.uuid, difficulty: 1, messageMode: "public"
      });
    }, { id: pc.id, tokenId });
    expect(await gm.evaluate(async id => {
      const { originalDifficulty } = await import("/systems/echoes/module/services/stealth.mjs");
      const { rerollCheckWithDetermination } = await import("/systems/echoes/module/services/determination.mjs");
      const msg = game.messages.get(id);
      const result = await rerollCheckWithDetermination(msg, { paymentMode: "lucidity", skipConfirm: true });
      return [originalDifficulty(msg), Boolean(result?.luciditySpent), msg.flags.echoes.checkCard.observer.uuid];
    }, forcedId)).toEqual([24, true, flags.checkCard.observer.uuid]);
    const attacks = await gm.evaluate(async ({ id, tokenId }) => {
      const actor = game.actors.get(id);
      const [weapon] = await actor.createEmbeddedDocuments("Item", [{ name: "Lâmina", type: "weapon",
        system: { category: "melee", range: "immediate", attributeId: "physical", skillId: "melee", damageFormula: "1d6+2", damageType: "physical" } }]);
      const { rollWeaponAttack } = await import("/systems/echoes/module/services/combat.mjs");
      const targetToken = game.scenes.active.tokens.get(tokenId);
      const old = CONFIG.Dice.randomUniform;
      try {
        CONFIG.Dice.randomUniform = () => 0.55;
        const options = { targetToken, situationalAttackBonus: 20 };
        const hit = await rollWeaponAttack(actor, weapon, { ...options, surprise: true });
        const normal = await rollWeaponAttack(actor, weapon, options);
        const miss = await rollWeaponAttack(actor, weapon, { ...options, surprise: true, situationalAttackBonus: -20 });
        const pending = await rollWeaponAttack(actor, weapon);
        const concurrent = await rollWeaponAttack(actor, weapon);
        const left = await rollWeaponAttack(actor, weapon);
        const guard = await rollWeaponAttack(actor, weapon, { targetActor: actor, situationalAttackBonus: 20, situationalDamageBonus: -5 });
        CONFIG.Dice.randomUniform = () => 0.05;
        const natural = await rollWeaponAttack(actor, weapon, { ...options, surprise: true });
        return {
          id: pending.message.id, leftId: left.message.id, guardId: guard.message.id, concurrentId: concurrent.message.id,
          combined: natural.message.flags.echoes.attackCard.isNaturalCrit,
          same: hit.attackRoll.formula === normal.attackRoll.formula,
          formulas: [hit, normal, natural].map(r => r.damageRoll?.formula.replaceAll(" ", "")),
          tag: hit.message.content.includes("critical-origins"),
          natural: hit.message.flags.echoes.attackCard.isNaturalCrit,
          missed: miss.hitInfo.hit === false && !miss.damageRoll, missId: miss.message.id
        };
      } finally { CONFIG.Dice.randomUniform = old; }
    }, { id: pc.id, tokenId });
    expect(attacks).toMatchObject({ combined: true, same: true, formulas: ["2d6+2", "1d6+2", "2d6+2"], tag: true, natural: false, missed: true });
    const attackId = attacks.id;
    await player.waitForFunction(id => game.messages.has(id), attackId);
    expect(await player.evaluate(async id => {
      const { rollAttackCardDamageInPlace } = await import("/systems/echoes/module/services/combat.mjs");
      return await rollAttackCardDamageInPlace(game.messages.get(id), { manualCritical: true });
    }, attackId)).toBeNull();
    expect(await gm.evaluate(async ({ missId, concurrentId }) => {
      const { rollAttackCardDamageInPlace } = await import("/systems/echoes/module/services/combat.mjs");
      const roll = id => rollAttackCardDamageInPlace(game.messages.get(id), { manualCritical: true });
      const both = await Promise.all([roll(concurrentId), roll(concurrentId)]);
      return [Boolean(await roll(missId)), both.filter(Boolean).length, Boolean(await roll(concurrentId))];
    }, attacks)).toEqual([false, 1, false]);
    await player.locator('[data-tab="chat"]').first().click();
    await player.locator(`#chat [data-message-id="${attacks.leftId}"] [data-action="rollDeferredDamage"]`).last().click();
    await expect.poll(() => gm.evaluate(id => game.messages.get(id).rolls.length, attacks.leftId)).toBe(2);
    expect(await gm.evaluate(id => game.messages.get(id).rolls[1].formula.replaceAll(" ", ""), attacks.leftId)).toBe("1d6+2");
    expect(await player.evaluate(async id => {
      const { applyAttackConsequenceDirect } = await import("/systems/echoes/module/services/consequences.mjs");
      const msg = game.messages.get(id);
      const params = { attackMessage: msg, targetActor: game.actors.get(msg.flags.echoes.actorId) };
      const results = await Promise.all([applyAttackConsequenceDirect(params), applyAttackConsequenceDirect(params)]);
      return results.filter(Boolean).length;
    }, attacks.guardId)).toBe(1);
    expect(await gm.evaluate(id => game.messages.get(id).flags.echoes.consequenceApplied, attacks.guardId)).toBe(true);
    await gm.locator('[data-tab="chat"]').first().click();
    const button = gm.locator(`#chat [data-message-id="${attackId}"] [data-action="rollDeferredDamage"]`).last();
    await button.click({ button: "right" });
    await gm.getByRole("button", { name: "Cancelar", exact: true }).last().click();
    await expect(button).toBeEnabled();
    await button.click({ button: "right" });
    await gm.getByRole("button", { name: "Confirmar crítico" }).click();
    await expect.poll(() => player.evaluate(id => game.messages.get(id)?.flags.echoes.attackCard.manualCritical, attackId)).toBe(true);
    expect(await gm.evaluate(id => game.messages.get(id).rolls.map(r => r.formula), attackId)).toEqual([expect.any(String), expect.stringMatching(/2d6 *\+ *2/)]);
  } finally {
    if (ids.length) await gm.evaluate(async ({ ids, tokenId, secondId }) => {
      if (secondId) await game.scenes.active.tokens.get(secondId)?.delete();
      if (tokenId) await game.scenes.active.tokens.get(tokenId)?.delete();
      const messages = game.messages.filter(m => ids.includes(m.flags.echoes?.actorId));
      for (const m of messages) await m.delete();
      for (const id of ids) await game.actors.get(id)?.delete();
    }, { ids, tokenId, secondId });
    await player.close();
    await gm.close();
  }
});
