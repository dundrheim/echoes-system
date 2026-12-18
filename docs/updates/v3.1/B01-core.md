# B1 — Motor, recursos e tipos

**Consultar somente quando necessário:** README; PINs P01/P02/P10; B02 para afinidades. Numeração § preservada; mapa no README.

## 1. Motor base e invariantes

- Resolução `2d10 + ATR + Skill + modificadores`; Defesa Física `13+REF`, Mental `13+ESP`; NPCs utilizam valores absolutos configurados pelo GM.
- Falha natural 2–3 e sucesso natural 19–20, 3% cada. Crítico de ataque dobra apenas os dados elegíveis, não bônus fixos, Shifts ou LET. Acerto crítico abaixo da DEF tem zero Shifts.
- Dano = fórmula da arma/Manifestação + `min(LET efetiva, max(0, Shifts))` + modificadores planos autorizados. ATR não soma diretamente ao dano. Não reintroduzir teto global de Shifts.
- LR estrutural derivado do sistema existente, excluindo bônus de armaduras migradas; LR base de NPC definido pelo GM. Limiar Debilitante = `2 × LR efetivo`.
- PV passa a Vitalidade (VIT), reserva única de dano convencional físico ou mental. Lucidez (LUC) é recurso separado de desgaste psicológico, fora do pipeline de dano (§2). Preservar Guarda Alta/Aberta, Sequelas, Downed e Death Saves físicos. Não reintroduzir os três limiares históricos nem a antiga perda de 2 PV por dano Severo.
- Uma Ação Principal e Movimento por turno, Reação conforme a economia existente. Ataque Inconsequente: abre voluntariamente a Guarda por +2 no acerto, não concede ação adicional.
- Iniciativa `2d10+REF+INT+mods`; Análise Tática, Momentum, progressão geral, Graus, orçamentos de PM e Determinação preservados. Não criar segunda rerrolagem. PM é orçamento de construção, não combustível por disparo.
- Faixas abstratas I (Imediata), C (Curta), M (Média), L (Longa), ML (Muito Longa). Reutilizar o resolvedor vigente de alcance/engajamento, sem criar conversões fixas de metros ou novas penalidades globais.

### 2.1. Recursos e progressão [DECIDIDO / PIN]

| Recurso | Função | Atributo associado | Resolução | Ao zerar |
|---|---|---|---|---|
| Vitalidade (VIT) | Integridade funcional | FIS | DEF/LR da natureza do ataque | Downed físico; [PIN P02] consequência de ataque Mental que zera VIT |
| Lucidez (LUC) | Desgaste psicológico e esforço voluntário | ESP | Perda/gasto direto, sem pipeline de dano | Teste de Colapso (relevante) ou Quebra de Moral (figurante) |

- Recursos independentes, valor atual limitado a 0–máximo. Novos personagens começam cheios; migração não equivale a criar personagem.
- **Teto natural de Vitalidade: 7 VIT. Lucidez Máxima Natural: `3 + Espírito + ⌊(Nível − 1) / 2⌋` (até 12 LUC na progressão convencional, antes de bônus).** Cada nível ímpar a partir do 3º concede +1 LUC máxima e cada ponto de Espírito concede +1 LUC máxima (`calculateMaxLucidity` em `calculations.mjs`). Novos personagens começam com Lucidez cheia; recalcular o máximo nunca restaura Lucidez automaticamente. Manifestações de ampliação e overrides autorizados do GM podem elevar o valor natural, e NPCs preservam configuração direta pelo GM. Demais pendências de `P01` (marcos de VIT, inicialização definitiva de legados, recuperação durante progressão e Ampliar Lucidez/custo) permanecem abertas.
- Todo dano convencional afeta exclusivamente VIT, seja de natureza Física ou Mental, inclusive tipo Psíquico (§3). Golpe Debilitante físico (≥2×LR Físico efetivo) preserva Downed e avaliação de Sequela Física. Golpe Debilitante mental (≥2×LR Mental efetivo, agressão não anulada) causa **Colapso Mental imediato e Sequela Mental obrigatória**, independentemente de VIT/LUC restante; não rolar Teste de Colapso, não permitir Perseverança/Virtude por esse evento, não aplicar Death Saves por esse Debilitante. GM registra descrição/contexto da Sequela, sem tornar sua ocorrência opcional. Dano convencional não altera LUC; recuperação integral por extravasamento é exclusiva da segunda Aflição. [PIN P02] Consequência de VIT zerada por ataque Mental não debilitante e saldo de VIT após Debilitante mental quando o fluxo vigente não determinar a consequência. Não duplicar consequência, converter automaticamente incapacidade mental em física ou disparar Colapso por perda de VIT.
- Perdas diretas de LUC (rerrolagem, gasto ofensivo autorizado em Duelo, Sequela, testemunhar aliado cair, falha crítica, eventos narrativos/cotidianos, efeitos explícitos de terror/desgaste) não utilizam pipeline de dano, LET, Shifts, Proteções ou Guarda; um efeito pode exigir teste próprio se autorizado. Não aplicar perda de LUC automaticamente junto de ataque convencional; qualquer desgaste separado exige gatilho/efeito explícito. [PIN] Valores/frequências dos gatilhos e agrupamento de eventos simultâneos. Não automatizar exemplos; não drenar por troca de Duelo.
- Renomear rótulos e referências: PV → Vitalidade; Compostura → Lucidez; Ponto de Ruptura → Teste de Colapso; Ampliar PV → Ampliar Vitalidade; Ampliar Compostura → Ampliar Lucidez se já existir; Tensão dos Duelos → LUC. Não alterar Rupturas da lore. Migrar chaves persistentes somente se necessário, com compatibilidade.

## 3. Natureza, tipos e propriedades

Natureza **Física ou Mental** determina exclusivamente a DEF e o LR usados; tipos de dano são tags de afinidade. Espiritual, Psíquico ou Radiação Eco não determinam automaticamente natureza; classe PM também não determina natureza.

| Natureza | Recurso afetado pelo dano | Resolução |
|---|---|---|
| Física | VIT | DEF Física, LR Físico |
| Mental | VIT | DEF Mental, LR Mental |

- [DECIDIDO] Remover a natureza Híbrida: sem DEF maior, comparação dupla de LR ou distribuição de dano entre VIT/LUC. Um ataque usa uma natureza autorizada, um acerto, um dano, um LR efetivo e uma resolução de consequências. Shifts usam a DEF dessa natureza. Múltiplas tags continuam válidas e não dividem dano.
- Guarda é um único estado. Em acerto válido contra Guarda Alta, se houver consequência de dano (perda de VIT ou Debilitante), não abrir Guarda; caso contrário, abrir conforme regra normal, salvo Guarda Inquebrável. Guarda já Aberta e erro seguem as regras vigentes de perda/recuperação, com uma única transição por ataque. Imunidade total preserva Guarda. Perda direta de LUC não interfere na Guarda.
- Escopo de Proteções e imunidades Física/Mental/Ambas continua válido, filtrado apenas pela natureza do ataque. Não inferir natureza ou recurso pela tag. Ex.: ataque Psíquico de natureza Mental usa DEF/LR Mentais e compromete VIT, inclusive contra Virtude. Desgaste psicológico explícito é perda direta de LUC; não é dano Psíquico convencional nem componente automático de ataque.

| Tipo | Código no catálogo | Classe PM | Ícone de referência | Cor |
|---|---|---|---|---|
| Contundente | CT | Comum | hammer | #B2A99C |
| Cortante | CO | Comum | swords | #C5D0DF |
| Perfurante | PE | Comum | arrow-up-right | #83A9BB |
| Balístico | BA | Comum | crosshair | #D3AD76 |
| Ígneo | IG | Exótica | flame | #F47D46 |
| Criogênico | CR | Exótica | snowflake | #77D4F3 |
| Elétrico | EL | Exótica | zap | #F3D24F |
| Corrosivo | AC | Exótica | flask-conical | #A5D65C |
| Tóxico | TO | Exótica | skull | #B58ADF |
| Sônico | SO | Exótica | audio-lines | #55C5B4 |
| Psíquico | PS | Exótica | brain | #E18CD3 |
| Espiritual | ES | Exótica | ghost | #A9B9FF |
| Radiante | RA | Exótica | sun | #FFDF99 |
| Necrótico | NE | Exótica | moon | #B879A5 |
| Radiação Eco | EC | Exótica | radiation | #E05261 |

Os quatro primeiros são convencionais, os seis seguintes energéticos/ambientais e os cinco finais extraordinários. Radiação Eco (rótulo compacto Eco) representa agressão dimensional, não todo poder sobrenatural. Ícones são referências visuais, não dependência nova obrigatória; usar recursos já existentes no projeto. Não usar cor como único indicador.

Propriedades canônicas: **Prata, Ferro Frio, Consagrado, Sobrenatural, Antimagia.** Não são tipos de dano nem concedem modificadores numéricos ou Penetração automaticamente. Solar e Profano não serão propriedades independentes (Radiante/Necrótico quando fizer sentido). Propriedades personalizadas ficam para decisão de escopo.

### 3.1. Ataques multitag e modos

Um ataque pode ter várias tags e propriedades, mas uma única fórmula, acerto e LET; uma resolução de consequências conforme a natureza. Tags não dividem o dano em parcelas, não acrescentam dados e devem representar agressão significativa. Duplicatas não têm efeito.

- **Intrínsecas:** pertencem necessariamente ao modo, à munição ou a uma fonte ativa; são bloqueadas no diálogo. Ex.: Balístico em disparo convencional; Ígneo de munição intrinsecamente incendiária.
- **Opcionais:** o poder/equipamento declara que podem ser ativadas/desativadas; o diálogo respeita custo, estado e condições da fonte. Ex.: chama desligável de espada.
- **Modos distintos:** golpe de lâmina e projeção de chamas podem ter fórmulas, alcance, LET, atributo/Skill e tags próprios. Não remover a tag Cortante de uma espadada só para contornar uma Proteção: selecionar o modo de projeção autorizado.
- O resolvedor valida a seleção contra as fontes reais. Não permitir adicionar tags livres, transformar natureza, desativar propriedades intrínsecas (como Prata de uma lâmina) ou remover todas as tags de um ataque novo. Exceção para dados legados não classificados, tratados de forma neutra até revisão.
- Rerrolagens preservam modo, tags, munição e custos do ataque original. Uma alteração posterior de equipamento não reescreve um card já criado.

## Aceite local

- **Motor:** 2d10, naturais 2–3/19–20, crítico só dobra dados elegíveis, Shifts/LET, DEF, alcance, Guarda, Downed físico, economia de ações
- **Tags:** Todas as 15, duplicatas, intrínsecas bloqueadas, opcionais autorizadas, propriedades não geram bônus automáticos, legado vazio neutro
- **LUC:** Zera, nova perda em 0, perda excedente = um teste, saldo 0 sem evento não dispara, perda involuntária anulada não dispara, dano convencional não dispara, `3 + Espírito + ⌊(Nível − 1) / 2⌋` até 12 LUC na progressão convencional, antes de bônus (teto 7 VIT preservado), sem restauração automática ao recalcular máximo, e overrides/ampliações preservados
