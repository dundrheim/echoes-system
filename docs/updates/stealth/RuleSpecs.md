# RuleSpecs — Furtividade e dano crítico

Base 3.1.2, feature/v3.1, 800ee4f. Plano técnico e contratos de aceitação.

- AF. O GM ativo resolve o token da cena e lê a competência passiva efetiva. CD = 8 + 2 × Atenção. A rolagem usa rollCharacterCheck, Reflexos e Furtividade. A avaliação mantém os naturais de 2d10, inclusive igualdade. A ficha mantém os níveis narrativos.
- FA. O modo convencional continua padrão. O outro modo acompanha a seleção nativa de um único token. O GM valida remetente, propriedade, cena e token. O card do GM identifica o observador pelo UUID do token e nome, sem publicar CD, margem ou indicação de sucesso abaixo da CD. A CD fica em registro privado do GM, por teste. Ausência do registro bloqueia a rerrolagem antes do gasto. VT e Forçar o Limite usam a resolução existente e a mesma mensagem.
- SP. A 3.1.2 só registra uma declaração por ataque. Proposta sem estado adicional — o GM arbitra se o último resultado contra aquele token ainda permite Surpresa e se houve mudança de circunstâncias para repetir. Cada declaração vale para um ataque, inclusive erro. Rerrolar substitui seu resultado. A caixa começa desmarcada. Nenhuma transferência automática para outro ataque ou alvo.
- CM. O clique direito de GM confirma por DialogV2. A autoridade ativa serializa o dano pendente por mensagem, valida remetente e relê estado, acerto e falha crítica. Cancelamento não envia pedido. O dano mantém o mesmo card e a rolagem original.
- Dano. Usar resolveAttackDamageFormula com origem natural, Surpresa em acerto ou concessão manual. Dobrar os dados uma vez a partir da fórmula da arma. Não alterar faces, efeitos naturais, fixos, Shifts, LET, LR, Guarda, imunidades, economia ou recursos. Cards antigos sem a nova indicação específica não ganham Surpresa.
- Verificação. Cobrir cálculo, privacidade, autoridade, concorrência, rerrolagens e integração real GM/jogador em echoes-test. Conferir os 54 cenários na entrega.

## Decisões e lacunas

A declaração é manual. O GM compara o UUID do observador no card de Furtividade com o alvo do ataque e decide a elegibilidade. A mesa arbitra se as circunstâncias mudaram. Não existe reserva de oportunidade entre cards. Para bloquear a repetição por software seria necessário aprovar um vínculo consumível entre mensagem de teste, atacante e token, consumido na confirmação do ataque e mantido na rerrolagem, além de um critério de reabertura pelo GM. Não foi introduzido esse estado.

O NPC simplificado não possui os dois campos da fórmula. Como convenção provisória, o GM pode cadastrar um único bônus existente com rótulo “Atenção” e valor inteiro não negativo. Ausência ou ambiguidade bloqueia a comparação. Não há rolagem do observador. O valor genérico não é utilizado.

O fluxo de arma preserva a declaração existente e as afinidades. Ataques mentais de arma continuam no mesmo fluxo, sem alterar as regras de Colapso. Áreas, Duelos e Manifestações independentes não têm regra própria identificada para Surpresa. Não foi estendida a declaração a esses fluxos. Manifestações que modificam uma arma continuam como modificadores. A decisão de design sobre essas modalidades permanece aberta. Efeitos exclusivos de natural leem isNaturalCrit.

O dano de acerto já é automático na base. O clique direito atua somente em dano pendente, inclusive após rerrolagem do GM. O registro de CD usa a configuração local do cliente do GM. Mudança de GM, de navegador ou perda do registro bloqueia nova comparação. A aplicação física de cards com afinidades passa pelo GM ativo. Dano mental preserva o fluxo anterior.
