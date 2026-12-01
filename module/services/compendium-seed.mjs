import { SYSTEM_ID } from "../constants.mjs";

/**
 * Serviço de Auto-Recuperação Não Destrutiva de Compêndios Oficiais (Etapa 5 — Foundry VTT v14).
 *
 * - Garante que os 3 compêndios oficiais (`echoes.arsenal`, `echoes.armors`, `echoes.gear`)
 *   contenham seus itens canônicos mesmo após recuperação de WAL/LevelDB ou em mundos novos.
 * - Estritamente idempotente e não destrutivo:
 *   * Se o compêndio já possui documentos (`index.size > 0`), NÃO altera nem sobrescreve nada
 *     (preserva 100% de edições personalizadas do GM!).
 *   * Se o compêndio estiver vazio (`index.size === 0`) ou em recuperação explícita, insere
 *     APENAS documentos cujos IDs de catálogo/nomes ainda não existem no compêndio (sem duplicatas).
 */

export const OFFICIAL_COMPENDIUM_MANIFEST = Object.freeze([
  { packId: `${SYSTEM_ID}.arsenal`, name: "arsenal", srcPath: "systems/echoes/packs-src/arsenal.json", expectedType: "weapon" },
  { packId: `${SYSTEM_ID}.armors`, name: "armors", srcPath: "systems/echoes/packs-src/armors.json", expectedType: "armor" },
  { packId: `${SYSTEM_ID}.gear`, name: "gear", srcPath: "systems/echoes/packs-src/gear.json", expectedType: "gear" }
]);

/**
 * Função pura: filtra apenas entradas do catálogo oficial cujo `_id` (ou `flags.echoes.catalogId` / nome)
 * ainda não existe no conjunto atual.
 * Garante 0 duplicatas e preservação total de itens personalizados ou já presentes.
 */
export function findMissingCatalogEntries(catalogEntries = [], existingIds = new Set(), existingNames = new Set()) {
  const knownIds = existingIds instanceof Set ? existingIds : new Set(existingIds);
  const knownNames = existingNames instanceof Set ? existingNames : new Set(existingNames);
  const seen = new Set();
  const missing = [];

  for (const entry of Array.isArray(catalogEntries) ? catalogEntries : []) {
    const id = String(entry?._id || "").trim();
    const name = String(entry?.name || "").trim().toLowerCase();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (knownIds.has(id) || (name && knownNames.has(name))) continue;
    missing.push(entry);
  }
  return missing;
}

/**
 * Verifica os 3 compêndios oficiais no Foundry v14 (somente GM).
 * Por padrão só popula compêndios que estejam vazios (`index.size === 0`);
 * com `{ fillMissing: true }`, preenche também entradas oficiais ausentes sem tocar nas existentes.
 */
export async function ensureOfficialCompendiumsPopulated({ fillMissing = false } = {}) {
  if (!game.user?.isGM) return { checked: 0, seeded: 0, details: [] };

  const details = [];
  let totalSeeded = 0;

  for (const spec of OFFICIAL_COMPENDIUM_MANIFEST) {
    const pack = game.packs?.get(spec.packId);
    if (!pack) {
      details.push({ packId: spec.packId, status: "missingPack", seeded: 0 });
      continue;
    }

    const index = await pack.getIndex({ fields: ["flags.echoes.catalogId", "name"] });
    const existingIds = new Set();
    const existingNames = new Set();
    for (const row of index) {
      if (row?._id) existingIds.add(String(row._id));
      const catId = row?.flags?.echoes?.catalogId;
      if (catId) existingIds.add(String(catId));
      if (row?.name) existingNames.add(String(row.name).trim().toLowerCase());
    }

    if (index.size > 0 && !fillMissing) {
      details.push({ packId: spec.packId, status: "ok", count: index.size, seeded: 0 });
      continue;
    }

    let catalog = [];
    try {
      const resp = await fetch(spec.srcPath);
      if (!resp.ok) {
        details.push({ packId: spec.packId, status: "fetchFailed", seeded: 0 });
        continue;
      }
      catalog = await resp.json();
    } catch (err) {
      console.warn(`Echoes | Falha ao ler catálogo ${spec.srcPath}:`, err);
      details.push({ packId: spec.packId, status: "fetchError", seeded: 0 });
      continue;
    }

    const missing = findMissingCatalogEntries(catalog, existingIds, existingNames);
    if (missing.length === 0) {
      details.push({ packId: spec.packId, status: "ok", count: index.size, seeded: 0 });
      continue;
    }

    const wasLocked = Boolean(pack.locked);
    try {
      if (wasLocked) {
        await pack.configure({ locked: false });
      }

      const docsToCreate = missing.map((raw, idx) => {
        const flags = foundry.utils.deepClone(raw.flags ?? {});
        flags.echoes = { ...(flags.echoes ?? {}), catalogId: raw._id };
        return {
          name: raw.name,
          type: raw.type,
          img: raw.img || "icons/svg/item-bag.svg",
          system: foundry.utils.deepClone(raw.system ?? {}),
          flags,
          sort: (index.size + idx + 1) * 100000
        };
      });

      await foundry.documents.Item.implementation.createDocuments(docsToCreate, {
        pack: pack.collection
      });
      await pack.getIndex({ fields: ["type", "img", "system.category", "system.range", "system.physicalThresholdBonus"] });

      totalSeeded += docsToCreate.length;
      details.push({
        packId: spec.packId,
        status: "seeded",
        count: index.size + docsToCreate.length,
        seeded: docsToCreate.length
      });
      console.info(`Echoes | Compêndio '${spec.packId}' restaurado com ${docsToCreate.length} itens oficiais.`);
    } catch (err) {
      console.error(`Echoes | Erro ao restaurar compêndio '${spec.packId}':`, err);
      details.push({ packId: spec.packId, status: "error", error: err.message, seeded: 0 });
    } finally {
      if (wasLocked && !pack.locked) {
        await pack.configure({ locked: true }).catch(() => {});
      }
    }
  }

  return { checked: OFFICIAL_COMPENDIUM_MANIFEST.length, seeded: totalSeeded, details };
}
