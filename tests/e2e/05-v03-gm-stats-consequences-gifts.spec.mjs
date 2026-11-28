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
      const physInput = gmSheet.locator('[data-testid="pc-attr-input-physical"]');
      await physInput.fill("7");
      await physInput.press("Enter");
      await expect(gmSheet.locator('[data-testid="pc-attr-extraordinary-physical"]')).toBeVisible();

      const spiritInput = gmSheet.locator('[data-testid="pc-attr-input-spirit"]');
      await spiritInput.fill("10");
      await spiritInput.press("Enter");
      await expect(gmSheet.locator('[data-testid="pc-attr-extraordinary-spirit"]')).toBeVisible();

      const meleeInput = gmSheet.locator('[data-testid="pc-skill-input-melee"]');
      await meleeInput.fill("8");
      await meleeInput.press("Enter");
      await expect(gmSheet.locator('[data-testid="pc-skill-extraordinary-melee"]')).toBeVisible();

      // Verifica recálculo exato: Físico 7 -> 13/16/19/22; Espírito 10 -> Defesa Mental 19 e 16/19/22/25
      await expect(gmSheet.locator('[data-testid="pc-defense-mental-value"]')).toHaveText("19");
      const physThr = gmSheet.locator('[data-testid="pc-thresholds-physical"]');
      await expect(physThr).toContainText("13");
      await expect(physThr).toContainText("22");
      const mentThr = gmSheet.locator('[data-testid="pc-thresholds-mental"]');
      await expect(mentThr).toContainText("16");
      await expect(mentThr).toContainText("25");

      // 2. Consequências com texto individual: exatamente 3 slots (sem 4º slot para Crítico)
      await expect(gmSheet.locator('[data-testid^="consequence-slot-"]')).toHaveCount(3);
      const lightDesc = gmSheet.locator('[data-testid="consequence-desc-light"]');
      const modDesc = gmSheet.locator('[data-testid="consequence-desc-moderate"]');
      const sevDesc = gmSheet.locator('[data-testid="consequence-desc-severe"]');

      await expect(lightDesc).toBeDisabled();
      await expect(modDesc).toBeDisabled();
      await expect(sevDesc).toBeDisabled();

      // Marca Leve e preenche descrição; Moderada continua desabilitada
      await gmSheet.locator('[data-testid="consequence-toggle-light"]').click();
      await expect(lightDesc).toBeEnabled();
      await expect(modDesc).toBeDisabled();
      await lightDesc.fill("Corte superficial no ombro");
      await lightDesc.press("Enter");

      // Marca Severa e preenche descrição independente
      await gmSheet.locator('[data-testid="consequence-toggle-severe"]').click();
      await expect(sevDesc).toBeEnabled();
      await sevDesc.fill("Fratura exposta no antebraço");
      await sevDesc.press("Enter");

      // Desmarcar Leve desabilita o campo SEM apagar o texto salvo
      await gmSheet.locator('[data-testid="consequence-toggle-light"]').click();
      await expect(lightDesc).toBeDisabled();
      await expect(lightDesc).toHaveValue("Corte superficial no ombro");

      // Recarrega GM (F5) e valida persistência dos valores extraordinários e das descrições
      await reloadAndWaitReady(gmPage);
      await openActorSheet(gmPage, pc.id);
      const gmReloaded = gmPage.locator(".echoes-character-sheet").last();
      await expect(gmReloaded.locator('[data-testid="consequence-desc-light"]')).toBeDisabled();
      await expect(gmReloaded.locator('[data-testid="consequence-desc-light"]')).toHaveValue("Corte superficial no ombro");
      await expect(gmReloaded.locator('[data-testid="consequence-desc-severe"]')).toBeEnabled();
      await expect(gmReloaded.locator('[data-testid="consequence-desc-severe"]')).toHaveValue("Fratura exposta no antebraço");

      // Remarcar Leve restaura o texto anterior intacto para edição
      await gmReloaded.locator('[data-testid="consequence-toggle-light"]').click();
      await expect(gmReloaded.locator('[data-testid="consequence-desc-light"]')).toBeEnabled();
      await expect(gmReloaded.locator('[data-testid="consequence-desc-light"]')).toHaveValue("Corte superficial no ombro");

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

      // Abre o seletor de 30 Efeitos, valida scroll interno real, filtro por categoria e busca sem acentos
      await manSheet.locator('[data-testid="man-add-effect"]').click();
      const picker = page.locator('[data-testid="effect-picker-dialog"]');
      await expect(picker).toBeVisible();
      await expect(picker.locator('[data-effect-card]')).toHaveCount(30);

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
      await expect(picker.locator('[data-effect-visible-total]')).toHaveText("30");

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

      // Defesa Física subiu +1 (11 -> 12), Iniciativa subiu +1 (+5 -> +6), Limiares Físicos intocados (8/11/14/17)
      await expect(physDefValue).toHaveText("12");
      await expect(initValue).toHaveText("+6");
      await expect(sheet.locator('[data-testid="pc-thresholds-physical"]')).toContainText("8");
      await expect(sheet.locator('[data-testid="pc-thresholds-physical"]')).toContainText("17");

      // Edita todas as 7 Dimensões independentes na Manifestação
      await manSheet.locator('[data-testid="dim-intensity"]').selectOption("major");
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
