# AGENTS.md — Echoes System

Sistema nativo de RPG para Foundry VTT v14 (`id: echoes`).

## 1. Princípios fundamentais

- Implemente a menor solução completa que satisfaça os requisitos.
- Utilize os princípios da skill Ponytail.
- Reutilize serviços, componentes, constantes, funções e ferramentas existentes.
- Centralize regras mecânicas e evite duplicação.
- Não introduza abstrações especulativas, dependências desnecessárias ou refatorações não solicitadas.
- Preserve funcionalidades existentes, integridade dos dados e compatibilidade multiplayer.
- Não modifique regras mecânicas fora do escopo aprovado.
- Priorize código claro, previsível e manutenível em vez de redução artificial de linhas.
- Separe decisões probabilísticas de operações determinísticas.
- Utilize código determinístico para cálculos, simulações, migrações, transformações de dados e validações repetíveis.
- Utilize o agente principalmente para raciocínio, decisões técnicas, implementação e orquestração.
- Antes de criar scripts, ferramentas ou abstrações, verifique se existe uma solução equivalente.
- Automatize procedimentos quando recorrência, complexidade ou risco justificarem. Não crie infraestrutura permanente para tarefas triviais ou pontuais.
- Priorize a infraestrutura JavaScript e Node.js existente. Introduza outras linguagens ou dependências somente quando justificadas.

## 2. Contexto e fontes de verdade

Utilize carregamento progressivo de contexto:

- Consulte o EGM.md raiz quando precisar localizar um subsistema.
- Consulte somente os contratos EGM.md relacionados à tarefa.
- Leia somente os arquivos e trechos necessários.
- Expanda a investigação quando houver dependências, inconsistências ou riscos concretos.
- Não releia documentos já disponíveis no contexto, salvo quando tiverem sido modificados.
- Não realize auditorias gerais para resolver problemas locais.

Fontes de referência:

- Requisitos explicitamente aprovados: comportamento desejado.
- Código-fonte: comportamento atualmente implementado.
- EGM.md: arquitetura e contratos.
- module/constants.mjs e schemas: parâmetros e IDs canônicos.
- docs/: especificações mecânicas.
- system.json: versão e compatibilidade.
- CHANGELOG.md: histórico.
- Design Lab e Design System: referências visuais aprovadas.

Reporte divergências relevantes. Não interrompa a implementação por inconsistências documentais que não afetem a tarefa.

Documentos históricos não prevalecem sobre decisões vigentes.

### Navegação eficiente de código — Graphify

- Utilize Graphify quando a tarefa exigir investigação de símbolos, consumidores ou dependências entre arquivos.
- Dispense Graphify quando o local da alteração já for conhecido ou uma busca direta for suficiente.
- Prefira consultas pontuais e resultados compactos, com orçamento inicial reduzido.
- Não carregue integralmente o grafo ou seus relatórios.
- Confirme no código-fonte as informações relevantes antes de implementar.
- Utilize exclusivamente indexação e atualização local, sem LLM.
- Atualize incrementalmente o grafo após alterações relevantes no código indexado, evitando atualizações redundantes.
- O Graphify auxilia a navegação, mas não substitui os contratos EGM, as especificações, o código-fonte ou os testes.
- Não execute Graphify apenas por estar disponível.

## 3. Fluxo adaptativo de implementação

Classifique internamente a tarefa pelo risco e impacto real.

### Tier 1 — Simples

Correções localizadas, textos, CSS, alinhamentos, tooltips e interações simples.

- Implementação direta.
- Validação funcional ou visual localizada.
- Sem EGM formal ou subagentes.

### Tier 2 — Intermediária

Novas funcionalidades localizadas, modificadores, campos adicionais, pequenas mudanças mecânicas ou integração entre componentes.

- Planejamento interno breve.
- Implementação direta.
- Testes direcionados aos comportamentos afetados.
- Revisão EGM somente quando houver risco ou ambiguidade relevante.

### Tier 3 — Estrutural

Novos subsistemas, refatorações abrangentes, migrações de alto risco, mudanças de arquitetura ou alterações complexas de segurança e concorrência.

- Elaborar especificação técnica.
- Utilizar revisão EGM proporcional ao risco.
- Implementar incrementalmente.
- Executar testes de regressão pertinentes.
- Solicitar aprovação humana para decisões estruturais ou mecânicas ainda não autorizadas.

Uma alteração aditiva de schema ou fórmula localizada não constitui automaticamente uma tarefa estrutural.

Não solicite nova aprovação para requisitos já explicitamente autorizados.

Não interrompa tarefas por decisões técnicas pequenas, reversíveis e compatíveis com os requisitos.

## 4. Foundry VTT

- Respeite estritamente as APIs do Foundry VTT v14.
- Utilize a arquitetura nativa existente: TypeDataModel, ApplicationV2, ActorSheetV2, ItemSheetV2, Handlebars e DOM nativo.
- Não utilize APIs legadas ou removidas.
- Preserve a estrutura de documentos, IDs canônicos e integrações existentes.
- Utilize os serviços existentes de rolagem, chat, cálculos e modificadores.
- Persista dados exclusivamente pelos mecanismos oficiais de atualização de documentos, campos e flags.
- Calcule dados derivados sem mutar a fonte persistente.
- Consulte os contratos técnicos específicos quando necessário.

## 5. Segurança e integridade

Requisitos obrigatórios, independentemente da classificação da tarefa:

- Autorização fail-closed.
- Validar remetentes de CONFIG.queries através do mecanismo existente authorizeQuerySender.
- Nunca confiar exclusivamente na identidade declarada pelo payload.
- Preservar permissões GM-only, privacidade de NPCs e escolhas secretas de Duelos.
- Impedir aplicações duplicadas, condições de corrida e inconsistências de estado.
- Preservar tokens sintéticos e documentos não vinculados.
- Utilizar migrações idempotentes e não destrutivas.
- Preservar dados existentes de personagens, itens e mundos.
- Não utilizar eval(), Function() ou Math.random() em module/.
- Respeitar a whitelist declarativa de efeitos de Manifestações.
- Não duplicar pipelines mecânicos.
- Não expor, registrar ou versionar credenciais, tokens ou segredos.
- Não realizar operações destrutivas em mundos ativos ou dados de produção sem autorização explícita.

Nunca sacrificar segurança ou integridade dos dados para economizar tokens.

## 6. Interface

- Preserve a identidade visual MI13/C.O.P.S. e o Design System vigente.
- Mantenha a estrutura de cinco abas principais da ficha de personagem (`bio`, `stats`, `gifts`, `inventory`, `protections`).
- Preserve as restrições de visibilidade LIMITED.
- Utilize CSS restrito às aplicações do Echoes.
- Priorize densidade de informação, legibilidade e estabilidade de layout.
- Preserve localização pt-BR e acessibilidade dos controles.
- Não introduza botões inertes ou remova funcionalidades existentes.
- Utilize Unslop para tarefas relevantes de design, não para pequenos ajustes de CSS.
- Quando existir um Design Lab aprovado, reproduza-o sem reinterpretar as decisões visuais.

## 7. Política de testes e execução determinística

Execute validações proporcionais ao risco.

### Alterações visuais ou textuais

- Validação visual ou funcional básica.
- Não criar testes automatizados para detalhes triviais de apresentação.
- Não executar Playwright por padrão.

### Alterações funcionais localizadas

- Executar os testes diretamente relacionados.
- Adicionar regressão quando houver comportamento relevante que possa voltar a falhar.

### Alterações mecânicas, persistência ou multiplayer

- Testar os comportamentos afetados e seus casos-limite relevantes.
- Executar a suíte unitária existente ao final quando houver impacto compartilhado.

### Alterações estruturais

- Executar os testes de regressão e integração necessários.
- Utilizar Playwright quando a interação real no Foundry for relevante.
- Respeitar as proteções de FOUNDRY_WORLD.

### Análises matemáticas e balanceamento

- Reutilizar os laboratórios matemáticos e scripts existentes.
- Consultar os parâmetros canônicos e regras efetivamente implementadas.
- Preferir enumeração combinatória exata quando computacionalmente viável.
- Utilizar simulações reproduzíveis e sementes determinísticas quando a enumeração exata não for adequada.
- Distinguir resultados exatos, estimativas e hipóteses.
- Não apresentar cálculos ou simulações como executados sem execução real.
- Não alterar automaticamente o balanceamento com base nos resultados sem autorização.

### Regras de eficiência

- Reutilizar scripts e configurações de testes existentes.
- Utilizar reporters compactos.
- Inspecionar detalhadamente apenas falhas e resultados anormais.
- Não executar a suíte completa repetidamente durante a implementação.
- Não criar testes duplicados ou excessivamente acoplados à implementação.
- Não modificar ou enfraquecer testes apenas para obter aprovação.
- Não gerar relatórios extensos de cobertura sem necessidade.
- Não repetir comandos que falharam sem investigar ou alterar a causa.
- Não repetir operações pagas ou que consumam recursos externos relevantes sem autorização, quando esta não estiver contemplada no escopo.

Reportar PASS, FAIL ou PENDENTE com base em execução real.

## 8. Melhoria contínua — Self-Annealing

Transforme falhas relevantes e problemas recorrentes em melhorias reutilizáveis.

Ao encontrar uma falha:

1. Investigue a causa, utilizando mensagens de erro, stack traces e evidências pertinentes.
2. Identifique se o problema está no código, na ferramenta, no ambiente, nos testes ou nas instruções.
3. Implemente a menor correção confiável dentro do escopo autorizado.
4. Valide a correção com testes proporcionais.
5. Adicione ou atualize cobertura de regressão quando justificado.
6. Registre o aprendizado reutilizável na fonte canônica apropriada, quando autorizado.

### Destino do conhecimento

- Invariantes arquiteturais e comportamento de subsistemas: contrato EGM pertinente.
- Restrições universais e permanentes: AGENTS.md.
- Procedimentos especializados e recorrentes: Skill ou Workflow existente.
- Operações determinísticas: scripts, serviços e utilitários existentes.
- Comportamentos verificáveis: testes de regressão.
- Regras mecânicas aprovadas: especificações e parâmetros canônicos.
- Descobertas temporárias: relatório da tarefa.

### Restrições

- Não transforme todo erro incidental em uma instrução permanente.
- Registre somente aprendizados acionáveis, reutilizáveis e capazes de prevenir recorrências.
- Prefira melhorar recursos existentes em vez de criar novos documentos, scripts, Skills ou abstrações.
- Não duplique conhecimento entre AGENTS.md, EGM, Skills, Workflows e código.
- Não crie ciclos de revisão ou melhoria contínua sem benefício concreto.
- Atualizações documentais diretamente decorrentes de alterações autorizadas fazem parte da tarefa.
- Não modifique autonomamente regras mecânicas aprovadas, políticas de segurança, decisões arquiteturais ou instruções permanentes dos agentes.
- Quando uma melhoria permanente ultrapassar o escopo autorizado, proponha-a no relatório final em vez de implementá-la.
- Não utilize falhas como justificativa para refatorações abrangentes ou trabalho não solicitado.

O objetivo é evitar a repetição de erros, não aumentar continuamente o volume de instruções.

## 9. Documentação

- Atualizar apenas os contratos EGM.md cujo conteúdo tenha sido efetivamente alterado.
- Atualizar especificações quando regras aprovadas mudarem.
- Não executar EGM-bootstrap completo para alterações locais.
- Não duplicar informações disponíveis em fontes canônicas.
- Não atualizar documentação apenas por formalidade.
- Manter o changelog conforme o fluxo de versionamento existente.
- Manter o AGENTS.md como fonte canônica das instruções gerais do projeto.
- Quando existirem instruções equivalentes em CLAUDE.md, GEMINI.md ou outros arquivos de entrada, preferir referências à fonte canônica em vez de manter cópias independentes, desde que o ambiente suporte seu carregamento.
- Não modificar instruções permanentes sem autorização.

## 10. Ferramentas auxiliares

- Graphify: localização de código, símbolos, consumidores e dependências (uso seletivo, somente análise estática local).
- Ponytail: princípios de implementação e revisão proporcional.
- EGM: especificação e revisão quando a complexidade justificar.
- Unslop: mudanças relevantes de design e UX.
- Agent Reach: pesquisa externa quando necessária e disponível.
- Math Lab: cálculos de probabilidade, simulações reproduzíveis e análises de balanceamento.
- Skills e Workflows: procedimentos especializados e reutilizáveis.
- Skill Creator: criação e aprimoramento de Skills quando houver necessidade concreta e autorização.
- Swarm: somente mediante solicitação explícita.

Antes de criar novas ferramentas ou procedimentos:

- Verifique se existe uma implementação equivalente.
- Reutilize ou adapte recursos existentes quando adequado.
- Considere recorrência, complexidade, risco e custo de manutenção.
- Mantenha a ferramenta tão simples quanto possível.
- Valide seu funcionamento antes de incorporá-la ao fluxo habitual.

Não acione ferramentas, subagentes ou ciclos de revisão apenas porque estão instalados.

## 11. Política Git e integridade

Esta política se aplica ao Codex, ao Neon e ao Claude.

- Inspecione `git status` antes de modificar arquivos.
- Trabalhe exclusivamente na branch de desenvolvimento autorizada.
- Preserve alterações preexistentes, inclusive as ainda não commitadas. Não reverta trabalho do usuário ou de outros agentes.
- Não modifique o mundo ativo do Foundry.
- Em caso de regressão, investigue a causa antes de reverter alterações próprias.
- Faça commits somente quando autorizados pela solicitação. Mantenha-os pequenos, coerentes e vinculados a entregas verificáveis.
- Utilize Conventional Commits.
- Atualize o `CHANGELOG.md` e os contratos `EGM.md` afetados no mesmo commit da entrega.
- Adicione ao stage somente os arquivos e trechos pertencentes à entrega.
- Execute os testes pertinentes e `git diff --check` antes de cada commit. Confira também o conteúdo do stage com `git diff --cached --check`.
- Não execute push, merge, rebase, amend, force push, reset destrutivo, clean ou publicação sem autorização explícita.
- Não crie tags ou releases sem autorização explícita.
- Não publique alterações com falhas de regressão conhecidas.
- Não inclua no Git credenciais, dados de usuários, logs sensíveis, arquivos locais indevidos, arquivos temporários, caches ou artefatos regeneráveis que não constituam entregáveis do projeto.
- Preserve as exclusões existentes no `.gitignore`.

### Versionamento

- Respeitar o fluxo Git e o padrão SemVer do projeto.
- PATCH: correções compatíveis.
- MINOR: novas funcionalidades compatíveis.
- MAJOR: mudanças incompatíveis, mediante aprovação explícita.
- Incrementar a versão uma única vez por conjunto autorizado de alterações.
- Atualizar os arquivos de versionamento pertinentes.

## 12. Comunicação e eficiência

- Seja direto e conciso.
- Não produza planos extensos para tarefas simples.
- Não repita os requisitos recebidos.
- Não descreva cada operação trivial.
- Evite investigações, auditorias e ciclos de revisão desnecessários.
- Não realize trabalho fora do escopo.
- Quando houver um bloqueio real, explique-o objetivamente.
- Priorize a conclusão da tarefa em vez da produção de documentação intermediária.
- Não alegue ter executado ferramentas, testes, inspeções ou validações que não foram efetivamente realizados.
- Diferencie resultados confirmados, inferências e verificações pendentes.

Ao concluir, informe somente:

1. Alterações realizadas.
2. Validação e resultados dos testes pertinentes.
3. Limitações ou decisões relevantes, se houver.
4. Aprendizados reutilizáveis ou melhorias propostas, quando relevantes.
5. Versão e commit, quando aplicável.

A eficiência nunca justifica comprometer a correção, segurança ou integridade do sistema.
