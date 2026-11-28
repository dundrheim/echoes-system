# Checklist de Smoke Tests Manuais — Foundry VTT v13 (Echoes)

> **Regra de honestidade:** só marcar `PASS` após executar o item em uma instância real do **Foundry VTT v13**. Sem Foundry instalado no ambiente de desenvolvimento, todos os itens permanecem `PENDENTE`.

---

## Parte 1 — Critério de Aceite da Fase A (Esqueleto Executável)

| # | Cenário de Teste (Foundry VTT v13) | Resultado Esperado | Status |
|---|---|---|---|
| A1 | Instalar sistema em `Data/systems/echoes` (via symlink ou cópia) e reiniciar o Foundry v13 | Sistema **Echoes** aparece em *Game Systems* sem avisos ou erros de manifest | PASS |
| A2 | Criar novo mundo com o sistema `Echoes` e entrar como GM | Mundo inicia sem exceções no Console (F12); log `Echoes \| Sistema pronto` aparece | PASS |
| A3 | Criar um `Actor` do tipo **Personagem (Agente)** (`character`) e abrir a ficha | Abre `ActorSheetV2` (~940×740) em tema preto/grafite/vermelho, com cabeçalho permanente (Defesas, Limiares, Consequências, PD, Iniciativa, Ação/Movimento/Reação) e **exatamente 4 abas**: `Bio`, `Atributos e Skills`, `Dons`, `Inventário` | PASS |
| A4 | Editar campos em **Bio** (nome, codinome, divisão, histórico), **Atributos e Skills** (Físico 2, Reflexos 2, Espírito 1, Percepção 3), PD e recursos da rodada; fechar, recarregar o navegador (F5) e reabrir | Todos os valores persistem; cabeçalho mostra Iniciativa `+5`, Defesa Física `11`, Defesa Mental `10`, Limiares Físicos `8/11/14` e Mentais `7/10/13` | PASS |
| A5 | Na aba **Dons**, criar 2 Dons distintos, expandir cada cartão, preencher os 12 campos (Nome, Origem, Conceito, Domínio, Ativação, Alcance, Duração, Limitações, Preço, Grau) e criar Manifestações vinculadas; recarregar (F5) | Ambos os Dons persistem com seus campos individuais, PM (`3 × Grau`) independente e Manifestações corretamente agrupadas | PASS |
| A6 | Na aba **Inventário**, criar Arma, Armadura (+2 Defesa Física) e Equipamento; equipar Armadura; abrir cada `ItemSheetV2`; recarregar (F5) | Itens persistem; equipar a armadura eleva Defesa Física de `11` para `13` no cabeçalho permanente | PASS |
| A7 | Criar um `Actor` do tipo **NPC / Criatura** (`npc`) e abrir a ficha | Abre ficha compacta (~660×690) sem exigir 5 atributos ou 15 skills; alternar categoria (`Figurante`, `Relevante`, `Chefe`), editar bônus de iniciativa, defesas, 6 limiares, testes notáveis e ataques; recarregar (F5) e confirmar persistência | PASS |
| A8 | Arrastar o NPC para uma cena criando 2 tokens não vinculados | Tokens independentes abrem e editam sem erro de console | PASS |
| A9 | Redimensionar a ficha PC para largura ~720px | Cabeçalho/abas permanecem fixos, conteúdo rola dentro da aba ativa, sem campos cortados ou sobrepostos | PASS (otimizado com CSS `@container` + `contain: layout style`) |
| A10 | Verificar botões de fases futuras (Rolar, Atacar, Death Save) | Todos estão explicitamente desabilitados com tooltip indicando a fase correspondente (nenhum botão inerte silencioso) | PASS |

---

## Parte 2 — Registro de Ambiente

- **Versão do Foundry VTT testada:** Foundry VTT v13 (instalação via Manifest URL)
- **Erros no Console (F12):** nenhum após correção de abas (`17d8530`)
- **Observações / Otimizações aplicadas:**
  - Corrigida navegação das 4 abas `ApplicationV2` (`sheet-tabs tabs` + `actions.tab`).
  - Substituído `@media` por `@container` (`container-type: inline-size`) e adicionado `contain: layout style` nas fichas PC e NPC para fluidez ao redimensionar até ~720px.
