# Echoes Design Lab (`v2.0.1` · Fase 2)

Ambiente isolado de prototipagem visual em HTML, CSS e JavaScript nativos (zero frameworks e zero dependências) cobrindo **todas as 7 interfaces do Echoes System** na direção artística aprovada (**Tactical Intelligence · Radar no Topo · Densidade Padrão**).

## Como Abrir

1. **Abertura direta no navegador (sem servidor):**
   Abra `design-lab/index.html` diretamente no Chrome, Firefox ou Edge (`file://` suportado nativamente).
2. **Via servidor HTTP local (opcional):**
   ```bash
   python3 -m http.server 8765 --directory design-lab
   ```
   Acesse `http://localhost:8765`.

## Superfícies Prototipadas (Fase 2)

Use a barra de superfícies no topo do Design Lab para alternar entre todas as telas:

1. **Ficha PC (`ACTOR-PC`):** Cabeçalho tático + todas as **4 abas completas** (`Bio` com simulador `LIMITED`, `Atributos e Skills` com Radar no Topo e preservação de scroll ao editar valores, `Dons` com 7 campos/PM/Manifestações irmãs e `Inventário` com hierarquia focada em `Atacar`).
2. **Ficha NPC (`ACTOR-NPC`):** Layout compacto sem 5 atributos/15 skills, LR + `2×LR` de alto contraste, PV/Guarda, Ataques, Testes Notáveis (`bonusChecks`) e simulador `LIMITED`.
3. **Manifestação (`ITEM-MAN`):** Editor de efeitos (badges integrados à paleta), 6 Dimensões independentes e Calculadora de PM Sugerido com aplicação direta.
4. **Chat & Combate (`CHAT-LOG`):** Coluna lateral estreita realista (`~280px`) com cards de Ataque & Dano (Split Button + Engrenagem), Teste 2d6 com Crítico e Death Save 1d20 in-place.
5. **Arena de Duelos (`DUEL-10M`):** Troca Ativa (10 Momentum com marcos `3/+1` e `5/+2`, Tensão `0/6`, escolhas secretas Jokenpô + Aposta, barra GM sem risco de clique acidental em Novo Duelo) e Tela de Setup.
6. **Painel Tático (`TAC-OPS`):** Combatentes com turno ativo, Flanco `+2`, economia A/M/R, Engajamentos explícitos, Ataque de Oportunidade e Faixas Abstratas.
7. **Diálogos Auxiliares (`DIALOG-V2`):** *Ataque Contextual* (separando Risco Tático `Ataque Inconsequente`), *Rolagem 2d6* (prévia unificada) e *Seletor de 33 Efeitos* com busca e filtros ao vivo.

## Controles Adicionais

- **Comparar (Atual vs Tactical):** coloca o baseline `v2.0.1` e a proposta **Tactical Intelligence** lado a lado em qualquer uma das 7 superfícies.
- **Inspetor de Componentes:** ative para destacar e copiar o ID `CMP-*` de qualquer bloco ao solicitar ajustes antes da implementação em produção.
- **Isolamento:** nenhum arquivo de produção (`module/`, `templates/`, `styles/`, `lang/`, `system.json`, `package.json`) ou mundo Foundry foi alterado.
