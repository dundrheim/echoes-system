# `.` — Echoes System (`v3.1.1`) — EGM Architectural Index

> **Peanuts (Visão Geral):** Sistema nativo de RPG para **Foundry VTT v14 (`14.371`)** (`id: "echoes"`, `version: "3.1.1"`, `SCHEMA_VERSION = 6`, `RULES_SCHEMA_VERSION = 300`), com estética MI13/C.O.P.S. em Português do Brasil (`pt-BR`). Separa schemas declarativos (`TypeDataModel`), lógica de domínio pura (testável em Node/Vitest sem Foundry), adapters multiplayer autoritativos (`CONFIG.queries` fail-closed), folhas/janelas nativas (`ActorSheetV2`, `ItemSheetV2`, `ApplicationV2`, `DialogV2`) e compêndios LevelDB compilados a partir de `packs-src/`.

## Subdirectory Index (Navigation Map)

| Subdiretório | Contrato | Subcontratos | Responsabilidade |
|---|---|---|---|
| `./module/` | [module/EGM.md](./module/EGM.md) | [data](./module/data/EGM.md) · [documents](./module/documents/EGM.md) · [services](./module/services/EGM.md) · [sheets](./module/sheets/EGM.md) · [ui](./module/ui/EGM.md) | Núcleo ESM (`main.mjs`, `constants.mjs`, `config.mjs`), 7 `TypeDataModel`s, `EchoesActor`/`EchoesItem`, 20 serviços de domínio/adapters, 7 sheets v14 e 4 apps/diálogos. |
| `./templates/` | [templates/EGM.md](./templates/EGM.md) | [actor](./templates/actor/EGM.md) · [actor/parts](./templates/actor/parts/EGM.md) · [item](./templates/item/EGM.md) · [dialogs](./templates/dialogs/EGM.md) · [chat](./templates/chat/EGM.md) | 33 templates Handlebars v14 (`PARTS`, 2 parciais `{{> ...}}`, 7 `DialogV2`, 9 cards ativos de chat + 1 legado inativo), zero jQuery e zero `<script>` inline. |
| `./styles/` | [styles/EGM.md](./styles/EGM.md) | — | 7 folhas CSS puras carregadas em ordem estrutural por `system.json`, 100% escopadas sob `.echoes-*` com 3 container queries (`echoes-char`, `echoes-npc`, `echoes-picker`). |
| `./lang/` | [lang/EGM.md](./lang/EGM.md) | — | Catálogo único `pt-BR.json` (1.064 chaves-folha: `TYPES` + 43 namespaces `ECHOES.*`), mapeado para `pt-BR` e fallback `en` + rede de segurança runtime `ensureEchoesTranslations`. |
| `./packs-src/` | [packs-src/EGM.md](./packs-src/EGM.md) | — | Fonte JSON canônica dos 80 itens oficiais (`arsenal.json`: 52 armas, `armors.json`: 10 armaduras, `gear.json`: 18 equipamentos) usada em build e `fetch` runtime. |
| `./scripts/` | [scripts/EGM.md](./scripts/EGM.md) | — | CLIs Node.js de compilação LevelDB (`build-packs.mjs`), empacotamento/auditoria de release (`build-release.mjs`), preflight Foundry (`check-foundry.mjs`) e runners (`run-e2e.mjs`, `run-all-tests.mjs`). |
| `./tests/` | [tests/EGM.md](./tests/EGM.md) | [unit](./tests/unit/EGM.md) · [e2e](./tests/e2e/EGM.md) | Pipeline de verificação em 3 estágios: validador estático `validate-phase-a.py`, 54 suítes Vitest (362 casos) e 22 specs Playwright v14 + checklist manual. |

### Mapa Rápido pelos 15 Escopos Prioritários

| Escopo Prioritário | Contratos Primários | Contratos Secundários |
|---|---|---|
| **1. Arquitetura e inicialização** | [module/EGM.md](./module/EGM.md) | [scripts/EGM.md](./scripts/EGM.md) · [tests/EGM.md](./tests/EGM.md) |
| **2. DataModels e persistência** | [module/data/EGM.md](./module/data/EGM.md) · [module/documents/EGM.md](./module/documents/EGM.md) | [module/services/EGM.md](./module/services/EGM.md) |
| **3. Atributos, Skills e progressão** | [module/services/EGM.md](./module/services/EGM.md) · [module/documents/EGM.md](./module/documents/EGM.md) | [module/EGM.md](./module/EGM.md) · [module/sheets/EGM.md](./module/sheets/EGM.md) |
| **4. Motor de resolução (`2d10`)** | [module/services/EGM.md](./module/services/EGM.md) | [module/ui/EGM.md](./module/ui/EGM.md) · [templates/chat/EGM.md](./templates/chat/EGM.md) |
| **5. Combate e cálculos derivados** | [module/services/EGM.md](./module/services/EGM.md) | [module/ui/EGM.md](./module/ui/EGM.md) · [templates/dialogs/EGM.md](./templates/dialogs/EGM.md) |
| **6. Defesas, Shifts, Limiares (`LR`) e Guarda Alta** | [module/services/EGM.md](./module/services/EGM.md) · [module/data/EGM.md](./module/data/EGM.md) | [templates/actor/parts/EGM.md](./templates/actor/parts/EGM.md) · [templates/actor/EGM.md](./templates/actor/EGM.md) |
| **7. Dons e Manifestações** | [module/services/EGM.md](./module/services/EGM.md) · [module/data/EGM.md](./module/data/EGM.md) | [module/ui/EGM.md](./module/ui/EGM.md) · [templates/item/EGM.md](./templates/item/EGM.md) |
| **8. Duelos (10 Momentum)** | [module/services/EGM.md](./module/services/EGM.md) · [module/ui/EGM.md](./module/ui/EGM.md) | [templates/dialogs/EGM.md](./templates/dialogs/EGM.md) · [styles/EGM.md](./styles/EGM.md) |
| **9. Determinação (PD) e rerrolagens** | [module/services/EGM.md](./module/services/EGM.md) | [module/EGM.md](./module/EGM.md) · [templates/chat/EGM.md](./templates/chat/EGM.md) |
| **10. Cards de chat** | [templates/chat/EGM.md](./templates/chat/EGM.md) · [module/services/EGM.md](./module/services/EGM.md) | [module/EGM.md](./module/EGM.md) · [styles/EGM.md](./styles/EGM.md) |
| **11. Fichas e componentes visuais** | [module/sheets/EGM.md](./module/sheets/EGM.md) · [templates/EGM.md](./templates/EGM.md) · [styles/EGM.md](./styles/EGM.md) | [module/ui/EGM.md](./module/ui/EGM.md) · [lang/EGM.md](./lang/EGM.md) |
| **12. Inventário e compêndios** | [packs-src/EGM.md](./packs-src/EGM.md) · [scripts/EGM.md](./scripts/EGM.md) | [module/services/EGM.md](./module/services/EGM.md) · [module/sheets/EGM.md](./module/sheets/EGM.md) |
| **13. Permissões e sync multiplayer** | [module/EGM.md](./module/EGM.md) · [module/services/EGM.md](./module/services/EGM.md) | [module/documents/EGM.md](./module/documents/EGM.md) · [tests/e2e/EGM.md](./tests/e2e/EGM.md) |
| **14. Migrações (`schemaVersion 1 → 6`)** | [module/services/EGM.md](./module/services/EGM.md) · [module/data/EGM.md](./module/data/EGM.md) | [module/EGM.md](./module/EGM.md) · [tests/unit/EGM.md](./tests/unit/EGM.md) |
| **15. Testes unitários e de integração** | [tests/EGM.md](./tests/EGM.md) · [tests/unit/EGM.md](./tests/unit/EGM.md) · [tests/e2e/EGM.md](./tests/e2e/EGM.md) | [scripts/EGM.md](./scripts/EGM.md) |

## Local Files Contract

| Arquivo | Papel / Contrato Verificado |
|---|---|
| `system.json` | Manifesto oficial Foundry VTT v14: `id: "echoes"`, `version: "3.0.0"`, `compatibility: { minimum: "14", verified: "14.371" }`, `esmodules: ["module/main.mjs"]`, 7 `styles` em ordem fixa, `languages` (`en` e `pt-BR` → `lang/pt-BR.json`), `documentTypes` (`Actor`: `character`/`npc`; `Item`: `weapon`/`armor`/`gear`/`gift`/`manifestation`; sem `template.json`), 3 `packs` (`arsenal`, `armors`, `gear`) em `packFolders` `"Echoes — Catálogo Oficial"`, `socket: true`, `initiative: "2d10 + @initiativeBonus"` e URLs GitHub de release. |
| `package.json` | Pacote ESM (`"type": "module"`, `"private": true`, `version: "3.0.0"`). Zero `dependencies` de runtime; apenas `devDependencies` (`@playwright/test`, `classic-level`, `vitest`). Define 9 scripts oficiais (`validate`, `test`, `test:unit`, `test:unit:watch`, `test:e2e:check`, `test:e2e`, `test:all`, `build:packs`, `build:release`). |
| `vitest.config.mjs` | Configura o estágio unitário (`tests/unit/**/*.test.mjs`, `environment: "node"`, `globals: false`, `reporters: ["verbose"]`). |
| `playwright.config.mjs` | Configura o estágio E2E (`tests/e2e`, projeto `chromium-foundry-v14`, serial `workers: 1`, `retries: 0`, `timeout: 180_000`, `1440×900`, `baseURL: FOUNDRY_URL \|\| "http://localhost:30000"`). |
| `.env.example` / `.gitignore` | `.env.example` documenta variáveis locais (`FOUNDRY_URL`, `FOUNDRY_WORLD`, `FOUNDRY_AUTO_START`, `FOUNDRY_APP_PATH`, `FOUNDRY_DATA_PATH`, credenciais de bot). `.gitignore` exclui `node_modules/`, `dist/`, `*.zip`, `.env`, `.env.local`, `.env.*.local` (mantendo `.env.example` versionado), `test-results/`, `playwright-report/`, `__pycache__/` e caches de editor. |
| Docs humanos preservados | `AGENTS.md` (diretrizes permanentes de engenharia consolidadas para `v2.0.1`), `README.md`, `CHANGELOG.md`, `docs/`, e `Echoes_Foundry_v13_Antigravity_SPEC.md` (**nota:** a `SPEC` original preserva requisitos históricos pré-v2.0; a verdade do comportamento implementado em `v2.0.1` está nesta hierarquia `EGM.md`). |

## Cross-Cutting Invariants & Boundaries

- **Foundry VTT v14 Estrito:** Proibidas APIs legadas v12/v13 (`ActorSheet`/`ItemSheet` V1, `FormApplication`, `template.json`, `data.data`, jQuery, `CONFIG.Dice.rollModes`, `core.rollMode`, `ChatMessage.applyRollMode`, `MeasuredTemplate`, `keepId: true`, `eval`, `Function`, `Math.random` em `module/`). Todas as 18 proibições são checadas em `npm run validate`.
- **Regras Vigentes `v3.0.0` (`SCHEMA_VERSION = 6`, `RULES_SCHEMA_VERSION = 300`):**
  - **Motor `2d10` e PV Modelo C:** rolagens em `2d10` (`19–20` crítico / `2–3` falha crítica), 11 CDs (`8..30`), Medicina `CD 18`; PV PC `4 + floor((fisicoBase + espiritoBase) / 3) + bonusDons + pvGmBonus + hp.modifier` (mín. 1; subir `hpMax` nunca cura).
  - **Defesa vs. Limiar de Resistência (`LR`):** `Defesa = 13 + REF/ESP` (armadura nunca soma na Defesa e nunca subtrai do dano); `LR = (override ?? 9 + round(attr × 0.6)) + armadura + strengthenThresholds`; `Golpe Debilitante = 2 × LR`; críticos dobram exclusivamente dados elegíveis de dano (`0` Shifts se crítico abaixo da Defesa); dano abaixo de `LR` abre/consome **Guarda Alta**; Surpresa dobra os dados uma única vez no acerto e dano não soma Atributo; bônus de Shifts limitado por **Letalidade** individual da arma.
  - **Progressão, Dons, Iniciativa & Análise Tática:** níveis `1–10` sem XP (`12..17` Atributos / `18..36` Skills); Graus `1–10` (`PM = 3 × Grau`) + `giftDegreeBudget` + CBQ (`extraordinaryTraining`); Iniciativa `REF + INT` + Competências Passivas; Análise Tática (`1 PD`, `1/turno` em combate) + Vantagem Tática (`+2`/`+3`); Duelos `2d10` `0..10` Momentum (Tensão `9`/`6`, desempate em 10 Momentum) com escolhas secretas isoladas na memória privada do GM.
  - **UI & i18n:** Ficha PC com exatamente 5 abas (`bio`, `stats`, `gifts`, `inventory`, `protections`; `LIMITED` restringe à `bio`); 100% `pt-BR` com prefixo CSS `.echoes-*`.
- **Autoridade Multiplayer Fail-Closed:** Todas as 9 `CONFIG.queries` validam remetente via `authorizeQuerySender` (`query-auth.mjs`); mutações sensíveis em `Actor` passam por `EchoesActor._preUpdate`; `scripts/check-foundry.mjs` trava E2E ao mundo `FOUNDRY_WORLD` (`echoes-test`).
- **Diretórios Excluídos desta Hierarquia EGM:** `.git/`, `node_modules/`, `dist/`, `packs/` (LevelDB compilado de `packs-src/`), `assets/`, `docs/`, `playwright-report/`, `test-results/`, `tests/e2e/screenshots/`.
- **Observação de Release Packaging:** `scripts/build-release.mjs` copia recursivamente `module/`, `templates/`, `styles/`, `lang/` e `packs-src/` em `INCLUDE_PATHS`; arquivos `EGM.md` nesses diretórios são inofensivos ao Foundry v14 e à validação estática, mas serão incluídos no ZIP caso `build-release.mjs` não os filtre.

## Verification Pipeline

| Comando | Estágio / Finalidade |
|---|---|
| `npm run validate` | **Estágio 1/3** — Validador estático v14 (`python3 tests/validate-phase-a.py`): manifest, imports, 18 bans, 40 `.hbs`, 100% das chaves `ECHOES.*`/`TYPES.*`, 5 abas PC. |
| `npm run test:unit` (ou `npm test`) | **Estágio 2/3** — 54 suítes Vitest (362 casos) em Node puro cobrindo serviços, constantes, `EchoesActor._preUpdate` e compilação LevelDB temporária. |
| `npm run test:e2e:check` | Preflight HTTP `/api/status` validando Foundry v14, sistema `echoes` e trava `FOUNDRY_WORLD`. |
| `npm run test:e2e` | **Estágio 3/3** — 22 specs Playwright seriais contra Foundry v14 real (`exit 2` = bloqueado se preflight falhar). |
| `npm run test:all` | Executa sequencialmente os 3 estágios sem curto-circuito (`exit 1` em qualquer falha ou bloqueio). |
| `npm run build:packs` | Compila `packs-src/*.json` → `packs/` (LevelDB compactado `.ldb`, contagens `52/10/18`). Executar com Foundry fechado. |
| `npm run build:release` | Staging isolado em `/tmp`, build de `packs/`, geração e auditoria de `dist/echoes-v<version>.zip` + `dist/system.json` + release notes. |
