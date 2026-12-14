#!/usr/bin/env node
/**
 * Compila os compêndios oficiais do sistema Echoes (packs-src/*.json)
 * para bancos LevelDB nativos e compactados (.ldb) do Foundry VTT v14.
 *
 * Recursos de segurança (Etapa 5 — prevenção permanente contra corrupção WAL/lost/):
 * - Suporta `--out <dir>` para gerar compêndios em diretório isolado (ex.: build de release
 *   sem jamais sobrescrever `packs/` enquanto o Foundry VTT local estiver aberto!).
 * - Executa `compactRange` após o batch para gravar SSTable `.ldb` imutável em disco.
 * - Reabre o banco em leitura e verifica que 100% dos documentos (8/4/8) são legíveis.
 */

import fs from "node:fs";
import path from "node:path";
import { ClassicLevel } from "classic-level";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "packs-src");

export const OFFICIAL_PACK_SPECS = [
  { name: "arsenal", src: "arsenal.json", expectedType: "weapon", expectedCount: 52 },
  { name: "armors", src: "armors.json", expectedType: "armor", expectedCount: 10 },
  { name: "gear", src: "gear.json", expectedType: "gear", expectedCount: 18 }
];

function readManifestMeta() {
  const manifestPath = path.join(ROOT, "system.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  return {
    systemVersion: manifest.version || "1.0.0-rc.1",
    coreVersion: manifest.compatibility?.verified || "14.371"
  };
}

export function buildFoundryItemDoc(raw, sortIndex, meta = readManifestMeta()) {
  const id = String(raw._id || "");
  if (!/^[A-Za-z0-9]{16}$/.test(id)) {
    throw new Error(`_id inválido para documento de compêndio (${raw.name}): '${id}' (esperado 16 chars alfanuméricos).`);
  }
  return {
    _id: id,
    name: raw.name,
    type: raw.type,
    img: raw.img || "icons/svg/item-bag.svg",
    system: raw.system ?? {},
    effects: [],
    folder: null,
    sort: (sortIndex + 1) * 100000,
    ownership: { default: 0 },
    flags: raw.flags ?? {},
    _stats: {
      compendiumSource: null,
      duplicateSource: null,
      coreVersion: meta.coreVersion,
      systemId: "echoes",
      systemVersion: meta.systemVersion,
      createdTime: 1732800000000,
      modifiedTime: 1732800000000,
      lastModifiedBy: "echoesBuilder000"
    }
  };
}

export async function verifyCompiledPack(packDir, expectedCount) {
  if (!fs.existsSync(path.join(packDir, "CURRENT"))) {
    throw new Error(`Compêndio sem CURRENT: ${packDir}`);
  }
  const files = fs.readdirSync(packDir);
  if (files.includes("lost")) {
    throw new Error(`Compêndio contém diretório 'lost/' (WAL corrompido): ${packDir}`);
  }
  const hasLdb = files.some((f) => f.endsWith(".ldb") || f.endsWith(".sst"));
  if (!hasLdb) {
    throw new Error(`Compêndio não compactado (nenhum arquivo .ldb encontrado): ${packDir}`);
  }

  const db = new ClassicLevel(packDir, { keyEncoding: "utf8", valueEncoding: "json", createIfMissing: false });
  let count = 0;
  try {
    for await (const [key, value] of db.iterator()) {
      if (key.startsWith("!items!") && value?._id && value?.name && value?.type) {
        count += 1;
      }
    }
  } finally {
    await db.close();
  }

  if (count !== expectedCount) {
    throw new Error(`Contagem divergente em ${packDir}: lidos ${count} itens, esperado ${expectedCount}.`);
  }
  return count;
}

export async function compileAllPacks(outDir = path.join(ROOT, "packs")) {
  const meta = readManifestMeta();
  fs.mkdirSync(outDir, { recursive: true });

  for (const spec of OFFICIAL_PACK_SPECS) {
    const srcPath = path.join(SRC_DIR, spec.src);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Fonte de compêndio ausente: ${srcPath}`);
    }
    const entries = JSON.parse(fs.readFileSync(srcPath, "utf-8"));
    if (!Array.isArray(entries) || entries.length !== spec.expectedCount) {
      throw new Error(`Fonte '${spec.src}' contém ${entries?.length ?? 0} itens, esperado ${spec.expectedCount}.`);
    }

    const seenIds = new Set();
    const packOut = path.join(outDir, spec.name);
    fs.rmSync(packOut, { recursive: true, force: true });
    fs.mkdirSync(packOut, { recursive: true });

    const db = new ClassicLevel(packOut, { keyEncoding: "utf8", valueEncoding: "json" });
    try {
      const batch = [];
      for (let i = 0; i < entries.length; i++) {
        const raw = entries[i];
        if (raw.type !== spec.expectedType) {
          throw new Error(`Item '${raw.name}' em ${spec.src} tem type='${raw.type}', esperado '${spec.expectedType}'.`);
        }
        if (seenIds.has(raw._id)) {
          throw new Error(`_id duplicado em ${spec.src}: ${raw._id}`);
        }
        seenIds.add(raw._id);
        const doc = buildFoundryItemDoc(raw, i, meta);
        batch.push({ type: "put", key: `!items!${doc._id}`, value: doc });
      }
      await db.batch(batch);
      // Compactação obrigatória: garante gravação de SSTable .ldb imutável (jamais só .log WAL!)
      if (typeof db.compactRange === "function") {
        await db.compactRange("\x00", "\xff");
      }
    } finally {
      await db.close();
    }

    // Verifica leitura real pós-fechamento e presença de .ldb
    const verifiedCount = await verifyCompiledPack(packOut, spec.expectedCount);
    // Remove artefatos transitórios pós-fechamento/verificação
    for (const transient of ["LOCK", "LOG", "LOG.old"]) {
      const p = path.join(packOut, transient);
      if (fs.existsSync(p)) fs.rmSync(p, { force: true });
    }
    console.log(`[PASS] Compêndio '${spec.name}' compilado, compactado (.ldb) e verificado em ${packOut} (${verifiedCount} itens).`);
  }
}

// Execução direta via CLI
const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isCli) {
  const outIdx = process.argv.indexOf("--out");
  const customOut = outIdx >= 0 && process.argv[outIdx + 1] ? path.resolve(process.argv[outIdx + 1]) : path.join(ROOT, "packs");
  compileAllPacks(customOut).catch((err) => {
    console.error("[FAIL] Falha ao compilar compêndios:", err);
    process.exit(1);
  });
}
