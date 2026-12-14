# `tests` — EGM Architectural Index

> **Peanuts (Visão Geral):** Hub de verificação do sistema `echoes` (`v2.0.1`, Foundry VTT `v14.371`), estruturado em uma pipeline de **3 estágios** orquestrada por `npm run test:all` (`scripts/run-all-tests.mjs`): validação estática zero-deps (`tests/validate-phase-a.py`), suíte unitária pura em Node/Vitest (`tests/unit/`, 30 suítes / 175 casos) e suíte E2E + regressão visual em Playwright contra Foundry v14 real (`tests/e2e/`, 21 specs / 27 casos), complementados pelo checklist manual histórico `tests/MANUAL-SMOKE-TESTS.md`.

## Subdirectory Index (Navigation Map)

| Subdiretório | Contrato | Responsabilidade | Domínios Prioritários |
| --- | --- | --- | --- |
| `./unit/` | [unit/EGM.md](./unit/EGM.md) | 30 suítes (`*.test.mjs`, 175 casos `it`) em `vitest` (`environment: "node"`, sem Foundry ativo). | Serviços puros (`module/services/*`), `constants.mjs`, `config.mjs`, `echoes-actor.mjs`, compêndios LevelDB (`scripts/build-packs.mjs`) e regressões A1–A5 (`v2.0.1`). |
| `./e2e/` | [e2e/EGM.md](./e2e/EGM.md) | 21 specs (`01`–`21`, 27 casos `test`) + `helpers/foundry-session.mjs` em `@playwright/test` serial contra Foundry v14. | UI `ApplicationV2` (`sheets/*`, `ui/*`), `module/data/*`, persistência pós-F5, multiplayer (GM + Jogadores + Espectador), Duelos e regressão visual. |

## Local Files Contract

### `tests/validate-phase-a.py` (Validador Estático — Estágio 1/3)
Script Python 3 stdlib-only (zero dependências externas). Executa **9 funções de checagem** em sequência, acumula `PASSED`/`WARNINGS`/`ERRORS` e encerra com `exit 0` ou `exit 1` (estado verificado: `27 PASS, 0 WARN, 0 FAIL` sobre 40 `.mjs` e 33 `.hbs`):

| Função | Contrato / Verificações Exatas |
| --- | --- |
| `check_required_root_files` | Exige 8 arquivos (`Echoes_Foundry_v13_Antigravity_SPEC.md`, `AGENTS.md`, `README.md`, `CHANGELOG.md`, `system.json`, `package.json`, `lang/pt-BR.json`, `tests/MANUAL-SMOKE-TESTS.md`) e proíbe `template.json` legado. |
| `check_system_manifest` | Valida `id === "echoes"`, `compatibility.minimum === "14"`, `verified` iniciando em `"14"`, URLs HTTPS sem `example.com`/`seu-usuario` (`url`, `manifest`, `download`), `socket === true`, `initiative === "2d6 + @initiativeBonus"`, `documentTypes.Actor` (`character`, `npc`), `documentTypes.Item` (`weapon`, `armor`, `gear`, `gift`, `manifestation`) e existência de `esmodules`, `styles` e `languages`. |
| `check_json_files` | Valida JSON de `package.json` e `lang/pt-BR.json` e gera o conjunto de chaves achatadas via `flatten_json()`. |
| `check_esm_imports_and_v13_rules` | Varre `module/**/*.mjs`: resolve `import_re` (`import ... from "./..."`), confirma arquivos em `asset_re` (`systems/echoes/...`) e aplica **18 regexes proibidas** (listadas abaixo). |
| `check_character_tabs_and_gift_fields` | Garante 5 abas PC na ordem `["bio", "stats", "gifts", "inventory", "protections"]` em `module/sheets/character-sheet.mjs`, `<nav class="sheet-tabs tabs ..."` + `data-group="primary"` em `templates/actor/parts/character-tabs.hbs` e 7 campos de Dom (`name`, `system.origin`, `system.concept`, `system.domain`, `system.limitations`, `system.price`, `system.degree`) em `character-gifts.hbs` e `templates/item/gift.hbs`. |
| `check_templates_and_localization` | Varre `templates/**/*.hbs`: balanceamento de `#if`/`#each`/`#unless`, existência + pré-carregamento em `module/main.mjs` de parciais `{{> "systems/echoes/..."}}` e cobertura de 100% das chaves `ECHOES.*`/`TYPES.*` (em `.hbs` e `.mjs`) contra `lang/pt-BR.json`. |
| `check_canonical_ids` | Confirma localização em `lang/pt-BR.json` dos 5 atributos (`ECHOES.Attributes.<attr>.label`) e 15 skills (`ECHOES.Skills.<skill>`). |
| `check_phase_b_components` | Confirma 12 arquivos-chave (serviços `chat`/`rolls`/`modifiers`, `dialogs.mjs`, templates, 3 testes unitários, `scripts/check-foundry.mjs`, `run-e2e.mjs`, `run-all-tests.mjs`) + contratos em `chat.mjs` (`CONFIG.ChatMessage?.modes`, `"messageMode"`, `.applyMode(`, `author: game.user.id`), `rolls.mjs` (`new foundry.dice.Roll(`, `createEchoesChatMessage(`), `dialogs.mjs` (`foundry.applications.api.DialogV2`, `getCurrentMessageMode`) e `character-sheet.mjs`/`npc-sheet.mjs` (`this.document.limited`, `_configureRenderParts`, `async _onRender(`). |
| `check_phase_c_components` | Confirma 10 arquivos-chave (`ranges.mjs`, `combat.mjs`, 3 templates de combate, `combat-weapons-damage.test.mjs`, specs E2E `01`–`04`) + `new foundry.dice.Roll(`, `createEchoesChatMessage(` e `testUserPermission` em `module/services/combat.mjs`. |

- **18 regexes proibidas em `module/**/*.mjs` (`forbidden_patterns`):**
  - Sheets/Documents/UI V1 e legado: `\bextends\s+ActorSheet\b`, `\bextends\s+ItemSheet\b`, `\bextends\s+Actor\b`, `\bextends\s+Item\b`, `\bFormApplication\b`, `\.data\.data\b`, `\bjQuery\b`.
  - Segurança e RNG: `\beval\s*\(`, `\bnew\s+Function\b`, `\bMath\.random\s*\(`.
  - APIs globais ou removidas na v14: `(?<!handlebars\.)\bloadTemplates\s*\(`, `(?<!handlebars\.)\brenderTemplate\s*\(`, `(?<!dice\.)\bnew\s+Roll\s*\(`, `CONFIG\.Dice\.rollModes`, `ChatMessage\.applyRollMode`, `settings\.get\(\s*["']core["']\s*,\s*["']rollMode["']\s*\)`, `\bMeasuredTemplate\b`, `\bkeepId\s*:\s*true\b`.

### `tests/MANUAL-SMOKE-TESTS.md` (Checklist Manual Histórico)
Guia de QA manual em 5 partes + apêndice `v1.0.0-rc.1`, hoje usado apenas para verificações exploratórias humanas não automatizadas:

| Seção | Itens | Status Registrado | Escopo |
| --- | --- | --- | --- |
| Parte 1 (Fase A) | `A1`–`A10` | Todos `PASS` | Instalação, boot, ficha PC (4 abas), NPC compacto, redimensionamento (`@container`) e botões desabilitados. |
| Parte 2 (Fase B) | `B1`–`B9` | `B1`–`B8` `PASS`; `B9` `PENDENTE` | Rolagens `2d6`, modos de chat, iniciativa, criação de personagem, não-empilhamento e permissão `LIMITED`. |
| Parte 3 (Fase C) | `C1`–`C8` | Todos `PENDENTE` | Ataques PC/NPC, armadura, surpresa, alcance abstrato, Figurante, CRUD/Drag & Drop e privacidade de NPC. |
| Parte 4 (Foundry `14.371`) | `V14-1`–`V14-8` | `V14-1..5`, `V14-7` `PASS`; `V14-6` `PASS parcial`; `V14-8` `PENDENTE` | Migração v14 (Playwright `01`–`04` + Vitest); pendências manuais: Drag & Drop entre janelas (`V14-6`) e UI de Active Effects V2 (`V14-8`). |
| Parte 5 & `v1.0.0-rc.1` | Ambiente + `G1`–`G5` | Sem status tabular | Registro de ambiente v13 + roteiros manuais de PV/Sequelas/Migração (`G1`), Guarda/Críticos (`G2`), Reroll GM/Hotbar (`G3`), Duelo (`G4`) e ícone Death Save (`G5`). |

### Articulação dos 3 Estágios (`vitest.config.mjs`, `playwright.config.mjs`, `scripts/run-all-tests.mjs`)

| Arquivo | Papel na Pipeline | Parâmetros / Comportamento Verificado |
| --- | --- | --- |
| `vitest.config.mjs` | Configura o **Estágio 2/3** (`npm run test:unit`). | `include: ["tests/unit/**/*.test.mjs"]`, `environment: "node"`, `reporters: ["verbose"]`, `globals: false`. |
| `playwright.config.mjs` | Configura o **Estágio 3/3** (`npm run test:e2e`). | `testDir: "./tests/e2e"`, projeto `chromium-foundry-v14` (`1440×900`, `headless: process.env.PW_HEADLESS !== "false"`), `fullyParallel: false`, `workers: 1`, `retries: 0`, timeouts `180_000` (teste) / `15_000` (`expect`, `actionTimeout`) / `30_000` (`navigationTimeout`), `baseURL: process.env.FOUNDRY_URL || "http://localhost:30000"`, `outputDir: "test-results"`, reporters `list` + `html` (`playwright-report`, `open: "never"`) + `json` (`test-results/playwright-results.json`), `screenshot: "only-on-failure"`, `trace: "retain-on-failure"`, `video: "off"`. |
| `scripts/run-all-tests.mjs` | Orquestra `npm run test:all` (**1/3 → 2/3 → 3/3**). | Executa `python3 tests/validate-phase-a.py`, `npm run test:unit` e `npm run test:e2e` em sequência sem abortar no primeiro erro; imprime resumo (`PASS`, `BLOQUEADO/NÃO EXECUTADO` para `exit=2` do preflight E2E, ou `FAIL`) e retorna `exit 1` se qualquer etapa retornar `!= 0`. |

## Cross-Cutting Invariants & Boundaries

- **Fronteiras de integração:** índice raiz [`../EGM.md`](../EGM.md) e runners CLI [`../scripts/EGM.md`](../scripts/EGM.md) (`check-foundry.mjs`, `run-e2e.mjs`, `run-all-tests.mjs`).
- **Cobertura complementar entre estágios:** `validate-phase-a.py` garante contratos estáticos v14 (manifest, imports, 18 bans, i18n, 4 abas PC); `tests/unit/` valida diretamente 23 módulos puros (`module/services/*`, `constants.mjs`, `config.mjs`, `echoes-actor.mjs`) sem Foundry/rede; `tests/e2e/` valida os 17 módulos acoplados ao runtime (`module/data/*`, `sheets/*`, `ui/*`, `main.mjs`, `echoes-item.mjs`), CSS, F5 e sync multiplayer.
- **Trava dupla de mundo e serialidade (E2E):** `scripts/check-foundry.mjs` (`GET /api/status`) e `loginToFoundryWorld()` exigem Foundry `v14`, sistema `echoes` e mundo `FOUNDRY_WORLD` (padrão `echoes-test`). `workers: 1` impede colisão `AUTH_BUSY`; todo spec exige zero `pageerror`/`console.error` e limpeza em `try/finally`.
- **Fail-closed e zero skips:** nenhuma suíte unitária ou E2E usa `skip`/`only`/`fixme`; com Foundry indisponível ou mundo divergente, `scripts/run-e2e.mjs` encerra com `exit 2` (`BLOQUEADO`) sem falso positivo.
- **Derivas/pontos legados observados (somente documentação):**
  - `validate-phase-a.py` conserva nomes/mensagens históricas (`validate-phase-a.py`, `check_esm_imports_and_v13_rules`, docstring `Fase A / v13`, banner `Fases A–C`), limita o balanceamento Handlebars a `#if`/`#each`/`#unless` (sem `#with`) e não inclui checagens dedicadas para `packs` ou módulos das Fases D–H (validados em `tests/unit/` e `tests/e2e/`).
  - `MANUAL-SMOKE-TESTS.md` mantém referências a Foundry v13 e regras pré-v2.0 nas Partes 1–3 e `v1.0.0-rc.1` (dificuldades `7–22`, armadura na Defesa, Surpresa `+4 Dano`, criação `7/18`, Limiares M/S/R `13/16/19`, PV `3/3`, `ChatMessage.applyRollMode`, `B9` marcado `PENDENTE` apesar de `V14-7` `PASS`), sem seção para `v1.1`–`v2.0.1`.

## Verification Pipeline

| Script (`package.json`) | Comando Executado | Estágio / Finalidade |
| --- | --- | --- |
| `npm run validate` | `python3 tests/validate-phase-a.py` | **1/3** Validação estática v14 (manifest, imports, 18 bans, templates, i18n). |
| `npm test` / `npm run test:unit` | `vitest run` | **2/3** Execução das 30 suítes unitárias (175 casos) em Node. |
| `npm run test:unit:watch` | `vitest` | Modo watch interativo para `tests/unit/`. |
| `npm run test:e2e:check` | `node scripts/check-foundry.mjs` | Preflight HTTP `/api/status` + trava de segurança `FOUNDRY_WORLD`. |
| `npm run test:e2e` | `node scripts/run-e2e.mjs` | **3/3** Preflight (+ `FOUNDRY_AUTO_START=true` opcional) + Playwright (21 specs / 27 casos; `exit 2` se bloqueado). |
| `npm run test:all` | `node scripts/run-all-tests.mjs` | Pipeline consolidada **1/3 → 2/3 → 3/3** (`exit != 0` em falha ou bloqueio). |
