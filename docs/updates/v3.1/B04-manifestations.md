# B4 — Manifestações (B4.1 e B4.2)

**Consultar somente quando necessário:** B01 §2.1/§3; B02 §§4–5; B06 §7 (para B4.2); PINs P01/P08/P10. Numeração § preservada; mapa no README.

> **Divisão técnica:** **B4.1** (após `B3.1`) implementa §§6.1–6.3, efeitos independentes de munição e depreciação incremental de efeitos legados preservando Dons existentes. **B4.2** (após `B6`) implementa as Manifestações dependentes de munição descritas em `B06 §7` (`Recarga Rápida`, `Recarga Instantânea`, `Capacidade Ampliada` e `Munição Manifestada`) diretamente sobre os serviços centrais de `B6`, sem regras provisórias ou duplicadas. Validação incremental obrigatória ao fim de cada sub-bloco.

## 6. Manifestações e PM

### 6.1. Ampliar Proteção Comum e Ampliar Proteção Exótica

Duas entradas de catálogo, um único efeito mecânico interno de Proteção. Comum restringe CT/CO/PE/BA; Exótica restringe os onze demais. Uma Manifestação pode compor ambos os efeitos quando necessário. Cobertura deduplicada, valor único por registro. Usar custo por tipo × número de tipos escolhidos; sem desconto de pacote nesta rodada.

| Intensidade | LR | Comum (PM/tipo) | Exótica (PM/tipo) |
|---|---:|---:|---:|
| Menor | +1 | 2 | 1 |
| Maior | +2 | 3 | 2 |
| Extrema | +4 | 6 | 4 |
| Personalizada | GM | GM | GM |

Esta é a tabela revisada de playtest, mais barata que a proposta v0.3 (Comum 2/4/8). Ex.: +4 CO/PE = 12 PM; +2 contra os quatro comuns = 12 PM; +4 contra os quatro comuns = 24 PM; +4 PS = 4 PM. O maior valor defensivo é mantido, mesmo que vários Dons concedam cobertura igual. Não considerar PM gasto em dimensões adicionais nesses exemplos. Orçamento de cada Dom = `3×Grau`, respeitando orçamento global de Graus configurado pelo GM.

### 6.2. Imunidade e Penetração

| Efeito | Custo-base experimental |
|---|---:|
| Imunidade Comum | 12 PM/tipo |
| Imunidade Exótica | 8 PM/tipo |
| Penetração: ignorar 1 origem | 4 PM |
| Penetração: ignorar 2 origens | 8 PM |
| Penetração: ignorar 3 origens | 12 PM |
| Superar Imunidade específica | 8 PM |

Penetração ignora Proteções por origem (Equipamento, Natural, Sobrenatural), não subtrai LR diretamente. Recalcular o máximo após excluir as origens autorizadas. Não reduz LR base, não ignora Guarda Inquebrável, não supera imunidades automaticamente. Antimagia só ignora Sobrenatural quando um efeito de Penetração correspondente estiver explicitamente configurado. Superar Imunidade é escopo distinto. Custos devem ser validados contra a frequência de tipos/origens e demais dimensões.

### 6.3. Traços e biblioteca

| Conceito | Representação |
|---|---|
| Regeneração | Recuperação de VIT com frequência/gatilho |
| Incorporeidade | Reutilizar Intangibilidade + imunidades pertinentes |
| Anatomia Anômala | Condições de Sequelas/capacidades narrativas |
| Sem Mente | Imunidade delimitada e condições, não imunidade universal sem escopo |
| Imortalidade Condicional | Destruição definitiva condicionada; não implica invulnerabilidade em combate |
| Indestrutível | Conceito a consolidar com Imortalidade Condicional se mesma função |
| Enxame | Proteções, imunidades e condições de alvo pertinentes |
| Multiplicidade | Ataque Adicional e efeitos pertinentes |
| Adaptação | Concede/modifica Proteções por gatilho |
| Carapaça | Proteções naturais + eventual Guarda Inquebrável |
| Colossal | Tamanho e consequências narrativas/configuração de NPC |
| Frenesi | Gatilho de ferimento e efeitos existentes |
| Metamorfose | Reutilizar efeito vigente e perfil resultante |
| Absorção | Converte agressão válida em benefício delimitado |
| Guarda Inquebrável | Traço/Manifestação própria |
| Vulnerabilidade | Fraqueza sem reembolso automático de PM |
| Imbuir Ataque | Adiciona tags/propriedades autorizadas |
| Alterar Tipo de Dano | Substitui tags via modo ou efeito explícito |

Todos os conceitos devem ser representáveis, não necessariamente efeitos canônicos distintos. Preservar Amplificar Defesa, Ampliar Vitalidade (Ampliar Lucidez somente se previsto; custo novo pendente), Restauração e demais efeitos que têm função diferente. Não cobrar ou conceder poder duplamente por composição.

Regeneração experimental (recupera 1 VIT até o máximo): 3 PM uma vez por cena; 6 PM a cada três turnos próprios; 12 PM uma vez por turno próprio. Sugestão de gatilho: fim do turno próprio, sem acumular instâncias de Regeneração nem gerar recuperação em estado Downed/morto, salvo capacidade explícita. Recuperar VIT não cura Sequelas. Não estender Regeneração a LUC automaticamente; efeitos de recuperação especificam recurso. Frequência fora de combate, gatilhos de supressão, preços de Absorção, Imbuir/Alterar e demais traços permanecem pendentes. Não restaurar automaticamente por agressão já anulada salvo regra explícita de Absorção. Evitar loops de dano/recuperação.

## Aceite local

- **B4.1 (Proteções e traços):** Máximo e não soma, escopo, condição, origem, Penetração, empate, imunidade total/parcial, Extrema, piso LR, multitag, Guarda Inquebrável, depreciação incremental não destrutiva e testes unitários/estruturais.
- **B4.2 (Munição em Manifestações):** Integração direta com o serviço central de `B6` para Recarga Rápida/Instantânea, Capacidade Ampliada (+2 CAP) e Munição Manifestada (sem munição infinita gratuita, sem duplicar consumo/recarga em concorrência ou rerrolagem).
