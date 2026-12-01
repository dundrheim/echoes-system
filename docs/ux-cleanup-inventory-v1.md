# Echoes v1.0 — Inventário Visual de Limpeza Narrativa (Passo UX-1)

> **Status:** **PASSOS UX-1, UX-2, UX-3 E UX-4 CONCLUÍDOS.**
> Grupos aprovados pelo proprietário e aplicados: **A1, B1, C1, D1 e E**, com verificação visual Antes/Depois no Foundry VTT v14.371 (`echoes-test`).

## Evidências Visuais Reais Capturadas (Foundry VTT v14.371 — mundo `echoes-test`)

| Tela | Arquivo de Screenshot |
| --- | --- |
| Ficha PC — Cabeçalho + Bio + Cicatrizes Permanentes | `tests/e2e/screenshots/ux1-pc-bio.png` |
| Ficha PC — Atributos e Skills | `tests/e2e/screenshots/ux1-pc-stats.png` |
| Ficha PC — Dons, Manifestações e Ataque Adicional | `tests/e2e/screenshots/ux1-pc-gifts.png` |
| Ficha PC — Inventário e Compêndios | `tests/e2e/screenshots/ux1-pc-inventory.png` |
| Ficha NPC — Limiares, PV, Guarda, Sequelas e Cicatrizes | `tests/e2e/screenshots/ux1-npc-sheet.png` |
| Editor de Manifestação — Efeitos (32) e Dimensões | `tests/e2e/screenshots/ux1-manifestation-editor.png` |
| Chat — Card Unificado de Ataque e Dano Resolvido | `tests/e2e/screenshots/ux1-chat-attack-card.png` |
| Arena de Duelo — Tela Inicial / Multiplayer | `tests/e2e/screenshots/ux1-duel-arena.png` |

---

## Grupo (A) — Cabeçalho e Status (PC & NPC)

| Ação | Origem (arquivo / chave) | Antes (texto atual real) | Proposta | Informação preservada |
| --- | --- | --- | --- | --- |
| **Colapsar em tooltip** | `templates/actor/parts/character-header.hbs` / `ECHOES.Header.baseLabel` | `Base 12` / `Base 11` (subtítulo abaixo de Defesa Física/Mental) | Exibir apenas o total (`12` / `11`) quando não houver bônus de Dom; manter composição detalhada no tooltip nativo (`title`) | Total de Defesa e composição completa Base + Dom no tooltip |
| **Colapsar em tooltip** | `templates/actor/parts/character-header.hbs` / `ECHOES.V1.ruptureShortHint` | `R = Ruptura / Downed` repetido nos dois cartões de Limiares | Mover explicação para o tooltip do badge `R` (já existe `ECHOES.V1.ruptureThresholdTooltip`) e exibir só modificadores reais (`+2 Armadura`, `+1 Dom`) | Significado de `M / S / R` e valores numéricos exatos dos 6 limiares |
| **Renomear** | `templates/actor/parts/character-header.hbs` / `ECHOES.Header.physicalThresholds` & `mentalThresholds` | `LIMIARES FÍSICOS (M/S/R)` / `LIMIARES MENTAIS (M/S/R)` | `Limiares Físicos` / `Limiares Mentais` (os rótulos `M`, `S`, `R` já aparecem logo abaixo) | Todos os 3 valores numéricos e siglas M/S/R |
| **Colapsar em tooltip** | `templates/actor/parts/consequences.hbs` / `ECHOES.V1.sequelaCapHint` | `· máx. −2 contextual, não cumulativo` ao lado de `SEQUELAS ATIVAS (1)` | Mover a regra de teto para tooltip (`title`) do título `Sequelas Ativas (N)` | Contagem de sequelas ativas, origem, atributo afetado e selo `−2` |
| **Renomear** | `templates/actor/npc.hbs` / `ECHOES.Npc.thresholdsTitle` | `Limiares Editáveis (Maior / Severa / Ruptura)` | `Limiares de Dano` (e labels curtos `Maior`, `Severa`, `Ruptura` com `−1 PV` / `−2 PV + Sequela` / `Downed` em tooltip) | Os 6 inputs numéricos editáveis e regras no tooltip |
| **Manter** | `templates/actor/parts/character-header.hbs` & `consequences.hbs` | `MI13 // C.O.P.S. — ARQUIVO SIGILOSO`, `PD 3/3`, `Ação / Movimento / Reação`, `PV 3 / 3`, `Guarda Alta / Aberta`, `DOWNED`, `Death Save` | Manter integralmente | Identidade temática MI13 e todos os indicadores críticos de mesa |

**Opções de tradeoff para o Grupo (A):**
- **Opção A1 (Recomendada):** Enxugar subtítulos redundantes (`Base 12`, `R = Ruptura / Downed`, `máx. −2 contextual`) para tooltips acessíveis (`title` + `aria-label`), mantendo 100% dos números e badges.
- **Opção A2 (Conservadora):** Manter `R = Ruptura / Downed` apenas no cartão de Limiares Físicos e simplificar apenas títulos de NPC.

---

## Grupo (B) — Atributos, Skills e Combate (PC & Diálogos)

| Ação | Origem (arquivo / chave) | Antes (texto atual real) | Proposta | Informação preservada |
| --- | --- | --- | --- | --- |
| **Remover artefato de dev** | `templates/actor/parts/character-stats.hbs` / `ECHOES.Stats.creationMode` | `Modo Criação (Protótipo: 7 Atributos / 18 Skills)` | `Modo Criação` (mover detalhes de orçamento por nível para tooltip) | Trava de criação e orçamentos exibidos nos pills ao lado |
| **Renomear** | `templates/actor/parts/character-stats.hbs` / `ECHOES.Stats.attributesTitle` & `skillsTitle` | `ATRIBUTOS (0–3 PADRÃO)` / `SKILLS (0–5 PADRÃO)` | `Atributos` / `Skills` (limites convencionais já constam no tooltip dos botões `+`) | Valores, botões de rolagem, selos `Extraordinário` do GM |
| **Renomear** | `templates/dialogs/attack.hbs` / `ECHOES.Combat.engagedOption` | `Estou Engajado (penalidade para armas de fogo no acerto)` | `Engajado` (exibindo `(-1)` ou `(-2)` apenas quando aplicável à arma) | Penalidade exata de arma curta/longa engajada |
| **Renomear** | `templates/dialogs/attack.hbs` / `ECHOES.Combat.surpriseOption` | `Surpresa (+4 no acerto, primeiro ataque elegível)` | `Surpresa (+4 acerto)` com detalhe de elegibilidade em tooltip | Bônus exato `+4` na rolagem de ataque |
| **Renomear** | `templates/dialogs/attack.hbs` / `ECHOES.V1.recklessOption` | `Ataque Inconsequente (+2 no ataque; abre sua Guarda)` | `Ataque Inconsequente (+2 • abre Guarda)` | Bônus configurável e custo de abrir a Guarda |
| **Manter** | `templates/actor/parts/character-stats.hbs` | Alerta de orçamento excedido, Nível de Agente, descrições curtas dos 5 Atributos, tag do atributo padrão nas 15 Skills | Manter integralmente | Feedback de progressão e consulta rápida de atributo/skill |

**Opções de tradeoff para o Grupo (B):**
- **Opção B1 (Recomendada):** Remover imediatamente o artefato técnico `"Protótipo: ..."` e encurtar rótulos longos no diálogo de ataque, preservando todos os números (`+4`, `+2`, `−1`, `−2`).
- **Opção B2 (Mínima):** Remover apenas `"Protótipo"` de `Modo Criação` e manter os textos completos nos checkboxes de combate.

---

## Grupo (C) — Dons e Manifestações

| Ação | Origem (arquivo / chave) | Antes (texto atual real) | Proposta | Informação preservada |
| --- | --- | --- | --- | --- |
| **Colapsar em tooltip** | `templates/actor/parts/character-gifts.hbs` / `ECHOES.Gifts.subtitle` | `Cada Dom possui orçamento próprio de PM (3 × Grau) e admite múltiplas Manifestações com tags de Efeito e Dimensões.` | Mover para tooltip de ajuda (`?`) ou encurtar para `Orçamento independente por Dom (3 × Grau PM).` | Regra de cálculo de PM por Dom |
| **Renomear** | `templates/item/manifestation.hbs` / `ECHOES.Effects.sectionHint` | `Selecione um ou mais efeitos do catálogo (32 tipos) ou adicione aplicação manual. O PM permanece editável no item.` | `Combine efeitos do catálogo ou adicione efeito narrativo manual.` (PM já tem campo próprio logo acima) | Flexibilidade modular e edição manual de PM |
| **Renomear (precisão)** | `templates/item/manifestation.hbs` / `ECHOES.ManifestationIntensities.*` | `Menor (+1 / ref. 1 PM)`, `Maior (+2 / ref. 3 PM)`, `Extrema (+3 / ref. 6 PM)` (confuso em `Ampliar PV` 3/7/12 PM e `Ataque Adicional` 3/6/9 PM!) | Exibir `Menor`, `Maior`, `Extrema`, `Customizada` no seletor (e mostrar o custo de referência específico do efeito na descrição/tooltip!) | Intensidade selecionada e custo real de PM de cada efeito |
| **Renomear** | `templates/item/manifestation.hbs` / `ECHOES.Effects.Automation.*` | Badge verde grande `AUTOMATIZADO` / `MANUAL` / `PARCIAL` | Tag discreta `Auto` / `Narrativo` / `Parcial` com tooltip explicativo | Transparência total sobre o que é automático vs manual |
| **Colapsar em tooltip** | `templates/item/manifestation.hbs` / `ECHOES.Dimensions.sectionHint` | `Todos opcionais. Descrevem como a Manifestação opera, sem somar PM automaticamente nem alterar o Dom pai.` | `Parâmetros opcionais da Manifestação.` (regra de PM em tooltip) | As 7 dimensões completas (Intensidade, Alcance, Área, Duração, Controle, Ativação, Versatilidade) |
| **Manter** | `templates/actor/parts/character-gifts.hbs` | Campos do Dom (Nome, Origem, Grau, Conceito, Domínio, Limitações, Preço), barra de Ataque Adicional (`1/1 na cena`, `Nova Cena`), resumo de bônus ativos | Manter integralmente | Todos os campos narrativos e controles de cena/turno |

**Opções de tradeoff para o Grupo (C):**
- **Opção C1 (Recomendada):** Tornar o seletor de Intensidade limpo (`Menor / Maior / Extrema`) para eliminar a contradição visual `"ref. 1 PM"` dentro de `Ataque Adicional (3/6/9 PM)` e `Ampliar PV (3/7/12 PM)`, e encurtar microtextos explicativos.
- **Opção C2 (Mínima):** Ajustar apenas o rótulo de Intensidade contextual para `Ataque Adicional` e `Ampliar PV`.

---

## Grupo (D) — Inventário e Cards de Chat

| Ação | Origem (arquivo / chave) | Antes (texto atual real) | Proposta | Informação preservada |
| --- | --- | --- | --- | --- |
| **Remover artefato de versão** | `templates/chat/attack-card.hbs` / `ECHOES.Combat.attackCardSubtitle` | `ATAQUE E DANO (v1.0)` | `ATAQUE` (ou `ATAQUE E DANO`) — sem sufixo técnico `(v1.0)` | Tipo do card de combate |
| **Remover artefato de versão** | `templates/chat/consequence-card.hbs` / `ECHOES.V1.damageAppliedSubtitle` | `EFEITO DE DANO APLICADO (v1.0)` | `DANO APLICADO` | Evento de aplicação de dano |
| **Remover artefato de versão** | `module/services/consequences.mjs` / `ECHOES.V1.applyDamageDialogTitle` | `Aplicar Dano — Echoes 1.0` | `Aplicar Dano` | Finalidade clara do diálogo |
| **Remover texto depreciado** | `templates/item/weapon.hbs` / `ECHOES.Items.noAttributeInDamageNote` & `armor.hbs` / `ECHOES.Items.armorThresholdsRuleNote` | `Regra v0.3: o Atributo soma apenas...` / `Regra v1.0: armadura eleva...` | Remover prefixos `Regra v0.3:` / `Regra v1.0:`, mantendo a regra curta em tooltip ou nota limpa (`Armadura eleva Limiares Físicos.`) | Regra de combate sem menção interna a versões de spec |
| **Manter** | `templates/chat/attack-card.hbs` & `templates/actor/parts/character-inventory.hbs` | Resultado resolvido (`Dano: 10 • Maior • −1 PV`), botão contextual (`Aplicar dano (−1 PV)`, `Abrir Guarda (−0 PV)`, `Restaurar Guarda`), selo `Rerrolado (GM)`, `Histórico (GM)`, atalhos de Compêndios (`Arsenal`, `Armaduras`, `Equipamentos`) | Manter integralmente | Clareza mecânica completa e acesso rápido aos compêndios |

**Opções de tradeoff para o Grupo (D):**
- **Opção D1 (Recomendada):** Remover todos os sufixos técnicos de versão (`(v1.0)`, `Regra v0.3:`, `Regra v1.0:`) de cards de chat e fichas de itens, preservando 100% da informação de jogo.
- **Opção D2 (Mínima):** Remover apenas `(v1.0)` dos cards de chat.

---

## Grupo (E) — Arena de Duelo

| Ação | Origem (arquivo / chave) | Antes (texto atual real) | Proposta | Informação preservada |
| --- | --- | --- | --- | --- |
| **Remover artefato de versão** | `templates/dialogs/duel-arena.hbs` / `ECHOES.PhaseG.protocolTag` & título da janela | `PROTOCOLO DE DUELO 1.0` / `Arena de Duelo — Echoes 1.0` | `PROTOCOLO DE DUELO` / `Arena de Duelo` | Ambientação MI13 sem número de versão |
| **Renomear** | `templates/dialogs/duel-arena.hbs` / `ECHOES.PhaseH.showDuelToAllOption` | `Mostrar Duelo para Todos (espectadores em modo somente leitura)` | `Mostrar para Todos (espectadores)` com detalhe em tooltip | Controle GM de espectadores |
| **Manter** | `templates/dialogs/duel-arena.hbs` | Posturas (Agressiva/Defensiva/Técnica), Apostas (0/1/2), barras de Momentum (0–10) e Tensão (0–6 / 0–9), histórico narrativo das Trocas, Golpe Decisivo | Manter integralmente | Todo o fluxo tático e narrativo do Duelo |

---

## Resultado da Execução (Passos UX-3 e UX-4)

- **Grupos aplicados:** **A1, B1, C1, D1 e E** (preservando 100% dos números, badges mecânicos e detalhes em tooltips nativos `title`).
- **Comparação visual Antes/Depois:** screenshots arquivadas em `tests/e2e/screenshots/ux1-before/` vs novas capturas em `tests/e2e/screenshots/ux1-*.png`.
- **Validação pós-limpeza:** `npm run validate` (**27/27 PASS**), `npm run test:unit` (**23/23 suítes — 124/124 PASS**), E2E ao vivo no Foundry v14 (`15-v1-g3` e `18-v1-ajustes`: **2/2 PASS**).
