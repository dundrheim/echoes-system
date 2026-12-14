# `tests/unit` — EGM Contract

> **Peanuts (Resumo):** Suíte de testes unitários em Node (`vitest`, `environment: "node"`, `globals: false`) com **30 arquivos (`*.test.mjs`) e 175 casos (`it`)** validando regras puras de domínio em `module/services/`, constantes/configuração, normalização v14, integridade de compêndios (`scripts/build-packs.mjs`) e regressões pós-auditoria (A1–A5) até `v2.0.1`, sem depender de instância Foundry ativa.

## Public Interface & Exports

### Configuração (`vitest.config.mjs`)

| Chave | Valor | Efeito |
| --- | --- | --- |
| `test.include` | `["tests/unit/**/*.test.mjs"]` | Descobre exclusivamente os 30 arquivos `.test.mjs` deste diretório. |
| `test.environment` | `"node"` | Execução pura em Node.js sem DOM/browser. |
| `test.reporters` | `["verbose"]` | Exibe cada bloco `describe` e caso `it` individualmente. |
| `test.globals` | `false` | Obriga importação explícita de `{ describe, it, expect }` de `"vitest"`. |

### Núcleo Matemático, Rolagens, Combate e Compatibilidade v14 (7 suítes · 42 casos)

| Suíte | Casos | Módulos sob teste | Responsabilidade / Cobertura |
| --- | ---: | --- | --- |
| `data-normalization-v14.test.mjs` | 4 | `constants.mjs`, `services/chat.mjs` | IDs canônicos, mapeamento de modos legados v13→v14 (`CONFIG.ChatMessage.modes`), `createEchoesChatMessage` (`author` + `applyMode`). |
| `defenses-thresholds-initiative.test.mjs` | 7 | `services/calculations.mjs` | Defesas (9+Ref / 9+Esp), LR único (`9+RF/RM`) e `2×LR`, armadura só no LR, separação `amplifyDefense` vs `strengthenThresholds`, iniciativa, PM (`3×Grau`). |
| `attribute-radar-chart.test.mjs` | 4 | `constants.mjs`, `services/calculations.mjs` | Geometria pentagonal do Radar (FIS no topo, sentido horário), escala convencional 0–5, expansão extraordinária GM e fallback sem `NaN`. |
| `rolls-and-difficulties.test.mjs` | 12 | `services/rolls.mjs`, `services/modifiers.mjs` | Motor `2d6`, probabilidades exatas, dificuldades v1.1 (`8/11/14/17/20/23`), criação 12/18, liberdade GM sem clamp e teto `-2` de sequelas. |
| `combat-weapons-damage.test.mjs` | 8 | `services/ranges.mjs`, `services/combat.mjs` | 15 presets v2.0, faixas de alcance abstrato (`0/-2/inviável`), penalidade Engajado (`-1/-2`), dano sem Atributo, shifts, Figurante NPC e idempotência `attackId`. |
| `attack-pd-reroll.test.mjs` | 3 | `services/combat.mjs`, `services/determination.mjs` | Hotfix rerrolar ataque errado com 1 PD: elegibilidade (`!pdUsed`), transição Erro→Acerto (Shifts/Letalidade/6,6) e Erro→Erro (1,1 + Guarda Aberta). |
| `combat-duel-ux-improvements.test.mjs` | 4 | `services/calculations.mjs`, `services/consequences.mjs`, `services/duel-engine.mjs` | PV base livre vs PV efetivo com Dom (sem cura ao elevar base), aplicação direta sem sequela vazia, estilo de ataque entre Trocas e Guia Rápido de Duelos. |

### Fases D–H: Consequências, Dons, Tática, Duelos e Infraestrutura (8 suítes · 56 casos)

| Suíte | Casos | Módulos sob teste | Responsabilidade / Cobertura |
| --- | ---: | --- | --- |
| `phase-d-consequences-pd-deathsaves.test.mjs` | 14 | `services/consequences.mjs`, `services/death-saves.mjs`, `services/determination.mjs` | Agravamento em cadeia SPEC §12.1–12.6, Downed/overflow, Crítico, Figurante, mitigação 2 PD legada, Death Saves `1d20`, Medicina Dif. 14 e saldo de PD. |
| `phase-e-gifts-manifestations.test.mjs` | 5 | `services/gifts.mjs`, `services/calculations.mjs`, `services/modifiers.mjs` | Múltiplos Dons independentes, não-empilhamento + override `gmAllowStack`, ativações (Passivo/Ativo/Reativo/Automático), arma virtual `supernaturalAttack` e PM sugerido. |
| `effects-catalog-and-migrations.test.mjs` | 7 | `services/effects-catalog.mjs`, `services/migrations.mjs`, `services/modifiers.mjs` | Catálogo de 33 efeitos em 4 categorias (`9+10+6+8`), busca accent-insensitive, status real de automação e migrações idempotentes v0.3.0. |
| `phase-f-tactics-initiative.test.mjs` | 5 | `services/tactics.mjs` | Flanco melee (`+0/+1/+2`), Corrida (2 faixas + Mobilidade), economia de ações (Principal/Movimento/Reação + extras), AoO e Recuo Cuidadoso, pares simétricos de Engajamento. |
| `phase-g-duel-engine.test.mjs` | 6 | `services/duel-engine.mjs` | Jokenpô (`+2`/`+0`), Apostas (`0/1/2`), margens de Momentum, Prioridade só na 1ª Troca, vitória em 10 Momentum antes de Exposição (Tensão 6) e sigilo de submissões. |
| `phase-h1-compendiums-sorting-chat-rename.test.mjs` | 8 | `constants.mjs`, `services/rename-sync.mjs`, `services/chat.mjs` (+ `fs`) | Compêndios em `system.json`/`packs-src/` (15 armas, 4 armaduras, 8 gear, IDs 16 chars), ordenação pt-BR das 15 Skills, `core.messageMode` e sync `prototypeToken.name`. |
| `phase-h2-levels-and-pd.test.mjs` | 7 | `constants.mjs`, `services/calculations.mjs`, `services/rolls.mjs`, `services/death-saves.mjs`, `services/determination.mjs`, `services/migrations.mjs` | Níveis 1–10 v1.1 (`+2` skills/nível, atributos `12..18`, Skill 5 no nível 2+), redução não-destrutiva, migração `level=1` e rerrolagem Death Save = 2 PD (1×). |
| `phase-h3-duel-ux-history.test.mjs` | 4 | `services/duel-engine.mjs` | Defaults GM (`showToAll=false`, `publishExchangeCards=true`), `exchangeId` idempotente e narrativa determinística de Trocas/Empates/Exposição. |

### Evolução v1.0 (Gates G1–G4 e Etapas 1–7) (11 suítes · 37 casos)

| Suíte | Casos | Módulos sob teste | Responsabilidade / Cobertura |
| --- | ---: | --- | --- |
| `v1-g1-hp-thresholds-sequelas-migration.test.mjs` | 6 | `constants.mjs`, `calculations.mjs`, `combat.mjs`, `consequences.mjs`, `gifts.mjs`, `modifiers.mjs`, `effects-catalog.mjs`, `migrations.mjs` | PV unificado físico+mental, Limiares M/S/R, Sequelas teto `-2`, remoção de mitigação PD em v1.0, efeito #31 `increaseMaxHP` e migração com backup não-destrutivo. |
| `v1-g2-guard-reckless-and-crits.test.mjs` | 3 | `consequences.mjs`, `combat.mjs`, `rolls.mjs`, `death-saves.mjs`, `tactics.mjs` | Ciclo da Guarda Alta/Aberta (turno não reseta), Ataque Inconsequente e críticos naturais `2d6` (`6,6` sem explosão / `1,1` falha automática, `1d20` intocado). |
| `v1-g3-chat-reroll-deferred-hotbar.test.mjs` | 3 | `chat-reroll.mjs`, `combat.mjs`, `hotbar.mjs` | Elegibilidade `canUserGmRerollMessage` + preservação de visibilidade, ataque sem alvo com snapshot atômico e Drag-to-Hotbar exclusivo para armas embutidas. |
| `v1-g4-duel-10-momentum-tension.test.mjs` | 3 | `duel-engine.mjs` | Bônus progressivo `0..2=+0`, `3..4=+1`, `5..9=+2`, vitória em 10 Momentum, snapshot Tensão 6 vs 9 e `6,6`/`1,1` em duelo. |
| `stage1-extra-attack.test.mjs` | 3 | `constants.mjs`, `effects-catalog.mjs`, `gifts.mjs` | 32º efeito `extraAttack` (`3/6/9 PM`), limites por intensidade/cena/turno e bloqueio em AoO/Reação/Duelo/Área. |
| `stage2-unified-attack-damage-card.test.mjs` | 3 | `combat.mjs` | Resumo unificado no card (`formatResolvedDamageSummary`), `detectTargetStateDrift` e `serializeRollsForChatUpdate` v14. |
| `stage25-gm-reroll-inplace.test.mjs` | 4 | `chat-reroll.mjs` | Filtro estrito de cards Echoes/GM, reconciliação manual pós-aplicação, histórico auditável e preservação de `whisper`/`blind` (Set ou Array). |
| `stage3-sequelas-scars.test.mjs` | 4 | `constants.mjs`, `consequences.mjs`, `modifiers.mjs`, `migrations.mjs` | Sequelas por atributo afetado (5 atributos + genérico), separação origem físico/mental, recomendação contextual `-2` e migração `affectedAttribute`. |
| `stage4-surprise-attack-bonus.test.mjs` | 2 | `constants.mjs`, `combat.mjs`, `rolls.mjs` | Surpresa concede exatamente `+4` no acerto e `0` no dano, respeitando teto de Shifts. |
| `stage5-compendiums-integrity.test.mjs` | 3 | `compendium-seed.mjs`, `scripts/build-packs.mjs` (+ `fs`/`os`) | `findMissingCatalogEntries` idempotente, compilação LevelDB (`compileAllPacks` + `verifyCompiledPack`) sem `lost/`/`LOCK` e manifesto dos 3 compêndios. |
| `stage67-ui-gifts-downed.test.mjs` | 3 | Leitura estática de `templates/`, `module/data/`, `lang/pt-BR.json` | Contratos de markup/i18n: remoção de inputs legados do Dom preservando schema, 6 dimensões da Manifestação e remoção de `(letal)` na UI preservando `downed.lethal`. |

### Balanceamento v1.1, v2.0, v2.0.1 e Regressões Pós-Auditoria (4 suítes · 40 casos)

| Suíte | Casos | Módulos sob teste | Responsabilidade / Cobertura |
| --- | ---: | --- | --- |
| `v11-balance-update.test.mjs` | 14 | `constants.mjs`, `config.mjs`, `calculations.mjs`, `rolls.mjs`, `death-saves.mjs`, `effects-catalog.mjs`, `modifiers.mjs`, `gifts.mjs`, `combat.mjs`, `ranges.mjs`, `migrations.mjs`, `duel-engine.mjs` (+ `fs`) | Atributos 0–5, Dificuldades `+1`, Defesas sem `0.6`, tabela completa `round(attr * 0.6)` (0..10), #33 `amplifyLethality` (alias `offensivePotential`), Arsenal v2.0 e limpeza de Cicatrizes. |
| `v20-damage-lr-lethality-arsenal.test.mjs` | 8 | `constants.mjs`, `calculations.mjs`, `combat.mjs`, `consequences.mjs`, `effects-catalog.mjs`, `modifiers.mjs`, `ranges.mjs`, `migrations.mjs` (+ `fs`) | Tabela canônica LR / `2×LR`, escada de dano em degraus de 3, Resiliência Sobrenatural em Chefe, Letalidade individual vs Shifts, 15 armas v2.0 e migrações PC/NPC/armas. |
| `v201-pv-model-c-pm-calc-ux-fixes.test.mjs` | 10 | `constants.mjs`, `calculations.mjs`, `combat.mjs`, `death-saves.mjs`, `effects-catalog.mjs`, `gifts.mjs`, `migrations.mjs` (+ `fs`) | Modelo C (`4 + floor((Fís+Esp)/3)` + `pvGmBonus`), rótulos de Intensidade, 6 Dimensões + Calculadora PM (46 efeitos), `evaluateMissGuardRestoration`, Death Save no card (2 PD) e UI de Duelo. |
| `phase-a-stabilization-regressions.test.mjs` | 8 | `query-auth.mjs`, `combat.mjs`, `consequences.mjs`, `death-saves.mjs`, `determination.mjs`, `duel-controller.mjs`, `duel-engine.mjs`, `chat-reroll.mjs`, `documents/echoes-actor.mjs` (import dinâmico) | Regressões críticas A1–A5: autorização fail-closed de `CONFIG.queries`, serialização/recuperação pós-F5 de Duelos, Letalidade em dano manual/alvo tardio, validação `_preUpdate` de PV e gasto concorrente de PD / Rerrolar GM. |
| `v31-b41-manifestations.test.mjs` | 9 | `constants.mjs`, `effects-catalog.mjs`, `gifts.mjs`, `affinities.mjs`, `attack-modes.mjs`, `combat.mjs`, `ui/health.mjs`, `documents/echoes-item.mjs` | B4.1 (§§6.1–6.3): custos PM de Proteções/Imunidades/Penetração/Superar Imunidade/Regeneração/Vulnerabilidade, máximo sem soma, escopo/condições/origem/piso LR 2, multitag, `imbueAttack`/`alterDamageType`, Guarda Inquebrável, Regeneração, depreciação não destrutiva, segurança fail-closed e aba Proteções. |
| `v31-b6-ammunition.test.mjs` | 8 | `constants.mjs`, `ammunition.mjs`, `attack-modes.mjs`, `combat.mjs`, `migrations.mjs` | B6 (§7): consumo 1/ação (acerto/erro/crítico/falha/adicional/reação/decisivo), carga 0 vs modo corpo a corpo, isenção em rerrolagem/dano manual/duelo, recarga compatível e descarte parcial, munição especial sem bônus de dano e snapshot independente, fail-closed, trava de concorrência e migração idempotente. |
| `v31-b42-ammo-manifestations.test.mjs` | 6 | `constants.mjs`, `effects-catalog.mjs`, `ammunition.mjs`, `attack-modes.mjs`, `tactics.mjs` | B4.2 (§7): catálogo de 46 efeitos (sem `infiniteAmmo`), custos PM (`3`/`6`, `3`, `4`), `expandedCapacity` (+2 CAP não cumulativo + clamp), `fastReload` (Movimento / Ação Livre 1×/turno + reset de turno), `manifestedAmmo` (dispensa reserva, mantém ação, apenas propriedades autorizadas), segurança fail-closed e trava de concorrência. |
| `v31-b5-arsenal.test.mjs` | 7 | `constants.mjs`, `ranges.mjs`, `attack-modes.mjs`, `gifts.mjs`, `combat.mjs`, `migrations.mjs`, `documents/echoes-item.mjs` (+ `fs`) | B5 (§§8–9): 56 perfis canônicos, 7 âncoras `†`, 52 entradas em `arsenal.json` (51 concretas + 1 `Ataque Sobrenatural Modular`), 26 perfis de munição, aliases legados, modos (`halberd`, `stunBaton`, `chainsaw`, `bow`/`crossbow`), projeções ao vivo, autorização fail-closed PC/NPC e migração idempotente. |
| `v31-b7-equipment.test.mjs` | 7 | `constants.mjs`, `affinities.mjs`, `calculations.mjs`, `combat.mjs`, `migrations.mjs`, `ui/health.mjs` (+ `fs`) | B7 (§10): 9 presets §10 e 10 entradas em `armors.json` (4 `_id`s legados preservados), regra de 1 armadura física por vez, múltiplas Proteções sem soma, origem Sobrenatural e escopo Ambas sem inferência por tag, Relíquia com Imunidade/Guarda Inquebrável, bloqueio de duplicação de LR legado, migração idempotente e `getItemDefensiveGrants` fail-closed. |
| `v31-b8-gameplay.test.mjs` | 9 | `duel-engine.mjs`, `affinities.mjs`, `mental-health.mjs`, `determination.mjs`, `combat.mjs`, `effects-catalog.mjs`, `attack-modes.mjs`, `ammunition.mjs` (+ `fs`) | B8 (§§2.5–2.6, §13) + ajustes UX: Duelos v3.1 sem Tensão com aposta voluntária em LUC, Colapso em Duelo → Golpe Decisivo sem restaurar LUC, migração idempotente de Duelo legado, expiração Off-Time, feedback qualitativo + supressão GM sem vazamento, card narrativo de Colapso + `rollManualCollapseTest`, Forçar o Limite sem `1 PD`, 10 munições em `gear.json` + dedução automática, efeitos depreciados ocultos em busca e `damageTags` em `supernaturalAttack`. |

## Invariants & Rules (Hay)

- **Isolamento de globais Foundry:** apenas 4 suítes fazem stub de `globalThis` (`data-normalization-v14`, `phase-a-stabilization-regressions`, `phase-h1-compendiums-sorting-chat-rename`, `v11-balance-update`). As outras 26 testam funções puras sem depender de `game`/`foundry`/`CONFIG`.
  - *Divergência menor:* `phase-h1-compendiums-sorting-chat-rename.test.mjs` atribui `globalThis.game` e `globalThis.foundry` em `beforeEach` sem `afterEach` de restauração (seguro pelo isolamento de worker por arquivo do Vitest, mas diferente das outras 3).
- **Zero testes ignorados:** não existem `it.skip`, `describe.skip` ou `it.only` em nenhuma das 30 suítes.
- **Fronteira de cobertura unitária:** cobrem diretamente **23 módulos** (todos os 20 arquivos de `module/services/`, `constants.mjs`, `config.mjs` e `documents/echoes-actor.mjs` via import dinâmico). Os 17 módulos acoplados ao runtime do Foundry (`module/data/*`, `module/documents/echoes-item.mjs`, `module/main.mjs`, `module/sheets/*`, `module/ui/*`) são validados pela suíte E2E ([`../e2e/EGM.md`](../e2e/EGM.md)) e pelo validador estático ([`../EGM.md`](../EGM.md)).
- **Títulos legados preservados (sem falha funcional):** `stage5-compendiums-integrity.test.mjs` menciona `(8/4/8)` no título embora valide `spec.expectedCount` (`15/4/8`); `stage67-ui-gifts-downed.test.mjs` menciona `mantendo os 7 campos` no título do caso 6.3 enquanto o caso 6.1–6.2 já valida explicitamente as 6 dimensões v2.0.1 (sem `intensity`).

## Dependencies & System Boundaries

- **Consumidores (Inbound):** `npm test`, `npm run test:unit`, `npm run test:unit:watch` (`package.json`), pipeline consolidada `scripts/run-all-tests.mjs` ([`../../scripts/EGM.md`](../../scripts/EGM.md)) e [`../EGM.md`](../EGM.md).
- **Dependências (Outbound):** `vitest` (`^5.1.2`), [`../../module/services/EGM.md`](../../module/services/EGM.md), [`../../module/documents/EGM.md`](../../module/documents/EGM.md), [`../../module/EGM.md`](../../module/EGM.md), [`../../scripts/EGM.md`](../../scripts/EGM.md) (`compileAllPacks` via `classic-level`), além de leitura estática de [`../../packs-src/EGM.md`](../../packs-src/EGM.md), [`../../templates/EGM.md`](../../templates/EGM.md), [`../../lang/EGM.md`](../../lang/EGM.md) e `system.json`.
- **Fronteiras de Segurança/Permissão:** nenhuma credencial, rede ou instância Foundry é acessada; `phase-a-stabilization-regressions.test.mjs` valida em memória todas as travas fail-closed de `CONFIG.queries` (`query-auth.mjs`) e integridade de ownership/GM em mutações críticas.

## Side Effects & Persistence

- **Disco temporário:** `stage5-compendiums-integrity.test.mjs` cria um diretório temporário via `fs.mkdtempSync(path.join(os.tmpdir(), "echoes-packs-test-"))`, compila bancos LevelDB nele e remove tudo em `finally` (`fs.rmSync(..., { recursive: true, force: true })`).
- **Leituras somente-leitura:** 5 suítes usam `fs.readFileSync` em arquivos versionados (`system.json`, `packs-src/`, `templates/`, `lang/pt-BR.json`, `module/data/`). Nenhum arquivo do repositório é alterado.

## Verification & Tests

- Execução completa: `npm run test:unit` (ou `npm test` → `vitest run`).
- Modo watch: `npm run test:unit:watch` (`vitest`).
- Suíte individual: `npx vitest run tests/unit/<arquivo>.test.mjs`.
- Pipeline completa (estático + unitário + E2E): `npm run test:all` (`node scripts/run-all-tests.mjs`).
