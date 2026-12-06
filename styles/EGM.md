# `styles` — EGM Contract

> **Peanuts (Resumo):** Define a identidade visual obrigatória MI13/C.O.P.S. (preto `#0b0c0f`, grafite `#14161b`/`#1c1f26`, vermelho-sangue `#b51f30`/`#e03849`) em 7 folhas CSS nativas carregadas em ordem determinística por `system.json`. 100% dos seletores usam prefixo/escopo `.echoes-*` sem vazar regras globais para a UI core do Foundry VTT v14.

## Public Interface & Exports

Ordem exata de carregamento declarada em `system.json` (`"styles"`):

| Ordem / Arquivo | Símbolos / Tokens / Classes Públicas | Responsabilidade |
|---|---|---|
| 1. `styles/variables.css` | Escopos `.echoes-sheet`, `.echoes-chat-card`, `.echoes-duel-app`; 18 custom properties `--e-*` | Tokens canônicos de paleta, superfícies, bordas, raios e fontes compartilhados por todas as janelas e cards. |
| 2. `styles/base.css` | `.echoes-sheet`, `.echoes-dialog`, `.echoes-btn*`, `.echoes-icon-btn`, `.echoes-badge*`, `.echoes-card`, `.echoes-form-grid`, `.echoes-cols-2/3/4`, `.echoes-item-row`, `.echoes-resource-toggle`, `.echoes-auto-badge`, `.echoes-effect-picker-dialog` (`@container echoes-picker`), `.echoes-tactical-panel`, `.echoes-tracker-toolbar` | Primitivas encapsuladas para `ApplicationV2`/`ActorSheetV2`/`ItemSheetV2`/`DialogV2`, layout do seletor de 33 Efeitos e Painel Tático. |
| 3. `styles/actor-character.css` | `.echoes-character-sheet` (`min 680×540`, `@container echoes-char`), `.echoes-char-header`, `.echoes-tabs` (4 abas horizontais), `.echoes-radar-*`, `.echoes-v1-resistance-bar`, `.echoes-hp-*`, `.echoes-guard-*`, `.echoes-sequelas-*`, `.echoes-lr-*`, `.echoes-ds-*`, `.echoes-gifts-*`, `.echoes-inventory-dropzone` | Layout da ficha PC (cabeçalho fixo + 4 abas com scroll interno), radar SVG pentagonal e blocos v1/v2 de PV/Guarda/Sequelas/Death Saves reutilizados por outras janelas. |
| 4. `styles/actor-npc.css` | `.echoes-npc-sheet` (`min 520×480`, `@container echoes-npc`), `.echoes-npc-body`, `.echoes-npc-header`, `.echoes-npc-stats-grid`, `.echoes-npc-thresholds`, `.echoes-npc-lr-row`, `.echoes-npc-debilitating-box`, `.echoes-bonus-check-row` | Layout compacto da ficha NPC/Monstro, caixa de Golpe Debilitante (`2×LR`) e lista de bônus notáveis. |
| 5. `styles/items.css` | `.echoes-item-sheet`, `.echoes-item-body`, `.echoes-manifestation-sheet`, `.echoes-pm-banner`, `.echoes-pm-calc-*`, `.echoes-effect-instance-card`, `.echoes-weapon-preview-banner`, `.echoes-target-thresholds-preview` | Folhas dos 5 tipos de Item, calculadora de PM sugerido (`v2.0.1`), editor de instâncias de efeitos e prévia de limiares no diálogo de ataque. |
| 6. `styles/chat.css` | `.echoes-chat-card`, `.echoes-die-face` (`.is-crit`, `.is-fumble`, `.is-damage`, `.is-d20`), `.echoes-chat-breakdown`, `.echoes-chat-apply-btn`, `.echoes-chat-apply-split`, `.echoes-chat-gear-btn`, `.echoes-chat-resolved-summary`, `.echoes-drift-alert` | Cards de chat adaptados à largura estreita da barra lateral do Foundry (`~245–280px`), estados de aplicação de dano, split button + engrenagem e alertas de drift. |
| 7. `styles/duel.css` | `.echoes-duel-app`, `.echoes-duel-grid` (`1fr 92px 1fr`), `.echoes-duelist-panel`, `.echoes-duel-choice-box`, `.echoes-duel-momentum-pips`, `.echoes-duel-exchange-popup`, `.echoes-duel-history-*`, `.echoes-duel-guide*` | Arena espelhada de Duelos (10 Momentum), pips de Momentum (marcos 3 e 5), popup efêmero de troca, histórico narrativo e modal de guia rápido. |

### Tokens Canônicos (`styles/variables.css`)

- **Superfícies:** `--e-bg: #0b0c0f`, `--e-surface: #14161b`, `--e-surface-raised: #1c1f26`, `--e-surface-hover: #252a33`.
- **Acentos & Estados:** `--e-red: #b51f30`, `--e-red-bright: #e03849`, `--e-red-dark: #70131d`, `--e-red-soft: rgba(181, 31, 48, 0.18)`, `--e-good: #69b69a`, `--e-warning: #d8a15f`.
- **Texto & Bordas:** `--e-text: #f0edf0`, `--e-muted: #a5a0a8`, `--e-line: #34343a`, `--e-line-strong: #4a4a54`.
- **Geometria & Tipografia:** `--e-radius: 4px`, `--e-radius-lg: 6px`, `--e-font-sans: "Signika", "Inter", system-ui, -apple-system, sans-serif`, `--e-font-mono: "JetBrains Mono", "Fira Code", ui-monospace, monospace`.

## Invariants & Rules (Hay)

- **Isolamento estrito `.echoes-*`:** 100% dos seletores nos 7 arquivos são prefixados com `.echoes-*` (e os 3 container queries usam `echoes-char`, `echoes-npc`, `echoes-picker`), evitando vazamento para o tema nativo do Foundry VTT v14.
- **Ordem de carga em `system.json` é estrutural (load-bearing):**
  - `variables.css` deve ser carregado primeiro para expor `--e-*`.
  - `actor-character.css` deve preceder `actor-npc.css` e `duel.css` porque define classes compartilhadas fora de `.echoes-character-sheet`: `.echoes-v1-resistance-bar`, `.echoes-hp-*`, `.echoes-guard-*`, `.echoes-sequelas-*`, `.echoes-death-save-trigger` (usadas em `npc.hbs` via `consequences.hbs`) e `.echoes-ds-pip` (estendida por `duel.css` para `.is-milestone-3` / `.is-milestone-5`).
- **Responsividade por Container Queries:** Quebras de coluna dependem da largura da própria janela (`@container echoes-char (max-width: 820px)`, `@container echoes-npc (max-width: 600px)`, `@container echoes-picker (max-width: 560px)`), não do viewport global.
- **Performance no Foundry v14:** `.echoes-effect-picker-dialog` e `.echoes-manifestation-sheet` forçam `backdrop-filter: none` para evitar lentidão de compositing sobre o canvas WebGL; containers roláveis usam `contain: layout style` e `min-height: 0`.
- **Quirk de escopo no Combat Tracker:** `module/main.mjs` injeta `.echoes-tracker-toolbar` no header do Combat Tracker (fora de `.echoes-sheet`) contendo `<button class="echoes-btn echoes-btn-secondary echoes-btn-compact">`. Como `.echoes-btn*` está escopado sob `.echoes-sheet .echoes-btn` (`base.css`), esse botão herda o estilo core de botão do Foundry em vez dos tokens `.echoes-btn`.
- **Classes legadas / sem uso atual (`v0.x` → `v2.0.1`):**
  - `actor-character.css` (20 classes): blocos dos antigos 3 slots de Consequência (`echoes-consequences-title`, `echoes-consequence-slots`, `echoes-slot`, `echoes-slot-head`, `echoes-slot-body`, `echoes-slot-free`, `echoes-slot-kind`, `echoes-slot-toggle-group`, `echoes-consequence-dot`, `echoes-slot-desc-row`, `echoes-recover-all-btn`), limiares múltiplos pré-v2.0 (`echoes-threshold-triple`, `echoes-threshold-quad`, `echoes-threshold-critical`) e utilitários antigos (`echoes-attr-info`, `echoes-ds-die-big`, `echoes-ds-preview-card`, `echoes-pd-mitigate-box`, `echoes-sequela-cap-note`, `echoes-hp-base-inline`).
  - `actor-npc.css` (1): `.echoes-extra-note`.
  - `base.css` (2): `.echoes-field-critical`, `.echoes-inline-action-row`.
  - `chat.css` (1): `.echoes-chat-consequence-preview`.

## Dependencies & System Boundaries

- **Consumidores (Inbound):**
  - [`../EGM.md`](../EGM.md) (`system.json`): declara e carrega os 7 arquivos em ordem fixa.
  - [`../module/EGM.md`](../module/EGM.md) (`module/main.mjs`): injeta `.echoes-tracker-toolbar` no Combat Tracker e classes de histórico GM no chat.
  - [`../module/sheets/EGM.md`](../module/sheets/EGM.md) e [`../module/ui/EGM.md`](../module/ui/EGM.md): aplicam classes raiz (`DEFAULT_OPTIONS.classes`) e seletores de estado.
  - Templates: [`../templates/actor/EGM.md`](../templates/actor/EGM.md), [`../templates/actor/parts/EGM.md`](../templates/actor/parts/EGM.md), [`../templates/item/EGM.md`](../templates/item/EGM.md), [`../templates/dialogs/EGM.md`](../templates/dialogs/EGM.md), [`../templates/chat/EGM.md`](../templates/chat/EGM.md).
- **Dependências (Outbound):**
  - Zero pré-processador ou bundler (CSS puro). Depende apenas da fonte `"Signika"` e ícones FontAwesome (`fa-solid`) fornecidos pelo Foundry v14.
- **Fronteiras de Segurança/Permissão:**
  - Folhas estáticas puras; nenhum `@import`, `url()` remoto ou dado executável.

## Side Effects & Persistence

- **Zero persistência:** Nenhum estado é armazenado em CSS.
- **Classes de estado acopladas a JS/Handlebars:** Visibilidade de abas (`.echoes-tab-panel.active`), alertas de orçamento/PM (`.is-over`, `.is-good`), destaque de turno/seleção (`.is-active-turn`, `.is-selected`, `.is-dragover`), botões de chat (`.is-active`, `.is-applied`, `.is-secondary`) e ocultação acessível (`.sr-only`) exigem sincronismo com os templates e scripts.

## Verification & Tests

- **Validador estático:** [`../tests/EGM.md`](../tests/EGM.md) (`tests/validate-phase-a.py`) verifica a existência de todos os arquivos listados em `system.json["styles"]`.
- **Regressão visual e layout E2E (Playwright / Foundry v14):** [`../tests/e2e/EGM.md`](../tests/e2e/EGM.md) valida renderização, dimensões, scroll e evidências visuais em `03-visual-regression.spec.mjs`, `17-v1-g5-ui-heart-and-visual-evidence.spec.mjs`, `18-v1-ajustes-etapas-1-a-7.spec.mjs` e `21-v201-pv-model-c-pm-calc-chat-ux.spec.mjs`.
