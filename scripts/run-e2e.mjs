#!/usr/bin/env node
/**
 * Orquestrador E2E Playwright contra instância real do Foundry VTT v14.
 * - Carrega variáveis opcionais de `.env` (sem versionar credenciais).
 * - Verifica servidor Foundry + trava de segurança do mundo (`FOUNDRY_WORLD`, padrão `echoes-test`).
 * - Opcionalmente inicia e encerra uma instalação Node.js local do Foundry quando `FOUNDRY_AUTO_START=true`.
 * - Retorna código de saída exato (0 = passou, != 0 = falhou/bloqueado).
 */

import { spawn } from "node:child_process";
import { loadLocalEnv, checkFoundryStatus } from "./check-foundry.mjs";

loadLocalEnv();

const FOUNDRY_URL = process.env.FOUNDRY_URL || "http://localhost:30000";
const FOUNDRY_WORLD = process.env.FOUNDRY_WORLD || "echoes-test";
const AUTO_START = process.env.FOUNDRY_AUTO_START === "true";

async function waitForFoundry(maxWaitMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const check = await checkFoundryStatus({ url: FOUNDRY_URL, expectedWorld: FOUNDRY_WORLD });
    if (check.ok) return check;
    if (check.reason === "wrong_world" || check.reason === "wrong_version" || check.reason === "wrong_system") {
      return check;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return checkFoundryStatus({ url: FOUNDRY_URL, expectedWorld: FOUNDRY_WORLD });
}

function startLocalFoundryIfConfigured() {
  const appPath = process.env.FOUNDRY_APP_PATH;
  const dataPath = process.env.FOUNDRY_DATA_PATH;
  if (!appPath || !dataPath) {
    throw new Error(
      "FOUNDRY_AUTO_START=true exige FOUNDRY_APP_PATH e FOUNDRY_DATA_PATH configurados no ambiente."
    );
  }
  console.log(`[E2E] Iniciando Foundry Node.js local (${appPath})...`);
  return spawn(process.execPath, [appPath, `--dataPath=${dataPath}`, `--world=${FOUNDRY_WORLD}`], {
    stdio: "pipe",
    env: process.env
  });
}

let foundryProcess = null;

try {
  let status = await checkFoundryStatus({ url: FOUNDRY_URL, expectedWorld: FOUNDRY_WORLD });

  if (!status.ok && status.reason === "unreachable" && AUTO_START) {
    foundryProcess = startLocalFoundryIfConfigured();
    status = await waitForFoundry(45_000);
  }

  if (!status.ok) {
    console.error(`[E2E BLOQUEADO] ${status.message}`);
    process.exit(2);
  }

  console.log(`[E2E] ${status.message}`);
  const extraArgs = process.argv.slice(2);
  const child = spawn("npx", ["playwright", "test", ...extraArgs], {
    stdio: "inherit",
    env: {
      ...process.env,
      FOUNDRY_URL,
      FOUNDRY_WORLD
    }
  });

  const exitCode = await new Promise((resolve) => {
    child.on("close", (code) => resolve(code ?? 1));
  });

  process.exit(exitCode);
} finally {
  if (foundryProcess && !foundryProcess.killed) {
    console.log("[E2E] Encerrando instância local iniciada pelo runner...");
    foundryProcess.kill("SIGTERM");
  }
}
