# B9 — Bestiário, migração e estabilização

**Consultar somente quando necessário:** Módulos afetados e registro B0; PINs P01/P06/P09–P11. Numeração § preservada; mapa no README.

## 11. Fichas de criaturas e bestiário

NPCs (figurantes ou relevantes, ver §2) têm valores diretos definidos pelo GM, não precisam comprar níveis, Atributos, Skills, Graus ou PM. Sem sistema obrigatório de nível de desafio.

- Identificação: nome, retrato, classificação, natureza da entidade, tamanho, descrição e lore.
- Operacional: VIT e LUC atuais/máximas, DEF Física/Mental, LR base Físico/Mental, limiares derivados, iniciativa, bônus de testes, Guarda e toggle GM de Guarda Inquebrável.
- Proteções naturais, equipamentos e Manifestações, vulnerabilidades e imunidades com condições e exceções.
- Ações ofensivas: nomes, bônus diretos, natureza, dados, LET, alcance, modos, tags, propriedades e capacidade/recarga quando pertinente.
- Traços ativos/passivos, gatilhos, limitações e condições de incapacitação/destruição. Usar a infraestrutura compartilhada de efeitos; detalhes puramente narrativos não precisam de automação.
- Criaturas humanoides podem utilizar diagrama corporal; não humanoides usam lista de ferimentos por padrão, sem forçar anatomia humana. Anatomia personalizada futura somente se necessário.
- Expor classificação operacional figurante/relevante, condições Aflito/Virtude/Colapso Mental e adjudicação de Quebra de Moral conforme permissões; não assumir que todo NPC é figurante.

### 14.1. Migração

Ao abrir o mundo, o GM ativo atualiza agentes com reserva configurada, inclusive em tokens desvinculados. Na ausência de histórico, um máximo igual a `2 + Nível + Espírito` identifica a antiga reserva natural. Outros máximos permanecem manuais. A marca `flags.echoes.lucidityManual` registra a classificação e evita repetir a migração. O saldo fica limitado ao novo máximo, sem recuperação, evento de perda ou teste de Colapso. Reservas ausentes continuam usando o cálculo em memória. NPCs conservam a configuração própria.

> **Escopo de B9:** As migrações de schema persistente são introduzidas incrementalmente junto aos respectivos blocos (`B1–B8`). B9 realiza a reconciliação global, auditoria de idempotência em cópia de mundo com backup e regressão final.

- Converter armaduras em fontes de Proteção sem manter bônus genérico de LR duplicado; não reduzir LR base genuíno do NPC.
- Depreciar Resistência Especial/Fortalecer Limiares no catálogo novo. Dons legados não são apagados, repricificados ou enfraquecidos automaticamente. Marcar para revisão GM, preservar orçamento, parâmetros e efeito legado até política de migração aprovada; não disponibilizar compra nova do efeito antigo. Conversão por tags somente com escolha explícita quando ambígua.
- Reconciliar os 15 itens do arsenal real, IDs, fórmulas, aliases e referências a itens existentes. Migrar compêndio sem sobrescrever customizações de personagens. Armas legadas sem tags mantêm resolução neutra até classificação (sem imunidade vacuamente total). Inicialização de munição não deve inventar estoque de reserva; proposta de começar com arma carregada e permitir GM definir estado inicial na migração, sem consumir item inexistente.
- Sequelas/cicatrizes preservadas integralmente. Histórico de cards v3.0 não recalculado pelas regras novas; regras/schema versionados. Migração idempotente, backup, testes em cópia do mundo. Não publicar nem alterar mundo ativo sem autorização.
- Migrar PV atual/máximo para VIT preservando override GM e dano atual; inicialização de LUC legado e migração de Tensão em duelo ativo [PIN], não preencher automaticamente nem apagar dados antigos. Permitir configuração explícita GM em teste; manter registro de origem/backup.
- Atualizar referências a Compostura, Ponto de Ruptura, Tensão, Pressão e PV conforme escopo; não trocar termos da lore nem recalcular históricos. Classificar Sequelas por categoria com GM quando ambíguo; preservar localização/texto/estado/associação. Não alterar custos de Dons legados sem política aprovada.
- Se protótipos da natureza Híbrida já existirem, retirar seleção e execução novas; inventariar dados, modos, efeitos, cards e testes que a utilizem. Preservar backup/histórico; não escolher Física/Mental automaticamente quando ambíguo. Marcar para revisão GM e impedir execução obsoleta até reclassificação. Reconciliar fluxos antigos de dano Mental à LUC com dano à VIT; preservar saldos e não reaplicar eventos históricos. Remover fluxos de Aflito persistente, stacks e Virtude 19–20 se protótipos já existirem. Migrar condição legada de forma explícita, sem apagar Sequelas; não converter automaticamente incapacitação mental em física.
- Testes de concorrência: consumir LUC/munição, recarregar, rolar Colapso e sortear Aflição uma única vez por operação autorizada, inclusive tokens sintéticos, cliques duplicados e vários clientes. Falha de autorização não altera estado.

## 16. Critérios de aceitação e regressão

Testes automatizados direcionados e integração/E2E em cópia do mundo, incluindo GM + jogador, tokens sintéticos, permissões e cliques simultâneos. Não considerar a simulação histórica como teste do código.

| Área | Casos mínimos |
|---|---|
| Motor | 2d10, naturais 2–3/19–20, crítico só dobra dados elegíveis, Shifts/LET, DEF, alcance, Guarda, Downed físico, economia de ações |
| Tags | Todas as 15, duplicatas, intrínsecas bloqueadas, opcionais autorizadas, propriedades não geram bônus automáticos, legado vazio neutro |
| Proteções | Máximo e não soma, escopo, condição, origem, Penetração, empate, imunidade total/parcial, Extrema, piso LR, multitag, Guarda Inquebrável |
| Naturezas e separação VIT/LUC | Física usa DEF/LR Físicos; Mental usa DEF/LR Mentais; ambas afetam exclusivamente VIT; uma resolução de Guarda; Virtude não protege VIT; nenhuma perda direta de LUC passa pelo resolvedor de dano |
| LUC | Zera, nova perda em 0, perda excedente = um teste, saldo 0 sem evento não dispara, perda involuntária anulada não dispara, dano convencional não dispara, `3 + Espírito + ⌊(Nível − 1) / 2⌋` até 12 LUC na progressão convencional, antes de bônus (teto 7 VIT preservado) e overrides preservados |
| Colapso | 1/11 = Aflição; 12/19 = Perseverança; 20 = Virtude; sem modificadores/rerrolagem; primeira Aflição −2/+2 LUC/sorteio único; segunda incapacita e restaura LUC integralmente; Debilitante mental causa Colapso imediato + Sequela obrigatória sem teste |
| Virtude | Remove Aflito sem LUC/Sequelas, imunidade a perdas involuntárias de LUC (não protege contra dano à VIT), rerrolagem gratuita em 0, mantém limite, não concede imunidade geral; expiração sem recuperação |
| Rerrolagem | 2 LUC exatamente uma vez, saldo insuficiente bloqueia, último gasto dispara Colapso, rerrolar de novo bloqueia, não consome CAP extra |
| Figurantes | Quebra de Moral adjudicada, não incapacitação automática nem Teste de Colapso; NPC relevante usa teste normal |
| Sequelas | Física −2, Mental −2, mesma categoria não acumula, ambas −4, com Aflito −6 quando aplicável; cicatriz neutra |
| Saúde | SVG, lista acessível, lateralidade, NPC não humanoide, fonte única de estado, controle GM, nenhuma cura de Sequela por recuperar recurso |
| Cena/Off-Time | Expirar Aflito/Virtude/Colapso Mental, preservar recursos e Sequelas, sem teste automático; sinais dos eventos, Hobby/Ciclo Social/terapia narrativos, sem economia de ações |
| Duelos | Sem perda por troca; LUC para bônus ofensivo autorizado; Aflição substituída por Golpe Decisivo adversário sem restaurar LUC; saldo persiste; Momentum continua vencendo |
| Arsenal | 7 âncoras, 56 perfis/presets, IDs e referências, modos, template único, sem compra gratuita de Dom |
| Munição | Um consumo por ação, erro/crítico/reações/adicionais, carga 0, recarga compatível, descarte da carga restante, munição especial, snapshot, inventário e concorrência |
| Equipamento | Uma armadura física, múltiplas Proteções complementares sem soma, fonte Sobrenatural de item, não duplicar LR legado |
| Segurança | GM autoritativo, sem segredos em flags/payloads/HTML, validação de remetente, operações idempotentes, falha de autorização não muda estado |
| Migração | Reexecutar sem duplicação, preservar dados/customizações/históricos, backup e testes em cópia; Dons antigos marcados, sem apagar/reprecificar |

Consulte [TESTES.md](TESTES.md) para os comandos, os critérios por entrega e a matriz de regressão da Rev12.

## Aceite local

- **Migração:** Reexecutar sem duplicação, preservar dados/customizações/históricos, backup e testes em cópia; Dons antigos marcados, sem apagar/reprecificar
- **Segurança:** GM autoritativo, sem segredos em flags/payloads/HTML, validação de remetente, operações idempotentes, falha de autorização não muda estado
