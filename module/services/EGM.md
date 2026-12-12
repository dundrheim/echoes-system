# `module/services` — EGM Contract

> **Peanuts (Resumo):** Camada de regras de domínio e adapters Foundry VTT v14 do sistema `echoes` (`SYSTEM_VERSION = "3.0.0"`, `SCHEMA_VERSION = 6`, `RULES_SCHEMA_VERSION = 300`). Concentra 21 módulos `.mjs` divididos entre funções puras testáveis fora do Foundry (Vitest) e adapters autoritativos de chat, combate, Dons, Análise Tática, duelos multiplayer, queries `CONFIG.queries`, hotbar, compêndios e migrações idempotentes.

## Public Interface & Exports

### 1. Cálculos Derivados, Atributos, Skills & Rolagens

| Arquivo | Símbolos Públicos | Pureza | Responsabilidade |
| :--- | :--- | :--- | :--- |
| `calculations.mjs` | `clampNumber`, `calculateDefenseBase`, `calculateMaxPV`, `calculateResistance`, `calculateResistanceThreshold`, `calculateThresholds`, `calculateCharacterInitiativeBonus`, `classifyPassiveCompetency`, `calculatePassiveCompetencies`, `buildCombatTurnKey`, `isTacticalAnalysisAvailableThisTurn`, `evaluateTacticalAnalysisOutcome`, `resolveNextTacticalAdvantage`, `resolveTacticalAdvantageForRoll`, `consumeTacticalAdvantageAtomic`, `calculateSpentPoints`, `getConventionalStatCaps`, `getAgentLevelBudgets`, `calculateGiftPmMax`, `calculateGiftPmSummary`, `calculateCharacterGiftDegreeSummary`, `enforceGiftDegreePolicy`, `getArmorThresholdBonusValue`, `calculateArmorThresholdBonus`, `calculateArmorDefenseBonus` *(legado `@deprecated`)*, `calculateCharacterDerived`, `calculateNpcDerived`, `buildAttributeRadarData` | Puro / Atômico | Derivados de `character` e `npc`, Iniciativa `REF + INT`, Competências Passivas, helpers e trava atômica de Análise Tática / Vantagem Tática (`+2`/`+3`), orçamentos e tetos de nível 1–10+, Graus/PM de Dons e orçamento compartilhado, bônus de armadura e geometria efêmera do radar pentagonal. |
| `tactical-analysis.mjs` | `TACTICAL_ANALYSIS_QUERY_KEY`, `executeTacticalAnalysisAuthoritative`, `registerTacticalAnalysisQuery`, `performTacticalAnalysis`, `setActorTacticalAdvantageGM`, `clearSceneTacticalAdvantages` (re-exporta helpers de `calculations.mjs`) | Híbrido (Puro + Adapter Foundry) | Fluxo autoritativo de Análise Tática (Ação Livre, `1 PD`, `1/turno` em combate, GM fora de combate, `2d10 + INT + Skill + Manifestações` excluindo VT), concessão a próprio/aliados via `CONFIG.queries["echoes.tacticalAnalysis"]`, ajuste GM irrestrito e limpeza de fim de cena. |
| `rolls.mjs` | `validateAttributeValue`, `validateSkillValue`, `isExtraordinaryStat`, `enforceStatChangePolicy`, `validateCreationRules`, `canChangeStatInCreation`, `getDifficultyMeta`, `buildCheckFormula`, `getConfiguredNaturalCritBonusDice`, `getConfiguredRecklessAttackBonus`, `evaluateNatural2d10Faces`, `isLegacy2d6ChatMessage`, `evaluateCheckResult`, `formatSigned`, `buildBreakdownEntries` \| `rollCharacterCheck`, `rollNpcBonusCheck`, `rollActorInitiative` | Híbrido (Puro + Adapter Foundry) | Validação de Atributos/Skills (incluindo valores extraordinários do GM), criação 12/18, avaliação `2d10` (`19–20` crítico natural / `2–3` falha crítica), 11 dificuldades (`8..30`), bloqueio D2 de cards `2d6` e publicação de testes/iniciativa via `foundry.dice.Roll`. |
| `modifiers.mjs` | `collectActiveManifestationModifiers`, `resolveStackedModifiers`, `getConsequencePenalty`, `resolveActorExtraAttackCapability`, `evaluateExtraAttackAvailability`, `resolveEffectiveLethality`, `resolveEffectiveShiftCap` *(alias legado)* | Puro | Coleta e resolução sem empilhamento de modificadores de Manifestações ativas (com exceção `gmAllowStack`), penalidade contextual de Sequelas (teto `-2`), capacidade/elegibilidade de `extraAttack` e Letalidade Efetiva. |
| `ranges.mjs` | `DEFAULT_WEAPON_PRESETS`, `getRangeIndex`, `evaluateRange`, `getWeaponPresetData` | Puro | 5 faixas abstratas ordenadas (`immediate`, `short`, `medium`, `long`, `veryLong`), penalidade de alcance (`0` / `-2` / bloqueio com `gmOverride`) e tabela oficial v2.0 das 15 armas do Arsenal. |

### 2. Combate, Tática, Guarda Alta & Letalidade

| Arquivo | Símbolos Públicos | Pureza | Responsabilidade |
| :--- | :--- | :--- | :--- |
| `combat.mjs` | `resolveFirearmSize`, `getEngagedFirearmPenalty`, `isArmorApplicableToAttack`, `getBestApplicableArmor`, `resolveTargetDefense`, `resolveTargetThresholds`, `resolveRecklessAttackChoice`, `resolveWeaponBaseLethality`, `resolveWeaponAttackBonus`, `collectWeaponAttackManifestations`, `resolveWeaponAttackManifestationModifiers`, `calculateHit`, `resolveSurpriseAttackBonus`, `calculateDamage`, `classifyConsequence` *(legado)*, `resolveDamageImpact`, `evaluateMissGuardRestoration`, `classifyDamageTier`, `evaluateTargetConsequencePreview`, `evaluateCriticalOutcome` *(legado)*, `computeWeaponPreview`, `computeManualWeaponDamage`, `resolveAttackCardEffectiveLethality`, `serializeRollsForChatUpdate`, `formatResolvedDamageSummary`, `buildTargetStateSnapshot`, `detectTargetStateDrift`, `buildDamageBreakdownEntries`, `buildUntargetedAttackSnapshot` *(compat)*, `transitionDeferredDamageState` *(compat)*, `evaluateAttackPdRerollEligibility`, `computeAttackPdRerollCardState`, `ATTACK_PD_REROLL_QUERY_KEY` \| `rollWeaponAttack`, `rollWeaponDamageManual`, `renderAttackCardContent`, `rollAttackCardDamageInPlace`, `rollDeferredUntargetedDamage` *(alias)*, `assignTargetToAttackCard`, `openLateTargetPickerDialog`, `registerAttackPdRerollQuery`, `rerollMissedAttackWithDetermination` | Híbrido (Puro + Adapter Foundry) | Fluxo completo de ataque/dano v2.1 em card único (`attack-card.hbs`): Bônus de Ataque individual da arma, seleção de `Amplificar Teste` sem duplicação, alcance, tiro engajado, Surpresa (`+4` acerto), Ataque Inconsequente, Ataque Adicional (`-2` acerto), Letalidade individual, `resolveDamageImpact` (LR, degrau de 3, Guarda Alta, `2 × LR`), dano in-place, alvo tardio e rerrolagem de ataque errado com 1 PD (inclusive via `CONFIG.queries`). |
| `tactics.mjs` | `makePairKey`, `normalizeEngagementsList`, `areCombatantsEngaged`, `toggleEngagementPair`, `removeCombatantEngagements`, `getEngagedOpponents`, `calculateFlankBonus`, `calculateMovementAllowance`, `normalizeCombatResources`, `resetTurnResources`, `consumeCombatResource`, `evaluateOpportunityAttack`, `setAbstractRangePair`, `getAbstractRangePair` \| `getActiveEchoesCombat`, `getCombatEngagements`, `getCombatRanges`, `getCombatantResourceState`, `getCombatantTeam`, `buildCombatantsLookup`, `updateCombatantResources`, `handleCombatTurnStart`, `setCombatEngagement`, `setCombatAbstractRange`, `performSprintAction`, `performCarefulDisengage`, `performCarelessDisengage`, `performOpportunityAttack`, `resolveCombatTacticalContextForAttack` | Híbrido (Puro + Adapter Foundry) | Economia de ações (Ação Principal, Movimento, Reação, ações extras), engajamento explícito e faixas abstratas em `Combat`/`Combatant` (`flags.echoes`), Flanco (`+1`/`+2`), Corrida (2 faixas totais), Recuo Cuidadoso/Descuidado e Ataques de Oportunidade. |

### 3. PV, LR, Consequências/Sequelas, Death Saves & Determinação

| Arquivo | Símbolos Públicos | Pureza | Responsabilidade |
| :--- | :--- | :--- | :--- |
| `consequences.mjs` | `mitigateSeverityByOneStep` *(legado)*, `applyConsequencePlan` *(legado)*, `buildRecoverSlotUpdate` *(legado)*, `normalizeDamageTierInput`, `normalizeSequelaAffectedAttribute`, `applyV1DamagePlan`, `applyV2DamagePlan` *(alias)*, `shouldPromptPostDamageSequela`, `formatAppliedDamageSummary`, `GUARD_RESTORE_QUERY_KEY` \| `openPostDamageSequelaPrompt`, `registerGuardRestoreQuery`, `applyAttackConsequenceDirect`, `openApplyConsequenceDialog`, `openResolveCriticalInjuryDialog` | Híbrido (Puro + Adapter Foundry) | Aplicação autoritativa e idempotente de PV, Guarda Alta, Sequelas, Downed e pendência de Cicatriz/Ferimento Permanente (1 clique ou engrenagem manual); restauração de Guarda em erro no mesmo card (inclusive via `CONFIG.queries`); mantém motor legado v0.3 de 3 slots para testes/compatibilidade. |
| `death-saves.mjs` | `evaluateDeathSaveDie`, `applyDeathSaveOutcome`, `evaluateMedicineStabilize`, `evaluateDeathSaveRerollEligibility`, `applyDeathSaveCardPdReroll`, `DEATH_SAVE_CARD_QUERY_KEY` \| `renderDeathSaveCardHtml`, `runInteractiveDeathSave`, `rollDeathSaveToChat` *(alias)*, `registerDeathSaveCardResult`, `rerollDeathSaveCardWithPd`, `registerDeathSaveCardQuery`, `openMedicineStabilizeDialog`, `openDeathSavePanel` | Híbrido (Puro + Adapter Foundry) | Death Saves `1d20` puro enviados direto ao chat (estado pendente com "Registrar Resultado" e "Rerrolar 2 PD" no mesmo card via `CONFIG.queries`), Medicina (`Dif. 14`) para estabilização e painel de Downed/Death Saves. |
| `determination.mjs` | `spendDeterminationPoints`, `grantDeterminationPoints`, `buildPdRerolledCheckCardState`, `CHECK_PD_REROLL_QUERY_KEY` \| `registerCheckPdRerollQuery`, `rerollCheckWithDetermination`, `openDeterminationDialog`, `restoreDeterminationNewSession` | Híbrido (Puro + Adapter Foundry) | Gestão de Pontos de Determinação (PD `0..3`): gasto de 1 PD para rerrolar teste `2d10` (com `CONFIG.queries` quando o dono não é autor do card e bloqueio D2 de `2d6`) ou Detalhe Narrativo, concessão GM por complicação e restauração "Nova Sessão" em todos os PCs. |

### 4. Dons, Manifestações & Catálogo de Efeitos

| Arquivo | Símbolos Públicos | Pureza | Responsabilidade |
| :--- | :--- | :--- | :--- |
| `gifts.mjs` | `classifyManifestationActivation`, `calculateSuggestedPMCost`, `calculateSuggestedPmCost` *(alias)*, `findSupernaturalAttackInstance`, `buildSupernaturalAttackWeapon`, `summarizeActorGiftModifiers`, `evaluateManifestationUsage`, re-exports `evaluateExtraAttackAvailability`, `resolveActorExtraAttackCapability`, `resolveEffectiveLethality`, `resolveEffectiveShiftCap` \| `resetActorExtraAttackSceneUses`, `resetActorExtraAttackTurn`, `triggerManifestationUse` | Híbrido (Puro + Adapter Foundry) | Calculadora de PM sugerido (não restritiva, anti-dupla cobrança), arma virtual de `supernaturalAttack`, auditoria de modificadores/supressões de Dons, validação de acionamento e publicação de `manifestation-card.hbs`. |
| `effects-catalog.mjs` | `EFFECT_CATEGORIES`, `EFFECT_CATALOG`, `CANONICAL_EFFECT_IDS`, `LEGACY_EFFECT_ID_ALIASES`, `EFFECT_INSTANCE_TYPES`, `CUSTOM_EFFECT_DEFINITION`, `EFFECT_PM_TIERS`, `EFFECT_PM_TIER_BY_ID`, `normalizeEffectTypeId`, `effectIncludesActivationCost`, `sanitizeCustomIntensityValue`, `resolveEffectPmCost`, `getEffectPmBaseCost`, `getIntensityLabel`, `getIntensityOptions`, `getEffectDefinition`, `normalizeSearchText`, `searchEffectCatalog`, `generateEffectInstanceId`, `resolveEffectIntensityBonus`, `createEffectInstance`, `resolveInstanceAutomationStatus`, `mapLegacyEffectTypeToInstances` | Puro | Catálogo declarativo dos **33 efeitos canônicos** (4 categorias: `9 + 10 + 6 + 8`) + `custom`, validação de intensidade personalizada sem teto artificial, faixas de custo PM, rótulos de intensidade, busca tolerante a diacríticos, status real de automação (`automated` / `partial` / `manual`) e mapeamento de `effectType` legado v0.1/v0.2. |

### 5. Duelos Multiplayer

| Arquivo | Símbolos Públicos | Pureza | Responsabilidade |
| :--- | :--- | :--- | :--- |
| `duel-engine.mjs` | `BID_CONFIG`, `evaluateJokenpo`, `getBidBonuses`, `calculateMomentumGain`, `getDuelMomentumStageBonus`, `resolveExchangePriority`, `createDuelSessionState`, `validateChoiceSubmission`, `resolveDuelExchange`, `resolveDuelTiebreaker`, `buildExchangeNarrativeSummary`, `validateCompetencyChange`, `buildDuelQuickGuideData` | Puro | Máquina de estados determinística de Duelos (10 Momentum): Jokenpô (`+2`), Apostas (`0/1/2`), Momentum (`0..10`, estágios contínuos `3..4 => +1`, `5..9 => +2`), Tensão (`6` padrão ou `9` experimental), desempate, resumo narrativo e dados do Guia Rápido. |
| `duel-controller.mjs` | `DUEL_QUERY_SUBMIT`, `DUEL_QUERY_CHANGE_STYLE`, `registerDuelBroadcastOpenHandler`, `markDuelBroadcastDismissed`, `checkBroadcastDuelOnReady`, `onDuelStateChange`, `notifyDuelStateListeners`, `getActiveDuelState`, `getConfiguredDuelTensionLimit`, `registerDuelSettingsAndQueries`, `computeDuelCompetencyBonus`, `canUserControlDuelSide`, `startDuelSession`, `submitDuelSecretChoice`, `submitDuelAttackStyleChange`, `recoverLostDuelSecretsIfNeeded`, `handleAuthoritativeStyleChange`, `handleAuthoritativeChoiceSubmission`, `runDuelTiebreakerAuthoritative`, `executeDecisiveStrike`, `gmAdjustDuelState`, `gmSetDuelOptions`, `gmResetRoundLocks`, `gmCancelOrCloseDuel`, `exportDuelHistoryToChat` | Adapter Foundry | Controlador autoritativo GM com escolhas secretas estritamente em memória privada (`gmSecretChoices`), fila serializada por duelo (`gmDuelQueues`), queries ponto-a-ponto v14, recuperação de travas pós-F5, broadcast da arena, Golpe Decisivo (`+2` acerto / `+4` dano) e publicação idempotente de `duel-card.hbs`. |

### 6. Chat, Rerrolagens & Hotbar

| Arquivo | Símbolos Públicos | Pureza | Responsabilidade |
| :--- | :--- | :--- | :--- |
| `chat.mjs` | `normalizeMessageMode`, `buildMessageModeOptions` \| `getCurrentMessageMode`, `getMessageModeOptions`, `createEchoesChatMessage` | Híbrido (Puro + Adapter Foundry) | Abstração única de chat Foundry v14: lê `core.messageMode`, converte chaves legadas (`publicroll`/`gmroll`/`blindroll`/`selfroll`), aplica `ChatMessage#applyMode(mode)`, usa `author: game.user.id` e remove `user` legado. |
| `chat-reroll.mjs` | `canUserGmRerollMessage`, `extractMessageVisibility`, `inspectRerollReconciliationCapability`, `buildGmRerollHistoryEntry` \| `gmRerollChatMessage`, `openGmRerollHistoryDialog`, `registerChatRerollHook` | Híbrido (Puro + Adapter Foundry) | Rerrolagem autoritativa do GM **in-place** no mesmo `ChatMessage` (mesmo `id`, preservando `whisper`/`blind`), menu de contexto `getChatMessageContextOptions`, histórico em `flags.echoes.gmRerollHistory` e guarda de reconciliação para ataques aplicados e Death Saves. |
| `hotbar.mjs` | `isEchoesEmbeddedWeaponDrop`, `buildWeaponMacroCommand` \| `createAndAssignWeaponMacro`, `executeWeaponMacro`, `registerWeaponHotbarHook` | Híbrido (Puro + Adapter Foundry) | Hook `hotbarDrop` apenas para `weapon` embutida em `Actor`; cria/reutiliza `Macro` JSON (`game.echoes.executeWeaponMacro(...)`) sem `eval` e dispara `openAttackDialog` com suporte a tokens sintéticos. |

### 7. Compêndios, Autorização de Queries, Sync de Nome & Migrações

| Arquivo | Símbolos Públicos | Pureza | Responsabilidade |
| :--- | :--- | :--- | :--- |
| `compendium-seed.mjs` | `OFFICIAL_COMPENDIUM_MANIFEST`, `findMissingCatalogEntries` \| `ensureOfficialCompendiumsPopulated` | Híbrido (Puro + Adapter Foundry) | Auto-recuperação não destrutiva e idempotente dos 3 compêndios oficiais (`echoes.arsenal`, `echoes.armors`, `echoes.gear`) a partir de `packs-src/*.json`, sem sobrescrever itens existentes/customizados. |
| `query-auth.mjs` | `resolveTrustedQueryUser`, `authorizeQuerySender` | Puro (fail-closed) | Autenticação e autorização fail-closed para todos os handlers de `CONFIG.queries`: extrai identidade exclusivamente de `queryOptions` (`user`/`sender`/`userId`/`senderId`), rejeita `senderMismatch` e exige `canExecute(trustedUser) === true`. |
| `rename-sync.mjs` | `sortLocalizedEntries`, `resolveLiveDisplayName`, `syncPrototypeTokenNameOnRename` \| `resolveLiveActorSync`, `bindDialogRenameHooks` | Híbrido (Puro + Adapter Foundry) | Ordenação alfabética `pt-BR` (`Intl.Collator`), resolução de nome vivo (Token > Actor), sincronização segura de `prototypeToken.name` e atualização ao vivo de `DialogV2` abertos via hooks `updateActor`/`updateToken` com cleanup em `close`. |
| `migrations.mjs` | `buildArmorMigrationUpdate`, `buildWeaponMigrationUpdate`, `buildV11ShotgunMigrationUpdate` *(legado)*, `buildV2WeaponMigrationUpdate`, `buildV2ManifestationMigrationUpdate`, `hasOccupiedLegacyConsequences`, `buildSequelasAttributeMigrationUpdate`, `computeInitialGiftDegreeBudget`, `buildV1ActorMigrationUpdate`, `buildV2ActorMigrationUpdate` *(alias)*, `buildV3ActorMigrationUpdate` *(alias)*, `buildNpcMigrationUpdate` *(legado)*, `buildCharacterMigrationUpdate` *(legado)*, `buildManifestationMigrationUpdate` \| `migrateWorldToV1`, `migrateWorldToV2` *(alias)*, `migrateWorldToV3` *(alias)*, `migrateWorldToV03` *(alias)*, `openLegacyHpMigrationWizard` | Híbrido (Puro + Adapter Foundry) | Migrações idempotentes e não destrutivas (`schemaVersion` até `6`, `SYSTEM_VERSION = "3.0.0"`, conversão `+4` única em `defenses` de NPCs com `flags.echoes.v3DefenseMigrated`, inicialização de `giftDegreeBudget` e `tacticalAdvantage` em PCs) para World Actors, World Items, Tokens sintéticos e compêndio `echoes.arsenal`. |

## Invariants & Rules (Hay)

- **Reservas:** dano convencional físico e mental continua aplicado a `system.hp.value`, agora exibido como Vitalidade. `normalizeLucidity` valida os valores inteiros de Lucidez e limita o saldo a `0..max`. Lucidez fica fora de dano, Guarda e flags de chat. O efeito `increaseMaxHP` é exibido como Ampliar Vitalidade e mantém ID, magnitude e custos.

- **Seleção de ataque:** `attack-modes.mjs` valida IDs, overrides e escolhas opcionais contra a arma atual, deduplica tipos e mantém propriedades intrínsecas. `rollWeaponAttack` e `rollWeaponDamageManual` validam a fórmula do modo antes de rolar. O acerto usa uma natureza e uma DEF, e o dano usa um LR. O card e o snapshot sem alvo guardam o modo selecionado, tipos e propriedades para ações posteriores. Cards com natureza removida permanecem como histórico.
- **Ataque Sobrenatural:** `gifts.mjs` projeta `supernaturalAttack.config.attackModes` na arma virtual. Antes de confirmar, o diálogo busca de novo a Manifestação e o Dom na coleção do ator e confere a instância ativa e o uso. Escolher modo não cria outra ação nem altera orçamento de PM. Afinidades, efeitos condicionais adicionais e migração de catálogo pertencem aos módulos seguintes.

### 1. Cálculos Derivados, Atributos, Skills & Rolagens
- **PV Modelo C (PCs, v2.0.1):** `baseAuto = 4 + Math.floor((fisicoBase + espiritoBase) / 3)`; `hpMax = Math.max(1, baseAuto + bonusDons + pvGmBonus + hp.modifier)`. Usa **exclusivamente** ranks base (`attributes.physical`, `attributes.spirit`); `effectiveAttribute` temporário nunca altera `hpMax`, e aumentar `hpMax` nunca cura `hp.value`.
- **PV de NPCs:** `hpMax = Math.max(0, hp.base + maxHpMods.total + hp.modifier)` (`npcHpBaseDefault = 3`; referência de figurantes: `fragile: 2`, `common: 3`, `sturdy: 4`).
- **Defesa vs. Limiar de Resistência (LR):**
  - `defenseBase = 13 + reflexes` (Física) ou `13 + spirit` (Mental) + `amplifyDefense` (`RULES.defenseBase = 13` na v3.0). **Armadura NUNCA soma à Defesa** (`calculateArmorDefenseBonus()` está `@deprecated` e retorna `0`).
  - `RF = Math.round(physicalEff × 0.6)`, `RM = Math.round(spiritEff × 0.6)` (`effectiveAttribute` só entra nos Limiares quando `cfg.appliesToThresholds === true`).
  - `lr = (overrideLr ?? (9 + resistance)) + armorThresholdBonus + strengthenThresholds`, e `debilitating = lr × 2` (sempre derivado do `lr` final).
  - Armadura não empilha múltiplos coletes (`calculateArmorThresholdBonus` / `getBestApplicableArmor` escolhem apenas o maior bônus). Fallback somente de leitura para `physicalDefenseBonus`/`mentalDefenseBonus` ocorre apenas quando os campos novos estão ausentes (nunca soma antigo + novo).
- **Atributos, Skills e Níveis de Agente (1–10+, v3.0 M4):**
  - Limites convencionais por nível (`getConventionalStatCaps`): `L1–3` (`4/4`), `L4–5` (`4/5`), `L6–10+` (`5/5`), sem clamp destrutivo para valores maiores já gravados pelo GM (`enforceStatChangePolicy`: GM salva qualquer inteiro finito `>= 0`; não-GM preserva valores existentes sem poder elevá-los acima do teto do nível).
  - Orçamentos: Atributos = `12 + floor(nível / 2)` (`12..17`), Skills = `18 + 2 × (nível − 1)` (`18..36`), extrapolando com as mesmas fórmulas para níveis extraordinários (`> 10`). Nível 1 mantém a restrição de criação de no máximo `1` Skill em `4`.
- **Rolagens `2d10` e Críticos Naturais:**
  - `evaluateNatural2d10Faces` avalia **estritamente** a soma natural dos `2d10`: soma `19–20` → Crítico Natural (sucesso automático sem dado extra na v3.0; `0 Shifts` se abaixo da CD/Defesa); soma `2–3` → Falha Crítica Natural (falha automática independente do total).
  - **Tabela de dificuldades (`RULES.difficulties`, 11 faixas):** `[8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 30]`.
  - *Nota de implementação:* `rollCharacterCheck` e `rollNpcBonusCheck` ainda têm parâmetro default `difficulty = 10` (tratado como `"custom"` em `getDifficultyMeta`).
- **Empilhamento e Manifestações (`modifiers.mjs`):**
  - Efeitos só atuam com Dom pai e Manifestação ambos `active === true`.
  - Quando `effectInstances.length > 0` ou `schemaVersion >= 2`, o caminho legado `effectType` **nunca** executa (evita duplicação).
  - `amplifyTest` sem `attributeId` nem `skillId` é ignorado (nunca vira bônus global irrestrito).
  - `resolveStackedModifiers` aplica apenas o maior positivo (salvo `gmAllowStack: true`) e a pior penalidade por categoria `effectType`.
  - `getConsequencePenalty` suporta array v1.0 `sequelas` (teto `-2`, sem acumular, `autoRecommended` por `affectedAttribute`) e mantém fallback legado v0.3 para `wounds`.
- **Alcances e Arsenal (`ranges.mjs`):** `bandsBeyond === 0` (`0`), `bandsBeyond === 1` (`-2`), `bandsBeyond >= 2` (inviável salvo `gmOverride: true`, aplicando `-4`). Todos os 15 presets de `DEFAULT_WEAPON_PRESETS` definem `lethality` própria (`3..8`), e `getWeaponPresetData(presetId)` sempre retorna `usesAttributeInDamage: false`.

### 2. Combate, Tática, Guarda Alta & Letalidade
- **Invariantes de Dano (`combat.mjs`):**
  - Dano **nunca** soma Atributo (`attributeBonus` fixo em `0`), **nunca** subtrai Armadura e **nunca** soma Surpresa (`surpriseBonus` fixo em `0`; Surpresa concede `+4` exclusivamente no acerto).
  - `shiftBonus = Math.min(shifts, effectiveLethality)`, onde `effectiveLethality = baseLethality + max(amplifyLethality)` (`RULES.defaultLethality = 5`). Cards históricos pré-v2.0 caem no cap legado via `resolveAttackCardEffectiveLethality`.
  - Tiro Engajado (`getEngagedFirearmPenalty`): apenas quando `engaged === true` (Engajamento ≠ distância `immediate`), `short: -1`, `long: -2` apenas no acerto, inferido só via `firearmSize` ou `traits` canônicas (nunca pelo nome).
  - **Ataque Inconsequente:** exige `guard.high === true`, concede `echoes.recklessAttackBonus` (padrão `+2`, `0..6`) apenas no acerto e abre a guarda (`system.guard.high = false`) **somente após** a rolagem ser executada.
  - **Ataque Adicional (`extraAttack`):** bloqueado em `reaction`, `aoo`, `duel` e `areaAttack`; sem limite de usos por cena ou turno na ficha (Decisão D2); penalidade `-2` no acerto; trava em memória `extraAttackLocks` contra duplo clique; `gmExtraAttackOverride` só vale para GM em `npc`.
- **Motor de Impacto v2.0 (`resolveDamageImpact`):**
  - Erro (`hit === false`): `0` PV; se Guarda estava Aberta (e `!ignoreGuard`), restaura para Alta.
  - `dano < LR`: Guarda Alta → `0` PV e Abre Guarda; Guarda Aberta → `1` PV garantido e restaura Guarda Alta.
  - `LR <= dano < 2 × LR`: `pvPerdidos = 1 + Math.floor((dano - LR) / 3)`; restaura Guarda se estava Aberta.
  - `dano >= 2 × LR` (Golpe Debilitante): Downed imediato (`hpAfter = 0`) por padrão; com `npc.supernaturalResilience`, perde `1 + Math.floor((dano - LR) / 3)` PV e só cai Downed se `hpAfter <= 0`.
  - Gatilhos: `disparaSequela = hit && (pvPerdidos >= 3 || golpeDebilitante || causaDowned)`; `disparaCicatriz = hit && (golpeDebilitante || causaDowned)`.
- **Card Único de Ataque e Rerrolagem 1 PD:**
  - `rollAttackCardDamageInPlace` (alias legado `rollDeferredUntargetedDamage`), `assignTargetToAttackCard` e `rerollMissedAttackWithDetermination` atualizam o **mesmo** `ChatMessage` in-place via `serializeRollsForChatUpdate` (sem segunda mensagem).
  - Query v14: `ATTACK_PD_REROLL_QUERY_KEY = "echoes.rerollAttackPd"`.
  - *Compatibilidade/Legado em `combat.mjs`:* `classifyConsequence` e `evaluateCriticalOutcome` preservam o modelo v0.3 (3 slots + mitigação 2 PD).
  - *Anomalia verificada em `combat.mjs`:* em `rollAttackCardDamageInPlace`, `damageCalc` usa `lethalityMeta.effectiveLethality`, mas `buildDamageBreakdownEntries` lê `workingCard.effectiveLethality ?? workingCard.maxShiftBonus ?? RULES.defaultLethality` em vez de `lethalityMeta`.
- **Tática (`tactics.mjs`):**
  - Engajamentos e distâncias abstratas vivem exclusivamente em `Combat` (`flags.echoes.engagements`, `flags.echoes.ranges`) — **nunca** inferidos de coordenadas de token/grid.
  - Recursos por combatente em `Combatant` (`flags.echoes.resources`) espelhados para `actor.system.combatResources`.
  - Flanco (`calculateFlankBonus`): corpo a corpo + atacante engajado com alvo → 2 aliados engajados `+1`, 3+ aliados `+2`.
  - Corrida (`Sprint`): consome Ação + Movimento, desloca `2 + mobilityBonusBands` faixas **totais** (nunca `2 + 1`). Recuo Cuidadoso consome Ação + Movimento sem provocar AoO; Recuo Descuidado consome Movimento e lista reatores elegíveis.
  - *Anomalia verificada em `tactics.mjs`:* `handleCombatTurnStart` passa `{ ...resetTurnResources(current), resetExtraAttackTurn: true }` para `updateCombatantResources`, mas `normalizeCombatResources(nextResources)` descarta `resetExtraAttackTurn`; consequentemente `if (normalized.resetExtraAttackTurn)` nunca dispara e `system.combatResources.extraAttackUsedThisTurn` não é resetado na troca de turno.

### 3. PV, LR, Consequências/Sequelas, Death Saves & Determinação
- **Aplicação de Dano/Sequelas (`consequences.mjs`):**
  - Bloqueio obrigatório se `actor.system.migration.needsHpMigration === true` (abre `openLegacyHpMigrationWizard` para o GM).
  - Idempotência por `attackId`/`guard.lastEventId`/`message.flags.echoes.consequenceApplied` + lock `applyDamageLocks`.
  - Sem mitigação de dano por PD na v1.0+ (`RULES.determinationMitigateEnabled = false`).
  - Ataque errado com Guarda Aberta restaura Guarda in-place no card de ataque **sem** gerar card `consequenceResult` secundário; delega ao GM via `GUARD_RESTORE_QUERY_KEY = "echoes.applyAttackGuardRestore"` quando o jogador não pode editar alvo/mensagem.
  - Em dano que dispara Sequela (`pvLost >= 3`, Debilitante ou Downed), abre janela única pós-aplicação (`openPostDamageSequelaPrompt`) que não atrasa nem desfaz o dano.
  - Salva `flags.echoes.appliedEffectSnapshot.before` no card de ataque para auditoria/reconciliação.
  - *Compatibilidade/Legado:* `mitigateSeverityByOneStep`, `applyConsequencePlan` e `buildRecoverSlotUpdate` mantêm o algoritmo v0.3 de agravamento nos 3 slots compartilhados; cards `consequenceResult` ainda gravam `flags.echoes.rulesVersion = "1.0"`.
- **Death Saves & Medicina (`death-saves.mjs`):**
  - `1d20` puro (sem modificadores): `1` → `+2` falhas; `2..10` → `+1` falha; `11..19` → `+1` sucesso; `20` → `+2` sucessos. Clamp em `3`: `3` falhas = morto, `3` sucessos = estabilizado.
  - `runInteractiveDeathSave` (alias `rollDeathSaveToChat`) publica o card **direto** no chat em estado pendente (`registered: false`), com ações in-place "Registrar Resultado" e "Rerrolar (2 PD)" (`RULES.determinationDeathSaveRerollCost = 2`, máx. 1x por card, somente PC) e suporte multiplayer via `DEATH_SAVE_CARD_QUERY_KEY = "echoes.deathSaveCardAction"`.
  - Medicina para estabilizar: `2d10 + Intelecto + Medicina` (ou bônus pronto NPC; `-2` sem kit) contra `RULES.medicineStabilizeDifficulty = 18` (D1); falha não adiciona marca de falha.
- **Determinação (`determination.mjs`):**
  - `spendDeterminationPoints` / `grantDeterminationPoints` validam custo positivo e teto `RULES.determinationMax = 3`.
  - Rerrolagem de teste `2d10` (`rerollCheckWithDetermination`): custa `1 PD`, máx. 1x por card (marca `flags.echoes.pdRerolled = true` antes de debitar PD), bloqueia cards legados `2d6` sem consumir PD (D2), publica novo card com `checkCard` compatível com `Rerrolar (GM)`, e usa `CHECK_PD_REROLL_QUERY_KEY = "echoes.rerollCheckPd"` quando o dono do PC não é autor do card.

### 4. Dons, Manifestações & Catálogo de Efeitos
- **Catálogo (`effects-catalog.mjs`):** **33 efeitos canônicos** em 4 categorias (`amplificationResistance: 9`, `offensiveControl: 10`, `mobilityTransformation: 6`, `perceptionCreationManipulation: 8`) + `custom`. *(Comentário de cabeçalho ainda cita "30 Efeitos Canônicos", mas o catálogo tem 33.)*
- **Aliases legados normalizados:** `offensivePotential` e `potencialOfensivo` → `amplifyLethality`; `mapLegacyEffectTypeToInstances` converte `effectType` v0.1/v0.2 preservando dados em `custom` quando não há equivalência direta.
- **Calculadora de PM Sugerido (`gifts.mjs` — `calculateSuggestedPMCost`):**
  - Estritamente consultiva (nunca bloqueia nem sobrescreve `pmCost`).
  - **Regra anti-dupla cobrança:** `increaseMaxHP` (`2/5/9` PM) e `extraAttack` (`3/6/9` PM) já embutem passividade/frequência (`effectIncludesActivationCost === true`); se todos os efeitos ativos da Manifestação têm custo de ativação incluso, `Ativação` soma `+0`.
  - Piso mínimo `1 PM` quando há ao menos 1 efeito habilitado (`0 PM` sem efeitos).
- **Acionamento (`triggerManifestationUse`):** exige Dom pai + Manifestação ativos, checa Reação/usos por cena; se contiver `supernaturalAttack`, constrói arma virtual (`usesAttributeInDamage: false`, `category: "supernatural"`) e delega para `openAttackDialog`; efeitos passivos nunca consomem ação.

### 5. Duelos Multiplayer
- **Engine Pura (`duel-engine.mjs`):**
  - Jokenpô: `aggressive > technical > defensive > aggressive` (`+2`).
  - Apostas: `0` (`+0T/+0Init/+0Roll`), `1` (`+1T/+1Init/+2Roll`), `2` (`+2T/+2Init/+4Roll`).
  - Momentum `0..10` (`RULES.duelMomentumMax = 10`): margem `1..2` → `+1`, `3..4` → `+2`, `5+` → `+3`; empate → `+1` para quem tem Prioridade. Bônus progressivo contínuo avaliado **antes** da Troca: `3..4` → `+1`, `5..9` → `+2` (substitui, nunca acumula `+3`). *(Comentário do cabeçalho ainda cita "Momentum 0..5", mas o código usa `10`.)*
  - Tensão: `+1` natural/Troca + `tensionDelta` da aposta; limite snapshot `6` (padrão) ou `9` (experimental via `echoes.duelTensionLimit`). Vitória por `10` Momentum é verificada **antes** de Exposição por Tensão.
  - Prioridade dá `+1` **apenas** na 1ª Troca; nas demais decide desempates. `1,1` natural perde automaticamente a Troca (salvo duplo `1,1`).
- **Controlador Autoritativo (`duel-controller.mjs`):**
  - Settings world-scoped registradas: `echoes.duelTensionLimit` e `echoes.activeDuelState` (`config: false`).
  - **Sigilo estrito:** `activeDuelState` **jamais** armazena `stance` ou `bid` pendentes (somente `lockedA`/`lockedB`); escolhas ficam apenas na `Map` privada `gmSecretChoices` no cliente do GM.
  - Queries ponto-a-ponto v14: `DUEL_QUERY_SUBMIT = "echoes.duelSubmitChoice"` e `DUEL_QUERY_CHANGE_STYLE = "echoes.duelChangeAttackStyle"`.
  - Mutações no GM passam por `enqueueDuelMutation` (fila serializada por `duelId`), com `gmResolvingLocks`, `gmResetVersionByDuel`, recuperação automática de travas órfãs após F5 (`recoverLostDuelSecretsIfNeeded`) e idempotência de chat (`gmPostedExchangeIds` + varredura em `game.messages`).
  - Golpe Decisivo Letal abre `openAttackDialog` com `+2` acerto (`duelDecisiveAttackBonus`) e `+4` dano (`duelDecisiveDamageBonus`).

### 6. Chat, Rerrolagens & Hotbar
- **Chat v14 (`chat.mjs`):** ponto único para criar `ChatMessage` com `foundry.documents.ChatMessage`, `author: game.user.id`, `game.settings.get("core", "messageMode")` e `ChatMessage#applyMode(activeMode)`. Zero APIs removidas da v12/v13.
- **Rerrolagem GM In-Place (`chat-reroll.mjs`):**
  - Elegível somente para GM e `cardType` em `{"check", "npcCheck", "attack", "damageManual", "deathSave", "initiative"}` com `rolls.length > 0`.
  - Atualiza o **mesmo** `ChatMessage` (mesmo `id`, preserva `whisper`/`blind`) com lock `activeRerollLocks` e trilha auditável `flags.echoes.gmRerollHistory`.
  - Rerrolar ataque antes de aplicar invalida dano pendente (`damageState = "notRolled"`); rerrolar ataque já aplicado exige confirmação, não estorna/reaplica automaticamente e marca `manualReconciliationNeeded = true`. Rerrolar Death Save pelo GM custa `0 PD` e suporta modo `replace` usando `deathSaveBeforeSnapshot`.
- **Hotbar (`hotbar.mjs`):** `registerWeaponHotbarHook` retorna `false` sincronamente no hook `hotbarDrop` **apenas** quando `isEchoesEmbeddedWeaponDrop(data, resolved)` é verdadeiro; comando gerado via `JSON.stringify` (`game.echoes.executeWeaponMacro(...)`), zero `eval`.

### 7. Compêndios, Autorização de Queries, Sync de Nome & Migrações
- **Compêndios (`compendium-seed.mjs`):** verifica `echoes.arsenal`, `echoes.armors`, `echoes.gear` somente como GM; popula se vazio (ou com `{ fillMissing: true }`), gravando `flags.echoes.catalogId`, desbloqueando e restaurando `pack.locked` em `finally`.
- **Autorização de Queries (`query-auth.mjs`):** fail-closed; nunca confia em `payload.userId`/`payload.senderUserId` isoladamente — exige `queryOptions` resolvendo para `User` real, igualdade com qualquer ID declarado no payload e `canExecute(trustedUser) === true`.
- **Sync de Nome (`rename-sync.mjs`):** prioridade de exibição `token.name > actor.name > fallback`; `syncPrototypeTokenNameOnRename` só atualiza `prototypeToken.name` para Actors do mundo (não tokens) quando não há alteração explícita de `prototypeToken.name`; `bindDialogRenameHooks` limpa `updateActor`/`updateToken` no evento `close`.
- **Migrações (`migrations.mjs`):**
  - `migrateWorldToV3` (aliases `migrateWorldToV1`/`migrateWorldToV2`/`migrateWorldToV03`) executa somente como GM quando `systemMigrationVersion !== "3.0.0"` (ou `{ force: true }`); percorre compêndio `echoes.arsenal`, `game.actors` (+ itens embutidos), `game.items` e tokens sintéticos (`!tokenDoc.actorLink`) em `game.scenes`, aplicando `+4` uma única vez em `defenses` de NPCs (`flags.echoes.v3DefenseMigrated`), `giftDegreeBudget` pela soma de Graus existentes e `tacticalAdvantage: 0` em PCs.
  - Preserva itens homebrew/personalizados, nunca faz clamp de stats excepcionais, recalcula PV Modelo C de PCs sem curar PV perdidos (apenas clampa se `hp.value > novoMax`), e grava backup de consequências legadas em `flags.echoes.legacyConsequenceBackup` + `migration.needsHpMigration = true`.
  - *Legado/Anomalias verificadas em `migrations.mjs`:* `buildV11ShotgunMigrationUpdate`, `buildNpcMigrationUpdate` e `buildCharacterMigrationUpdate` são helpers legados não chamados por `migrateWorldToV1` (cobertos apenas em testes); além disso, `buildV11ShotgunMigrationUpdate` referencia `DEFAULT_WEAPON_PRESETS.shotgun.flatDamageBonus` (hoje `2` na v2.0), gerando no-op numérico sobre `flatBonus === 2`.

## Dependencies & System Boundaries

- **Consumidores (Inbound):**
  - [`../EGM.md`](../EGM.md): `module/main.mjs` (hooks `init`/`ready`, API `game.echoes`, registro de settings, queries e hooks), `module/config.mjs` (`EFFECT_CATEGORIES`, `EFFECT_CATALOG`).
  - [`../data/EGM.md`](../data/EGM.md): `actor-character.mjs` (`calculateCharacterDerived`), `actor-npc.mjs` (`calculateNpcDerived`), `item-gift.mjs` (`calculateGiftPmMax`), `item-manifestation.mjs` (`EFFECT_INSTANCE_TYPES`).
  - [`../documents/EGM.md`](../documents/EGM.md): `echoes-actor.mjs` (`calculateMaxPV`, `enforceStatChangePolicy`, `syncPrototypeTokenNameOnRename`).
  - [`../sheets/EGM.md`](../sheets/EGM.md): `character-sheet.mjs`, `npc-sheet.mjs`, `item-sheet.mjs`.
  - [`../ui/EGM.md`](../ui/EGM.md): `dialogs.mjs`, `tactical-panel.mjs`, `duel-app.mjs`, `effect-picker.mjs`.
- **Dependências (Outbound):**
  - Constantes e config locais: `../constants.mjs`, `../config.mjs` ([`../EGM.md`](../EGM.md)).
  - UI sob demanda: `gifts.mjs` e `hotbar.mjs` importam estaticamente `openAttackDialog` de `../ui/dialogs.mjs`; `tactics.mjs` e `duel-controller.mjs` usam import dinâmico `await import("../ui/dialogs.mjs")` para evitar ciclos.
  - Templates Handlebars ([`../../templates/chat/EGM.md`](../../templates/chat/EGM.md) e [`../../templates/dialogs/EGM.md`](../../templates/dialogs/EGM.md)): `roll-card.hbs`, `attack-card.hbs`, `damage-card.hbs`, `consequence-card.hbs`, `death-save-card.hbs`, `determination-card.hbs`, `manifestation-card.hbs`, `tactical-card.hbs`, `duel-card.hbs`, `apply-consequence.hbs`, `sequela-prompt.hbs`, `death-save-panel.hbs`.
  - Catálogos JSON ([`../../packs-src/EGM.md`](../../packs-src/EGM.md)): `packs-src/arsenal.json`, `packs-src/armors.json`, `packs-src/gear.json` (via `fetch` em `compendium-seed.mjs` e `migrations.mjs`).
  - Localização ([`../../lang/EGM.md`](../../lang/EGM.md)): chaves `ECHOES.*` consumidas via `game.i18n.localize`/`format`.
  - APIs Foundry VTT v14: `foundry.dice.Roll`, `foundry.documents.ChatMessage`, `foundry.documents.Actor`, `foundry.documents.Item`, `foundry.documents.Macro`, `foundry.applications.api.DialogV2`, `foundry.applications.handlebars.renderTemplate`, `foundry.utils`, `CONFIG.queries`, `CONFIG.ChatMessage.modes`, `Hooks`, `fromUuid`/`fromUuidSync`.
- **Fronteiras de Segurança/Permissão:**
  - **7 `CONFIG.queries` ponto-a-ponto** (todas validadas por `authorizeQuerySender` em `query-auth.mjs` + `game.user?.isGM`):
    1. `echoes.rerollAttackPd` (`combat.mjs`) — GM ou `OWNER` do atacante.
    2. `echoes.applyAttackGuardRestore` (`consequences.mjs`) — GM, `OWNER` do alvo ou autor do card.
    3. `echoes.deathSaveCardAction` (`death-saves.mjs`) — GM ou `OWNER` do ator.
    4. `echoes.rerollCheckPd` (`determination.mjs`) — GM ou `OWNER` do PC.
    5. `echoes.tacticalAnalysis` (`tactical-analysis.mjs`) — GM ou `OWNER` do analista.
    6. `echoes.duelSubmitChoice` (`duel-controller.mjs`) — GM ou controlador autorizado do lado (`canUserControlDuelSide`).
    7. `echoes.duelChangeAttackStyle` (`duel-controller.mjs`) — GM ou controlador autorizado do lado.
  - Privacidade: stats de NPC secreto só são revelados em cards se `game.user.isGM || targetActor.testUserPermission(game.user, "OBSERVER")`; `gmRerollHistory` é estritamente GM; escolhas secretas de duelo nunca saem da memória privada do GM antes da revelação.
  - Segurança de código: zero `eval()`/`Function()`; catálogo de efeitos em whitelist estática; macros da hotbar serializadas com `JSON.stringify`.

## Side Effects & Persistence

- **Documentos `Actor` / `Item`:** mutações exclusivamente via `document.update(...)` ou `Actor.updateDocuments(...)` / `Item.implementation.createDocuments(...)` (PV, `system.guard`, `system.sequelas`, `system.downed`, `system.deathSaves`, `system.determination.value`, `system.combatResources`, `system.criticalInjuriesPending`, `system.migration`, `flags.echoes.legacyConsequenceBackup`).
- **Documentos `Combat` / `Combatant`:** flags `combat.setFlag("echoes", "engagements" | "ranges")` e `combatant.setFlag("echoes", "resources")`.
- **Documentos `ChatMessage`:** criação via `createEchoesChatMessage` e atualizações in-place (`message.update({ content, rolls, "flags.echoes" })`) com `flags.echoes` (`cardType`, `attackCard`, `checkCard`, `appliedEffectSnapshot`, `gmRerollHistory`, `pdUsed`, `pdRerolled`, `consequenceApplied`, `registered`, `deathSaveBeforeSnapshot`).
- **World Settings (`game.settings`):** escrita de `echoes.activeDuelState`, `echoes.systemMigrationVersion`, `echoes.maxShiftDamageBonus` (migração v1.1); leitura de `core.messageMode`, `echoes.naturalCritBonusDice`, `echoes.recklessAttackBonus`, `echoes.duelTensionLimit`.
- **Compêndios & Hotbar:** `pack.configure({ locked })` + `createDocuments` em `compendium-seed.mjs`/`migrations.mjs`; `Macro.implementation.create`/`update` + `game.user.assignHotbarMacro` em `hotbar.mjs`.
- **Estado em memória (Locks/Filas):** `extraAttackLocks`, `deferredDamageLocks`, `attackPdRerollLocks` (`combat.mjs`), `applyDamageLocks` (`consequences.mjs`), `deathSaveCardLocks` (`death-saves.mjs`), `checkPdRerollLocks` (`determination.mjs`), `activeRerollLocks` (`chat-reroll.mjs`), `gmSecretChoices`/`gmResolvingLocks`/`gmDuelQueues`/`gmResetVersionByDuel`/`gmPostedExchangeIds` (`duel-controller.mjs`).
- **Hooks registrados por serviços:** `getChatMessageContextOptions` (`chat-reroll.mjs`), `hotbarDrop` (`hotbar.mjs`), `updateActor`/`updateToken` temporários por diálogo (`rename-sync.mjs`).

## Verification & Tests

- **Comandos de verificação (`package.json`):**
  - Testes unitários (Vitest, fora do Foundry): `npm run test:unit` (ou `npm test`)
  - Validação estática v14: `npm run validate` ([`../../tests/EGM.md`](../../tests/EGM.md))
  - E2E Playwright contra Foundry VTT v14: `npm run test:e2e:check` e `npm run test:e2e`
  - Suíte completa: `npm run test:all`
- **Mapeamento para suítes unitárias ([`../../tests/unit/EGM.md`](../../tests/unit/EGM.md)):**
  - Domínio 1 (Cálculos/Rolagens/Mods/Alcance): `defenses-thresholds-initiative.test.mjs`, `rolls-and-difficulties.test.mjs`, `attribute-radar-chart.test.mjs`, `phase-h2-levels-and-pd.test.mjs`, `v11-balance-update.test.mjs`, `v201-pv-model-c-pm-calc-ux-fixes.test.mjs`, `data-normalization-v14.test.mjs`.
  - Domínio 2 (Combate/Tática): `combat-weapons-damage.test.mjs`, `v20-damage-lr-lethality-arsenal.test.mjs`, `v1-g2-guard-reckless-and-crits.test.mjs`, `stage1-extra-attack.test.mjs`, `stage2-unified-attack-damage-card.test.mjs`, `stage4-surprise-attack-bonus.test.mjs`, `attack-pd-reroll.test.mjs`, `phase-f-tactics-initiative.test.mjs`, `combat-duel-ux-improvements.test.mjs`.
  - Domínio 3 (PV/LR/Sequelas/Death Saves/PD): `phase-d-consequences-pd-deathsaves.test.mjs`, `v1-g1-hp-thresholds-sequelas-migration.test.mjs`, `stage3-sequelas-scars.test.mjs`, `stage67-ui-gifts-downed.test.mjs`, `phase-h2-levels-and-pd.test.mjs`.
  - Domínio 4 (Dons/Catálogo): `phase-e-gifts-manifestations.test.mjs`, `effects-catalog-and-migrations.test.mjs`, `v201-pv-model-c-pm-calc-ux-fixes.test.mjs`.
  - Domínio 5 (Duelos): `phase-g-duel-engine.test.mjs`, `phase-h3-duel-ux-history.test.mjs`, `v1-g4-duel-10-momentum-tension.test.mjs`.
  - Domínio 6 (Chat/Reroll/Hotbar): `v1-g3-chat-reroll-deferred-hotbar.test.mjs`, `stage25-gm-reroll-inplace.test.mjs`, `phase-a-stabilization-regressions.test.mjs`.
  - Domínio 7 (Compêndios/Queries/Rename/Migrações): `stage5-compendiums-integrity.test.mjs`, `phase-h1-compendiums-sorting-chat-rename.test.mjs`, `effects-catalog-and-migrations.test.mjs`, `v1-g1-hp-thresholds-sequelas-migration.test.mjs`.
- **Mapeamento E2E ([`../../tests/e2e/EGM.md`](../../tests/e2e/EGM.md)):** `02-inventory-rolls-and-combat.spec.mjs`, `04-player-limited-permissions.spec.mjs`, `05`–`16`, `18`–`21` cobrem integralmente o ciclo em instância Foundry v14 (incluindo multiplayer GM+Jogador, queries `CONFIG.queries`, rerrolagens in-place, Duelos 10 Momentum, PV Modelo C e migrações).
