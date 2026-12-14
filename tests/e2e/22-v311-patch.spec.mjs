import { expect, test } from "@playwright/test";
import { E2E_PREFIX, loginToFoundryWorld, openActorSheet } from "./helpers/foundry-session.mjs";

test("v3.1.1 sincroniza Virtude, Proteções, carga, recarga e Forçar o Limite entre GM e proprietário", async ({ browser }, testInfo) => {
  const gm = await browser.newContext();
  const player = await browser.newContext();
  const gmPage = await gm.newPage();
  const playerPage = await player.newPage();
  let ids;

  try {
    await loginToFoundryWorld(gmPage);
    const playerUser = await loginToFoundryWorld(playerPage, {
      desiredUser: "TestBotPlayer", password: process.env.FOUNDRY_PLAYER_PASSWORD || ""
    });
    ids = await gmPage.evaluate(async ({ playerId, prefix }) => {
      const actor = await Actor.create({
        name: `${prefix} Agente 3.1.1`, type: "character", ownership: { [playerId]: 3 },
        system: {
          lucidity: { value: 4, max: 6 },
          mentalHealth: { affliction: 2 },
          defensiveProfile: { affinities: [
            { id: "innate", name: "Pele de Jade", kind: "protection", origin: "natural", damageTags: ["CO"], value: 2 }
          ] }
        }
      });
      const [weapon, reserve, armor] = await actor.createEmbeddedDocuments("Item", [
        {
          name: "Carabina de Teste", type: "weapon",
          system: {
            category: "firearm", attributeId: "reflexes", skillId: "ranged", damageFormula: "1d6",
            attackModes: [{ id: "standard", label: "Padrão", damageTags: ["BA", "IG"] }],
            ammo: { usesAmmo: true, category: "light", max: 5, current: 2 }
          }
        },
        { name: "Reserva", type: "gear", system: { quantity: 2, ammo: { isAmmo: true, category: "light" } } },
        {
          name: "Colete de Teste", type: "armor",
          system: {
            equipped: false, defensiveAffinities: [
              { id: "plate", name: "Placas", kind: "protection", damageTags: ["BA"], value: 3 }
            ]
          }
        }
      ]);
      return { actor: actor.id, weapon: weapon.id, reserve: reserve.id, armor: armor.id };
    }, { playerId: playerUser.userId, prefix: E2E_PREFIX });

    await openActorSheet(gmPage, ids.actor);
    await openActorSheet(playerPage, ids.actor);
    const gmSheet = gmPage.locator(".echoes-character-sheet");
    const playerSheet = playerPage.locator(".echoes-character-sheet");
    await gmSheet.locator('nav [data-tab="stats"]').click();
    await expect(playerSheet.locator('[data-action="activateVirtue"]')).toHaveCount(0);
    await gmSheet.locator('[data-action="activateVirtue"]:visible').first().click();
    await expect.poll(() => playerPage.evaluate((id) => {
      const { lucidity, mentalHealth } = game.actors.get(id).system;
      return [lucidity.value, mentalHealth.virtue, mentalHealth.affliction];
    }, ids.actor)).toEqual([4, true, null]);

    const protection = `[data-affinity-id="eq:${ids.armor}:plate"] [data-action="toggleProtection"]`;
    await gmSheet.locator('nav [data-tab="protections"]').click();
    await playerSheet.locator('nav [data-tab="protections"]').click();
    await expect(playerSheet.locator('[data-affinity-id="innate"] [data-action="toggleProtection"]')).toHaveCount(0);
    await gmSheet.locator('[data-affinity-id="innate"] [data-action="toggleProtection"]').click();
    await expect(playerSheet.locator('[data-affinity-id="innate"]')).toHaveClass(/is-inactive/);
    await playerSheet.locator(protection).click();
    await expect(gmSheet.locator(protection)).toHaveAttribute("aria-pressed", "true");

    await gmSheet.locator('nav [data-tab="inventory"]').click();
    await gmSheet.locator(`[data-action="toggleItemActive"][data-item-id="${ids.armor}"]`).click();
    await expect(playerSheet.locator(protection)).toHaveAttribute("aria-pressed", "false");

    await gmPage.evaluate(async ({ actor, weapon }) => game.actors.get(actor).items.get(weapon).sheet.render({ force: true }), ids);
    const weaponSheet = gmPage.locator(".echoes-item-sheet").filter({ has: gmPage.getByTestId("weapon-ammo-section") });
    await expect(weaponSheet.locator(".echoes-affinity-choice-group").nth(0).locator("input")).toHaveCount(4);
    await expect(weaponSheet.locator(".echoes-affinity-choice-group").nth(1).locator("input")).toHaveCount(11);
    await expect(weaponSheet.locator('[name="weaponDamageTag"][value="IG"]')).toBeChecked();
    await weaponSheet.locator('.echoes-affinity-choice:has(input[value="EL"])').click();
    await expect.poll(() => gmPage.evaluate(({ actor, weapon }) =>
      game.actors.get(actor).items.get(weapon).system.attackModes[0].damageTags, ids)).toContain("EL");
    await weaponSheet.screenshot({ path: testInfo.outputPath("editor-arma.png") });

    const current = weaponSheet.locator("[data-ammo-current]");
    await current.fill("9");
    await current.press("Tab");
    await expect(current).toHaveValue("5");
    await current.fill("2");
    await current.press("Tab");
    await expect(current).toHaveValue("2");
    const directUpdate = await playerPage.evaluate(async ({ actor, weapon }) => {
      const item = game.actors.get(actor).items.get(weapon);
      await item.update({ "system.ammo.current": 0 });
      return item.system.ammo.current;
    }, ids);
    expect(directUpdate).toBe(2);

    await playerSheet.locator('nav [data-tab="inventory"]').click();
    await playerSheet.getByTestId(`reload-weapon-${ids.weapon}`).click();
    await playerPage.locator('.echoes-dialog button[data-action="reload"]').click();
    await expect(current).toHaveValue("5");
    await expect.poll(() => gmPage.evaluate(({ actor, reserve }) => game.actors.get(actor).items.get(reserve).system.quantity, ids)).toBe(1);

    await gmPage.evaluate(async ({ actor, armor }) => game.actors.get(actor).items.get(armor).sheet.render({ force: true }), ids);
    await gmPage.getByTestId("armor-defensive-affinities").locator('[data-action="editItemDefensiveAffinity"]').click();
    const affinityDialog = gmPage.locator(".echoes-equipment-affinity-dialog");
    await expect(affinityDialog.locator(".echoes-affinity-choice")).toHaveCount(15);
    await expect(affinityDialog.locator('input[value="BA"]')).toBeChecked();
    await affinityDialog.locator('.echoes-affinity-choice:has(input[value="IG"])').click();
    await affinityDialog.screenshot({ path: testInfo.outputPath("editor-armadura.png") });
    await affinityDialog.locator('button[data-action="ok"]').click();
    await expect(gmPage.getByTestId("armor-defensive-affinities").locator('[title="Ígneo"]')).toBeVisible();

    const check = await gmPage.evaluate(async (id) => {
      const { rollCharacterCheck } = await import("/systems/echoes/module/services/rolls.mjs");
      const random = CONFIG.Dice.randomUniform;
      try {
        CONFIG.Dice.randomUniform = () => 0.85;
        const { message, roll } = await rollCharacterCheck(game.actors.get(id), { situationalBonus: 3, messageMode: "public" });
        CONFIG.Dice.randomUniform = () => 0.25;
        return { id: message.id, formula: roll.formula, total: roll.total };
      } finally {
        // Restauração depois que o cliente GM responder ao pedido de rerrolagem.
        globalThis.echoesTestRestoreDice = () => { CONFIG.Dice.randomUniform = random; };
      }
    }, ids.actor);
    const playerCard = playerPage.locator(`[data-message-id="${check.id}"]`).first();
    await playerCard.locator('[data-action="rerollWithPD"]').click();
    await playerPage.locator('.echoes-dialog button[data-action="yes"]').click();
    await expect(playerCard.locator(".echoes-roll-history")).toBeVisible();
    const result = await gmPage.evaluate(({ check, actor }) => {
      const message = game.messages.get(check.id);
      return {
        rolls: message.rolls.map(({ formula, total }) => ({ formula, total })),
        archived: message.flags.echoes.rollHistory[0][0],
        lucidity: game.actors.get(actor).system.lucidity.value
      };
    }, { check, actor: ids.actor });
    expect(result.rolls).toEqual([{ formula: check.formula, total: 19 }]);
    expect(result.archived).toMatchObject({ formula: check.formula, total: check.total, faces: [2, 2] });
    expect(result.lucidity).toBe(4);

    const damageId = await gmPage.evaluate(async ({ actor, weapon }) => {
      const { rollWeaponDamageManual } = await import("/systems/echoes/module/services/combat.mjs");
      const attacker = game.actors.get(actor);
      const { message } = await rollWeaponDamageManual(attacker, attacker.items.get(weapon), {
        attackSelection: { modeId: "standard" }, messageMode: "public"
      });
      return message.id;
    }, ids);
    const damageCard = playerPage.locator(`[data-message-id="${damageId}"]`);
    await expect(damageCard.locator("[data-damage-tag]")).toHaveCount(3);
    await expect(damageCard.locator('[data-damage-tag="BA"] svg')).toBeVisible();
    await expect(damageCard.locator('[data-damage-tag="IG"]')).toHaveAttribute("title", "Ígneo");
  } finally {
    if (ids) await gmPage.evaluate(async (id) => {
      globalThis.echoesTestRestoreDice?.();
      await game.actors.get(id)?.delete();
    }, ids.actor);
    await gm.close();
    await player.close();
  }
});
