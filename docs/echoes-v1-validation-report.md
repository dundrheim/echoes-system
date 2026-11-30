# Relatório de Validação — Echoes v1.0.0-rc.1 (Foundry VTT v14.371)

**Data:** 2026-11-30  
**Versão Candidata:** `1.0.0-rc.1` *(aguardando aprovação explícita antes de publicar GitHub Release)*  
**Foundry VTT Validado:** `14.371` (mundo dedicado `echoes-test`, backup pré-v1.0 em `/home/crw/.local/share/FoundryVTT/Backups/echoes-test-pre-v1.0-20261130-013432`)  
**Checkpoint Git pré-v1.0:** tag `checkpoint-pre-v1.0` (`a17a948`)

---

## 1. Resumo das Execuções Automatizadas

| Suíte | Resultado | Detalhes |
|---|---|---|
| Validação estática (`npm run validate`) | **PASS (27/27)** | 0 WARN, 0 FAIL — 38 módulos `.mjs`, 31 templates `.hbs`, 100% chaves `pt-BR`, API v14 estrita |
| Testes unitários Vitest (`npm run test:unit`) | **PASS (102/102)** | 16 arquivos de teste (Fases A–H + Gates v1.0 G1–G4) |
| Compilação de Compêndios (`npm run build:packs`) | **PASS (3/3)** | `arsenal` (8), `armors` (4), `gear` (8) em LevelDB |
| Testes E2E & Multiplayer Playwright (Foundry `14.371`) | **PASS (22/22)** | Todos os 17 specs (`01` a `17`) aprovados no Foundry v14 real com 0 erros de console/página |
| Pacote Release Candidate (`npm run build:release`) | **PASS** | `dist/echoes-v1.0.0-rc.1.zip` validado com `system.json` e compêndios íntegros |

---

## 2. Matriz de Validação Echoes v1.0 (Blocos A–I)

| Bloco | Requisito / Cenário | Status | Evidência Automatizada |
|---|---|---|---|
| **A1** | PV base 3 unificado (físico + mental), Limiares Maior (`9+attr`), Severa (`12+attr`), Ruptura (`15+attr`), armadura passiva somente nos Limiares Físicos | **PASS** | `v1-g1-hp-thresholds-sequelas-migration.test.mjs`, `13-v1-g1-hp-sequelas-migration-and-gift-hp.spec.mjs` |
| **A2** | Dano físico e mental drenam a mesma reserva de PV; Ruptura => Downed instantâneo + pendência de Ferimento Permanente; idempotência por `attackId` | **PASS** | `v1-g1-hp-thresholds-sequelas-migration.test.mjs`, `13-v1-g1-...spec.mjs`, `06-phase-d-...spec.mjs` |
| **A3** | Efeito #31 `increaseMaxHP` (`+1/+2/+3`, custo experimental `3/7/12 PM` sem duplicar taxa passiva), nunca cura ao ativar e aplica clamp persistido ao desativar | **PASS** | `v1-g1-hp-thresholds-sequelas-migration.test.mjs`, `13-v1-g1-...spec.mjs` |
| **A4** | Sequelas descritivas contextuais com teto máximo `−2` não cumulativo e recuperação narrativa | **PASS** | `v1-g1-hp-thresholds-sequelas-migration.test.mjs`, `05-...spec.mjs`, `06-...spec.mjs` |
| **A5** | Remoção de mitigação de gravidade por PD (mantidos `1 PD` reroll 2d6/detalhe narrativo e `2 PD` reroll Death Save) | **PASS** | `v1-g1-hp-thresholds-sequelas-migration.test.mjs`, `13-v1-g1-...spec.mjs`, `11-phase-h2-...spec.mjs` |
| **B1–B4** | Guarda Alta universal (Alta -> Aberta em `< Maior`; 2º acerto `< Maior` garante `-1 PV` e restaura; erro restaura com `0 PV`; Severa prevalece; múltiplos atacantes; turno nunca reseta) | **PASS** | `v1-g2-guard-reckless-and-crits.test.mjs`, `14-v1-g2-guard-reckless-crits.spec.mjs` |
| **B5** | Ataque Inconsequente: `+2` configurável (`recklessAttackBonus`) apenas no ataque, abre Guarda ao rolar, cancelar preserva Guarda, desabilitado com Guarda Aberta | **PASS** | `v1-g2-guard-reckless-and-crits.test.mjs`, `14-v1-g2-guard-reckless-crits.spec.mjs` |
| **C1–C4** | Críticos Naturais 2d6 (`6,6` = `+1d6`/`+2d6` sem explodir; não converte erro em acerto; `5+5+2` não dispara; `1,1` falha automática + complicação; Death Save `1d20` intacto) | **PASS** | `v1-g2-guard-reckless-and-crits.test.mjs`, `14-v1-g2-guard-reckless-crits.spec.mjs` |
| **D1–D5** | Chat `Rerrolar (GM)` via `getChatMessageContextOptions` v14: exclusivo GM em Roll real, preserva visibilidade `blind`/`gm`/`self` sem vazamento, multi-roll, original imutável, reconciliação segura (bloqueio explícito sem snapshot), Death Save a `0 PD` | **PASS** | `v1-g3-chat-reroll-deferred-hotbar.test.mjs`, `15-v1-g3-gm-reroll-deferred-damage-hotbar.spec.mjs`, `04-gm-reroll-context-menu.png` |
| **E1–E6** | Ataque sem alvo = ataque primeiro, dano depois (`rolls.length === 1`), botão uso único `Rolar dano`, `Shifts +0`, reserva `6,6`, bloqueia `1,1`, preserva visibilidade, zero alteração em atores | **PASS** | `v1-g3-chat-reroll-deferred-hotbar.test.mjs`, `15-v1-g3-...spec.mjs`, `03-untargeted-attack-deferred-damage.png` |
| **F1–F6** | Drag-to-Hotbar de armas (`hotbarDrop`): intercepta apenas `weapon` embutida (ignora armaduras/gear/world items), macro segura por UUID, abre ataque (jamais editor), sobrevive rename e avisa limpamente após deleção | **PASS** | `v1-g3-chat-reroll-deferred-hotbar.test.mjs`, `15-v1-g3-...spec.mjs` |
| **G1–G3** | Migração não destrutiva e idempotente (`schemaVersion: 3`): preserva Consequências ocupadas em `flags.echoes.legacyConsequenceBackup`, bloqueia dano automático em `needsHpMigration`, Wizard GM desbloqueia preservando backup | **PASS** | `v1-g1-hp-thresholds-sequelas-migration.test.mjs`, `13-v1-g1-...spec.mjs` |
| **H1–H6** | Duelo 10 Momentum (`0/10` com marcadores `3`/`5`), bônus progressivo `+1` (3–4) / `+2` (5–9, substitui `+1`, nunca `+3`), `6,6`/`1,1` na Troca, `duelTensionLimit` `6`/`9` snapshottado por duelo, multiplayer sem vazamento | **PASS** | `v1-g4-duel-10-momentum-tension.test.mjs`, `16-v1-g4-duel-10-momentum-multiplayer.spec.mjs`, `05-duel-10-momentum.png` |
| **I1** | Ícone de coração do botão **Death Save** perfeitamente centralizado sem overflow/clipping em zoom `100%`, `125%` e ficha estreita (`700px`) | **PASS** | `17-v1-g5-ui-heart-and-visual-evidence.spec.mjs`, `01-death-save-heart-100.png`, `02-death-save-heart-125.png` |

---

## 3. Comparativo Estatístico Determinístico: Tensão `6` (Padrão) vs Tensão `9` (Experimental) com 10 Momentum

Executado em `tests/unit/v1-g4-duel-10-momentum-tension.test.mjs` (`seed = 2026`, `400` duelos simulados por configuração, duelistas equilibrados com competência `+3`, Jokenpô aleatório e apostas racionais conforme margem de Tensão):

| Configuração (`duelTensionLimit`) | Trocas Médias | Vitórias por 10 Momentum | Términos por Exposição de Tensão | Observação de Design |
|---|---:|---:|---:|---|
| **Tensão 6 (Padrão 1.0)** | **3,15** | **1,5%** | **98,5%** | Duelos mais rápidos e tensos; pressão de Tensão domina o desfecho. |
| **Tensão 9 (Experimental)** | **4,63** | **10,8%** | **89,3%** | Estende o duelo em ~1,5 Troca e aumenta em **7×** a frequência de vitórias por 10 Momentum. |

---

## 4. Evidências Visuais Capturadas (`docs/evidence/v1.0.0-rc.1/`)

- `docs/evidence/v1.0.0-rc.1/01-death-save-heart-100.png` — Barra PV/Guarda/Death Save em zoom 100%
- `docs/evidence/v1.0.0-rc.1/02-death-save-heart-125.png` — Barra PV/Guarda/Death Save em zoom 125%
- `docs/evidence/v1.0.0-rc.1/03-untargeted-attack-deferred-damage.png` — Card de ataque sem alvo com botão `Rolar dano`
- `docs/evidence/v1.0.0-rc.1/04-gm-reroll-context-menu.png` — Menu de contexto nativo v14 com `Rerrolar (GM)`
- `docs/evidence/v1.0.0-rc.1/05-duel-10-momentum.png` — Arena de Duelo `0/10` Momentum com marcos `3`/`5` e badges `Vantagem +1` / `Vantagem +2`
