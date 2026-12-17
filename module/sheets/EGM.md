# `module/sheets` — EGM Contract

> **Peanuts (Resumo):** Implementa as 7 folhas nativas de documento do sistema Echoes (`v2.0.1`) sobre `HandlebarsApplicationMixin` + `ActorSheetV2` / `ItemSheetV2` do Foundry VTT v14: ficha de Personagem Jogador com exatamente 4 abas (`EchoesCharacterSheet`), ficha compacta de NPC/Monstro (`EchoesNpcSheet`) e base polimórfica de Itens (`EchoesItemSheet`) especializada nos 5 tipos (`weapon`, `armor`, `gear`, `gift`, `manifestation`). Toda mutação persiste via APIs de documento do Foundry (`update`, `createEmbeddedDocuments`, `updateEmbeddedDocuments`, `deleteEmbeddedDocuments`).

## Public Interface & Exports

| Arquivo | Símbolos Públicos | Responsabilidade |
|---|---|---|
| `module/sheets/character-sheet.mjs` | `EchoesCharacterSheet` (`ActorSheetV2`, `960×760`, `.echoes-sheet.echoes-character-sheet`) | Ficha PC com cabeçalho permanente v3.1 (perfis Físico/Mental, pílulas de LR, Vitalidade/Lucidez segmentadas, Passivas horizontais, popover Tática, Guarda/Inquebrável, Status e Death Save) + 5 abas (`bio`, `stats`, `gifts`, `inventory`, `protections`), radar pentagonal efêmero, gestão de Sequelas na Bio, Proteções/Afinidades, Dons/Manifestações, drag-and-drop de Itens e políticas GM vs não-GM em `_prepareSubmitData`. |
| `module/sheets/npc-sheet.mjs` | `EchoesNpcSheet` (`ActorSheetV2`, `720×780`, `.echoes-sheet.echoes-npc-sheet`) | Ficha v3.1 de NPC/Bestiário (`extra`/`relevant`/`boss`) em 5 abas (`main`, `gifts`, `protections`, `inventory`, `description`), cabeçalho herói com config GM, microbarras segmentadas 3px VIT/LUC (padrão `3/3`), 4 cards DEF/LR + pílulas LR compactas, painel operacional 2×3 (Guarda Inquebrável por clique direito GM), Sequelas compactas, ataques/capacidades/traços/Teste Geral editável/Testes Notáveis com edição inline, aba Dons com Biblioteca de Manifestações, proteções/afinidades GM, inventário sem Dons e Cicatrizes na Descrição. |
| `module/sheets/item-sheet.mjs` | `EchoesItemSheet` (`ItemSheetV2`, `600×560`, `.echoes-sheet.echoes-item-sheet`), `EchoesWeaponSheet`, `EchoesArmorSheet`, `EchoesGearSheet`, `EchoesGiftSheet` (`640×660`), `EchoesManifestationSheet` (`680×620`, `.echoes-manifestation-sheet`) | Folhas dos 5 tipos de Item (`PARTS.body`), 6 `data-action`, editor inline de `effectInstances`, calculadora de PM sugerido (`calculateSuggestedPMCost`) e normalização de `traits`/`tags`/`coverage`/nullables em `_prepareSubmitData`. |

### Inventário de `PARTS` e `data-action`

- **`EchoesCharacterSheet`:**
  - `PARTS`: `header` (`character-header.hbs`), `tabs` (`character-tabs.hbs`), `bio` (`character-bio.hbs`), `stats` (`character-stats.hbs`), `gifts` (`character-gifts.hbs`), `inventory` (`character-inventory.hbs`), `protections` (`character-protections.hbs`).
  - `actions` ativos (43): `tab`, `editImage`, `rollInitiative`, `quickTest`, `openTactical`, `openDuel`, `openTacticalAnalysis`, `stepTacticalAdvantage`, `clearTacticalAdvantage`, `rollAttribute`, `rollSkill`, `stepStat`, `stepLevel`, `stepGiftDegreeBudget`, `setDetermination`, `openDetermination`, `toggleResource`, `setHp`, `stepHp`, `recoverAllHp`, `toggleGuard`, `addSequela`, `recoverSequela`, `deleteSequela`, `openMigrationWizard`, `openDeathSave`, `setActorStatus`, `toggleDowned`, `resolveCriticalInjury`, `toggleGiftExpand`, `toggleManifestationExpand`, `openEffectPicker`, `removeEffectInstance`, `useManifestation`, `resetManifestationUses`, `resetExtraAttackScene`, `resetExtraAttackTurn`, `createItem`, `openCompendiumPack`, `editItem`, `duplicateItem`, `deleteItem`, `stepItemQty`, `toggleItemActive`, `attackWeapon`, `rollDamage`.
  - `actions` legados sem uso em templates (4): `toggleConsequence`, `clearConsequenceDescription`, `recoverConsequence`, `recoverAllConsequences`.
- **`EchoesNpcSheet`:**
  - `PARTS`: `sheet` (`templates/actor/npc.hbs`, scrollable `.echoes-npc-body`).
  - `actions` ativos (22): `editImage`, `rollInitiative`, `rollBonusCheck`, `toggleResource`, `setHp`, `stepHp`, `recoverAllHp`, `toggleGuard`, `addSequela`, `recoverSequela`, `deleteSequela`, `openMigrationWizard`, `openDeathSave`, `resolveCriticalInjury`, `addBonusCheck`, `removeBonusCheck`, `createItem`, `editItem`, `duplicateItem`, `deleteItem`, `attackWeapon`, `rollDamage`.
  - `actions` legados sem uso em templates (4): `toggleConsequence`, `clearConsequenceDescription`, `recoverConsequence`, `recoverAllConsequences`.
- **`EchoesItemSheet` (e 5 subclasses):**
  - `PARTS.body`: `weapon.hbs`, `armor.hbs`, `gear.hbs`, `gift.hbs`, `manifestation.hbs` (todos scrollable `.echoes-item-body`).
  - `actions` (6): `editImage`, `attackWeapon`, `rollDamage`, `openEffectPicker`, `removeEffectInstance`, `applySuggestedPm`.

## Invariants & Rules (Hay)

- As duas fichas preparam a Lucidez apenas para visualização fora de `LIMITED`. O controle `configureLucidity` usa a mesma ação para PC e NPC e mantém a referência ao documento da ficha, inclusive para ator sintético.
- As duas fichas compartilham Proteções e Saúde e os controles de desgaste de LUC e encerramento de condições pelo GM. O painel ocupa a aba Estatísticas do PC e a seção completa do NPC. A edição de região e texto usa a coleção original de Sequelas.

- **Armas:** as fichas de PC e NPC criam armas em branco para classificação. A ficha do item permite classificar tipos e propriedades intrínsecas no modo padrão. Perfis com múltiplos modos vêm dos dados da fonte e são selecionados no diálogo de ataque.

- **API Foundry VTT v14 estrita:** Todas as folhas estendem `HandlebarsApplicationMixin(ActorSheetV2)` ou `HandlebarsApplicationMixin(ItemSheetV2)` com `form: { submitOnChange: true, closeOnSubmit: false }`, DOM nativo em `_onRender(context, options)`, `DEFAULT_OPTIONS.actions` e `foundry.applications.apps.FilePicker.implementation`. Zero jQuery, `ActorSheet` V1 ou `FormApplication`.
- **5 abas no PC (`EchoesCharacterSheet.TABS.primary`, v3.1):** Ordem fixa `bio` → `stats` → `gifts` → `inventory` → `protections`. Em permissão `LIMITED` (`this.document.limited`), `_configureRenderParts` restringe a `{ header, tabs, bio }` e força `this.tabGroups.primary = "bio"`.
- `toggleProtection` atende Agentes e NPCs. Cada armadura é projetada na aba Proteções a partir do item e a alternância usa o mesmo estado de equipamento do Inventário. Os controles de Lucidez expõem Ativar Virtude ao GM.
- Os editores de arma e armadura usam pílulas agrupadas por afinidades comuns e exóticas. A carga da arma acompanha a CAP efetiva e tem edição direta pelo GM.
- **Política de estatísticas, nível e PV (PC):**
  - `_prepareSubmitData` e `#onStepStat` aplicam `enforceStatChangePolicy`: GM edita livremente (incluindo valores extraordinários `> 5`); não-GM respeita teto convencional do nível (`4/4` em L1–3, `4/5` em L4–5, `5/5` em L6–10+) e orçamento do Modo Criação sem derrubar valores maiores já gravados pelo GM.
  - Nível (`system.level`, `stepLevel`): exclusivo do GM (`>= 1`, sem teto artificial); não-GM visualiza apenas badge somente leitura e é bloqueado em `#onStepLevel`, `_prepareSubmitData` e `EchoesActor._preUpdate`. Alterar nível nunca modifica atributos, skills, PV, PD, Guarda, Sequelas ou Dons já adquiridos.
  - PV Base (`system.hp.base`): editável somente pelo GM em `_prepareSubmitData` (removido do payload de não-GM). Clique direito (`contextmenu`) em `[data-action="stepHp"]` por GM ajusta `system.pvGmBonus` (PC) ou `system.hp.base` (NPC) com piso `RULES.hpMinMax` (`1`), nunca curando (`hp.value` só sofre clamp descendente se exceder o novo máximo).
- **Ordenação localizada de Skills:** `EchoesCharacterSheet` e `EchoesItemSheet` ordenam `skillList`/`skillOptions` alfabeticamente em pt-BR via `sortLocalizedEntries`, mantendo os 15 IDs canônicos intactos.
- **Dons e Manifestações:** Estados de expansão (`#expandedGifts` e `#expandedManifestations`) são efêmeros e independentes por instância, preservados em re-renderizações comuns da ficha. Duplicar um `gift` (`duplicateItem`) clona também suas `manifestation` vinculadas reatribuindo `system.giftId` ao novo Dom. Excluir um `gift` com manifestações vinculadas abre `DialogV2.wait` com `deleteAll`, `unlink` (`system.giftId = ""`) ou `cancel`.
- **Normalização em `_prepareSubmitData`:**
  - `EchoesItemSheet`: converte `traitsText`/`tagsText` (CSV) em arrays, coleta checkboxes `input[name="coverageChoice"]:checked` em `system.coverage` (`armor`), normaliza `attackBonus` de armas para inteiro (`""`/`null` → `0`), sincroniza e normaliza Ativação/Duração de Manifestações (aliases consolidados), mantém recálculo reativo imediato da Calculadora de PM em `_onRender` (`#refreshPmCalculatorFromDom`) sem sobrescrever `pmCost`, valida entradas numéricas de intensidade personalizada (`config.bonus`), e normaliza `""` → `null` em `damageType`, `firearmSize`, `usesPerScene`, `usesRemaining` e nas 6 chaves de `system.dimensions`.
  - `EchoesNpcSheet`: converte `system.bonusChecks` de objeto indexado (`FormData`) em array `{ id, label, bonus }`.
- **Compatibilidade legada & inconsistências conhecidas (`v2.0.1`):**
  - Ambas as folhas de Actor mantêm `context.consequenceSlots`, `#focusConsequenceSlot` e os 4 actions legados de `wounds.*` (sem botões nos templates atuais).
  - Em `npc-sheet.mjs`, `#onSetHp`, `#onStepHp` e `#onRecoverAllHp` usam `RULES.hpBaseDefault` como último fallback de `max` (enquanto `_prepareContext` usa `RULES.npcHpBaseDefault`).

## Dependencies & System Boundaries

- **Consumidores (Inbound):**
  - [`../EGM.md`](../EGM.md) (`module/main.mjs`): registra as 7 folhas no hook `init` via `foundry.applications.apps.DocumentSheetConfig.registerSheet` com `makeDefault: true`.
- **Dependências (Outbound):**
  - [`../data/EGM.md`](../data/EGM.md) e [`../documents/EGM.md`](../documents/EGM.md): schemas `TypeDataModel` (`system.*`, `system.derived`) e subclasses `EchoesActor`/`EchoesItem`.
  - [`../services/EGM.md`](../services/EGM.md): `calculations.mjs`, `rolls.mjs`, `combat.mjs`, `effects-catalog.mjs`, `consequences.mjs`, `migrations.mjs`, `death-saves.mjs`, `determination.mjs`, `gifts.mjs`, `rename-sync.mjs`.
  - [`../ui/EGM.md`](../ui/EGM.md): `dialogs.mjs` (`openCharacterCheckDialog`, `openNpcCheckDialog`, `openAttackDialog`, `openManualDamageDialog`), `effect-picker.mjs` (`openEffectPickerDialog`), `tactical-panel.mjs` (`openTacticalPanel`), `duel-lab-app.mjs` (`openDuelArena` escolhe a Arena pela flag de mundo).
  - Templates: [`../../templates/actor/parts/EGM.md`](../../templates/actor/parts/EGM.md), [`../../templates/actor/EGM.md`](../../templates/actor/EGM.md), [`../../templates/item/EGM.md`](../../templates/item/EGM.md).
  - Estilos & i18n: [`../../styles/EGM.md`](../../styles/EGM.md) e [`../../lang/EGM.md`](../../lang/EGM.md).
- **Fronteiras de Segurança/Permissão:**
  - Todo handler mutável exige `this.isEditable` (ou `item.canUserModify(game.user, "update")` nos inputs inline `[data-embedded-item-id]`).
  - Restritos a GM: `openMigrationWizard`, `resolveCriticalInjury`, edição de `system.hp.base`, clique direito em `stepHp` e stats/níveis extraordinários.
  - Ações de rolagem e painéis bloqueiam quando `this.document.limited === true`.
  - Escaping via `foundry.utils.escapeHTML` nos conteúdos de `DialogV2.confirm`.

## Side Effects & Persistence

- **Persistência no Documento:** `document.update(...)` via `submitOnChange` e via actions (`setDetermination`, `toggleResource`, `setHp`, `stepHp`, `recoverAllHp`, `toggleGuard`, `addSequela`, `recoverSequela`, `deleteSequela`, `stepStat`, `stepLevel`, `applySuggestedPm`, `removeEffectInstance`, `addBonusCheck`, `removeBonusCheck`).
- **Inputs inline fora do `FormData` do Actor:** Listeners `change` (com `event.stopPropagation()`) em `[data-embedded-item-id][data-embedded-field]` (PC), `[data-sequela-id][data-sequela-field]` (PC/NPC) e `[data-effect-instance-id][data-effect-field]` (`EchoesItemSheet` para `manifestation`). Ao mudar `config.intensity !== "custom"`, sincroniza `config.bonus = RULES.intensityBonuses[value]`.
- **Drag-and-Drop de Itens:** `.draggable[data-item-id]` exporta `item.toDragData()`. O root (`dataset.echoesDropBound = "1"`, captura) importa drops `type === "Item"` de Compêndios/Mundo/outro Actor, bloqueia auto-drop (`sourceItem.parent?.uuid === this.document.uuid`), remove `_id` e grava `flags.echoes.{compendiumSource, sourcePack}` quando originado de Compêndio.
- **Estado efêmero não persistido:** `#expandedGifts` (`Set<string>`), `#focusConsequenceSlot` e geometria `attributeRadar` (`buildAttributeRadarData`).

## Verification & Tests

- **Validador estático:** [`../../tests/EGM.md`](../../tests/EGM.md) (`tests/validate-phase-a.py`) valida as 4 abas de `character-sheet.mjs`, uso de `ActorSheetV2`/`ItemSheetV2`/`FilePicker.implementation` e ausência de APIs legadas.
- **E2E Playwright no Foundry v14:** [`../../tests/e2e/EGM.md`](../../tests/e2e/EGM.md) cobre as 3 folhas em `01-system-and-sheets.spec.mjs`, `02-inventory-rolls-and-combat.spec.mjs`, `03-visual-regression.spec.mjs`, `04-player-limited-permissions.spec.mjs`, `05-v03-gm-stats-consequences-gifts.spec.mjs`, `06-phase-d-consequences-pd-deathsaves.spec.mjs`, `07-phase-e-gifts-complete.spec.mjs`, `10-phase-h1-compendiums-sorting-chat-rename.spec.mjs`, `11-phase-h2-levels-and-deathsave-2pd.spec.mjs`, `13-v1-g1-hp-sequelas-migration-and-gift-hp.spec.mjs`, `18-v1-ajustes-etapas-1-a-7.spec.mjs`, `19-v11-balance-update.spec.mjs`, `20-v20-lr-lethality-arsenal-multiplayer.spec.mjs` e `21-v201-pv-model-c-pm-calc-chat-ux.spec.mjs`.
