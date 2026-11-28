# Changelog

Todas as alterações notáveis no sistema **Echoes** para Foundry VTT v13 serão documentadas neste arquivo.

## [0.1.0-alpha.2] — Fase B (Ficha PC, Rolagens 2d6 e Modo Criação 7/18)

### Adicionado
- Serviço puro de modificadores rastreáveis (`module/services/modifiers.mjs`): coleta Manifestações ativas respeitando `gift.active && manifestation.active`, escopos de Atributo/Skill, regra de maior magnitude por categoria (sem empilhamento duplicado) e penalidade contextual de Consequências (teto `-2`).
- Serviço puro + adapters v13 de rolagens (`module/services/rolls.mjs`): execução com `Roll` real do Foundry (`2d6 + Atributo + Skill + mods`), avaliação de sucesso/shifts sem críticos arbitrários em 2/12, dificuldades protótipo (`7/10/13/16/19/22`, customizada e aberta), preservação de `RollMode` via `ChatMessage.applyRollMode`, rolagem de testes notáveis de NPC e rolagem de Iniciativa (integrada ao Combat Tracker quando em combate).
- Dialog de teste em `DialogV2` (`module/ui/dialogs.mjs`, `templates/dialogs/roll-test.hbs`) com prévia dinâmica da fórmula e inspeção ao vivo de Manifestações aplicáveis.
- Card estilizado de rolagem no chat (`templates/chat/roll-card.hbs`, `styles/chat.css`) exibindo faces individuais dos `2d6`, total, bônus discriminados, dificuldade, badge de sucesso/falha e shifts.
- Modo Criação (`7` pontos de Atributo, `18` de Skill, máx. `1` Skill em 4, sem Skill 5) com contadores, alertas visuais e bloqueio para jogadores não-GM mantendo flexibilidade do GM.
- Botão **Teste rápido** no cabeçalho permanente da ficha PC e ativação dos botões de rolagem de Iniciativa, Atributos, Skills e testes notáveis de NPC.
- Suíte unitária `tests/rolls.test.mjs`, extensões no validador automatizado (`tests/validate-phase-a.py`) e checklist `B1–B8` em `tests/MANUAL-SMOKE-TESTS.md`.

### Corrigido (Validação Foundry VTT v13 — Fase B)
- Corrigida leitura de objetos `{ label, icon }` em `CONFIG.Dice.rollModes` no Foundry v13 (`module/ui/dialogs.mjs`).
- Restringida visualização de jogadores com permissão `LIMITED` para exibir apenas a aba **Bio** e identificação pública em fichas PC (e apenas identificação + descrição pública em NPCs), sem renderizar dados mecânicos no DOM.
- Ajustado layout responsivo do card de chat (`styles/chat.css`, `templates/chat/roll-card.hbs`) para a largura da barra lateral do Foundry (~245px) sem cortar números ou badges.

## [0.1.0-alpha.1] — Fase A (Esqueleto Executável)

### Adicionado
- Adicionada a especificação oficial [`Echoes_Foundry_v13_Antigravity_SPEC.md`](./Echoes_Foundry_v13_Antigravity_SPEC.md) à raiz do repositório.
- Documentação inicial do repositório: `AGENTS.md`, `README.md`, `CHANGELOG.md`, `package.json`, `.gitignore`.
- Manifest nativo v13 (`system.json`) com `id: "echoes"`, `documentTypes` para `Actor` (`character`, `npc`) e `Item` (`weapon`, `armor`, `gear`, `gift`, `manifestation`), `socket: true` e iniciativa `2d6 + @initiativeBonus`.
- Localização completa da Fase A em Português do Brasil (`lang/pt-BR.json`).
- Constantes canônicas e parâmetros experimentais centralizados (`module/constants.mjs`, `module/config.mjs`).
- Serviço puro de cálculos derivados (`module/services/calculations.mjs`): Defesas base/final, Limiares físicos/mentais, bônus de iniciativa, orçamento de Atributos/Skills e orçamento de PM por Dom.
- `TypeDataModel` completo em v13 para:
  - `Actor`: `character`, `npc`
  - `Item`: `weapon`, `armor`, `gear`, `gift`, `manifestation`
- Classes de documento `EchoesActor` e `EchoesItem` com `getRollData()` integrado à iniciativa v13.
- Fichas `HandlebarsApplicationMixin(ActorSheetV2)` para PC (cabeçalho permanente + exatamente 4 abas: `Bio`, `Atributos e Skills`, `Dons`, `Inventário`) e NPC (layout compacto de página única), além de `HandlebarsApplicationMixin(ItemSheetV2)` para os 5 tipos de Item.
- Tema visual preto, grafite e vermelho-sangue (estética MI13 / C.O.P.S.) em CSS encapsulado (`.echoes-...`) e ícones SVG locais.
- Script de validação automatizada da Fase A (`tests/validate-phase-a.py`) e checklist de smoke test no Foundry v13 (`tests/MANUAL-SMOKE-TESTS.md`).

### Corrigido e Otimizado (Validação Foundry VTT v13)
- Adicionadas URLs reais de `url`, `manifest` e `download` em `system.json` para instalação direta via Manifest URL.
- Corrigida alternância das 4 abas principais na `EchoesCharacterSheet` (`sheet-tabs tabs` + `actions.tab` em `ApplicationV2`).
- Substituídas media queries de viewport por CSS Container Queries (`@container`) + `contain: layout style` nas fichas PC e NPC para redimensionamento fluido.
- Todos os 10 smoke tests da Fase A (`A1–A10`) validados em instância real do Foundry VTT v13.

### Notas de Protótipo / Pendências
- Controles de rolagem, combate tático, aplicação automática de consequências, Death Saves e arena de Duelos pertencem às Fases B–G e aparecem explicitamente identificados como pendentes na interface (sem botões inertes silenciosos).
