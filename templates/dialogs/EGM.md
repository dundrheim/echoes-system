# `templates/dialogs` — EGM Contract

> **Peanuts (Resumo):** Templates Handlebars v14 para janelas auxiliares e diálogos. As arenas clássica e experimental têm templates independentes.

## Public Interface & Exports

| Arquivo | Consumidor / Namespace | Responsabilidade |
|---|---|---|
| `roll-test.hbs` | `openCharacterCheckDialog` e `openNpcCheckDialog` (`module/ui/dialogs.mjs`) | **Ativo (DialogV2):** seleção de Atributo/Skill (PC) e modo contra observador em Furtividade ou resumo de bônus pronto (NPC), Dificuldade (`custom` revela `data-custom-difficulty-wrap`), bônus circunstancial, Manifestações ativas, penalidade de Sequelas e prévia ao vivo (`data-roll-preview`, `data-roll-total-mod`). |
| `attack.hbs` | `openAttackDialog` (`module/ui/dialogs.mjs`) | **Ativo (DialogV2):** resumo da arma, pílulas de dano (`attackDamageTag`), seletor de alvo (`targetKey`), prévia contextual de LR (`data-target-thresholds-preview`), distância/alerta de alcance (`data-range-warning`, `gmRangeOverride`), flanco (melee), flags `recklessAttack`, `extraAttack` (+ `gmExtraAttackOverride`), `engaged`, `surprise`, `armorApplicable`, `defenseOverride` (GM) e prévias `data-attack-preview`/`data-damage-preview`. |
| `effect-picker.hbs` | `openEffectPickerDialog` (`module/ui/effect-picker.mjs`) | **Ativo (DialogV2):** busca tolerante a acentos (`data-effect-search`), filtros por categoria (`data-category-filter`), seleção múltipla dos 33 efeitos canônicos (`name="effectTypes"`) e bloco opcional de efeito manual (`name="addCustom"`, `data-custom-effect-fields`). |
| `apply-consequence.hbs` | `openApplyConsequenceDialog` (`module/services/consequences.mjs`) | **Ativo (DialogV2):** aberto pelo botão engrenagem (`configureAttackConsequence`) do card de ataque; exibe alerta de drift (`stateDriftMessage`), faixa de dano (`severity`), `pvLossOverride` (GM), flag `lethal`, descrição/atributo afetado de Sequela e prévia dinâmica `data-consequence-preview`. |
| `sequela-prompt.hbs` | `openPostDamageSequelaPrompt` (`module/services/consequences.mjs`) | **Ativo (DialogV2 — NÃO pré-carregado em `PARTIAL_TEMPLATES`):** janela compacta pós-aplicação de dano Severo/Debilitante/Downed para registrar opcionalmente descrição e `affectedAttribute` de uma Sequela sem atrasar o dano. |
| `tactical-panel.hbs` | `EchoesTacticalPanel.PARTS.body` (`module/ui/tactical-panel.mjs`) | **Ativo (`ApplicationV2`):** Painel Tático & Iniciativa com lista de combatentes, recursos A/M/R (`toggleCombatantResource`, `resetCombatantResources`), mobilidade/flanco, ações `doSprint`, `doCarefulDisengage`, `doCarelessDisengage`, `rollCombatantInitiative`, engajamento explícito (`toggleEngagement`, `removeEngagement`, `clearAllEngagements`), AoO (`doOpportunityAttack`) e faixas abstratas (`setRangeLabel`). |
| `duel-lab-arena.hbs` | `EchoesDuelLabApp.PARTS.body` | Três telas com retratos e escolhas locais. Reutiliza os parciais de Momentum e troca do chat. |
| `duel-arena.hbs` | `EchoesDuelApp.PARTS.body` (`module/ui/duel-app.mjs`) | **Ativo (`ApplicationV2`):** Arena de Duelos com setup GM (`startDuel`), topbar de controles (`openDuelGuide`, `exportHistory`, `gmToggleShowToAll`, `gmTogglePublishChat`, `gmResetLocks`, `gmAdjustPoints`, `gmCancelDuel`, `gmNewDuel`), popup de troca (`dismissExchangePopup`), painéis espelhados A vs B (`selectStance`, `selectBid`, `confirmChoice`, `changeAttackStyle`), banners de desempate (`runTiebreaker`) e Golpe Decisivo (`decisiveNonLethal`, `decisiveLethal`) e histórico narrativo. |
| `duel-guide.hbs` | `EchoesDuelApp.#onOpenDuelGuide` (`module/ui/duel-app.mjs`) | **Ativo (DialogV2 — NÃO pré-carregado em `PARTIAL_TEMPLATES`):** guia rápido somente-leitura das regras de Posturas, Apostas, Momentum e Tensão parametrizado por `guide.*`. |
| `death-save-panel.hbs` | `openDeathSavePanel` (`module/services/death-saves.mjs`, exposto em `game.echoes.openDeathSavePanel`) | **Secundário / API-only (legado de UI):** painel modal de Death Saves (pips 3S/3F, status Downed/Stabilized/Dead e pendências de Ferimento Permanente). Não é mais aberto pelas fichas desde v2.0.1 (o botão `openDeathSave` das fichas chama `rollDeathSaveToChat` direto no chat); mantido para compatibilidade programática/GM e testes de Fase D. |

## Invariants & Rules (Hay)

- `roll-test.hbs` e `attack.hbs` podem incluir a seleção de Sequela contextual. O serviço de rolagem combina essa seleção com as condições e associações do ator.

- `attack-mode.hbs` é pré-carregado e usado no ataque e no dano manual. Apresenta um modo por vez, com tipos e propriedades intrínsecas em texto e opções permitidas em caixas de seleção. `attack.hbs` mostra o resumo do modo escolhido.

- **Classificação ativo vs. secundário:** os templates possuem consumidor em `module/` e `death-save-panel.hbs` é alcançável somente via API `game.echoes.openDeathSavePanel(actor)` (testes E2E `11-phase-h2` e `21-v201` afirmam explicitamente que o botão da ficha **não** abre `[data-testid="death-save-panel"]`).
- **Preload parcial em `module/main.mjs`:** os diálogos de ataque e de seleção de modo constam em `PARTIAL_TEMPLATES`; `sequela-prompt.hbs` e `duel-guide.hbs` são carregados sob demanda via `foundry.applications.handlebars.renderTemplate` (não causam erro porque não são incluídos como `{{> partial}}`).
- **Separação DialogV2 vs. ApplicationV2:**
  - Templates de `DialogV2` (`roll-test.hbs`, `attack.hbs`, `attack-mode.hbs`, `effect-picker.hbs`, `apply-consequence.hbs`, `sequela-prompt.hbs`, `duel-guide.hbs`, `death-save-panel.hbs`) **não** possuem `data-action` internos nem botões de rodapé — os botões são declarados em `DialogV2.wait({ buttons })`, e a reatividade usa `data-*` hooks manipulados no callback `render`.
  - Templates de `ApplicationV2` (`tactical-panel.hbs`, `duel-arena.hbs`) usam `data-action` mapeados em `DEFAULT_OPTIONS.actions` e contêineres roláveis (`.echoes-tactical-scroll`, `.echoes-duel-scroll`).
- **Segredo de escolhas em Duelos:** `duel-arena.hbs` nunca renderiza a postura/aposta do oponente antes da revelação simultânea; exibe apenas `lockedA`/`lockedB` (`ECHOES.PhaseG.choiceLockedSecret`) ou `awaitingOpponentSecret`.
- **Contratos de seletores DOM ao vivo:** `dialogs.mjs`, `effect-picker.mjs` e `consequences.mjs` dependem exatamente dos atributos `data-roll-preview`, `data-roll-total-mod`, `data-custom-difficulty-wrap`, `data-manifestations-list`, `data-target-thresholds-preview`, `data-target-thresholds-text`, `data-range-warning`, `data-range-warning-text`, `data-attack-preview`, `data-damage-preview`, `data-effect-search`, `data-effect-visible-total`, `data-effect-selected-count`, `data-category-filter`, `data-effect-category`, `data-effect-card`, `data-custom-effect-fields` e `data-consequence-preview`.
- **Diálogos sem arquivo `.hbs`:** alguns diálogos auxiliares (`openManualDamageDialog`, `openDeterminationDialog`, `openMedicineStabilizeDialog`, `openResolveCriticalInjuryDialog`, `openLegacyHpMigrationWizard`, `openGmRerollHistoryDialog` e o diálogo de `gmRerollChatMessage`) constroem HTML inline em JS em vez de residir neste diretório.
- **Helpers Handlebars:** `localize`, `checked`, `concat` (nativos), `echoesSigned` (`roll-test.hbs`) e `echoesEq` (`duel-arena.hbs`).

## Dependencies & System Boundaries

- **Consumidores (Inbound):** [templates/EGM.md](../EGM.md), [module/ui/EGM.md](../../module/ui/EGM.md) (`dialogs.mjs`, `effect-picker.mjs`, `tactical-panel.mjs`, `duel-app.mjs`), [module/services/EGM.md](../../module/services/EGM.md) (`consequences.mjs`, `death-saves.mjs`), [module/EGM.md](../../module/EGM.md) (`PARTIAL_TEMPLATES` e `game.echoes`).
- **Dependências (Outbound):** [lang/EGM.md](../../lang/EGM.md) (`ECHOES.Rolls.*`, `ECHOES.Combat.*`, `ECHOES.Effects.*`, `ECHOES.PhaseD.*`, `ECHOES.PhaseF.*`, `ECHOES.PhaseG.*`, `ECHOES.PhaseH.*`, `ECHOES.V1.*`, `ECHOES.V2.*`), [styles/EGM.md](../../styles/EGM.md) (`base.css`, `duel.css`).
- **Fronteiras de Segurança/Permissão:**
  - `attack.hbs`: `gmRangeOverride`, `gmExtraAttackOverride` (`isNpcMonsterGm`) e `defenseOverride` são renderizados apenas sob `{{#if isGM}}`.
  - `apply-consequence.hbs`: `severity` e `pvLossOverride` recebem `disabled` quando `{{#unless isGM}}`.
  - `tactical-panel.hbs`: controles por combatente verificam `c.canControl` (`isGM || actor.isOwner`); gestão de engajamentos (`toggleEngagement`, `removeEngagement`, `clearAllEngagements`), `resetCombatantResources` e seção de faixas abstratas exigem `{{#if isGM}}`.
  - `duel-arena.hbs`: setup, `gm*` actions e `runTiebreaker` exigem `{{#if isGM}}`; modo espectador (`isSpectator`) bloqueia `canPickA`/`canPickB`, `changeAttackStyle` e `exportHistory`; `decisiveNonLethal`/`decisiveLethal` exigem `canExecuteDecisive`.

## Side Effects & Persistence

- Templates não executam mutações diretamente; submetem `FormData` aos callbacks `DialogV2.wait` ou disparam `DEFAULT_OPTIONS.actions` em `ApplicationV2`:
  - `roll-test.hbs` / `attack.hbs`: criam `ChatMessage` (e consomem Guarda/Ataque Adicional quando selecionados).
  - `effect-picker.hbs`: anexa novas instâncias em `item.update({ "system.effectInstances": ... })`.
  - `apply-consequence.hbs` / `sequela-prompt.hbs`: atualizam `actor.system.hp`, `guard`, `sequelas`, `downed`, `criticalInjuriesPending` e flags da `ChatMessage` de ataque.
  - `tactical-panel.hbs`: grava flags em `Combat`/`Combatant` (recursos, engajamentos, faixas) e publica `tactical-card.hbs`.
  - `duel-arena.hbs`: mantém rascunho de postura/aposta em memória local (`#draft`), envia escolhas autoritativas ao GM via queries v14 e persiste estado do duelo em World Setting + `duel-card.hbs`.

## Verification & Tests

- [tests/EGM.md](../../tests/EGM.md) (`tests/validate-phase-a.py`): valida balanceamento Handlebars, chaves `ECHOES.*` e presença obrigatória de `roll-test.hbs` e `attack.hbs`.
- [tests/unit/EGM.md](../../tests/unit/EGM.md): `stage67-ui-gifts-downed.test.mjs` verifica a marcação de `death-save-panel.hbs`.
- [tests/e2e/EGM.md](../../tests/e2e/EGM.md): fluxos Playwright cobrem `roll-test-dialog`, `attack-dialog`, `effect-picker-dialog`, `apply-consequence-dialog`, `post-damage-sequela-dialog`, `tactical-panel-body`, `duel-arena-body`, `duel-guide-dialog` e `death-save-panel` (via API em `06-phase-d`, e sua ausência via ficha em `11-phase-h2`/`21-v201`).
