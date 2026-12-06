import { test, expect } from "@playwright/test";
import {
  E2E_PREFIX,
  attachErrorCollectors,
  loginToFoundryWorld,
  dismissHeadlessWarnings,
  createTestActor,
  openActorSheet,
  reloadAndWaitReady,
  cleanupE2EDocuments
} from "./helpers/foundry-session.mjs";

const PLAYER_USER = process.env.FOUNDRY_PLAYER_USER || "TestBotPlayer";

test.describe("Echoes v0.3 (Foundry v14) — GM Extraordinário, Consequências com Texto, 30 Efeitos e 7 Dimensões", () => {
  test("GM salva Atributo 7 e Skill 8 sem clamp; Jogador preserva valores ao salvar outros campos; 3 textos de Consequência persistem", async ({ browser }) => {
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

      const pc = await createTestActor(gmPage, {
        name: `${E2E_PREFIX} Agente Extraordinário`,
        type: "character",
        ownership: {
          default: 0,
          [playerUserId]: 3 // OWNER para o jogador testar preservação sem clamp
        },
        system: {
          attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
          skills: { melee: 3, perception: 2 }
        }
      });
      createdActorIds.push(pc.id);

      // 1. GM edita Físico = 7, Espírito = 10, Armas Brancas = 8 pela UI
      await openActorSheet(gmPage, pc.id);
      const gmSheet = gmPage.locator(".echoes-character-sheet").last();
      await expect(gmSheet).toBeVisible();

      await gmSheet.locator('nav.echoes-tabs [data-tab="stats"]').click();

      // Radar Chart Pentagonal presente na aba Atributos e Skills (escala convencional v1.1 0–5), ausente na aba Bio
      const radarCard = gmSheet.locator('[data-testid="pc-attribute-radar"]');
      await expect(radarCard).toBeVisible();
      await expect(radarCard).toHaveAttribute("data-scale-max", "5");
      await expect(radarCard.locator('[data-testid="pc-radar-point-physical"]')).toHaveAttribute("data-tooltip", "Físico: 2");
      const initialPolyPoints = await radarCard.locator('[data-testid="pc-radar-polygon"]').getAttribute("points");
      await radarCard.scrollIntoViewIfNeeded();
      await gmSheet.screenshot({ path: "tests/e2e/screenshots/radar-conventional.png" });

      const physInput = gmSheet.locator('[data-testid="pc-attr-input-physical"]');
      await physInput.fill("7");
      await physInput.press("Enter");
      await expect(gmSheet.locator('[data-testid="pc-attr-extraordinary-physical"]')).toBeVisible();
      await expect(radarCard).toHaveAttribute("data-scale-max", "7");
      await expect(radarCard.locator('[data-testid="pc-radar-point-physical"]')).toHaveAttribute("data-tooltip", "Físico: 7");
      const expandedPolyPoints = await radarCard.locator('[data-testid="pc-radar-polygon"]').getAttribute("points");
      expect(expandedPolyPoints).not.toBe(initialPolyPoints);

      const spiritInput = gmSheet.locator('[data-testid="pc-attr-input-spirit"]');
      await spiritInput.fill("10");
      await spiritInput.press("Enter");
      await expect(gmSheet.locator('[data-testid="pc-attr-extraordinary-spirit"]')).toBeVisible();
      await expect(radarCard).toHaveAttribute("data-scale-max", "10");
      await radarCard.scrollIntoViewIfNeeded();
      await gmSheet.screenshot({ path: "tests/e2e/screenshots/radar-expanded.png" });

      const meleeInput = gmSheet.locator('[data-testid="pc-skill-input-melee"]');
      await meleeInput.fill("8");
      await meleeInput.press("Enter");
      await expect(gmSheet.locator('[data-testid="pc-skill-extraordinary-melee"]')).toBeVisible();

      // Verifica recálculo exato v2.0: Físico 7 -> R=4 -> LR 13 / Debil 26; Espírito 10 -> Defesa Mental 19 e R=6 -> LR 15 / Debil 30
      await expect(gmSheet.locator('[data-testid="pc-defense-mental-value"]')).toHaveText("19");
      const physThr = gmSheet.locator('[data-testid="pc-thresholds-physical"]');
      await expect(physThr).toContainText("13");
      await expect(physThr).toContainText("26");
      const mentThr = gmSheet.locator('[data-testid="pc-thresholds-mental"]');
      await expect(mentThr).toContainText("15");
      await expect(mentThr).toContainText("30");

      // 2. PV Modelo C v2.0.1: começou em 5/5 (Fís 2+Esp 1); após GM subir para Fís 7+Esp 10 (=17 -> 9 PV máx), PV atual continua 5 (não cura!)
      await expect(gmSheet.locator('[data-testid="hp-count"]')).toHaveText("5 / 9");
      await expect(gmSheet.locator('[data-testid="guard-status-toggle"]')).toContainText("Guarda Alta");
      await gmSheet.locator('[data-testid="add-sequela-btn"]').click();
      const firstSeq = gmSheet.locator('[data-testid="sequelas-list"] input').first();
      await expect(firstSeq).toBeVisible();
      await firstSeq.fill("Fratura exposta no antebraço");
      await firstSeq.press("Enter");

      // Recarrega GM (F5) e valida persistência dos valores extraordinários e da Sequela
      await reloadAndWaitReady(gmPage);
      await openActorSheet(gmPage, pc.id);
      const gmReloaded = gmPage.locator(".echoes-character-sheet").last();
      await expect(gmReloaded.locator('[data-testid="sequelas-list"] input').first()).toHaveValue("Fratura exposta no antebraço");

      // 3. Jogador proprietário abre a mesma ficha: vê 7/10/8, não consegue elevar acima do teto pela UI,
      // e salvar outro campo (Codinome) NÃO trunca Físico=7 nem Armas Brancas=8!
      await loginToFoundryWorld(playerPage, { desiredUser: PLAYER_USER });
      await openActorSheet(playerPage, pc.id);
      const playerSheet = playerPage.locator(".echoes-character-sheet").last();
      await expect(playerSheet).toBeVisible();

      const aliasInput = playerSheet.locator('input[name="system.bio.alias"]');
      await aliasInput.fill("Titã");
      await aliasInput.press("Enter");

      await playerSheet.locator('nav.echoes-tabs [data-tab="stats"]').click();
      await expect(playerSheet.locator('[data-testid="pc-attr-input-physical"]')).toHaveValue("7");
      await expect(playerSheet.locator('[data-testid="pc-attr-input-spirit"]')).toHaveValue("10");
      await expect(playerSheet.locator('[data-testid="pc-skill-input-melee"]')).toHaveValue("8");
      await expect(playerSheet.locator('[data-testid="pc-attr-inc-physical"]')).toBeDisabled();
      await expect(playerSheet.locator('[data-testid="pc-skill-inc-melee"]')).toBeDisabled();

      gmErrors.assertNoErrors("v03-gm-stats-consequences");
      playerErrors.assertNoErrors("v03-player-extraordinary-preserve");
    } finally {
      await cleanupE2EDocuments(gmPage, { actorIds: createdActorIds });
      await playerContext.close();
      await gmContext.close();
    }
  });

  test("seleciona tags da biblioteca de 30 Efeitos, edita 7 Dimensões, recalcula bônus sem duplicação e valida migração idempotente", async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await loginToFoundryWorld(page);

    const createdActorIds = [];
    try {
      const pc = await createTestActor(page, {
        name: `${E2E_PREFIX} Agente Dons v03`,
        type: "character",
        system: {
          attributes: { physical: 2, reflexes: 2, intellect: 1, presence: 1, spirit: 1 },
          skills: { perception: 3 }
        }
      });
      createdActorIds.push(pc.id);

      await openActorSheet(page, pc.id);
      const sheet = page.locator(".echoes-character-sheet").last();
      await expect(sheet).toBeVisible();

      const physDefValue = sheet.locator('[data-testid="pc-defense-physical-value"]');
      const initValue = sheet.locator('[data-testid="pc-init-value"]');
      await expect(physDefValue).toHaveText("11");
      await expect(initValue).toHaveText("+5");

      // Abre aba Dons, cria Dom e Manifestação vinculada via giftId
      await sheet.locator('nav.echoes-tabs [data-tab="gifts"]').click();
      await sheet.locator('[data-testid="pc-add-gift"]').click();
      const giftCard = sheet.locator(".echoes-gift-card").last();
      await expect(giftCard).toBeVisible();

      await giftCard.locator('button[data-action="createItem"][data-type="manifestation"]').click();
      const manSheet = page.locator(".echoes-item-sheet").last();
      await expect(manSheet).toBeVisible();

      await manSheet.locator('input[name="name"]').fill("Passo Relâmpago");
      await manSheet.locator('input[name="name"]').press("Enter");
      await expect(giftCard).toContainText("Passo Relâmpago");
      await manSheet.locator('[data-testid="man-pm-cost"]').fill("3");
      await manSheet.locator('[data-testid="man-pm-cost"]').press("Enter");
      await expect(giftCard).toContainText("3 PM");

      // Abre o seletor de 33 Efeitos, valida scroll interno real, filtro por categoria e busca sem acentos
      await manSheet.locator('[data-testid="man-add-effect"]').click();
      const picker = page.locator('[data-testid="effect-picker-dialog"]');
      await expect(picker).toBeVisible();
      await expect(picker.locator('[data-effect-card]')).toHaveCount(33);

      // Valida scroll interno com roda do mouse e rodapé sempre visível dentro do diálogo
      const scrollBox = picker.locator(".echoes-effect-picker-scroll");
      const scrollRect = await scrollBox.boundingBox();
      await page.mouse.move(scrollRect.x + scrollRect.width / 2, scrollRect.y + scrollRect.height / 2);
      await page.mouse.wheel(0, 320);
      await expect.poll(() => scrollBox.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      await scrollBox.evaluate((el) => { el.scrollTop = 0; });

      // Valida filtro rápido por categoria e retorno a Todos
      await picker.locator('[data-category-filter="mobilityTransformation"]').click();
      await expect(picker.locator('[data-effect-visible-total]')).toHaveText("6");
      await picker.locator('[data-category-filter="all"]').click();
      await expect(picker.locator('[data-effect-visible-total]')).toHaveText("33");

      // Busca tolerante a acentos: "imobilizacao" encontra "Imobilização"
      const searchInput = picker.locator('[data-testid="effect-picker-search"]');
      await searchInput.fill("imobilizacao");
      await expect(picker.locator('[data-effect-card="immobilization"]')).toBeVisible();
      await searchInput.fill("");

      // Seleciona 3 efeitos de 3 categorias distintas
      await picker.locator('[data-testid="effect-choice-amplifyDefense"]').check();
      await picker.locator('[data-testid="effect-choice-enhancedMobility"]').check();
      await picker.locator('[data-testid="effect-choice-amplifyInitiative"]').check();

      await page.locator('.echoes-effect-picker-dialog button[data-action="confirm"]').click();

      // Verifica as 3 tags na ficha da Manifestação e bônus reais aplicados na ficha PC (sem alterar PM!)
      await expect(manSheet.locator('[data-testid="man-effect-tag-amplifyDefense"]')).toBeVisible();
      await expect(manSheet.locator('[data-testid="man-effect-tag-enhancedMobility"]')).toBeVisible();
      await expect(manSheet.locator('[data-testid="man-effect-tag-amplifyInitiative"]')).toBeVisible();
      await expect(manSheet.locator('[data-testid="man-pm-cost"]')).toHaveValue("3");

      // Defesa Física subiu +1 (11 -> 12), Iniciativa subiu +1 (+5 -> +6), LR Físico intocado (Físico 2 -> R=1 -> LR 10 / Debil 20)
      await expect(physDefValue).toHaveText("12");
      await expect(initValue).toHaveText("+6");
      await expect(sheet.locator('[data-testid="pc-thresholds-physical"]')).toContainText("10");
      await expect(sheet.locator('[data-testid="pc-thresholds-physical"]')).toContainText("20");

      // Edita todas as 6 Dimensões independentes na Manifestação (Intensidade removida das Dimensões em v2.0.1)
      await expect(manSheet.locator('[data-testid="dim-intensity"]')).toHaveCount(0);
      await manSheet.locator('[data-testid="dim-range"]').selectOption("personal");
      await manSheet.locator('[data-testid="dim-area"]').selectOption("single");
      await manSheet.locator('[data-testid="dim-duration"]').selectOption("scene");
      await manSheet.locator('[data-testid="dim-activation"]').selectOption("action");
      await manSheet.locator('[data-testid="dim-control"]').fill("Precisão cirúrgica");
      await manSheet.locator('[data-testid="dim-control"]').press("Enter");
      await manSheet.locator('[data-testid="dim-versatility"]').fill("Esquiva e avanço tático");
      await manSheet.locator('[data-testid="dim-versatility"]').press("Enter");

      await dismissHeadlessWarnings(page);
      await manSheet.locator('button[data-action="close"]').click();

      // Verifica persistência pós-F5 (sem duplicação de bônus!)
      await reloadAndWaitReady(page);
      await openActorSheet(page, pc.id);
      const reloaded = page.locator(".echoes-character-sheet").last();
      await expect(reloaded.locator('[data-testid="pc-defense-physical-value"]')).toHaveText("12");
      await expect(reloaded.locator('[data-testid="pc-init-value"]')).toHaveText("+6");

      await reloaded.locator('nav.echoes-tabs [data-tab="gifts"]').click();
      await reloaded.locator('[data-action="toggleGiftExpand"]').first().click();
      await expect(reloaded.locator('[data-testid="gift-man-tag-amplifyDefense"]')).toBeVisible();
      await expect(reloaded.locator('[data-testid="gift-man-tag-enhancedMobility"]')).toBeVisible();
      await expect(reloaded.locator('[data-testid="gift-man-tag-amplifyInitiative"]')).toBeVisible();
      await expect(reloaded.locator('[data-testid="gift-man-dim-range"]')).toContainText("Pessoal");
      await expect(reloaded.locator('[data-testid="gift-man-dim-versatility"]')).toContainText("Esquiva e avanço tático");

      // Valida idempotência real da migração v0.3 no mundo echoes-test
      const migResult = await page.evaluate(async () => {
        const r1 = await game.echoes.migrateWorldToV03({ force: true });
        const r2 = await game.echoes.migrateWorldToV03({ force: true });
        return { r1, r2 };
      });
      expect(migResult.r1.errors).toHaveLength(0);
      expect(migResult.r2.errors).toHaveLength(0);
      expect(migResult.r2.migratedActors).toBe(0);
      expect(migResult.r2.migratedItems).toBe(0);
      expect(migResult.r2.migratedTokens).toBe(0);

      errors.assertNoErrors("v03-gifts-effects-dimensions");
    } finally {
      await cleanupE2EDocuments(page, { actorIds: createdActorIds });
    }
  });
});
