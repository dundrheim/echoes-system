# `templates/chat` — EGM Contract

> **Peanuts (Resumo):** 12 templates Handlebars v14 para cards de `ChatMessage` estilizados em `.echoes-chat-card`: 11 ativamente renderizados pelos serviços de domínio e 1 template legado não utilizado em runtime (`gm-reroll-card.hbs`). Interações clicáveis nos cards são vinculadas no hook `renderChatMessageHTML` em `module/main.mjs`.

## Public Interface & Exports

| Arquivo | Consumidor / Namespace | Responsabilidade |
|---|---|---|
| `roll-card.hbs` | `module/services/rolls.mjs` (3 fluxos: check PC, check NPC, iniciativa), `module/services/tactical-analysis.mjs` (Análise Tática), `module/services/determination.mjs` (rerrolagem 1 PD), `module/services/death-saves.mjs` (Medicina), `module/services/chat-reroll.mjs` (atualização in-place GM) | Card de teste `2d10` / Análise Tática / iniciativa / Medicina: faces dos dados (`is-crit`/`is-fumble`), nota de Vantagem Tática, breakdown, bônus suprimidos (`echoesSigned`), dificuldade/Shifts (ocultos contra observador), badge `hasGmReroll` e botão `data-action="rerollWithPD"`. |
| `attack-card.hbs` | `renderAttackCardContent` (`module/services/combat.mjs`, reusado por `chat-reroll.mjs` e `consequences.mjs`) | Card unificado de Ataque e Dano com máquina de estados `data-damage-state` (`notRolled`, `damageRolled`, `applied`): alvo/Defesa/LR condicionais (`canRevealTargetStats`), faces `2d10`, crítico `19–20`/fumble `2–3` (dobra dados de dano elegíveis), acerto/Shifts/Letalidade, origens do dano crítico, confirmação por clique direito do GM em dano pendente e rodapé interativo (`applyAttackConsequence`, `configureAttackConsequence`, `rollDeferredDamage`, `assignAttackTarget`, `rerollAttackWithPD`). |
| `damage-card.hbs` | `rollWeaponDamageManual` (`module/services/combat.mjs`) | Card de dano manual avulso (sem rolagem de acerto): cabeçalho com `subtitleOverride` opcional, faces de dano + `critDamageFaces`, total e breakdown. |
| `consequence-card.hbs` | `applyAttackConsequenceDirect`, `openApplyConsequenceDialog` via `executeApplyConsequenceCore` *(interno)* (`module/services/consequences.mjs`) | Card de resultado após aplicação de dano (apenas quando `hit === true`): faixa efetiva, perda de PV (`hpAfter/hpMax`), alterações de Guarda, Sequela registrada e badge `DOWNED` (`revealDetails` protege dados de NPC). |
| `death-save-card.hbs` | `renderDeathSaveCardHtml` (`module/services/death-saves.mjs`, reusado por `chat-reroll.mjs`) | Card interativo de Death Save 1d20 com estados `is-pending`/`is-registered` (`data-registered`), contadores `S/3` e `F/3`, badges `MORTO`/`ESTABILIZADO`, `rerolledWithPd`/`hasGmReroll` e botões `registerDeathSave` e `rerollDeathSavePd` (atualiza o mesmo card in-place). |
| `determination-card.hbs` | `postDeterminationLog` *(interno)* em `module/services/determination.mjs` (chamado por `rerollCheckWithDetermination`, `openDeterminationDialog`, `restoreDeterminationNewSession`) | Card informativo de gasto (`-cost PD`) ou ganho (`+added PD`) de Pontos de Determinação com motivo, detalhe narrativo e saldo `balance / max`. |
| `manifestation-card.hbs` | `triggerManifestationUse` (`module/services/gifts.mjs`) | Card de ativação narrativa/reativa de Manifestação: Dom pai, custo PM, ativação, recurso consumido, usos restantes, tags de efeitos, limitações e preço. |
| `tactical-card.hbs` | `performSprintAction`, `performCarefulDisengage`, `performCarelessDisengage`, `performOpportunityAttack` via `postTacticalCard` *(interno)* (`module/services/tactics.mjs`) | Card de ação tática da Fase F (Corrida, Recuo Cuidadoso, Saída de Engajamento com AoO, Ataque de Oportunidade): título, badge de alerta, resumo e lista `details`. |
| `duel-lab-card.hbs` | `duel-lab/foundry-controller.mjs` | Troca ou encerramento. Compartilha `parts/duel-lab-momentum.hbs` e `parts/duel-lab-exchange.hbs` com a Arena. Omite dados privados de NPC. |
| `duel-card.hbs` | `module/services/duel-controller.mjs` (2 pontos: troca resolvida `isExchange: true` e eventos de ciclo de vida `isExchange: false`) | Card de Duelo: resumo de Troca (postura/aposta/totais A vs B, vencedor, Momentum/Tensão, resumo narrativo, Golpe Decisivo) ou anúncio de início/desempate/encerramento/exportação. |
| `gm-reroll-card.hbs` | **NÃO RENDERIZADO EM RUNTIME** (apenas pré-carregado em `PARTIAL_TEMPLATES` de `module/main.mjs:150`) | **Legado / Obsoleto:** card separado de rerrolagem do GM, substituído na Etapa 2.5 pela atualização **in-place** do mesmo `ChatMessage` em `module/services/chat-reroll.mjs` (com badge `chat-gm-rerolled-badge` e botão injetado `chat-gm-reroll-history-btn`). |

## Invariants & Rules (Hay)

- Cards elegíveis com `forceLimit` reutilizam as ações de rerrolagem e atualizam a mesma mensagem. As rolagens substituídas aparecem em Rolagens anteriores para quem pode ler o card. A lista de rolagens do Foundry contém os resultados vigentes. Cards de Teste de Colapso ficam fora da rerrolagem. Cards de ataque mascaram consequências de NPC privado em mensagens compartilhadas.
- As seções de dano usam os ícones oficiais das afinidades do snapshot de ataque, com nomes localizados nos tooltips. As mesmas informações alimentam o dano manual e os ataques de Manifestações.

- `attack-card.hbs` exibe o rótulo do modo registrado em `attackMode.label` quando disponível no card.

- **Todos os 10 arquivos estão em `PARTIAL_TEMPLATES` (`module/main.mjs`):** pré-carregados no hook `init` via `foundry.applications.handlebars.loadTemplates`.
- **Ciclo in-place sem duplicação de mensagens:**
  - `attack-card.hbs` evolui no **mesmo** `ChatMessage` (ataque sem alvo → `assignAttackTarget` / `rollDeferredDamage` → `applyAttackConsequence` / `configureAttackConsequence` ou `rerollAttackWithPD`, sem restaurar Guarda por erro).
  - `death-save-card.hbs` evolui no **mesmo** `ChatMessage` (`pending` → `rerollDeathSavePd` (máx. 1x) → `registerDeathSave` → `registered`).
  - Rerrolagens do GM (`chat-reroll.mjs`) re-renderizam `roll-card.hbs`, `attack-card.hbs` ou `death-save-card.hbs` no **mesmo** `ChatMessage.id`, preservando `whisper`/`blind`/`author`/`speaker`, razão pela qual `gm-reroll-card.hbs` nunca é chamado.
- **Compatibilidade v14 obrigatória:** toda mensagem gerada a partir destes templates passa por `createEchoesChatMessage` (`module/services/chat.mjs`), que usa `author: game.user.id`, `CONFIG.ChatMessage.modes` e `ChatMessage#applyMode(mode)`.
- **Vinculação centralizada de cliques:** o hook `renderChatMessageHTML` em `module/main.mjs` (DOM nativo `HTMLElement`, sem jQuery) é o único ponto que conecta todos os `data-action` dos cards: `applyAttackConsequence`, `configureAttackConsequence`, `rerollWithPD`, `rerollAttackWithPD`, `rollDeferredDamage`, `assignAttackTarget`, `registerDeathSave`, `rerollDeathSavePd`, além de injetar dinamicamente `data-action="openGmRerollHistory"` exclusivamente para o GM quando `flags.echoes.gmRerollHistory` existir.
- **Helpers Handlebars:** apenas `localize` (nativo), `echoesEq` (`death-save-card.hbs`) e `echoesSigned` (`roll-card.hbs`).
- **Regras de exibição de LR:** `attack-card.hbs` suporta `targetThresholdsInfo.lr` (v2.0) com fallback legado para `major`/`severe`/`rupture` (v1.0) quando `lr` não estiver presente.

## Dependencies & System Boundaries

- **Consumidores (Inbound):** [templates/EGM.md](../EGM.md), [module/services/EGM.md](../../module/services/EGM.md) (`rolls.mjs`, `combat.mjs`, `consequences.mjs`, `death-saves.mjs`, `determination.mjs`, `gifts.mjs`, `tactics.mjs`, `duel-controller.mjs`, `chat-reroll.mjs`), [module/EGM.md](../../module/EGM.md) (`module/main.mjs` para preload e `renderChatMessageHTML`).
- **Dependências (Outbound):** [lang/EGM.md](../../lang/EGM.md) (`ECHOES.Rolls.*`, `ECHOES.Combat.*`, `ECHOES.PhaseD.*`, `ECHOES.PhaseE.*`, `ECHOES.PhaseF.*`, `ECHOES.PhaseG.*`, `ECHOES.V1.*`, `ECHOES.V2.*`, `ECHOES.DeathSaveCard.*`), [styles/EGM.md](../../styles/EGM.md) (`chat.css`, `base.css`).
- **Fronteiras de Segurança/Permissão:**
  - `attack-card.hbs`: `{{#if canRevealTargetStats}}` impede vazamento de Defesa e LR de NPCs não observáveis para jogadores (validado em `tests/validate-phase-a.py` via `testUserPermission` em `combat.mjs`).
  - Em acertos anulados, GM e jogador veem o acerto e a reação narrativa do alvo, sem explicação mecânica, gravidade ou controles de aplicação.
  - `consequence-card.hbs`: `{{#if revealDetails}}` oculta PV exatos, faixa e Sequela de NPCs secretos, revelando apenas o status `DOWNED` quando aplicável.
  - `renderChatMessageHTML`: remove do DOM o botão `rerollAttackWithPD` se `evaluateAttackPdRerollEligibility` falhar (inclui checagem `isGM || attackerActor.isOwner`), trava botões já aplicados/registrados (`consequenceApplied`, `pdRerolled`, `registered`) contra duplo clique e só injeta `openGmRerollHistory` para `game.user.isGM`.
  - Ações de jogadores sem permissão de `update` em `ChatMessage` de terceiros ou no ator alvo delegam para queries autoritativas do GM registradas em `module/main.mjs` (`registerGuardRestoreQuery`, `registerDeathSaveCardQuery`, `registerAttackPdRerollQuery`, `registerCheckPdRerollQuery`).

## Side Effects & Persistence

- Os templates são puros; os cliques conectados em `renderChatMessageHTML` executam:
  - `applyAttackConsequence` / `configureAttackConsequence` → `applyAttackConsequenceDirect` / `openApplyConsequenceDialog` (atualiza PV/Guarda/Downed do alvo, atualiza flags/HTML do `ChatMessage` de ataque e opcionalmente abre `sequela-prompt.hbs` e posta `consequence-card.hbs`).
  - `rollDeferredDamage` / `assignAttackTarget` → atualiza `rolls`, `content` e `flags.echoes.attackCard` do mesmo `ChatMessage`.
  - `rerollWithPD` / `rerollAttackWithPD` / `rerollDeathSavePd` → desconta PD do ator (1 PD em testes/ataques, 2 PD em Death Save), marca uso único nas flags e atualiza o card/posta novo resultado.
  - `registerDeathSave` → persiste `system.deathSaves` no ator e transita o card para `registered: true`.

## Verification & Tests

- [tests/EGM.md](../../tests/EGM.md) (`tests/validate-phase-a.py`): valida balanceamento Handlebars, chaves `ECHOES.*` e existência obrigatória de `roll-card.hbs`, `attack-card.hbs` e `damage-card.hbs`.
- [tests/unit/EGM.md](../../tests/unit/EGM.md): `stage67-ui-gifts-downed.test.mjs` inspeciona `consequence-card.hbs`; suítes unitárias de combate/reroll/death-saves validam os view models entregues aos cards.
- [tests/e2e/EGM.md](../../tests/e2e/EGM.md): seletores `data-testid` (`chat-roll-card`, `chat-attack-card`, `chat-damage-state-badge`, `chat-apply-consequence`, `chat-configure-consequence`, `chat-roll-deferred-damage`, `chat-assign-target`, `chat-reroll-attack-pd`, `chat-death-save-card`, `chat-death-save-register`, `chat-death-save-reroll-pd`, `chat-gm-rerolled-badge`, `chat-gm-reroll-history-btn`, `chat-consequence-card`, `chat-duel-card`) são verificados nos specs Playwright (em especial `02`, `06`, `15`, `20`, `21`).
