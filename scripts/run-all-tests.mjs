#!/usr/bin/env node
/**
 * Executa a pipeline completa de testes do Echoes:
 * 1. Validador estático v14 (`python3 tests/validate-phase-a.py`)
 * 2. Testes unitários Vitest (`npm run test:unit`)
 * 3. Testes E2E + Visuais Playwright contra Foundry VTT v14 real (`npm run test:e2e`)
 * Retorna código != 0 se qualquer etapa falhar ou ficar bloqueada.
 */

import { spawn } from "node:child_process";

function runStep(label, cmd, args) {
  console.log(`\n==================== ${label} ====================`);
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: "inherit", env: process.env });
    child.on("close", (code) => resolve(code ?? 1));
  });
}

const results = [];

const staticCode = await runStep("1/3 Validação Estática v14", "python3", ["tests/validate-phase-a.py"]);
results.push({ name: "Validação Estática v14", code: staticCode });

const unitCode = await runStep("2/3 Testes Unitários (Vitest)", "npm", ["run", "test:unit"]);
results.push({ name: "Testes Unitários (Vitest)", code: unitCode });

const e2eCode = await runStep("3/3 Testes E2E & Visuais (Playwright / Foundry v14)", "npm", ["run", "test:e2e"]);
results.push({ name: "Testes E2E & Visuais (Playwright)", code: e2eCode });

console.log("\n==================== RESUMO CONSOLIDADO ====================");
for (const r of results) {
  const badge = r.code === 0 ? "PASS" : r.code === 2 ? "BLOQUEADO/NÃO EXECUTADO" : "FAIL";
  console.log(`[${badge}] ${r.name} (exit=${r.code})`);
}

const failed = results.some((r) => r.code !== 0);
process.exit(failed ? 1 : 0);
