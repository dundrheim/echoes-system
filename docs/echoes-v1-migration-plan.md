# Plano de Migração e Arquitetura — Echoes v1.0.0 (Foundry VTT v14)

**Data de diagnóstico (G0):** 2026-11-30  
**Branch ativa:** `main`  
**Commit base / Checkpoint Git:** `a17a948` (tag `checkpoint-pre-v1.0`; tags anteriores preservadas: `v0.3.0`, `v0.4.0-alpha.1`, `checkpoint-pre-phase-h`, `checkpoint-pre-phase-e`)  
**Versão atual no repositório:** `0.4.0-alpha.1` (alvo técnico: `1.0.0-rc.1` em G5, com publicação somente após aprovação explícita do autor)  
**Instância Foundry VTT validada:** `14.371` em `http://localhost:30000` (mundo exclusivo de testes: `echoes-test`)  
**Backup pré-migração criado:** `/home/crw/.local/share/FoundryVTT/Backups/echoes-test-pre-v1.0-20261130-013432`  
**Baseline G0 verificada:** `27/27` validação estática PASS · `87/87` testes unitários Vitest PASS · `npm run test:e2e:check` PASS.

---

## 1. Diagnóstico Real da Base Existente (Pós-Fase H)

Funcionalidades da Fase H e Fases A–G já presentes e que serão **100% preservadas**:
- **3 Compêndios oficiais LevelDB (`packs/arsenal`, `packs/armors`, `packs/gear`)** e drag-and-drop para inventário (sem presets na criação de arma).
- **15 Skills canônicas** exibidas em ordem alfabética `pt-BR` via `module/services/rename-sync.mjs`.
- **Níveis de Experiência de Agente 1–10** (independentes da Classe/Patente MI13), liberdade extraordinária do GM (`>3`/`>5` e `>10`), propagação ao vivo de renomeação de Actor/Token (inclusive `prototypeToken.name`).
- **Chat Foundry v14 nativo** obedecendo `core.messageMode` (`public`, `gm`, `blind`, `self`) via `module/services/chat.mjs`.
- **Death Saves `1d20`** com rerolagem por **2 PD**, **Medicina Dif. 13**, **Painel Tático & Combat Tracker** (Fase F), **Dons múltiplos independentes com 30 efeitos + 7 Dimensões** (Fase E) e **Arena de Duelos Multiplayer** com segredo via `CONFIG.queries`, popups por Troca, modo Espectador e histórico narrativo (Fases G + H3).

---

## 2. Mudanças nos DataModels e Schema (`schemaVersion` 2 → 3 / `rulesSchemaVersion: 100`)

### 2.1. Campos comuns (`module/data/common-fields.mjs`)
- **Novo `createHealthSchemaField()` (`system.hp`):**
  - `base` (inteiro `>= 0`, inicial `3` em `character`, editável em `npc`)
  - `value` (inteiro `>= 0`, inicial `3`)
  - `modifier` (inteiro excepcional/GM, inicial `0`)
  - `max` calculado em `prepareDerivedData()` (`pvBase + maior bônus passivo de Dom increaseMaxHP + modifier`, nunca persistido em duas fontes conflitantes).
- **Novo `createGuardSchemaField()` (`system.guard`):**
  - `high` (booleano, inicial `true` = Guarda Alta; `false` = Guarda Aberta)
  - `ignoreGuard` (booleano configurável por criatura/GM, inicial `false`)
  - `lastChangedEventId` (string de idempotência)
- **Novo `createSequelasField()` (`system.sequelas`):**
  - Array de objetos tipados `{ id, description, kind: "physical"|"mental", source, active, penaltyMax: -2, attackId, createdAt, resolvedAt, notes }`.
- **Atualização de `createDownedSchemaField()` (`system.downed`):**
  - Preserva `active`, `lethal`, `reason` (`"hpZero" | "rupture" | "manual" | ...`), e adiciona `cause` e `eventId`.
- **Atualização de `createCriticalInjuriesField()` (`system.criticalInjuriesPending`):**
  - Mantém compatibilidade com pendências existentes e passa a representar pendências de avaliação de **Ferimento Permanente** após **Ruptura** ou **Downed** (1 pendência por evento de queda).
- **Preservação temporária de `system.wounds` (leitura/migração):**
  - Mantido no schema apenas como campo legado de leitura/migração + `migration.needsHpMigration` (`BooleanField`, inicial `false`) para nunca apagar dados de fichas v0.3 com ferimentos ocupados antes da revisão do GM.

### 2.2. CharacterData (`module/data/actor-character.mjs`) e NpcData (`module/data/actor-npc.mjs`)
- **Limiares v1.0 (sem `light` operacional):**
  - **Maior** (`major`): `9 + Físico/Espírito + armadura/mods` → `−1 PV`
  - **Severa** (`severe`): `12 + Físico/Espírito + armadura/mods` → `−2 PV + Sequela`
  - **Ruptura** (`rupture`): `15 + Físico/Espírito + armadura/mods` → `Downed imediato` (armadura aumenta o número do limiar, mas nunca absorve/rebaixa Ruptura após atingida)
  - Em `NpcData`, `thresholds.{physical,mental}` adota `{ major, severe, rupture }` (com `migrateData` preservando `moderate -> major`, `severe -> severe`, `critical -> rupture` em leitura) e `hp` editável livremente pelo GM (incluindo Figurantes com PV configuráveis, preservando `npc.resistance` legado como metadado de referência na migração assistida).

### 2.3. Efeito #31 na Biblioteca de Dons (`module/services/effects-catalog.mjs`, `module/services/modifiers.mjs`)
- Adiciona `increaseMaxHP` (**Ampliar Pontos de Vida**) na categoria `amplificationResistance` (total `31` efeitos canônicos: `9 + 8 + 6 + 8`).
- Intensidades: `minor (+1 PV)`, `major (+2 PV)`, `extreme (+3 PV)`.
- Custos experimentais parametrizados em `module/constants.mjs` (`RULES.increaseMaxHpPmCosts: { minor: 3, major: 7, extreme: 12 }`), já incluindo ativação passiva (sem cobrança passiva dupla).
- Regra de não-cura: ativar/desativar o Dom altera apenas `hp.max` (com clamp de `hp.value <= hp.max` ao reduzir máximo), **nunca** curando PV automaticamente ao ativar.

---

## 3. Estratégia de Migração Segura e Idempotente (G1)

- **`module/services/migrations.mjs` (`migrateWorldToV1`):**
  1. **Actors sem consequências ocupadas (`wounds.{light,moderate,severe}.occupied === false`):** inicializam `hp.base = 3` (ou valor compatível), `hp.value = derivedMax`, `guard.high = true`, `sequelas = []`, `needsHpMigration = false`, `schemaVersion = 3`. Dons, níveis, inventário e atributos permanecem intactos.
  2. **Actors COM consequências ocupadas (ou NPCs Figurantes legados):** copiam integralmente `wounds` e `npc.resistance` para `flags.echoes.legacyConsequenceBackup`, marcam `system.migration.needsHpMigration = true` e **bloqueiam aplicação automática de dano v1.0** até revisão no **Assistente de Migração do GM** (`openLegacyHpMigrationWizard`).
  3. **Mensagens de chat históricas:** jamais são reprocessadas ou adulteradas.
  4. **Idempotência:** executar a migração duas vezes gera exatamente `0` gravações na segunda passada.

---

## 4. Plano de Execução por Gates e Arquivos Afetados

| Gate | Escopo | Principais Arquivos Criados / Alterados |
|---|---|---|
| **G0** | Diagnóstico, checkpoint Git, backup `echoes-test`, baseline e plano | `docs/echoes-v1-migration-plan.md` |
| **G1** | Núcleo PV únicos, Limiares Maior/Severa/Ruptura, Sequelas, Downed/Ferimento Permanente, remoção de mitigação por PD, Efeito #31 (`increaseMaxHP`), assistente de migração e atualização de ficha PC/NPC (4 abas preservadas) | `module/constants.mjs`, `module/data/{common-fields,actor-character,actor-npc}.mjs`, `module/services/{calculations,consequences,effects-catalog,modifiers,determination,migrations}.mjs`, `module/sheets/{character-sheet,npc-sheet}.mjs`, `templates/actor/{npc,parts/character-header,parts/consequences}.hbs`, `templates/dialogs/apply-consequence.hbs`, `templates/chat/{consequence-card,attack-card}.hbs`, `lang/pt-BR.json`, `styles/actor-character.css`, novos testes unitários + E2E |
| **G2** | Guarda Alta universal (switch exato Alta/Aberta), Ataque Inconsequente (setting `recklessAttackBonus`, default `+2`), Críticos naturais `2d6` (`6,6` = `+1d6` contextual / `1,1` = falha automática + complicação; setting experimental `+2d6`) | `module/constants.mjs`, `module/services/{rolls,combat,consequences}.mjs`, `module/ui/dialogs.mjs`, `module/main.mjs`, `templates/dialogs/{attack,roll-test}.hbs`, `templates/chat/{roll-card,attack-card,damage-card}.hbs`, `lang/pt-BR.json`, novos testes unitários + E2E |
| **G3** | (1) Menu de contexto GM `Rerrolar (GM)` via hook v14 `getChatMessageContextOptions` com auditoria e política segura `Comparar` vs `Substituir e reconciliar`; (2) Ataque sem alvo → card com botão único `Rolar dano` (snapshot, `Shifts +0`, reserva de `6,6`, bloqueio em `1,1`); (3) Drag de arma embutida na Hotbar via `hotbarDrop` criando Macro de ataque por UUID | `module/services/{chat-reroll,hotbar,combat}.mjs`, `module/main.mjs`, `templates/chat/{attack-card,damage-card,roll-card}.hbs`, `styles/chat.css`, `lang/pt-BR.json`, novos testes unitários + E2E (2 sessões) |
| **G4** | Duelos 10 Momentum, estágios não cumulativos `+1` (`3–4`) / `+2` (`5–9`) na Troca seguinte, remoção do bônus antigo de 3 Momentum, setting `duel.tensionLimit` (`6` default / `9` experimental com snapshot por duelo), integração `6,6` (`+1d6` na Troca) e `1,1`, Golpe Decisivo integrado ao motor PV/Ruptura e reconciliação de GM reroll | `module/constants.mjs`, `module/services/{duel-engine,duel-controller,chat-reroll}.mjs`, `module/ui/duel-app.mjs`, `module/main.mjs`, `templates/dialogs/duel-arena.hbs`, `templates/chat/duel-card.hbs`, `styles/duel.css`, `lang/pt-BR.json`, novos testes unitários + E2E multiplayer (GM + 2 jogadores + espectador) |
| **G5** | Ajuste final e verificação CSS do ícone de coração Death Save (100%, 125% e janela estreita), regressão total A–H + v1.0, atualização de `README.md`, `CHANGELOG.md`, `tests/MANUAL-SMOKE-TESTS.md`, relatório comparativo Tensão 6 vs 9, build `v1.0.0-rc.1` ZIP validado | `styles/actor-character.css`, `system.json`, `package.json`, `module/constants.mjs`, `scripts/build-release.mjs`, `README.md`, `CHANGELOG.md`, `tests/MANUAL-SMOKE-TESTS.md`, `docs/echoes-v1-validation-report.md` |

---

## 5. Riscos Identificados e Mitigações

1. **Perda de dados em fichas v0.3 com ferimentos ocupados:** mitigado por backup automático em `flags.echoes.legacyConsequenceBackup`, trava `needsHpMigration` e assistente manual de revisão do GM.
2. **Dupla aplicação de dano/PV/Guarda/Sequela/Momentum:** mitigado por `eventId` único persistido em flags de `ChatMessage` e no registro do alvo/duelo, com validação autoritativa e botões bloqueados após efetivação.
3. **Hook de menu de contexto do chat no Foundry v14 (`getChatMessageContextOptions`):** validado na documentação oficial v14 e será verificado em execução real no Foundry `14.371`, preservando todas as opções nativas e bloqueando execução por não-GM tanto na UI quanto no handler.
4. **Reroll GM em cards com efeitos já aplicados:** política rigorosa — suporta reconciliação segura apenas onde a reversão/reaplicação é determinística e rastreável (PV/Sequela/Guarda, Death Saves, Duelo); onde não houver snapshot completo (ex.: mensagens externas ou legadas), oferece exclusivamente `Apenas comparar` e bloqueia substituição com justificativa explícita.
5. **Compêndios LevelDB (`packs/`):** o Foundry em execução compacta arquivos `.ldb/.log` via symlink; manter `packs-src/*.json` como fonte de verdade e recompilar `packs/` limpos no gate G5 antes de gerar o ZIP `v1.0.0-rc.1`.
