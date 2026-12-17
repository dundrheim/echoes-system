# `module/ui` — EGM Contract

> **Peanuts (Resumo):** Agrupa as interfaces interativas avulsas do sistema Echoes (`v2.0.1`) sobre `DialogV2` e `ApplicationV2` + `HandlebarsApplicationMixin` (Foundry VTT v14): diálogos de rolagem/ataque/dano manual (`dialogs.mjs`), seletor pesquisável da biblioteca de 33 Efeitos (`effect-picker.mjs`), Painel Tático de combate (`tactical-panel.mjs`) e Arena de Duelos multiplayer (`duel-app.mjs`). Toda lógica de regras e autoridade de rede permanece delegada a `module/services/`.

## Public Interface & Exports

| Arquivo | Símbolos Públicos | Responsabilidade |
|---|---|---|
| `module/ui/dialogs.mjs` | `openCharacterCheckDialog(actor, opts)`, `openNpcCheckDialog(actor, opts)`, `openAttackDialog(actor, weapon, opts)`, `openManualDamageDialog(actor, weapon)`, `openTacticalAnalysisDialog(actor, opts)` | Modais `DialogV2.wait` de teste `2d10` (PC/NPC, com checkbox opcional de Vantagem Tática), ataque com arma (prévia ao vivo, alcance, engajamento, flanco, surpresa, ataque imprudente, ataque adicional, Vantagem Tática opcional para PCs, limiares do alvo), Análise Tática (`1 PD`, beneficiário aliado/próprio, VT excluída) e dano manual. |
| `module/ui/effect-picker.mjs` | `openEffectPickerDialog(manifestationItem)` | Modal `DialogV2.wait` (`.echoes-effect-picker-dialog`) responsivo ao viewport para seleção múltipla dos 43 efeitos de `EFFECT_CATALOG` (incluindo badge de legado em depreciados) + aplicação personalizada, com busca sem acentos via `requestAnimationFrame` e filtros por categoria. |
| `module/ui/tactical-panel.mjs` | `EchoesTacticalPanel` (`ApplicationV2`, `#echoes-tactical-panel`, `780×620`), `openTacticalPanel()`, `refreshTacticalPanelIfOpen()` | Singleton de controle tático do combate ativo (economia A/M/R, iniciativa, engajamentos, flanco `+1`/`+2`, 5 faixas de alcance, Corrida, Recuo Cuidadoso/Descuidado, Ataque de Oportunidade e encerramento de cena GM para limpar Vantagem Tática). |
| `module/ui/duel-lab-app.mjs` | `EchoesDuelLabApp`, `openDuelArena`, `refreshDuelLab` | Roteia a ficha e game.echoes pela flag. Preparação, confronto e resultado separados. Rascunho local por lado e revisão, visão filtrada e atalho clássico. |
| `module/ui/duel-app.mjs` | `EchoesDuelApp` (`ApplicationV2`, `#echoes-duel-app`, `1020×720`), `openDuelArena()`, `refreshDuelArenaIfOpen()` | Singleton da Arena de Duelos (10 Momentum) com painéis espelhados A/B, rascunho secreto local (`#draft`), popups de troca (`sessionStorage`), troca de estilo de ataque, guia rápido (`duel-guide.hbs`) e controles GM. |

### Inventário de `PARTS` e `data-action`

- **`EchoesTacticalPanel`** (`PARTS.body`: `templates/dialogs/tactical-panel.hbs`, scrollable `.echoes-tactical-scroll`):
  - `actions` (12): `toggleCombatantResource`, `resetCombatantResources`, `rollCombatantInitiative`, `toggleEngagement`, `removeEngagement`, `setRangeLabel`, `doSprint`, `doCarefulDisengage`, `doCarelessDisengage`, `doOpportunityAttack`, `clearAllEngagements`, `clearSceneTacticalAdvantages`.
- **`EchoesDuelApp`** (`PARTS.body`: `templates/dialogs/duel-arena.hbs`, scrollable `.echoes-duel-scroll`):
  - `actions` (17): `startDuel`, `selectStance`, `selectBid`, `confirmChoice`, `changeAttackStyle`, `openDuelGuide`, `runTiebreaker`, `decisiveNonLethal`, `decisiveLethal`, `gmResetLocks`, `gmAdjustPoints`, `gmToggleShowToAll`, `gmTogglePublishChat`, `gmCancelDuel`, `gmNewDuel`, `exportHistory`, `dismissExchangePopup`.
- **Modais `DialogV2.wait` (`dialogs.mjs` / `effect-picker.mjs`):**
  - `openCharacterCheckDialog` (`roll-test.hbs`, `width: 460`) e `openNpcCheckDialog` (`roll-test.hbs`, `width: 420`): botões `roll`, `cancel`.
  - `openAttackDialog` (`attack.hbs`, `width: 490`): botões `attack`, `cancel`.
  - `openManualDamageDialog` (HTML inline, `width: 400`): botões `roll`, `cancel`.
  - `openEffectPickerDialog` (`effect-picker.hbs`, `360..760 × 380..640` responsivo): botões `confirm`, `cancel`.

## Invariants & Rules (Hay)

- `health.mjs` projeta o perfil defensivo (incluindo Proteções/Imunidades/Vulnerabilidades projetadas de Manifestações via `collectManifestationDefensiveAffinities` e `hasUnbreakableGuard`) e as Sequelas fora de `LIMITED`. Sublimiares simulam uma tag por natureza com o cálculo de combate. O mapa usa lateralidade do ator e a lista permite o mesmo filtro. O GM edita proteções naturais existentes e Guarda Inquebrável no perfil original.
- A aba Proteções de Agentes e NPCs editáveis inclui fontes inativas e oferece controle para equipamento, Manifestação passiva elegível e Proteção manual conforme posse e autorização. O GM pode suspender uma Proteção de Manifestação ativa sem alterar o acionamento da fonte. A troca de armadura física pede confirmação e grava os itens afetados em lote.
- Os diálogos de teste e ataque aplicam Aflito e Sequelas pertinentes na prévia. A seleção contextual usa o mesmo cálculo da execução da rolagem.

- A prévia do diálogo de ataque consulta o LR contextual com a escolha do modo, respeitando a permissão de leitura do alvo. A janela de aplicação verifica novamente afinidades e bloqueios de saúde na confirmação.

- `configureLucidity` abre um `DialogV2` apenas para GM em ficha editável e fora de `LIMITED`. O formulário envia saldo e máximo em uma atualização do mesmo documento.

- **Modo de ataque:** armas e projeções configuradas usam `attack-mode.hbs` quando há uma escolha de modo ou de tipos/propriedades opcionais. O formulário só envia IDs. A prévia de ataque usa o perfil selecionado, e a confirmação valida a seleção contra a fonte atual.

- **Foundry VTT v14 nativo:** Todos os modais usam `foundry.applications.api.DialogV2.wait` e `foundry.applications.handlebars.renderTemplate`; os painéis estendem `HandlebarsApplicationMixin(ApplicationV2)` como singletons (`activeTacticalPanelInstance`, `activeDuelAppInstance`). Todas as rolagens propagam `messageMode: getCurrentMessageMode()` (`core.messageMode`).
- **Sincronização ao vivo de renomeação (H1.4):** `dialogs.mjs` registra `bindDialogRenameHooks` para atualizar título da janela e opções de alvo preservando campos preenchidos. `duel-app.mjs` e `tactical-panel.mjs` usam `resolveLiveDisplayName`.
- **Prévias ao vivo e invariantes em `openAttackDialog`:**
  - Pré-preenche `engaged`, `flankBonus` e `targetRange` a partir de `resolveCombatTacticalContextForAttack` ao abrir e ao trocar `targetKey`.
  - Marcar `extraAttack` desmarca `surprise` automaticamente (impede acumular `+4` de surpresa em Ataque Adicional).
  - Prévia de limiares do alvo (`LR` / `Debilitante`) só é exibida se `game.user.isGM || tgt.testUserPermission(game.user, "OBSERVER")`.
- **Sigilo de escolhas e popups em `EchoesDuelApp`:**
  - `#draft = { A: { stance, bid }, B: { stance, bid } }` permanece somente em memória local até `confirmChoice` invocar `submitDuelSecretChoice`; nunca exibe a escolha secreta do adversário antes da revelação.
  - Espectadores (`!isGM && !canControlA && !canControlB`) entram em modo somente leitura (`isSpectator: true`, `canExecuteDecisive: false`).
  - `changeAttackStyle` exige `status === "waiting"`, lado destravado, autorização e ator não-NPC.
  - Popups de troca usam `seenExchangePopupsMem` + `sessionStorage` (`echoes.duel.seenPopups.v1`, cap de 60 IDs) com timer de auto-fechamento em `6500ms`.
- **Performance em `effect-picker.mjs`:** Pré-indexa grupos/cards DOM uma única vez no `render`, filtra via `requestAnimationFrame` + `normalizeSearchText`, delega checkboxes em um único listener e chama `ev.stopPropagation()` em `wheel` (`{ passive: true }`) no `.echoes-effect-picker-scroll` para evitar zoom do canvas.
- **Inconsistências observadas (`v2.0.1`):**
  - `openManualDamageDialog` lê `fd.get("surprise") === "on"`, mas seu HTML inline não contém campo `name="surprise"` (sempre `false`).
  - Em `tactical-panel.mjs`, `engagementRows` e `rangeEntries` usam `a.name`/`b.name` em vez de `resolveLiveDisplayName`; em `duel-app.mjs`, `#onGmAdjustPoints` exibe `state.actorAName`/`actorBName` sem resolução live.
  - `duel-guide.hbs` é renderizado sob demanda em `duel-app.mjs` sem estar pré-carregado em `PARTIAL_TEMPLATES` (`module/main.mjs`).

## Dependencies & System Boundaries

- **Consumidores (Inbound):**
  - [`../EGM.md`](../EGM.md) (`module/main.mjs`): expõe `openTacticalPanel` e `openDuelArena` em `game.echoes`, injeta botão no Combat Tracker (`renderCombatTracker`), conecta broadcast de duelo (`registerDuelBroadcastOpenHandler`) e dispara `refreshTacticalPanelIfOpen` / `refreshDuelArenaIfOpen` nos hooks de Combat, Actor e Token.
  - [`../sheets/EGM.md`](../sheets/EGM.md): `character-sheet.mjs`, `npc-sheet.mjs` e `item-sheet.mjs` invocam `dialogs.mjs`, `openEffectPickerDialog`, `openTacticalPanel` e `openDuelArena`.
  - [`../services/EGM.md`](../services/EGM.md): `gifts.mjs`, `hotbar.mjs`, `tactics.mjs` e `duel-controller.mjs` invocam `openAttackDialog`.
- **Dependências (Outbound):**
  - [`../services/EGM.md`](../services/EGM.md): `modifiers.mjs`, `rolls.mjs`, `ranges.mjs`, `combat.mjs`, `chat.mjs`, `tactics.mjs`, `rename-sync.mjs`, `effects-catalog.mjs`, `duel-engine.mjs`, `duel-controller.mjs`.
  - Templates: [`../../templates/dialogs/EGM.md`](../../templates/dialogs/EGM.md) (`roll-test.hbs`, `attack.hbs`, `effect-picker.hbs`, `tactical-panel.hbs`, `duel-arena.hbs`, `duel-guide.hbs`).
  - Estilos & i18n: [`../../styles/EGM.md`](../../styles/EGM.md) e [`../../lang/EGM.md`](../../lang/EGM.md).
- **Fronteiras de Segurança/Permissão:**
  - `EchoesTacticalPanel`: `toggleCombatantResource` aceita GM ou `combatant.actor?.isOwner`; `resetCombatantResources`, `toggleEngagement`, `removeEngagement`, `clearAllEngagements` e `setRangeLabel` exigem `game.user.isGM`.
  - `EchoesDuelApp`: `startDuel`, `gmAdjustPoints`, `gmToggleShowToAll`, `gmTogglePublishChat` exigem `game.user.isGM`; demais ações delegam checagem autoritativa ao `duel-controller.mjs`.
  - HTML inline (`openManualDamageDialog`, `#onGmAdjustPoints`, `#onChangeAttackStyle`) escapa strings via `foundry.utils.escapeHTML`.

## Side Effects & Persistence

- **`dialogs.mjs`:** Delega rolagens e transições mentais aos serviços. A configuração de Lucidez grava a reserva no documento por ação explícita do GM.
- **`effect-picker.mjs`:** Concatena instâncias criadas por `createEffectInstance` e grava em `manifestationItem.update({ "system.effectInstances": next })`.
- **`tactical-panel.mjs`:** Grava `combat.setFlag("echoes", "engagements", [])` (`clearAllEngagements`), chama `combat.rollInitiative([combatantId])` e delega demais mutações a `tactics.mjs`.
- **`duel-app.mjs`:** Assina `onDuelStateChange` em `_onFirstRender` e remove assinatura em `_onClose`; não-GM ao fechar arena com `showToAll` grava `markDuelBroadcastDismissed(state.id)`; grava popups vistos em `sessionStorage`.

## Verification & Tests

- **Validador estático:** [`../../tests/EGM.md`](../../tests/EGM.md) (`tests/validate-phase-a.py`) valida `DialogV2` e `getCurrentMessageMode` em `module/ui/dialogs.mjs`.
- **Testes unitários:** [`../../tests/unit/EGM.md`](../../tests/unit/EGM.md) (`v201-pv-model-c-pm-calc-ux-fixes.test.mjs`) verifica contratos de `module/ui/duel-app.mjs`.
- **E2E Playwright no Foundry v14:** [`../../tests/e2e/EGM.md`](../../tests/e2e/EGM.md) cobre os 4 módulos em `02-inventory-rolls-and-combat.spec.mjs`, `05-v03-gm-stats-consequences-gifts.spec.mjs`, `08-phase-f-tactics-combat-tracker.spec.mjs`, `09-phase-g-duel-multiplayer.spec.mjs`, `12-phase-h3-duel-spectator-popups-chat.spec.mjs`, `14-v1-g2-guard-reckless-crits.spec.mjs`, `16-v1-g4-duel-10-momentum-multiplayer.spec.mjs`, `18-v1-ajustes-etapas-1-a-7.spec.mjs`, `19-v11-balance-update.spec.mjs`, `20-v20-lr-lethality-arsenal-multiplayer.spec.mjs` e `21-v201-pv-model-c-pm-calc-chat-ux.spec.mjs`.
