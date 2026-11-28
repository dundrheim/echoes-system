#!/usr/bin/env node
/**
 * Empacotador e validador oficial de Release do sistema Echoes (Foundry VTT v14).
 *
 * Gera em dist/:
 *   - echoes-v<version>.zip (somente arquivos de distribuição usados pelo Foundry)
 *   - system.json (cópia exata do manifesto para anexo da GitHub Release)
 *   - RELEASE_NOTES_v<version>.md (notas prontas para a GitHub Release)
 *
 * Em seguida extrai o ZIP em diretório temporário e verifica integridade, versão,
 * presença de todos os assets/esmodules/styles/languages e ausência de arquivos proibidos.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, "dist");

const INCLUDE_PATHS = [
  "system.json",
  "README.md",
  "CHANGELOG.md",
  "module",
  "templates",
  "styles",
  "lang",
  "assets",
  "packs"
];

const FORBIDDEN_ENTRIES = [
  "node_modules",
  "tests",
  "scripts",
  "dist",
  ".git",
  ".env",
  "playwright-report",
  "test-results",
  "package-lock.json"
];

function sha256(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function main() {
  const manifestPath = path.join(ROOT, "system.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  const version = manifest.version;

  if (!version || version.startsWith("v")) {
    throw new Error(`system.json.version inválido (não deve começar com 'v'): ${version}`);
  }

  const expectedZipName = `echoes-v${version}.zip`;
  if (!manifest.download.endsWith(`/${expectedZipName}`)) {
    throw new Error(
      `system.json.download ('${manifest.download}') deve terminar com '/${expectedZipName}'`
    );
  }
  if (/localhost|127\.0\.0\.1|example\.com/i.test(manifest.manifest + manifest.download)) {
    throw new Error("system.json contém URL local ou fictícia.");
  }

  fs.mkdirSync(DIST_DIR, { recursive: true });

  const zipPath = path.join(DIST_DIR, expectedZipName);
  const distManifestPath = path.join(DIST_DIR, "system.json");
  const releaseNotesPath = path.join(DIST_DIR, `RELEASE_NOTES_v${version}.md`);

  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

  // Gera ZIP limpo a partir da raiz do repositório
  execFileSync("zip", ["-rq", zipPath, ...INCLUDE_PATHS], { cwd: ROOT, stdio: "inherit" });
  fs.copyFileSync(manifestPath, distManifestPath);

  // Valida extraindo em diretório temporário
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "echoes-release-verify-"));
  try {
    execFileSync("unzip", ["-q", zipPath, "-d", tmpDir], { stdio: "inherit" });

    const extractedManifestPath = path.join(tmpDir, "system.json");
    if (!fs.existsSync(extractedManifestPath)) {
      throw new Error("system.json ausente na raiz do ZIP extraído.");
    }
    const extractedManifest = JSON.parse(fs.readFileSync(extractedManifestPath, "utf-8"));
    if (extractedManifest.id !== "echoes" || extractedManifest.version !== version) {
      throw new Error("Manifesto extraído diverge do system.json da raiz.");
    }

    const refs = [
      ...(extractedManifest.esmodules ?? []),
      ...(extractedManifest.styles ?? []),
      ...(extractedManifest.languages ?? []).map((l) => l.path)
    ];
    for (const rel of refs) {
      if (!fs.existsSync(path.join(tmpDir, rel))) {
        throw new Error(`Arquivo referenciado pelo system.json ausente no ZIP: ${rel}`);
      }
    }

    for (const forbidden of FORBIDDEN_ENTRIES) {
      if (fs.existsSync(path.join(tmpDir, forbidden))) {
        throw new Error(`Entrada proibida encontrada dentro do ZIP de distribuição: ${forbidden}`);
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const releaseNotes = `# Echoes v${version} (Foundry VTT v14)

Nova release do sistema nativo **Echoes** para **Foundry VTT v14** (verificado na \`${manifest.compatibility.verified}\`).

## Principais novidades

### 1. Revisão do Combate v0.3
- **Armaduras nos Limiares:** armaduras equipadas aumentam os 4 Limiares Físicos (\`L / M / S / C\`) conforme cobertura, **nunca** a Defesa e sem empilhar múltiplos coletes.
- **Dano sem Atributo direto:** \`danoTotal = Roll(dados) + fixo + min(3, shifts) + surpresa(+4) + mods\`. O campo legado \`usesAttributeInDamage\` é ignorado e migrado para \`false\`.
- **Nova tabela oficial de 7 presets de armas v0.3:** Soco/Chute (\`1d6+1\`), Faca de Combate (\`2d4+2\`), Espada Longa/Machado (\`2d6+1\`), Pistola de Serviço (\`2d8\`), Rifle de Assalto (\`3d6\`), Escopeta (\`3d6+2\`), Rifle Antimaterial (\`4d6+2\`).
- **Disparos enquanto Engajado:** penalidade contextual no acerto (\`-1\` arma curta / \`-2\` arma longa) via marcação manual explícita \`Estou Engajado\` no diálogo de ataque (distância Imediata não dispara automaticamente).
- **Limiar Crítico (\`Severa + 3\`):** exibido como 4º limiar (\`C\`) nas fichas PC/NPC e prévia de ataque/chat, mantendo **exatamente 3 slots** de Consequências.

### 2. Liberdade Excepcional do GM em Atributos e Skills
- Removido teto rígido do DataModel: o GM pode gravar inteiros não negativos acima dos limites convencionais (\`0–3\` / \`0–5\`), com badge discreta \`EXTRAORDINÁRIO\`.
- Jogadores visualizam, rolam e preservam valores extraordinários existentes ao editar outros campos, sem poder elevá-los acima do limite convencional pela interface.

### 3. Descrições Individuais nos 3 Slots de Consequências
- Cada bolinha (\`Leve\`, \`Moderada\`, \`Severa\`) habilita seu campo de texto individual quando marcada e desabilita quando desmarcada, **sem apagar** o texto persistido silenciosamente.

### 4. Biblioteca Modular de 30 Efeitos e 7 Dimensões nos Dons
- Catálogo pesquisável (tolerante a acentos) com exatamente **30 tipos canônicos** em **4 categorias** (\`8 + 8 + 6 + 8\`) + opção de Aplicação Personalizada (Manual).
- Seleção múltipla como tags editáveis/removíveis por Manifestação, com status real de automação (\`Automatizado\` / \`Parcial\` / \`Manual\`) e **7 Dimensões independentes** opcionais (\`Intensidade\`, \`Alcance\`, \`Área\`, \`Duração\`, \`Controle\`, \`Ativação\`, \`Versatilidade\`).
- Migração idempotente automática (\`schemaVersion 1 → 2\`) preservando homebrew, descrições e vínculos \`giftId\`.

## Limitações conhecidas (escopo v0.3.0)
- **Fase D não iniciada:** aplicação transacional automática de Consequências, agravamento em cadeia, mitigação de \`2 PD\`, \`Downed\` e \`Death Saves\` 1d20 continuam marcados como pendentes da Fase D (prévia e lógica pura já testadas).
- **Automação de efeitos complexos:** \`amplifyDefense\`, \`strengthenThresholds\`, \`amplifyInitiative\`, \`amplifyDamage\` e \`amplifyTest\` (com escopo) atuam automaticamente; efeitos narrativos complexos (Voo, Ilusão, Invocação, Teletransporte, etc.) são cadastrados e identificados honestamente como \`Manual\`.

## Instalação no Foundry VTT v14
- **Manifest URL:** \`${manifest.manifest}\`
- **ZIP da versão:** \`${manifest.download}\`
`;

  fs.writeFileSync(releaseNotesPath, releaseNotes, "utf-8");

  const zipSize = fs.statSync(zipPath).size;
  console.log(`[PASS] Release empacotada e validada com sucesso:`);
  console.log(`  ZIP:      ${zipPath} (${(zipSize / 1024).toFixed(1)} KiB)`);
  console.log(`  SHA-256:  ${sha256(zipPath)}`);
  console.log(`  Manifest: ${distManifestPath}`);
  console.log(`  SHA-256:  ${sha256(distManifestPath)}`);
  console.log(`  Notas:    ${releaseNotesPath}`);
}

main();
