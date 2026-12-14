# `templates/actor` — EGM Architectural Index

> **Peanuts (Visão Geral):** Camada de templates Handlebars v14 para os dois tipos canônicos de `Actor` (`character` e `npc`) em `v2.0.1` (Foundry VTT `v14.371`): 1 template monolítico compacto para NPC (`npc.hbs`, 297 linhas) e 8 templates modulares em `parts/` que compõem as `PARTS` da `EchoesCharacterSheet` e os 2 parciais reutilizáveis (`consequences.hbs`, `determination.hbs`).

## Subdirectory Index (Navigation Map)

| Subdiretório | Contrato | Responsabilidade | Domínios Prioritários |
|---|---|---|---|
| `./parts/` | [parts/EGM.md](./parts/EGM.md) | 6 `PARTS` declarativas da `EchoesCharacterSheet` (`character-header.hbs`, `character-tabs.hbs`, `character-bio.hbs`, `character-stats.hbs`, `character-gifts.hbs`, `character-inventory.hbs`) + 2 parciais pré-carregados (`consequences.hbs`, `determination.hbs`). | 4 abas obrigatórias de PC, barra unificada de resistência v2.0.1 (PV + Guarda + Sequelas), PD, Dons/Manifestações, Inventário arrastável |

## Local Files Contract

### `templates/actor/npc.hbs`
- **Consumidor:** `EchoesNpcSheet.PARTS.sheet` em `module/sheets/npc-sheet.mjs` ([module/sheets/EGM.md](../../module/sheets/EGM.md)), janela `720×780`, `scrollable: [".echoes-npc-body"]`, `submitOnChange: true`, `closeOnSubmit: false`, raiz `<div class="echoes-npc-body" data-testid="npc-sheet-body">`, 5 abas (`main`, `gifts`, `protections`, `inventory`, `description`; sem aba `Saúde` nem mapa corporal humanoide).
- **Ciclo de renderização e persistência em `EchoesNpcSheet`:**
  - `_prepareSubmitData` converte o mapa indexado `system.bonusChecks.{{idx}}` de volta para array antes de persistir no `Actor`.
  - `async _onRender` conecta `dragstart` em `.draggable[data-item-id]`, drop de `Item` (`#bindItemDropHandlers`), edição inline de Sequelas (`[data-sequela-id][data-sequela-field]`) e `contextmenu` em `[data-action="stepHp"]` (GM ajusta `system.hp.base` com clamping não-curativo).
- **Seções e vínculos de contexto / `data-action`:**

| Seção em `npc.hbs` | Visibilidade | Campos / Contexto | `data-action` / Eventos |
|---|---|---|---|
| Cabeçalho (`.echoes-npc-header`) | Sempre (`category` oculta em `isLimited`) | `actor.img`, `name`, `system.npc.creatureType`, `system.npc.category` (`categoryOptions` + `echoesEq`) | `editImage` (`data-field="img"`) |
| Estatísticas & Economia | `{{#unless isLimited}}` | `system.initiativeBonus`, `system.defenses.{physical,mental}`, `system.combatResources.{mainActionUsed,movementUsed,reactionUsed}` | `rollInitiative`, `toggleResource` |
| Limiares de Resistência (v2.0.1) | `{{#unless isLimited}}` | `system.npc.supernaturalResilience`, `system.thresholds.{physical,mental}.lr`, `derived.debilitating.{physical,mental}` (`2×LR`) | Auto-submit (`submitOnChange`) |
| Resistência Unificada (Parcial) | `{{#unless isLimited}}` | `{{> "systems/echoes/templates/actor/parts/consequences.hbs"}}` (`hpSummary`, `hpHearts`, `lucidity`, `guardHigh`, `sequelaList`, `pendingCriticalInjuries`, `needsHpMigration`, `hasDeathSaveMarks`) | `setHp`, `stepHp`, `recoverAllHp`, `configureLucidity`, `toggleGuard`, `openDeathSave` (`rollDeathSaveToChat`), `addSequela`, `recoverSequela`, `deleteSequela`, `openMigrationWizard`, `resolveCriticalInjury` |
| Ferimentos Permanentes | `{{#unless isLimited}}` | `system.permanentScars` (`readonly` se `{{#unless isEditable}}`) | Auto-submit (`submitOnChange`) |
| Ataques (`attacks`, `weapon`) | `{{#unless isLimited}}` | `atk.name`, `attackBonus` (`echoesSigned`), `damageFormula`, `flatDamageBonus`, `lethality`, `range`, `damageType` (`concat`) | `createItem` (`data-type="weapon"`), `attackWeapon`, `rollDamage`, `duplicateItem`, `editItem`, `deleteItem`, `dragstart` |
| Testes Notáveis (`bonusChecks`) | `{{#unless isLimited}}` | `system.bonusChecks.{{idx}}.{id,label,bonus}` | `addBonusCheck`, `rollBonusCheck`, `removeBonusCheck` |
| Habilidades Especiais & Dons | `{{#unless isLimited}}` | `system.specialAbilities`, lista `gifts` (`gift.name`, `gift.system.degree`) | `createItem` (`data-type="gift"`), `editItem`, `deleteItem` |
| Descrição & Notas do GM | Sempre (`gmNotes` só `{{#if isGM}}`) | `system.npc.description`, `system.npc.gmNotes` | Auto-submit (`submitOnChange`) |

- **Contrato de `data-testid` próprios de `npc.hbs`:** `npc-sheet-body`, `npc-name-input`, `npc-supernatural-resilience`, `npc-phys-lr`, `npc-phys-debilitating`, `npc-ment-lr`, `npc-ment-debilitating`, `permanent-scars-section`, `permanent-scars-textarea` (além dos `data-testid` herdados do parcial `consequences.hbs`).

## Cross-Cutting Invariants & Boundaries

- **Separação estrutural PC vs. NPC:**
  - PC (`parts/`) usa 6 `PARTS` e **exatamente 4 abas principais** (`bio`, `stats`, `gifts`, `inventory` em `character-tabs.hbs`, preservando `class="sheet-tabs tabs ..."` e `data-group="primary"`).
  - NPC (`npc.hbs`) usa `PARTS.sheet` única e compacta sem exigir 5 atributos ou 15 skills, reutilizando o mesmo parcial `consequences.hbs` do PC.
- **Parciais `{{> ...}}` obrigatórios:** apenas `consequences.hbs` (incluído em `character-header.hbs` e `npc.hbs`) e `determination.hbs` (incluído em `character-header.hbs`) usam sintaxe de parcial e devem constar em `PARTIAL_TEMPLATES` (`module/main.mjs`, via `foundry.applications.handlebars.loadTemplates`).
- **Helpers e convenções v14:** apenas helpers nativos (`localize`, `checked`, `concat`) e os 2 helpers registrados em `module/main.mjs` (`echoesSigned`, `echoesEq`). Zero jQuery, zero `<script>` inline; classes `.echoes-...` ([styles/EGM.md](../../styles/EGM.md)) e chaves `ECHOES.*` ([lang/EGM.md](../../lang/EGM.md)).
- **Fronteiras de permissão (`LIMITED` / `isEditable` / `isGM`):**
  - `LIMITED`: PC restringe `PARTS` a `header`+`tabs`+`bio` via `_configureRenderParts`; NPC oculta tudo salvo retrato, nome, `creatureType` e `system.npc.description`.
  - `isGM`: controla `system.npc.gmNotes`, `openMigrationWizard`, `resolveCriticalInjury` e clique direito em `stepHp` (`system.hp.base` no NPC / `pvGmBonus` no PC).
- **Dependências de fronteira:** índice pai [templates/EGM.md](../EGM.md); consumido por [module/sheets/EGM.md](../../module/sheets/EGM.md) e [module/EGM.md](../../module/EGM.md); depende de [lang/EGM.md](../../lang/EGM.md) e [styles/EGM.md](../../styles/EGM.md) (`actor-character.css`, `actor-npc.css`, `base.css`).
- **Inconsistências e resíduos verificados em `npc.hbs` / `npc-sheet.mjs`:**
  - **Handlers e contexto legados órfãos:** `npc-sheet.mjs` ainda registra `toggleConsequence`, `clearConsequenceDescription`, `recoverConsequence`, `recoverAllConsequences`, `#focusConsequenceSlot` e popula `consequenceSlots`, `resistanceOptions`, `isExtra`, `hasOccupiedConsequence` e `otherItems` (além de JSDoc antigo citando v0.3.0 / 4 limiares / 3 slots), sem consumo em `npc.hbs` nem no parcial `consequences.hbs` v2.0.1.
  - **Itens fora de `weapon`/`gift` sem renderização:** `#bindItemDropHandlers` aceita soltar qualquer `Item` na ficha NPC, mas `npc.hbs` renderiza apenas `attacks` (`weapon`) e `gifts` (`gift`); itens `armor`, `gear` e `manifestation` ficam em `context.otherItems` sem lista visível.
  - **Proteção `isEditable` assimétrica no HTML:** em `npc.hbs`, somente `system.permanentScars` declara `{{#unless isEditable}}readonly{{/unless}}`; botões mutáveis (`createItem`, `addBonusCheck`, `removeBonusCheck`, `duplicateItem`, `deleteItem`, `toggleResource`) permanecem no DOM para observadores e dependem das guardas `if (!this.isEditable) return;` em `npc-sheet.mjs`.
  - **Drag assimétrico:** `attacks` declara `class="echoes-item-row draggable" draggable="true" data-item-id="{{atk.id}}"`, enquanto `gifts` omite `draggable` e `data-item-id` na `<li>`.

## Verification Pipeline

- **Validação estática (`python3 tests/validate-phase-a.py`):** [tests/EGM.md](../../tests/EGM.md) verifica balanceamento `#if`/`#each`/`#unless`, presença em `PARTIAL_TEMPLATES` para todo `{{> ...}}`, 4 abas PC, campos obrigatórios de Dom e 100% das chaves `ECHOES.*`.
- **Testes unitários:** [tests/unit/EGM.md](../../tests/unit/EGM.md) (`stage67-ui-gifts-downed.test.mjs`, `v201-pv-model-c-pm-calc-ux-fixes.test.mjs`) inspecionam a marcação de `character-gifts.hbs` e `consequences.hbs`.
- **Regressão E2E (Playwright):** [tests/e2e/EGM.md](../../tests/e2e/EGM.md) ancora os `data-testid` de `npc.hbs` e dos templates em `parts/` nos fluxos de ficha, PV/Guarda/Sequelas, combate e permissões `LIMITED`.
