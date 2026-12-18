# `tests/e2e` — EGM Contract

> **Peanuts (Resumo):** Suíte E2E e de regressão visual em `@playwright/test` contra instância real do **Foundry VTT v14** (`chromium-foundry-v14`, serial `workers: 1`), composta por **21 specs (`01`–`21`, 27 casos `test`)** e pelo helper compartilhado `tests/e2e/helpers/foundry-session.mjs`, validando UI ApplicationV2, persistência após F5, multiplayer (GM + Jogadores + Espectador), compêndios, Duelos e fluxo completo até `v2.0.1`.

## Public Interface & Exports

### Configuração (`playwright.config.mjs`) e Variáveis de Ambiente

| Opção / Variável | Valor / Padrão | Comportamento |
| --- | --- | --- |
| `testDir` / `project` | `./tests/e2e` / `chromium-foundry-v14` | Executa todos os `*.spec.mjs` no Chromium (`1440×900`). |
| `fullyParallel` / `workers` / `retries` | `false` / `1` / `0` | Execução estritamente serial sem retries automáticos. |
| Timeouts (`test` / `expect` / `action` / `navigation`) | `180_000` / `15_000` / `15_000` / `30_000` ms | Cobre boot do Foundry, reloads (F5) e sync multiplayer. |
| `reporter` / `outputDir` | `list`, `html` (`playwright-report`), `json` (`test-results/playwright-results.json`) | Artefatos em `test-results/`; `screenshot: "only-on-failure"`, `trace: "retain-on-failure"`, `video: "off"`. |
| `FOUNDRY_URL` / `FOUNDRY_WORLD` | `"http://localhost:30000"` / `"echoes-test"` | URL base e trava obrigatória de mundo de testes. |
| `FOUNDRY_USER` / `FOUNDRY_PASSWORD` | `"TestBotGM"` / `""` | Sessão GM lida de ambiente/`.env` local (nunca versionada). |
| `FOUNDRY_PLAYER_USER` / `FOUNDRY_PLAYER_PASSWORD` | `"TestBotPlayer"` / `""` | Sessão Jogador usada nos specs multiplayer. |
| `PW_HEADLESS` | `!== "false"` (headless por padrão) | Defina `PW_HEADLESS=false` para depuração visual. |
| `FOUNDRY_AUTO_START` / `FOUNDRY_APP_PATH` / `FOUNDRY_DATA_PATH` | `false` / — / — | Usadas apenas pelo runner `scripts/run-e2e.mjs` para subir/encerrar Foundry Node.js local. |

### Helper Compartilhado — `tests/e2e/helpers/foundry-session.mjs` (9 exports)

| Export | Assinatura / Valor | Responsabilidade |
| --- | --- | --- |
| `E2E_PREFIX` | `"[E2E]"` | Prefixo obrigatório para identificar e limpar documentos temporários do mundo. |
| `attachErrorCollectors` | `(page) => { pageErrors, consoleErrors, clear(), assertNoErrors(label?) }` | Coleta `pageerror` e `console.error` (filtrando `favicon.ico`, `ERR_ABORTED`, `socket.io.*transport close`) e falha o teste em qualquer erro residual. |
| `loginToFoundryWorld` | `(page, { desiredUser?, password? }?) => Promise<meta>` | Navega a `/`, detecta `/setup`, autentica em `/join` (erros explícitos `AUTH_REQUIRED`/`AUTH_BUSY`), aguarda `game.ready && ui.sidebar && game.i18n.translations.ECHOES`, valida `systemId === "echoes"` e `worldId === FOUNDRY_WORLD` e dispensa banners headless. |
| `dismissHeadlessWarnings` | `(page) => Promise<void>` | Limpa `ui.notifications` e remove `#notifications .notification.warning` para não obstruir cabeçalhos/screenshots. |
| `reloadAndWaitReady` | `(page) => Promise<void>` | Executa `page.reload()`, aguarda pronto (`45_000 ms`) e limpa avisos headless. |
| `createTestActor` | `(page, { name, type, system?, ownership? }) => Promise<{ id, name, type }>` | Cria `foundry.documents.Actor` no cliente Foundry e retorna metadados básicos. |
| `openActorSheet` | `(page, actorId) => Promise<void>` | Abre `game.actors.get(id).sheet.render({ force: true })`. |
| `closeAllWindows` | `(page) => Promise<void>` | Fecha todas as instâncias ApplicationV2 abertas com classe `.echoes-sheet`. |
| `cleanupE2EDocuments` | `(page, { actorIds?, chatIds?, clearMessages? }?) => Promise<void>` | Fecha janelas `.echoes-sheet`, exclui Actors por `actorIds` ou prefixo `[E2E]` e ChatMessages por `chatIds`, speaker/conteúdo `[E2E]` ou `clearMessages: true`. |

### Specs Playwright — `tests/e2e/01`–`21` (21 arquivos · 27 casos)

| Spec | Casos | Sessões | Cobertura & Fluxos Validados |
| --- | ---: | --- | --- |
| `01-system-and-sheets.spec.mjs` | 3 | 1 (GM) | Boot sem erros v14 + registro de DataModels; ficha PC (4 abas, derivados, F5); ficha compacta NPC sem 5 atributos/15 skills. |
| `02-inventory-rolls-and-combat.spec.mjs` | 1 | 1 (GM) | Equipar/desequipar armadura alterando Limiares (nunca Defesa), preset de arma, engajamento e rolagens/ataques. |
| `03-visual-regression.spec.mjs` | 1 | 1 (GM) | Paleta preto/grafite/vermelho, 4 abas PC, ficha NPC compacta e 5 screenshots em `tests/e2e/screenshots/`. |
| `04-player-limited-permissions.spec.mjs` | 1 | 2 (GM + Jogador) | Permissão `LIMITED`: Jogador vê apenas aba `Bio` no PC e apenas descrição pública no NPC. |
| `05-v03-gm-stats-consequences-gifts.spec.mjs` | 2 | 2 (GM + Jogador) | GM salva Atributo 7/10 e Skill 8 sem clamp; Radar 0–5 e expandido (+ 2 screenshots); preservação por Jogador; biblioteca de efeitos, dimensões e migração idempotente. |
| `06-phase-d-consequences-pd-deathsaves.spec.mjs` | 2 | 1 (GM) | Fluxo de consequências no chat (agravamento, idempotência, recuperação), PD (reroll, detalhe narrativo, `+1 PD`, Nova Sessão), Crítico, Death Save `1d20` e Medicina. |
| `07-phase-e-gifts-complete.spec.mjs` | 1 | 1 (GM) | Dois Dons independentes (Supervelocidade + Superforça) sem empilhar Defesa, Manifestação reativa/narrativa e Ataque Sobrenatural. |
| `08-phase-f-tactics-combat-tracker.spec.mjs` | 1 | 1 (GM) | Combat Tracker com 3 agentes cercando monstro (`+2` Flanco automático), AoO consumindo Reação, Corrida, Recuo Cuidadoso e reset de turno. |
| `09-phase-g-duel-multiplayer.spec.mjs` | 1 | 2 (GM + Jogador) | Duelo completo em contextos distintos sem vazamento de escolhas secretas, resiliência a F5 e Golpe Decisivo. |
| `10-phase-h1-compendiums-sorting-chat-rename.spec.mjs` | 1 | 1 (GM) | Criação de arma sem preset, drag/drop dos compêndios, 15 Skills em ordem pt-BR, `core.messageMode` ao vivo e propagação de rename em diálogo aberto. |
| `11-phase-h2-levels-and-deathsave-2pd.spec.mjs` | 1 | 1 (GM) | Níveis 1→10, Skill 5 no nível 2+, redução não-destrutiva de nível, preservação de classe MI13 e reroll de Death Save exigindo 2 PD. |
| `12-phase-h3-duel-spectator-popups-chat.spec.mjs` | 1 | 4 (GM + 2 Duelistas + Espectador) | Cria 2 `User` temporários; valida espectador read-only sem vazamento, popup deduplicado, toggle de chat GM e histórico narrativo. |
| `13-v1-g1-hp-sequelas-migration-and-gift-hp.spec.mjs` | 2 | 1 (GM) | PV unificados, Limiares com armadura passiva, Sequela, Downed sem mitigação PD, Dom `+PV` não-curativo e Wizard GM de migração com backup. |
| `14-v1-g2-guard-reckless-crits.spec.mjs` | 1 | 1 (GM) | Guarda Alta (abrir, garantir Maior no 2º acerto, restaurar em erro), Ataque Inconsequente (cancelar vs rolar vs desabilitado) e settings `6,6`/`1,1`. |
| `15-v1-g3-gm-reroll-deferred-damage-hotbar.spec.mjs` | 1 | 2 (GM + Jogador) | Card único de ataque/dano, escolha tardia de alvo, Rerrolar (GM) in-place (`a`–`i`) com sync multiplayer e Hotbar de armas (`Macro` criada/removida). |
| `16-v1-g4-duel-10-momentum-multiplayer.spec.mjs` | 1 | 2 (GM + Jogador) | Duelo multiplayer 0/10 Momentum, bônus `+1` (3–4) e `+2` (5–9), sigilo, snapshot Tensão 6 vs 9 e Golpe Decisivo em 10 Momentum. |
| `17-v1-g5-ui-heart-and-visual-evidence.spec.mjs` | 1 | 1 (GM) | Auditoria geométrica do ícone coração do Death Save (100%, 125%, ficha estreita) + 5 screenshots em `docs/evidence/v1.0.0-rc.1/`. |
| `18-v1-ajustes-etapas-1-a-7.spec.mjs` | 1 | 1 (GM) | Ataque Adicional (#32), Sequelas por Atributo + Cicatrizes, Surpresa, Dom/Dimensões/Downed + 8 screenshots `ux1-*.png` em `tests/e2e/screenshots/`. |
| `19-v11-balance-update.spec.mjs` | 1 | 1 (GM) | Atributos 0–5, Radar 0–5, Dificuldades `+1`, Limiares com Resistência, #33 `Ampliar Letalidade` (`amplifyLethality`, 33 efeitos), Cicatrizes sem hint e migração de Escopeta (`3d6+2`). |
| `20-v20-lr-lethality-arsenal-multiplayer.spec.mjs` | 1 | 2 (GM + Jogador) | Novo PC com LR/`2×LR`, Arsenal v2.0 (15 armas), Letalidade vs Shifts, sync GM↔Jogador, Golpe Debilitante, Resiliência Sobrenatural e card histórico v1.1. |
| `21-v201-pv-model-c-pm-calc-chat-ux.spec.mjs` | 2 | 2 (GM + Jogador) | PV Modelo C, clique esquerdo/direito GM (e bloqueio para Jogador), Rolagem Rápida, 6 Dimensões + Intensidade + Calculadora PM, Death Save no chat, Duelo sem tipo e restauração de Guarda em erro no mesmo card. |

## Invariants & Rules (Hay)

- **Execução estritamente serial:** concorrência entre specs quebraria o lock de usuário único do Foundry (`AUTH_BUSY` na tela `/join`) e o estado compartilhado de Duelos/Chat.
- **Trava dupla de segurança de mundo:** tanto `scripts/check-foundry.mjs` (`GET /api/status` antes do Playwright) quanto `loginToFoundryWorld()` (no cliente via `game.world.id` / `game.system.id`) abortam se o mundo aberto não coincidir com `FOUNDRY_WORLD` (padrão `echoes-test`) ou se o sistema não for `echoes` em Foundry v14.
- **Zero erros silenciosos de runtime:** todos os 21 specs anexam `attachErrorCollectors(page)` e exigem `pageErrors === []` e `consoleErrors === []` (sem `test.skip` ou `test.fixme`).
- **Limpeza obrigatória em `try/finally`:** todos os 21 specs encapsulam o fluxo em `try/finally` chamando `cleanupE2EDocuments` (além de remover `Combat` em `08`, `User` temporários e duelo ativo em `12`, `Macro` em `15` e restaurar `game.settings` alteradas em `10` e `16`).
- **Inconsistências/títulos legados observados:**
  - `15-v1-g3`, `16-v1-g4` e `18-v1-ajustes` passam `desiredUser: "TestBotGM"` / `"TestBotPlayer"` literais em vez de ler `FOUNDRY_USER` / `FOUNDRY_PLAYER_USER` (diferente de `04`, `05`, `09`, `12`, `20`, `21`).
  - Títulos antigos preservados em `05-v03` ("30 Efeitos e 7 Dimensões"), `06-phase-d` ("Medicina Dif. 13") e `19-v11` ("Potencial Ofensivo (#33)", "Escopeta 3d6+1"), embora as asserções internas validem os valores vigentes (`33` efeitos, `amplifyLethality`, Escopeta `3d6+2`, `LR / 2×LR`).

## Dependencies & System Boundaries

- **Consumidores (Inbound):** `npm run test:e2e` (`scripts/run-e2e.mjs`), `npm run test:e2e:check` (`scripts/check-foundry.mjs`), `npm run test:all` (`scripts/run-all-tests.mjs`) e [`../EGM.md`](../EGM.md).
- **Dependências (Outbound):** `@playwright/test` (`^1.65.1`), instância Foundry VTT v14 rodando `echoes` (cobrindo end-to-end [`../../module/EGM.md`](../../module/EGM.md), [`../../module/services/EGM.md`](../../module/services/EGM.md), [`../../module/sheets/EGM.md`](../../module/sheets/EGM.md), [`../../module/ui/EGM.md`](../../module/ui/EGM.md), [`../../module/data/EGM.md`](../../module/data/EGM.md), [`../../module/documents/EGM.md`](../../module/documents/EGM.md), [`../../templates/EGM.md`](../../templates/EGM.md), [`../../styles/EGM.md`](../../styles/EGM.md), [`../../lang/EGM.md`](../../lang/EGM.md) e [`../../packs-src/EGM.md`](../../packs-src/EGM.md)), além de [`../../scripts/EGM.md`](../../scripts/EGM.md).
- **Fronteiras de Segurança/Permissão:** credenciais lidas exclusivamente de ambiente/`.env` local; sessões multiplayer requerem contas livres (sem outra aba autenticada com o mesmo usuário).

## Side Effects & Persistence

- **Mundo Foundry (`echoes-test`):** cria e remove Actors `[E2E]`, Items embutidos, ChatMessages, Combats (`08`), Users (`12`), Macros (`15`), Duelos (`09`, `12`, `16`, `21`) e altera temporariamente `core.messageMode` (`10`) e settings de Duelo (`16`), restaurando-os em `finally`.
- **Artefatos em disco:** relatórios em `playwright-report/` e `test-results/`; screenshots explícitas gravadas em `tests/e2e/screenshots/` (`03`, `05`, `18`) e `docs/evidence/v1.0.0-rc.1/` (`17`).

## Verification & Tests

- Pré-checagem do servidor e trava de mundo: `npm run test:e2e:check` (`node scripts/check-foundry.mjs`).
- Execução completa com preflight: `npm run test:e2e` (`node scripts/run-e2e.mjs`; retorna `exit 2` se bloqueado pelo preflight).
- Execução de spec isolado (via runner): `npm run test:e2e -- tests/e2e/21-v201-pv-model-c-pm-calc-chat-ux.spec.mjs`.
- Modo visível (com janela): `PW_HEADLESS=false npm run test:e2e -- <spec>`.

`26-stealth-critical.spec.mjs` usa GM e jogador, observador sintético, VT, acertos e erros de Surpresa e crítico manual no mesmo card.
