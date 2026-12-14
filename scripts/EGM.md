# `scripts` — EGM Contract

> **Peanuts (Resumo):** Ferramental CLI em Node.js (ESM) para compilação segura de compêndios LevelDB (`build-packs.mjs`), empacotamento e validação de releases ZIP (`build-release.mjs`), checagem de segurança da instância Foundry VTT v14 (`check-foundry.mjs`) e orquestração das suítes E2E e completa (`run-e2e.mjs`, `run-all-tests.mjs`).

## Public Interface & Exports
| Arquivo | Entrada / Comando / Artefato | Responsabilidade |
|---|---|---|
| `scripts/build-packs.mjs` | `npm run build:packs` (`node scripts/build-packs.mjs [--out <dir>]`) · exports: `OFFICIAL_PACK_SPECS`, `buildFoundryItemDoc`, `verifyCompiledPack`, `compileAllPacks` | Compila `packs-src/{arsenal,armors,gear}.json` para bancos `classic-level` (LevelDB) compactados em `.ldb`, verifica integridade pós-fechamento e remove arquivos transitórios (`LOCK`, `LOG`, `LOG.old`). |
| `scripts/build-release.mjs` | `npm run build:release` (`node scripts/build-release.mjs`) · saída: `dist/echoes-v<version>.zip`, `dist/system.json`, `dist/RELEASE_NOTES_v<version>.md` | Monta staging limpo em `/tmp`, compila `packs/` isoladamente (sem tocar em `packs/` do workspace), gera ZIP via `zip`, reextrai via `unzip` para auditar manifesto/assets/packs/exclusões e gera notas a partir de `CHANGELOG.md`. |
| `scripts/check-foundry.mjs` | `npm run test:e2e:check` (`node scripts/check-foundry.mjs`) · exports: `loadLocalEnv`, `checkFoundryStatus` | Carrega `.env` local (sem sobrescrever variáveis já definidas no shell) e consulta `GET <FOUNDRY_URL>/api/status` (timeout 5s) validando v14, mundo ativo, sistema `echoes` e trava `FOUNDRY_WORLD`. |
| `scripts/run-e2e.mjs` | `npm run test:e2e [-- <playwright-args>]` (`node scripts/run-e2e.mjs`) | Gatekeeper do Playwright E2E: aplica `checkFoundryStatus`, opcionalmente inicia/encerra Foundry Node local se `FOUNDRY_AUTO_START=true`, e delega para `npx playwright test`. |
| `scripts/run-all-tests.mjs` | `npm run test:all` (`node scripts/run-all-tests.mjs`) | Executa sequencialmente os 3 estágios (`python3 tests/validate-phase-a.py`, `npm run test:unit`, `npm run test:e2e`), imprime resumo consolidado e sai com `1` se qualquer etapa retornar `!== 0`. |

### Variáveis de Ambiente (`.env.example`) e Códigos de Retorno
| Variável / Código | Padrão / Significado | Consumidor |
|---|---|---|
| `FOUNDRY_URL` | `http://localhost:30000` (endpoint `/api/status`) | `check-foundry.mjs`, `run-e2e.mjs` |
| `FOUNDRY_WORLD` | `echoes-test` (trava obrigatória anti-campanha) | `check-foundry.mjs`, `run-e2e.mjs` |
| `FOUNDRY_AUTO_START` | `false` (`"true"` habilita spawn local se `unreachable`) | `run-e2e.mjs` |
| `FOUNDRY_APP_PATH`, `FOUNDRY_DATA_PATH` | Obrigatórias quando `FOUNDRY_AUTO_START=true` | `run-e2e.mjs` |
| `FOUNDRY_USER`, `FOUNDRY_PASSWORD`, `FOUNDRY_PLAYER_USER`, `FOUNDRY_PLAYER_PASSWORD` | Credenciais de teste carregadas via `loadLocalEnv()` para os testes Playwright (nunca versionar) | `.env` → `run-e2e.mjs` → suíte E2E |
| `exit 0` / `exit 1` / `exit 2` | `0`: `PASS` · `1`: `FAIL` · `2`: `BLOQUEADO/NÃO EXECUTADO` (`run-e2e.mjs` quando `checkFoundryStatus` falha) | `run-e2e.mjs`, `run-all-tests.mjs` |

## Invariants & Rules (Hay)
- **Compilação LevelDB sem WAL órfão (`build-packs.mjs`):**
  - `OFFICIAL_PACK_SPECS` exige exatamente `arsenal: 52 (weapon)`, `armors: 10 (armor)`, `gear: 18 (gear)` e `_id` único `/^[A-Za-z0-9]{16}$/`. (Nota: o comentário JSDoc na linha 10 ainda menciona `(8/4/8)`, legado anterior à v2.0.)
  - Grava chaves `!items!<_id>` com `sort = (sortIndex + 1) * 100000`, `ownership: { default: 0 }`, `effects: []`, `folder: null` e `_stats` determinístico (`createdTime`/`modifiedTime: 1732800000000`, `lastModifiedBy: "echoesBuilder000"`, `coreVersion` e `systemVersion` lidos de `system.json`).
  - Executa `db.compactRange("\x00", "\xff")` antes de `db.close()` e valida via `verifyCompiledPack`: presença de `CURRENT`, ausência de diretório `lost/`, existência de `.ldb` ou `.sst` e contagem exata de `!items!`.
- **Regras de empacotamento (`build-release.mjs`):**
  - `system.json.version` não pode iniciar com `"v"`; `system.json.download` deve terminar com `/echoes-v<version>.zip`; `manifest` e `download` não podem conter `localhost`, `127.0.0.1` ou `example.com`.
  - `INCLUDE_PATHS` copia **recursivamente** `system.json`, `README.md`, `CHANGELOG.md`, `module`, `templates`, `styles`, `lang`, `assets` e `packs-src` (além de `packs/` compilado no staging). **Atenção:** qualquer arquivo extra mantido dentro dessas pastas (ex.: documentação interna como `EGM.md`) também é incluído no ZIP.
  - Auditoria pós-ZIP valida `id === "echoes"`, `version`, existência de todos `esmodules`, `styles`, `languages[].path`, integridade LevelDB de todos os `packs` e ausência na raiz do ZIP de `FORBIDDEN_ENTRIES`: `node_modules`, `tests`, `scripts`, `dist`, `.git`, `.env`, `playwright-report`, `test-results`, `package-lock.json`.
  - Imprime tamanho em KiB e hashes SHA-256 do ZIP e do `dist/system.json`.
- **Trava de segurança de mundo (`check-foundry.mjs` & `run-e2e.mjs`):**
  - `checkFoundryStatus` classifica falhas em 6 motivos: `unreachable`, `http_error`, `wrong_version` (major `!== "14"`), `world_inactive`, `wrong_system` (`!== "echoes"`) e `wrong_world` (`status.world !== expectedWorld`).
  - `FOUNDRY_AUTO_START=true` só sobe o Foundry se `reason === "unreachable"` e aguarda até `45_000ms` (poll a cada `1500ms`, abortando cedo em `wrong_world`/`wrong_version`/`wrong_system`); encerra o filho via `SIGTERM` no `finally`.
- **Parser `.env` simples (`loadLocalEnv`):** ignora linhas vazias e `#`, divide no primeiro `=` sem remover aspas; variáveis já presentes em `process.env` têm precedência sobre `.env`.
- **Pipeline consolidada (`run-all-tests.mjs`):** não faz short-circuit — executa os 3 estágios mesmo se um anterior falhar, reporta status individual e termina com `exit 1` se qualquer estágio retornar `!== 0`.

## Dependencies & System Boundaries
- **Consumidores (Inbound):**
  - [`../EGM.md`](../EGM.md) (`package.json` `scripts`: `test:e2e:check`, `test:e2e`, `test:all`, `build:packs`, `build:release`).
  - [`tests/unit/EGM.md`](../tests/unit/EGM.md): `tests/unit/stage5-compendiums-integrity.test.mjs` importa diretamente `compileAllPacks`, `OFFICIAL_PACK_SPECS` e `verifyCompiledPack` de `scripts/build-packs.mjs`.
  - [`tests/EGM.md`](../tests/EGM.md): `tests/validate-phase-a.py` verifica a existência obrigatória de `scripts/check-foundry.mjs`, `scripts/run-e2e.mjs` e `scripts/run-all-tests.mjs`.
- **Dependências (Outbound):**
  - [`packs-src/EGM.md`](../packs-src/EGM.md), `system.json`, `CHANGELOG.md`, `.env` (modelo em `.env.example`).
  - Pacote npm `classic-level` (`^3.0.0`, `devDependencies`); binários de sistema `zip`, `unzip`, `python3`, `npm`, `npx` (`playwright`).
  - Suítes em [`tests/unit/EGM.md`](../tests/unit/EGM.md) e [`tests/e2e/EGM.md`](../tests/e2e/EGM.md).
- **Fronteiras de Segurança/Permissão:**
  - `scripts/` está em `FORBIDDEN_ENTRIES` de `build-release.mjs` e **nunca** é distribuído no ZIP do sistema.
  - Credenciais E2E vivem apenas em `.env` local (fora do controle de versão e do ZIP).
  - `build-release.mjs` nunca escreve em `packs/` do workspace para evitar corrupção caso o Foundry local esteja aberto.

## Side Effects & Persistence
- `build-packs.mjs` apaga (`fs.rmSync`) e recria `packs/{arsenal,armors,gear}` no diretório alvo (`packs/` por padrão ou `--out <dir>`). Não executar contra `packs/` enquanto o Foundry local estiver com o sistema aberto.
- `build-release.mjs` cria/sobrescreve `dist/echoes-v<version>.zip`, `dist/system.json` e `dist/RELEASE_NOTES_v<version>.md`, criando e removendo diretórios temporários em `os.tmpdir()` (`echoes-release-stage-*`, `echoes-release-verify-*`).
- `run-e2e.mjs` pode spawnar e encerrar (`SIGTERM`) um processo filho Node do Foundry local (`--dataPath`, `--world`) quando `FOUNDRY_AUTO_START=true`.
- `check-foundry.mjs` muta `process.env` ao chamar `loadLocalEnv()` e realiza requisição HTTP somente-leitura para `/api/status`.

## Verification & Tests
- **Checagem estática:** `npm run validate` (`python3 tests/validate-phase-a.py`) valida presença de `check-foundry.mjs`, `run-e2e.mjs` e `run-all-tests.mjs`.
- **Testes unitários:** `npm run test:unit` inclui `tests/unit/stage5-compendiums-integrity.test.mjs`, que executa `compileAllPacks` + `verifyCompiledPack` em `os.tmpdir()` verificando `.ldb`, `CURRENT`, ausência de `lost/` e `LOCK`, e contagens exatas.
- **Verificação de ambiente/release:** `npm run test:e2e:check` valida conectividade e trava `FOUNDRY_WORLD`; `npm run build:release` executa autoverificação de extração ZIP e reabertura LevelDB ao final do empacotamento; `npm run test:all` encadeia as 3 suítes.
