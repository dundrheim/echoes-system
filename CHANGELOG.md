# Changelog

Todas as alterações notáveis no sistema **Echoes** para Foundry VTT v13 serão documentadas neste arquivo.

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
