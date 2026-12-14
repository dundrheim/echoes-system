import { expect } from "@playwright/test";

export const E2E_PREFIX = "[E2E]";

export function attachErrorCollectors(page) {
  const pageErrors = [];
  const consoleErrors = [];

  page.on("pageerror", (err) => {
    pageErrors.push(err?.stack || err?.message || String(err));
  });

  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    // Ignora ruído benigno de favicon ou desconexão esperada durante page.reload()
    if (/favicon\.ico|ERR_ABORTED|socket\.io.*transport close/i.test(text)) return;
    consoleErrors.push(text);
  });

  return {
    pageErrors,
    consoleErrors,
    clear() {
      pageErrors.length = 0;
      consoleErrors.length = 0;
    },
    assertNoErrors(contextLabel = "") {
      const prefix = contextLabel ? `[${contextLabel}] ` : "";
      expect(pageErrors, `${prefix}Erros JavaScript não capturados (pageerror)`).toEqual([]);
      expect(consoleErrors, `${prefix}Erros no console do navegador`).toEqual([]);
    }
  };
}

/**
 * Realiza login no mundo de testes do Foundry VTT v14 e aguarda `game.ready === true`.
 * Nunca armazena senhas no código — lê apenas de variáveis de ambiente quando fornecidas.
 */
export async function loginToFoundryWorld(
  page,
  {
    desiredUser = process.env.FOUNDRY_USER || "TestBotGM",
    password = undefined
  } = {}
) {
  const gmUser = process.env.FOUNDRY_USER || "TestBotGM";
  const resolvedPassword = password !== undefined
    ? password
    : (String(desiredUser).toLowerCase() === String(gmUser).toLowerCase()
      ? (process.env.FOUNDRY_PASSWORD || "")
      : (process.env.FOUNDRY_PLAYER_PASSWORD || ""));
  const expectedWorld = process.env.FOUNDRY_WORLD || "echoes-test";

  await page.goto("/", { waitUntil: "domcontentloaded" });

  // Aguarda cair em /game ou /join
  await page.waitForFunction(
    () =>
      window.location.pathname.includes("/game") ||
      window.location.pathname.includes("/join") ||
      window.location.pathname.includes("/setup"),
    null,
    { timeout: 25_000 }
  );

  if (page.url().includes("/setup")) {
    throw new Error(
      `Foundry está na tela /setup. Ative o mundo de testes '${expectedWorld}' antes de executar os testes E2E.`
    );
  }

  if (page.url().includes("/join")) {
    const userSelect = page
      .getByRole("combobox", { name: /Select User|Selecionar Usuário/i })
      .or(page.locator('select[name="userid"], select[name="user"], form select'))
      .first();
    await userSelect.waitFor({ state: "visible", timeout: 20_000 });

    // Inspeciona opções de usuário e detecta explicitamente se o usuário desejado já está conectado (disabled)
    const selectionInfo = await userSelect.evaluate((select, targetName) => {
      const opts = Array.from(select.options)
        .filter((o) => o.value)
        .map((o) => ({
          value: o.value,
          label: o.textContent.trim(),
          disabled: o.disabled
        }));
      const findMatch = (list) =>
        list.find((o) => o.label.toLowerCase() === targetName.toLowerCase()) ||
        list.find((o) => o.label.toLowerCase().includes(targetName.toLowerCase()));

      const targetMatch = findMatch(opts);
      if (targetMatch) {
        return { matched: targetMatch, all: opts };
      }
      const firstEnabled = opts.find((o) => !o.disabled) || opts[0] || null;
      return { matched: firstEnabled, all: opts };
    }, desiredUser);

    if (!selectionInfo.matched) {
      throw new Error("AUTH_REQUIRED: Nenhum usuário disponível na tela /join do Foundry.");
    }

    if (selectionInfo.matched.disabled) {
      throw new Error(
        `AUTH_BUSY: O usuário '${selectionInfo.matched.label}' já está conectado em outra aba/sessão do Foundry ` +
        `(opção desabilitada na tela /join). Faça logout da sessão ativa ou crie um usuário GM dedicado para E2E ` +
        `(ex.: FOUNDRY_USER=E2E-GM) para executar os testes automatizados.`
      );
    }

    await userSelect.selectOption(selectionInfo.matched.value);

    const passwordInput = page
      .getByRole("textbox", { name: /User Password|Senha/i })
      .or(page.locator('input[name="password"]'))
      .first();
    if (resolvedPassword && (await passwordInput.count()) > 0) {
      await passwordInput.fill(resolvedPassword);
    }

    const joinBtn = page
      .getByRole("button", { name: /Join Game Session|Entrar/i })
      .or(page.locator('button[name="join"], button[type="submit"]'))
      .first();
    await joinBtn.click();

    // Aguarda transição para /game ou detecção de falha de autenticação
    await page.waitForFunction(
      () =>
        window.location.pathname.includes("/game") ||
        document.querySelector(".notification.error") !== null,
      null,
      { timeout: 25_000 }
    );

    if (!page.url().includes("/game")) {
      const notifText = await page.locator(".notification.error").first().textContent().catch(() => "");
      throw new Error(
        `AUTH_REQUIRED: Falha ao entrar no mundo '${expectedWorld}' como '${selectionInfo.matched.label}'. ` +
        `Mensagem do Foundry: "${(notifText || "").trim()}". Configure FOUNDRY_USER / FOUNDRY_PASSWORD no .env local.`
      );
    }
  }

  await page.waitForFunction(
    () => Boolean(window.game?.ready && window.ui?.sidebar && window.game?.i18n?.translations?.ECHOES),
    null,
    { timeout: 45_000 }
  );

  // Trava dupla de segurança dentro do cliente Foundry
  const meta = await page.evaluate(() => ({
    version: game.version,
    worldId: game.world.id,
    systemId: game.system.id,
    userId: game.user.id,
    isGM: game.user.isGM
  }));

  if (meta.systemId !== "echoes") {
    throw new Error(`Sistema ativo é '${meta.systemId}', esperado 'echoes'.`);
  }
  if (meta.worldId !== expectedWorld) {
    throw new Error(
      `TRAVA DE SEGURANÇA: mundo aberto é '${meta.worldId}', esperado '${expectedWorld}'. Abortando sem alterar dados.`
    );
  }

  // Dispensa banners de aviso de aceleração de hardware do Chromium headless para não obstruir cabeçalhos/screenshots
  await dismissHeadlessWarnings(page);

  return meta;
}

export async function dismissHeadlessWarnings(page) {
  await page.evaluate(() => {
    try {
      ui.notifications?.clear?.();
    } catch {}
    for (const el of document.querySelectorAll("#notifications .notification.warning")) {
      el.remove();
    }
  });
}

export async function reloadAndWaitReady(page) {
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => Boolean(window.game?.ready && window.ui?.sidebar && window.game?.i18n?.translations?.ECHOES),
    null,
    { timeout: 45_000 }
  );
  await dismissHeadlessWarnings(page);
}

export async function createTestActor(page, { name, type, system = {}, ownership = undefined }) {
  return page.evaluate(
    async ({ actorName, actorType, actorSystem, actorOwnership }) => {
      const payload = {
        name: actorName,
        type: actorType,
        system: actorSystem
      };
      if (actorOwnership) payload.ownership = actorOwnership;
      const actor = await foundry.documents.Actor.create(payload);
      return { id: actor.id, name: actor.name, type: actor.type };
    },
    { actorName: name, actorType: type, actorSystem: system, actorOwnership: ownership }
  );
}

export async function openActorSheet(page, actorId) {
  await page.evaluate(async (id) => {
    const actor = game.actors.get(id);
    if (!actor) throw new Error(`Actor não encontrado: ${id}`);
    await actor.sheet.render({ force: true });
  }, actorId);
}

export async function closeAllWindows(page) {
  await page.evaluate(async () => {
    const apps = foundry.applications?.instances
      ? Array.from(foundry.applications.instances.values())
      : Object.values(ui.windows ?? {});
    for (const app of apps) {
      if (typeof app?.close === "function" && app.element?.classList?.contains("echoes-sheet")) {
        await app.close().catch(() => {});
      }
    }
  });
}

/**
 * Remove exclusivamente os documentos temporários criados pela suíte E2E (prefixo `[E2E]`).
 */
export async function cleanupE2EDocuments(page, { actorIds = [], chatIds = [], clearMessages = false } = {}) {
  await page.evaluate(
    async ({ ids, msgIds, prefix, clearAllEchoesMsgs }) => {
      // Fecha janelas Echoes abertas
      if (foundry.applications?.instances) {
        for (const app of foundry.applications.instances.values()) {
          if (app.element?.classList?.contains("echoes-sheet")) {
            await app.close().catch(() => {});
          }
        }
      }

      const actorsToDelete = new Set(ids);
      for (const actor of game.actors) {
        if (actor.name?.startsWith(prefix)) actorsToDelete.add(actor.id);
      }
      if (actorsToDelete.size > 0) {
        await foundry.documents.Actor.deleteDocuments(Array.from(actorsToDelete));
      }

      const msgsToDelete = new Set(msgIds);
      for (const msg of game.messages) {
        if (
          clearAllEchoesMsgs
          || msg.speaker?.alias?.startsWith(prefix)
          || msg.content?.includes(prefix)
        ) {
          msgsToDelete.add(msg.id);
        }
      }
      if (msgsToDelete.size > 0) {
        await foundry.documents.ChatMessage.deleteDocuments(Array.from(msgsToDelete));
      }
    },
    { ids: actorIds, msgIds: chatIds, prefix: E2E_PREFIX, clearAllEchoesMsgs: Boolean(clearMessages) }
  );
}
