# `lang` — EGM Contract

> **Peanuts (Resumo):** Catálogo único de internacionalização em Português do Brasil (`lang/pt-BR.json`, 1.064 chaves-folha organizadas em `TYPES` + 43 namespaces sob `ECHOES.*`), mapeado no `system.json` para `pt-BR` e como fallback de `en`, com rede de segurança runtime em `module/main.mjs`.

## Public Interface & Exports

| Arquivo | Consumidor / Namespace | Responsabilidade |
|---|---|---|
| `pt-BR.json` → `TYPES.*` (7 chaves) | Foundry Core (`TYPES.Actor.*`: `character`, `npc`) e `EchoesItemSheet` (`TYPES.Item.*`: `weapon`, `armor`, `gear`, `gift`, `manifestation`) | Nomes localizados dos tipos canônicos de `Actor` e `Item` declarados em `system.json`. |
| `pt-BR.json` → Núcleo de Ficha (`Sheets`, `Tabs`, `Common`, `Header`, `Bio`, `Stats`, `Creation`, `Npc`, `NpcCategories`, `Dialogs`) | `module/sheets/*.mjs`, `templates/actor/**/*.hbs`, `module/main.mjs` | Rótulos das 4 abas PC, cabeçalho permanente, bio, criação 12/18, valores extraordinários, ficha compacta NPC e diálogos de confirmação. |
| `pt-BR.json` → Domínio Canônico (`Attributes`, `Skills`, `DamageTypes`, `Ranges`, `FirearmSizes`, `Difficulties`, `WeaponCategories`, `ArmorCoverages`) | `module/config.mjs`, `module/services/*.mjs`, `templates/**/*.hbs` | Tradução 1:1 dos 5 Atributos (`label`/`short`/`description`), 15 Skills, 2 tipos de dano, 5 faixas abstratas, portes de arma de fogo, 6 presets numéricos de dificuldade + `custom`/`none` e categorias/coberturas de itens. |
| `pt-BR.json` → Dons & Manifestações (`Gifts`, `GiftOrigins`, `Manifestations`, `ManifestationIntensities`, `ManifestationActivations`, `ManifestationAreas`, `ManifestationEffectTypes`, `Effects`, `Dimensions`, `PmCalculator`, `PhaseE`) | `module/services/effects-catalog.mjs`, `module/services/gifts.mjs`, `module/sheets/item-sheet.mjs`, `module/ui/effect-picker.mjs`, `templates/actor/parts/character-gifts.hbs`, `templates/item/gift.hbs`, `templates/item/manifestation.hbs` | Dons, 33 efeitos do catálogo (`ECHOES.Effects.Items.*` + alias legado `offensivePotential`), status de automação (`automated`/`partial`/`manual`), 6 Dimensões, Calculadora de PM Sugerido e uso de Manifestações. |
| `pt-BR.json` → Inventário, Rolagens & Combate (`Inventory`, `Items`, `Rolls`, `Combat`, `Consequences`, `PhaseD`, `PhaseF`, `PhaseG`, `PhaseH`) | `module/services/*.mjs`, `module/ui/*.mjs`, `templates/item/*.hbs`, `templates/dialogs/*.hbs`, `templates/chat/*.hbs` | Fluxos de rolagem `2d10`, ataque/dano/alcance/flanco, Death Saves/Medicina/PD, Painel Tático (Fase F), Arena de Duelos e Guia Rápido (Fase G) e melhorias de compêndios/nível/espectador (Fase H). |
| `pt-BR.json` → Evolução `v1.0–v3.0` & Settings (`V1`, `DeathSaveCard`, `V2`, `V3`, `PassiveCompetencies`, `TacticalAnalysis`, `Settings`) | `module/main.mjs`, `module/services/*.mjs`, `templates/**/*.hbs` | PV unificados (Modelo C), Guarda Alta/Aberta, Sequelas, Migração, Ataque Inconsequente/Adicional, Críticos `19–20`/`2–3`, bloqueio D2 `2d6`, Competências Passivas, Análise Tática / Vantagem Tática e configurações de mundo (`Settings.*`). |
| `pt-BR.json` → `ECHOES.Pending` (4 chaves) | **Legado não utilizado** (`phaseBRoll`, `phaseCAttack`, `phaseDApplyConsequence`, `phaseDDeathSave`) | Placeholders residuais da Fase A; todas as funcionalidades correspondentes já foram implementadas. |

## Invariants & Rules (Hay)

- Os rótulos de Vitalidade reutilizam as chaves de HP existentes. `ECHOES.Lucidity` reúne rótulos de saldo, máximo e configuração pelo GM.

- `ECHOES.DamageTypes` rotula a natureza Física ou Mental. `ECHOES.AttackModes.tags` e `ECHOES.AttackModes.properties` rotulam os códigos e IDs canônicos do catálogo de ataque.

- **Idioma único e fallback explícito:** toda a interface do sistema é em Português do Brasil. `system.json` aponta **ambos** `"pt-BR"` e `"en"` para `"lang/pt-BR.json"`, garantindo que clientes Foundry em inglês nunca exibam chaves cruas `ECHOES.*`.
- **Garantia de carregamento em runtime:** `ensureEchoesTranslations()` (`module/main.mjs`, hooks `i18nInit` e `ready`) verifica `game.i18n?.translations?.ECHOES` e, caso ausente, faz `fetch("systems/echoes/lang/pt-BR.json")` + `foundry.utils.mergeObject(..., { inplace: true, overwrite: false })`.
- **Paridade estrita de chaves (zero chaves órfãs em código):** todas as chaves literais `ECHOES.*` e `TYPES.*` referenciadas em qualquer `.hbs` ou `.mjs` devem existir em `lang/pt-BR.json` (verificado por `tests/validate-phase-a.py`).
- **Cobertura completa de IDs canônicos:** os 5 IDs de atributo (`physical`, `reflexes`, `intellect`, `presence`, `spirit`) sob `ECHOES.Attributes.<id>.{label,short,description}` e os 15 IDs de skill sob `ECHOES.Skills.<id>` são obrigatórios e nunca podem ter seus IDs traduzidos.
- **Placeholders `{param}` sincronizados com `game.i18n.format` / `{{localize ... param=val}}`:** strings parametrizadas (ex.: `{base}`, `{gift}`, `{max}`, `{remaining}`, `{spent}`, `{budget}`, `{bonus}`, `{formula}`, `{rf}`, `{rm}`, `{successes}`, `{failures}`, `{value}`) são contrato direto com chamadas `format()` e helpers `localize`.
- **Inconsistências/resíduos catalogados:**
  - `ECHOES.Pending.*` (4 chaves) não possui mais referências em `module/` nem `templates/`.
  - `ECHOES.Effects.Items` contém 34 chaves (os 33 efeitos ativos em `EFFECT_CATALOG` + alias legado `offensivePotential`, que compartilha o rótulo `"Ampliar Letalidade"` com `amplifyLethality`).
  - Chaves históricas de v0.x/v1.0 (ex.: `ECHOES.Consequences.*`, `ECHOES.ManifestationEffectTypes.*`, `ECHOES.Header.physicalThresholds`/`mentalThresholds`, `ECHOES.Items.armorThresholdsRuleNote` ainda mencionando `Maior/Severa/Ruptura`) permanecem para retrocompatibilidade de `config.mjs`, migrações e fallbacks de cards antigos.

## Dependencies & System Boundaries

- **Consumidores (Inbound):** [EGM.md](../EGM.md) (`system.json`), [module/EGM.md](../module/EGM.md) (`main.mjs`, `config.mjs`), [module/sheets/EGM.md](../module/sheets/EGM.md), [module/services/EGM.md](../module/services/EGM.md), [module/ui/EGM.md](../module/ui/EGM.md), [templates/EGM.md](../templates/EGM.md) (todos os 33 arquivos `.hbs` do sistema).
- **Dependências (Outbound):** nenhuma (arquivo JSON estático puro, UTF-8).
- **Fronteiras de Segurança/Permissão:** arquivo público entregue a todos os clientes (GM e jogadores); não deve conter segredos, credenciais ou HTML executável (textos com interpolação em `DialogV2.confirm` passam por `foundry.utils.escapeHTML` no consumidor).

## Side Effects & Persistence

- Somente leitura. Carregado pelo core de localização do Foundry VTT v14 na inicialização do mundo e, em caso de fallback, mesclado em memória em `game.i18n.translations` sem sobrescrever traduções já presentes.

## Verification & Tests

- [tests/EGM.md](../tests/EGM.md) (`tests/validate-phase-a.py`):
  - Valida sintaxe JSON de `lang/pt-BR.json` e sua declaração em `system.json`.
  - Extrai todas as referências literais `(?:ECHOES|TYPES)\.[A-Za-z0-9_.]+` em todos os `.hbs` e `.mjs` e falha se qualquer chave estiver ausente.
  - Valida presença dos 5 atributos e 15 skills canônicos.
- [tests/unit/EGM.md](../tests/unit/EGM.md): `stage67-ui-gifts-downed.test.mjs`, `v11-balance-update.test.mjs`, `phase-h1-compendiums-sorting-chat-rename.test.mjs` e `v201-pv-model-c-pm-calc-ux-fixes.test.mjs` carregam e validam diretamente chaves específicas de `lang/pt-BR.json` (ex.: textos de PV Modelo C, Calculadora de PM, Death Save card, ordenação alfabética pt-BR).
