# `module/data` — EGM Contract

> **Peanuts (Resumo):** Camada de schemas `foundry.abstract.TypeDataModel` (Foundry VTT v14) que define estrutura, validação declarativa, normalização em leitura (`migrateData`) e derivados em memória (`prepareDerivedData`) para os 2 tipos de `Actor` (`character`, `npc`) e 5 tipos de `Item` (`weapon`, `armor`, `gear`, `gift`, `manifestation`) do Echoes `v3.0.0` (`SCHEMA_VERSION = 6`).

## Public Interface & Exports
| Arquivo | Símbolos Públicos | Responsabilidade |
|---|---|---|
| `actor-character.mjs` | `CharacterData` | `TypeDataModel` de PC (`character`): 5 atributos, 15 skills, `level`, `giftDegreeBudget`, `tacticalAdvantage`, `tacticalAnalysisLastTurnKey`, `bio`, `determination`, `hp` + `pvGmBonus`, `guard`, `sequelas`, `characterCreation`, `overrides` e `prepareDerivedData` via `calculateCharacterDerived`. |
| `actor-npc.mjs` | `NpcData` | `TypeDataModel` de NPC (`npc`): ficha de bestiário v3.1 com `npc.category`/`classification`/`creatureType`/`size`/`supernaturalResilience`/`destructionCondition`/`genericCheckBonus`/`specialCapacities`/`traits`, `initiativeBonus`, `defenses`, `thresholds.{physical,mental}.lr`, `bonusChecks`, `hp`, `lucidity`, `migrateData` pré-v2.0 e `prepareDerivedData` via `calculateNpcDerived`. |
| `common-fields.mjs` | `createHealthSchemaField`, `createLuciditySchemaField`, `createGuardSchemaField`, `createSequelasField`, `createMigrationStateField`, `createWoundSlotField`, `createWoundsSchemaField`, `createDownedSchemaField`, `createCriticalInjuriesField`, `createDeathSavesSchemaField`, `createCombatResourcesSchemaField`, `createNullableThresholdsField` | Fábricas reutilizáveis de `foundry.data.fields` compartilhadas por `CharacterData` e `NpcData` (PV, Guarda Alta, Sequelas, Death Saves, recursos de combate, estado de migração e estruturas legadas). |
| `item-weapon.mjs` | `WeaponData` | `TypeDataModel` de arma (`weapon`): `presetId`, `category`, `firearmSize`, `skillId`, `attributeId` (somente ataque), `damageFormula`, `flatDamageBonus`, `lethality`, `attackBonus`, `range`, `damageType`, `attackModes` (com `usesAmmo`), `ammo` (`usesAmmo`, `category`, `max`, `current`, `loadedSnapshot`), `traits`, `tags`. |
| `item-armor.mjs` | `ArmorData` | `TypeDataModel` de armadura (`armor`): `physicalThresholdBonus`, `mentalThresholdBonus`, `coverage` (`ARMOR_COVERAGES`), `limitations`, `traits` e `migrateData` de campos legados de defesa. |
| `item-gear.mjs` | `GearData` | `TypeDataModel` de equipamento geral (`gear`): `description`, `quantity`, `equipped`, `weightNote`, `category`, `ammo` (`isAmmo`, `category`, `specialType`, `damageTags`, `properties`, `penetrationOrigins`, `bypassImmunityIds`), `notes`, `traits`. |
| `item-gift.mjs` | `GiftData` | `TypeDataModel` de Dom (`gift`): `origin` (`GIFT_ORIGINS`, incl. `extraordinaryTraining`), `concept`, `domain`, `limitations`, `price`, `degree` (inteiro `>= 1`, sem `max` no schema para permitir valores extraordinários do GM; convencional `1..10`), `notes`, `active` e derivado `pmMax = calculateGiftPmMax(this.degree)`. |
| `item-manifestation.mjs` | `ManifestationData` | `TypeDataModel` de Manifestação (`manifestation`): vínculo `giftId` ao Dom irmão no mesmo `Actor`, `effectInstances`, 6 `dimensions`, `pmCalculator`, `pmCost`, usos por cena e `migrateData` v2.0.1. |

## Invariants & Rules (Hay)

- `system.defensiveProfile` é opcional em PC/NPC. Guarda Inquebrável usa `unbreakableGuard`. Cada entrada de `affinities` declara um tipo, origem, natureza, cobertura e condições por propriedade. `sourceItemId` vincula a defesa a um item do mesmo ator.
- Em Agentes, `playerToggle` autoriza o controle de uma Proteção manual pelo proprietário. O campo é GM-only e assume `false` para registros existentes. O estado fica em `flags.echoes.disabledProtections`, por ID de Proteção.
- Nos modos ofensivos, `penetrationOrigins` e `bypassImmunityIds` são concessões explícitas do modo e integram o snapshot quando presentes.

- **Vitalidade e Lucidez:** `system.hp` e `pvGmBonus` mantêm o armazenamento e o máximo legado da Vitalidade. PCs e NPCs usam `system.lucidity` para `{ value, max }` inteiros. O estado inicial `null` representa ausência de configuração, inclusive em fichas legadas. O schema aceita criação com máximo explícito, e o documento completa o valor quando se trata de criação nova.
- PCs e NPCs usam `system.mentalHealth` para condições de cena e IDs de eventos processados. A Aflição guarda o índice narrativo da tabela. `sequelas[].zone` é aditiva e recebe `unlocated` para registros legados. A Bio de PC aceita Hobby e Ciclo Social. O mapa de NPC é optativo via `npc.humanoid`.

- **Modos de ataque:** `weapon.system.attackModes` é um array de modos com `id` e `label`. Cada modo pode sobrescrever `damageType`, `damageFormula`, `flatDamageBonus`, `lethality`, `range`, `attributeId` e `skillId`. Campos omitidos herdam a arma. `damageTags` e `properties` são intrínsecas. `optionalDamageTags` e `optionalProperties` oferecem escolhas já concedidas pela fonte. `null` mantém leitura legada. `[]` indica arma sem modo classificado, indisponível para rolagem. O campo `tags` preexistente continua descritivo.
- **Versionamento e Paridade com Manifest (`v3.0.0`):** todos os 7 `TypeDataModel` definem `schemaVersion` (`integer: true`, `min: 1`, `initial: SCHEMA_VERSION = 6`), sem `template.json` legado; os tipos batem 1:1 com `system.json` (`documentTypes`).
- **Atributos e Skills sem teto no Schema (`CharacterData`):** `attributes` (`ATTRIBUTE_IDS`: `physical`, `reflexes`, `intellect`, `presence`, `spirit`) e `skills` (`SKILL_IDS`: 15 chaves) impõem apenas `integer: true`, `min: 0` — **sem `max`** — para permitir valores excepcionais do GM sem clamp silencioso. Os limites convencionais (`0..5`, ou criação Nível 1: orçamento `12/18`, máx. Atributo `4`, máx. 1 Skill em `4`) são aplicados em [`EchoesActor._preUpdate`](../documents/EGM.md) e nas sheets.
- **Progressão, Bio e Determinação (`CharacterData`):**
  - `level`: inteiro `>= 1` (`RULES.agentLevelMin`, sem teto artificial; `1..10` convencional, separado de `bio.rank`).
  - `giftDegreeBudget`: inteiro nullable `>= 0` (`initial: null` para diferenciar legado não migrado de `0` explícito; novos PCs inicializam `0` em `_preCreate`).
  - `bio`: 12 strings livres (`alias`, `age`, `origin`, `rank`, `division`, `affiliation` com default `"MI13"`, `occupation`, `appearance`, `personality`, `history`, `notes`, `portraitNotes`).
  - `characterCreation`: `attributeBudget` (`12`), `skillBudget` (`18`), `attributeBudgetOverride`/`skillBudgetOverride` (inteiros nullable `>= 0`) e `creationMode` (`false`).
  - `determination`: `value` e `max` inteiros `0..10` (`initial: 3`).
- **PV Modelo C (`v2.0.1`), Guarda Alta e Sequelas:**
  - `CharacterData` combina `hp` (`{ base: 4, value: 4, modifier: 0 }`) + `pvGmBonus` (inteiro sem `min`/`max`). Em `prepareDerivedData()`, `calculateCharacterDerived` calcula `baseAuto = 4 + floor((physical + spirit) / 3)` (ranks base apenas) e `max = max(1, baseAuto + maxHpMods.total + pvGmBonus + hp.modifier)`.
  - `NpcData` usa `hp` com `initialBase: 3` (`RULES.npcHpBaseDefault`) + `npc.supernaturalResilience` (boolean).
  - `guard`: `{ high: true, ignoreGuard: false, lastEventId: "" }`.
  - `sequelas`: array com `id`, `description`, `kind` (`DAMAGE_TYPES`), `affectedAttribute` (`SEQUELA_AFFECTED_ATTRIBUTES`: `"none"` + 5 atributos), `source`, `active`, `penaltyMax` (`<= 0`, initial `-2`), `attackId`, `createdAt`, `resolvedAt`, `notes`; complementado por `permanentScars` (string).
- **Death Saves e Recursos de Turno (`common-fields.mjs`):**
  - `deathSaves`: `successes` (`0..3`), `failures` (`0..3`), `stabilized` (`false`), `dead` (`false`).
  - `combatResources`: `reactionUsed`, `mainActionUsed`, `movementUsed`, `extraAttackUsedThisTurn` (booleans `false`) e `extraAttackSceneUsesSpent` (inteiro `>= 0`, `0`).
  - `migration`: `{ needsHpMigration: false, migratedFromVersion: 0 }`.
- **Limiar de Resistência Único (`LR`) vs. Campos Legados (`v0.1–v1.1`):**
  - `NpcData.thresholds.{physical,mental}` e `createNullableThresholdsField()` (`CharacterData.overrides.{physicalThresholds,mentalThresholds}`) usam `lr` como campo canônico (`initial: 9` em NPC; `nullable: true` em PC), com Golpe Debilitante derivado (`2 × LR`).
  - Os 6 campos `major`, `severe`, `rupture`, `light`, `moderate`, `critical` são **somente legado de compatibilidade/migração** (`required: false`). `NpcData.migrateData(source)` preenche `lr` a partir de `major -> moderate -> 9` e sincroniza `major`/`moderate`/`rupture`/`critical` em memória sem alterar `schemaVersion`.
- **Armas (`WeaponData`) e Armaduras (`ArmorData`):**
  - `WeaponData`: `attributeId` afeta somente ataque (nunca dano); `damageFormula` não-vazia (`initial: "1d6"`); `lethality` inteiro `>= 0` (`initial: 5`); `attackBonus` inteiro (padrão `0`, `WeaponData.migrateData` normaliza ausente/`null` para `0`); `firearmSize` (`"short" | "long" | null`); `usesAttributeInDamage` (`initial: false`) é **depreciado v0.3.0** e ignorado no cálculo de dano.
  - `ArmorData`: aumenta apenas **Limiares** (`physicalThresholdBonus` legado initial `0`, `mentalThresholdBonus` initial `0`, ambos `>= 0`), jamais Defesa e jamais reduz dano. `physicalDefenseBonus`/`mentalDefenseBonus` são **legado pré-v0.3** (`required: false`, `initial: 0`); `ArmorData.migrateData(source)` copia `*DefenseBonus -> *ThresholdBonus` em leitura apenas se o campo novo for `undefined`, sem somar ambos.
- **Dons (`GiftData`) e Manifestações (`ManifestationData`):**
  - `GiftData.degree` (`1..5`, initial `1`); `prepareDerivedData()` define `this.pmMax = degree * 3`. Campos `activation`, `range` (`"personal"`) e `duration` permanecem no schema por **compatibilidade legada** (removidos da UI do Dom na Etapa 6; dimensões pertencem à Manifestação).
  - `ManifestationData.effectInstances[].type` valida contra `EFFECT_INSTANCE_TYPES` (33 efeitos canônicos + 2 aliases legados `offensivePotential`/`potencialOfensivo` + `"custom"`).
  - `ManifestationData.dimensions` tem exatamente **6 dimensões opcionais nullable** (`range`, `area`, `duration`, `control`, `activation`, `versatility`). `dimensions.intensity` foi removida em `v2.0.1`; `ManifestationData.migrateData(source)` promove seu valor para `source.intensity`, deleta `source.dimensions.intensity` e normaliza em memória aliases consolidados de Ativação (`free`/`automatic` → `passive`, `special` → `action`) e Duração (`continuous`/`extended` → `permanent`, `instantaneous` → `instant`) sem sobrescrever `pmCost`.
  - `ManifestationData.pmCalculator` armazena `{ controlTier: "standard"|"refined", versatilityTier: "single"|"broad"|"veryBroad", limitationTier: "none"|"moderate"|"severe" }` (guia não restritivo). Campos de topo `effectType` (`MANIFESTATION_EFFECT_TYPES`), `bonus`, `attributeScope`, `skillScope`, `damageType`, `damageFormula`, `isAutomated` e `metadata` são preservados para compatibilidade/migração v0.1–v0.2.
- **Outros Campos Legados Mantidos:** `wounds` (`light`/`moderate`/`severe`) e `criticalInjuriesPending` em `common-fields.mjs` (backup/migração pré-v1.0); `downed.lethal` (mantido internamente após remoção do rótulo `"(letal)"` na Etapa 7); `NpcData.npc.resistance` (`CONSEQUENCE_SLOTS`, figurantes pré-v1.0).
- **Derivados Puros em Memória:** `prepareDerivedData()` jamais altera `_source`: `CharacterData` escreve `this.derived` e `this.initiativeBonus`, `NpcData` escreve `this.derived`, e `GiftData` escreve `this.pmMax`.

## Dependencies & System Boundaries
- **Consumidores (Inbound):**
  - [`module/main.mjs`](../EGM.md) registra as 7 classes em `CONFIG.Actor.dataModels` e `CONFIG.Item.dataModels` no hook `init`.
  - [`module/documents/`](../documents/EGM.md), [`module/sheets/`](../sheets/EGM.md) e [`module/services/`](../services/EGM.md) consomem `doc.system` e `doc.system.derived`.
- **Dependências (Outbound):**
  - [`module/constants.mjs`](../EGM.md): listas canônicas (`ATTRIBUTE_IDS`, `SKILL_IDS`, `DAMAGE_TYPES`, `RANGE_BANDS`, `WEAPON_CATEGORIES`, `FIREARM_SIZES`, `ARMOR_COVERAGES`, `GIFT_ORIGINS`, etc.), `RULES`, `SCHEMA_VERSION`.
  - [`module/services/calculations.mjs`](../services/EGM.md): `calculateCharacterDerived`, `calculateNpcDerived`, `calculateGiftPmMax`.
  - [`module/services/effects-catalog.mjs`](../services/EGM.md): `EFFECT_INSTANCE_TYPES`.
  - Foundry VTT v14 globals: `foundry.abstract.TypeDataModel`, `foundry.data.fields.*`.
- **Fronteiras de Segurança/Permissão:**
  - Validação declarativa via `choices`, inteiros e limites mínimos; zero `eval()`/`Function()`.
  - `ObjectField` restrito a `ManifestationData.effectInstances[].config` e `metadata` (configuração polimórfica dos 33 efeitos).
  - Restrições por usuário (`isGM`, `pvGmBonus`, teto convencional) ficam fora desta camada — vivem em [`EchoesActor._preUpdate`](../documents/EGM.md).

## Side Effects & Persistence
- **Zero gravação em banco:** nenhum arquivo em `module/data/` chama `document.update(...)`, `setFlag(...)` ou I/O.
- **Normalização somente em memória:** `static migrateData(source)` (`NpcData`, `ArmorData`, `ManifestationData`) adapta payloads antigos em leitura sem atualizar `schemaVersion`; a migração persistente e idempotente ocorre exclusivamente em [`module/services/migrations.mjs`](../services/EGM.md).
- **Anomalias/resíduos observados no código:** JSDocs em `item-gear.mjs`, `item-gift.mjs` e `item-manifestation.mjs` ainda citam `v13`/`v0.3.0`/`30 efeitos`/`7 dimensões`; `NpcData` declara tanto `npc.notes` quanto `notes` na raiz.

## Verification & Tests
- **Validação estrutural e unitários:**
  - `npm run validate` ([`tests/validate-phase-a.py`](../../tests/validate-phase-a.py)) — valida `system.json` (`documentTypes`), ausência de `template.json` e integridade do pacote.
  - `npm run test:unit` (Vitest) — suítes pertinentes em [`tests/unit/`](../../tests/unit/EGM.md):
    - [`tests/unit/data-normalization-v14.test.mjs`](../../tests/unit/data-normalization-v14.test.mjs) (constantes canônicas e compatibilidade v14)
    - [`tests/unit/v201-pv-model-c-pm-calc-ux-fixes.test.mjs`](../../tests/unit/v201-pv-model-c-pm-calc-ux-fixes.test.mjs) (Modelo C de PV, 33 efeitos, remoção de `dimensions.intensity` e `migrateData`)
    - [`tests/unit/v20-damage-lr-lethality-arsenal.test.mjs`](../../tests/unit/v20-damage-lr-lethality-arsenal.test.mjs) (LR único, `2 × LR`, Letalidade, migração v2.0)
    - [`tests/unit/v1-g1-hp-thresholds-sequelas-migration.test.mjs`](../../tests/unit/v1-g1-hp-thresholds-sequelas-migration.test.mjs) (PV, Sequelas, Guarda e migração v1.0)
    - [`tests/unit/stage67-ui-gifts-downed.test.mjs`](../../tests/unit/stage67-ui-gifts-downed.test.mjs) (preservação de campos legados em `GiftData` e `downed.lethal` em `common-fields.mjs`)
    - [`tests/unit/effects-catalog-and-migrations.test.mjs`](../../tests/unit/effects-catalog-and-migrations.test.mjs) (catálogo de efeitos e migrações de armadura/arma/manifestação)
  - `npm run test:e2e` ([`tests/e2e/EGM.md`](../../tests/e2e/EGM.md)) — cobre instanciação real dos 7 `TypeDataModel` no Foundry VTT v14 (specs `01`, `05`, `13`, `19`, `20`, `21`).
