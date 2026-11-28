#!/usr/bin/env node
/**
 * Compila os compêndios oficiais do sistema Echoes (packs-src/*.json)
 * para bancos LevelDB nativos do Foundry VTT v14 (packs/<packName>/).
 *
 * Idempotente: recria cada diretório de forma determinística a partir do JSON fonte
 * sem criar duplicatas e preservando `_id` estáveis de 16 caracteres.
 */

import fs from "node:fs";
import path from "node:path";
import { ClassicLevel } from "classic-level";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "packs-src");
const OUT_DIR = path.join(ROOT, "packs");

const PACKS = [
  { name: "arsenal", src: "arsenal.json", expectedType: "weapon" },
  { name: "armors", src: "armors.json", expectedType: "armor" },
  { name: "gear", src: "gear.json", expectedType: "gear" }
];

function buildFoundryItemDoc(raw, sortIndex) {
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
      coreVersion: "14.371",
      systemId: "echoes",
      systemVersion: "0.4.0-alpha.1",
      createdTime: 1732800000000,
      modifiedTime: 1732800000000,
      lastModifiedBy: "echoesBuilder000"
    }
  };
}

async function compilePack({ name, src, expectedType }) {
  const srcPath = path.join(SRC_DIR, src);
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Fonte de compêndio ausente: ${srcPath}`);
  }
  const entries = JSON.parse(fs.readFileSync(srcPath, "utf-8"));
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error(`Fonte de compêndio vazia ou inválida: ${srcPath}`);
  }

  const seenIds = new Set();
  const packOut = path.join(OUT_DIR, name);
  fs.rmSync(packOut, { recursive: true, force: true });
  fs.mkdirSync(packOut, { recursive: true });

  const db = new ClassicLevel(packOut, { keyEncoding: "utf8", valueEncoding: "json" });
  try {
    const batch = [];
    for (let i = 0; i < entries.length; i++) {
      const raw = entries[i];
      if (raw.type !== expectedType) {
        throw new Error(`Item '${raw.name}' em ${src} tem type='${raw.type}', esperado '${expectedType}'.`);
      }
      if (seenIds.has(raw._id)) {
        throw new Error(`_id duplicado em ${src}: ${raw._id}`);
      }
      seenIds.add(raw._id);
      const doc = buildFoundryItemDoc(raw, i);
      batch.push({ type: "put", key: `!items!${doc._id}`, value: doc });
    }
    await db.batch(batch);
    console.log(`[PASS] Compêndio '${name}' compilado em packs/${name} (${batch.length} itens).`);
  } finally {
    await db.close();
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const pack of PACKS) {
    await compilePack(pack);
  }
}

main().catch((err) => {
  console.error("[FAIL] Falha ao compilar compêndios:", err);
  process.exit(1);
});
