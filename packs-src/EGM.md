# `packs-src` — EGM Contract

> **Peanuts (Resumo):** Fonte canônica em JSON dos 3 compêndios oficiais de itens do sistema Echoes (`v2.0.1`): 15 armas (`arsenal.json`), 4 armaduras (`armors.json`) e 8 equipamentos (`gear.json`), totalizando 27 documentos. Alimenta tanto a compilação LevelDB em build (`scripts/build-packs.mjs` → `packs/`) quanto a auto-recuperação e migração em runtime (`fetch("systems/echoes/packs-src/...")`).

## Public Interface & Exports

| Arquivo | Entrada / Comando / Artefato | Responsabilidade |
|---|---|---|
| `packs-src/arsenal.json` | JSON array — **15** itens `type: "weapon"` (`schemaVersion: 4`) | Catálogo oficial v2.0 de armas: 2 `unarmed`, 4 `melee`, 1 `rangedSpecial`, 8 `firearm`. Compilado para `packs/arsenal` (`echoes.arsenal`). |
| `packs-src/armors.json` | JSON array — **4** itens `type: "armor"` (`schemaVersion: 2`) | Catálogo oficial de proteções físicas (`physicalThresholdBonus`: `0`, `+1`, `+2`, `+3`). Compilado para `packs/armors` (`echoes.armors`). |
| `packs-src/gear.json` | JSON array — **8** itens `type: "gear"` (`schemaVersion: 2`) | Catálogo oficial de equipamentos operacionais/narrativos. Compilado para `packs/gear` (`echoes.gear`). |

### Inventário Verificado dos 27 Itens Oficiais

#### `arsenal.json` (15 `weapon`, `img: "systems/echoes/assets/icons/weapon.svg"`, `attackBonus: null`, `damageType: "physical"`, `usesAttributeInDamage: false`)

| `_id` | `presetId` | `category` / `firearmSize` | Dano + Bônus / `lethality` | `range` | `skillId` / `attributeId` |
|---|---|---|---|---|---|
| `echWpnUnarmed001` | `unarmedStrike` | `unarmed` / `null` (`equipped: true`) | `1d6` + `4` / `3` | `immediate` | `unarmed` / `physical` |
| `echWpnKnuckle009` | `brassKnuckles` | `unarmed` / `null` | `2d4` + `4` / `3` | `immediate` | `unarmed` / `physical` |
| `echWpnKnife00002` | `combatKnife` | `melee` / `null` | `2d4` + `3` / `4` | `immediate` | `melee` / `physical` |
| `echWpnBaton00010` | `tacticalBaton` | `melee` / `null` | `1d8` + `4` / `3` | `immediate` | `melee` / `physical` |
| `echWpnSword00003` | `longsword` | `melee` / `null` | `2d6` + `3` / `4` | `immediate` | `melee` / `physical` |
| `echWpnAxe0000004` | `twoHandedWeapon` | `melee` / `null` | `2d6` + `4` / `4` | `immediate` | `melee` / `physical` |
| `echWpnBow0000012` | `compoundBow` | `rangedSpecial` / `long` | `2d6` + `3` / `5` | `medium` | `ranged` / `reflexes` |
| `echWpnCompact013` | `compactPistol` | `firearm` / `short` | `2d6` + `2` / `5` | `short` | `ranged` / `reflexes` |
| `echWpnPistol0005` | `servicePistol` | `firearm` / `short` | `2d8` + `1` / `5` | `medium` | `ranged` / `reflexes` |
| `echWpnMagnum0014` | `magnumPistol` | `firearm` / `short` | `2d8` + `2` / `5` | `medium` | `ranged` / `reflexes` |
| `echWpnSmg0000015` | `submachineGun` | `firearm` / `long` | `2d8` + `2` / `6` | `medium` | `ranged` / `reflexes` |
| `echWpnShotgun007` | `shotgun` | `firearm` / `long` | `3d6` + `2` / `4` | `short` | `ranged` / `reflexes` |
| `echWpnRifle00006` | `assaultRifle` | `firearm` / `long` | `3d6` + `1` / `6` | `long` | `ranged` / `reflexes` |
| `echWpnSniper0016` | `sniperRifle` | `firearm` / `long` | `3d6` + `3` / `7` | `veryLong` | `ranged` / `reflexes` |
| `echWpnAntiMat008` | `antimaterielRifle` | `firearm` / `long` | `4d6` + `3` / `8` | `veryLong` | `ranged` / `reflexes` |

#### `armors.json` (4 `armor`, `img: "systems/echoes/assets/icons/armor.svg"`, `equipped: false`, bônus de Defesa e Limiar Mental = `0`)

- `echArmCivilian01` (`physicalThresholdBonus: 0`, `coverage: []`), `echArmLight00002` (`1`, `ballistic/melee/impact`), `echArmMedium0003` (`2`, `ballistic/melee/impact`), `echArmHeavy00004` (`3`, `ballistic/melee/impact/environmental`).

#### `gear.json` (8 `gear`, `img: "systems/echoes/assets/icons/gear.svg"`, `equipped: false`, `quantity: 1`)

- `echGearMedkit001` (`Médico`), `echGearLight0002` (`Iluminação`), `echGearRadio0003` (`Comunicação`), `echGearCuffs0004` (`Contenção`), `echGearLocks0005` (`Infiltração`), `echGearBodycam06` (`Vigilância`), `echGearForens007` (`Forense`), `echGearDetect008` (`Anômalo`).

## Invariants & Rules (Hay)
- **IDs estáveis de 16 caracteres:** todo `_id` deve casar `/^[A-Za-z0-9]{16}$/` e ser único dentro do arquivo; violação aborta `scripts/build-packs.mjs`.
- **Contagens rígidas (15 / 4 / 8):** `OFFICIAL_PACK_SPECS` em [`scripts/EGM.md`](../scripts/EGM.md) trava exatamente 15 armas, 4 armaduras e 8 equipamentos; alterar a quantidade exige atualizar `OFFICIAL_PACK_SPECS` e testes unitários.
- **Armaduras nunca alteram Defesa nem Limiares Mentais:** nos 4 itens de `armors.json`, `physicalDefenseBonus === 0`, `mentalDefenseBonus === 0`, `mentalThresholdBonus === 0` e não existe campo legado `defenseBonus`.
- **Armas v2.0 sem atributo no dano:** todas as 15 armas mantêm `usesAttributeInDamage: false`, `traits`/`tags` em arrays de strings e `flags.echoes.{compendiumPack, officialCatalog, catalogId, v2WeaponMigrated}`.
- **Assimetria atual de flags/schema:** `arsenal.json` declara `schemaVersion: 4` e `flags.echoes.catalogId` / `v2WeaponMigrated: true`, enquanto `armors.json` e `gear.json` ainda declaram `schemaVersion: 2` (frente a `SCHEMA_VERSION = 5` em `module/constants.mjs`) e omitem `flags.echoes.catalogId` no JSON fonte (`compendium-seed.mjs` injeta `catalogId: raw._id` apenas ao semear em runtime; `build-packs.mjs` preserva `raw.flags` literalmente).
- **Necessário no ZIP de distribuição:** `packs-src/` NÃO é artefato apenas de build; é empacotado no ZIP final por `scripts/build-release.mjs` porque o cliente Foundry faz `fetch("systems/echoes/packs-src/*.json")` em runtime.

## Dependencies & System Boundaries
- **Consumidores (Inbound):**
  - [`scripts/EGM.md`](../scripts/EGM.md): `scripts/build-packs.mjs` lê os 3 JSONs para compilar `packs/{arsenal,armors,gear}`; `scripts/build-release.mjs` copia `packs-src/` recursivamente para o ZIP.
  - [`module/services/EGM.md`](../module/services/EGM.md): `module/services/compendium-seed.mjs` (`OFFICIAL_COMPENDIUM_MANIFEST`) faz `fetch` dos 3 JSONs para auto-recuperação idempotente; `module/services/migrations.mjs` faz `fetch("systems/echoes/packs-src/arsenal.json")` na etapa `0b` para atualizar cópias oficiais não modificadas no compêndio `echoes.arsenal`.
  - [`tests/unit/EGM.md`](../tests/unit/EGM.md): testes unitários validam schema, contagens, presets e integridade dos JSONs.
- **Dependências (Outbound):**
  - Contratos de DataModels de itens (`weapon`, `armor`, `gear`) em [`module/data/EGM.md`](../module/data/EGM.md) e ícones SVG em `assets/icons/`.
  - Manifesto raiz `system.json` (seções `packs` e `packFolders`, descritas em [`EGM.md`](../EGM.md)), que declara `packs/arsenal`, `packs/armors` e `packs/gear` sob a pasta `"Echoes — Catálogo Oficial"`.
- **Fronteiras de Segurança/Permissão:**
  - Arquivos estáticos somente-leitura servidos pelo Foundry via HTTP (`systems/echoes/packs-src/*.json`); nenhuma execução de código.
  - Consumo em escrita nos compêndios em runtime (`compendium-seed.mjs` e `migrations.mjs`) é restrito a `game.user?.isGM` e nunca sobrescreve itens customizados do GM.

## Side Effects & Persistence
- Editar arquivos em `packs-src/` **não** atualiza automaticamente os bancos LevelDB em `packs/`; é obrigatório recompilar com `npm run build:packs` (com o Foundry fechado, para evitar lock/corrupção WAL em `packs/`).
- Em runtime no Foundry, `ensureOfficialCompendiumsPopulated()` só escreve no compêndio se `index.size === 0` (ou `fillMissing: true`), desbloqueando temporariamente `pack.locked` e restaurando o lock no `finally`. Ao semear via `Item.implementation.createDocuments`, gera novos `_id` do Foundry (sem `keepId: true`) e usa `flags.echoes.catalogId` + nome normalizado para deduplicação.

## Verification & Tests
- **Compilação e leitura real LevelDB:** `npm run build:packs` valida contagem, `type`, regex de `_id`, unicidade e reabre os SSTables `.ldb` via `verifyCompiledPack`.
- **Testes unitários dedicados (`npm run test:unit`):**
  - `tests/unit/phase-h1-compendiums-sorting-chat-rename.test.mjs` — valida `system.json.packs`, os 15 itens de `arsenal.json`, as 4 armaduras de `armors.json` e os 8 itens de `gear.json`.
  - `tests/unit/stage5-compendiums-integrity.test.mjs` — testa `compileAllPacks` em diretório temporário e `findMissingCatalogEntries` contra `OFFICIAL_COMPENDIUM_MANIFEST`.
  - `tests/unit/v20-damage-lr-lethality-arsenal.test.mjs` e `tests/unit/v11-balance-update.test.mjs` — validam parâmetros de combate do `arsenal.json`.
