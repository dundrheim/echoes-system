# B3 — Lucidez, Colapso e Saúde

**Consultar somente quando necessário:** B01 §2.1/§3; B02 §14; B08 §2.6 para duelo; PINs P02–P04. Numeração § preservada; mapa no README.

### 2.2. Forçar o Limite [DECIDIDO]

- Rerrolagem convencional: custo **2 LUC**, uma por teste elegível (limite existente). Não gastar mais que saldo; pagar últimos pontos dispara Teste de Colapso. Virtude zera custo, inclusive em 0 LUC, sem conceder rerrolagens extras.
- Na v3.1.1, Forçar o Limite avalia de novo a fórmula com seus modificadores e atualiza a mensagem original. O histórico do card conserva fórmulas, faces e totais substituídos. Somente as rolagens vigentes entram na resolução.
- Teste de Colapso não é elegível para rerrolagem convencional. Preservar outras restrições da regra base, snapshot de ataque e consumo único de munição. Não criar fluxo paralelo por Virtude.
- [PIN] Ordem quando o pagamento da rerrolagem provoca incapacitação antes de concluir o teste; preservar fluxo compatível ou bloquear o caso específico até decisão. Determinação permanece inalterada nesta versão; não inferir nova função.

### 2.3. Teste de Colapso [DECIDIDO]

Gatilho: perda válida leva LUC a 0 ou nova perda válida ocorre com LUC já em 0. Um teste por evento de perda, não por ponto perdido; não disparar por permanecer em 0, mudança de cena, atualização sem perda ou dano anulado. PCs/NPCs relevantes rolam `1d20` puro, sem modificadores, atributos, skills ou rerrolagem convencional.

| d20 | Resultado | Consequência |
|---|---|---|
| 1–11 (55%) | Aflição | Se não Aflito: aplica Aflito, recupera 2 LUC até máximo, sorteia descrição. Se já Aflito: Colapso Mental e restaura toda a LUC. Em Duelo, ver §2.6. |
| 12–19 (40%) | Perseverança | Permanece funcional em 0 LUC, preservando condições. |
| 20 natural (5%) | Virtude | Remove Aflito; imunidade a perda de LUC e rerrolagens gratuitas até fim da cena; não recupera LUC. |

**Aflito:** −2 genérico nos testes convencionais até fim da cena. Uma condição + descrição narrativa, sem slots, stacks ou ações compulsórias. Segunda Aflição na mesma cena: Colapso Mental e LUC atual = máxima (extravasamento). Não sortear outra Aflição nem aplicar −4. **Colapso Mental:** incapacitação até fim da cena; recuperar LUC não remove a condição antecipadamente. Não criar Sequela automática por Aflição comum; [PIN] gatilhos adicionais, exceto Debilitante mental obrigatório (§2.1).

**Virtude:** em um Teste de Colapso, surge com 20 natural. Na v3.1.1, o GM também pode acionar a mesma transição pelo botão Ativar Virtude, que registra o resultado narrativo no chat e conserva a Lucidez. Remove Aflito (não retorna após expiração), impede perdas involuntárias de LUC, zera custo de rerrolagem. Não recupera LUC, remove Sequelas, concede bônus adicionais, Guarda Inquebrável ou imunidade a controle mental independente. Virtude não protege VIT, não anula ataques de natureza Mental ou tipo Psíquico, seus Debilitantes ou Sequelas, nem concede imunidade geral a efeitos independentes. Gasto ofensivo voluntário em Duelo não é automaticamente gratuito; ver §2.6.

**Figurantes:** não rolam Teste de Colapso. Ao zerar LUC, encaminhar **Quebra de Moral** ao GM: rendição, fuga, submissão, deserção, pânico, paralisia, ação desesperada, incapacitação ou outra reação coerente. Não impor incapacitação automática, tabela obrigatória, recurso Moral separado ou repetir adjudicação por mero saldo 0. Sem Virtude/Aflito via este fluxo. Identificar figurante/relevante por configuração GM e reutilizar classificação existente se disponível.

### 2.4. RollTable narrativa de Aflições

`1d20`, uma entrada por resultado. Aplicar apenas a condição universal Aflito (−2); descrições orientam interpretação, não impõem regras extras.

| d20 | Aflição | Descrição |
|---:|---|---|
| 1 | Paranoia | Desconfiança generalizada |
| 2 | Pânico | Medo avassalador |
| 3 | Desespero | Perda de esperança |
| 4 | Frenesi | Agressividade impulsiva |
| 5 | Apatia | Indiferença às consequências |
| 6 | Dissociação | Desconexão da realidade ou de si |
| 7 | Obsessão | Fixação irracional |
| 8 | Hesitação | Insegurança nas decisões |
| 9 | Imprudência | Desprezo pelos riscos |
| 10 | Exaustão | Esgotamento emocional |
| 11 | Melancolia | Tristeza profunda |
| 12 | Desorientação | Confusão de pensamentos |
| 13 | Hostilidade | Percepção constante de provocações |
| 14 | Culpa | Autorresponsabilização excessiva |
| 15 | Negação | Recusa em aceitar a situação |
| 16 | Fatalismo | Resignação diante do destino |
| 17 | Hipervigilância | Percepção constante de ameaças |
| 18 | Euforia | Confiança desconectada da situação |
| 19 | Intrusão | Pensamentos ou imagens involuntárias |
| 20 | Entorpecimento | Insensibilidade emocional |

### 2.5. Sequelas, cenas e recuperação

- Sequelas Físicas e Mentais: −2 contextual por categoria, sem acúmulo interno; ambas aplicáveis = −4. Aflito acumula separadamente, máximo combinado −6 nos testes convencionais. Cicatrizes não penalizam automaticamente. Teste de Colapso ignora esses modificadores.
- Ao encerrar cena, expirar Aflito, Virtude e Colapso Mental; preservar VIT/LUC atuais, Sequelas/Cicatrizes; não disparar Teste de Colapso em saldo 0. Não curar Downed físico por encerramento narrativo.
- Usar gerenciamento narrativo de cena existente ou controle explícito do GM; não equiparar automaticamente término de combate/troca de mapa à cena. Sincronizar duração multiplayer.

## 12. Aba Proteções e Saúde

Aba compartilhada entre PC e NPC, nome completo **Proteções e Saúde**, rótulo compacto Saúde se necessário. Painel unificado, sem copiar estado de Inventário, Manifestações ou traços.

### 12.1. Painel defensivo

- Mostrar VIT e LUC atuais/máximas (controles respeitam permissões), Guarda e Guarda Inquebrável, LR Base Físico/Mental e sublimiares de exceção.
- Cada coluna de LR exibe as exceções aplicáveis àquela Natureza. Não vincular rigidamente Psíquico a Mental nem Balístico a Física: escopo da Proteção e afinidades determina a coluna. Proteção Ambas aparece nas duas quando pertinente; valores podem diferir com LR base diferente.
- Badge compacto `[ícone + LR]`; cores frias acima do base, quentes abaixo; `!` para Extrema, `Ø` para imunidade, `Ø*` para imunidade condicional; condições em tooltip. Sublimiar indica um ataque isolado de uma tag, não previsão de todos os ataques multitag. Condições, propriedades e Penetração podem alterar o resultado.
- Tooltip contém tipo, escopo, LR efetivo e debilitante, Proteção/Vulnerabilidade aplicada, condição e origem/fonte permitidas. Exceções com efeito qualitativo permanecem visíveis mesmo quando número = LR base. Exibir legenda acessível, não depender apenas de cor.
- Lista unificada de Proteções (nome, origem, valor, cobertura, condição, estado, fonte). Ativar/desativar pela aba usa o mesmo fluxo do documento de origem, com estado bidirecional. Equipar itens respeita uma armadura física; ativar Manifestações respeita ação, manutenção, duração, custos e gatilhos. Uma Manifestação com vários efeitos não pode ser parcialmente desligada por toggle de Proteção, salvo previsão explícita.
- Proteções naturais são editáveis pelo GM conforme permissões; inatas obrigatórias não recebem toggle livre de jogador. Proteções temporárias expiram pela fonte. Mostrar motivo de bloqueio quando ação não é possível. Vulnerabilidades e imunidades agrupadas na mesma aba, não como novas cópias.
- Na ficha de Agente editável, o proprietário alterna o equipamento defensivo ou a Manifestação passiva inteira quando esta não é automática, não tem limite de usos e tem duração permanente ou indefinida. As demais Manifestações seguem o fluxo de Dons. Para uma Proteção manual opcional, o GM marca **Permitir que o jogador ative ou desative** no editor da afinidade. As Proteções desligadas continuam visíveis para reativação e saem do cálculo de LR enquanto estiverem inativas.

### 12.2. Mapa corporal e saúde

Diagrama SVG interativo humanoide de referência (estilo terminal médico MI13), seis regiões: Cabeça, Torso, Braço Esquerdo/Direito, Perna Esquerda/Direita. Opções adicionais fora do desenho: Mente, Sistêmico, Não localizado. Direita/esquerda na perspectiva do personagem, não do observador.

Selecionar região por clique, teclado ou lista acessível; filtrar registros e permitir adicionar/editar texto de Sequela/Cicatriz. Indicadores: neutro sem lesão, carmesim/âmbar para Sequela ativa, cinza/tracejado para Cicatriz, contador se vários registros. Tratar, remover ou converter Sequela em Cicatriz exige autorização e respeita regra vigente. Cicatriz não recebe penalidade automática nova. Não introduzir VIT por membro, desmembramento automatizado, penalidade por localização ou recuperação automática de Sequela ao curar VIT/LUC.

Preservar associação de Sequela ao Atributo ou contexto; penalidade −2 contextual por categoria Física/Mental, não acumulável dentro de cada categoria, cumulativa entre categorias (−4); Aflito é −2 separado (§2). Confirmar estrutura atual no código. Ao abrir registro por dano/Downed, usar o fluxo atual de avaliação e não exigir texto para concluir dano. Não solicitar duas avaliações no mesmo evento.

Modelo lógico sugerido (não contrato de schema novo): `id`, tipo Sequela/Cicatriz, categoria Física/Mental, `zone`, texto, estado, associação existente de Atributo/contexto e metadados já necessários. Reutilizar as coleções atuais se viável e acrescentar localização; evitar duplicar em `system.health.injuries` sem necessidade. Migração de texto legado → Não localizado, sem perder descrições, estados ou associações. NPC abstrato: mesma lista sem SVG. Não exigir criar anatomia personalizada no B3.

### 12.3. Condições e Vida Civil

Exibir Aflito (com descrição sorteada), Virtude, Colapso Mental, VIT/LUC e Sequelas por categoria; controles GM respeitam fluxo compartilhado. Integrar barras aos HUDs, diálogos e cards pertinentes sem duplicar fontes de estado. Na ficha do agente, Hobby e Ciclo Social; atividades Off-Time reutilizam infraestrutura existente.

## Aceite local

- **LUC:** Zera, nova perda em 0, perda excedente = um teste, saldo 0 sem evento não dispara, perda involuntária anulada não dispara, dano convencional não dispara, `3 + Espírito + ⌊(Nível − 1) / 2⌋` até 12 LUC na progressão convencional, antes de bônus (teto 7 VIT preservado) e overrides preservados
- **Colapso:** 1/11 = Aflição; 12/19 = Perseverança; 20 = Virtude; sem modificadores/rerrolagem; primeira Aflição −2/+2 LUC/sorteio único; segunda incapacita e restaura LUC integralmente; Debilitante mental causa Colapso imediato + Sequela obrigatória sem teste
- **Virtude:** Remove Aflito sem LUC/Sequelas, imunidade a perdas involuntárias de LUC (não protege contra dano à VIT), rerrolagem gratuita em 0, mantém limite, não concede imunidade geral; expiração sem recuperação
- **Rerrolagem:** 2 LUC exatamente uma vez, saldo insuficiente bloqueia, último gasto dispara Colapso, rerrolar de novo bloqueia, não consome CAP extra
- **Figurantes:** Quebra de Moral adjudicada, não incapacitação automática nem Teste de Colapso; NPC relevante usa teste normal
- **Sequelas:** Física −2, Mental −2, mesma categoria não acumula, ambas −4, com Aflito −6 quando aplicável; cicatriz neutra
- **Saúde:** SVG, lista acessível, lateralidade, NPC não humanoide, fonte única de estado, controle GM, nenhuma cura de Sequela por recuperar recurso
- **Cena/Off-Time:** Expirar Aflito/Virtude/Colapso Mental, preservar recursos e Sequelas, sem teste automático; sinais dos eventos, Hobby/Ciclo Social/terapia narrativos, sem economia de ações
