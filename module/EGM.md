# `module` — EGM Architectural Index

> **Peanuts (Visão Geral):** Núcleo ES Module (`esmodules`) do sistema nativo `echoes` (`SYSTEM_VERSION = "3.0.0"`, `SCHEMA_VERSION = 6`, `RULES_SCHEMA_VERSION = 300`) para **Foundry VTT v14 (`14.371`)**. Organiza o runtime em 5 subdiretórios (`data`, `documents`, `services`, `sheets`, `ui`) e 3 arquivos locais na raiz (`main.mjs`, `constants.mjs`, `config.mjs`), separando schemas `TypeDataModel`, lógica de domínio pura (testável fora do Foundry) e adapters de chat, rede e UI v14.

## Subdirectory Index (Navigation Map)

| Subdiretório | Contrato | Responsabilidade | Domínios Prioritários |
|---|---|---|---|
| `./data/` | [data/EGM.md](./data/EGM.md) | 7 schemas `foundry.abstract.TypeDataModel` (`character`, `npc`; `weapon`, `armor`, `gear`, `gift`, `manifestation`), `migrateData` em memória e `prepareDerivedData`. | `CharacterData`, `NpcData`, `WeaponData`, `ArmorData`, `GearData`, `GiftData`, `ManifestationData`, `common-fields.mjs`. |
| `./documents/` | [documents/EGM.md](./documents/EGM.md) | Subclasses `EchoesActor` e `EchoesItem` (`CONFIG.*.documentClass`): defaults de `_preCreate`, governança GM/player e clamping não-curativo de PV em `_preUpdate`, sync de `prototypeToken.name` e `getRollData`. | `EchoesActor`, `EchoesItem`. |
| `./services/` | [services/EGM.md](./services/EGM.md) | 21 módulos de regras puras (Vitest) e adapters Foundry v14: derivados, rolagens `2d10`, combate/LR/Letalidade, tática, Análise Tática / Vantagem Tática (`tactical-analysis.mjs`), PV/Sequelas/Death Saves/PD, Dons/33 efeitos, Duelos multiplayer, chat v14, reroll GM, hotbar, compêndios, auth de queries e migrações. | `calculations.mjs`, `combat.mjs`, `consequences.mjs`, `death-saves.mjs`, `determination.mjs`, `tactical-analysis.mjs`, `gifts.mjs`, `effects-catalog.mjs`, `duel-engine.mjs`, `duel-controller.mjs`, `tactics.mjs`, `chat.mjs`, `chat-reroll.mjs`, `query-auth.mjs`, `migrations.mjs`. |
| `./sheets/` | [sheets/EGM.md](./sheets/EGM.md) | 7 folhas nativas `HandlebarsApplicationMixin` + `ActorSheetV2`/`ItemSheetV2` (`submitOnChange: true`, DOM nativo, `DEFAULT_OPTIONS.actions`, drag-and-drop e política `LIMITED`/GM). | `EchoesCharacterSheet` (exatamente 4 abas), `EchoesNpcSheet`, `EchoesWeaponSheet`, `EchoesArmorSheet`, `EchoesGearSheet`, `EchoesGiftSheet`, `EchoesManifestationSheet`. |
| `./ui/` | [ui/EGM.md](./ui/EGM.md) | Modais `DialogV2.wait` e painéis singleton `ApplicationV2`: testes `2d10`, ataque com prévia ao vivo, Análise Tática, dano manual, seletor de efeitos, Painel Tático e Arena de Duelos multiplayer. | `dialogs.mjs`, `effect-picker.mjs`, `tactical-panel.mjs` (`EchoesTacticalPanel`), `duel-app.mjs` (`EchoesDuelApp`). |

## Local Files Contract

| Arquivo | Símbolos / Artefatos Públicos | Responsabilidade |
|---|---|---|
| `module/main.mjs` | Hooks v14 (`init`, `i18nInit`, `ready`, `renderChatMessageHTML`, `combatTurnChange`, `updateCombat`, `updateCombatant`, `createCombatant`, `deleteCombatant`, `deleteCombat`, `updateItem`, `deleteItem`, `updateActor`, `updateToken`, `renderCombatTracker`), `PARTIAL_TEMPLATES`, `ensureEchoesTranslations`, `game.echoes`, helpers `echoesSigned`/`echoesEq`. | Bootstrap único: registra `CONFIG.ECHOES`, `documentClass`, `dataModels`, 7 sheets via `DocumentSheetConfig.registerSheet`, world settings, 7 `CONFIG.queries`, hooks de serviços (`getChatMessageContextOptions`, `hotbarDrop`), interações DOM em cards de chat e clamping pós-edição de Dons/Manifestações. |
| `module/constants.mjs` | `SYSTEM_ID` (`"echoes"`), `SYSTEM_VERSION` (`"3.0.0"`), `SCHEMA_VERSION` (`6`), `RULES_SCHEMA_VERSION` (`300`), IDs canônicos imutáveis (`Object.freeze`), `AGENT_LEVEL_TABLE` (`1..10`), `RULES`. | Fonte de verdade de identificadores independentes de tradução e parâmetros de balanceamento `v3.0.0` (`2d10`, Defesas `13 + REF/ESP`, PV Modelo C, LR único, Letalidade, PD, dificuldades `8..30`, Dons `1..10`, Iniciativa `REF + INT`, Análise Tática e Duelos). |
| `module/config.mjs` | `ECHOES_CONFIG` (atribuído a `CONFIG.ECHOES`). | Catálogo de configuração mapeado a chaves `ECHOES.*`: dificuldades, `defaultImages` (6 SVGs), atributos, 15 skills com `defaultAttribute`, enums de domínio e re-exposição de `EFFECT_CATEGORIES`/`EFFECT_CATALOG`. |

### `module/main.mjs` — Bootstrap, Settings, Queries, Hooks & `game.echoes`

- **Registro no `Hooks.once("init")`:**
  - `CONFIG.ECHOES = ECHOES_CONFIG`; `CONFIG.Actor.documentClass = EchoesActor`; `CONFIG.Item.documentClass = EchoesItem`.
  - `CONFIG.Actor.dataModels` (`character`, `npc`) e `CONFIG.Item.dataModels` (`weapon`, `armor`, `gear`, `gift`, `manifestation`).
  - `foundry.applications.apps.DocumentSheetConfig.registerSheet` registra as 7 folhas com `makeDefault: true` (sem `unregisterSheet` das folhas core padrão).
  - Helpers Handlebars: `echoesSigned(value)` (`+N`/`-N`) e `echoesEq(a, b)` (`a === b`).
  - `PARTIAL_TEMPLATES` (19 caminhos) pré-carregados via `await foundry.applications.handlebars.loadTemplates`:
    - `actor/parts`: `consequences.hbs`, `determination.hbs`.
    - `dialogs`: `roll-test.hbs`, `attack.hbs`, `effect-picker.hbs`, `apply-consequence.hbs`, `death-save-panel.hbs`, `tactical-panel.hbs`, `duel-arena.hbs`.
    - `chat`: `roll-card.hbs`, `attack-card.hbs`, `damage-card.hbs`, `consequence-card.hbs`, `death-save-card.hbs`, `determination-card.hbs`, `manifestation-card.hbs`, `tactical-card.hbs`, `duel-card.hbs`, `gm-reroll-card.hbs`.

#### World Settings (`game.settings`, escopo `"world"`)

| Chave | Tipo / Faixa / Default | `config` | Origem |
|---|---|---|---|
| `echoes.maxShiftDamageBonus` | `Number`, `0..10`, default `5` | `true` | `main.mjs` |
| `echoes.recklessAttackBonus` | `Number`, `0..6`, default `2` | `true` | `main.mjs` |
| `echoes.naturalCritBonusDice` | `Number`, choices `{ 1, 2 }`, default `1` | `true` | `main.mjs` |
| `echoes.systemMigrationVersion` | `String`, default `"0.0.0"` | `false` | `main.mjs` |
| `echoes.duelTensionLimit` | `Number`, `6` (padrão) / `9` (experimental) | `true` | `registerDuelSettingsAndQueries()` |
| `echoes.activeDuelState` | `Object` (estado público sem `stance`/`bid`) | `false` | `registerDuelSettingsAndQueries()` |

#### Queries v14 (`CONFIG.queries`) registradas no `init`

| Query Key | Registrador | Serviço / Autoridade |
|---|---|---|
| `echoes.duelSubmitChoice` | `registerDuelSettingsAndQueries` | `duel-controller.mjs` (GM ou controlador do lado) |
| `echoes.duelChangeAttackStyle` | `registerDuelSettingsAndQueries` | `duel-controller.mjs` (GM ou controlador do lado) |
| `echoes.applyAttackGuardRestore` | `registerGuardRestoreQuery` | `consequences.mjs` (GM, `OWNER` do alvo ou autor) |
| `echoes.deathSaveCardAction` | `registerDeathSaveCardQuery` | `death-saves.mjs` (GM ou `OWNER` do ator) |
| `echoes.rerollAttackPd` | `registerAttackPdRerollQuery` | `combat.mjs` (GM ou `OWNER` do atacante) |
| `echoes.rerollCheckPd` | `registerCheckPdRerollQuery` | `determination.mjs` (GM ou `OWNER` do PC) |
| `echoes.tacticalAnalysis` | `registerTacticalAnalysisQuery` | `tactical-analysis.mjs` (GM ou `OWNER` do analista; em combate `1/turno`, fora de combate GM-only) |

- **Broadcast e hooks de serviços no `init`:** `registerDuelBroadcastOpenHandler(() => openClassicDuelArena())`, `registerDuelLab(refreshDuelLab)` (flag experimental desligada por padrão, recuperação de travas no ready e na troca de GM), `registerChatRerollHook()` (`getChatMessageContextOptions`) e `registerWeaponHotbarHook()` (`hotbarDrop`).
- **Fallback i18n e `Hooks.once("ready")`:**
  - `ensureEchoesTranslations` (disparado em `i18nInit` e aguardado em `ready`): se `!game.i18n?.translations?.ECHOES`, busca `systems/echoes/lang/pt-BR.json` e mescla com `foundry.utils.mergeObject(..., { inplace: true, overwrite: false })`.
  - No `ready`, GM executa `ensureOfficialCompendiumsPopulated()` e `migrateWorldToV2()`; todos executam `checkBroadcastDuelOnReady()`; o bloco `finally` sempre resolve `game.echoes.readyPromise`.
- **API Pública `game.echoes`:** expõe `version` (`"2.0.1"`), `readyPromise` / `_resolveReadyPromise`, `effectCatalog`, `weaponPresets` (`DEFAULT_WEAPON_PRESETS` importado de `./services/ranges.mjs`), `getWeaponPresetData`, e utilitários de migração, cálculos, combate/dano in-place/alvo tardio/reroll PD, reroll GM, hotbar, consequências/Sequelas, Death Saves/Medicina, PD, Dons/Manifestações, tática, duelos e `sortLocalizedEntries`/`resolveLiveDisplayName`.
- **Hooks Contínuos em `main.mjs`:**
  - `renderChatMessageHTML(message, html)`: exige `html instanceof HTMLElement` e `message.flags?.echoes`. Vincula **8 `data-action`** nativos (`applyAttackConsequence`, `configureAttackConsequence`, `rerollWithPD`, `rerollAttackWithPD`, `rollDeferredDamage`, `assignAttackTarget`, `registerDeathSave`, `rerollDeathSavePd`) com resolução de alvo `targetTokenUuid -> targetActorUuid -> targetActorId`, e injeta `[data-action="openGmRerollHistory"]` estritamente para GM quando `gmRerollHistory.length > 0`.
  - `combatTurnChange`: GM executa `handleCombatTurnStart(combat, activeCombatant)` para o combatente ativo; todos atualizam `refreshTacticalPanelIfOpen()`. Os hooks `updateCombat`, `updateCombatant`, `createCombatant`, `deleteCombatant`, `deleteCombat` também chamam `refreshTacticalPanelIfOpen()`. *(Não registra `combatRound` separado.)*
  - `updateItem` / `deleteItem`: `clampActorHpAfterItemChange` aplica clamping estritamente não-curativo (`storedVal > maxHp`) quando o autor da mutação (`userId === game.user?.id`) altera/remove `gift`/`manifestation` em `character`/`npc` editável.
  - `updateActor` / `updateToken`: ao detectar alteração em `name` (ou `changed.delta.name`), chama `refreshTacticalPanelIfOpen()` e `refreshDuelArenaIfOpen()`.
  - `renderCombatTracker`: injeta `.echoes-tracker-toolbar` (`[data-testid="tracker-open-tactical"]`) no cabeçalho do tracker para abrir `openTacticalPanel()`.

### `module/constants.mjs` — IDs Canônicos, Progressão & `RULES`

- **IDs Canônicos (`Object.freeze`):**
  - Documentos & Atributos/Skills: `ACTOR_TYPES` (`character`, `npc`), `ITEM_TYPES` (`weapon`, `armor`, `gear`, `gift`, `manifestation`), `ATTRIBUTE_IDS` (`physical`, `reflexes`, `intellect`, `presence`, `spirit`), `SEQUELA_AFFECTED_ATTRIBUTES` (`none` + 5 atributos), `SKILL_IDS` (15 habilidades).
  - Combate, Itens & Alcance: `DAMAGE_TYPES` (`physical`, `mental`, naturezas), `DAMAGE_TAG_CODES` (15 tipos) e `ATTACK_PROPERTIES` (cinco propriedades), `DAMAGE_TIERS` (`major`, `severe`, `rupture`), `RANGE_BANDS` (`immediate`, `short`, `medium`, `long`, `veryLong`), `NPC_CATEGORIES` (`extra`, `relevant`, `boss`), `WEAPON_CATEGORIES` (5), `FIREARM_SIZES` (`short`, `long`), `ARMOR_COVERAGES` (6).
  - Dons, Manifestações & Duelos: `GIFT_ORIGINS` (8, incluindo `"extraordinaryTraining"`), `PASSIVE_COMPETENCY_IDS` (`poise`, `erudition`, `awareness`), `PASSIVE_COMPETENCY_TIERS` (7 faixas), `MANIFESTATION_RANGE_OPTIONS` (7), `MANIFESTATION_DURATION_OPTIONS` (8), `MANIFESTATION_INTENSITIES` (4), `MANIFESTATION_ACTIVATIONS` (7), `MANIFESTATION_CONTROL_TIERS` (2), `MANIFESTATION_VERSATILITY_TIERS` (3), `MANIFESTATION_LIMITATION_TIERS` (3), `MANIFESTATION_AREAS` (7), `DUEL_STANCES` (`aggressive`, `defensive`, `technical`), `DUEL_BIDS` (`0`, `1`, `2`).
  - Legados mantidos para leitura/migração: `CONSEQUENCE_SLOTS` (`light`, `moderate`, `severe`), `CONSEQUENCE_DEGREES` (`+ critical`), `MANIFESTATION_EFFECT_TYPES` (15).
- **`AGENT_LEVEL_TABLE` (`1..10`, v3.0 M4):** Atributos `12 + floor(nível / 2)` (`12..17`) e Skills `18 + 2 × (nível − 1)` (`18..36`); tetos convencionais `L1–3` (`4/4`), `L4–5` (`4/5`), `L6–10` (`5/5`), preservando no Nível 1 o limite de criação (máx. `1` Skill em `4`).
- **`RULES` (`v3.0.0`):**
  - PV & Resistência: Modelo C (`hpModelCBase: 4`, `hpModelCDivisor: 3`, `hpMinMax: 1`, `npcHpBaseDefault: 3`, figurantes `2/3/4`); `defenseBase: 13`; `resistanceAttributeMultiplier: 0.6`; `resistanceThresholdBase: 9`; `damageEscalationStep: 3`; `debilitatingMultiplier: 2`; `sequelaPvThreshold: 3`; `sequelaMaxPenalty: -2`.
  - Combate, PD & Dificuldades: `resolutionDice: "2d10"` (`naturalCritMinSum: 19`, `naturalFumbleMaxSum: 3`); `surpriseAttackBonus: 4` / `surpriseDamageBonus: 0`; `outOfRangeOneBandPenalty: -2`; `engagedFirearmPenalties` (`short: -1`, `long: -2`); `recklessAttackBonusDefault: 2`; `naturalCritBonusDice` oculto/inativo (crítico dobra dados elegíveis); `defaultLethality: 5` / `maxShiftDamageBonus: 5`; PD (`3/3`, reroll teste `1`, detalhe `1`, Death Save `2`, Análise Tática `1`, `determinationMitigateEnabled: false`); dificuldades `[8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 30]`; `medicineStabilizeDifficulty: 18`; `armorNormalMaxBonus: 3`.
  - Dons & Duelos: grau `1..10` (`pmPerDegree: 3`, `3..30` PM; `giftDegreeBudgetDefault: 0` em `CharacterData`); `increaseMaxHP` (`+1/+2/+3` PV, `2/5/9` PM); `extraAttack` (`-2` acerto, `3/6/9` PM, `1/2/null` usos/cena); Duelos (`duelMomentumMax: 10`, estágios `3 -> +1` / `5 -> +2`, tensão `9` padrão / `6` curta, postura `+2`, Golpe Decisivo `+2` acerto / `+4` dano); `devastatingDamageEnabled: false`.
- **`DEFAULT_WEAPON_PRESETS`:** definido em `services/ranges.mjs` ([services/EGM.md](./services/EGM.md)) com 15 presets oficiais v2.0 (`lethality` individual `3..8`) e exposto em `game.echoes.weaponPresets` por `main.mjs`; `getWeaponPresetData(presetId)` injeta `usesAttributeInDamage: false` ao materializar dados de arma.

### `module/config.mjs` — `ECHOES_CONFIG` (`CONFIG.ECHOES`)

- Agrega `rules: RULES`, `difficulties` (6 entradas `easy`..`supernatural` ligadas a `RULES.difficulties`), `defaultImages` (6 SVGs sob `systems/echoes/assets/`), `attributes` (`label`/`short`/`description`), `skills` (15 entradas com `defaultAttribute`), `skillOrder`, `attributeOrder`, tabelas de rótulos `ECHOES.*` (`damageTypes`, `ranges`, `manifestationRanges`, `manifestationDurations`, `npcCategories`, `weaponCategories`, `firearmSizes`, `armorCoverages`, `giftOrigins`, `manifestationIntensities`, `manifestationActivations`, `manifestationAreas` + legados `consequenceSlots`, `consequenceDegrees`, `manifestationEffectTypes`) e re-expõe `effectCategories`/`effectCatalog` (33 efeitos de `effects-catalog.mjs`).

## Cross-Cutting Invariants & Boundaries

- **Camadas & Direção de Dependências:** `constants.mjs` → `services/` (puros) → `config.mjs` / `data/` / `documents/` → `services/` (adapters) ↔ `ui/` → `sheets/` → `main.mjs`. Chamadas `services -> ui/dialogs.mjs` usam import estático em `gifts.mjs`/`hotbar.mjs` e import dinâmico em `tactics.mjs`/`duel-controller.mjs` para evitar ciclos.
- **Foundry VTT v14 Estrito:** exclusivamente `TypeDataModel`, `ActorSheetV2`/`ItemSheetV2`/`ApplicationV2`/`DialogV2`, `foundry.dice.Roll`, `foundry.documents.ChatMessage`, `core.messageMode` + `ChatMessage#applyMode`, `DocumentSheetConfig.registerSheet`, `foundry.applications.handlebars.loadTemplates` e DOM nativo. Zero jQuery, V1 sheets, `template.json`, `eval()` ou `Function()`.
- **Segurança & Autoridade Fail-Closed:** todas as **6 `CONFIG.queries`** passam por `authorizeQuerySender` (`query-auth.mjs`, exigindo `User` confiável via `queryOptions` e `game.user?.isGM`); `EchoesActor._preUpdate` impõe travas GM-only (`pvGmBonus`, `hp.base`, stats extraordinários) independente da UI; escolhas secretas de duelo jamais saem da memória privada do GM (`gmSecretChoices`).
- **Invariantes de Regras `v2.0.1`:**
  - **PV Modelo C & Não-Cura:** `hpMax` de PC usa somente ranks base (`physical`/`spirit`) + Dons + `pvGmBonus`/`modifier`; elevar `hpMax` nunca cura `hp.value`, e reduções aplicam apenas clamp descendente (`EchoesActor._preUpdate` + hooks `updateItem`/`deleteItem` em `main.mjs`).
  - **Defesa vs. LR & Cards In-Place:** armadura soma apenas ao `LR` (jamais Defesa, jamais reduz dano); dano nunca soma atributo nem Surpresa (`+4` só no acerto); cards de ataque, dano, reroll GM e Death Save atualizam o mesmo `ChatMessage` in-place.
  - **Ficha PC:** exatamente 4 abas (`bio`, `stats`, `gifts`, `inventory`); permissão `LIMITED` restringe à aba `bio`.
- **Anomalias/Resíduos Verificados nos Arquivos Locais:**
  - Comentários de cabeçalho em `constants.mjs` e `config.mjs` ainda mencionam `v0.3.0`/`1.1.0`/`30 tipos` (código real é `v2.0.1`, 33 efeitos).
  - `RULES.activationExtraPmCosts` em `constants.mjs` omite `movement` e `free` presentes em `MANIFESTATION_ACTIVATIONS`; `RULES.duelMomentumAdvantage*` e `duelTensionMax` coexistem como resíduos ao lado dos parâmetros v1.0/v2.0.
  - `ECHOES_CONFIG` em `config.mjs` não expõe enums v1.0/v2.0.1 (`DAMAGE_TIERS`, `SEQUELA_AFFECTED_ATTRIBUTES`, `AGENT_LEVEL_TABLE`, tiers da calculadora de PM, `DUEL_STANCES`/`DUEL_BIDS`), mantendo expostos os legados `consequenceSlots`/`consequenceDegrees`.
  - Em `main.mjs`, `PARTIAL_TEMPLATES` não pré-carrega `duel-guide.hbs` nem `sequela-prompt.hbs` (renderizados sob demanda), mas pré-carrega `gm-reroll-card.hbs`; `renderCombatTracker` mantém fallback `html?.[0]` enquanto `renderChatMessageHTML` exige estritamente `HTMLElement`.

## Verification Pipeline

- **Validação estática v14:** `npm run validate` ([`tests/validate-phase-a.py`](../tests/validate-phase-a.py)) — valida `system.json`, ausência de APIs v12/v13, 4 abas PC, `ActorSheetV2`/`ItemSheetV2`/`DialogV2` e `getCurrentMessageMode`.
- **Testes unitários (Vitest, sem Foundry):** `npm run test:unit` (ou `npm test`) — cobre funções puras de `module/services/`, `constants.mjs`, `config.mjs` e `EchoesActor._preUpdate` ([`tests/unit/EGM.md`](../tests/unit/EGM.md)).
- **Testes E2E (Playwright + Foundry VTT v14):** `npm run test:e2e:check` e `npm run test:e2e` — validam boot de `main.mjs`, `game.echoes.readyPromise`, compêndios, migrações, sheets, chat in-place, `CONFIG.queries` multiplayer e Duelos ([`tests/e2e/EGM.md`](../tests/e2e/EGM.md)).
- **Pipeline completo:** `npm run test:all`.
