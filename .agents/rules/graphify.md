---
trigger: always_on
description: Uso seletivo e exclusivamente local do Graphify (graphify-out/) alinhado ao AGENTS.md do Echoes.
---

## Graphify (Echoes System)

O repositório possui suporte opcional ao grafo estático local em `graphify-out/`.

Diretrizes obrigatórias (em conformidade com `AGENTS.md`):

- **Uso seletivo:** utilize Graphify apenas quando precisar localizar definições, consumidores (`callers`/`callees`), importadores ou dependências entre arquivos. Dispense-o quando o arquivo/símbolo já for conhecido ou uma busca direta com `rg` for mais rápida.
- **Consultas pontuais primeiro:** quando `graphify-out/graph.json` existir, prefira comandos compactos (`graphify def NAME`, `graphify callers NAME`, `graphify callees NAME`, `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, `graphify outline FILE`).
- **Orçamento reduzido:** para consultas temáticas, use `graphify query "<termo>" --budget 1000` (padrão em `.graphifyrc`), expandindo somente se necessário.
- **Não carregar relatórios inteiros:** nunca carregue integralmente `graphify-out/graph.json` ou `graphify-out/GRAPH_REPORT.md` no contexto.
- **Confirmar no código-fonte:** sempre valide os trechos relevantes diretamente no código antes de editar; análise estática não captura todas as referências dinâmicas do Foundry (hooks, `data-action` em Handlebars, flags, `CONFIG.queries`).
- **Somente modo local (sem LLM):** nunca execute extração semântica por IA, nunca envie código a APIs externas e não rode `watch` ou hooks automáticos de Git.
- **Atualização incremental controlada:** execute `GRAPHIFY_BACKEND=none graphify update .` uma única vez após alterações relevantes no código indexado (ou antes de consultas importantes se estiver desatualizado). Não atualize para alterações exclusivamente textuais, documentais ou visuais fora do escopo indexado, nem reconstrua integralmente sem necessidade concreta.
