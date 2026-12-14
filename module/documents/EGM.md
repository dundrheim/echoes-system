# `module/documents` — EGM Contract

> **Peanuts (Resumo):** Subclasses nativas de Documentos do Foundry VTT v14 (`EchoesActor extends foundry.documents.Actor` e `EchoesItem extends foundry.documents.Item`) responsáveis por defaults de criação (`_preCreate`), governança por permissão e clamping não-curativo de PV (`_preUpdate`), sincronização de `prototypeToken.name` e montagem do contexto de rolagem (`getRollData`).

## Public Interface & Exports
| Arquivo | Símbolos Públicos | Responsabilidade |
|---|---|---|
| `echoes-actor.mjs` | `EchoesActor` (`_preCreate`, `_preUpdate`, `getRollData`) | Subclasse `Actor` registrada em `CONFIG.Actor.documentClass`: define imagem padrão, `prototypeToken` amigável/vinculado, `giftDegreeBudget` inicial (`0`) e PV inicial pelo Modelo C (PCs); aplica governança GM-only sobre `pvGmBonus`/`hp.base`/`level`/`giftDegreeBudget` e bloqueio de elevação não-GM de `tacticalAdvantage` / limpeza de `tacticalAnalysisLastTurnKey`, valida atributos/skills antes de clamp não-curativo de PV, sincroniza `prototypeToken.name` e expõe `getRollData()`. |
| `echoes-item.mjs` | `EchoesItem` (`_preCreate`, `_preUpdate`, `getRollData`) | Subclasse `Item` registrada em `CONFIG.Item.documentClass`: aplica ícone padrão por tipo (`ECHOES_CONFIG.defaultImages[data.type]`), aplica `enforceGiftDegreePolicy` e proteção de orçamento de Graus em Dons (`_preCreate`/`_preUpdate`) e anexa `data.actor = this.actor.getRollData()`. |

## Invariants & Rules (Hay)

- Criação com estados mentais ativos e alteração de `system.mentalHealth` exigem GM. As transições do jogo passam pelo serviço de saúde, com autoridade do GM ativo.

- `EchoesActor` limita a configuração do perfil defensivo ao GM e valida a estrutura e os IDs. `EchoesItem` reserva ao GM mudanças nas concessões de Penetração e Superar Imunidade de armas e Ataque Sobrenatural.

- **Lucidez:** `EchoesActor` autoriza configuração somente pelo GM. A primeira configuração em ficha existente exige máximo e saldo explícitos. Na criação nova sem versão de schema de origem, um máximo informado sem saldo inicia a reserva cheia. Dados importados com saldo explícito o preservam dentro dos limites. Aumentar o máximo conserva o saldo, reduzir o máximo ajusta o excesso e zerar a Lucidez por edição não altera `hp`, Guarda ou Downed.

- **Criação de arma avulsa:** `EchoesItem._preCreate` inicializa `system.attackModes` para classificação em armas novas sem perfil. Presets, cópias e dados legados mantêm a classificação de origem. Uma atualização não pode remover o campo ou devolver a arma classificada ao estado legado.
- **Defaults de Criação (`EchoesActor._preCreate`):**
  - Respeita cancelamento de `await super._preCreate(...)` (`if (allowed === false) return false`).
  - Substitui `img` ausente ou `"icons/svg/mystery-man.svg"` por `ECHOES_CONFIG.defaultImages.actor`.
  - Para `data.type === "character"`, se `!data.prototypeToken?.actorLink`, aplica `prototypeToken: { actorLink: true, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY }`.
  - Para `data.type === "character"`, calcula PV Modelo C (`v2.0.1`) via `calculateMaxPV({ fisico, espirito, bonusDons: 0, gmBonus })` (com `gmBonus = pvGmBonus + hp.modifier`) e inicializa `system.hp.value = pvModel.max` e `system.hp.base = pvModel.baseAuto` somente se estiverem `undefined` no payload.
  - Aplica todas as alterações via `this.updateSource(updates)`.
- **Defaults de Criação (`EchoesItem._preCreate`):**
  - Respeita `allowed === false` de `super._preCreate`.
  - Se `ECHOES_CONFIG.defaultImages[data.type]` existir e `data.img` estiver ausente ou igual a `"icons/svg/item-bag.svg"`, chama `this.updateSource({ img: defaultIcon })`.
- **Pipeline Ordenado de `EchoesActor._preUpdate(changed, options, user)`:**
  - A configuração do perfil defensivo é exclusiva do GM. O proprietário de um Agente pode atualizar `flags.echoes.disabledProtections` para Proteções manuais autorizadas no perfil. O GM pode alterar esse estado para Proteções manuais e de Manifestação em Agentes e NPCs. O vínculo com armadura lê `system.equipped` no item.
  - O GM pode editar diretamente a carga atual de armas até a CAP efetiva. Para outros usuários, `EchoesItem` aceita alterações de carga geradas pelas operações de consumo ou recarga do serviço de munição.
  1. **Renomeação segura:** chama `syncPrototypeTokenNameOnRename(changed, { currentName: this.name, isToken: Boolean(this.isToken) })` — atualiza `prototypeToken.name` apenas para World Actors (nunca tokens já em cena, e nunca sobrescrevendo `prototypeToken.name` explícito no mesmo update).
  2. **Bloqueio GM-only de PV máximo:**
     - `changed.system.pvGmBonus`: removido com `delete` se `!user?.isGM`; para GM, truncado para inteiro finito (fallback para `_source.system.pvGmBonus ?? 0`).
     - `changed.system.hp.base`: removido com `delete` se `!user?.isGM`; para GM, truncado com piso `RULES.hpMinMax` (`1`) em `npc` e `0` em `character` (fallback para `_source.system.hp.base ?? RULES.npcHpBaseDefault`).
  3. **Sanitização de Atributos e Skills ANTES do clamp de PV (`type === "character"`):**
     - Itera `ATTRIBUTE_IDS` e `SKILL_IDS` presentes em `changed.system.{attributes,skills}` e chama `enforceStatChangePolicy(...)` com `currentValue` de `this._source`, `isGM`, `creationMode` e orçamentos de `derived.progression` / `characterCreation`.
     - Se `!res.allowed`, reescreve o valor para `res.sanitizedValue`, garantindo: (a) valores excepcionais preexistentes do GM nunca são truncados ao salvar outros campos; (b) edições bloqueadas/inválidas nunca disparam redução colateral de PV.
     - *Comportamento verificável:* cada stat alterado é avaliado individualmente contra o snapshot `_source` original dentro do loop.
  4. **Clamping estritamente não-curativo de PV (somente sobre valores aceitos):**
     - **Invariante central:** aumentar `pvMax` **jamais** aumenta `hp.value`; apenas quando `curVal > nextMax` o hook grava `changed.system.hp.value = nextMax`.
     - Em `character`: executa somente se `physical`/`spirit` mudaram efetivamente (pós-sanitização) ou se `pvGmBonus`/`hp.modifier` constam em `changed`; usa `calculateMaxPV` somando `this.system.derived.hp.giftBonus`.
     - Em `npc`: executa quando `hp.base` ou `hp.modifier` constam em `changed.system.hp`, usando `nextMax = Math.max(RULES.hpMinMax, nextBase + nextMod + giftBonus)`.
     - O clamping após ativação/desativação/remoção de `gift`/`manifestation` ocorre complementarmente via hooks `updateItem`/`deleteItem` em [`module/main.mjs`](../EGM.md).
- **Contrato de `getRollData()`:**
  - `EchoesActor.getRollData()` parte de `super.getRollData()` e injeta `initiativeBonus`, `defenses`, `thresholds`, `hp`, `guard`:
    - `character`: lê de `this.system.derived.*` (fallbacks: `initiativeBonus = 0`, `defenses = { physical: { total: 9 }, mental: { total: 9 } }`, `thresholds` legados `{ major: 9, severe: 12, rupture: 15, moderate: 9, critical: 15 }`, `hp = this.system.hp`, `guard = this.system.guard`).
    - `npc`: `initiativeBonus = Number(this.system.initiativeBonus) || 0`, `defenses = this.system.defenses`, `thresholds = this.system.thresholds` (fonte bruta, sem bônus derivados de armadura/manifestação), `hp = derived?.hp ?? system.hp`, `guard = derived?.guard ?? system.guard`.
  - `EchoesItem.getRollData()` parte de `super.getRollData()` e adiciona `data.actor = this.actor.getRollData()` se o item estiver embutido em um `Actor`.

## Dependencies & System Boundaries
- **Consumidores (Inbound):**
  - [`module/main.mjs`](../EGM.md) registra `CONFIG.Actor.documentClass = EchoesActor` e `CONFIG.Item.documentClass = EchoesItem` no hook `init`.
  - Foundry VTT v14 core: ciclo CRUD de documentos, rolagem de iniciativa (`system.json`: `"2d10 + @initiativeBonus"`) e `Roll` com dados de Actor/Item.
  - [`module/sheets/`](../sheets/EGM.md) e [`module/services/`](../services/EGM.md) via `actor.update(...)`, `item.update(...)`, `Actor.create(...)`, `Item.create(...)` e `getRollData()`.
- **Dependências (Outbound):**
  - [`module/config.mjs`](../EGM.md): `ECHOES_CONFIG.defaultImages`.
  - [`module/constants.mjs`](../EGM.md): `ATTRIBUTE_IDS`, `SKILL_IDS`, `RULES`.
  - [`module/services/calculations.mjs`](../services/EGM.md): `calculateMaxPV`.
  - [`module/services/rolls.mjs`](../services/EGM.md): `enforceStatChangePolicy`.
  - [`module/services/rename-sync.mjs`](../services/EGM.md): `syncPrototypeTokenNameOnRename`.
  - Foundry VTT v14 globals: `foundry.documents.Actor`, `foundry.documents.Item`, `CONST.TOKEN_DISPOSITIONS`.
- **Fronteiras de Segurança/Permissão:**
  - `EchoesActor._preUpdate` valida contra o `user` real do Foundry (`user?.isGM`), impedindo que jogadores contornem travas de UI em `pvGmBonus`, `hp.base` ou limites convencionais de atributos/skills.
  - `EchoesItem` delega controle de acesso integralmente ao modelo de ownership nativo do Foundry.

## Side Effects & Persistence
- **`_preCreate`:** altera apenas o source pré-gravação via `this.updateSource(...)`.
- **`_preUpdate`:** muta o payload `changed` in-place antes do commit (removendo chaves proibidas, sanitizando stats, injetando `prototypeToken.name` e ajustando `changed.system.hp.value` quando necessário), sem disparar `this.update(...)` recursivo.
- **`getRollData`:** leitura pura sem persistência ou mutação de estado.
- **Discrepâncias observadas:** (1) `NpcData` permite `hp.base` com `min: 0` e `calculateNpcDerived` usa piso `0`, mas `_preUpdate` impõe piso `RULES.hpMinMax` (`1`) ao GM editar `hp.base` de NPC; (2) em `getRollData()`, o fallback de `character.thresholds` usa chaves legadas sem `lr`/`debilitating`, e `npc` retorna `this.system.thresholds` em vez de `this.system.derived?.thresholds`.

## Verification & Tests
- **Validação estrutural e unitários:**
  - `npm run validate` ([`tests/validate-phase-a.py`](../../tests/validate-phase-a.py)) — valida manifest `system.json` (`initiative: "2d10 + @initiativeBonus"`).
  - `npm run test:unit` (Vitest) — cobertura direta e correlata em [`tests/unit/`](../../tests/unit/EGM.md):
    - [`tests/unit/phase-a-stabilization-regressions.test.mjs`](../../tests/unit/phase-a-stabilization-regressions.test.mjs) (seção A4: testa diretamente `EchoesActor._preUpdate` com mocks Foundry v14 para rejeição não-GM, preservação de PV, clamp não-curativo e `pvGmBonus`)
    - [`tests/unit/phase-h1-compendiums-sorting-chat-rename.test.mjs`](../../tests/unit/phase-h1-compendiums-sorting-chat-rename.test.mjs) (`syncPrototypeTokenNameOnRename`)
    - [`tests/unit/v201-pv-model-c-pm-calc-ux-fixes.test.mjs`](../../tests/unit/v201-pv-model-c-pm-calc-ux-fixes.test.mjs) (`calculateMaxPV` Modelo C)
- **Testes E2E (Foundry VTT v14 + Playwright):**
  - `npm run test:e2e` — cenários em [`tests/e2e/`](../../tests/e2e/EGM.md):
    - [`tests/e2e/04-player-limited-permissions.spec.mjs`](../../tests/e2e/04-player-limited-permissions.spec.mjs)
    - [`tests/e2e/05-v03-gm-stats-consequences-gifts.spec.mjs`](../../tests/e2e/05-v03-gm-stats-consequences-gifts.spec.mjs)
    - [`tests/e2e/21-v201-pv-model-c-pm-calc-chat-ux.spec.mjs`](../../tests/e2e/21-v201-pv-model-c-pm-calc-chat-ux.spec.mjs)
