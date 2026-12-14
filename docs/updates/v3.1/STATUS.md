# Progresso v3.1

| Módulo | Status | Evidência |
|---|---|---|
| B0 | Concluído | Auditoria aprovada. M1–M8 verificados na base v3.0. Catálogo com 15 IDs e presets correspondentes e sete âncoras de dano/LET confirmadas. |
| B0.1 | Concluído | Checkpoint `137a4da` e protótipo `d581639` em `feature/v3.1`. Bancos LevelDB locais, capturas e configuração de agentes ficaram fora dos commits. |
| B0.2 | Concluído | Pacote modular sincronizado com a Rev12. Consulte [TESTES.md](TESTES.md) e [PINS.md](PINS.md). |
| B1.1 | Concluído no recorte | Catálogo e classificação, modos de armas e de Ataque Sobrenatural, validação de fonte e snapshots. **PASS** 239 unitários (230 do baseline e 9 regressões), 27 validações estruturais, sintaxe e diff. E2E **PENDENTE** por `wrong_world`. |
| B1.2 | Concluído no recorte | VIT no campo legado `hp`. LUC independente e configurável pelo GM. P01 segue aberto para fórmula, marcos, inicialização automática de LUC legada e Ampliar Lucidez. Evidência na seção B1.2. |
| B2 | Recorte independente implementado | Afinidades, Penetração, Guarda e VIT no fluxo de combate. P02 mantém pendentes os casos de VIT descritos em B3. |
| B3 | Recorte independente implementado | Desgaste explícito de Lucidez, Colapso, Sequela Mental obrigatória, Forçar o Limite e painel de saúde. Evidência na seção B3. |
| B3.1 (Design Lab) | Concluído e homologado | Protótipo v3.1 (commit `5394691` + adendo local) homologado visualmente pelo GM. 24 SVGs Lucide locais, grid 12 cols, pílulas LR, Passivas horizontais, botão Tática popover, Guarda Inquebrável e 5 abas. |
| B3.1 (Foundry) | Concluído no recorte | UX v3.1 integrada no Foundry VTT v14 (`assets/icons/lucide/`, `lucide-icons.mjs`, `health.mjs`, `character-sheet.mjs`, templates e `actor-character.css`), preservando B2/B3 e regras mecânicas. Evidência na seção B3.1 (Foundry). |
| B4.1 | Concluído no recorte | Manifestações independentes de munição (§§6.1–6.3 + depreciação incremental não destrutiva): 43 efeitos canônicos, projeção defensiva, Guarda Inquebrável, Regeneração, concessões ofensivas e fail-closed. Evidência na seção B4.1. |
| B6 | Concluído no recorte | Infraestrutura central de munição (`ammunition.mjs`), schemas aditivos em `weapon`/`gear`, consumo 1/ação, recarga com descarte parcial, snapshots de munição especial sem bônus de dano, trava de concorrência, fail-closed em `_preCreate/_preUpdate` e migração idempotente. Evidência na seção B6. |
| B4.2 | Concluído no recorte | Manifestações dependentes de munição sobre `B6` (`fastReload` 3/6 PM, `expandedCapacity` +2 CAP / 3 PM, `manifestedAmmo` 4 PM; sem `Munição Infinita`), economia de recarga 1×/turno, segurança fail-closed e UI. Evidência na seção B4.2. |
| B5 | Concluído no recorte | Arsenal expandido (56 perfis canônicos, 7 âncoras `†`, 26 perfis de munição sobre `B6`), compêndio `arsenal.json` (52 entradas: 51 concretas + 1 `Ataque Sobrenatural Modular`), projeções de Dons, segurança fail-closed e migração idempotente. Evidência na seção B5. |
| B7 | Concluído no recorte | Equipamentos defensivos (§10): 9 presets canônicos, `armors.json` (10 entradas preservando 4 `_id`s legados), máximo 1 armadura física, Relíquias/fontes sobrenaturais, sem duplicação de LR legado, fail-closed e migração idempotente. Evidência na seção B7. |
| B8 | Concluído no recorte | Duelos v3.1 sem Tensão e com LUC voluntária, feedback qualitativo de afinidades sem segredos, card narrativo de Colapso, botão manual/popup de Aflição, 10 munições em `gear.json`, remoção visual de efeitos legado, `damageTags` em Ataque Sobrenatural e ajustes UX solicitados. Evidência na seção B8. |
| B9 | Concluído no recorte | Ficha de NPC v3.1 (cabeçalho herói, barras segmentadas VIT/LUC, 4 cards de métricas com pílulas LR compactas, 5 abas `Principal`/`Proteções`/`Inventário`/`Saúde`/`Descrição`, ataques/capacidades/traços/testes genéricos), schema aditivo de bestiário e reconciliação global de migrações idempotente (`migrateWorldToV31`, `auditWorldV31Migration`). Evidência na seção B9. |
| B9.1 (Design Lab) | Concluído e aplicado | Redesign da ficha de NPC v3.1 homologado no Design Lab (`677086c`, `df31d52`) e aplicado na produção (`echoes-actor.mjs`, `npc-sheet.mjs`, `npc.hbs`, `actor-character.css`, `pt-BR.json`): Lucidez padrão `3/3` em novos NPCs, microbarras 3px VIT/LUC, 4 cards DEF/LR com pílulas, painel operacional 2×3 (Guarda Inquebrável por clique direito GM), Sequelas compactas sem mapa corporal, 5 abas (`Principal`, `Dons` com Biblioteca de Manifestações, `Proteções`, `Inventário` sem Dons, `Descrição` com Cicatrizes Permanentes), Teste Geral editável e edição inline de Testes Notáveis. **PASS** `npm run validate` (27/27) e `npm run test:unit` (51/51 arquivos, 332/332 testes). |

## Baseline

| Comando | Resultado |
|---|---|
| `npm run test:unit -- --reporter=dot --no-cache` | **PASS**, 230 testes em 39 arquivos. |
| `npm run validate` | **PASS**, 27 verificações estruturais. |
| `git diff --check` e `git diff --cached --check` | **PASS**. |
| `npm run test:e2e:check` | **FAIL** (`wrong_world`). Mundo ativo `modules`, mundo de teste esperado `echoes-test`. |
| Playwright E2E | **PENDENTE** pela trava de mundo. |

## Mapa de integração

- **B1.1:** `module/constants.mjs`, schemas de itens, `module/services/combat.mjs`, `module/services/gifts.mjs`, diálogo de ataque e snapshots. O código v3.0 já seleciona DEF e LR por natureza. O novo catálogo de tipos e propriedades é independente desse seletor.
- **B1.2/B2/B3:** `actor-character.mjs`, `actor-npc.mjs`, `consequences.mjs`, `mental-health.mjs` e `health.mjs`. O campo legado `hp` recebe dano convencional físico e mental. O fluxo do GM aplica desgaste de LUC e condições de cena. Em Debilitante Mental, o card aplica Colapso e Sequela obrigatória em um evento.
- **B3.1 (Foundry):** Implementação no Foundry da UX homologada no Design Lab (grid 12 colunas, pílulas de LR, Guarda Inquebrável, Passivas horizontais, Tática popover e 5 abas).
- **B4.1 → B6 → B4.2 → B5:** `B4.1` implementa Manifestações independentes de munição e depreciação incremental. `B6` centraliza consumo, recarga, `CAP`, snapshots e migração incremental de munição/armas em serviços reutilizáveis, validados em subconjunto representativo de armas existentes. `B4.2` implementa as Manifestações de recarga/munição diretamente sobre `B6`, sem duplicação. `B5` reconcilia os 56 perfis, 7 âncoras e compêndio definitivo sobre os schemas finais.
- **B7 → B8 → B9:** `B7` integra equipamentos defensivos e migração de armaduras; `B8` atualiza Duelos, Investigação e Off-Time; `B9` consolida Bestiário, reconciliação global de migrações, auditoria e regressão final (`B1–B8`).

O próximo passo do roadmap é [B9 — Bestiário e reconciliação final](B09-migration.md) (não iniciado automaticamente).

## Evidência de B1.2

- A VIT preserva o máximo derivado e os ajustes legados. A LUC começa sem configuração e aceita saldo e máximo explícitos pelo GM, inclusive acima do teto natural quando configurados como override. Dano e edição da LUC mantêm fluxos independentes.
- `npm run test:unit -- --reporter=dot --no-cache tests/unit/v31-b1-vitality-lucidity.test.mjs tests/unit/stage2-unified-attack-damage-card.test.mjs tests/unit/combat-duel-ux-improvements.test.mjs tests/unit/phase-a-stabilization-regressions.test.mjs` passou com 23 testes.
- `npm run test:unit -- --reporter=dot --no-cache` passou com **247 testes em 41 arquivos**, incluindo oito regressões novas.
- `npm run validate` passou com **27 verificações**. `node --check`, `git diff --check` e `git diff --cached --check` passaram.
- `npm run test:e2e:check` retornou `wrong_world`. E2E **PENDENTE**. O mundo ativo é `modules` e o esperado é `echoes-test`.

## Evidência de B2

- **Correção da Rev12 §5.1:** o card do Golpe Debilitante contra `testerson` foi conferido em uma cópia somente para leitura dos dados de `echoes-test`. A escopeta legada tinha BA na munição carregada e nenhum modo de ataque. Como a mesclagem exigia um modo, o snapshot saiu sem BA e o resolvedor ignorou a imunidade configurada no NPC.
- O snapshot agora preserva a classificação explícita da munição. A imunidade total preserva VIT e Guarda e cancela as consequências. Os ataques multitag usam o dano integral com as afinidades das tags restantes. A aplicação consulta a defesa atual do alvo e usa as escolhas ofensivas do snapshot, incluindo a munição registrada em cards pendentes sem modo.
- O card de acerto anulado usa a mesma reação narrativa para GM e jogador. A revelação mecânica fica a cargo do GM durante a investigação.
- **PASS** 339 testes unitários e 27 validações estruturais. As regressões incluem crítico com LET e Shifts, alvo tardio, imunidades total e parcial, Penetração, Superar Imunidade e aplicação em Agentes e NPCs. Card validado em Chromium offline com o Handlebars do Foundry, para GM e jogador. E2E com gravação no mundo **PENDENTE**.
- O perfil defensivo e as concessões ofensivas usam dados configurados pelo GM. Veja o [exemplo em B02](B02-combat.md). Os parâmetros de LR e Vulnerabilidade permanecem em playtest (P07).
- O recorte de combate bloqueia a aplicação de R13/R14 até o fluxo de saúde e as decisões aplicáveis de P02. O bloqueio é apresentado no card e revalidado na aplicação.
- `npm run test:unit -- --reporter=dot --no-cache` passou com **259 testes em 42 arquivos**, incluindo 12 regressões novas. `npm run validate` passou com **27 verificações**. Sintaxe e checks de diff passaram.
- `npm run test:e2e:check` retornou `wrong_world` com `modules` no lugar de `echoes-test`. E2E **PENDENTE**.

## Evidência de B3

- Desgaste explícito pelo GM ativo, Teste de Colapso em d20, RollTable narrativa de Aflições e Quebra de Moral privada de figurantes. O encerramento de cena por ator expira as condições e conserva recursos e ferimentos.
- Forçar o Limite reutiliza a rerrolagem e o snapshot existentes. Custa 2 LUC por teste ou ataque elegível e é gratuito com Virtude. P03 suspende o último gasto quando Aflito pode incapacitar o ator durante a rerrolagem.
- Debilitante Mental aplica Colapso e Sequela obrigatória uma única vez. P02 mantém pendentes o saldo de VIT desse Debilitante e a consequência de ataque Mental não debilitante que zera VIT. O GM informa manualmente o desgaste direto até a definição de gatilhos, valores e agrupamento no P04.
- Proteções e Saúde fica em Estatísticas no PC e na ficha completa do NPC, com mapa humanoide opcional no NPC. O GM edita defesas naturais e Guarda Inquebrável. Equipamentos e Manifestações usam os documentos de origem. Seus fluxos de ativação e duração continuam vinculados a B4 e B7. Duelos e Off-Time seguem em B8.
- `npm run test:unit -- --reporter=dot --no-cache` passou com **271 testes em 43 arquivos**, incluindo 12 regressões novas. `npm run validate` passou com **27 verificações**. Sintaxe e checks de diff passaram.
- `npm run test:e2e:check` retornou `wrong_world`. E2E e verificação visual no Foundry **PENDENTES**. Mundo ativo `modules`, mundo isolado esperado `echoes-test`.

## B3.1 — Design Lab: homologação de UX da v3.1

- **Escopo estritamente isolado:** nenhuma alteração foi feita no código de produção do Foundry (`module/`, `templates/`, `styles/`, `lang/`, `system.json`, `package.json`).
- **Assets Lucide locais (`design-lab/assets/icons/lucide/`):** 24 SVGs oficiais (15 tipos de dano `CT`..`EC` + 12 elementos de interface com deduplicação) e `LICENSE` ISC preservada, compilados em `design-lab/lucide-icons.js` (`window.ECHOES_LUCIDE`) sem CDN.
- **Verificações executadas após polimento Unslop:**
  - `node --check design-lab/lucide-icons.js design-lab/mock-data.js design-lab/phase2-views.js design-lab/app.js` -> **PASS**.
  - Playwright no Design Lab (`verify-lab.mjs`): pílulas de LR por escopo Física/Mental/Ambas, adição/edição/remoção de afinidade manual atualizando imediatamente as pílulas no cabeçalho, ausência de Sequelas no cabeçalho e Cicatrizes na Bio, aba `Saúde` sem mapa corporal SVG, clique direito em `Guarda Inquebrável` (GM vs Jogador), 8 cenários v3.1, preservação de `v3.0` e `v2.1.0`, e responsividade `960px` / `680px` -> **ALL PLAYWRIGHT CHECKS PASSED**.
  - `npm run validate` -> **27 PASS, 0 WARN, 0 FAIL**.
  - `npm run test:unit -- --reporter=dot --no-cache` -> **43 passed (43), 271 passed (271)**.
- **Evidências visuais para homologação do GM (`docs/evidence/v3.1-design-lab/`):**
  - `01-v31-overlapping-header-stats.png`
  - `02-v31-tab-protections.png`
  - `03-v31-tab-health.png`
  - `04-v31-creature-pills-960.png`
  - `05-v31-creature-pills-680.png`
  - `06-v31-afflicted.png`
  - `07-v31-unbreakable-guard.png`

## Evidência de B3.1 (Foundry)

- **Ícones Lucide locais e helpers:** `assets/icons/lucide/` (24 SVGs + `LICENSE`), `module/ui/lucide-icons.mjs` e helpers Handlebars (`echoesLucide`, `echoesDamageIcon`, `echoesElementIcon`) em `module/main.mjs`, sem CDN.
- **Cabeçalho PC v3.1 e Popover Tática:** `templates/actor/parts/consequences.hbs` (ramo PC em grid 12 colunas com Perfis Físico/Mental, pílulas de sub-limiar de LR por escopo, barras segmentadas de Vitalidade e Lucidez, Passivas horizontais e células Guarda/Guarda Inquebrável, Status e Death Save; ramo NPC preservado) e `templates/actor/parts/character-header.hbs` (botão Tática com popover de Vantagem Tática + acesso ao Painel Tático).
- **Sequelas na Bio e Aba Proteções (5 abas):** `templates/actor/parts/character-bio.hbs` exibe Sequelas Ativas fora de `LIMITED`; `templates/actor/parts/character-protections.hbs` e `module/ui/health.mjs` (`buildLrSubthresholdPills`, `prepareProtectionsTabData`, `saveManualAffinity`, `deleteManualAffinity`) consolidam Proteções, Vulnerabilidades e Imunidades sem duplicar `affinities.mjs`; `templates/actor/parts/character-inventory.hbs` exibe chips de dano nas armas.
- **Ativar/desativar Proteções (R23):** na aba Proteções do Agente, o proprietário pode alternar equipamentos, Manifestações passivas elegíveis e Proteções manuais autorizadas no editor do GM. A ficha mantém visíveis as Proteções inativas e recalcula as pílulas de LR quando o estado muda.
- **PASS** 342 testes unitários e 27 validações estruturais. O Chromium offline confirmou o controle acessível nos dois estados e a mesma reação narrativa no card de GM e jogador. E2E com gravação no mundo **PENDENTE**.
- `npm run validate` -> **27 PASS, 0 WARN, 0 FAIL**.
- `npm run test:unit -- --reporter=dot --no-cache` -> **44 passed (44), 276 passed (276)**.
- `git diff --check` -> **PASS**.
- E2E e inspeção visual ao vivo no Foundry **PENDENTES** (B4.1 concluído posteriormente).

## Evidência de B4.1

- **Constantes e Catálogo (§§6.1–6.3):** `module/constants.mjs`, `module/services/effects-catalog.mjs` e `module/services/gifts.mjs` expandidos para **43 efeitos canônicos** (`16 + 13 + 6 + 8`) com Proteções Comum/Exótica (`+1/+2/+4`, `2/3/6` e `1/2/4` PM/tipo), Imunidades Comum/Exótica (`12/8` PM/tipo), Penetração (`4` PM/origem), Superar Imunidade (`8` PM), Regeneração (`3/6/12` PM sem dupla cobrança passiva), Guarda Inquebrável, Vulnerabilidade (`0` PM sem reembolso), `imbueAttack` e `alterDamageType`, além de depreciação incremental não destrutiva (`strengthenThresholds`, `specialResistance`, `immunity`).
- **Projeção Defensiva, Combate e Segurança:** `module/services/affinities.mjs` (`collectManifestationDefensiveAffinities`, `hasUnbreakableGuard`, `resolveActorRegeneration`, `computeRegenerationTick`), `module/services/attack-modes.mjs` (`collectOffensiveManifestationGrants`, `applyOffensiveManifestationEffectsToAttackMode`, extensão fail-closed de `getAttackGrants` para `EchoesItem`) e `module/services/combat.mjs` (sem soma dupla com `strengthenThresholds` em ataques classificados).
- **UI, Ficha e i18n:** `module/ui/health.mjs`, `module/sheets/character-sheet.mjs`, `module/ui/effect-picker.mjs`, `templates/dialogs/effect-picker.hbs`, `module/sheets/item-sheet.mjs`, `templates/item/manifestation.hbs` e `lang/pt-BR.json`.
- `npm run validate` -> **27 PASS, 0 WARN, 0 FAIL**.
- `npm run test:unit -- --reporter=dot --no-cache` -> **45 passed (45), 286 passed (286)** (incluindo `tests/unit/v31-b41-manifestations.test.mjs`).
- `git diff --check` -> **PASS**.
- E2E e verificação visual no Foundry **PENDENTES** (`B6` e `B4.2` não iniciados).

## Evidência de B6

- **Constantes, Schemas e Serviço Central:** `module/constants.mjs` (`AMMO_CATEGORIES`, `AMMO_SPECIAL_TYPES`, `AMMO_SPECIAL_PRESETS`, `DEFAULT_WEAPON_AMMO_PROFILES`), `module/data/item-weapon.mjs` (`attackModes[].usesAmmo`, `ammo`), `module/data/item-gear.mjs` (`ammo`) e `module/services/ammunition.mjs` (`resolveSpecialAmmoPreset`, `getWeaponAmmoConfig`, `doesAttackModeUseAmmo`, `evaluateWeaponAmmoForAttack`, `buildLoadedAmmoSnapshot`, `applyLoadedAmmoToAttackSnapshot`, `findCompatibleAmmoItems`, `planWeaponAmmoConsumption`, `planWeaponReload`, `hasPrivilegedAmmoGrants`, `isAuthorizedWeaponReloadUpdate`, `withWeaponAmmoLock`, `consumeWeaponAmmo`, `reloadWeapon`).
- **Combate, Segurança e Migração:** `module/services/combat.mjs` (bloqueio em carga 0 para modos dependentes, consumo pós-rolagem de 1 unidade sob `withWeaponAmmoLock`, merge de `loadedSnapshot` no snapshot do ataque e preservação de rerrolagem/dano manual/trocas de duelo), `module/services/attack-modes.mjs` + `module/documents/echoes-item.mjs` (validação fail-closed de `gear` especial e `loadedSnapshot`), e `module/services/migrations.mjs` (`buildV31AmmoMigrationUpdate` idempotente).
- **UI, Templates e i18n:** `module/ui/dialogs.mjs` (`chooseWeaponAttackMode`, `openAttackDialog`, `openReloadWeaponDialog`), `module/sheets/character-sheet.mjs`, `module/sheets/item-sheet.mjs`, `templates/dialogs/attack.hbs`, `templates/chat/attack-card.hbs`, `templates/actor/parts/character-inventory.hbs`, `templates/item/weapon.hbs`, `templates/item/gear.hbs` e `lang/pt-BR.json` (`ECHOES.Ammo.*`).
- `npm run validate` -> **27 PASS, 0 WARN, 0 FAIL**.
- `npm run test:unit -- --reporter=dot --no-cache` -> **46 passed (46), 294 passed (294)** (incluindo `tests/unit/v31-b6-ammunition.test.mjs`).
- `git diff --check` -> **PASS**.
- E2E e verificação visual no Foundry **PENDENTES** (`B4.2` concluído posteriormente).

## Evidência de B4.2

- **Catálogo e Constantes (§7):** `module/constants.mjs` e `module/services/effects-catalog.mjs` expandidos para **46 efeitos canônicos** (`16 + 15 + 6 + 9`) com `fastReload` (Menor — Recarga Rápida / Movimento 3 PM; Maior — Recarga Instantânea / Ação Livre 1×/turno 6 PM), `expandedCapacity` (+2 CAP não cumulativo, 3 PM) e `manifestedAmmo` (dispensa reserva mantendo ação de recarga, 4 PM), sem `Munição Infinita`.
- **Serviços Centrais, Combate e Segurança:** `module/services/ammunition.mjs` (`resolveActorWeaponAmmoManifestations`, `resolveEffectiveReloadActionCost`, `buildManifestedAmmoSnapshot`, validação fail-closed de snapshots `manifestation:<itemId>:<effectId>` em `isAuthorizedWeaponReloadUpdate`), `module/services/tactics.mjs` (`freeReloadUsed` por turno com `resetTurnResources`), `module/services/attack-modes.mjs` (`getAttackGrants` fail-closed para os 3 efeitos) e `module/services/combat.mjs`.
- **UI, Fichas e i18n:** `module/ui/dialogs.mjs` (`openReloadWeaponDialog` com opções manifestadas e exibição de custo efetivo), `module/sheets/character-sheet.mjs`, `module/sheets/item-sheet.mjs`, `templates/item/manifestation.hbs` e `lang/pt-BR.json`.
- `npm run validate` -> **27 PASS, 0 WARN, 0 FAIL**.
- `npm run test:unit -- --reporter=dot --no-cache` -> **47 passed (47), 300 passed (300)** (incluindo `tests/unit/v31-b42-ammo-manifestations.test.mjs`).
- `git diff --check` -> **PASS**.
- E2E e verificação visual no Foundry **PENDENTES** (`B5` não iniciado).

## Evidência de B5

- **Constantes, 56 Perfis e Compêndio (§§8–9):** `module/constants.mjs` (`ANCHOR_WEAPON_PRESET_IDS`, `WEAPON_PRESET_ALIASES`, `SUPERNATURAL_SOURCE_TYPES`, `resolveWeaponPresetId`, 26 entradas em `DEFAULT_WEAPON_AMMO_PROFILES`), `module/services/ranges.mjs` (`DEFAULT_WEAPON_PRESETS` com 56 perfis canônicos + `SUPERNATURAL_ATTACK_PRESETS` com 5 presets modulares e 7 âncoras `†` preservadas), `packs-src/arsenal.json` (52 entradas: 51 armas/ataques concretos preservando os 15 `_id`s legados + 1 `Ataque Sobrenatural Modular` `echWpnSupernat01`) e `scripts/build-packs.mjs` (`arsenal: 52`).
- **Ataque Sobrenatural Modular, Projeções e Segurança (§9.1):** `module/data/item-weapon.mjs` (`system.supernatural`), `module/services/attack-modes.mjs` (`findSupernaturalAttackInstances`, `findSupernaturalAttackInstance`, `buildSupernaturalAttackWeapon`, `resolveSupernaturalAttackSource`, `collectActorSupernaturalAttackProjections`, extensão de `getAttackGrants`), `module/documents/echoes-item.mjs` (fail-closed em `_preCreate`/`_preUpdate`), `module/services/gifts.mjs`, `module/services/combat.mjs`, `module/ui/dialogs.mjs`, `module/services/migrations.mjs` (`buildV31ArsenalMigrationUpdate` idempotente).
- **Fichas, Templates e i18n:** `module/sheets/character-sheet.mjs` (`supernaturalProjections`, badge não autorizado), `module/sheets/item-sheet.mjs` (`applySupernaturalPreset`, preset em `supernaturalAttack`), `module/services/effects-catalog.mjs`, `templates/actor/parts/character-inventory.hbs`, `templates/item/weapon.hbs`, `templates/item/manifestation.hbs` e `lang/pt-BR.json` (`ECHOES.SupernaturalAttack.*`).
- `npm run validate` -> **27 PASS, 0 WARN, 0 FAIL**.
- `npm run test:unit -- --reporter=dot --no-cache` -> **48 passed (48), 307 passed (307)** (incluindo `tests/unit/v31-b5-arsenal.test.mjs`).
- `git diff --check` -> **PASS**.
- E2E e verificação visual no Foundry **PENDENTES** (`B8` não iniciado).

## Evidência de B7

- **Constantes, Schemas e Compêndio (§10):** `module/constants.mjs` (`DEFENSIVE_EQUIPMENT_PRESETS` com os 9 equipamentos §10 e `LEGACY_ARMOR_COVERAGE_TO_TAGS`), `module/data/common-fields.mjs` (`createItemDefensiveAffinitiesField`), `module/data/item-armor.mjs` (`isPhysicalArmor`, `defensiveAffinities`, `unbreakableGuard`), `module/data/item-gear.mjs` (`defensiveAffinities`, `unbreakableGuard`), `packs-src/armors.json` (10 entradas preservando os 4 `_id`s legados) e `scripts/build-packs.mjs` (`armors: 10`).
- **Serviços, Segurança e Migração:** `module/services/affinities.mjs` (`getActivePhysicalArmor`, `getActiveDefensiveEquipmentItems`, `planPhysicalArmorEquipUpdates`, `collectEquipmentDefensiveAffinities`, `getItemDefensiveGrants`, extensão de `collectDefensiveAffinities` e `hasUnbreakableGuard`), `module/documents/echoes-item.mjs` (fail-closed em `_preCreate`/`_preUpdate`), `module/services/calculations.mjs` e `module/services/combat.mjs` (bloqueio de soma dupla e vazamento de LR legado), `module/services/migrations.mjs` (`buildV31ArmorMigrationUpdate` idempotente) e `module/main.mjs`.
- **UI, Fichas e i18n:** `module/ui/health.mjs` (`prepareHealthPanel` e `prepareProtectionsTabData` com projeções de equipamentos), `module/sheets/character-sheet.mjs`, `module/sheets/item-sheet.mjs` (`_processSubmitData` assíncrono em `armor`, presets §10 e editor GM de afinidades), `templates/item/armor.hbs`, `templates/item/gear.hbs`, `templates/actor/parts/character-inventory.hbs` e `lang/pt-BR.json` (`ECHOES.Equipment.*`).
- `npm run validate` -> **27 PASS, 0 WARN, 0 FAIL**.
- `npm run test:unit -- --reporter=dot --no-cache` -> **49 passed (49), 314 passed (314)** (incluindo `tests/unit/v31-b7-equipment.test.mjs`).
- `git diff --check` -> **PASS**.
- E2E e verificação visual no Foundry **PENDENTES** (`B8` não iniciado).

## Evidência de B8

- **Duelos v3.1 (§2.6):** `module/services/duel-engine.mjs` (`rulesVersion: "3.1"`, sem Tensão isolada nem drenagem automática, `BID_CONFIG` com `lucidityCost` `0/1/2`, `duelCollapseA`/`duelCollapseB` concedendo Golpe Decisivo sem restaurar LUC, vitória por Momentum prioritária e `migrateLegacyDuelState` idempotente; compatibilidade `3.0` preservada para testes/replays legados), `module/services/duel-controller.mjs`, `module/ui/duel-app.mjs`, `templates/dialogs/duel-arena.hbs`, `templates/dialogs/duel-guide.hbs` e `templates/chat/duel-card.hbs`.
- **Investigação e Feedback Qualitativo (§13):** `module/services/affinities.mjs` (`resolveAffinityQualitativeFeedback` com cancelamento sem contradição e supressão GM), `module/main.mjs` (`qualitativeAffinityFeedback` world setting), `module/services/combat.mjs` (`prepareAttackCardForChat` sem vazamento numérico) e `templates/chat/attack-card.hbs`.
- **Saúde Mental, Off-Time (§2.5) e Ajustes UX do Usuário:** `templates/chat/collapse-card.hbs`, `module/services/mental-health.mjs` (`publishHealthResult`, `rollManualCollapseTest`, `registerMentalHealthQueries`, `duelContext`), `module/ui/dialogs.mjs` (`openManualAfflictionDialog`, `promptZeroLucidityCollapse`), `module/services/determination.mjs` (confirmação `forceLimit` em LUC sem menção a `1 PD`), `styles/actor-character.css` (barras VIT/LUC mais finas e slots amarelos finos de munição + pílulas de dano), `templates/actor/parts/character-bio.hbs` (`hobby` e `socialCircle` em `<textarea rows="4">`), `templates/actor/parts/character-inventory.hbs`, `module/sheets/character-sheet.mjs` (`#onAttackWeapon` com recarga rápida), `packs-src/gear.json` (10 munições com quantidade > 0 e `scripts/build-packs.mjs` `gear: 18`), `module/ui/effect-picker.mjs` / `effects-catalog.mjs` (remoção visual de efeitos legado) e `module/services/attack-modes.mjs` (`damageTags` em `supernaturalAttack`). *Nota: a tabela externa de 200 eventos cotidianos não está no repositório e não foi inventada.*
- `npm run validate` -> **27 PASS, 0 WARN, 0 FAIL**.
- `npm run test:unit -- --reporter=dot --no-cache` -> **50 passed (50), 323 passed (323)** (incluindo `tests/unit/v31-b8-gameplay.test.mjs`).
- `git diff --check` -> **PASS**.
- E2E e verificação visual no Foundry **PENDENTES** (`B9` concluído posteriormente).

## Evidência de B9

- **Bestiário e Ficha de NPC v3.1:** `module/constants.mjs` (`NPC_SIZES`, `NPC_CAPACITY_ACTIVATIONS`), `module/config.mjs`, `module/data/actor-npc.mjs` (campos aditivos `classification`, `size`, `destructionCondition`, `genericCheckBonus`, `specialCapacities`, `traits`), `module/ui/health.mjs` (`compactDisplay` em `buildLrSubthresholdPills`), `module/sheets/npc-sheet.mjs` (`EchoesNpcSheet` `720×780` com 5 abas `main`/`protections`/`inventory`/`health`/`description`, reutilização de `health.mjs`, `ammunition.mjs`, `attack-modes.mjs`, `calculations.mjs` `resolveActorLucidity`), `templates/actor/npc.hbs`, `styles/actor-character.css` e `lang/pt-BR.json`.
- **Reconciliação Global de Migrações:** `module/services/migrations.mjs` (`buildV31ManifestationAuditUpdate` não destrutivo para efeitos depreciados, `buildV31NpcBestiaryMigrationUpdate` aditivo, reconciliação de `activeDuelState` legado via `migrateLegacyDuelState` em `migrateWorldToV1`, `auditWorldV31Migration` dry-run e alias `migrateWorldToV31`) e exposição em `module/main.mjs`.
- `npm run validate` -> **27 PASS, 0 WARN, 0 FAIL**.
- `npm run test:unit -- --reporter=dot --no-cache` -> **51 passed (51), 331 passed (331)** (incluindo `tests/unit/v31-b9-bestiary-migration.test.mjs`).
- `git diff --check` -> **PASS**.
- E2E e verificação visual no Foundry **PENDENTES** (`wrong_world`).
