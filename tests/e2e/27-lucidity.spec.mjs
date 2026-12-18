import { test, expect } from "@playwright/test";
import { loginToFoundryWorld, createTestActor, openActorSheet, E2E_PREFIX } from "./helpers/foundry-session.mjs";

test("Lucidez de agente legado persiste após recarga e efeitos temporários", async ({ page }) => {
  await loginToFoundryWorld(page);
  const { id } = await createTestActor(page, {
    name: E2E_PREFIX + " Lucidez", type: "character",
    system: { schemaVersion: 6, level: 10, attributes: { spirit: 5 }, lucidity: { value: 15, max: 17 } }
  });
  try {
    await page.reload();
    await page.waitForFunction(() => game.ready && Boolean(game.echoes?.readyPromise));
    await page.evaluate(() => game.echoes.readyPromise);
    await openActorSheet(page, id);
    const card = page.locator('[data-testid="lucidity"]').last();
    await expect(card.locator(".echoes-hp-count")).toHaveText("12 / 12");
    await expect(card.locator(".echoes-resource-title")).toHaveAttribute("title", /3 \+ Espírito/);
    const penalty = await page.evaluate(async id => {
      const [effect] = await game.actors.get(id).createEmbeddedDocuments("ActiveEffect", [{
        name: "Penalidade LUC", changes: [{ key: "system.lucidity.max", mode: 2, value: "-2" }]
      }]);
      return effect.id;
    }, id);
    await page.waitForFunction(id => game.actors.get(id)._source.system.lucidity.value === 10, id, { timeout: 5000 });
    await page.evaluate(({ id, penalty }) => game.actors.get(id).effects.get(penalty).delete(), { id, penalty });
    await expect(card.locator(".echoes-hp-count")).toHaveText("10 / 12");
    const values = await page.evaluate(async id => {
      const actor = game.actors.get(id);
      const [effect] = await actor.createEmbeddedDocuments("ActiveEffect", [{
        name: "Bônus LUC", changes: [{ key: "system.lucidity.max", mode: 2, value: "2" }]
      }]);
      const max = actor.system.lucidity.max;
      await actor.update({ "system.lucidity": { value: 5, max } });
      const boosted = actor.system.lucidity.max;
      await effect.delete();
      await actor.update({ "system.level": 5, "system.attributes.spirit": 4 });
      const reduced = actor.system.lucidity.max;
      const [spirit] = await actor.createEmbeddedDocuments("ActiveEffect", [{
        name: "Bônus ESP", changes: [{ key: "system.attributes.spirit", mode: 2, value: "1" }]
      }]);
      const temporary = actor.system.lucidity.max;
      await spirit.delete();
      return [max, boosted, actor.system.lucidity.value, reduced, temporary, actor.system.lucidity.max];
    }, id);
    expect(values).toEqual([14, 14, 5, 9, 10, 9]);
  } finally {
    await page.evaluate(id => game.actors.get(id)?.delete(), id);
  }
});
