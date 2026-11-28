#!/usr/bin/env node
/**
 * Verifica acessibilidade do servidor Foundry VTT v14 e valida a trava de segurança
 * do mundo de testes antes de executar a suíte Playwright E2E.
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function loadLocalEnv(cwd = process.cwd()) {
  const envPath = path.join(cwd, ".env");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf-8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

export async function checkFoundryStatus({
  url = process.env.FOUNDRY_URL || "http://localhost:30000",
  expectedWorld = process.env.FOUNDRY_WORLD || "echoes-test",
  timeoutMs = 5000
} = {}) {
  const endpoint = `${url.replace(/\/$/, "")}/api/status`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) {
      return {
        ok: false,
        reason: "http_error",
        message: `Foundry respondeu HTTP ${res.status} em ${endpoint}`
      };
    }

    const status = await res.json();
    const major = String(status.version ?? "").split(".")[0];
    if (major !== "14") {
      return {
        ok: false,
        reason: "wrong_version",
        status,
        message: `Versão Foundry incompatível: esperado v14, encontrado ${status.version}`
      };
    }

    if (!status.active) {
      return {
        ok: false,
        reason: "world_inactive",
        status,
        message: `Foundry v${status.version} acessível, mas nenhum mundo está ativo. Ative o mundo '${expectedWorld}'.`
      };
    }

    if (status.system !== "echoes") {
      return {
        ok: false,
        reason: "wrong_system",
        status,
        message: `Mundo ativo '${status.world}' usa sistema '${status.system}', esperado 'echoes'.`
      };
    }

    if (expectedWorld && status.world !== expectedWorld) {
      return {
        ok: false,
        reason: "wrong_world",
        status,
        message:
          `TRAVA DE SEGURANÇA: mundo ativo é '${status.world}', mas FOUNDRY_WORLD='${expectedWorld}'. ` +
          `Ative o mundo de testes '${expectedWorld}' no Foundry (ou defina FOUNDRY_WORLD explicitamente para um mundo de testes dedicado).`
      };
    }

    return {
      ok: true,
      status,
      message: `Foundry v${status.version} pronto em ${url} (mundo='${status.world}', sistema='${status.system}' v${status.systemVersion})`
    };
  } catch (err) {
    return {
      ok: false,
      reason: "unreachable",
      message: `Não foi possível conectar ao Foundry em ${endpoint}: ${err.message}`
    };
  } finally {
    clearTimeout(timer);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  loadLocalEnv();
  const result = await checkFoundryStatus();
  if (result.ok) {
    console.log(`[PASS] ${result.message}`);
    process.exit(0);
  } else {
    console.error(`[FAIL] (${result.reason}) ${result.message}`);
    process.exit(1);
  }
}
