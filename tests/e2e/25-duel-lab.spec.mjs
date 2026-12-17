import { test, expect } from "@playwright/test";
import { E2E_PREFIX, loginToFoundryWorld, createTestActor, reloadAndWaitReady } from "./helpers/foundry-session.mjs";

test("DUEL-LAB · GM e dois proprietários, sigilo, reconexão e desfecho", async ({ browser }) => {
  test.setTimeout(240_000);
  const gm = await browser.newPage();
  const players = await Promise.all([browser.newPage(), browser.newPage()]);
  const ids = [];
  const prefix = E2E_PREFIX + " " + Date.now().toString(36).slice(-4) + " ";
  const arena = page => page.locator("#echoes-duel-lab");
  const state = page => page.evaluate(() => game.settings.get("echoes", "experimentalDuelState"));
  const open = page => page.evaluate(async () => { await game.echoes.openDuelArena(); });
  const submit = (page, body) => page.evaluate(data => game.users.activeGM.query("echoes.duelLabSubmitChoice", data), body);
  let guest;
  let original;
  try {
    await loginToFoundryWorld(gm);
    const saved = await state(gm);
    if (saved?.engineState.status === "active") throw new Error("Duelo em andamento");
    original = { saved, flag: await gm.evaluate(() => game.settings.get("echoes", "experimentalDuels")) };
    if (original.flag) await gm.evaluate(() => game.settings.set("echoes", "experimentalDuels", false));
    expect(await gm.evaluate(() => game.settings.get("echoes", "experimentalDuels"))).toBe(false);
    await open(gm);
    await expect(gm.locator("#echoes-duel-app")).toBeVisible();
    await gm.evaluate(async () => {
      await Array.from(foundry.applications.instances.values()).find(app => app.id === "echoes-duel-app")?.close();
    });
    const player = process.env.FOUNDRY_PLAYER_USER || "TestBotPlayer";
    const owner = await gm.evaluate(name => game.users.getName(name).id, player);
    guest = await gm.evaluate(async name => {
      const user = await foundry.documents.User.create({ name, role: 1 });
      return { id: user.id, name: user.name };
    }, prefix);
    for (const [side, id] of [["A", owner], ["B", guest.id]]) {
      const actor = await createTestActor(gm, { name: prefix + (side === "A" ? "Ayla" : "Bento"), type: "character",
        ownership: { default: 0, [id]: 3 }, system: { lucidity: { value: 5, max: 6 } } });
      ids.push(actor.id);
    }
    await gm.evaluate(() => game.settings.set("echoes", "experimentalDuels", true));

    await open(gm);
    const setup = arena(gm);
    await setup.locator('[data-action="classic"]').click();
    await expect(gm.locator("#echoes-duel-app")).toBeVisible();
    await gm.evaluate(async () => { await Array.from(foundry.applications.instances.values()).find(app => app.id === "echoes-duel-app")?.close(); });
    if (saved) await setup.locator('[data-action="setup"]').click();
    await setup.locator('[name="actorA"]').selectOption(ids[0]);
    await setup.locator('[name="actorB"]').selectOption(ids[1]);
    await setup.locator('[name="preset"]').selectOption("epico");
    await setup.screenshot({ path: test.info().outputPath("criacao.png") });
    await setup.locator('[data-action="start"]').click();
    await expect(setup.locator("[data-side]")).toHaveCount(2);
    await setup.screenshot({ path: test.info().outputPath("arena.png") });
    await Promise.all(players.map(async (page, i) => {
      await page.addInitScript(() => localStorage.setItem("core.noCanvas", "true"));
      await loginToFoundryWorld(page, { desiredUser: i ? guest.name : player });
      await open(page);
      await expect(arena(page).locator('[data-action="submitChoice"]')).toHaveCount(1);
    }));
    const [a, b] = players;
    await arena(b).evaluate(node => node.style.width = "510px");
    await arena(b).screenshot({ path: test.info().outputPath("compacta.png") });
    const { duelId } = await state(gm);
    const choice = { duelId, revision: 0, side: "A", bet: 1, posture: "Técnica", attributeId: "physical", skillId: "melee" };
    expect(await submit(b, choice)).toMatchObject({ ok: false, reason: "noPermission" });
    expect(await submit(a, { ...choice, userId: guest.id })).toMatchObject({ ok: false, reason: "senderMismatch" });
    await arena(a).locator('[name="posture-A"][value="Técnica"]').check();
    await arena(a).locator('[name="bet-A"][value="1"]').check();
    await arena(a).locator('[data-action="submitChoice"]').click();
    await expect.poll(async () => (await state(b)).ready.A).toBe(true);
    expect(JSON.stringify(await state(b))).not.toMatch(/Técnica|"bet"|melee|"approach"/);
    await arena(b).screenshot({ path: test.info().outputPath("sigilo.png") });
    await reloadAndWaitReady(gm);
    await expect.poll(async () => (await state(gm)).ready.A).toBe(false);
    await open(gm);
    expect(await submit(a, choice)).toEqual({ ok: true });
    expect(await submit(b, { ...choice, side: "B" })).toEqual({ ok: true });
    expect((await state(gm)).engineState.revision).toBe(1);
    expect(await submit(a, choice)).toMatchObject({ ok: false });
    expect(await gm.evaluate(ids => ids.map(id => game.actors.get(id).system.lucidity.value), ids)).toEqual([4, 4]);
    await expect(arena(b).locator(".dl-history")).toHaveCount(1);
    // O chat flutuante pode desaparecer. Inspecionar cópia do card renderizado na largura real.
    const captureCard = async file => {
      const card = gm.locator(".echoes-duel-lab-card").last();
      await card.evaluate(node => {
        const copy = node.cloneNode(true);
        copy.id = "duel-test-preview";
        copy.style.cssText = "position:fixed;inset:10px auto auto 10px;width:272px;z-index:99999";
        document.body.append(copy);
      });
      const preview = gm.locator("#duel-test-preview");
      await expect(preview.locator(".dl-meter")).toBeVisible();
      await preview.screenshot({ path: test.info().outputPath(file), animations: "disabled" });
      await preview.evaluate(node => node.remove());
    };
    await captureCard("chat.png");
    const request = (page, method, body) => page.evaluate(([method, body]) =>
      game.users.activeGM.query("echoes.duelLab" + method, body), [method, body]);
    expect(await request(a, "Concede", { duelId, revision: 1, side: "A" })).toEqual({ ok: true });
    expect(await request(b, "RecordOutcome", { duelId, revision: 2, side: "B", text: "Poupar" })).toEqual({ ok: true });
    expect((await state(gm)).engineState.outcome).toBe("Poupar");

    await expect(setup.locator(".dl-finish")).toContainText(prefix + "Ayla desistiu");
    await expect(setup.locator(".dl-finish h2")).toContainText(prefix + "Bento venceu");
    await setup.screenshot({ path: test.info().outputPath("desistencia.png") });
    // Intercalar uma edição da ficha depois de A confirmar, antes da confirmação de B.
    const start = async (rounds = 1) => {
      await setup.locator('[data-action="setup"]').click();
      await setup.locator('[name="actorA"]').selectOption(ids[0]);
      await setup.locator('[name="actorB"]').selectOption(ids[1]);
      await setup.locator('[name="preset"]').selectOption("epico");
      await setup.locator('[name="maxRounds"]').fill(String(rounds));
      await setup.locator('[data-action="start"]').click();
      await expect(setup.locator('[data-action="interrupt"]')).toBeVisible();
      return (await state(gm)).duelId;
    };
    const interrupted = await start();
    const next = { ...choice, duelId: interrupted };
    expect(await submit(a, next)).toEqual({ ok: true });
    await gm.evaluate(id => game.actors.get(id).update({ "system.lucidity.value": 0 }), ids[0]);
    expect((await submit(b, { ...next, side: "B" })).ok).toBe(false);
    expect((await state(gm)).ready).toEqual({ A: false, B: false });
    expect(await gm.evaluate(id => game.actors.get(id).system.lucidity.value, ids[1])).toBe(4);
    expect((await request(b, "Interrupt", next)).ok).toBe(false);
    await setup.locator('[data-action="interrupt"]').click();
    await gm.locator('dialog button[data-action="yes"]').last().click();
    await expect.poll(async () => (await state(gm)).engineState.status).toBe("interrupted");

    // Dados iguais isolam o efeito das posturas e produzem uma virada de +1 para −1.
    await gm.evaluate(() => {
      window.labOriginalRandom = CONFIG.Dice.randomUniform;
      CONFIG.Dice.randomUniform = () => 0.5;
    });
    const reversal = await start(2);
    for (const revision of [0, 1]) {
      const round = { ...choice, duelId: reversal, revision, bet: 0 };
      expect(await submit(a, round)).toEqual({ ok: true });
      expect(await submit(b, { ...round, side: "B", posture: revision ? "Agressiva" : "Defensiva" })).toEqual({ ok: true });
    }
    const reversed = (await state(gm)).engineState.history.at(-1);
    expect(reversed.momentumBefore).toBe(1);
    expect(reversed.momentumAfter).toBe(-1);
    await expect(setup.locator(".dl-finish")).toBeVisible();
    await captureCard("virada.png");

    // RNG controlado apenas neste navegador do GM. Duplo crítico regular e desempate por iniciativa.
    await gm.evaluate(async ids => {
      await game.actors.get(ids[0]).update({ "system.lucidity.value": 1, "system.attributes.reflexes": 5 });
      await game.actors.get(ids[1]).update({ "system.lucidity.value": 1, "system.attributes.reflexes": 1 });
      CONFIG.Dice.randomUniform = () => 0.01;
    }, ids);
    const tieId = await start();
    for (const revision of [0, 1]) {
      const round = { ...choice, duelId: tieId, revision, bet: 1 - revision };
      expect(await submit(a, round)).toEqual({ ok: true });
      expect(await submit(b, { ...round, side: "B" })).toEqual({ ok: true });
    }
    const final = (await state(gm)).engineState;
    await expect(setup.locator(".dl-finish")).toBeVisible();
    await setup.screenshot({ path: test.info().outputPath("final.png") });
    expect(final.reason).toBe("desempate");
    expect(final.tiebreakRounds).toBe(1);
    expect(final.history[0].collapse.A.result).toBe("virtude");
    expect(final.history[1].rolls.A.breakdown.virtue).toBe(1);
    expect(final.history[1].collapse).toEqual({});
    await captureCard("critico.png");

    await gm.evaluate(async ids => {
      CONFIG.Dice.randomUniform = () => 0.95;
      for (const [i, id] of ids.entries()) {
        await game.actors.get(id).update({ "system.lucidity.value": 1, "system.mentalHealth.virtue": false,
          "system.mentalHealth.affliction": i ? null : 3 });
      }
    }, ids);
    const collapseId = await start();
    for (const [i, side] of ["A", "B"].entries()) {
      expect(await submit(players[i], { ...choice, side, duelId: collapseId })).toEqual({ ok: true });
    }
    const collapse = (await state(gm)).engineState;
    expect(collapse.reason).toBe("colapso");
    expect(collapse.history[0].collapse.B.result).toBe("aflição");
    await expect(setup.locator(".dl-finish")).toContainText("Incapacitação");
    await setup.screenshot({ path: test.info().outputPath("colapso.png") });
    await captureCard("aflicao.png");
  } finally {
    for (const page of players) await page.close();
    if (original) await gm.evaluate(async ({ ids, guest, original, prefix }) => {
      if (window.labOriginalRandom) CONFIG.Dice.randomUniform = window.labOriginalRandom;
      await game.settings.set("echoes", "experimentalDuels", false);
      await game.settings.set("echoes", "experimentalDuelState", original.saved);
      if (original.flag) await game.settings.set("echoes", "experimentalDuels", true);
      for (const msg of game.messages.filter(m => m.content.includes(prefix))) await msg.delete();
      for (const id of ids) await game.actors.get(id)?.delete();
      if (guest) await game.users.get(guest.id)?.delete();
    }, { ids, guest, original, prefix });
    await gm.close();
  }
});
