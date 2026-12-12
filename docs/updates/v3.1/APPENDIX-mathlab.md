# Apêndice opcional — não carregar por padrão

## 18. Apêndice — Math Lab histórico (leitura opcional)

**Não é regra de implementação.** Resultados copiados do Bestiary & Arsenal v0.5, não reexecutados nesta consolidação. As taxas de incapacitação foram calculadas com 3 PV unificados e apenas duas naturezas, antes da separação VIT/LUC e do Teste de Colapso. Não aplicar diretamente à nova economia de recursos. As taxas de acerto/dano por LR continuam referências condicionais às hipóteses originais. Nesta seção, 'híbridos' significa multitag da spec antiga, não natureza Híbrida.

O script de referência usa convolução discreta exata (`fractions.Fraction`) de todos os resultados de 2d10 e distribuições de dano, com crítico dobrando dados. Sem RNG. As sete âncoras coincidem com a tabela técnica v3.0 após arredondamento. Todas as porcentagens de ataque abaixo são **por tentativa**, não condicionadas ao acerto, salvo média por acerto. Um alvo com LR12 protegido em +4 tem LR16 e debilitante32; vulnerável −4 tem LR8 e debilitante16.

### 18.1. Sensibilidade a LR (sete âncoras)

| Perfil | Média/acerto | Ferir LR12 | Debil. LR12 | Ferir LR16 | Debil. LR16 | Ferir LR8 | Debil. LR8 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Soco / chute | 9,92 | 18,17% | 0,00% | 0,83% | 0,00% | 63,33% | 0,83% |
| Espada / machete | 13,07 | 48,80% | 0,72% | 14,59% | 0,00% | 69,64% | 14,59% |
| Pistola de serviço | 13,54 | 48,45% | 1,63% | 21,36% | 0,15% | 67,23% | 21,36% |
| Escopeta convencional | 15,72 | 62,69% | 2,54% | 35,50% | 0,43% | 71,42% | 35,50% |
| Rifle de assalto | 15,40 | 59,18% | 2,93% | 32,87% | 0,62% | 70,62% | 32,87% |
| Rifle de precisão | 17,60 | 66,94% | 5,91% | 47,75% | 1,36% | 71,81% | 47,75% |
| Rifle antimaterial | 21,39 | 71,17% | 20,46% | 63,98% | 3,09% | 71,99% | 63,98% |

### 18.2. Sensibilidade ao bônus de ataque e DEF

Pares de probabilidades por tentativa: alcançar LR12 / alcançar 24 (debilitante).

| Perfil | +4 vs DEF18 (≥LR12 / ≥24) | +7 vs DEF16 | +10 vs DEF14 |
|---|---:|---:|---:|
| Soco / chute | 5,67% / 0,00% | 18,17% / 0,00% | 30,67% / 0,00% |
| Espada / machete | 15,75% / 0,72% | 48,80% / 0,72% | 76,08% / 0,72% |
| Pistola de serviço | 15,72% / 1,63% | 48,45% / 1,63% | 76,15% / 1,63% |
| Escopeta convencional | 22,50% / 2,40% | 62,69% / 2,54% | 89,95% / 2,73% |
| Rifle de assalto | 20,03% / 2,44% | 59,18% / 2,93% | 89,58% / 3,73% |
| Rifle de precisão | 24,51% / 2,82% | 66,94% / 5,91% | 94,67% / 12,68% |
| Rifle antimaterial | 27,38% / 5,34% | 71,17% / 20,46% | 96,64% / 46,55% |

### 18.3. Probabilidade de incapacitar em seis turnos

Modelo de estados exato: um atacante, alvo 3 PV, Guarda Alta inicial, sem contra-ataques, PD, regeneração ou Ataque Adicional. Erro recupera Guarda; acerto abaixo do LR abre Guarda Alta convencional, e se Aberta causa 1 PV e recupera; acerto ≥LR causa 1 PV e recupera; ≥2×LR incapacita. Guarda Inquebrável impede abertura convencional. Recarga consome turno e não muda Guarda. Arma inicialmente carregada e reserva suficiente. Regras de transição confirmadas no manual histórico e usadas como hipótese compatível com a v3.0; validar código real.

| Perfil | CAP | Sem recarga, LR12 | Com recarga, LR12 | LR16 | LR16 + Guarda Inquebrável |
|---|---:|---:|---:|---:|---:|
| Soco / chute | — | 33,58% | 33,58% | 14,69% | 0,00% |
| Espada / machete | — | 72,71% | 72,71% | 29,30% | 4,40% |
| Pistola de serviço | 5 | 73,10% | 56,89% | 20,82% | 7,50% |
| Escopeta convencional | 4 | 87,79% | 75,98% | 38,25% | 25,49% |
| Rifle de assalto | 5 | 84,84% | 71,93% | 35,38% | 22,15% |
| Rifle de precisão | 3 | 92,05% | 82,87% | 55,62% | 48,13% |
| Rifle antimaterial | 2 | 96,68% | 81,63% | 58,79% | 58,08% |


### 18.4. Teste combinatório do resolvedor

Executadas todas as 32.767 combinações não vazias de 15 tags, para duas naturezas (65.534 casos), em um perfil fictício com Proteções de origens distintas, imunidades e vulnerabilidades; mais casos explícitos de lista legada vazia, imunidade total, escopo, Penetração, piso e Extrema. Verificadas invariantes de ordem/repetição, imunidade total, limites do perfil, preservação de Extrema e monotonicidade de Penetração (remover proteção não eleva LR). **Nenhuma falha nas invariantes testadas.** Isso testa a regra de referência, não segurança, interface ou motor Foundry.

### 18.5. Leitura de balanceamento e riscos remanescentes

- +4 LR é uma defesa relevante: pistola de serviço cruza LR12 em 48,45% das tentativas, LR16 em 21,36%; debilitante cai de 1,63% (24) para 0,15% (32). Em vulnerabilidade −4 (LR8), debilitante é 21,36%. Não escalar automaticamente para +6/+8 nos Dons comuns.
- Guarda Inquebrável é qualitativamente forte junto de LR alto. Não enfraquecer sua identidade; manter custos altos e disponibilizar contrajogo configurado pelo GM (Penetração, vulnerabilidade, abertura especializada, mudança de estratégia).
- Antimaterial é deliberadamente excepcional e pode incapacitar mesmo em combate curto. Limitar disponibilidade narrativa/GM, não usar como escala de dano de armas comuns. A diferença entre rifle de assalto e escopeta é alcance, LET e CAP, não só dano médio.
- Besta CAP1 perde metade de suas Ações Principais em ciclo de recarga prolongado, por isso recebe fórmula mais forte que arco. Arco sem controle tem vantagem logística, sujeita a playtest. Armas com perfis semelhantes podem permanecer como aliases estéticos ou ser diferenciadas por tags/alcance, sem inventar bônus irrelevantes.
- O modelo atual de híbridos permite que uma tag protegida compense uma vulnerável. Tags intrínsecas e modos autorizados evitam edição oportunista, não eliminam a abstração. Adicionar tipos ainda pode superar imunidades; preço de Imbuir/Alterar permanece importante.
- Uma única armadura física evita empilhamento de vestuário; cobertura complementar natural e sobrenatural continua intencional. Proteção +4 por equipamento pode tornar poderes de proteção menos atrativos — testar disponibilidade, custo de ação e cobertura antes de alterar números.
- Regeneração de 1 PV/turno pode neutralizar desgaste de um agressor; com 3 PV, é equivalente a recuperar 1/3 da reserva. Testar cenários de grupo, supressão, Downed e Absorção antes de aprovar custos.
- Este laboratório não estima economia completa de PM, distribuição de inimigos, custo de distância, cobertura, reações, iniciativa, Vantagens Táticas, disponibilidade de armas ou efeitos de área. Não é uma afirmação de balanceamento universal.

### 18.6. Referência analítica do Colapso atual

Com d20 puro, P(Aflição)=55%, P(Perseverança)=40%, P(Virtude)=5%. Em uma única cena, supondo desgaste contínuo até Virtude ou incapacitação, sem recuperação externa e ignorando o tempo necessário para recuperar/perder LUC:

| Estado inicial | Virtude antes de incapacitação | Incapacitação antes de Virtude |
|---|---:|---:|
| Não Aflito | 15,97% | 84,03% |
| Aflito | 8,33% | 91,67% |

Cálculo: Perseverança não encerra a sequência; probabilidade de Aflição entre resultados decisivos = 55/60. A partir de não Aflito, incapacitação exige dois resultados decisivos de Aflição: (55/60)^2. Aflito exige apenas um. Não extrapolar para várias cenas: Aflito/Virtude/Colapso Mental expiram ao fim da cena, LUC não é restaurada pela expiração; a segunda Aflição restaura LUC integralmente no momento da incapacitação. A análise não inclui Debilitante direto nem Duelos.

Com perdas unitárias e duas Aflições consecutivas, um agente não Aflito com LUC cheia pode ser incapacitado após LUC máxima + 2 eventos de perda (assumindo máximo ≥2); já Aflito, após LUC máxima. A primeira Aflição restaura até 2. Não é probabilidade por missão; depende da frequência real de perdas e duração da cena.

Rerrolagem voluntária de 2 LUC partindo não Aflito com 2 LUC, seguida de outra rerrolagem elegível caso obtenha Aflição: Virtude 7,75%, incapacitação 30,25%, Perseverança 62%. Sem recuperação externa, máximo ≥2 e uma única cena. Valores analíticos, não playtest em Foundry. O colapso restaura a LUC, mas encerra a participação na cena; por isso não altera essas probabilidades.

## Dados históricos por perfil (tabela integral de origem)

## 8. Arsenal expandido — dados para playtest

### 8.1. Critérios de construção

- Preservar as sete âncoras de dano/LET da v3.0 (†); as demais entradas são propostas. Alcance e CAP são referências desta expansão, não confirmação de todos os valores no compêndio real.
- Categoria e modo determinam identidade, não adicionar regras especiais a toda arma. Não confundir tipos com propriedades; todos os perfis convencionais são Físicos por padrão, salvo modo explícito. Armas naturais e sobrenaturais podem ter natureza diferente.
- Dano e LET não são a mesma coisa: dano base representa potência, LET limita contribuição da margem de acerto. Armas pesadas e especializadas podem ter maior dano, menos disponibilidade ou CAP, sem se tornarem opções universais.
- Todas as entradas têm bônus de acerto 0 por padrão para o laboratório. Usar atributo/Skill e penalidades existentes (Combate Desarmado, Armas Brancas, Pontaria, Canalização quando apropriado); o usuário/GM define conforme fonte autorizada. Não inventar novos atributos/skills ou bônus de acerto por nome de arma.
- A tabela tem perfis mecânicos, não instruções de funcionamento real. Alcances abstratos: I/C/M/L/ML. `—` em CAP/recarga = sem controle de carga por esse mecanismo. Não confundir com munição infinita para arma de fogo.
- As quatro colunas finais são resultados históricos de balanceamento, não campos de item; podem ser ignoradas na importação. Probabilidades por **tentativa**, inclusive erros, com atacante +7 e DEF16 (72% acerto), sem modificadores de alcance, PD, habilidades extras ou Proteções; Média/acerto condicionada ao sucesso. ≥12 indica alcançar LR12; ≥24 Debilitante nesse alvo; ≥16 indica alcançar LR sob Proteção +4 (não debilitante nesse caso). Valores gerados por enumeração exata. Perfis sobrenaturais com LET/alcance diferente são exemplos, não poderes concedidos por copiar item.

### Desarmado e improvisado

| Perfil | Dano | LET | Alc. | Tags | CAP | Recarga | Média/acerto | ≥12/tent. | ≥24/tent. | ≥16/tent. |
|---|---:|---:|---|---|---:|---|---:|---:|---:|---:|
| Soco / chute † | `1d6+4` | 3 | I | CT | — | — | 9,92 | 18,17% | 0,00% | 0,83% |
| Soco inglês / manopla | `1d6+5` | 3 | I | CT | — | — | 10,92 | 28,58% | 0,00% | 1,25% |
| Garrafa quebrada | `1d6+3` | 3 | I | CO, PE | — | — | 8,92 | 9,17% | 0,00% | 0,50% |
| Objeto improvisado leve | `1d6+3` | 2 | I | CT | — | — | 8,30 | 1,75% | 0,00% | 0,25% |
| Objeto improvisado pesado | `2d6+1` | 3 | I | CT | — | — | 10,57 | 25,36% | 0,16% | 3,45% |


### Armas brancas

| Perfil | Dano | LET | Alc. | Tags | CAP | Recarga | Média/acerto | ≥12/tent. | ≥24/tent. | ≥16/tent. |
|---|---:|---:|---|---|---:|---|---:|---:|---:|---:|
| Faca / adaga | `1d6+5` | 4 | I | CO | — | — | 11,42 | 34,25% | 0,00% | 1,75% |
| Bastão curto / tonfa | `1d8+4` | 3 | I | CT | — | — | 10,97 | 30,72% | 0,00% | 1,69% |
| Bastão longo | `2d6+2` | 3 | I | CT | — | — | 11,57 | 35,47% | 0,29% | 6,30% |
| Espada / machete † | `2d6+3` | 4 | I | CO | — | — | 13,07 | 48,80% | 0,72% | 14,59% |
| Rapieira | `2d6+2` | 5 | I | PE | — | — | 12,46 | 42,86% | 0,72% | 12,14% |
| Katana / sabre | `2d6+3` | 4 | I | CO | — | — | 13,07 | 48,80% | 0,72% | 14,59% |
| Machado de combate | `2d8+2` | 3 | I | CO | — | — | 13,65 | 50,43% | 1,37% | 21,13% |
| Martelo de combate | `2d8+2` | 3 | I | CT | — | — | 13,65 | 50,43% | 1,37% | 21,13% |
| Lança | `2d6+3` | 5 | I | PE | — | — | 13,46 | 50,89% | 1,01% | 18,14% |
| Alabarda / arma de haste | `3d6+1` | 4 | I | CO | — | — | 14,72 | 57,52% | 2,16% | 27,65% |
| Espada pesada | `3d6+1` | 4 | I | CO | — | — | 14,72 | 57,52% | 2,16% | 27,65% |
| Motosserra (ficcional) | `3d6+2` | 3 | I | CO | 4 | Células / Reservatórios | 15,22 | 61,16% | 2,16% | 31,37% |

- **Faca / adaga:** Modo estocada: PE, mesmos valores.
- **Espada / machete:** Espadas apropriadas: modo estocada PE, mesmos valores.
- **Katana / sabre:** Variação estética de espada; mesmo perfil.
- **Alabarda / arma de haste:** Modo estocada: 2d6+3, LET 5, PE.

### Arremesso e disparo mecânico

| Perfil | Dano | LET | Alc. | Tags | CAP | Recarga | Média/acerto | ≥12/tent. | ≥24/tent. | ≥16/tent. |
|---|---:|---:|---|---|---:|---|---:|---:|---:|---:|
| Faca de arremesso | `1d6+4` | 3 | C | PE | — | — | 9,92 | 18,17% | 0,00% | 0,83% |
| Machadinha de arremesso | `2d6+1` | 3 | C | CO | — | — | 10,57 | 25,36% | 0,16% | 3,45% |
| Arco | `2d6+2` | 4 | M | PE | — | — | 12,07 | 40,07% | 0,48% | 9,24% |
| Besta | `2d8+3` | 5 | M | PE | 1 | Virotes | 15,54 | 59,88% | 2,49% | 34,85% |

- **Faca de arremesso:** Item individual, não carregador; recuperação narrativa.
- **Machadinha de arremesso:** Item individual; recuperação narrativa.
- **Arco:** Sem controle de carga na referência v0.4; aljava opcional pendente.

### Armas de fogo

| Perfil | Dano | LET | Alc. | Tags | CAP | Recarga | Média/acerto | ≥12/tent. | ≥24/tent. | ≥16/tent. |
|---|---:|---:|---|---|---:|---|---:|---:|---:|---:|
| Derringer | `1d8+4` | 3 | C | BA | 2 | Leve | 10,97 | 30,72% | 0,00% | 1,69% |
| Pistola compacta | `2d6+3` | 4 | C | BA | 4 | Leve | 13,07 | 48,80% | 0,72% | 14,59% |
| Pistola de serviço † | `2d8+1` | 5 | M | BA | 5 | Leve | 13,54 | 48,45% | 1,63% | 21,36% |
| Pistola pesada | `2d8+3` | 4 | M | BA | 3 | Pesada | 15,15 | 58,70% | 1,87% | 32,09% |
| Revólver | `2d8+2` | 5 | M | BA | 3 | Pesada | 14,54 | 54,58% | 1,87% | 27,96% |
| Submetralhadora | `2d8+2` | 4 | M | BA | 4 | Leve | 14,15 | 53,01% | 1,63% | 24,80% |
| Escopeta de cano duplo | `3d6+3` | 4 | C | BA | 2 | Cartuchos | 16,72 | 66,51% | 3,22% | 43,52% |
| Escopeta convencional † | `3d6+2` | 4 | C | BA | 4 | Cartuchos | 15,72 | 62,69% | 2,54% | 35,50% |
| Carabina | `2d8+2` | 5 | M | BA | 4 | Rifle | 14,54 | 54,58% | 1,87% | 27,96% |
| Rifle de assalto † | `3d6+1` | 6 | L | BA | 5 | Rifle | 15,40 | 59,18% | 2,93% | 32,87% |
| Rifle de batalha | `3d6+2` | 6 | L | BA | 4 | Rifle | 16,40 | 63,63% | 3,71% | 40,15% |
| Metralhadora | `3d6+2` | 5 | L | BA | 8 | Rifle | 16,10 | 63,38% | 3,07% | 38,40% |
| Rifle de precisão † | `3d6+3` | 7 | ML | BA | 3 | Precisão | 17,60 | 66,94% | 5,91% | 47,75% |
| Rifle antimaterial † | `4d6+3` | 8 | ML | BA | 2 | Precisão | 21,39 | 71,17% | 20,46% | 63,98% |

- **Metralhadora:** Referência: arma pesada; condições de manuseio narrativas, sem penalidade automática nesta versão.
- **Rifle antimaterial:** Patamar extraordinário, disponibilidade GM; não é opção padrão de agente.

### Tecnologia especial e contenção

| Perfil | Dano | LET | Alc. | Tags | CAP | Recarga | Média/acerto | ≥12/tent. | ≥24/tent. | ≥16/tent. |
|---|---:|---:|---|---|---:|---|---:|---:|---:|---:|
| Bastão de eletrochoque | `2d6+2` | 3 | I | CT, EL | 4 | Células / Reservatórios | 11,57 | 35,47% | 0,29% | 6,30% |
| Projetor de eletrochoque | `2d6+2` | 4 | C | EL | 3 | Células / Reservatórios | 12,07 | 40,07% | 0,48% | 9,24% |
| Projetor térmico | `3d6+1` | 3 | C | IG | 3 | Células / Reservatórios | 14,22 | 55,23% | 1,91% | 23,51% |
| Projetor criogênico | `2d8+1` | 4 | C | CR | 4 | Células / Reservatórios | 13,15 | 46,49% | 1,37% | 18,56% |
| Emissor acústico | `2d6+3` | 4 | M | SO | 4 | Células / Reservatórios | 13,07 | 48,80% | 0,72% | 14,59% |
| Projetor corrosivo | `2d8+1` | 4 | C | AC | 3 | Células / Reservatórios | 13,15 | 46,49% | 1,37% | 18,56% |
| Injetor de toxina fictícia | `2d6+2` | 3 | I | TO | 3 | Células / Reservatórios | 11,57 | 35,47% | 0,29% | 6,30% |
| Emissor radiante | `2d8+2` | 4 | M | RA | 3 | Células / Reservatórios | 14,15 | 53,01% | 1,63% | 24,80% |
| Projetor de contenção espiritual | `2d6+3` | 4 | M | ES | 4 | Células / Reservatórios | 13,07 | 48,80% | 0,72% | 14,59% |
| Emissor de Radiação Eco | `3d6+2` | 5 | M | EC | 2 | Células / Reservatórios | 16,10 | 63,38% | 3,07% | 38,40% |

- **Bastão de eletrochoque:** CT intrínseco; EL opcional se fonte desligável.
- **Emissor de Radiação Eco:** Experimental; acesso GM.

### Ataques naturais (modelos NPC)

| Perfil | Dano | LET | Alc. | Tags | CAP | Recarga | Média/acerto | ≥12/tent. | ≥24/tent. | ≥16/tent. |
|---|---:|---:|---|---|---:|---|---:|---:|---:|---:|
| Garras | `2d6+3` | 4 | I | CO | — | — | 13,07 | 48,80% | 0,72% | 14,59% |
| Presas / mordida | `2d6+4` | 4 | I | PE | — | — | 14,07 | 56,56% | 1,01% | 21,81% |
| Cauda / tentáculo | `2d6+3` | 3 | I | CT | — | — | 12,57 | 45,13% | 0,48% | 10,79% |
| Investida / esmagamento colossal | `4d6+3` | 6 | I | CT | — | — | 21,04 | 71,17% | 18,35% | 63,87% |
| Cuspe ácido | `2d6+2` | 3 | C | AC | — | — | 11,57 | 35,47% | 0,29% | 6,30% |
| Ferrão venenoso | `2d6+3` | 4 | I | PE, TO | — | — | 13,07 | 48,80% | 0,72% | 14,59% |

- **Investida / esmagamento colossal:** Patamar extraordinário; valores NPC livres.

### Ataque Sobrenatural Modular (perfis sugeridos)

| Perfil | Dano | LET | Alc. | Tags | CAP | Recarga | Média/acerto | ≥12/tent. | ≥24/tent. | ≥16/tent. |
|---|---:|---:|---|---|---:|---|---:|---:|---:|---:|
| Manifestação leve | `1d6+4` | 3 | I/C | configurável | — | — | 9,92 | 18,17% | 0,00% | 0,83% |
| Manifestação padrão | `2d6+3` | 4 | I/C/M | configurável | — | — | 13,07 | 48,80% | 0,72% | 14,59% |
| Manifestação especializada | `2d8+2` | 5 | I/C/M | configurável | — | — | 14,54 | 54,58% | 1,87% | 27,96% |
| Manifestação intensa | `3d6+2` | 5 | I/C/M/L | configurável | — | — | 16,10 | 63,38% | 3,07% | 38,40% |
| Manifestação devastadora | `4d6+3` | 6 | config. | configurável | — | — | 21,04 | 71,17% | 18,35% | 63,87% |

- **Manifestação devastadora:** Excepcional, GM ou orçamento válido.
