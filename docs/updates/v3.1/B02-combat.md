# B2 — Resolvedor, Proteções e Guarda

**Consultar somente quando necessário:** B01 §3; B03 §2.3 para efeitos mentais; PINs P02/P07/P11. Numeração § preservada; mapa no README.

## 4. Sistema universal de Proteções

Uma Proteção concede um único valor de bônus condicional ao LR e uma ou mais tags de cobertura. Equipamentos, resistências naturais e Manifestações usam o mesmo resolvedor. **Fortalecer Limiares e Resistência Especial deixam o catálogo de novas construções.** O LR estrutural do personagem permanece; não se cria um quarto caminho para aumentá-lo por Dom.

| Campo | Regra |
|---|---|
| Nome | Identificação |
| Origem mecânica | Equipamento, Natural ou Sobrenatural |
| Valor | Inteiro positivo de LR; GM pode definir valores extraordinários |
| Cobertura | Uma ou mais tags de dano |
| Natureza | Física, Mental ou Ambas; padrão geral Ambas, armadura física Física |
| Condições | Requisitos, exceções e propriedades relevantes |
| Estado | Derivado da ativação da fonte ou configuração natural |
| Fonte | Referência ao documento/item/efeito responsável; não confundir com origem |

Um poder concedido por Relíquia pode ter origem Sobrenatural apesar de sua fonte documental ser um item. Uma armadura física encantada pode conceder uma Proteção de Equipamento e outra Sobrenatural. O GM classifica pela natureza real da defesa, não por conveniência do usuário.

### 4.1. Acúmulo, equipamentos e origem

- Múltiplas Proteções ativas, inclusive da mesma origem, são permitidas.
- Selecionar **somente o maior valor aplicável**, considerando natureza, tags restantes, condições e Penetração. Empates não somam; registrar as fontes empatadas para auditoria se necessário.
- Uma armadura física vestida por vez. Essa restrição pertence ao equipamento, não ao sistema universal de Proteções. Traços naturais e Dons continuam ativos junto da armadura; itens acessórios coerentes podem conceder Proteções sem permitir disfarçar outra armadura física.
- Não introduzir slots corporais, camadas obrigatórias, durabilidade ou pontos de armadura. Ao equipar segunda armadura física, bloquear/avisar ou trocar mediante confirmação, sem desequipar silenciosamente fontes.
- Um item pode conceder várias Proteções quando necessário, mas cada registro tem um único valor. Ex.: colete +4 BA/PE e proteção mágica +2 ES, dois registros derivados da mesma fonte.

Exemplo: LR12, colete +4 BA/PE, pele natural +2 CO/PE/IG, runa +3 IG/CR/EL. Ataque PE+IG utiliza +4, LR16, não +9. Se Penetração ignora Equipamento, aplica +3, LR15. Se apenas IG, +3. Se ES, LR12.

## 5. Vulnerabilidades, imunidades e resolução

| Afinidade | Modificador | Efeito |
|---|---:|---|
| Proteção | +valor | Maior proteção válida |
| Neutro | 0 | — |
| Vulnerabilidade | −2 LR | — |
| Vulnerabilidade Severa | −4 LR | — |
| Vulnerabilidade Extrema | −4 LR | Mínimo de 1 VIT em acerto não anulado |
| Imunidade | — | Anula agressão conforme seu escopo |

`LR_efetivo = max(2, LR_base + maiorProteção − maiorVulnerabilidade)`

`Debilitante_efetivo = 2 × LR_efetivo`

Usar magnitudes positivas para maiorVulnerabilidade (2 ou 4), evitando duplo sinal. O piso 2 e a curva ±2/±4 são parâmetros de playtest. Proteções podem ter +1, +2, +3, +4 ou valor extraordinário definido pelo GM. Dano original permanece intacto.

### 5.1. Regra do Melhor Caminho

1. Resolver as exceções de imunidade por propriedades e efeitos autorizados.
2. Se uma imunidade ao ataque inteiro se aplicar, anular o dano mesmo que o ataque tenha outras tags.
3. Desconsiderar os tipos individualmente imunizados. Se todos os tipos de um ataque classificado forem anulados, anular dano.
4. Avaliar Proteções e Vulnerabilidades **somente nos tipos restantes**; ignorar tags removidas inclusive para a flag Extrema. Condições globais por propriedade são verificadas conforme sua definição.
5. Aplicar Penetração por origem, selecionar maior Proteção e maior Vulnerabilidade (não somar várias). Uma Proteção de uma tag pode compensar a Vulnerabilidade de outra tag: é a regra multitag adotada para teste; modos puros são opção quando autorizados.

Ex.: Golem +4 CO e −4 IG → espada CO+IG resulta em LR base; ataque puro IG → LR−4. Um elemental imune a IG recebe CO+IG → resolve como CO, sem redução proporcional de dano. Não há divisão de dados por tipo.

Um ataque totalmente imune não causa perda de VIT, não abre Guarda, não gera Golpe Debilitante nem Sequela de dano. A imunidade com escopo de natureza só se aplica à natureza selecionada. Crítico não supera imunidade. Manter estado prévio de Guarda como proposta explícita (não é erro nem impacto válido); efeitos independentes de dano têm resolução própria. Não interpretar lista legada vazia como imunidade total por verdade vacuamente lógica.

Vulnerabilidade Extrema: mínimo 1 VIT se acerto válido, não ponto adicional; conserva o benefício mesmo que +4 Proteção compense −4 LR. Não abre Guarda por si só, não converte erro em acerto e não prevalece sobre imunidade total. Se houver Golpe Debilitante, preservar sua resolução sem aplicar consequência duplicada.

### 5.2. Guarda Inquebrável

Guarda Alta com o traço não abre por impacto convencional abaixo do LR Efetivo. Dano ≥ LR causa consequência normal; dano ≥ 2×LR Físico incapacita conforme regra vigente; Debilitante mental segue §2. Vulnerabilidade Extrema ignora a prevenção de perda de VIT, sem necessariamente abrir Guarda. Imunidade total permanece superior. Abertura voluntária (Ataque Inconsequente), manual pelo GM ou efeito específico pode suspender o benefício até a recuperação normal da Guarda. Não acrescentar abertura automática por Golpe Debilitante. **Sem Guarda** não existe como efeito separado.

Custo experimental: 12 PM passiva, 9 PM condicionada a ativação/manutenção; não cobrar novamente dimensão já precificada. Efeito ofensivo de romper Guarda Inquebrável é candidato a integração via efeito de abertura existente, custo pendente.

## 14. Pipeline de resolução e integridade

1. Identificar fonte, modo, atacante e alvo; validar permissões, estado, custo, disponibilidade e alcance.
2. Resolver natureza, tags intrínsecas/opcionais, propriedades, munição, efeitos ativos e modificadores autorizados.
3. Confirmar a ação e consumir capacidade exatamente uma vez por ataque efetivo, não por abertura de diálogo. Rerrolar/reaplicar dano não consome novamente. Sem alvo, preservar fluxo de adjudicação vigente e snapshot autorizado.
4. Resolver acerto 2d10 e crítico; erro não causa dano. Dano original com LET, Shifts e dados elegíveis.
5. Validar exceções e imunidades totais; filtrar tags imunizadas conforme Melhor Caminho; considerar Superar Imunidade explícita.
6. Filtrar Proteções por natureza, condições, tags restantes e Penetração por origem; selecionar maior valor.
7. Selecionar maior Vulnerabilidade e flag Extrema entre condições aplicáveis.
8. Calcular um LR efetivo e seu dobro para a natureza selecionada. Resolver consequência de VIT, Guarda, Inquebrável e mínimo de 1 VIT por Extrema sem duplicar consequências; usar §3 e Debilitante de §2.
9. Aplicar via fluxo autoritativo existente. Dano convencional só afeta VIT. Debilitante físico segue Downed/Death Saves; Debilitante mental válido aplica Colapso Mental e Sequela Mental obrigatória sem Teste de Colapso. Respeitar P02 para casos indefinidos de VIT. Perdas/gastos de LUC são operações separadas, apenas por efeito/gatilho explícito, com serviço único: perda válida em 0 ou que chega a 0 dispara exatamente um Teste de Colapso/Quebra de Moral, com substituição de Aflição no Duelo (§2.6). Virtude impede perda involuntária de LUC e zera custo de rerrolagem, sem alterar dano à VIT.
10. Resolver consequências de forma idempotente, publicar somente dados permitidos e preservar histórico. No serviço de LUC, sortear Aflição uma vez quando cabível. Rerrolagem não consome novamente munição nem cria outro Teste de Colapso para o mesmo gasto.

Evitar dois motores para arma/ataque natural/sobrenatural. Manter proteção concorrente de inventário, tokens sintéticos e validações GM-only. Resolver ataques em ordem consistente; recarga não pode duplicar unidades por cliques simultâneos. Snapshot de ataque preserva escolhas do atacante; alvo e momento de avaliação de proteção seguem a política existente de aplicação de dano, a confirmar no código. Não confiar em valores enviados pelo cliente. Falha de autorização não altera estado.

## Aceite local

- **Proteções:** Máximo e não soma, escopo, condição, origem, Penetração, empate, imunidade total/parcial, Extrema, piso LR, multitag, Guarda Inquebrável
- **Naturezas e separação VIT/LUC:** Física usa DEF/LR Físicos; Mental usa DEF/LR Mentais; ambas afetam exclusivamente VIT; uma resolução de Guarda; Virtude não protege VIT; nenhuma perda direta de LUC passa pelo resolvedor de dano
- **Segurança:** GM autoritativo, sem segredos em flags/payloads/HTML, validação de remetente, operações idempotentes, falha de autorização não muda estado

## Configuração no recorte B2

Em cópia de teste, o GM configura o perfil no documento do ator. O exemplo abaixo declara uma Proteção natural contra dano Cortante.

```js
await actor.update({
  "system.defensiveProfile": {
    unbreakableGuard: true,
    affinities: [{ id: "carapaca", kind: "protection", damageTags: ["CO"], value: 4 }]
  }
});
```

Use `origin` com `equipment`, `natural` ou `supernatural` e `nature` com `physical`, `mental` ou `both`. Sem configuração, uma defesa do ator tem origem Natural e vale para ambas as naturezas. `sourceItemId` avalia a defesa junto da fonte equipada ou ativa. `requiresProperties` exige as propriedades listadas e `exceptProperties` exclui a defesa se alguma delas estiver presente. Uma entrada `immune` com `wholeAttack: true` anula o ataque se a cobertura for aplicável. `penetrationOrigins` e `bypassImmunityIds` são autorizações do modo configuradas pelo GM. O catálogo, o editor de Proteções e a conversão de equipamento continuam nos módulos correspondentes.
