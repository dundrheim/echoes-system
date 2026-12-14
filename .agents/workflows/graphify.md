---
name: graphify
description: Indexação, atualização incremental e consultas estáticas locais (sem LLM) do grafo do Echoes.
---

# Workflow: graphify (somente modo local)

No Echoes System, o Graphify opera **exclusivamente em análise estática local (AST)**, sem LLM, sem APIs externas e sem extração semântica de documentação.

- **Geração inicial / reconstrução explícita:**
  `GRAPHIFY_BACKEND=none graphify extract . --code-only`
- **Atualização incremental após alterações relevantes em código indexado:**
  `GRAPHIFY_BACKEND=none graphify update .`
- **Consultas pontuais recomendadas:**
  `graphify def <Simbolo>`, `graphify callers <Simbolo>`, `graphify callees <Simbolo>`, `graphify importers <Arquivo>`, `graphify query "<consulta>" --budget 1000`

Nunca execute extração semântica de documentos/imagens por LLM nem carregue `graphify-out/graph.json` ou `graphify-out/GRAPH_REPORT.md` integralmente no contexto.
