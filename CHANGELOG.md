# Changelog

Todas as alterações notáveis no sistema **Echoes** para Foundry VTT serão documentadas neste arquivo.

## [3.2.0] — Furtividade e dano crítico

- Furtividade convencional ou contra um observador marcado. O GM resolve a CD de Atenção e preserva a comparação nas rerrolagens.
- Surpresa dobra apenas os dados de dano no acerto elegível. O card indica as origens do crítico.
- O GM pode clicar com o botão direito em Rolar Dano para confirmar um crítico em dano pendente.

## [3.1.2] — Economia de Ações por Nível, Ataque Adicional, Guarda Persistente e Vantagem Tática

### Adicionado e Alterado (M0–M9)

- **Economia de Ações por Nível (`M1–M2`):** renovação idempotente no início do turno próprio com **1 / 2 / 3 Ações Principais** para Agentes níveis **1–4 / 5–9 / 10+**, preservando NPCs sem progressão automática e tokens sintéticos isolados. Consumo de Principal no ponto de confirmação de ataques regulares, com preservação de ataques fora de combate, exceções autorizadas pelo Mestre no diálogo/Painel Tático e contratos próprios de AoO, Reação e Duelo.
- **Ataque Adicional (`M3`):** limitado a **1 execução por turno próprio**, partilhado entre todas as fontes, exigindo ataque convencional prévio confirmado no turno, penalidade `-2` apenas no adicional e teto global de **4 execuções equivalentes** por turno (sem restringir Movimento ou Reação).
- **Guarda Persistente e Recompor (`M4`):** erros não restauram mais Guarda Aberta automaticamente; **Recompor** restaura Guarda Alta sem teste/PD/LUC ao custo de 1 Ação Principal para personagem funcional, bloqueando alternância gratuita por cura ou ficha de jogador.
- **Resolução e Vantagem Tática (`M5–M8`):** comparador exclusivo de janela de escolha (`Manter resultado` / `VT` / `Forçar o Limite`), estoque binário de VT por cena narrativa (`flags.echoes.tacticalBenefit` + `echoes.tacticalScene`), indicadores na ficha/Painel Tático e auditoria somente-leitura (`auditV312Transition`) para transição segura da base 3.1.1.

## [Em desenvolvimento]

- **Duelos** — A Arena separa preparação, confronto e resultado. Retratos espelhados, Momentum segmentado e cards narrativos com detalhes expansíveis ajudam a acompanhar cada troca. O mestre pode ativar a opção Duelos nas configurações do mundo. A ficha abre a nova Arena com Momentum compartilhado, apostas secretas de LUC, limite de trocas e desfecho narrativo. O botão Duelo clássico continua disponível. O laboratório começa desligado. [Operação e validação](docs/DUEL_LAB_HANDOFF.md).

### Adicionado

- **B1.1:** adiciona os 15 tipos de dano e cinco propriedades, a classificação de armas e a seleção validada de modos. Preserva os dados legados e registra as escolhas nos cards de ataque. Cada ataque continua usando uma natureza, uma Defesa e um LR.

- **B1.2:** exibe HP como Vitalidade e adiciona Lucidez configurável pelo GM em PCs e NPCs. Preserva saldos legados, ajustes de HP e custos de Ampliar Vitalidade.

- **B2:** aplica Proteções, Vulnerabilidades, imunidades, Penetração e Guarda Inquebrável ao fluxo de combate. Preserva a VIT como único destino do dano e isola os desfechos Mentais pendentes.

- **B3:** aplica desgaste explícito de Lucidez, Teste de Colapso, Quebra de Moral de figurantes e Forçar o Limite. O GM pode encerrar condições de cena e registrar Colapso e Sequela obrigatória por Debilitante Mental. O painel Proteções e Saúde reúne defesas, reservas e ferimentos. A Bio inclui Hobby e Ciclo Social.

- **Ficha do jogador:** a aba Proteções permite alternar equipamentos defensivos, Manifestações passivas elegíveis e Proteções manuais autorizadas pelo GM. As Proteções inativas continuam na lista e o LR acompanha o estado da fonte.

### Corrigido

- **Imunidades no combate:** disparos de armas legadas preservam os tipos da munição carregada. A resolução elimina as tags imunizadas antes de calcular consequências e reavalia a defesa do alvo na aplicação. Acertos anulados mantêm o acerto no card e exibem a reação narrativa do alvo para todos os perfis.

### Documentação

- Sincroniza a especificação modular da v3.1 com a Rev12. Registra o checkpoint, o baseline, os critérios de teste e os PINs vigentes.

## [3.1.1] — Refinamento de combate, Proteções e equipamentos

- O GM pode ativar Virtude pela ficha. Forçar o Limite rerrola com a fórmula original, preserva o histórico no card e usa o novo resultado.
- Armas podem ser recarregadas com carga restante. A recarga mantém os custos vigentes e o GM pode ajustar a carga até a CAP efetiva.
- A aba Proteções de Agentes e NPCs alterna armaduras vinculadas ao inventário e Proteções, Vulnerabilidades e Imunidades conforme as permissões. Trocar de armadura física exige confirmação.
- Os editores de armas e armaduras usam pílulas interativas para afinidades comuns/exóticas e propriedades de ataque, exibem ícones coloridos no modal de afinidade defensiva e removem os seletores legados de cobertura e perfil oficial da armadura. Os cards de dano exibem e hidratam as afinidades da rolagem com ícones Lucide coloridos e tooltips.

## [3.0.0] — Evolution Update (`2d10`, Progressão, Dons & Análise Tática — Foundry VTT v14)

### Adicionado e Alterado (M1–M8 / D1–D8)
- **Motor de Resolução `2d10` (`M1`):** migração integral de testes de Atributo/Skill, Iniciativa, Medicina para estabilizar (`CD 18`, Decisão D1) e cards de chat de `2d6` para `2d10`; escala oficial de **11 dificuldades** (`8 / 10 / 12 / 14 / 16 / 18 / 20 / 22 / 24 / 26 / 30`); críticos naturais na soma `19–20` (sucesso automático; `0` Shifts se abaixo da CD) e falhas críticas na soma `2–3` (falha automática); preservação dos Death Saves em `1d20` e bloqueio seguro de rerrolagens para cards históricos `2d6` sem gastar PD (Decisão D2).
- **Combate, Defesas e Determinação (`M2`):** Defesas Física e Mental recalibradas para `13 + Reflexos/Espírito`; acerto automático em `19–20` (`0` Shifts se abaixo da Defesa) e erro automático em `2–3`; críticos dobram **exclusivamente os dados elegíveis de dano** (`buildCriticalDamageFormula` / `resolveAttackDamageFormula`) sem somar dado bônus antigo; configuração legada `echoes.naturalCritBonusDice` oculta e sem efeito operacional (Decisão D6); rerrolagens de Determinação e GM atualizadas para `2d10` com bloqueio D2 estendido a cards de ataque `2d6`.
- **Arena de Duelos `2d10` (`M3`):** resolução de trocas migrada para `2d10` com precedência `19–20` > convencional > `2–3`, vitória automática com piso `+1` Momentum sem diferença absoluta (Decisão D3), dupla falha crítica concedendo `0` Momentum para ambos (Decisão D4), Troca de Desempate em `2d10` quando ambos alcançam `10` Momentum simultaneamente (Decisão D5) e limite padrão de Tensão calibrado para `9` (`6` mantido como variante curta/legada, Decisão D8).
- **Progressão de Personagens `1–10` (`M4`):** níveis narrativos definidos exclusivamente pelo GM (sem XP) com orçamentos `Atributos = 12 + floor(nível / 2)` (`12..17`) e `Skills = 18 + 2 × (nível − 1)` (`18..36`), tetos convencionais por faixa (`4/4` em N1–3, `4/5` em N4–5, `5/5` em N6–10) e preservação não destrutiva de valores extraordinários.
- **Dons `1–10`, Orçamento Compartilhado de Graus e CBQ (`M5`):** escala convencional de Graus ampliada para `1–10` (`PM = Grau × 3`, `3..30 PM`), orçamento compartilhado `system.giftDegreeBudget` gerenciado pelo GM de forma independente do nível e origem canônica `"extraordinaryTraining"` (`"Treinamento Extraordinário"` — Decisão D7).
- **Iniciativa `REF + INT` e Competências Passivas (`M6`):** modificador-base de Iniciativa alterado para `Reflexos + Intelecto` (preservando modificadores de Manifestações e Combat Tracker); adição dos indicadores narrativos derivados em memória **Traquejo** (`PRE + Influência`), **Erudição** (`INT + Conhecimento`) e **Atenção** (`REF + Percepção`) na escala de 7 faixas (`0` Inexistente a `11+` Extra-humana).
- **Análise Tática e Vantagem Tática (`M7`):** nova Ação Livre (`1 PD`, `1/turno` em combate via `tacticalAnalysisLastTurnKey`, autorização exclusiva do GM fora de combate) com fórmula `2d10 + Intelecto + Skill + mods` (sem somar Vantagem Tática), concedendo `+2` em sucesso (inclusive crítico `19–20` abaixo da CD) e `+3` com `4+` Shifts ao analista ou aliado via `CONFIG.queries["echoes.tacticalAnalysis"]` fail-closed; não acumula (mantém o maior), consumo atômico opcional em testes e ataques (acerto ou erro), preservação em rerrolagens de Determinação, controle GM irrestrito (`CMP-STS-06`) e limpeza manual de fim de cena no Painel Tático.
- **Migração `v2 → v3` e Release (`M8`):** bump de manifesto/sistema para **`3.0.0`**, `SCHEMA_VERSION = 6` e `RULES_SCHEMA_VERSION = 300`; migração idempotente e não destrutiva (`migrateWorldToV3`) inicializando orçamento de Graus de Dons pela soma existente e Vantagem Tática em PCs, e convertendo Defesas armazenadas de NPCs e tokens sintéticos em `+4` uma única vez (`flags.echoes.v3DefenseMigrated`), preservando PV feridos, stats extraordinários, `LR`, Dons e cards históricos `2d6`.

## [2.1.0] — Melhorias de Dons, Manifestações e Armas (Foundry VTT v14)

### Adicionado e Alterado
- **Amplificar Teste aplicado a armas (`module/services/combat.mjs`, `module/ui/dialogs.mjs`, `templates/dialogs/attack.hbs`):** o diálogo de ataque exibe checkboxes individuais para Manifestações ativas e elegíveis com **Amplificar Teste** (nome e bônus), reutilizando `collectActiveManifestationModifiers` e `resolveStackedModifiers`, com deduplicação por `sourceId` para impedir aplicação dupla (automática + manual), atualização ao vivo da prévia e composição no card de chat.
- **Bônus de Ataque individual por arma (`module/data/item-weapon.mjs`, `module/services/combat.mjs`, `templates/item/weapon.hbs`):** campo numérico inteiro **Bônus de Ataque** (padrão `0`, positivo ou negativo, fallback `0` para armas legadas) aplicado automaticamente na rolagem de acerto de PCs e na prévia/composição do ataque (preservando bônus pronto de NPCs, macros e rerrolagens, sem alterar dano, Letalidade ou Defesa).
- **Intensidade personalizada em Manifestações (`module/services/effects-catalog.mjs`, `module/sheets/item-sheet.mjs`, `templates/item/manifestation.hbs`):** campo numérico editável exibido condicionalmente quando `Personalizada` está selecionada, sem teto artificial, com validação contra entradas inválidas, integração nos efeitos numéricos e aviso explícito na calculadora de PM quando não houver regra automática de custo (preservando definição manual do GM).
- **Consolidação de Ativação e Duração (`module/constants.mjs`, `module/data/item-manifestation.mjs`, `module/services/gifts.mjs`):**
  - **Ativação:** mantidas `action` (Ação Principal), `movement` (Movimento), `reaction` (Reação) e `passive` (Passiva); consolidadas via aliases compatíveis `free` → `passive`, `automatic` → `passive` e `special` → `action` (mesmo comportamento e custo PM).
  - **Duração:** mantidas `instant`, `round`, `scene`, `sustained`, `permanent` e `custom`; consolidadas via aliases compatíveis `continuous` → `permanent`, `extended` → `permanent` e `instantaneous` → `instant` (mesmo custo PM).
- **Expansão individual de Manifestações na ficha (`module/sheets/character-sheet.mjs`, `templates/actor/parts/character-gifts.hbs`, `styles/actor-character.css`):** botão discreto de expandir/recolher em cada Manifestação (recolhida por padrão, independente, preservada em re-renders via `#expandedManifestations`), exibindo descrição completa, efeitos, intensidade, alcance, área, ativação, duração, controle, versatilidade, limitações e preço sem alterar a densidade da aba Dons.

### Corrigido
- **Calculadora de PM reativa (`module/services/gifts.mjs`, `module/sheets/item-sheet.mjs`, `templates/item/manifestation.hbs`):** restaurada a atualização imediata do custo sugerido e do detalhamento em `input`/`change` via `#refreshPmCalculatorFromDom`, corrigido o travamento em `0 PM` quando parâmetros eram editados sem efeitos selecionados e eliminada a sobreposição silenciosa entre `system.activation` e `system.dimensions.activation`, preservando custos personalizados pelo GM.

## [Unreleased] — Revisão Visual Tactical Intelligence & Ataque Adicional Livre

### Adicionado e Alterado
- **Design System Tactical Intelligence (Etapas 1–7):** fontes locais offline `IBM Plex Sans` e `IBM Plex Mono` em `assets/fonts/`, tokens refinados em `styles/variables.css`, cantoneiras técnicas `6px`, PV segmentado `24×16px` com `Recuperar PV` à esquerda de `−/+`, Radar no topo na aba `Atributos e Skills` com preservação de scroll em `stepStat`, LR exibindo apenas valor vermelho de Golpe Debilitante com tooltip, Inventário com `"Arma Curta"`/`"Arma Longa"` e CTA vermelho reservado para `Atacar`, ficha NPC compacta, folhas de Item (`DIM-06`), cards de chat com rastreador visual Zero-JS de Death Save, Arena de Duelos com topbar separada e barras calibradas `10 Momentum`, Painel Tático (`TURNO ATIVO`) e diálogos `DialogV2` unificados.
- **Ataque Adicional sem limite de usos na ficha:** removidos os bloqueios de usos por cena e por turno de `extraAttack`, mantendo penalidade `-2` no acerto, custos de referência em PM e bloqueios de contexto (Reação, AoO, Duelo, Ataque em Área).

## [2.0.5] — Hotfix: Compactação do Bloco de Status no Cabeçalho da Ficha (Foundry VTT v14)

### Corrigido
- **Restauração da altura compacta do cabeçalho (`templates/actor/parts/consequences.hbs`, `styles/actor-character.css`, `styles/base.css`, `styles/actor-npc.css`, `lang/pt-BR.json`):** removida a terceira linha reservada aos contadores de Death Saves (`.echoes-ds-mini-tracker`), mantendo exatamente duas linhas no bloco (`Status` + `Death Save`) com largura (`136px`) e altura idênticas nos estados `Ativo`, `Incapacitado` e `Morto`, sem aumentar a altura dos cards de Defesas, LR, PV ou Guarda.
- **Contadores horizontais inline no botão Death Save quando `Incapacitado`:** no estado `Incapacitado`, o texto do botão `Death Save` é substituído pelos contadores horizontais de sucessos e falhas (`✓ X/3` e `✕ Y/3`), preservando o destaque vermelho primário, a ação de rolagem `1d20` e um tooltip descritivo identificando os contadores e a ação.

## [2.0.4] — Hotfix: Estabilização do Layout do Cabeçalho da Ficha (Foundry VTT v14)

### Corrigido
- **Alinhamento horizontal de Defesas e LR (`templates/actor/parts/consequences.hbs`, `styles/actor-character.css`):** agrupados título e bônus de armadura/Dom dentro de `.echoes-metric-head` nos cards de `LR Físico` e `LR Mental`, mantendo todos os valores principais (`Defesa Física`, `Defesa Mental`, `LR Físico`, `LR Mental`) alinhados na mesma linha de base, preservando o indicador vermelho de Limiar Debilitante e eliminando variação de dimensões ao equipar ou desequipar armaduras.
- **Estabilidade do bloco de Status (`templates/actor/parts/consequences.hbs`, `styles/actor-character.css`, `styles/base.css`, `styles/actor-npc.css`):** padronizada a largura do botão de Status (`136px`) para `Ativo`, `Incapacitado` e `Morto`, reservado o espaço do rastreador de Death Saves (`visibility: hidden` quando oculto) para manter constante a altura da faixa de defesas/vitalidade, e mantido o menu de seleção em sobreposição (`position: absolute`) com elevação visual sem deslocamento do layout.

## [2.0.3] — Hotfix: Gerenciamento de Status do Personagem (Foundry VTT v14)

### Corrigido e Adicionado
- **Botão unificado de Status na ficha (`Ativo` / `Incapacitado` / `Morto`):** substituído o antigo indicador de `Downed` acima do botão `Death Save` (`templates/actor/parts/consequences.hbs`) por um botão de status com diferenciação visual intuitiva (verde `Ativo`, âmbar `Incapacitado`, vermelho `Morto`). O GM altera o status via menu compacto com sincronização imediata entre clientes; jogadores têm visualização somente leitura.
- **Fonte única de verdade e automações (`resolveActorStatus`, `buildActorStatusUpdate`, `setActorStatus` em `module/services/death-saves.mjs` + `EchoesActor._preUpdate`):** atingir `0 PV` ou sofrer Golpe Debilitante marca `Incapacitado`; acumular 3 falhas em Death Saves marca `Morto`; estabilizar por Death Saves ou Medicina mantém `Incapacitado`; personagens em `Morto` não retornam automaticamente a `Incapacitado` ou `Ativo` ao receber dano, cura ou alterações de PV, preservando autoridade manual do GM sobre qualquer estado e compatibilidade total com `system.downed`.
- **Substituição de referências visíveis de `Downed` por `Incapacitado`:** textos de interface, tooltips e resumos de dano em `pt-BR` atualizados de `Downed` para `Incapacitado` preservando chaves e dados internos existentes.

## [2.0.2] — Hotfix: Controle Manual de Downed pelo GM (Foundry VTT v14)

### Corrigido e Adicionado
- **Alternância manual de `Downed` diretamente na ficha (somente GM):** o GM agora pode clicar no indicador de `Downed` nas fichas PC e NPC (`templates/actor/parts/consequences.hbs`) para ativar ou desativar o estado `system.downed` imediatamente via `toggleActorDowned` (`module/services/death-saves.mjs`), atualizando o indicador visual sem alterar automaticamente PV ou Death Saves. Jogadores não-GM mantêm visualização somente leitura.

## [2.0.1] — Modelo C de PV, Calculadora de PM e Fixes de UX/Chat (Foundry VTT v14)

### Adicionado e Alterado — Revisão 2.0.1
- **Cálculo automático de PV Máximos (Modelo C) para Personagens Completos (`calculateMaxPV`):** `PV Base Automático = 4 + Math.floor((Físico Base + Espírito Base) / 3)` somado ao bônus de `Ampliar Pontos de Vida` (Dons) e ao ajuste manual opcional do GM (`pvGmBonus`), com piso mínimo `1`. Usa exclusivamente os ranks base de Físico e Espírito (modificadores de `Atributo Efetivo` não alteram `PV Máx`). Aumentar `PV Máx` nunca cura automaticamente; reduzir aplica clamp em `hp.value`. Novos PCs iniciam com PV atuais iguais ao `PV Máx` derivado; NPCs continuam com PV base livre definido pelo GM.
- **Ajuste de PV Máximo do GM via clique direito nos botões `+` e `-`:** removidos os campos editáveis de PV máximo (`hp-base-input` e `npc-hp-base`) das fichas PC e NPC. Clique esquerdo ajusta PV atuais (`[0, PV Máx]`); clique com o botão direito (`contextmenu`) por GM ajusta `pvGmBonus` (PC) ou `hp.base` (NPC) respeitando piso `>= 1` e sem curar automaticamente. Jogadores não-GM não conseguem alterar o máximo via clique direito.
- **Manifestações — 6 Dimensões (sem redundância de Intensidade):** removida `Intensidade` da seção de Dimensões (`dimensions.intensity`) na UI e no DataModel (com tolerância defensiva em `ManifestationData.migrateData` para itens legados), preservando exclusivamente as 6 dimensões: **Alcance, Área, Duração, Controle, Ativação e Versatilidade**.
- **Rótulos de Intensidade com bônus mecânico:** efeitos padrão exibem `Menor (+1) / Maior (+2) / Extrema (+3)` e `Ataque Adicional` exibe `Menor (1 uso/cena) / Maior (2 usos/cena) / Extrema (1 uso/turno)` no editor de Manifestação e nos chips da aba **Dons** da ficha do personagem.
- **Calculadora de Custo Sugerido de PM (guia não restritivo para o GM):** serviço puro `calculateSuggestedPMCost` em `module/services/gifts.mjs` cobrindo todos os 33 efeitos em `EFFECT_PM_TIER_BY_ID`, modificadores opcionais das 6 dimensões, regra anti-dupla cobrança para efeitos que já embutem ativação (`increaseMaxHP` e `extraAttack`), ajuste opcional de Limitação (`0 / −1 / −2`) e piso mínimo de `1 PM`. Painel recolhível na ficha de Manifestação com botão **Aplicar sugerido** sem bloquear edição livre de `Custo em PM`.
- **Restauração de Guarda em ataques errados no mesmo card do chat:** corrigido `attack-card.hbs` para exibir o botão de restaurar Guarda inclusive em erros com falha crítica natural (`1,1`) quando o alvo está com Guarda Aberta; `consequences.mjs` agora aplica a restauração de Guarda e atualiza o **mesmo card de ataque** in-place sem publicar um segundo card no chat, com suporte multiplayer via `CONFIG.queries["echoes.applyAttackGuardRestore"]`.
- **Death Save direto ao chat + Registrar Resultado e Rerrolar (2 PD) no mesmo card:** removida a janela modal intermediária ao clicar em Death Save na ficha. O clique publica imediatamente o card pendente `1d20` no chat com **Registrar Resultado** e **Rerrolar (2 PD)** (máximo 1 rerrolagem de PD por Death Save, bloqueada após registro, com suporte multiplayer via `CONFIG.queries["echoes.deathSaveCardAction"]` e preservação do Rerrolar GM administrativo de `0 PD`).
- **Limpeza visual nos seletores de Duelo e renomeação para `Rolagem Rápida`:** seletores de duelistas exibem apenas `actor.name` (sem sufixos `(Personagem)` / `(NPC)`) e o botão/rótulo `"Teste rápido"` foi renomeado para `"Rolagem Rápida"`.
- **Migração idempotente (`schemaVersion: 5`):** inicializa `pvGmBonus = 0` em PCs existentes e aplica clamp apenas se `hp.value > pvMax`, sem curar nem sobrescrever PV de NPCs ou `pmCost` de Manifestações existentes.

## [2.0.0] — Motor de Dano v2.0: LR Único, Degrau de 3, Golpe Debilitante, Letalidade e Arsenal v2.0 (Foundry VTT v14)

### Adicionado e Alterado — Revisão Mecânica 2.0
- **Limiar de Resistência (LR) único e Golpe Debilitante (`2×LR`):** substituídos os 3 limiares fixos (`Maior / Severa / Ruptura`) por um **Limiar de Resistência (LR)** Físico (`9 + RF + armadura + mods`) e Mental (`9 + RM + mods`), derivando automaticamente **Golpe Debilitante = `2 × LR`**. Armaduras passivas (`+0/+1/+2/+3`) elevam o LR Físico (e, consequentemente, o Golpe Debilitante em `+0/+2/+4/+6`), sem conceder Defesa ou PV.
- **Resolução de dano em degraus de 3 e Guarda Alta (`resolveDamageImpact`):**
  - `Dano < LR`: Guarda Alta → `0 PV` e abre a Guarda; Guarda Aberta → `1 PV` garantido e restaura Guarda Alta.
  - `LR ≤ Dano < 2×LR`: `pvPerdidos = 1 + Math.floor((dano - LR) / 3)` (restaura Guarda Aberta).
  - `Dano ≥ 2×LR` (**Golpe Debilitante**): causa **Downed** imediato (ou, com **Resiliência Sobrenatural**, aplica `1 + Math.floor((dano - LR) / 3)` PV sem Downed instantâneo, mantendo gatilhos de Sequela e Cicatriz Permanente).
- **Gatilhos de Sequela e Cicatriz Permanente:** Sequela disparada quando `pvPerdidos >= 3`, Golpe Debilitante ou Downed; avaliação única de Cicatriz Permanente em Golpe Debilitante ou Downed (sem duplicação quando ambos ocorrem juntos).
- **Novos PV base e custos de `Ampliar Pontos de Vida`:** novos personagens completos iniciam com **`5 PV`** base (referência de figurantes NPC: `2 / 3 / 4 PV`, editável livremente pelo GM). Custos de referência de `Ampliar Pontos de Vida` atualizados para **`2 / 5 / 9 PM`** (`+1 / +2 / +3 PV máx`).
- **Letalidade individual e efeito `Ampliar Letalidade`:** substituído o cap global `+5` por propriedade `lethality` individual em armas, ataques de NPC e Manifestações `Ataque Sobrenatural` (`bonusShifts = Math.min(shifts, letalidadeEfetiva)`; Shifts reais, dado crítico `+1d6` e bônus diretos permanecem livres). Efeito #33 `Potencial Ofensivo` renomeado para **`Ampliar Letalidade`** (`amplifyLethality`, `+1/+2/+3`, `1/3/6 PM`) com alias de leitura e migração automática de `offensivePotential`.
- **Arsenal v2.0 (15 armas calibradas):** compêndio oficial `echoes.arsenal` e `module/services/ranges.mjs` atualizados com as 15 armas oficiais v2.0 (desarmado, armas brancas, arco/besta e armas de fogo) com dano base, Letalidade e alcance efetivo calibrados.
- **Interface e compatibilidade:** cabeçalho PC e ficha NPC atualizados para exibir `LR` + `Debil. (2×LR)` (com checkbox **Resiliência Sobrenatural** em NPCs), campo `Letalidade` em armas/manifestações/inventário, card de ataque exibindo Shifts reais vs Letalidade e LR do alvo, além de renderização defensiva para cards históricos da v1.1.
- **Migração idempotente e não destrutiva (`schemaVersion: 4`):** preserva PV existentes de fichas v1.1, converte `lr` de NPCs, aplica fallback `lethality = 5` em armas customizadas sem tocar dano, migra `offensivePotential → amplifyLethality` e atualiza apenas cópias oficiais não modificadas.

## [1.1.0] — Atualização de Balanceamento 1.1 + Radar Chart + UX de Combate e Duelos (Foundry VTT v14)

### Adicionado e Alterado — Balanceamento 1.1
- **Expansão da escala convencional de Atributos (`0–5`):** Atributos agora seguem a escala convencional `0–5` (equivalente às Skills), mantendo liberdade total do GM para valores sobrenaturais `6+` sem truncamento nem redistribuição de fichas existentes.
- **Progressão de personagens atualizada (`AGENT_LEVEL_TABLE`):** orçamento cumulativo de Atributos atualizado de Nível 1 (`12`) a Nível 10 (`18`: `12, 12, 13, 13, 14, 15, 15, 16, 17, 18`), preservando inalterado o orçamento de Skills (`18` a `36`). No Nível 1, Atributos podem atingir até rank `4`, liberando rank `5` a partir do Nível 2.
- **Rebalanceamento das dificuldades (+1):** dificuldades padronizadas atualizadas para **8 / 11 / 14 / 17 / 20 / 23** (Fácil / Padrão / Difícil / Extrema / Lendária / Sobrenatural) e estabilização por **Medicina** atualizada para **Dif. 14**; dificuldades customizadas, Defesas, Limiares e Death Saves permanecem independentes.
- **Defesas fixas preservadas:** `Defesa Física = 9 + Reflexos` e `Defesa Mental = 9 + Espírito`, sem aplicação de multiplicador de Resistência.
- **Limiares de dano com Resistência derivada (`calculateResistance`):** introduzidas **Resistência Física = arredondar(Físico × 0,6)** e **Resistência Mental = arredondar(Espírito × 0,6)** como valores derivados internos; **Maior = 9 + Resistência**, **Severa = 12 + Resistência**, **Ruptura = 15 + Resistência** (+ bônus diretos de armadura e Dons, nunca multiplicados por `0,6`). NPCs simplificados preservam limiares editáveis do GM.
- **Ampliação do cap de dano por Shifts (`+3` → `+5`):** o limite convencional de conversão de Shifts em dano agora é `+5` (os Shifts reais permanecem sem teto), propagado por todos os fluxos de ataque, ataques adicionais, ataques sem alvo, atribuição tardia, AoO, Golpe Decisivo letal e rerrolagens. Tabela de Momentum dos Duelos inalterada.
- **33º Efeito de Manifestação — `Potencial Ofensivo` (`offensivePotential`):** categoria **Ofensiva e Controle**, amplia o Cap Ofensivo Efetivo (`+1 → 6 / 1 PM`, `+2 → 7 / 3 PM`, `+3 → 8 / 6 PM`), respeita escopo (`weaponCategory`, `damageType`, `skillId`, `scope`) e regra de não acúmulo (usa o maior aplicável).
- **Rebalanceamento da Escopeta (`3d6+2` → `3d6+1`):** atualizada em `packs-src/arsenal.json`, `module/services/ranges.mjs` e compêndio oficial `echoes.arsenal`, acompanhada de migração segura e idempotente (`buildV11ShotgunMigrationUpdate`) que atualiza apenas escopetas padrão não personalizadas.
- **Ajuste estético — Cicatrizes Permanentes:** removido integralmente o texto auxiliar abaixo do título na aba Bio, preservando título, campo editável e dados registrados.
- **Radar Chart pentagonal dinâmico (`Perfil de Capacidades`):** gráfico SVG nativo na aba **Atributos e Skills** (coluna esquerda, abaixo dos Atributos), atualizado automaticamente para a nova escala `0–5` e com expansão dinâmica para valores extraordinários `6+`.
- **Melhorias incrementais de combate e duelos incluídas nesta release:** PV Base editável livremente pelo GM (sem teto e sem curar), aplicação direta de dano em 1 clique + engrenagem `"Configurar aplicação"` + janela compacta única de Sequela em Severa/Downed, troca de estilo de ataque entre Trocas nos Duelos, limpeza visual e Guia Rápido dinâmico de Duelos, além dos ajustes 1.0 (compêndios compactados + auto-seed, Sequelas por Atributo, Surpresa `+4` no acerto, card único de ataque/dano, Rerrolar GM in-place e 32º efeito `Ataque Adicional`).

## [1.0.0-rc.1] — Echoes 1.0 Release Candidate (Foundry VTT v14)

### Adicionado e Alterado — Gates G0–G5
- **G1 — Núcleo PV Unificados, Limiares M/S/R, Sequelas, Dom `+PV` e Migração Segura:**
  - Substituídos os 3 slots legados de Consequência por **3 PV base compartilhados** entre danos físicos e mentais (sem HP/Stress separados; PV editável em NPCs/monstros).
  - Novos **3 Limiares**: **Maior** (`9 + Atributo + mods`) = `−1 PV`, **Severa** (`12 + Atributo + mods`) = `−2 PV + Sequela`, **Ruptura** (`15 + Atributo + mods`) = **Downed instantâneo + avaliação manual de Ferimento Permanente**. Armadura permanece passiva nos Limiares Físicos (jamais na Defesa nem absorvendo Ruptura).
  - **Sequelas descritivas contextuais** com teto máximo `−2` não cumulativo e recuperação narrativa; remoção de mitigação de gravidade por PD (mantidos `1 PD` reroll 2d6 / detalhe narrativo e `2 PD` reroll de Death Save).
  - **31º Efeito Canônico (`increaseMaxHP` — Ampliar Pontos de Vida):** `+1/+2/+3` PV máximo (custo experimental `3/7/12 PM` já incluindo passivo, sem empilhar por padrão), jamais curando ao ativar e aplicando clamp persistido ao desativar.
  - **Migração não destrutiva e idempotente (`schemaVersion: 3`):** preserva Consequências legadas ocupadas em `flags.echoes.legacyConsequenceBackup`, bloqueia aplicação automática de dano enquanto `needsHpMigration === true` e disponibiliza Assistente de Migração (Wizard GM).
- **G2 — Guarda Alta Universal, Ataque Inconsequente e Críticos Naturais 2d6:**
  - **Guarda Alta universal** (Alta/Aberta): acerto abaixo de Maior abre a Guarda (`0 PV`); o próximo ataque recebido (acerto ou erro) restaura a Guarda; acerto `< Maior` contra Guarda Aberta garante Maior (`−1 PV`); jamais reseta automaticamente no início do turno.
  - **Ataque Inconsequente:** opção de abrir voluntariamente a própria Guarda Alta para bônus experimental configurável no ataque (`recklessAttackBonus`, padrão `+2`, jamais no dano, desabilitado com Guarda Aberta, nunca consumido ao cancelar o diálogo).
  - **Críticos Naturais 2d6 (`6,6` / `1,1`):** `6,6` concede `+1d6` (ou `+2d6` experimental via `naturalCritBonusDice`, nunca explode) em testes comuns, dano de ataque acertado (jamais converte erro em acerto) e Troca de Duelo; `1,1` impõe falha automática + complicação narrativa do Mestre; Death Saves `1d20` intactos.
- **G3 — Rerrolar (GM) no Chat, Ataque Sem Alvo (Dano Diferido) e Hotbar de Armas:**
  - **Rerrolar (GM) (`module/services/chat-reroll.mjs`):** menu de contexto nativo v14 (`getChatMessageContextOptions`) exclusivo para GM em mensagens com `Roll` real, preservando rolagem original imutável, autor e visibilidade exata (`whisper`/`blind`/`self`, compatível com `Set`/`Array` do v14), seletor multi-roll, modo comparativo vs reconciliação segura (bloqueando substituição sem snapshot) e Death Save GM reroll a `0 PD`.
  - **Ataque Sem Alvo — Dano Diferido (`module/services/combat.mjs`):** rola apenas o ataque (`rolls.length === 1`) com botão de uso único **`Rolar dano`** (`Shifts +0`, snapshot imutável, reserva `6,6`, bloqueia `1,1`, preserva visibilidade, altera zero atores).
  - **Drag-to-Hotbar de Armas (`module/services/hotbar.mjs`):** intercepta via `hotbarDrop` apenas itens `weapon` embutidos, cria macro JSON segura por `actorUuid`/`itemUuid` (suporta tokens sintéticos e renomeações), abre o fluxo de ataque (jamais o editor do item) e avisa limpamente se a arma for removida.
- **G4 — Duelo 10 Momentum, Bônus Progressivo `+1/+2` e Tensão `6` / `9`:**
  - Vitória por Momentum ampliada para **10** (`0/10` com marcadores visuais em `3` e `5`); bônus progressivo contínuo `0..2 = +0`, `3..4 = +1`, `5..9 = +2` (substitui `+1`, jamais `+3`), aplicado a partir da Troca seguinte.
  - Configuração de mundo `duelTensionLimit` (`6` padrão vs `9` experimental, snapshottada por sessão de duelo) + integração `6,6` (`+1d6` na Troca) e `1,1` (derrota automática da Troca) + comparativo estatístico determinístico (400 simulações).
- **G5 — Correção Visual do Ícone Death Save, Regressão Completa e Pacote RC1:**
  - Corrigido enquadramento do botão **Death Save** (`.echoes-sheet .echoes-death-save-trigger { height: auto; }`) validado geometricamente sem overflow em zoom `100%`, `125%` e ficha estreita (`700px`).

## [0.4.0-alpha.1] — Fase H Consolidada (Estabilização Alpha + Fases D, E, F, G e H | Foundry VTT v14)

### Adicionado e Alterado — Fase H (H1, H2, H3 e H4)
- **H1.1 Compêndios oficiais LevelDB (`packs-src/*.json`, `scripts/build-packs.mjs`, `packs/{arsenal,armors,gear}`):**
  - Substituído o seletor de presets na criação de armas por 3 compêndios oficiais reais em Foundry v14: **Arsenal — Echoes** (8 armas v0.3), **Armaduras — Echoes** (4 armaduras nos Limiares `+0/+1/+2/+3`) e **Equipamentos — Echoes** (8 itens de campo).
  - Arrastar e soltar dos compêndios no Inventário PC/NPC cria cópia independente editável sem modificar o compêndio; criação manual de armas personalizadas preservada.
- **H1.2 Ordenação alfabética `pt-BR` das 15 Skills (`module/services/rename-sync.mjs`):**
  - Exibição ordenada com `Intl.Collator("pt-BR")` na ficha PC, diálogos de teste, ficha de arma e Arena de Duelos, preservando 100% dos IDs internos canônicos.
- **H1.3 Obediência ao modo nativo de chat v14 (`core.messageMode`):**
  - Removido o dropdown próprio de visibilidade dos diálogos de rolagem, ataque e dano manual; todas as rolagens leem ao vivo `game.settings.get("core", "messageMode")` (`public`, `gm`, `blind`, `self`).
- **H1.4 Propagação ao vivo de renomeação (`module/services/rename-sync.mjs`, `module/ui/dialogs.mjs`, `module/main.mjs`):**
  - Renomear Actors ou Tokens atualiza imediatamente janelas/diálogos já abertos (ataque, teste, consequência, Death Save, Medicina, Determinação, Painel Tático e Arena de Duelos) preservando inputs preenchidos e sem alterar mensagens históricas do chat.
- **H2.1 Níveis de Experiência de Agente 1–10 (`module/constants.mjs`, `module/data/actor-character.mjs`, `module/services/calculations.mjs`, `templates/actor/parts/character-stats.hbs`):**
  - Tabela oficial L1 (`7/18`) a L10 (`11/36`), `+2` Skills por nível, `+1` Atributo nos níveis `3/5/7/9`, liberação de Skill 5 a partir do Nível 2, controle compacto na aba Atributos e Skills (mantendo exatamente 4 abas), independência total da Classe/Patente MI13 (`bio.rank`), redução de nível não destrutiva com alerta de orçamento excedido, liberdade total para GM (`>10` e stats extraordinários `>3`/`>5`) e migração idempotente (`level: 1` para PCs legados).
- **H2.2 Custo de Rerrolagem de Death Save alterado para 2 PD (`module/services/death-saves.mjs`):**
  - Alterado exclusivamente o custo de rerrolar Death Save de `1 PD` para `2 PD` com bloqueio claro em `0` ou `1 PD`, proteção anti-duplo-gasto e limite de 1 intervenção por Death Save. Demais gastos de PD inalterados (`1 PD` teste 2d6 / detalhe narrativo; `2 PD` mitigação de consequência).
- **H3 Melhorias de Interface e Sincronização dos Duelos (`module/services/duel-engine.mjs`, `module/services/duel-controller.mjs`, `module/ui/duel-app.mjs`, `templates/dialogs/duel-arena.hbs`, `templates/chat/duel-card.hbs`, `styles/duel.css`):**
  - **Popup/Toast de vencedor por Troca** (distinto da vitória final, deduplicado por `exchangeId` via `sessionStorage` para não repetir após F5).
  - **Toggle GM "Mostrar Duelo para Todos":** abre e sincroniza o duelo automaticamente em **Modo Espectador (Somente leitura)** para todos os clientes conectados sem vazar nenhuma escolha secreta antes da revelação simultânea.
  - **Toggle GM "Publicar resumos das Trocas no Chat":** controla publicação de cards de Troca no chat com idempotência por `exchangeId` (máx. 1 card autoritativo por Troca).
  - **Histórico narrativo determinístico em português** (`buildExchangeNarrativeSummary`) com destaque visual acessível de vencedor, totais, margens, bônus de postura/aposta, Momentum e Tensão.
- **H4 Estabilização e Empacotamento Alpha (`scripts/build-release.mjs`):**
  - Validação completa de pacotes LevelDB dentro do ZIP `dist/echoes-v0.4.0-alpha.1.zip` e suíte integral (`27` estáticos + `86` Vitest + `16` Playwright E2E/Multiplayer no Foundry VTT `14.371`).

### Adicionado — Fase G (Sistema de Duelos 1.0 Multiplayer)
- **Engine pura de Duelos 1.0 (`module/services/duel-engine.mjs`):** Momentum `0..5` (marco `3` = `+2` na próxima Troca uma única vez; `5` = vitória verificada antes de punir Tensão `6`), Tensão `0..6` (`+1` natural/troca + aposta `0/1/2`), Jokenpô (`aggressive > technical > defensive > aggressive`, `+2`), Apostas (`0`: `+0`, `1`: `+1T/+1Init/+2Roll`, `2`: `+2T/+2Init/+4Roll`), Prioridade (`+1` apenas na 1ª Troca; desempates nas demais), margens (`1..2 = +1`, `3..4 = +2`, `5+ = +3`), exposição simples/dupla com tiebreaker e validação anti-duplicação por `stateVersion`.
- **Controlador autoritativo multiplayer seguro (`module/services/duel-controller.mjs`):** estado público persistente (`activeDuelState`) jamais contém escolhas secretas (`stance`/`bid`) antes da revelação simultânea; jogadores enviam escolhas ponto-a-ponto ao GM ativo via `CONFIG.queries` v14 (`activeGM.query`), sem broadcast; GM valida permissões/versão, recomputa bônus reais dos Actors, rola `foundry.dice.Roll("2d6")` e suporta reconexão pós-F5 e controles de recuperação/cancelamento GM.
- **Arena de Duelos dedicada (`module/ui/duel-app.mjs`, `templates/dialogs/duel-arena.hbs`, `templates/chat/duel-card.hbs`, `styles/duel.css`):** `ApplicationV2` espelhada (`~980×680`), Golpe Decisivo Não Letal (narrativo) ou Letal integrado ao diálogo de ataque v0.3 (`+2` acerto / `+4` dano), histórico completo e exportação para chat.

### Adicionado — Fase F (Tática e Iniciativa)
- **Serviço tático e integração com Combat Tracker (`module/services/tactics.mjs`, `module/ui/tactical-panel.mjs`, `templates/dialogs/tactical-panel.hbs`, `templates/chat/tactical-card.hbs`):** economia `1 Principal + 1 Movimento + 1 Reação` (+ ações extras de Dons) armazenada por `Combatant` com reset automático no início do turno (`combatTurnChange`), **Engajamento explícito** (jamais deduzido por pixels de grid), **Flanqueamento / Superioridade Numérica** (`+1` com 2 aliados, `+2` com 3+ aliados corpo a corpo, pré-preenchido no diálogo de ataque), **Corrida** (`2` faixas totais + bônus de Mobilidade de Dons), **Recuo Cuidadoso** (sem AoO), **Ataques de Oportunidade** consumindo Reação e bloqueando 2º AoO na rodada, e rotulagem de **5 faixas abstratas** pelo GM.

### Adicionado — Fase E (Dons e Manifestações Completos)
- **Serviço completo de Dons e Manifestações (`module/services/gifts.mjs`, `templates/chat/manifestation-card.hbs`):** múltiplos Dons independentes com PM isolado, classificação explícita `Passivo / Ativo / Reativo / Automático`, acionamento de **Ataque Sobrenatural** integrado ao fluxo v0.3, consumo de Reação em Manifestações reativas, usos por cena opcionais, agregação de **Mobilidade Aprimorada** (`mobilityBonusBands`), resumo auditável de bônus ativos e bônus duplicados suprimidos na aba **Dons** (com suporte a exceção GM `gmAllowStack`).

### Adicionado — Fase D (Consequências, Agravamento em Cadeia, Downed, Determinação e Death Saves)
- **Motor determinístico de Consequências e Agravamento em Cadeia (`module/services/consequences.mjs`):**
  - Aplicação atômica nos exatamente **3 slots compartilhados** (`Leve`, `Moderada`, `Severa`), promovendo consequências ocupadas de cima para baixo preservando `kind`, `description`, `source` e `id`, liberando o slot original sem duplicar ferimentos.
  - **Downed automático** por overflow acima de `Severa` (sem mutação parcial), por ocupação de todos os 3 slots (`allSlots`), por **Limiar Crítico** (`critical`, gerando pendência idempotente de ferimento permanente por `attackId`) ou incapacitação de **Figurante NPC**.
  - **Mitigação por 2 PD** antes de alterar qualquer slot (`Crítico → Severa → Moderada → Leve → Nenhuma`) com dedução atômica e prévia ao vivo Antes → Depois (`templates/dialogs/apply-consequence.hbs`).
  - **Recuperação narrativa controlada** (`[Recuperar]` individual e `Recuperar todas`) preservando descrições anteriores em `archivedDescription`, garantindo que novos ferimentos não herdem texto curado.
  - **Resolução manual pelo GM** de pendências de Ferimento Permanente após Crítico diretamente na ficha PC/NPC.
- **Pontos de Determinação — PD (`module/services/determination.mjs`):**
  - Botão **Rerrolar (1 PD)** nos cards de teste 2d6 de PC no chat (máx. 1x por teste com flag idempotente `pdRerolled`, somente dono ou GM).
  - Painel de Determinação acessível pelo cabeçalho permanente: gastar **1 PD** para Detalhe Narrativo Favorável, conceder **+1 PD** por complicação narrativa (GM) e **Nova Sessão** restaurando PD ao máximo em todos os PCs com confirmação (GM), gerando card dedicado (`templates/chat/determination-card.hbs`).
- **Death Saves `1d20` e Medicina `Dif. 13` (`module/services/death-saves.mjs`):**
  - Painel interativo de Death Save (`templates/dialogs/death-save-panel.hbs`) acessível nas fichas PC e NPC: rola `1d20` puro (`1` = +2 falhas, `2–10` = +1 falha, `11–19` = +1 sucesso, `20` = +2 sucessos, clamp em 3), exibe prévia antes de gravar marcas com opção de rerrolar por **1 PD**, gera card dedicado (`templates/chat/death-save-card.hbs`) e permite ao GM limpar Downed/resetar saves.
  - Diálogo de **Medicina** (`2d6 + Intelecto + Medicina`, penalidade opcional `−2` sem kit, `Dif. 13`): estabiliza em sucesso e nunca adiciona falha em erro.
- **Integração nativa de Chat Foundry v14 (`module/main.mjs`):** hook `renderChatMessageHTML` (DOM nativo `HTMLElement`, zero jQuery) conectando os botões **Aplicar Consequência** (com idempotência via flag `consequenceApplied`) e **Rerrolar (1 PD)** diretamente nos cards de chat.
- **Testes automatizados da Fase D:** 14 novos testes unitários Vitest (`tests/unit/phase-d-consequences-pd-deathsaves.test.mjs`, total **52/52 PASS**) e 2 novos fluxos E2E Playwright contra Foundry VTT `14.371` (`tests/e2e/06-phase-d-consequences-pd-deathsaves.spec.mjs`, total **10/10 PASS**).

## [0.3.0] — Revisão de Combate v0.3, GM Extraordinário, Consequências com Texto, 30 Efeitos e 7 Dimensões

### Alterado (Revisão de Combate v0.3 — Parte I)
- **Armaduras nos Limiares (`Item.armor`):** novos campos canônicos `physicalThresholdBonus` e `mentalThresholdBonus`. Armaduras equipadas aumentam os 4 Limiares (`L / M / S / C`) conforme cobertura, sem empilhar múltiplos coletes e **jamais** alterando Defesa ou reduzindo dano.
- **Dano sem Atributo direto:** `danoTotal = Roll(dados) + bonusFixo + min(3, shifts) + surpresa(+4) + mods`. Campo legado `usesAttributeInDamage` depreciado/ignorado no motor e migrado para `false`.
- **Nova tabela oficial de 7 presets de armas (`module/services/ranges.mjs`):** Soco/Chute (`1d6+1`), Faca de Combate (`2d4+2`), Espada Longa/Machado (`2d6+1`), Pistola de Serviço (`2d8`), Rifle de Assalto (`3d6`), Escopeta (`3d6+2`), Rifle Antimaterial (`4d6+2`), com seletor de aplicação opcional na ficha da arma (sem sobrescrever itens homebrew existentes).
- **Disparos enquanto Engajado (`firearmSize: short | long | null`):** penalidade contextual de `-1` (curta) ou `-2` (longa) apenas na rolagem de ataque quando marcada a opção manual explícita `Estou Engajado` (distância `Imediata` não dispara automaticamente).
- **Limiar Crítico (`Severa + 3`):** 4º limiar numérico (`15 + Físico` / `15 + Espírito` ou `Severa + 3` em NPCs) exibido nas fichas PC/NPC e cards de ataque, mantendo **exatamente 3 slots** compartilhados de Consequências (`Leve`, `Moderada`, `Severa`). Lógica pura determinística de `Crítico → Downed`, mitigação `2 PD` e pendência de ferimento permanente implementada e testada (`evaluateCriticalOutcome`); aplicação automática na ficha permanece marcada como Fase D.

### Adicionado (Aperfeiçoamentos de Ficha e Dons — Parte II)
- **Liberdade Excepcional do GM em Atributos e Skills:** removido `max` artificial do DataModel (`CharacterData`); GM pode salvar inteiros não negativos acima de `3`/`5` com badge discreta `EXTRAORDINÁRIO`; jogadores visualizam, rolam e preservam valores extraordinários existentes ao salvar outros campos, impedidos de elevá-los pela UI.
- **Descrições Individuais nos 3 Slots de Consequências:** cada bolinha (`Leve`, `Moderada`, `Severa`) ativa/desativa seu campo de texto próprio no cabeçalho PC e na ficha NPC, preservando o texto salvo ao desmarcar e oferecendo botão explícito de limpeza com confirmação.
- **Biblioteca Modular de 30 Efeitos Canônicos (`module/services/effects-catalog.mjs`, `module/ui/effect-picker.mjs`):** 4 categorias completas (`8 + 8 + 6 + 8 = 30` tipos únicos) + opção de Aplicação Personalizada (Manual), seletor pesquisável tolerante a acentos, tags editáveis/removíveis com configuração contextual por tipo e indicação honesta de automação (`Automatizado` / `Parcial` / `Manual`).
- **7 Dimensões Independentes na Manifestação:** `Intensidade`, `Alcance` (preservando as 5 faixas narrativas + `Pessoal`), `Área`, `Duração`, `Controle`, `Ativação` e `Versatilidade`, todas opcionais e separadas das tags de Efeito, sem auto-somar PM.
- **Migração idempotente `schemaVersion 1 → 2` (`module/services/migrations.mjs`):** migra armaduras, armas, NPCs, PCs, Manifestações e Tokens sintéticos não vinculados sem duplicar bônus nem sobrescrever homebrew.
- **Empacotamento de Release (`scripts/build-release.mjs`, `npm run build:release`):** gera e valida `dist/echoes-v0.3.0.zip`, `dist/system.json` e `dist/RELEASE_NOTES_v0.3.0.md`.
- **Suíte expandida de testes:** 27 validações estáticas + 38 testes unitários Vitest + 8 testes Playwright E2E/Visuais/Multiplayer no Foundry VTT `14.371` (`echoes-test`).

## [0.1.0-alpha.4] — Migração Foundry VTT v13 → v14 (14.371)

### Alterado (Compatibilidade Foundry VTT v14)
- Atualizado `system.json` para `compatibility: { minimum: "14", verified: "14" }`.
- Criado serviço centralizado de chat v14 (`module/services/chat.mjs`):
  - Substituído `CONFIG.Dice.rollModes` por `CONFIG.ChatMessage.modes` (`public`, `gm`, `blind`, `self`).
  - Substituído `game.settings.get("core", "rollMode")` por `game.settings.get("core", "messageMode")`.
  - Substituído `ChatMessage.applyRollMode(...)` pelo método de instância `ChatMessage#applyMode(mode)`.
  - Substituído o campo removido `ChatMessage.user` por `author: game.user.id`.
- Migradas as classes de documento e utilitários para namespaces oficiais v14: `foundry.documents.Actor`, `foundry.documents.Item`, `foundry.dice.Roll`, `foundry.documents.ChatMessage` e `foundry.applications.apps.FilePicker.implementation`.
- Atualizado o ciclo de vida `_onRender` em `EchoesCharacterSheet` e `EchoesNpcSheet` para `async _onRender(context, options)` com `await super._onRender(...)`.
- Verificada compatibilidade sem conflitos com Active Effects V2 e Template Regions (ausência de `MeasuredTemplate` legado e de `keepId: true` restrito na `14.371`).
- Preservados integralmente todos os DataModels, regras das Fases A–C, tema preto/grafite/vermelho, 4 abas do PC e ficha compacta de NPC (zero migração destrutiva de dados).
- Adicionada infraestrutura permanente de testes automatizados:
  - **Vitest** (`vitest.config.mjs`, `tests/unit/*.test.mjs`, `npm run test:unit`): 26 testes unitários cobrindo motor 2d6, dificuldades, shifts, criação 7/18, defesas, limiares, iniciativa, armas, armaduras, alcance abstrato, dano e normalização v14.
  - **Playwright E2E + Visuais** (`playwright.config.mjs`, `tests/e2e/*.spec.mjs`, `npm run test:e2e`): 6 testes reais contra Foundry VTT `14.371` (`echoes-test` com `TestBotGM` e `TestBotPlayer`), incluindo persistência pós-F5, recálculo de Defesa com armadura, rolagens/ataques no chat, screenshots de referência do tema preto/vermelho e teste multiplayer de permissão `LIMITED`.
  - Scripts de orquestração (`scripts/check-foundry.mjs`, `scripts/run-e2e.mjs`, `scripts/run-all-tests.mjs`, `npm run test:all`) com trava de segurança de mundo (`FOUNDRY_WORLD=echoes-test`) e `.env.example`.
  - Atributos semânticos `data-testid` adicionados aos templates Handlebars sem alteração de regras ou visual.

### Corrigido (Bugs detectados nos testes E2E / Visuais no Foundry v14)
- **Fallback de localização `pt-BR` em clientes/mundos padrão `en`:** adicionado registro `en` apontando para `lang/pt-BR.json` em `system.json` + garantia em runtime (`ensureEchoesTranslations` em `module/main.mjs`), eliminando exibição de chaves cruas `ECHOES.*` quando o idioma do cliente Foundry está em inglês.
- **Pips de Determinação (PD) distorcidos no Foundry v14:** adicionados `min-width: 14px; min-height: 14px; flex: 0 0 14px` em `.echoes-pd-pip` (`styles/actor-character.css`) para sobrepor o `min-height` padrão de `<button>` do core v14.
- **Cabeçalho duplicado de Consequências na ficha NPC:** removido o `<h2>` duplicado na seção de consequências para NPCs `relevant`/`boss` em `templates/actor/npc.hbs` (mantido apenas para Figurantes).

## [0.1.0-alpha.3] — Fase C (NPC, Inventário, Ataques, Dano, Armaduras e Alcance Abstrato)

### Adicionado
- Serviço puro de distâncias abstratas e presets iniciais de armas (`module/services/ranges.mjs`): 5 faixas ordenadas (`immediate`..`veryLong`), `0` na faixa ou abaixo, `-2` uma faixa além, bloqueio em `2+` faixas com opção de exceção GM.
- Serviço puro + adapters v13 de combate (`module/services/combat.mjs`): aplicabilidade de armadura por tipo/cobertura (sempre aumentando Defesa, nunca reduzindo dano, sem empilhar coletes), acerto com shifts (teto configurável `+3`), dano separado com `Roll` real, Surpresa `+4` exclusivamente no dano, proteção para dano mental não somar `physical/reflexes`, classificação de consequência prevista (incluindo regra de Figurantes NPC) e proteção contra vazamento de Defesa/Limiares de NPCs secretos.
- Dialog `DialogV2` de Ataque (`templates/dialogs/attack.hbs`, `openAttackDialog`) e de Dano Manual (`openManualDamageDialog`) em `module/ui/dialogs.mjs`, com seleção automática via `game.user.targets` + seletor manual de tokens da cena e prévia ao vivo.
- Cards responsivos de ataque e dano no chat (`templates/chat/attack-card.hbs`, `templates/chat/damage-card.hbs`) adaptados à barra lateral de chat.
- Botões **Atacar**, **Rolar Dano**, **Duplicar** (reatribuindo `giftId` ao duplicar Dons com Manifestações), **Qtd -/+**, prévia de fórmula na `ItemSheetV2` de armas (`weapon.hbs`) e Drag-and-Drop entre fichas/Compêndios.
- Configurações do Mundo em `main.mjs`: `maxShiftDamageBonus` (padrão `3`) e `altWeaponPreset` (padrão `false`).
- Suíte unitária `tests/attacks.test.mjs`, extensões no validador automatizado e checklist `C1–C8` em `tests/MANUAL-SMOKE-TESTS.md`.

## [0.1.0-alpha.2] — Fase B (Ficha PC, Rolagens 2d6 e Modo Criação 7/18)

### Adicionado
- Serviço puro de modificadores rastreáveis (`module/services/modifiers.mjs`): coleta Manifestações ativas respeitando `gift.active && manifestation.active`, escopos de Atributo/Skill, regra de maior magnitude por categoria (sem empilhamento duplicado) e penalidade contextual de Consequências (teto `-2`).
- Serviço puro + adapters v13 de rolagens (`module/services/rolls.mjs`): execução com `Roll` real do Foundry (`2d6 + Atributo + Skill + mods`), avaliação de sucesso/shifts sem críticos arbitrários em 2/12, dificuldades protótipo (`7/10/13/16/19/22`, customizada e aberta), preservação de `RollMode` via `ChatMessage.applyRollMode`, rolagem de testes notáveis de NPC e rolagem de Iniciativa (integrada ao Combat Tracker quando em combate).
- Dialog de teste em `DialogV2` (`module/ui/dialogs.mjs`, `templates/dialogs/roll-test.hbs`) com prévia dinâmica da fórmula e inspeção ao vivo de Manifestações aplicáveis.
- Card estilizado de rolagem no chat (`templates/chat/roll-card.hbs`, `styles/chat.css`) exibindo faces individuais dos `2d6`, total, bônus discriminados, dificuldade, badge de sucesso/falha e shifts.
- Modo Criação (`7` pontos de Atributo, `18` de Skill, máx. `1` Skill em 4, sem Skill 5) com contadores, alertas visuais e bloqueio para jogadores não-GM mantendo flexibilidade do GM.
- Botão **Teste rápido** no cabeçalho permanente da ficha PC e ativação dos botões de rolagem de Iniciativa, Atributos, Skills e testes notáveis de NPC.
- Suíte unitária `tests/rolls.test.mjs`, extensões no validador automatizado (`tests/validate-phase-a.py`) e checklist `B1–B8` em `tests/MANUAL-SMOKE-TESTS.md`.

### Corrigido (Validação Foundry VTT v13 — Fase B)
- Corrigida leitura de objetos `{ label, icon }` em `CONFIG.Dice.rollModes` no Foundry v13 (`module/ui/dialogs.mjs`).
- Restringida visualização de jogadores com permissão `LIMITED` para exibir apenas a aba **Bio** e identificação pública em fichas PC (e apenas identificação + descrição pública em NPCs), sem renderizar dados mecânicos no DOM.
- Ajustado layout responsivo do card de chat (`styles/chat.css`, `templates/chat/roll-card.hbs`) para a largura da barra lateral do Foundry (~245px) sem cortar números ou badges.

## [0.1.0-alpha.1] — Fase A (Esqueleto Executável)

### Adicionado
- Adicionada a especificação oficial [`Echoes_Foundry_v13_Antigravity_SPEC.md`](./Echoes_Foundry_v13_Antigravity_SPEC.md) à raiz do repositório.
- Documentação inicial do repositório: `AGENTS.md`, `README.md`, `CHANGELOG.md`, `package.json`, `.gitignore`.
- Manifest nativo v13 (`system.json`) com `id: "echoes"`, `documentTypes` para `Actor` (`character`, `npc`) e `Item` (`weapon`, `armor`, `gear`, `gift`, `manifestation`), `socket: true` e iniciativa `2d6 + @initiativeBonus`.
- Localização completa da Fase A em Português do Brasil (`lang/pt-BR.json`).
- Constantes canônicas e parâmetros experimentais centralizados (`module/constants.mjs`, `module/config.mjs`).
- Serviço puro de cálculos derivados (`module/services/calculations.mjs`): Defesas base/final, Limiares físicos/mentais, bônus de iniciativa, orçamento de Atributos/Skills e orçamento de PM por Dom.
- `TypeDataModel` completo em v13 para:
  - `Actor`: `character`, `npc`
  - `Item`: `weapon`, `armor`, `gear`, `gift`, `manifestation`
- Classes de documento `EchoesActor` e `EchoesItem` com `getRollData()` integrado à iniciativa v13.
- Fichas `HandlebarsApplicationMixin(ActorSheetV2)` para PC (cabeçalho permanente + exatamente 4 abas: `Bio`, `Atributos e Skills`, `Dons`, `Inventário`) e NPC (layout compacto de página única), além de `HandlebarsApplicationMixin(ItemSheetV2)` para os 5 tipos de Item.
- Tema visual preto, grafite e vermelho-sangue (estética MI13 / C.O.P.S.) em CSS encapsulado (`.echoes-...`) e ícones SVG locais.
- Script de validação automatizada da Fase A (`tests/validate-phase-a.py`) e checklist de smoke test no Foundry v13 (`tests/MANUAL-SMOKE-TESTS.md`).

### Corrigido e Otimizado (Validação Foundry VTT v13)
- Adicionadas URLs reais de `url`, `manifest` e `download` em `system.json` para instalação direta via Manifest URL.
- Corrigida alternância das 4 abas principais na `EchoesCharacterSheet` (`sheet-tabs tabs` + `actions.tab` em `ApplicationV2`).
- Substituídas media queries de viewport por CSS Container Queries (`@container`) + `contain: layout style` nas fichas PC e NPC para redimensionamento fluido.
- Todos os 10 smoke tests da Fase A (`A1–A10`) validados em instância real do Foundry VTT v13.

### Notas de Protótipo / Pendências
- Controles de rolagem, combate tático, aplicação automática de consequências, Death Saves e arena de Duelos pertencem às Fases B–G e aparecem explicitamente identificados como pendentes na interface (sem botões inertes silenciosos).
