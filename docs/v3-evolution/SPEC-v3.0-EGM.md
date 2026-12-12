# Echoes System `v3.0.0` (Evolution Update) — Especificação Técnica Central (EGM)

> **Peanuts (Resumo):** Especificação arquitetural e plano modular (`M0–M8`) para migração do **Echoes System** de `v2.1.0` (`2d6`, `SCHEMA_VERSION = 5`, `RULES_SCHEMA_VERSION = 201`) para `v3.0.0` (`2d10`, `SCHEMA_VERSION = 6`, `RULES_SCHEMA_VERSION = 300`) em **Foundry VTT v14 (`14.371`)**.
>
> **Regra de Integridade Crítica:** `M1`, `M2` e `M3` formam um conjunto atômico. Nenhuma versão intermediária que misture parcialmente `2d6` e `2d10` deve ser publicada ou instalada em mundos ativos.

---

## 1. Baseline Técnica (`M0.1`)

- **Versão vigente:** `2.1.0` (`system.json`, `package.json`, `module/constants.mjs`), branch `feat/v202-visual-tactical-intelligence` (`HEAD 0bca79b`).
- **Schemas vigentes:** `SCHEMA_VERSION = 5`, `RULES_SCHEMA_VERSION = 201`.
- **Pipeline de validação baseline (executado em M0):**
  - `npm run validate`: **27 PASS, 0 WARN, 0 FAIL**
  - `npx vitest run --reporter=dot`: **31 suítes, 182 testes PASS** (1.16s)
- **Funcionalidades recentes confirmadas em `v2.1.0` (preservar sem duplicação):**
  - Bônus de ataque por arma (`WeaponData.attackBonus`, `resolveWeaponAttackBonus`, commit `ceff8a1`).
  - Seleção de `Amplificar Teste` em ataques de arma (`collectWeaponAttackManifestations`, `resolveWeaponAttackManifestationModifiers`, commit `ceff8a1`).
  - Intensidade personalizada em Manifestações (`MANIFESTATION_INTENSITIES` inclui `"custom"`, `sanitizeCustomIntensityValue`, commit `a5135d6`).
  - Calculadora reativa de PM sugerido com regra anti-dupla cobrança (`calculateSuggestedPMCost`, commit `a5135d6`).
  - Expansão independente de detalhes de Manifestações na ficha PC (commit `a39a120`).
- **Classificação das ocorrências atuais de `2d6` no código:**
  - **Motor de resolução (migrar para `2d10` em M1–M3/M6):** `system.json` (`initiative`), `module/services/rolls.mjs`, `module/services/combat.mjs`, `module/services/determination.mjs`, `module/services/chat-reroll.mjs`, `module/services/death-saves.mjs` (apenas Medicina para estabilizar; Death Save permanece `1d20`), `module/services/duel-engine.mjs`, `module/services/duel-controller.mjs`, `module/ui/dialogs.mjs`, `module/main.mjs`, `lang/pt-BR.json`, `tests/validate-phase-a.py`.
  - **Ocorrências legítimas de `2d6` (PRESERVAR — dados de dano / placeholders / migrações):** `module/services/ranges.mjs` (dano de armas), `module/services/gifts.mjs` e `module/services/effects-catalog.mjs` (fórmula default de dano de `supernaturalAttack`), `module/services/migrations.mjs` (mapeamento legado), `templates/item/manifestation.hbs` (`placeholder="2d6"`), `packs-src/arsenal.json`.

---

## 2. Arquitetura Impactada & Ordem de Implementação (`M1–M8`)

| Módulo | Escopo Delimitado | Arquivos / Subsistemas Principais | Critério de Conclusão |
|---|---|---|---|
| **M1** | **Motor `2d10`**, críticos (`2–3` falha auto / `19–20` sucesso auto, 3% cada), Shifts (0 em crítico abaixo da CD), 11 dificuldades (`8..30+`), compatibilidade de cards históricos `2d6`. | `constants.mjs`, `config.mjs`, `rolls.mjs`, `chat-reroll.mjs`, `death-saves.mjs` (Medicina), `dialogs.mjs`, `roll-card.hbs`, `pt-BR.json`, `system.json`, `validate-phase-a.py`. | Enumeração exata 100/100 em Vitest (3%/3%), críticos com mods extremos, preservação de `1d20` e dano. |
| **M2** | **Defesas (`13 + REF/ESP`)**, ataques críticos (`19–20` acerto auto, 0 Shifts se < Def), **dano crítico dobrando apenas dados elegíveis** (sem dobrar fixos/Shifts/Letalidade/atributos), remoção do dado extra antigo de crítico, **Determinação** (rerrolagens `2d10` idempotentes). | `constants.mjs`, `calculations.mjs`, `combat.mjs`, `determination.mjs`, `attack-card.hbs`, `pt-BR.json`. | Testes de fórmulas simples/compostas (`1d6→2d6`, `2d8+1→4d8+1`, `3d6+2→6d6+2`), LR/Guarda/PV preservados, reroll multiplayer seguro. |
| **M3** | **Arena de Duelos (`2d10`)**, empates e críticos simultâneos `+1 Momentum` para ambos, regras aprovadas de crítico/falha unilateral e encerramento simultâneo, preservação de sigilo/queries/locks. | `duel-engine.mjs`, `duel-controller.mjs`, `duel-app.mjs`, `duel-card.hbs`, `pt-BR.json`. | Regressão completa de Duelos + comparação com baseline v2 (duração, Momentum, empates, concorrência). |
| **M4** | **Progressão Níveis 1–10 (sem XP):** `Atributos = 12 + floor(nível/2)` (`12..17`), `Skills = 18 + 2×(nível−1)` (`18..36`), tetos por nível (L1–3: `4/4`, L4–5: `4/5`, L6–10: `5/5`), UI de orçamentos/avisos sem clamps destrutivos. | `constants.mjs`, `calculations.mjs`, `rolls.mjs`, `echoes-actor.mjs`, `character-sheet.mjs`, `character-tab-stats.hbs`. | Testes para todos os 10 níveis, limites de rank, GM override e preservação de fichas migradas. |
| **M5** | **Dons (Graus `1–10`)**, `PM = Grau × 3`, **Orçamento compartilhado de Graus** (GM-only, independente de nível, inicializado na soma atual para PCs migrados), origem **Treinamento Extraordinário (CBQ)** com 5 pilares na infraestrutura comum de Dons. | `constants.mjs`, `item-gift.mjs`, `actor-character.mjs`, `calculations.mjs`, `echoes-actor.mjs`, `character-sheet.mjs`, `character-tab-gifts.hbs`, `gift.hbs`, `pt-BR.json`. | Graus `1..10`, PM, orçamento compartilhado, criação/remoção de Dons, permissões GM-only e CBQ. |
| **M6** | **Iniciativa (`2d10 + Reflexos + Intelecto + mods`)** e **Competências Passivas derivadas** (não persistidas): Traquejo (`PRE+INF`), Erudição (`INT+CON`), Atenção (`REF+PER`), escala 7 faixas (`0` a `11+`), tooltips. | `calculations.mjs`, `actor-character.mjs`, `rolls.mjs`, `character-sheet.mjs`, `character-tab-stats.hbs`, `tactical-panel.mjs`, `pt-BR.json`. | Testes de fórmulas, faixas, reatividade, valores extraordinários e consumidores de Iniciativa. |
| **M7** | **Análise Tática** (Ação Livre, 1 PD/tentativa, 1/turno em combate, `2d10 + INT + Skill`, sucesso `+2`, 4+ Shifts `+3`, crítico < CD = `+2`) e **Vantagem Tática** (não acumula, mantém maior, checkbox opcional desmarcado, consumo atômico, preservação em reroll, `CONFIG.queries` fail-closed). | `constants.mjs`, `actor-character.mjs`, `common-fields.mjs`, `tactics.mjs` (ou serviço dedicado), `dialogs.mjs`, `rolls.mjs`, `combat.mjs`, `determination.mjs`, `character-sheet.mjs`, `tactical-panel.mjs`, `templates/dialogs/*`, `pt-BR.json`. | Testes unitários de todas as regras + concorrência, tokens sintéticos e permissões multiplayer via `authorizeQuerySender`. |
| **M8** | **Migração `v2.1 → v3.0`** (`SCHEMA_VERSION = 6`, `RULES_SCHEMA_VERSION = 300`), polimento final de UI (alinhado ao Design Lab aprovado), regressão completa (Vitest + Playwright), auditoria de referências `2d6`, atualização de EGM/docs/CHANGELOG/Graphify e bump único para `3.0.0`. | `migrations.mjs`, `system.json`, `package.json`, `CHANGELOG.md`, `EGM.md` afetados, suíte completa. | Migração idempotente testada em fixtures, 0 regressões críticas, validação Foundry v14. |

---

## 3. Estratégia de Migração (`v2.1.0 → v3.0.0`)

- **Versionamento interno:** `SCHEMA_VERSION: 5 → 6`, `RULES_SCHEMA_VERSION: 201 → 300`, `SYSTEM_VERSION: "2.1.0" → "3.0.0"` (bump público **somente em M8**).
- **Idempotência e não-destrutividade (`migrations.mjs`):**
  - **PCs (`character`):**
    - Preservar integralmente Atributos, Skills (inclusive valores extraordinários ou acima do novo teto por nível), Nível, PV, Guarda, Sequelas, Dons, Manifestações, Inventário, Flags e tokens sintéticos.
    - Inicializar `system.giftDegreeBudget` (orçamento compartilhado de Graus) com a **soma atual dos Graus** dos Dons embutidos (nunca inferior ao já possuído).
    - Inicializar `system.tacticalAdvantage = 0` e flag de turno `tacticalAnalysisUsedThisTurn = false`.
    - Defesas (`13 + REF/ESP`), Iniciativa (`REF + INT`) e Competências Passivas são derivados puros (`prepareDerivedData`) — atualizam automaticamente sem mutação destrutiva.
  - **NPCs (`npc`):**
    - Converter Defesas absolutas armazenadas (`system.defenses.physical` e `system.defenses.mental`) aplicando **`+4`** uma única vez, protegido por flag idempotente (`flags.echoes.v3DefenseMigrated === true` / `schemaVersion < 6`), sem alterar `LR`, `PV`, bônus de ataques ou `bonusChecks`.
  - **Cards históricos e estados transitórios da v2:**
    - Cards criados na v2 (`flags.echoes.rulesVersion < 300` ou ausente) são preservados intactos e **nunca** recalculados como `2d10`.
    - Duelos ativos criados na v2 (sem `rulesVersion >= 300`) exibirão aviso de encerramento/reinício seguro ao GM em vez de misturar trocas `2d6` e `2d10`.

---

## 4. Resultados do Laboratório Matemático (`M0.2`)

Script isolado executável localmente: [`docs/v3-evolution/math-lab.mjs`](file:///home/crw/Documentos/Echoes%20System/docs/v3-evolution/math-lab.mjs) (`node docs/v3-evolution/math-lab.mjs`). Enumeração combinatória exata (`36` resultados `2d6` vs `100` resultados `2d10`) + convolução exata sobre as **15 armas reais** de `packs-src/arsenal.json` + simulação determinística (4.000 duelos/cenário).

### 4.1 Probabilidades de Sucesso, Críticos e Empilhamento de Modificadores
- **Críticos exatos:** Falha Crítica `2.78%` (v2) → **`3.00%`** (v3); Sucesso Crítico `2.78%` (v2) → **`3.00%`** (v3).
- **Curva `2d10` vs `2d6` (CD equivalente `+4`):**
  - No centro da curva (`+6` vs CD `14` v2 / CD `18` v3): sucesso base `41.67%` (v2) vs **`45.00%`** (v3).
  - Impacto marginal de modificadores no centro: cada `+1` vale **`~10%`** na v3 vs `~16.7%` na v2 (`+4` vale **`+34%`** na v3 vs `+50%` na v2). A curva mais ampla evita saturação precoce nos níveis 6–10 e valoriza Vantagem Tática (`+2`/`+3`).
  - Shifts médios em sucesso sobem de `1.57` (v2) para **`2.67`** (v3), permanecendo limitados no dano pela **Letalidade** individual de cada arma.
- **Determinação (1 PD Rerrolagem):** para veteranos (`+10` vs CD `14`/`18`), o ganho de chance de sucesso com 1 PD sobe de `+7.64%` (`91.67% → 99.31%`) na v2 para **`+16.59%`** (`79.00% → 95.59%`) na v3.

### 4.2 Análise Tática (`2d10 + Intelecto + Skill` vs CD)
| Bônus (INT+Skill) | CD 14 (`+2` / `+3` / Falha) | CD 16 (`+2` / `+3` / Falha) | CD 18 (`+2` / `+3` / Falha) |
|---:|:---:|:---:|:---:|
| `+4` | `36% / 28% / 36%` | `30% / 15% / 55%` | `22% / 6% / 72%` |
| `+6` | `34% / 45% / 21%` | `36% / 28% / 36%` | `30% / 15% / 55%` |
| `+8` | `26% / 64% / 10%` | `34% / 45% / 21%` | `36% / 28% / 36%` |
| `+10` | `18% / 79% / 3%` | `26% / 64% / 10%` | `34% / 45% / 21%` |

### 4.3 Combate com Arsenal Real (15 Armas — Atacante `+7` vs Alvo Padrão `Def 12→16`, `LR 12`, `Debil. 24`)
| Arma (Amostra Representativa) | Fórmula | Let. | Hit v2 → v3 | Dano/Hit v2 → v3 | P(≥LR) v2 → v3 | P(Debil.) v2 → v3 |
|---|---|---:|:---:|:---:|:---:|:---:|
| Soco / Chute | `1d6+4` | 3 | `83.3% → 72.0%` | `9.68 → 9.92` | `18.1% → 18.2%` | `0.00% → 0.00%` |
| Espada / Machete | `2d6+3` | 4 | `83.3% → 72.0%` | `12.52 → 13.07` | `52.2% → 48.8%` | `0.05% → 0.72%` |
| Pistola de Serviço (9mm) | `2d8+1` | 5 | `83.3% → 72.0%` | `12.72 → 13.54` | `51.4% → 48.5%` | `0.25% → 1.63%` |
| Escopeta (Cal. 12) | `3d6+2` | 4 | `83.3% → 72.0%` | `15.02 → 15.72` | `70.4% → 62.7%` | `0.56% → 2.54%` |
| Rifle de Assalto | `3d6+1` | 6 | `83.3% → 72.0%` | `14.32 → 15.40` | `64.5% → 59.2%` | `0.81% → 2.93%` |
| Rifle de Precisão (Sniper) | `3d6+3` | 7 | `83.3% → 72.0%` | `16.35 → 17.60` | `75.8% → 66.9%` | `2.72% → 5.91%` |
| Rifle Antimaterial (.50) | `4d6+3` | 8 | `83.3% → 72.0%` | `19.85 → 21.39` | `82.1% → 71.2%` | `15.15% → 20.46%` |

> [!NOTE]
> **Observação para decisão humana (sem rebalanceamento automático):** a chance global de cruzar o `LR` por ataque cai levemente na v3 (`−2%` a `−11%`) devido à taxa de acerto menor no `2d10`, mas dobrar os dados de dano em críticos (`3%`) aumenta a taxa de **Golpe Debilitante (`2×LR`)** em armas com 3–4 dados (`Escopeta 0.56%→2.54%`, `Rifle de Assalto 0.81%→2.93%`, `Sniper 2.72%→5.91%`, `.50 15.15%→20.46%`). O comportamento é coerente com o design de críticos letais e o arsenal não será alterado salvo solicitação explícita.

### 4.4 Duelos (`2d10` vs `2d6`, 4.000 simulações determinísticas)
- **Troca única exata (`Δ0`):** v3 gera `6.69%` de empates (`+1` Momentum para ambos) e Momentum médio/troca mais alto (`1.09` vs `0.90/0.79` v2) porque margens `2d10` atingem `3..4 (+2)` e `5+ (+3)` com mais frequência.
- **Duelo completo (`Tensão 6`):** duração média permanece idêntica (`3.32` trocas em v2 e v3); vitórias por 10 Momentum sobem de `1.25% → 3.00%` em `Δ0` e ficam em `20.9%` em `Δ+8`.
- **Duelo completo (`Tensão 9`):** vitórias por 10 Momentum chegam a `26.7%` (`Δ0`), `51.7%` (`Δ+4`) e `81.2%` (`Δ+8`), em `4.3–4.8` trocas.
- **10 Momentum simultâneo:** raro (`<0.05%`), mas estruturalmente possível quando ambos estão em 9 Momentum e empatam ou obtêm crítico duplo — requer confirmação da **Decisão D5**.

---

## 5. Design Lab & Protótipo Interativo (`M0.3` e `M0.4`)

- **Localização:** [`design-lab/index.html`](file:///home/crw/Documentos/Echoes%20System/design-lab/index.html) (abrir diretamente no navegador via `file://` ou `python3 -m http.server 8765 --directory design-lab`).
- **O que foi sincronizado e prototipado (sem alterar código de produção):**
  - Seletor **Proposta (`v3.0 · 2d10`) ★** vs **Baseline Atual (`v2.1.0 · 2d6`)** + modo **Comparar lado a lado** + visões **GM / Jogador** + 5 cenários (`Veterano Nível 5 CBQ+Dons`, `Iniciante Nível 1`, `Extraordinário GM`, `Orçamento Excedido`, `Sob Fogo`) + troca de Agente Ativo (`Helena Vance` / `Marcus Cole`).
  - **Motor `2d10` interativo** nos diálogos de Teste, Ataque Contextual (com `Def. 16` e dano crítico dobrando apenas os dados `4d8 + 1`) e Análise Tática (`Ação Livre · 1 PD · 1/turno`, tabela de 11 CDs `8..30+`, bloqueio sem PD ou após uso no turno + botão *Simular Novo Turno*).
  - **Progressão v3.0** (`12..17` Atributos, `18..36` Skills, tetos `4/4 → 4/5 → 5/5`), **Orçamento Compartilhado de Graus (`1–10`)**, **CBQ — Treinamento Extraordinário**, **Iniciativa `REF + INT`**, **Competências Passivas** (`Traquejo / Erudição / Atenção` com tooltips), **Cards de Chat v3.0** e **Arena de Duelos `2d10`**.

---

## 6. Decisões Aprovadas (D1–D8)

Todas as decisões abaixo foram **explicitamente aprovadas** para execução modular (`M1–M8`):

1. **D1 (M1.4 — Medicina para Estabilizar) — APROVADA:** Recalibrar `RULES.medicineStabilizeDifficulty` de `14` para **`18`** (Difícil na v3.0).
2. **D2 (M1.5 — Cards Históricos `2d6` da v2) — APROVADA:** Bloquear rerrolagens (1 PD e GM) de cards históricos `2d6`, preservando seu conteúdo intacto e exibindo aviso explícito. **Nunca consumir PD** em tentativas bloqueadas.
3. **D3 (M3.2 — Duelos: Momentum em Crítico ou Falha Crítica Unilateral) — APROVADA:** Utilizar a tabela padrão de Momentum por margem, com piso **`+1`** para vitórias automáticas por sucesso crítico (`19–20`) ou falha crítica unilateral (`2–3`) do adversário. Caso o vencedor possua resultado numérico inferior, conceder apenas **`+1` Momentum** (`calculateMomentumGain(Math.max(1, totalVencedor - totalPerdedor))` — **nunca** utilizar a diferença absoluta).
4. **D4 (M3.2 — Duelos: Falha Crítica Simultânea `2–3` vs `2–3`) — APROVADA:** Conceder **`0` Momentum** para ambos, distinguindo-se de empates convencionais (`+1` ambos) e sucessos críticos simultâneos (`+1` ambos).
5. **D5 (M3.2 — Duelos: Encerramento Simultâneo em 10 Momentum) — APROVADA:** Utilizar **Troca de Desempate em `2d10`** quando ambos alcançarem `10` Momentum simultaneamente. O primeiro vencedor de uma troca decisiva vence o Duelo. Repetir a troca em caso de empate, críticos simultâneos ou falhas críticas simultâneas, **sem acumular Momentum ou Tensão adicionais**.
6. **D6 (M2.3 — Setting `echoes.naturalCritBonusDice`) — APROVADA:** Depreciar e ocultar (`config: false`) a configuração `naturalCritBonusDice` na v3.0, garantindo que a configuração legada **não possua efeito operacional** na v3.0.
7. **D7 (M5.4 — ID Canônico de Origem CBQ) — APROVADA:** Utilizar a chave canônica `"extraordinaryTraining"` em `GIFT_ORIGINS`, com localização `pt-BR` **`"Treinamento Extraordinário"`**.
8. **D8 (M3 — Limite de Tensão Padrão em Duelos = 9) — APROVADA:** Elevar o limite padrão `duelTensionDefault` / `duelTensionMax` de `6` para **`9`** na v3.0, preservando `6` (`duelTensionShort`) como variante selecionável curta/legada e aceitando inteiros positivos customizados (`>= 1`) pelo Mestre.

---

## 7. Controle de Execução Compacto (`M0–M8`)

| Módulo | Estado | Dependências | Alterações Relevantes | Testes Realizados | Pendências | Condição de Conclusão |
|---|---|---|---|---|---|---|
| **M0** | **CONCLUÍDO** | — | `docs/v3-evolution/math-lab.mjs`, `docs/v3-evolution/SPEC-v3.0-EGM.md`, sincronização e protótipo v3.0 em `design-lab/`. Decisões D1–D7 aprovadas. | `npm run validate` (27/27 PASS), `vitest` (31/31, 182 PASS), `math-lab.mjs`, `node --check design-lab/*.js`. | — | Aprovado. |
| **M1** | **CONCLUÍDO** | M0 aprovado | Motor `2d10` (`constants.mjs`, `config.mjs`, `rolls.mjs`), críticos `2–3`/`19–20` (3%/3%), Shifts (`0` se crítico < CD), 11 CDs (`8..30`), Medicina CD `18` (D1), bloqueio de reroll em cards históricos `2d6` (D2), `naturalCritBonusDice` oculto/inativo (D6), `dialogs.mjs`, `roll-card.hbs`, `pt-BR.json`, `system.json` (`initiative`), `validate-phase-a.py`. | `npm run validate` (27/27 PASS), `vitest` (32/32 suítes, 187/187 testes PASS, incl. enumeração 100/100). | — | Aprovado. |
| **M2** | **CONCLUÍDO** | M1 | Defesas `13+REF/ESP` (`constants.mjs`, `actor-npc.mjs` default novos NPCs), `buildCriticalDamageFormula` / `resolveAttackDamageFormula` (dobra só dados elegíveis), `calculateHit` (`19–20` acerto auto com `0 Shifts` se < Def; `2–3` erro auto), remoção de `critDamageRoll` antigo, migração integral de `combat.mjs` e `chat-reroll.mjs` (ataque/dano) para `evaluateNatural2d10Faces`, proteção D2 em reroll 1 PD / query / dano pendente / alvo tardio de cards `2d6`, correção de `resolveAttackCardEffectiveLethality` para `rulesVersion >= 2`, `attack-card.hbs`, `pt-BR.json`. | `npm run validate` (27/27 PASS), `vitest` (33/33 suítes, 193/193 testes PASS). | Conversão `+4` de Defesas absolutas de NPCs legados ocorre em M8. | Aprovado. |
| **M3** | **CONCLUÍDO (Alpha 1)** | M1, M2 | Arena de Duelos `2d10` + Decisões D3, D4, D5 e D8 (`duelTensionDefault: 9`, `duelTensionShort: 6`, `duelTensionMax: 9`): precedência exata dos 9 cruzamentos em `evaluateDuelOutcome2d10`, empates e duplos críticos `+1/+1`, dupla falha crítica `0/0` (D4), vitória automática com piso `+1` sem `Math.abs` (D3), Troca de Desempate em `2d10` para `10` Momentum simultâneos com lock e repetição sem ganho extra (D5), remoção definitiva de `evaluateNatural2d6Faces`, bloqueio `isLegacy2d6DuelState` fail-closed pós-`authorizeQuerySender`, `duel-app.mjs`, `duel-arena.hbs`, `duel-card.hbs`, `pt-BR.json`, `design-lab/phase2-views.js`, `math-lab.mjs`. | `npm run validate` (27/27 PASS), `vitest` (34/34 suítes, 199/199 testes PASS), `math-lab.mjs`, `node --check design-lab/*.js`, `rg evaluateNatural2d6Faces` (0 em `module/`). E2E Playwright `PENDENTE` (servidor Foundry offline). | Aguardando aprovação explícita para avançar para M4 (versão pública mantida em `2.1.0` até M8). | **Checkpoint Alpha 1 — Core (`M1–M3`) integrado e validado.** |
| **M4** | **CONCLUÍDO** | Alpha 1 (`M1–M3`) | Progressão `L1–10` sem XP (`constants.mjs`, `calculations.mjs`, `rolls.mjs`, `echoes-actor.mjs`, `character-sheet.mjs`, `character-stats.hbs`, `pt-BR.json`): fórmulas `12 + floor(L/2)` (`12..17`) e `18 + 2*(L-1)` (`18..36`), tetos convencionais por faixa (`4/4` L1–3, `4/5` L4–5, `5/5` L6–10), controle de nível exclusivo do GM (stepper na ficha + bloqueio em `_preUpdate`/`_prepareSubmitData`/`#onStepLevel`), preservação não destrutiva de ranks/PV/PD/Guarda/Sequelas/Dons ao reduzir nível, badge de tetos e alertas de orçamento. | `npm run validate` (27/27 PASS), `vitest` (35/35 suítes, 205/205 testes PASS). | E2E Playwright Alpha 1 e validação visual no Foundry permanecem `PENDENTE` (servidor offline). | Aprovado. |
| **M5** | **CONCLUÍDO** | M4, D7 | Graus `1–10` (`PM = Grau × 3`, `3–30 PM`, sem teto no DataModel para valores extraordinários do GM), orçamento compartilhado `system.giftDegreeBudget` (GM-only, independente do nível, preservação de `0` explícito vs legado `null`), origem canônica `extraordinaryTraining` (`"Treinamento Extraordinário"`), governança em `EchoesActor`/`EchoesItem` e ambas as sheets, UI `character-gifts.hbs` e `gift.hbs`, preparação em `migrations.mjs` (`computeInitialGiftDegreeBudget`). | `npm run validate` (27/27 PASS), `vitest` (36/36 suítes, 213/213 testes PASS). | E2E Playwright Alpha 1 e validação visual no Foundry permanecem `PENDENTE` (servidor offline). | Aprovado. |
| **M6** | **CONCLUÍDO** | M1, M4 | Iniciativa `Reflexos + Intelecto` em `2d10` (`calculations.mjs`, `rolls.mjs`, `character-header.hbs`, `pt-BR.json`) preservando modificadores de Manifestações, NPCs e Combat Tracker; Competências Passivas derivadas em memória (`Traquejo = PRE + Influência`, `Erudição = INT + Conhecimento`, `Atenção = REF + Percepção`) com função compartilhada `classifyPassiveCompetency` (`0` Inexistente .. `11+` Extra-humana), seção compacta somente leitura `pc-passive-competencies` em `character-stats.hbs` e tooltips de fórmula/escala. | `npm run validate` (27/27 PASS), `vitest` (37/37 suítes, 218/218 testes PASS). | E2E Playwright Alpha 1 e validação visual no Foundry permanecem `PENDENTE` (servidor offline). | Aprovado. |
| **M7** | **CONCLUÍDO (Checkpoint Beta)** | M1, M2, M6 | Análise Tática (Ação Livre, `1 PD`, `1/turno` em combate via `tacticalAnalysisLastTurnKey` + combate por turno, GM fora de combate) + Vantagem Tática (`system.tacticalAdvantage`, `+2`/`+3`, crítico `19–20` < CD = `0` Shifts → `+2`, não acumula/mantém maior, excluída da Análise Tática, checkbox desmarcado opcional em testes/ataques com consumo atômico, preservação em reroll PD, card `CMP-STS-06` na ficha, limpeza manual de fim de cena pelo GM no Painel Tático, `CONFIG.queries["echoes.tacticalAnalysis"]` fail-closed, preparo M8 em `migrations.mjs`). | `npm run validate` (27/27 PASS), `vitest` (38/38 suítes, 225/225 testes PASS, incl. `v3-m7-tactical-analysis.test.mjs`). | E2E Playwright Checkpoint Beta (`M4–M7`) e validação visual no Foundry `PENDENTE` (servidor offline). | **Checkpoint Beta (`M4–M7`) concluído e validado em suíte unitária; aguardando aprovação para M8.** |
| **M8** | **CONCLUÍDO** | M1–M7 | Migração `v2 → v3` (`SYSTEM_VERSION = "3.0.0"`, `SCHEMA_VERSION = 6`, `RULES_SCHEMA_VERSION = 300`, aliases `buildV3ActorMigrationUpdate` / `migrateWorldToV3`), conversão `+4` única em `defenses` de NPCs (`flags.echoes.v3DefenseMigrated`), inicialização não destrutiva de `giftDegreeBudget`/`tacticalAdvantage`/`tacticalAnalysisLastTurnKey` em PCs, preload de `tactical-analysis.hbs`, limpeza de comentários legados `2d6`, atualização de `system.json`, `package.json`, `CHANGELOG.md`, `README.md`, contratos `EGM.md` e grafo Graphify. | `npm run validate` (27/27 PASS), `vitest` (39/39 suítes, testes unitários PASS incl. `v3-m8-migration-release.test.mjs`), `GRAPHIFY_BACKEND=none graphify update .`. | E2E Playwright contra instância Foundry v14 (`M1–M8`) `PENDENTE` (servidor offline); `commit`/tag/release aguardam autorização humana. | Implementação v3.0.0 concluída; pronta para revisão, validação E2E em Foundry e publicação autorizada. |
