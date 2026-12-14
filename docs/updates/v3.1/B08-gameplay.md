# B8 — Duelos, investigação e Off-Time

**Consultar somente quando necessário:** B01 §1/§2.1; B03 §2.2–2.5; B3.1; B06 §7 (contrato de Golpe Decisivo); PINs P04/P06/P11. Numeração § preservada; mapa no README.

> **Ordem técnica:** Inclui migração incremental idempotente dos campos pertinentes de Off-Time/Duelos (respeitando `P06`/`P11`) e validação incremental ao concluir.

### 2.5 (continuação) — Off-Time e Vida Civil

- Off-Time: recuperar LUC e tratar Sequelas Mentais; não exige tratamento de Aflito, que já expira na cena. Recuperar LUC não cura Sequelas automaticamente.
- Ficha Vida Civil: Hobby (atividade pessoal e local favorito); Ciclo Social (vínculos familiares, civis, colegas). Off-Time é narrativo: GM adjudica descanso, lazer, terapia, recuperação de LUC e tratamento. Sem orçamento de ações, calendário, teste obrigatório ou valores fixos novos. +2/+3 antigos não são regras; não impor recuperação automática.
- Atualizar a tabela existente de 200 eventos cotidianos: substituir Pressão por LUC, invertendo sentido quando Pressão maior = pior (eventos positivos recuperam; perrengues drenam). Preservar narrativas/IDs; auditar sinais individualmente, não apenas trocar rótulo. Perda válida pode disparar Colapso mesmo fora de combate. Não inventar os 200 eventos se a fonte não estiver no repositório.

### 2.6. Duelos

- Remover recurso isolado Tensão. Sem drenagem automática de LUC por troca. LUC é usada voluntariamente para bônus nos ataques de Duelo; preservar saldo após Duelo. [PIN] Custo, magnitude e elegibilidade do bônus: reaproveitar regra vigente se inequivocamente compatível, não inventar valor. Preservar rerrolagem convencional conforme elegibilidade vigente.
- Preservar Momentum, posturas, trocas, Golpe Decisivo e vitória. Interpretação da decisão do GM: ao zerar LUC em Duelo, Teste de Colapso normal, mas resultado Aflição concede Golpe Decisivo ao adversário pelo fluxo existente, em vez de aplicar Aflito/Colapso por Aflição. Não restaurar LUC por essa substituição; preservar saldo. Perseverança/Virtude seguem regra normal. Não remover Aflito prévio salvo Virtude/fim da cena. Validar interpretação em B0; não criar ataque adicional fora do fluxo existente.
- Virtude não impede vitória por Momentum. Não tratar imunidade a perda involuntária como bônus ofensivo gratuito; [PIN] eventual exceção, abertura de Guarda em saldo 0 se a regra de Duelo exigir, migração de Tensão ativa e interação com Golpe Decisivo de natureza Mental (dano à VIT). Não adicionar dano por troca.

## 13. Investigação, revelação e chat

- Erudição/Conhecimento: reconhecer espécies, características e fraquezas catalogadas; Investigação: padrões e condições; Medicina: anatomias; Percepção: reações; Canalização: Proteções sobrenaturais; Análise Tática mantém suas regras v3.0, sem novo bônus automático por identificação.
- GM revela seletivamente classificação, Proteções, vulnerabilidades, imunidades, propriedades requeridas, traços e condições de destruição. Sem CDs universais novas.
- Um acerto totalmente anulado mantém o acerto e exibe “Apesar do acerto, o alvo parece estranhamente indiferente ao ataque.” O card usa a mesma reação narrativa para todos os perfis, sem gravidade nem ações de aplicação. O GM pode revelar a causa durante a investigação.
- Feedback qualitativo configurável nas demais afinidades: “O impacto parece amortecido” (Proteção), “A criatura reage violentamente ao golpe” (vulnerabilidade), “O ataque não parece comprometer sua postura defensiva” (Guarda Inquebrável). Em cancelamento numérico, evitar mensagens contraditórias. O GM pode suprimir essas pistas.
- Não incluir dados secretos em payloads acessíveis, flags públicas, tooltips ou HTML meramente oculto. Reutilizar fluxo autoritativo do GM, permissões LIMITED e validação de remetentes. Jogador vê dano rolado, consequências/pistas autorizadas, não valores secretos do perfil defensivo.
- Cards de Teste de Colapso mostram resultado, Aflição narrativa e consequências autorizadas; Quebra de Moral apresenta adjudicação GM, não expõe informações ocultas. Não publicar modificadores defensivos secretos via detalhes de Colapso.

## Aceite local

- **Cena/Off-Time:** Expirar Aflito/Virtude/Colapso Mental, preservar recursos e Sequelas, sem teste automático; sinais dos eventos, Hobby/Ciclo Social/terapia narrativos, sem economia de ações
- **Duelos:** Sem perda por troca; LUC para bônus ofensivo autorizado; Aflição substituída por Golpe Decisivo adversário sem restaurar LUC; saldo persiste; Momentum continua vencendo
- **Segurança:** GM autoritativo, sem segredos em flags/payloads/HTML, validação de remetente, operações idempotentes, falha de autorização não muda estado
