# Checklist de Smoke Tests Manuais — Foundry VTT v13 (Echoes)

> **Regra de honestidade:** só marcar `PASS` após executar o item em uma instância real do **Foundry VTT v13**. Sem Foundry instalado no ambiente de desenvolvimento, todos os itens permanecem `PENDENTE`.

---

## Parte 1 — Critério de Aceite da Fase A (Esqueleto Executável)

| # | Cenário de Teste (Foundry VTT v13) | Resultado Esperado | Status |
|---|---|---|---|
| A1 | Instalar sistema em `Data/systems/echoes` (via symlink ou cópia) e reiniciar o Foundry v13 | Sistema **Echoes** aparece em *Game Systems* sem avisos ou erros de manifest | PASS |
| A2 | Criar novo mundo com o sistema `Echoes` e entrar como GM | Mundo inicia sem exceções no Console (F12); log `Echoes \| Sistema pronto` aparece | PASS |
| A3 | Criar um `Actor` do tipo **Personagem (Agente)** (`character`) e abrir a ficha | Abre `ActorSheetV2` (~940×740) em tema preto/grafite/vermelho, com cabeçalho permanente (Defesas, Limiares, Consequências, PD, Iniciativa, Ação/Movimento/Reação) e **exatamente 4 abas**: `Bio`, `Atributos e Skills`, `Dons`, `Inventário` | PASS |
| A4 | Editar campos em **Bio** (nome, codinome, divisão, histórico), **Atributos e Skills** (Físico 2, Reflexos 2, Espírito 1, Percepção 3), PD e recursos da rodada; fechar, recarregar o navegador (F5) e reabrir | Todos os valores persistem; cabeçalho mostra Iniciativa `+5`, Defesa Física `11`, Defesa Mental `10`, Limiares Físicos `8/11/14` e Mentais `7/10/13` | PASS |
| A5 | Na aba **Dons**, criar 2 Dons distintos, expandir cada cartão, preencher os 12 campos (Nome, Origem, Conceito, Domínio, Ativação, Alcance, Duração, Limitações, Preço, Grau) e criar Manifestações vinculadas; recarregar (F5) | Ambos os Dons persistem com seus campos individuais, PM (`3 × Grau`) independente e Manifestações corretamente agrupadas | PASS |
| A6 | Na aba **Inventário**, criar Arma, Armadura (+2 Defesa Física) e Equipamento; equipar Armadura; abrir cada `ItemSheetV2`; recarregar (F5) | Itens persistem; equipar a armadura eleva Defesa Física de `11` para `13` no cabeçalho permanente | PASS |
| A7 | Criar um `Actor` do tipo **NPC / Criatura** (`npc`) e abrir a ficha | Abre ficha compacta (~660×690) sem exigir 5 atributos ou 15 skills; alternar categoria (`Figurante`, `Relevante`, `Chefe`), editar bônus de iniciativa, defesas, 6 limiares, testes notáveis e ataques; recarregar (F5) e confirmar persistência | PASS |
| A8 | Arrastar o NPC para uma cena criando 2 tokens não vinculados | Tokens independentes abrem e editam sem erro de console | PASS |
| A9 | Redimensionar a ficha PC para largura ~720px | Cabeçalho/abas permanecem fixos, conteúdo rola dentro da aba ativa, sem campos cortados ou sobrepostos | PASS (otimizado com CSS `@container` + `contain: layout style`) |
| A10 | Verificar botões de fases futuras (Rolar, Atacar, Death Save) | Todos estão explicitamente desabilitados com tooltip indicando a fase correspondente (nenhum botão inerte silencioso) | PASS |

---

## Parte 2 — Critério de Aceite da Fase B (Ficha PC, Rolagens 2d6 e Criação 7/18)

| # | Cenário de Teste (Foundry VTT v13) | Resultado Esperado | Status |
|---|---|---|---|
| B1 | Na aba **Atributos e Skills**, clicar no nome ou dado de um **Atributo** (ex.: Reflexos) | Abre `DialogV2` "Teste 2d6" com o Atributo pré-selecionado, Skill livre, dificuldades `7/10/13/16/19/22` + Customizada + Aberta, modificador circunstancial, modo de rolagem e prévia ao vivo (`2d6 + ...`) | PASS |
| B2 | Clicar no botão de dado de uma **Skill** (ex.: Pontaria) e alterar o Atributo e o modificador circunstancial antes de clicar **Rolar** | Atributo sugerido vem pré-selecionado (trocável), a prévia atualiza ao vivo e o card no chat exibe faces individuais dos `2d6`, total, bônus discriminados, dificuldade, badge `SUCESSO`/`FALHA` e `Shifts` (`+N` no sucesso; `0` no empate; sem shifts na falha) | PASS (layout do card ajustado para barra lateral de chat; reconfirmar visual) |
| B3 | Usar o botão **Teste rápido** no cabeçalho permanente e testar dificuldade **Customizada** (ex.: 15) e modo de rolagem **Privado (GM Roll)** | Campo numérico de dificuldade customizada aparece; mensagem no chat respeita o modo privado (`ChatMessage.applyRollMode`) | PASS |
| B4 | Clicar em **Rolar** na **Iniciativa** no cabeçalho (fora de combate e dentro de um Encounter no Combat Tracker) | Fora de combate publica card `2d6 + Reflexos + Percepção`; com o ator no Combat Tracker rola a iniciativa diretamente no tracker v13 | PASS |
| B5 | Ativar **Modo Criação (7/18)** na aba **Atributos e Skills** | Exibe contadores de Atributos (`X/7`), Skills (`X/18`) e `Skills em 4 (X/1)`; exibe alertas de erro se exceder orçamento, tentar 2ª Skill em 4 ou Skill 5; exibe mensagem verde de distribuição válida quando 7/18 está completo | PASS |
| B6 | Testar Modo Criação logado como **Jogador (não-GM)** tentando ultrapassar 7 Atributos, 18 Skills, 2ª Skill em 4 ou Skill 5 (tanto pelos botões `+` quanto digitando no campo) | Incremento ilegal é bloqueado com notificação `warn`; diminuir valores continua sempre permitido; GM continua livre dentro dos limites absolutos `0–3` e `0–5` | PASS |
| B7 | Criar um Dom ativo com 2 Manifestações ativas do tipo **Bônus em Teste** (+1 e +2 no mesmo escopo) e abrir o dialog de teste correspondente | Dialog exibe apenas o maior bônus (+2), sem empilhar +1 e +2; card no chat discrimina o bônus aplicado e indica a fonte equivalente não empilhada | PASS |
| B8 | Na ficha de **NPC**, clicar em rolar **Iniciativa** e rolar um **Teste Notável** (`bonusChecks`) | Dialog de NPC rola `2d6 + bonusPronto + circunstancial` e publica card no chat sem exigir 5 atributos ou 15 skills | PASS |
| B9 | Jogador com permissão **LIMITED** abre ficha de outro PC ou NPC | PC exibe apenas cabeçalho de identificação e aba **Bio** (sem Defesas, Limiares, PD, Atributos/Skills, Dons ou Inventário no DOM); NPC exibe apenas retrato, nome, tipo e descrição pública | PENDENTE (correção aplicada em `c4b2b6a`) |

---

## Parte 3 — Critério de Aceite da Fase C (NPC, Inventário, Ataques, Dano, Armaduras e Alcance)

| # | Cenário de Teste (Foundry VTT v13) | Resultado Esperado | Status |
|---|---|---|---|
| C1 | Em um PC, criar uma Pistola (`2d4`, Média, Reflexos + Pontaria), equipar, marcar um token alvo (`T`) na cena e clicar **Atacar** (tanto pela aba Inventário quanto pela `ItemSheetV2` da arma) | Abre `DialogV2` "Ataque" com o alvo marcado já pré-selecionado, prévia ao vivo de ataque (`2d6 + Ref + Pontaria`) e dano (`2d4 + Ref`) e publica card no chat com faces reais, acerto/erro, shifts, dano e consequência prevista | PENDENTE |
| C2 | Equipar uma Armadura (+2 Defesa Física, cobertura Balística) no alvo e repetir o ataque com Pistola; depois testar ataque Corpo a Corpo | Contra Pistola, a Defesa do alvo aumenta em `+2` (**dano NÃO é subtraído pela armadura**); contra arma corpo a corpo, armadura exclusivamente balística não aplica; desmarcar "Armadura aplicável" no dialog permite ao GM forçar exceção por ataque | PENDENTE |
| C3 | Repetir ataque marcando **Surpresa (+4 Dano)** | O bônus de ataque NÃO muda; se acertar, o dano total soma exatamente `+4` com badge `Surpresa +4` no card | PENDENTE |
| C4 | Testar **Distância Abstrata**: arma Média contra alvo em Curta/Média (`0`), Longa (`-2`) e Muito Longa (`2+` faixas: aviso vermelho e bloqueio para jogador; GM pode aprovar exceção `-4`) | Penalidades e bloqueio de alcance funcionam conforme seção 10 da SPEC | PENDENTE |
| C5 | Testar ataque de **NPC** contra PC (usando bônus pronto de ataque e dano pronto da arma do NPC) | Bônus pronto do NPC é usado diretamente sem somar Atributo/Skill inexistentes nem duplicar atributo no dano; card mostra resultado contra Defesa do PC | PENDENTE |
| C6 | Atacar um **NPC Figurante** (resistência Moderada) com dano que gera Leve vs dano que gera Moderada | Card indica "Abaixo da resistência do Figurante — continua em combate" no dano Leve e "INCAPACITA FIGURANTE" no dano Moderado/Severo | PENDENTE |
| C7 | Testar **Rolar Dano Manual**, **Duplicar item**, **Qtd -/+** em Equipamento e **Drag-and-Drop** de item entre duas fichas (ou da barra lateral de Itens para a ficha) | Todas as operações persistem após F5 sem erros no Console | PENDENTE |
| C8 | Logado como **Jogador**, atacar um NPC secreto (sem permissão `OBSERVER`) | Card de ataque não vaza a Defesa numérica exata do NPC para o jogador | PENDENTE |

---

## Parte 4 — Validação da Migração Foundry VTT v14 (Build 14.371)

| # | Cenário de Teste (Foundry VTT 14.371) | Resultado Esperado | Status |
|---|---|---|---|
| V14-1 | Instalar/atualizar sistema `echoes` no Foundry VTT `14.371` e abrir/criar mundo | Carrega sem avisos de compatibilidade de manifest e sem deprecation warnings no Console (F12); log `Echoes \| Sistema pronto (Foundry VTT v14 — Fase C concluída)` | PASS (Playwright `01-system-and-sheets.spec.mjs`) |
| V14-2 | Abrir PC existente (ou criar novo), conferir tema preto/vermelho, cabeçalho permanente e as 4 abas (`Bio`, `Atributos e Skills`, `Dons`, `Inventário`); editar e dar F5 | Todas as 4 abas alternam normalmente; dados e Dons/Manifestações persistem sem perda após F5 | PASS (Playwright `01` + `03`) |
| V14-3 | Abrir NPC existente (ou criar Figurante/Relevante/Chefe), editar defesas, limiares, testes notáveis e ataques; dar F5 | Ficha compacta renderiza e persiste integralmente sem erro de console | PASS (Playwright `01` + `03`) |
| V14-4 | Executar teste 2d6 de Atributo, Skill, Teste Rápido e Iniciativa nos modos `Público`, `Privado (GM)`, `Cego (Blind)` e `Pessoal (Self)` | Dialog exibe opções de `CONFIG.ChatMessage.modes` sem aviso de depreciação; `ChatMessage#applyMode` e `author` aplicam visibilidade corretamente e o card renderiza sem cortes | PASS (Playwright `02` + Vitest `data-normalization-v14`) |
| V14-5 | Executar ataque PC → NPC e NPC → PC (com alvo marcado, armadura aplicável/não aplicável, Surpresa `+4` no dano e alcance abstrato) + Rolar Dano Manual | `foundry.dice.Roll` executa dados de ataque e dano; armadura soma na Defesa e não reduz dano; card respeita privacidade de NPC secreto | PASS (Playwright `02` + Vitest `combat-weapons-damage`) |
| V14-6 | Criar, editar, duplicar, ajustar quantidade e arrastar (Drag & Drop) Arma, Armadura, Equipamento e Dom entre fichas | Todas as operações CRUD e Drag & Drop funcionam e persistem após F5 | PASS parcial (CRUD/equipar via Playwright `02`; Drag & Drop entre janelas pendente de teste manual) |
| V14-7 | Testar permissão `LIMITED` com conta de Jogador em outro PC e em NPC | PC exibe somente cabeçalho público + aba **Bio**; NPC exibe somente retrato, nome, tipo e descrição pública | PASS (Playwright multiplayer `04-player-limited-permissions.spec.mjs` com `TestBotGM` + `TestBotPlayer`) |
| V14-8 | Abrir aba de **Active Effects** / adicionar efeito padrão do Foundry em um Actor + verificar Console (F12) | Compatível com Active Effects V2 sem erros de schema ou conflitos com `EchoesActor` | PENDENTE (teste manual opcional na UI de Active Effects V2) |

---

## Parte 5 — Registro de Ambiente

- **Versão do Foundry VTT testada:** Foundry VTT v13 (instalação via Manifest URL)
- **Erros no Console (F12):** nenhum após correção de abas (`17d8530`)
- **Observações / Otimizações aplicadas:**
  - Corrigida navegação das 4 abas `ApplicationV2` (`sheet-tabs tabs` + `actions.tab`).
  - Substituído `@media` por `@container` (`container-type: inline-size`) e adicionado `contain: layout style` nas fichas PC e NPC para fluidez ao redimensionar até ~720px.


---

## Smoke Tests — Echoes v1.0.0-rc.1 (Foundry VTT v14)

- **G1 — PV Unificados, Limiares M/S/R, Sequelas, Dom +PV e Migração:**
  1. Criar Agente PC com Físico 2 + armadura `+2`: confirmar `3 / 3 PV`, Guarda Alta, Defesa inalterada e Limiares Físicos `13 / 16 / 19`.
  2. Aplicar Maior físico (`−1 PV`) + Severa mental (`−2 PV + Sequela`): confirmar queda para `0 / 3 PV`, Downed automático, Sequela descritiva editável e ausência de mitigação por PD.
  3. Ativar Manifestação com efeito `increaseMaxHP` (`+2 PV`): confirmar `3/5` (nunca cura ao ativar); preencher `5/5`, desativar (`3/3`) e reativar (`3/5`).
  4. Em ficha legada com Consequências ocupadas, confirmar banner de migração pendente, bloqueio de dano automático e conclusão pelo Assistente do GM preservando `flags.echoes.legacyConsequenceBackup`.
- **G2 — Guarda Alta, Ataque Inconsequente e Críticos Naturais 2d6:**
  1. Acerto abaixo de Maior abre a Guarda (`0 PV`); segundo acerto abaixo de Maior garante `−1 PV` e restaura a Guarda; erro contra Guarda Aberta restaura a Guarda (`0 PV`); virada de turno no Combat Tracker nunca reseta a Guarda.
  2. Marcar Ataque Inconsequente e cancelar diálogo: Guarda permanece Alta; rolar abre Guarda do atacante e soma `+2` apenas no ataque; reabrir com Guarda Aberta exibe opção desabilitada.
  3. Verificar `6,6` (`+1d6` em testes/dano acertado/duelo; jamais converte erro em acerto) e `1,1` (falha automática + aviso de complicação narrativa; Death Save `1d20` intacto).
- **G3 — Rerrolar (GM), Ataque Sem Alvo e Hotbar de Armas:**
  1. Clique direito em card de rolagem: opção **Rerrolar (GM)** visível apenas para GM; testar blind/gm roll sem vazamento para jogadores e Death Save GM reroll a `0 PD`.
  2. Atacar sem alvo marcado: confirmar apenas 1 rolagem (ataque) + botão **Rolar dano** de uso único (`Shifts +0`, card vinculado, zero alteração em atores).
  3. Arrastar arma do Inventário para Hotbar: confirmar macro de ataque (jamais abre editor), renomear arma/ator, testar disparo e testar aviso limpo após deletar a arma.
- **G4 — Duelo 10 Momentum, `+1/+2` Progressivo e Tensão `6`/`9`:**
  1. Iniciar Duelo multiplayer (GM + Jogador): validar barra `0/10` com marcadores em `3` e `5`, badges `Vantagem +1` (3–4) e `Vantagem +2` (5–9), escolhas secretas sem vazamento e isolamento de snapshot ao alternar `duelTensionLimit` entre `6` e `9`.
- **G5 — Botão Death Save:**
  1. Verificar centralização do ícone de coração dentro do botão **Death Save** em zoom `100%`, `125%` e ficha estreita (`~700px`).
