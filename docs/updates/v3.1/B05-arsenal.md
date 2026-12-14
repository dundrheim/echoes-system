# B5 — Arsenal e ataque sobrenatural

**Consultar somente quando necessário:** B01 §3; B04 (B4.1/B4.2) §6; B06 §7 (infraestrutura final de munição/CAP); PIN P09. Numeração § preservada; mapa no README.

> **Ordem técnica:** Executado após `B6` e `B4.2`, consumindo diretamente os schemas e serviços finais de munição/recarga/CAP (sem campos provisórios), com migração idempotente incremental de itens/compêndios e validação do bloco ao final.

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

## 9. Ataque Sobrenatural Modular — entrada genérica do Arsenal

Disponibilizar **uma entrada genérica editável** no compêndio, ao lado das armas e ataques naturais: `Ataque Sobrenatural Modular`. Os cinco perfis da tabela são presets desse mesmo template, não cinco efeitos novos. Padrão sugerido: `2d6+3`, LET4, alcance Média, natureza Física, uma tag a configurar, sem consumo de munição. Não pode rolar enquanto a tag obrigatória não estiver definida (salvo migração legada). A natureza padrão pode ser alterada pelo criador autorizado.

| Campo | Configuração |
|---|---|
| Nome e descrição | Ex.: Corte Impossível, Lança Astral, Punho de Gravidade |
| Origem/fonte | Dom, Manifestação, Relíquia, ataque inato, configuração GM |
| Natureza | Física / Mental |
| Atributo e Skill | Seleção dentro da lista existente e das permissões do poder; NPC pode definir bônus direto |
| Dano e LET | Preset ou fórmula e LET autorizadas pela fonte; GM pode personalizar |
| Alcance | I / C / M / L / ML, conforme fonte |
| Bônus de acerto | Padrão 0, ajustável conforme efeito autorizado |
| Tipos e propriedades | Uma ou mais tags intrínsecas, opcionais e condições |
| Modos | Cada modo pode ter natureza, fórmula, LET, alcance e tags próprias |
| Ativação, uso, duração | Derivar da Manifestação ou condição original; não duplicar economia de ações |
| Munição | Sem controle por padrão; opcional somente se fonte define carga/recarga |
| Efeitos adicionais | Referências a efeitos existentes (Penetração, etc.), não execução duplicada |

Exemplos **ilustrativos**, não novos Dons aprovados:

| Nome | Natureza | Dano | LET | Alc. | Tags | Propriedades |
|---|---|---|---:|---|---|---|
| Corte Impossível | Física | 2d6+3 | 4 | M | CO | Sobrenatural |
| Punho de Gravidade | Física | 2d8+2 | 5 | I | CT | Sobrenatural |
| Lança Astral | Física | 2d8+2 | 5 | M | ES, PE | Sobrenatural |
| Terror Psíquico | Mental | 2d6+3 | 4 | M | PS | Sobrenatural |
| Pulso Dimensional | Física ou Mental, conforme modo | 3d6+2 | 5 | M | EC | Sobrenatural |
| Chama Solar | Física | 3d6+2 | 5 | C | IG, RA | Sobrenatural |

### 9.1. Regras de integração e segurança

- O item representa um ataque disponível na interface, **não concede um Dom nem substitui o orçamento de PM**. Em PCs, fórmulas, LET, alcance, efeitos, modos e condições são autorizados pela fonte existente ou configuração GM. Em NPCs, valores são diretamente definidos pelo GM.
- Reutilizar o efeito Ataque Sobrenatural (`supernaturalAttack` mencionado na spec v3.0), mesma validação, mesmo resolvedor de ataque e dano, mesmos diálogos, cards e rerrolagens via LUC; Determinação preservada. Se a fonte já cria uma ação ofensiva, disponibilizar uma projeção/referência no Arsenal, não uma segunda cópia independente que contorne limitações.
- Não cobrar PM por copiar item, nem permitir editar parâmetros mecânicos de uma projeção derivada para contornar o Dom. Se a Manifestação for removida, desativada ou perder condições, a ação derivada fica indisponível conforme sua regra. Sem custo extra por visualizar a ação em duas telas.
- Usar o alcance efetivamente concedido pela fonte, não inferir alcance ilimitado por natureza sobrenatural. Não transformar permissão narrativa em acerto automático, ataque adicional ou imunidade sem efeito explícito.
- A escolha de um preset não determina custo de PM: os custos vigentes de Ataque Sobrenatural e dimensões deverão ser inspecionados no repositório. Não alterar custos existentes sem validação.

## Aceite local

- **Arsenal:** 7 âncoras, 56 perfis/presets, IDs e referências, modos, template único, sem compra gratuita de Dom
