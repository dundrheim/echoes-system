# Progresso v3.1

| Módulo | Status | Evidência |
|---|---|---|
| B0 | Concluído | Auditoria aprovada. M1–M8 verificados na base v3.0. Catálogo com 15 IDs e presets correspondentes e sete âncoras de dano/LET confirmadas. |
| B0.1 | Concluído | Checkpoint `137a4da` e protótipo `d581639` em `feature/v3.1`. Bancos LevelDB locais, capturas e configuração de agentes ficaram fora dos commits. |
| B0.2 | Concluído | Pacote modular sincronizado com a Rev12. Consulte [TESTES.md](TESTES.md) e [PINS.md](PINS.md). |
| B1.1 | Concluído no recorte | Catálogo e classificação, modos de armas e de Ataque Sobrenatural, validação de fonte e snapshots. **PASS** 239 unitários (230 do baseline e 9 regressões), 27 validações estruturais, sintaxe e diff. E2E **PENDENTE** por `wrong_world`. |
| B1.2 | Pendente | VIT e LUC. Depende de B1.1. P01 limita progressão e inicialização de LUC legada. |
| B2 e B3 | Pendentes | Resolvedor de combate e saúde. P02 afeta o desfecho de VIT zerada em ataque Mental e o saldo após Debilitante Mental quando indefinido. |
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
- **B1.2/B2/B3:** `actor-character.mjs`, `actor-npc.mjs`, `calculations.mjs`, `consequences.mjs` e `death-saves.mjs`. O campo legado `hp` já recebe dano físico e mental. A VIT continua sendo a reserva de dano convencional e a LUC terá fluxo próprio. O Debilitante Mental vigente precisa ser adequado à Rev12.
- **B5/B9:** `packs-src/arsenal.json`, `services/ranges.mjs` e `services/migrations.mjs`. Preservar IDs, customizações, saldos e cards históricos. Os 56 perfis propostos e aliases serão reconciliados em B5.

Próximo módulo do roadmap: **B1.2**, com o recorte independente de P01. As regras de afinidades seguem em B2. Edição de modos avançados de Manifestações, catálogo e munição seguem em B4–B6.
