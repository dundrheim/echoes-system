# Validação da v3.1

Os critérios abaixo correspondem à Rev12, seção 16.1. Consulte também o aceite do módulo e [B09](B09-migration.md) para integração, dados e migração.

## Comandos

| Finalidade | Comando |
|---|---|
| Validação estrutural | `npm run validate` |
| Testes do recorte | `npm run test:unit -- --reporter=dot --no-cache <arquivo-de-teste>` |
| Suíte unitária completa | `npm run test:unit -- --reporter=dot --no-cache` |
| Pré-checagem do Foundry v14 | `npm run test:e2e:check` |
| E2E em mundo isolado | `npm run test:e2e` |
| Suítes encadeadas | `npm run test:all` |
| Compilação de compêndios em diretório de teste | `npm run build:packs -- --out <diretório-temporário>` |
| Integridade do diff | `git diff --check` e `git diff --cached --check` |

## Critérios por entrega

1. Na retomada, registre branch, diferenças preexistentes, comandos, resultados e falhas do baseline. Identifique os contratos e testes afetados antes de editar.
2. Execute regressões direcionadas para regras aprovadas, limites, permissões e concorrência aplicáveis. Use dados fixos ou mocks do runner. Preserve os testes históricos quando necessários para migração e compatibilidade.
3. Execute validação estrutural e verificações estáticas ou build pertinentes. Revise o diff, repita os testes após correções e registre separadamente falhas novas e preexistentes.
4. Execute testes incrementais direcionados ao final de cada bloco (`B3.1`, `B4.1`, `B6`, `B4.2`, `B5`, `B7`, `B8`), sem postergar a validação para B9. Em `B6`, valide a infraestrutura central de munição, recarga, `CAP` e snapshots com um subconjunto representativo de armas existentes antes de `B5`. Rode a suíte unitária completa em `B2/B3`, nas alterações transversais de serviço ou schema (`B6`, `B5`, `B7`), em migrações incrementais e no gate `B9`. O gate final também inclui E2E em cópia de mundo com backup, GM e jogador, tokens vinculados e sintéticos, cliques concorrentes e migração reexecutada.
5. Execute E2E somente após pré-checagem aprovada em mundo isolado. Quando a trava `FOUNDRY_WORLD` bloquear, registre o motivo e marque E2E como **PENDENTE**. Consulte o [STATUS.md](STATUS.md) para o resultado efetivo de cada entrega.

## Matriz prioritária da Rev12

| ID | Entrada / cenário | Resultado esperado |
|---|---|---|
| R01 | Ataque Físico; DEF F15/M17, LR F12/M16; total 16 e dano 14, Guarda Alta | Usa DEF15, Shifts1, LR12, consequência VIT, LUC intacta, não abre Guarda |
| R02 | Mesmo cenário, ataque Mental, total 16 sem sucesso natural | Usa DEF17; erro, sem perda de VIT/LUC; Guarda segue regra de erro vigente |
| R03 | Mesmo cenário, ataque Mental, total 18, dano 14 | DEF17, Shifts1, LR16; acerto abaixo do LR abre Guarda se elegível; não perde LUC |
| R04 | Ataque Mental PS, dano 16 com LR16, Guarda Alta | Consequência de VIT, LUC intacta, não abre Guarda |
| R05 | Ataque multitag CO+IG, natureza Física | Uma rolagem/acerto, uma rolagem/dano, um LR, maior Proteção/Vulnerabilidade entre tags válidas, sem duplicar perdas |
| R06 | Escopo de Proteção Mental; ataque Físico, e vice-versa | Não se aplica; Ambas aplica à natureza selecionada; tipo não determina natureza |
| R07 | Imunidade total; Extrema; Penetração por origem | Total preserva Guarda/VIT e o card mantém acerto e reação narrativa para GM e jogador. Extrema em acerto não anulado garante no mínimo 1 VIT sem perda extra. Penetração recalcula maior Proteção válida. |
| R08 | Guarda Aberta, erro, Inquebrável, Debilitante | Uma transição pela regra vigente; sem distribuição por dois recursos |
| R09 | Virtude + ataque Mental PS válido, inclusive Debilitante | Dano à VIT e consequências permitidos; LUC não muda por dano; Debilitante não é bloqueado por Virtude |
| R10 | Desgaste explícito de LUC com Guarda Alta/Aberta | Não calcula dano/LET/LR/Proteções; Guarda intacta; VIT intacta; Virtude impede perda involuntária |
| R11 | LUC chega a 0; nova perda em 0; perda grande; edição sem perda | Um teste por evento válido, inclusive em 0; nunca por mero saldo 0 ou expiração |
| R12 | d20 = 1,11,12,19,20 | Faixas corretas; sem modificadores e sem rerrolagem; primeira Aflição −2/+2 até máximo/sorteio único; segunda incapacita e restaura LUC; 12–19 permanece em 0; 20 remove Aflito sem recuperar LUC |
| R13 | Debilitante Mental válido, dano ≥2×LR Mental | Colapso Mental e Sequela Mental obrigatória, sem Teste de Colapso, Death Saves ou mudança automática de LUC; saldo VIT segue P02 quando indefinido |
| R14 | VIT zerada por ataque Mental não debilitante | PIN P02: não inventar desfecho; registrar dependência de design e preservar testes das partes já decididas |
| R15 | Rerrolagem com LUC 2/1/0; Virtude em 0; clique duplo | Custo 2 uma vez, saldo insuficiente bloqueia, Virtude custo zero, máximo uma por teste; último gasto dispara Colapso; ordem de ação/incapacitação segue P03 |
| R16 | Encerramento narrativo da cena | Aflito/Virtude/Colapso Mental expiram, VIT/LUC e Sequelas preservadas, sem novo teste automático |
| R17 | Figurante chega a 0 LUC; NPC relevante chega a 0 | Quebra de Moral para GM; relevante usa d20; não impor incapacitação automática ao figurante |
| R18 | Duelo, troca comum, gasto voluntário, Aflição, Momentum | Sem drenagem por troca; gasto autorizado persiste; Aflição vira Golpe Decisivo conforme contrato B08, sem aplicar Aflito; Momentum ainda vence |
| R19 | Sequelas múltiplas físicas/mentais + Aflito | −2 por categoria aplicável, ambas −4, com Aflito −6; não penalizar Cicatriz automaticamente |
| R20 | Dados antigos de natureza dupla/dano à LUC, snapshots e cards | Nenhuma nova ação com natureza removida; dados preservados, revisão GM se ambíguo; histórico não recalculado, migração idempotente |
| R21 | Ataque/recarga/rerrolagem/Colapso duplicados, player sem permissão, token sintético | Operações autorizadas aplicadas uma vez; sem gasto ou mutação por falha de autorização; segredos não enviados ao jogador |
| R22 | Arsenal e Manifestações | 56 perfis/presets e 7 âncoras reconciliados, sem alterar números aprovados, template único e sem contornar PM; naturezas válidas somente Física/Mental |
| R23 | Controle de Proteções na ficha de Agente | O proprietário ativa e desativa uma fonte elegível ou uma Proteção manual autorizada pelo GM. As linhas inativas permanecem disponíveis e o LR reage ao estado. Equipar respeita uma armadura física por vez. Inatas obrigatórias, observadores e LIMITED respeitam as permissões vigentes. |

Os valores numéricos são fixtures ilustrativas, não novos atributos/limiares padrão. Casos R01–R04 assumem resultados não críticos, sem modificadores extras e afinidades neutras. Acrescente casos locais de inventário, modos, alcance, efeitos, UI e investigação conforme §16/B09. Preserve cobertura dos comportamentos da v3.0 não modificados.

## Evidência em STATUS.md

Registre módulo, referência ao commit ou diff, comandos, resultados, falhas anteriores e novas, PINs ou bloqueios e próximo passo.
