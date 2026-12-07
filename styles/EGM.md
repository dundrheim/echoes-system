# `styles` — EGM Contract

> **Peanuts (Resumo):** Define a identidade visual obrigatória MI13/C.O.P.S. (**Tactical Intelligence**: preto `#090b0e`, grafite `#101318`/`#161a21`, carmesim `#c82333`/`#e3394a`, fontes locais `IBM Plex Sans` + `IBM Plex Mono`) em 7 folhas CSS nativas carregadas em ordem determinística por `system.json`. 100% dos seletores usam prefixo/escopo `.echoes-*` sem vazar regras globais para a UI core do Foundry VTT v14.

## Public Interface & Exports

Ordem exata de carregamento declarada em `system.json` (`"styles"`):

| Ordem / Arquivo | Símbolos / Tokens / Classes Públicas | Responsabilidade |
|---|---|---|
| 1. `styles/variables.css` | `@font-face` (`IBM Plex Sans` / `IBM Plex Mono` via `../assets/fonts/*.woff2`); escopos `.echoes-sheet`, `.echoes-chat-card`, `.echoes-duel-app`, `.echoes-tactical-panel`, `.echoes-tracker-toolbar`; 21 custom properties `--e-*` | Tokens canônicos de paleta Tactical Intelligence, superfícies, bordas hairline, raios (`2px`/`4px`) e fontes offline compartilhados por todas as janelas, cards e toolbar do Combat Tracker. |
| 2. `styles/base.css` | `.echoes-sheet`, `.echoes-dialog`, `.echoes-btn*`, `.echoes-icon-btn`, `.echoes-badge*`, `.echoes-card` (cantoneiras técnicas `6px`), `.echoes-form-grid`, `.echoes-cols-2/3/4`, `.echoes-item-row`, `.echoes-resource-toggle`, `.echoes-auto-badge`, primitivas promovidas (`.echoes-stepper`, `.echoes-pill`, `.echoes-tags-row`, `.echoes-ds-track`/`.echoes-ds-pip`, `.echoes-drift-alert`), `.echoes-reckless-risk-box`, `.echoes-effect-picker-dialog` (`@container echoes-picker`), `.echoes-tactical-panel`, `.echoes-tracker-toolbar .echoes-btn` | Primitivas encapsuladas para `ApplicationV2`/`ActorSheetV2`/`ItemSheetV2`/`DialogV2`, seletor de 33 Efeitos, diálogos de teste/ataque e Painel Tático. |
| 3. `styles/actor-character.css` | `.echoes-character-sheet` (`min 680×540`, `@container echoes-char`), `.echoes-char-header`, `.echoes-pc-combat-grid`, `.echoes-tabs` (4 abas horizontais), `.echoes-radar-*` (radar no topo), `.echoes-skill-meter` (Zero-JS), `.echoes-v1-resistance-bar`, `.echoes-hp-*` (`24×16px`), `.echoes-guard-*`, `.echoes-sequelas-*`, `.echoes-ds-mini-tracker` (Zero-JS), `.echoes-gifts-*`, `.echoes-inventory-dropzone`, `.echoes-action-divider` | Layout da ficha PC (cabeçalho fixo + 4 abas com scroll interno), radar SVG pentagonal no topo e blocos de PV/Guarda/Sequelas/Death Saves compartilhados via `consequences.hbs`. |
| 4. `styles/actor-npc.css` | `.echoes-npc-sheet` (`min 520×480`, `@container echoes-npc`), `.echoes-npc-body`, `.echoes-npc-header`, `.echoes-npc-stats-grid`, `.echoes-npc-thresholds`, `.echoes-npc-debilitating-box` (apenas valor vermelho `2×LR`), `.echoes-npc-attack-head`, `.echoes-bonus-check-row` | Layout compacto da ficha NPC/Monstro, caixa de Golpe Debilitante (`2×LR`) e listas de ataques/testes notáveis. |
| 5. `styles/items.css` | `.echoes-item-sheet` (`@container echoes-item`), `.echoes-item-body`, `.echoes-manifestation-sheet` (`backdrop-filter: none`), `.echoes-pm-banner`, `.echoes-pm-calc-*`, `.echoes-effect-instance-card` (barra esquerda `2px` carmesim), `.echoes-weapon-preview-banner`, `.echoes-target-thresholds-preview` | Folhas dos 5 tipos de Item, calculadora de PM sugerido, 6 dimensões (grade 3×2) e editor de instâncias de efeitos. |
| 6. `styles/chat.css` | `.echoes-chat-card` (barra esquerda `2px` carmesim), `.echoes-die-face` (`.is-crit`, `.is-fumble`, `.is-damage`, `.is-d20`), `.echoes-chat-breakdown`, `.echoes-chat-apply-btn`, `.echoes-chat-apply-split`, `.echoes-chat-gear-btn`, `.echoes-chat-resolved-summary`, `.echoes-chat-applied-banner.is-ds-tracker` (pips Zero-JS `.echoes-ds-bars`), `.echoes-drift-alert` | Cards de chat adaptados à largura estreita da barra lateral do Foundry (`~245–300px`), rastreador visual de Death Save, estados de dano e split button + engrenagem. |
| 7. `styles/duel.css` | `.echoes-duel-app` (`@container echoes-duel`), `.echoes-duel-grid` (`1fr 76px 1fr`), `.echoes-duelist-panel`, `.echoes-duel-choice-box`, `.echoes-duel-tracks` (barras calibradas 10 Momentum marcos `3`/`5` + Tensão), `.echoes-duel-exchange-popup`, `.echoes-duel-history-*`, `.echoes-duel-guide*` | Arena espelhada de Duelos (10 Momentum), popup sólido de troca, histórico narrativo e modal de guia rápido. |

### Tokens Canônicos (`styles/variables.css` — Tactical Intelligence)

- **Superfícies:** `--e-bg: #090b0e`, `--e-surface: #101318`, `--e-surface-raised: #161a21`, `--e-surface-hover: #1f2530`.
- **Acentos & Estados:** `--e-red: #c82333`, `--e-red-bright: #e3394a`, `--e-red-dark: #78151f`, `--e-red-soft: rgba(200, 35, 51, 0.15)`, `--e-good: #3fb68b`, `--e-good-soft: rgba(63, 182, 139, 0.14)`, `--e-warning: #d99b43`, `--e-warning-soft: rgba(217, 155, 67, 0.14)`.
- **Texto (3 papéis) & Bordas Hairline:** `--e-text: #e8edf3`, `--e-secondary: #9aa5b4`, `--e-muted: #707c8d`, `--e-line: rgba(226, 232, 240, 0.09)`, `--e-line-strong: rgba(226, 232, 240, 0.18)`.
- **Geometria & Tipografia:** `--e-radius: 2px`, `--e-radius-lg: 4px`, `--e-font-sans: "IBM Plex Sans", system-ui, -apple-system, sans-serif`, `--e-font-mono: "IBM Plex Mono", "JetBrains Mono", ui-monospace, monospace`.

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
