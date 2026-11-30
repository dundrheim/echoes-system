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

test.describe("Echoes v14 — Inicialização, Fichas PC/NPC, 4 Abas e Persistência", () => {
  test("inicializa o sistema Echoes no Foundry v14 sem erros e registra DataModels", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    const meta = await loginToFoundryWorld(page);

    expect(meta.version.startsWith("14.")).toBe(true);
    expect(meta.systemId).toBe("echoes");

    const registry = await page.evaluate(() => ({
      actorModels: Object.keys(CONFIG.Actor.dataModels).sort(),
      itemModels: Object.keys(CONFIG.Item.dataModels).sort(),
      hasChatModes: Boolean(CONFIG.ChatMessage?.modes?.public),
      actorDocClass: CONFIG.Actor.documentClass?.name,
      itemDocClass: CONFIG.Item.documentClass?.name
    }));

    expect(registry.actorModels).toEqual(["character", "npc"]);
    expect(registry.itemModels).toEqual(["armor", "gear", "gift", "manifestation", "weapon"]);
    expect(registry.hasChatModes).toBe(true);
    expect(registry.actorDocClass).toBe("EchoesActor");
    expect(registry.itemDocClass).toBe("EchoesItem");

    errors.assertNoErrors("boot");
  });

  test("cria PC, valida exatamente 4 abas, recalcula derivados e persiste após F5", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const pc = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente Vance`,
        type: "character"
      });
      createdActorIds.push(pc.id);

      await openActorSheet(page, pc.id);

      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();

      // Exatamente 4 abas principais na ordem canônica
      const tabLinks = sheet.locator('nav.echoes-tabs [data-tab]');
      await expect(tabLinks).toHaveCount(4);
      await expect(tabLinks.nth(0)).toHaveAttribute("data-tab", "bio");
      await expect(tabLinks.nth(1)).toHaveAttribute("data-tab", "stats");
      await expect(tabLinks.nth(2)).toHaveAttribute("data-tab", "gifts");
      await expect(tabLinks.nth(3)).toHaveAttribute("data-tab", "inventory");

      // Aba 1: Bio — editar codinome
      const bioPanel = sheet.locator('section.tab[data-tab="bio"]');
      await expect(bioPanel).toBeVisible();
      const aliasInput = sheet.locator('input[name="system.bio.alias"]');
      await aliasInput.fill("Espectro");
      await aliasInput.blur();

      // Aba 2: Atributos e Skills — Físico 2, Reflexos 2, Espírito 1, Percepção 3
      await sheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      await expect(sheet.locator('section.tab[data-tab="stats"]')).toBeVisible();

      const incAttr = (id) => sheet.locator(`button[data-action="stepStat"][data-path="system.attributes.${id}"][data-delta="1"]`);
      const incSkill = (id) => sheet.locator(`button[data-action="stepStat"][data-path="system.skills.${id}"][data-delta="1"]`);

      await incAttr("physical").click();
      await expect(sheet.locator('input[name="system.attributes.physical"]')).toHaveValue("1");
      await incAttr("physical").click();
      await expect(sheet.locator('input[name="system.attributes.physical"]')).toHaveValue("2");

      await incAttr("reflexes").click();
      await expect(sheet.locator('input[name="system.attributes.reflexes"]')).toHaveValue("1");
      await incAttr("reflexes").click();
      await expect(sheet.locator('input[name="system.attributes.reflexes"]')).toHaveValue("2");

      await incAttr("spirit").click();
      await expect(sheet.locator('input[name="system.attributes.spirit"]')).toHaveValue("1");

      await incSkill("perception").click();
      await expect(sheet.locator('input[name="system.skills.perception"]')).toHaveValue("1");
      await incSkill("perception").click();
      await expect(sheet.locator('input[name="system.skills.perception"]')).toHaveValue("2");
      await incSkill("perception").click();
      await expect(sheet.locator('input[name="system.skills.perception"]')).toHaveValue("3");

      // Recálculo imediato dos derivados no cabeçalho permanente
      await expect(sheet.locator(".echoes-init-value")).toHaveText("+5");
      const metricValues = sheet.locator(".echoes-header-metrics .echoes-metric-value");
      await expect(metricValues.nth(0)).toHaveText("11");
      await expect(metricValues.nth(1)).toHaveText("10");

      const thresholdCards = sheet.locator(".echoes-thresholds-card");
      await expect(thresholdCards.nth(0)).toContainText("11");
      await expect(thresholdCards.nth(0)).toContainText("14");
      await expect(thresholdCards.nth(0)).toContainText("17");
      await expect(thresholdCards.nth(1)).toContainText("10");
      await expect(thresholdCards.nth(1)).toContainText("13");
      await expect(thresholdCards.nth(1)).toContainText("16");

      // Aba 3: Dons e Aba 4: Inventário abrem normalmente
      await sheet.locator('nav.echoes-tabs [data-tab="gifts"]').click();
      await expect(sheet.locator('section.tab[data-tab="gifts"]')).toBeVisible();

      await sheet.locator('nav.echoes-tabs [data-tab="inventory"]').click();
      await expect(sheet.locator('section.tab[data-tab="inventory"]')).toBeVisible();

      // Recarrega o navegador (F5) e valida persistência real no banco do Foundry v14
      await reloadAndWaitReady(page);
      await openActorSheet(page, pc.id);

      const reloadedSheet = page.locator(".echoes-character-sheet").last();
      await expect(reloadedSheet).toBeVisible();
      await expect(reloadedSheet.locator('input[name="system.bio.alias"]')).toHaveValue("Espectro");
      await expect(reloadedSheet.locator(".echoes-init-value")).toHaveText("+5");
      await expect(reloadedSheet.locator(".echoes-header-metrics .echoes-metric-value").nth(0)).toHaveText("11");
      await expect(reloadedSheet.locator(".echoes-header-metrics .echoes-metric-value").nth(1)).toHaveText("10");

      await reloadedSheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      await expect(reloadedSheet.locator('input[name="system.attributes.physical"]')).toHaveValue("2");
      await expect(reloadedSheet.locator('input[name="system.attributes.reflexes"]')).toHaveValue("2");
      await expect(reloadedSheet.locator('input[name="system.attributes.spirit"]')).toHaveValue("1");
      await expect(reloadedSheet.locator('input[name="system.skills.perception"]')).toHaveValue("3");

      errors.assertNoErrors("pc-persistence");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });

  test("cria e persiste ficha compacta de NPC sem exigir 5 atributos ou 15 skills", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const npc = await createTestActor(page, {
        name: `${E2E_PREFIX} Caçador Sombrio`,
        type: "npc"
      });
      createdActorIds.push(npc.id);

      await openActorSheet(page, npc.id);
      const sheet = page.locator(".echoes-npc-sheet").last();
      await expect(sheet).toBeVisible();
      await expect(sheet.locator(".echoes-npc-body")).toBeVisible();

      await sheet.locator('select[name="system.npc.category"]').selectOption("relevant");
      const physDef = sheet.locator('input[name="system.defenses.physical"]');
      await physDef.fill("12");
      await physDef.blur();

      await reloadAndWaitReady(page);
      await openActorSheet(page, npc.id);

      const reloadedNpc = page.locator(".echoes-npc-sheet").last();
      await expect(reloadedNpc).toBeVisible();
      await expect(reloadedNpc.locator('select[name="system.npc.category"]')).toHaveValue("relevant");
      await expect(reloadedNpc.locator('input[name="system.defenses.physical"]')).toHaveValue("12");

      errors.assertNoErrors("npc-persistence");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
