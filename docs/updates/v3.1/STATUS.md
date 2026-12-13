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
| B3.1 | Design Lab v3.1 concluído (aguardando homologação visual do GM) | Protótipo v3.1 com 24 SVGs Lucide locais, pílulas de LR no cabeçalho, Guarda Inquebrável (clique direito GM), abas Proteções e Saúde, e 8 cenários. Nenhuma alteração em produção. |
| B4–B9 | Pendentes | Consulte dependências no [índice](README.md). P09 fica no escopo de Arsenal e Munição. |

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
- **B5/B9:** `packs-src/arsenal.json`, `services/ranges.mjs` e `services/migrations.mjs`. Preservar IDs, customizações, saldos e cards históricos. Os 56 perfis propostos e aliases serão reconciliados em B5.

O próximo módulo do roadmap é [B4 — Manifestações](B04-manifestations.md).

## Evidência de B1.2

- A VIT preserva o máximo derivado e os ajustes legados. A LUC começa sem configuração e aceita saldo e máximo explícitos pelo GM, inclusive acima do teto natural quando configurados como override. Dano e edição da LUC mantêm fluxos independentes.
- `npm run test:unit -- --reporter=dot --no-cache tests/unit/v31-b1-vitality-lucidity.test.mjs tests/unit/stage2-unified-attack-damage-card.test.mjs tests/unit/combat-duel-ux-improvements.test.mjs tests/unit/phase-a-stabilization-regressions.test.mjs` passou com 23 testes.
- `npm run test:unit -- --reporter=dot --no-cache` passou com **247 testes em 41 arquivos**, incluindo oito regressões novas.
- `npm run validate` passou com **27 verificações**. `node --check`, `git diff --check` e `git diff --cached --check` passaram.
- `npm run test:e2e:check` retornou `wrong_world`. E2E **PENDENTE**. O mundo ativo é `modules` e o esperado é `echoes-test`.

## Evidência de B2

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
