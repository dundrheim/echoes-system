# `templates` — EGM Architectural Index

> **Peanuts (Visão Geral):** Camada de apresentação declarativa Handlebars do sistema `echoes` (`v3.0.0`, Foundry VTT `v14.371`), reunindo **34 templates `.hbs`** em 4 subdiretórios por domínio (`actor/`, `item/`, `dialogs/`, `chat/`). Alimenta `ActorSheetV2`, `ItemSheetV2`, `ApplicationV2`, `DialogV2` e `ChatMessage`, sem jQuery, sem `<script>` inline e 100% localizado em `pt-BR`.

## Subdirectory Index (Navigation Map)

| Subdiretório | Contrato | Responsabilidade | Domínios Prioritários |
|---|---|---|---|
| `./actor/` | [actor/EGM.md](./actor/EGM.md) · [actor/parts/EGM.md](./actor/parts/EGM.md) | 9 templates de `ActorSheetV2`: `npc.hbs` (`EchoesNpcSheet.PARTS.sheet`), 6 `PARTS` de `EchoesCharacterSheet` (cabeçalho + 4 abas) e 2 parciais `{{> ...}}` (`consequences.hbs`, `determination.hbs`). | Fichas PC/NPC, PV unificados + Guarda + Sequelas, LR/Debilitante, Dons/Manifestações, Inventário |
| `./item/` | [item/EGM.md](./item/EGM.md) | 5 templates 1:1 com `documentTypes.Item` (`weapon.hbs`, `armor.hbs`, `gear.hbs`, `gift.hbs`, `manifestation.hbs`), cada um montado em `PARTS.body` das subclasses de `EchoesItemSheet` (`ItemSheetV2`). | Arsenal (Letalidade/Porte), Armaduras (Limiares), Dons (PM), Manifestações (6 Dimensões + Calculadora PM) |
| `./dialogs/` | [dialogs/EGM.md](./dialogs/EGM.md) | 11 templates auxiliares: 2 `ApplicationV2` (`tactical-panel.hbs`, `duel-arena.hbs`), 8 `DialogV2` ativos (`roll-test.hbs`, `attack.hbs`, `tactical-analysis.hbs`, `effect-picker.hbs`, `apply-consequence.hbs`, `sequela-prompt.hbs`, `duel-guide.hbs`) e 1 painel API-only (`death-save-panel.hbs`). | Testes `2d10`, Ataque contextual, Análise Tática, Seletor de 33 Efeitos, Sequela pós-dano, Painel Tático, Arena de Duelos |
| `./chat/` | [chat/EGM.md](./chat/EGM.md) | 10 templates `.echoes-chat-card` para `ChatMessage`: 9 renderizados ativamente pelos serviços de domínio (com ciclos in-place) e 1 legado inativo (`gm-reroll-card.hbs`). | Cards de teste, ataque/dano, consequência, Death Save in-place, PD, Manifestações, Tática, Duelos |

## Local Files Contract

- Não há arquivos `.hbs` na raiz de `templates/`; todos os 33 templates residem nos 4 subdiretórios (`9 + 5 + 9 + 10`).
- **Integração central em `module/main.mjs` ([module/EGM.md](../module/EGM.md)):**
  - **Preload (`PARTIAL_TEMPLATES`, `module/main.mjs:131-151`):** pré-carrega **19 templates** no hook `init` via `await foundry.applications.handlebars.loadTemplates(PARTIAL_TEMPLATES)`; os outros **14 templates** são carregados por `HandlebarsApplicationMixin` (`PARTS`) ou sob demanda via `foundry.applications.handlebars.renderTemplate`.
  - **Helpers Handlebars customizados (`module/main.mjs:276-281`):** registra apenas 2 helpers puros — `echoesSigned` (`num >= 0 ? "+N" : "-N"`) e `echoesEq` (`a === b`); todos os demais são nativos do Foundry (`localize`, `checked`, `concat`).
  - **Interações de chat (`renderChatMessageHTML`, `module/main.mjs:437-746`):** vincula em DOM nativo (`HTMLElement`) todos os botões de cards (`applyAttackConsequence`, `configureAttackConsequence`, `rerollWithPD`, `rerollAttackWithPD`, `rollDeferredDamage`, `assignAttackTarget`, `registerDeathSave`, `rerollDeathSavePd`) e injeta `openGmRerollHistory` exclusivamente para o GM.

### Inventário de Preload (`PARTIAL_TEMPLATES` vs. 33 templates)

| Grupo | Total `.hbs` | Em `PARTIAL_TEMPLATES` | Fora de `PARTIAL_TEMPLATES` | Observação Verificada |
|---|---|---|---|---|
| `actor/` + `actor/parts/` | 9 | 2 (`consequences.hbs`, `determination.hbs`) | 7 (`npc.hbs`, `character-*.hbs`) | Os 2 parciais `{{> ...}}` são obrigatórios; os 7 `PARTS` são carregados por `ActorSheetV2`. |
| `item/` | 5 | 0 | 5 (`weapon`, `armor`, `gear`, `gift`, `manifestation`) | Todos carregados via `PARTS.body` das subclasses de `ItemSheetV2`. |
| `dialogs/` | 11 | 9 (`roll-test`, `attack`, `attack-mode`, `tactical-analysis`, `effect-picker`, `apply-consequence`, `death-save-panel`, `tactical-panel`, `duel-arena`) | 2 (`sequela-prompt.hbs`, `duel-guide.hbs`) | `sequela-prompt.hbs` e `duel-guide.hbs` são ativos sob demanda; `death-save-panel.hbs` é API-only; `tactical-panel`/`duel-arena` são `PARTS.body` de `ApplicationV2`. |
| `chat/` | 10 | 10 (todos) | 0 | 9 ativos + 1 legado nunca renderizado (`gm-reroll-card.hbs`, linha 150). |

## Cross-Cutting Invariants & Boundaries

- **4 modalidades de renderização Handlebars v14:**
  - **`PARTS` (`ActorSheetV2` / `ItemSheetV2` / `ApplicationV2`):** `npc.hbs`, `character-*.hbs`, `item/*.hbs`, `tactical-panel.hbs`, `duel-arena.hbs`; interatividade via `DEFAULT_OPTIONS.actions` (`data-action`) e listeners nativos em `async _onRender`.
  - **Parciais `{{> ...}}`:** exclusivamente `consequences.hbs` e `determination.hbs` — obrigatoriamente registrados em `PARTIAL_TEMPLATES`.
  - **`DialogV2`:** `roll-test.hbs`, `attack.hbs`, `effect-picker.hbs`, `apply-consequence.hbs`, `sequela-prompt.hbs`, `duel-guide.hbs`, `death-save-panel.hbs`; sem `data-action` interno nem rodapé (botões ficam em `DialogV2.wait({ buttons })`, reatividade via `data-*` no callback `render`).
  - **`ChatMessage`:** 9 templates ativos em `chat/` renderizados via `renderTemplate` + `createEchoesChatMessage` (`CONFIG.ChatMessage.modes`, `core.messageMode`, `ChatMessage#applyMode`, `author: game.user.id`), com ciclos in-place (`attack-card.hbs`, `death-save-card.hbs`, `roll-card.hbs`) e ações centralizadas em `renderChatMessageHTML`.
- **Desalinhamentos e resíduos conhecidos (Wave 1 + Wave 2):**
  - **`templates/chat/gm-reroll-card.hbs` (legado não usado):** mantido em `PARTIAL_TEMPLATES` (`module/main.mjs:150`), porém substituído pela atualização in-place em `module/services/chat-reroll.mjs`.
  - **`templates/dialogs/death-save-panel.hbs` (API-only):** mantido em `PARTIAL_TEMPLATES` (`module/main.mjs:138`), porém desconectado das fichas desde v2.0.1 (`openDeathSave` chama `rollDeathSaveToChat` direto no chat); acessível apenas via `game.echoes.openDeathSavePanel(actor)`.
  - **`templates/dialogs/sequela-prompt.hbs` e `templates/dialogs/duel-guide.hbs`:** ativos em runtime via `renderTemplate`, porém ausentes de `PARTIAL_TEMPLATES` (sem erro por não serem `{{> ...}}`, mas assimétricos em relação aos demais `dialogs/`).
  - **Diálogos fora de `templates/`:** diálogos simples (`openManualDamageDialog`, `openDeterminationDialog`, `openMedicineStabilizeDialog`, `openResolveCriticalInjuryDialog`, `openLegacyHpMigrationWizard`, `openGmRerollHistoryDialog` e diálogo de `gmRerollChatMessage`) constroem HTML inline em JS.
- **Isolamento de `FormData` e fronteiras de segurança:**
  - Inputs inline de entidades embutidas (`data-embedded-item-id`, `data-sequela-id`, `data-effect-instance-id`) omitem `name` para não colidir com `submitOnChange` do documento pai.
  - Guardas de visibilidade (`isLimited`, `isEditable`, `isGM`, `canRevealTargetStats`, `revealDetails`, `lockedA`/`lockedB`) protegem Defesa/LR/PV de NPCs secretos e o segredo de posturas/apostas em Duelos; ações sem permissão de `update` delegam às queries autoritativas do GM em `module/main.mjs`.
  - Prefixo CSS `.echoes-...` ([styles/EGM.md](../styles/EGM.md)) e localização integral via `lang/pt-BR.json` ([lang/EGM.md](../lang/EGM.md)).

## Verification Pipeline

- **Validação estática:** `python3 tests/validate-phase-a.py` ([tests/EGM.md](../tests/EGM.md)) percorre todos os 33 `.hbs` verificando balanceamento `#if`/`#each`/`#unless`, pré-carregamento em `module/main.mjs` de todo `{{> ...}}`, 100% das chaves `ECHOES.*`/`TYPES.*`, 4 abas PC e campos obrigatórios de Dom.
- **Testes unitários:** [tests/unit/EGM.md](../tests/unit/EGM.md) (`stage67-ui-gifts-downed.test.mjs`, `v201-pv-model-c-pm-calc-ux-fixes.test.mjs`) validam contratos estruturais de `character-gifts.hbs`, `consequences.hbs`, `gift.hbs`, `manifestation.hbs`, `death-save-panel.hbs` e `consequence-card.hbs`.
- **Regressão E2E (Playwright):** [tests/e2e/EGM.md](../tests/e2e/EGM.md) valida os contratos `data-testid` em `actor/`, `item/`, `dialogs/` e `chat/` cobrindo fichas PC/NPC, rolagens, combate in-place, Death Save via chat, Painel Tático e Arena de Duelos.
