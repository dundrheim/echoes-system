# `templates/actor/parts` — EGM Contract

> **Peanuts (Resumo):** Conjunto de 8 templates Handlebars v14 que compõem as `PARTS` declarativas da `EchoesCharacterSheet` (cabeçalho permanente, barra de 4 abas e os 4 painéis principais) além de 2 parciais reutilizáveis (`consequences.hbs` e `determination.hbs`) pré-carregados em `module/main.mjs`.

## Public Interface & Exports

| Arquivo | Consumidor / Namespace | Responsabilidade |
|---|---|---|
| `character-header.hbs` | `EchoesCharacterSheet.PARTS.header` (`module/sheets/character-sheet.mjs`) | Cabeçalho permanente do PC: retrato (`editImage`), nome, afiliação/divisão/patente, economia A/M/R (`toggleResource`), botões `quickTest`, `openTactical`, `openDuel`, `rollInitiative`, Defesas Física/Mental, LR Físico/Mental + `Debil.` (`2×LR`) e inclusão dos parciais `determination.hbs` e `consequences.hbs`. |
| `character-tabs.hbs` | `EchoesCharacterSheet.PARTS.tabs` | Barra `<nav class="sheet-tabs tabs echoes-tabs" data-group="primary">` compatível com `ApplicationV2` contendo as 4 abas (`data-action="tab"`). |
| `character-bio.hbs` | `EchoesCharacterSheet.PARTS.bio` | Aba 1 (`data-tab="bio"`): identificação operacional (`system.bio.*`), perfil comportamental, `system.permanentScars` (`readonly` sem `isEditable`) e histórico/notas. Única aba renderizada para permissão `LIMITED`. |
| `character-stats.hbs` | `EchoesCharacterSheet.PARTS.stats` | Aba 2 (`data-tab="stats"`): barra de Nível de Agente (`stepLevel`), `creationMode`, orçamentos/alertas de Atributos e Skills, 5 Atributos (`rollAttribute`, `stepStat`), gráfico radar SVG (`attributeRadar`) e 15 Skills (`rollSkill`, `stepStat`). |
| `character-gifts.hbs` | `EchoesCharacterSheet.PARTS.gifts` | Aba 3 (`data-tab="gifts"`): barra de bônus ativos/suprimidos, barra de Ataque Adicional (`resetExtraAttackTurn`, `resetExtraAttackScene`), cards expansíveis de Dons (`toggleGiftExpand`, edição inline via `data-embedded-item-id`/`data-embedded-field`), lista de Manifestações vinculadas (`useManifestation`, `openEffectPicker`, `removeEffectInstance`, `resetManifestationUses`) e bloco de Manifestações órfãs. |
| `character-inventory.hbs` | `EchoesCharacterSheet.PARTS.inventory` | Aba 4 (`data-tab="inventory"`): `inventory-dropzone` com atalhos de Compêndios (`openCompendiumPack` para `echoes.arsenal`, `echoes.armors`, `echoes.gear`) e listas arrastáveis (`draggable="true"`) de Armas (`attackWeapon`, `rollDamage`), Armaduras e Equipamentos (`stepItemQty`, `toggleItemActive`, `createItem`/`duplicateItem`/`editItem`/`deleteItem`). |
| `consequences.hbs` | Parcial via `{{> "systems/echoes/templates/actor/parts/consequences.hbs"}}` em `character-header.hbs` e `templates/actor/npc.hbs` | Barra unificada de resistência v2.0.1 compartilhada entre PC e NPC: banner de migração pendente (`openMigrationWizard`), PV unificados em corações (`setHp`) ou barra compacta (`system.hp.value`) + steppers (`stepHp`, `recoverAllHp`), Guarda Alta/Aberta (`toggleGuard`), badges `DOWNED`/`ESTABILIZADO`/`MORTO` + gatilho `openDeathSave`, Sequelas Ativas (`addSequela`, `recoverSequela`, `deleteSequela`, edição inline `data-sequela-id`/`data-sequela-field`) e pendências de Ferimento Permanente (`resolveCriticalInjury`). |
| `determination.hbs` | Parcial via `{{> "systems/echoes/templates/actor/parts/determination.hbs"}}` em `character-header.hbs` | Bloco de Pontos de Determinação (PD `0..max`): pips clicáveis (`setDetermination`), contador `value/max` e botão de painel (`openDetermination`). |

## Invariants & Rules (Hay)

- O parcial `consequences.hbs` mostra Vitalidade e Lucidez em linhas distintas. O controle de configuração da Lucidez aparece apenas para GM em ficha editável. Ausência de configuração e saldo zero têm apresentações distintas.

- **Exatamente 4 abas principais no PC:** `character-tabs.hbs` e as `PARTS` (`bio`, `stats`, `gifts`, `inventory`) nunca podem expor uma 5ª aba principal. `character-tabs.hbs` deve preservar `class="sheet-tabs tabs ..."` e `data-group="primary"` para o roteamento nativo de `ApplicationV2`.
- **Parciais obrigatoriamente pré-carregados:** `consequences.hbs` e `determination.hbs` devem constar em `PARTIAL_TEMPLATES` (`module/main.mjs`) e ser carregados com `foundry.applications.handlebars.loadTemplates`.
- **Campos obrigatórios de Dom:** `character-gifts.hbs` deve manter todos os campos canônicos editáveis (`name`, `system.origin`, `system.concept`, `system.domain`, `system.limitations`, `system.price`, `system.degree`) além do resumo de PM (`spent`/`max`/`remaining`). Ativação, Alcance e Duração pertencem às Manifestações.
- **Helpers Handlebars utilizados:** apenas helpers nativos do Foundry (`localize`, `checked`, `concat`) e os 2 helpers registrados em `module/main.mjs` (`echoesSigned` em `character-header.hbs`/`character-inventory.hbs`; `echoesEq` em `character-gifts.hbs`, `character-stats.hbs`, `consequences.hbs`).
- **Isolamento de submissão de formulário:** inputs inline de Dons embutidos (`data-embedded-item-id`/`data-embedded-field`) e de Sequelas (`data-sequela-id`/`data-sequela-field`) **não** possuem atributo `name` para não colidirem com o `FormData` do `Actor`; sua persistência é capturada por listeners `change` em `_onRender`.
- **Sem jQuery nem código inline:** zero `<script>`, zero handlers `onclick`; toda interatividade usa `data-action` (resolvido por `DEFAULT_OPTIONS.actions`) ou seletores DOM em `_onRender`.
- **Prefixo CSS e i18n:** todas as classes próprias usam prefixo `.echoes-...`; todos os textos visíveis passam por `{{localize "ECHOES.*"}}`.
- **Evolução v2.0.1 registrada:** apesar de manter o nome histórico `consequences.hbs`, o parcial renderiza o modelo atual de PV unificados + Guarda Alta/Aberta + Sequelas descritivas (−2 não cumulativo) + Ferimentos Permanentes (e `character-header.hbs` exibe LR único + `Debil.`), sem os antigos 3 slots fixos Leve/Moderada/Severa.

## Dependencies & System Boundaries

- **Consumidores (Inbound):** [module/sheets/EGM.md](../../../module/sheets/EGM.md) (`EchoesCharacterSheet` e `EchoesNpcSheet`), [templates/actor/EGM.md](../EGM.md) (`npc.hbs` inclui `consequences.hbs`), [module/EGM.md](../../../module/EGM.md) (`PARTIAL_TEMPLATES` em `module/main.mjs`).
- **Dependências (Outbound):** [lang/EGM.md](../../../lang/EGM.md) (`ECHOES.Tabs.*`, `ECHOES.Header.*`, `ECHOES.Bio.*`, `ECHOES.Stats.*`, `ECHOES.Creation.*`, `ECHOES.Gifts.*`, `ECHOES.Effects.*`, `ECHOES.Dimensions.*`, `ECHOES.Inventory.*`, `ECHOES.Ranges.*`, `ECHOES.PhaseD.*`, `ECHOES.PhaseE.*`, `ECHOES.PhaseF.*`, `ECHOES.PhaseG.*`, `ECHOES.PhaseH.*`, `ECHOES.V1.*`, `ECHOES.V2.*`), [styles/EGM.md](../../../styles/EGM.md) (`actor-character.css`, `actor-npc.css`, `base.css`).
- **Fronteiras de Segurança/Permissão:**
  - `{{#unless isLimited}}` oculta economia, Defesas, LR, `determination.hbs` e `consequences.hbs` no cabeçalho quando o usuário tem apenas permissão `LIMITED` (e `_configureRenderParts` restringe as abas a `bio`).
  - `{{#if isEditable}}` protege botões mutáveis (`setHp`, `stepHp`, `recoverAllHp`, `toggleGuard`, `addSequela`/`recoverSequela`/`deleteSequela`, `openDetermination`, `openEffectPicker`, `removeEffectInstance`, `resetManifestationUses`, `resetExtraAttack*`, `inventory-dropzone`) e aplica `readonly`/`disabled`.
  - `{{#if isGM}}` restringe `openMigrationWizard`, `resolveCriticalInjury` e remove o limite `max` de inputs de nível/atributos/skills (`{{#unless isGM}}max="..."{{/unless}}`).
  - Clique direito em `data-action="stepHp"` ajusta `pvGmBonus` (PV máximo) apenas quando `game.user.isGM` no listener `contextmenu` da sheet.

## Side Effects & Persistence

- Templates são declarativos (sem efeito colateral próprio); a persistência ocorre via:
  - `submitOnChange: true` da `ActorSheetV2` para inputs com `name="name"`, `name="system.bio.*"`, `name="system.permanentScars"`, `name="system.level"`, `name="system.characterCreation.creationMode"`, `name="system.attributes.*"`, `name="system.skills.*"` e `name="system.hp.value"`.
  - `DEFAULT_OPTIONS.actions` para mutações diretas (`actor.update`, `createEmbeddedDocuments`, `deleteEmbeddedDocuments`) ou abertura de dialogs/apps (`openTactical`, `openDuel`, `quickTest`, `openDetermination`, `openEffectPicker`, `openDeathSave` → rola 1d20 direto no chat).
  - Listeners `change` em `_onRender` para `[data-embedded-item-id][data-embedded-field]` (`item.update`) e `[data-sequela-id][data-sequela-field]` (`actor.update({ "system.sequelas": ... })`).
  - Drag-and-drop nativo em `[data-drop-zone="inventory"]` e `li.draggable[data-item-id]` (também alimenta hotbar de armas).

## Verification & Tests

- [tests/EGM.md](../../../tests/EGM.md) (`tests/validate-phase-a.py`): valida balanceamento `#if`/`#each`/`#unless`, pré-carregamento de parciais em `module/main.mjs`, marcação `sheet-tabs tabs` + `data-group="primary"`, campos obrigatórios de Dom em `character-gifts.hbs` e existência de 100% das chaves `ECHOES.*` em `lang/pt-BR.json`.
- [tests/unit/EGM.md](../../../tests/unit/EGM.md): `stage67-ui-gifts-downed.test.mjs` e `v201-pv-model-c-pm-calc-ux-fixes.test.mjs` inspecionam diretamente a marcação de `character-gifts.hbs` e `consequences.hbs`.
- [tests/e2e/EGM.md](../../../tests/e2e/EGM.md): seletores `data-testid` (`pc-header`, `pc-tabs`, `pc-panel-*`, `consequences-bar`, `hp-hearts`, `guard-status-toggle`, `sequelas-list`, `pc-attribute-radar`, `inventory-dropzone`, `gifts-active-summary`) são contrato direto com os testes Playwright.
