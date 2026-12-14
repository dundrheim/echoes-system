# `templates/item` — EGM Contract

> **Peanuts (Resumo):** Conjunto de 5 templates Handlebars v14 (`weapon.hbs`, `armor.hbs`, `gear.hbs`, `gift.hbs`, `manifestation.hbs`) renderizados como `PARTS.body` pelas cinco subclasses `Echoes*Sheet` derivadas de `EchoesItemSheet` (`ItemSheetV2`).

## Public Interface & Exports

| Arquivo | Consumidor / Namespace | Responsabilidade |
|---|---|---|
| `weapon.hbs` | `EchoesWeaponSheet.PARTS.body` (`module/sheets/item-sheet.mjs`) | Ficha de Arma (`type: "weapon"`): cabeçalho com retrato (`editImage`) e gatilhos `attackWeapon`/`rollDamage` (quando `isOwned`), banner de prévia (`attackFormula`, `damagePreview`, `effectiveLethality`), categoria, porte (`firearmSize`), alcance, tipo de dano, Atributo/Skill, fórmula de dano, bônus fixo, Letalidade (`system.lethality`), `attackBonus` NPC, `equipped`, `traitsText`/`tagsText`, descrição e notas. |
| `armor.hbs` | `EchoesArmorSheet.PARTS.body` | Ficha de Armadura (`type: "armor"`): proteção de Limiar Físico (`system.physicalThresholdBonus`) e Mental (`system.mentalThresholdBonus`), nota de regra, quantidade, `equipped`, grade de checkboxes de cobertura (`name="coverageChoice"`), limitações, `traitsText` e descrição. |
| `gear.hbs` | `EchoesGearSheet.PARTS.body` | Ficha de Equipamento (`type: "gear"`): categoria, quantidade, nota de porte/peso (`system.weightNote`), `equipped`, `traitsText`, descrição e notas. |
| `gift.hbs` | `EchoesGiftSheet.PARTS.body` | Ficha de Dom (`type: "gift"`): banner de orçamento de PM (`pmSummary.max`/`spent`/`remaining`, classe `is-over`), origem, Grau (`1..5`), checkbox `system.active`, textos narrativos (`concept`, `domain`, `limitations`, `price`, `notes`) e lista somente-leitura das `linkedManifestations`. |
| `manifestation.hbs` | `EchoesManifestationSheet.PARTS.body` | Ficha de Manifestação (`type: "manifestation"`): vínculo `system.giftId` (select de `availableGifts` quando embutida, input texto quando solta), `pmCost`, `active`, `activation`, `usesPerScene`/`usesRemaining`, biblioteca de instâncias de efeitos (`openEffectPicker`, `removeEffectInstance`, edição inline `data-effect-instance-id`/`data-effect-field`), 6 Dimensões independentes (`system.dimensions.*`), Calculadora de PM Sugerido (`<details open>`, `applySuggestedPm`, `system.pmCalculator.*`) e Limitações/Preço. |

## Invariants & Rules (Hay)

- Armas e armaduras compartilham o seletor de afinidades `damage-affinity-picker.hbs`. O editor usa checkboxes nativos, ícones Lucide, seleção com marca visível e quebra de linha para os grupos comum e exótico.

- `weapon.hbs` distingue natureza, tipos de dano e propriedades. Os campos `standardDamageTags` e `standardAttackProperties` alimentam o modo padrão da arma.

- **1:1 com `documentTypes.Item`:** existem exatamente 5 templates correspondentes aos 5 tipos canônicos (`weapon`, `armor`, `gear`, `gift`, `manifestation`), todos envoltos em `<div class="echoes-item-body">` com `.echoes-item-header` padrão.
- **Campos obrigatórios de Dom:** `gift.hbs` deve preservar `name`, `system.origin`, `system.concept`, `system.domain`, `system.limitations`, `system.price`, `system.degree` (validado em `tests/validate-phase-a.py`). Ativação, Alcance e Duração foram removidos da UI do Dom (Etapa 6) e vivem exclusivamente em `manifestation.hbs`.
- **Regras de combate refletidas na UI:**
  - `weapon.hbs` exibe explicitamente que o Atributo entra apenas na rolagem de ataque (`ECHOES.Combat.attackOnlyTag` / `ECHOES.Items.noAttributeInDamageNote`), nunca no dano.
  - `armor.hbs` edita apenas bônus de Limiares (`physicalThresholdBonus`/`mentalThresholdBonus`) — nunca Defesa — e usa checkboxes `name="coverageChoice"` convertidos em array `system.coverage` no `_prepareSubmitData`.
- **Dimensões sem Intensidade global:** em v2.0.1 `manifestation.hbs` expõe exatamente 6 Dimensões opcionais (`range`, `area`, `duration`, `activation`, `control`, `versatility`); a Intensidade pertence por instância de efeito (`config.intensity`).
- **Calculadora de PM não restritiva:** `<details class="echoes-pm-calc-card">` calcula `pmCalc.sugerido` como guia e só escreve em `system.pmCost` quando o usuário clica em `data-action="applySuggestedPm"`.
- **Isolamento de edição de `effectInstances`:** inputs dentro dos cards de efeito em `manifestation.hbs` usam `data-effect-instance-id` + `data-effect-field` (sem atributo `name`) para atualização dedicada via `#onEffectInstanceFieldChange` em `_onRender`.
- **Helpers Handlebars:** apenas `localize`, `checked` (nativos) e `echoesEq` (registrado em `module/main.mjs`). Nenhum desses 5 templates usa parciais externos nem precisa estar em `PARTIAL_TEMPLATES` (carregados via `PARTS.body` do `ItemSheetV2`).
- **Nota de comentário defasado:** o comentário HTML na linha 62 de `manifestation.hbs` menciona "Biblioteca de 30 Efeitos", enquanto o catálogo atual (`EFFECT_CATALOG`) possui 33 efeitos canônicos (mais efeito `custom` manual).

## Dependencies & System Boundaries

- **Consumidores (Inbound):** [templates/EGM.md](../EGM.md), [module/sheets/EGM.md](../../module/sheets/EGM.md) (`EchoesWeaponSheet`, `EchoesArmorSheet`, `EchoesGearSheet`, `EchoesGiftSheet`, `EchoesManifestationSheet`), [module/EGM.md](../../module/EGM.md) (`DocumentSheetConfig.registerSheet`).
- **Dependências (Outbound):** [module/data/EGM.md](../../module/data/EGM.md) (campos `system.*` dos 5 `TypeDataModel`), [module/services/EGM.md](../../module/services/EGM.md) (`computeWeaponPreview`, `calculateGiftPmSummary`, `calculateSuggestedPMCost`, `effects-catalog.mjs`), [module/ui/EGM.md](../../module/ui/EGM.md) (`openAttackDialog`, `openManualDamageDialog`, `openEffectPickerDialog`), [lang/EGM.md](../../lang/EGM.md) (`TYPES.Item.*`, `ECHOES.Items.*`, `ECHOES.Gifts.*`, `ECHOES.Manifestations.*`, `ECHOES.Effects.*`, `ECHOES.Dimensions.*`, `ECHOES.PmCalculator.*`, `ECHOES.V2.*`), [styles/EGM.md](../../styles/EGM.md) (`items.css`, `base.css`).
- **Fronteiras de Segurança/Permissão:**
  - `{{#if isOwned}}` em `weapon.hbs` só expõe botões `attackWeapon`/`rollDamage` quando a arma pertence a um `Actor`.
  - `{{#if isEditable}}` em `manifestation.hbs` protege `openEffectPicker`, `removeEffectInstance` e `applySuggestedPm`; além disso, `_onRender` aborta registro de listeners se `!this.isEditable`, e todos os handlers verificam `this.isEditable`.
  - Nenhum campo de item contém privilégio exclusivo de GM na marcação (edição segue permissão `OWNER` do documento `Item`).

## Side Effects & Persistence

- **Auto-submit (`submitOnChange: true`):** todos os campos com `name="..."` persistem via `EchoesItemSheet._prepareSubmitData`, que converte:
  - `system.traitsText` / `system.tagsText` → arrays `system.traits` / `system.tags` (separados por vírgula);
  - `coverageChoice` (checkboxes em `armor.hbs`) → `system.coverage`;
  - strings vazias `""` em `attackBonus`, `damageType`, `firearmSize`, `usesPerScene`, `usesRemaining` e `system.dimensions.*` → `null`.
- **Mutações via `actions` / `_onRender`:**
  - `editImage`: abre `FilePicker.implementation` e persiste `item.update({ img })`.
  - `openEffectPicker` / `removeEffectInstance` / `[data-effect-instance-id]`: atualizam `system.effectInstances` com cópia profunda via `item.update`.
  - `applySuggestedPm`: grava `pmCalc.sugerido` em `system.pmCost`.
  - `attackWeapon` / `rollDamage`: delegam para `openAttackDialog` / `openManualDamageDialog` (geram rolagens e cards no chat).

## Verification & Tests

- [tests/EGM.md](../../tests/EGM.md) (`tests/validate-phase-a.py`): valida balanceamento Handlebars, chaves `ECHOES.*`/`TYPES.Item.*` em `lang/pt-BR.json` e todos os 7 campos obrigatórios de Dom em `gift.hbs`.
- [tests/unit/EGM.md](../../tests/unit/EGM.md): `stage67-ui-gifts-downed.test.mjs` valida campos de `gift.hbs` e ausência de campos legados em `manifestation.hbs`; `v201-pv-model-c-pm-calc-ux-fixes.test.mjs` valida remoção da dimensão Intensidade e presença da Calculadora de PM (`man-pm-calculator`, `man-apply-suggested-pm`) em `manifestation.hbs`.
- [tests/e2e/EGM.md](../../tests/e2e/EGM.md): `data-testid` críticos verificados em E2E: `weapon-lethality-preview`, `weapon-firearm-size`, `weapon-lethality-input`, `armor-physical-threshold-bonus`, `armor-mental-threshold-bonus`, `manifestation-sheet-body`, `man-pm-cost`, `man-add-effect`, `man-pm-calculator`, `man-apply-suggested-pm`.
