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
import { compileAllPacks, OFFICIAL_PACK_SPECS, verifyCompiledPack } from "./build-packs.mjs";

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
  "packs-src"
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

async function main() {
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

  // Monta árvore limpa em diretório temporário com compêndios LevelDB compactados (.ldb)
  // sem tocar em packs/ do workspace caso o Foundry VTT esteja aberto localmente.
  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), "echoes-release-stage-"));
  try {
    for (const rel of INCLUDE_PATHS) {
      fs.cpSync(path.join(ROOT, rel), path.join(stageDir, rel), { recursive: true });
    }
    await compileAllPacks(path.join(stageDir, "packs"));

    const zipEntries = [...INCLUDE_PATHS, "packs"];
    execFileSync("zip", ["-rq", zipPath, ...zipEntries], { cwd: stageDir, stdio: "inherit" });
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }

  fs.copyFileSync(manifestPath, distManifestPath);

  // Valida extraindo em diretório temporário e abrindo os compêndios LevelDB reais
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

    for (const pack of extractedManifest.packs ?? []) {
      const spec = OFFICIAL_PACK_SPECS.find((s) => s.name === pack.name);
      const packDir = path.join(tmpDir, pack.path);
      if (spec) {
        await verifyCompiledPack(packDir, spec.expectedCount);
      } else {
        const packCurrent = path.join(packDir, "CURRENT");
        if (!fs.existsSync(packCurrent)) {
          throw new Error(`Compêndio LevelDB '${pack.name}' ausente ou incompleto no ZIP: ${pack.path}/CURRENT`);
        }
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

  const changelogPath = path.join(ROOT, "CHANGELOG.md");
  let versionSection = "";
  if (fs.existsSync(changelogPath)) {
    const rawChangelog = fs.readFileSync(changelogPath, "utf-8");
    const escapedVer = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = rawChangelog.match(new RegExp(`## \\[${escapedVer}\\][\\s\\S]*?(?=\\n## \\[|$)`));
    if (match) versionSection = match[0].trim();
  }

  const releaseNotes = `# Echoes v${version} (Foundry VTT v14)

Versão oficial do sistema nativo **Echoes** para **Foundry VTT v14** (verificado na \`${manifest.compatibility.verified}\`).

${versionSection || `Consulte o \`CHANGELOG.md\` para a lista completa de mudanças da versão ${version}.`}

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

main().catch((err) => {
  console.error("[FAIL] Erro ao empacotar release:", err);
  process.exit(1);
});
