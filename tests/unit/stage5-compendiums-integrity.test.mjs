import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { findMissingCatalogEntries, OFFICIAL_COMPENDIUM_MANIFEST } from "../../module/services/compendium-seed.mjs";
import { compileAllPacks, OFFICIAL_PACK_SPECS, verifyCompiledPack } from "../../scripts/build-packs.mjs";

describe("Etapa 5 — Integridade e Auto-Recuperação de Compêndios", () => {
  it("findMissingCatalogEntries é idempotente, deduplica e preserva itens personalizados", () => {
    const catalog = [
      { _id: "echWpn0000000001", name: "Pistola" },
      { _id: "echWpn0000000002", name: "Fuzil" },
      { _id: "echWpn0000000002", name: "Fuzil Duplicado" }
    ];

    const allMissing = findMissingCatalogEntries(catalog, new Set(), new Set());
    expect(allMissing.map((e) => e._id)).toEqual(["echWpn0000000001", "echWpn0000000002"]);

    const partial = findMissingCatalogEntries(
      catalog,
      new Set(["echWpn0000000001", "gmCustomItem0001"]),
      new Set(["pistola"])
    );
    expect(partial).toHaveLength(1);
    expect(partial[0]._id).toBe("echWpn0000000002");

    const byNameOnly = findMissingCatalogEntries(
      catalog,
      new Set(["randomFoundryId1"]),
      new Set(["pistola", "fuzil"])
    );
    expect(byNameOnly).toHaveLength(0);
  });

  it("compileAllPacks gera SSTables (.ldb) compactados sem lost/ e com leitura íntegra (8/4/8)", async () => {
    const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "echoes-packs-test-"));
    try {
      await compileAllPacks(tmpOut);

      for (const spec of OFFICIAL_PACK_SPECS) {
        const packDir = path.join(tmpOut, spec.name);
        const files = fs.readdirSync(packDir);
        expect(files).toContain("CURRENT");
        expect(files).not.toContain("lost");
        expect(files).not.toContain("LOCK");
        expect(files.some((f) => f.endsWith(".ldb") || f.endsWith(".sst"))).toBe(true);
        const count = await verifyCompiledPack(packDir, spec.expectedCount);
        expect(count).toBe(spec.expectedCount);
      }
    } finally {
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }
  });

  it("OFFICIAL_COMPENDIUM_MANIFEST cobre exatamente arsenal, armors e gear", () => {
    expect(OFFICIAL_COMPENDIUM_MANIFEST.map((m) => m.packId)).toEqual([
      "echoes.arsenal",
      "echoes.armors",
      "echoes.gear"
    ]);
  });
});
