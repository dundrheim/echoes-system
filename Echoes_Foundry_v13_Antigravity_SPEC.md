# ECHOES — ESPECIFICAÇÃO DE IMPLEMENTAÇÃO PARA FOUNDRY VTT v13

**Projeto:** Echoes / MI13 | C.O.P.S.  
**Artefato:** especificação técnica + contrato funcional + roteiro de trabalho para Google Antigravity  
**Versão do documento:** 1.0 (escopo do protótipo Alpha)  
**Alvo obrigatório:** **Foundry Virtual Tabletop v13**, não v12 e não v14.  
**Idioma da interface:** português do Brasil.  
**Identificador do sistema:** `echoes`  
**Tema:** preto, grafite, vermelho-sangue; estética de relatório/classificação de agência sobrenatural.

> **INSTRUÇÃO FUNDAMENTAL PARA O AGENTE DE CÓDIGO:** Construir um **Game System nativo**, instalável na tela de configuração de mundos do Foundry, e **não** um módulo para D&D/Fate, uma macro ou uma interface simulada. Todos os botões devem funcionar, todos os documentos devem persistir após recarregar, e a implementação deve obedecer à API v13 verificada na documentação oficial. Entregar código executável em repositório, instruções de instalação, testes e descrição honesta de eventuais limitações.

---

## 0. Contrato de entrega e de qualidade

### Resultados esperados

1. O Foundry v13 reconhece `echoes` como sistema e permite criar mundo com ele.
2. É possível criar, abrir, editar, duplicar, importar e salvar `Actor` do tipo **character** (jogador) e **npc** (ficha simplificada).
3. A ficha de jogador tem **EXATAMENTE quatro abas principais**, nesta ordem e com estes nomes: **Bio | Atributos e Skills | Dons | Inventário**. Nenhuma quinta aba principal. Elementos persistentes de combate (defesas, consequências, PD, iniciativa) ficam no cabeçalho ou em painéis dentro dessas abas.
4. A ficha de NPC é compacta e não exige cadastrar cinco atributos e quinze Skills: usa bônus prontos, dois tipos de Defesa, seis limiares, ataques e habilidades.
5. Rolagens são executadas com dados reais do Foundry (`Roll`), geram cards no chat, usam alvos/tokens quando disponíveis e preservam modo de rolagem.
6. Ataques podem ser resolvidos até aplicar consequências no alvo, com confirmação/autorização adequada, **sem HP e sem Stress**.
7. Armas, armaduras, equipamentos, Dons e Manifestações podem ser criados/editados/removidos e arrastados entre fichas/Compêndios.
8. Existem **múltiplos Dons por personagem**, cada um com todos os campos descritivos, Grau, PM e Manifestações próprias.
9. Há uma **janela dedicada de Duelos** com escolhas secretas, posturas, apostas, Momentum, Tensão, Prioridade, Trocas e conclusão; não expor escolhas antes da revelação.
10. Iniciativa no Combat Tracker, economia de ações, reações, ataques de oportunidade, flanqueamento e distâncias abstratas têm interface funcional (automação integral apenas onde as regras permitem determinar objetivamente).
11. Painel/contador de Determinação e Death Saves com botões funcionais.
12. Projeto contém testes de regras isoladas e checklists de smoke test no Foundry. Não declarar “testado em Foundry” sem executar esse teste em uma instância real.

### Estratégia de execução

- Construir por **fases incrementais**, cada fase inicializa e funciona sem a próxima.
- Não implementar recursos fictícios apenas na aparência: botão sem função é bug.
- Não substituir regras do usuário por alternativas sem registrar explicitamente a diferença.
- Valores considerados ainda experimentais devem ficar em **constantes/configuração centralizada**, com os padrões listados neste documento.
- Preferir módulos `.mjs`, CSS nativo, Handlebars, `TypeDataModel`, `ActorSheetV2` / `ItemSheetV2` e `ApplicationV2`, sem dependência obrigatória de bibliotecas externas.
- **Não** criar implementação a partir de código antigo baseado em `ActorSheet` V1, `FormApplication`, `data.data`, `template.json` legado ou exemplos v14.

---

## 1. APIs-alvo e estrutura física do projeto

### Fontes oficiais que DEVEM ser conferidas antes de codificar

- https://foundryvtt.com/article/system-development/
- https://foundryvtt.com/article/system-data-models/
- https://foundryvtt.com/api/v13/
- https://foundryvtt.com/api/v13/classes/foundry.applications.sheets.ActorSheetV2.html
- https://foundryvtt.com/api/v13/classes/foundry.applications.sheets.ItemSheetV2.html
- https://foundryvtt.com/api/v13/classes/foundry.applications.api.ApplicationV2.html
- https://foundryvtt.com/api/v13/classes/foundry.applications.apps.DocumentSheetConfig.html
- https://foundryvtt.com/api/v13/classes/foundry.dice.Roll.html

### Padrões confirmados de v13

- `system.json` na raiz do diretório de sistema, com `documentTypes` para Actor/Item e `esmodules`.
- Modelos tipados: `foundry.abstract.TypeDataModel` + `foundry.data.fields`; registrar por `CONFIG.Actor.dataModels` e `CONFIG.Item.dataModels` no hook `init`.
- Documentos próprios: `CONFIG.Actor.documentClass` e `CONFIG.Item.documentClass` se necessário.
- Fichas: `foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2)` e equivalente ItemSheetV2.
- Janelas auxiliares: `HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2)`.
- Registrar fichas pela API de `foundry.applications.apps.DocumentSheetConfig.registerSheet` **consultando assinatura exata na versão instalada**.
- Registrar namespace de sockets com `"socket": true` no manifest se a implementação de duelos usar `game.socket`.
- Operações em itens possuídos pelo ator: `actor.createEmbeddedDocuments('Item', ...)`, `actor.updateEmbeddedDocuments('Item', ...)`, `actor.deleteEmbeddedDocuments('Item', ...)`.
- **Persistência:** `actor.update({ 'system.campo': novoValor })` / `item.update` / flags, **não** mutar arbitrariamente `actor.system` e esperar que salve.
- Calcular campos derivados sem sobrescrever valores fonte. Atualização de tokens vinculados e sintéticos deve ser considerada.

### Árvore de projeto proposta

```text
echoes/
├── system.json
├── package.json                       # scripts de lint/test/build opcional
├── README.md
├── CHANGELOG.md
├── AGENTS.md                           # instruções de trabalho para o Antigravity
├── lang/
│   └── pt-BR.json
├── assets/
│   ├── icons/                          # SVG próprios/licenciados
│   └── placeholder-portrait.svg
├── styles/
│   ├── variables.css
│   ├── base.css
│   ├── actor-character.css
│   ├── actor-npc.css
│   ├── items.css
│   ├── chat.css
│   └── duel.css
├── templates/
│   ├── actor/
│   │   ├── character.hbs
│   │   ├── npc.hbs
│   │   └── parts/
│   │       ├── character-header.hbs
│   │       ├── character-bio.hbs
│   │       ├── character-stats.hbs
│   │       ├── character-gifts.hbs
│   │       ├── character-inventory.hbs
│   │       ├── consequences.hbs
│   │       └── determination.hbs
│   ├── item/
│   │   ├── weapon.hbs
│   │   ├── armor.hbs
│   │   ├── gear.hbs
│   │   ├── gift.hbs
│   │   └── manifestation.hbs
│   ├── dialogs/
│   │   ├── attack.hbs
│   │   ├── apply-consequence.hbs
│   │   ├── choose-range.hbs
│   │   └── recovery.hbs
│   ├── duel/
│   │   └── duel-arena.hbs
│   └── chat/
│       ├── roll-card.hbs
│       ├── attack-card.hbs
│       ├── damage-card.hbs
│       └── duel-card.hbs
├── module/
│   ├── main.mjs
│   ├── config.mjs
│   ├── constants.mjs
│   ├── data/
│   │   ├── actor-character.mjs
│   │   ├── actor-npc.mjs
│   │   ├── item-weapon.mjs
│   │   ├── item-armor.mjs
│   │   ├── item-gear.mjs
│   │   ├── item-gift.mjs
│   │   └── item-manifestation.mjs
│   ├── documents/
│   │   ├── echoes-actor.mjs
│   │   └── echoes-item.mjs
│   ├── sheets/
│   │   ├── character-sheet.mjs
│   │   ├── npc-sheet.mjs
│   │   └── item-sheet.mjs
│   ├── services/
│   │   ├── calculations.mjs
│   │   ├── rolls.mjs
│   │   ├── combat.mjs
│   │   ├── initiative.mjs
│   │   ├── wounds.mjs
│   │   ├── determination.mjs
│   │   ├── gifts.mjs
│   │   ├── modifiers.mjs
│   │   ├── ranges.mjs
│   │   ├── engagement.mjs
│   │   ├── duel-engine.mjs
│   │   ├── duel-session.mjs
│   │   ├── duel-network.mjs
│   │   └── migration.mjs
│   └── ui/
│       ├── duel-application.mjs
│       └── dialogs.mjs
└── tests/
    ├── calculations.test.mjs
    ├── wounds.test.mjs
    ├── determination.test.mjs
    ├── attacks.test.mjs
    ├── gifts.test.mjs
    ├── duels.test.mjs
    └── MANUAL-SMOKE-TESTS.md
```

Os nomes são referência concreta; ajustar somente se houver benefício técnico real, mantendo responsabilidades separadas. A fonte única de regras deve ficar nos **services puros**, não nos templates.

---

## 2. Manifest mínimo esperado

O agente deverá criar um `system.json` funcional para v13 e validá-lo contra o schema/documentação da versão instalada. Ponto de partida:

```json
{
  "id": "echoes",
  "title": "Echoes",
  "description": "Sistema original de investigação e ação sobrenatural MI13/C.O.P.S.",
  "version": "0.1.0",
  "compatibility": { "minimum": "13", "verified": "13" },
  "authors": [{ "name": "Equipe Echoes" }],
  "esmodules": ["module/main.mjs"],
  "styles": [
    "styles/variables.css", "styles/base.css",
    "styles/actor-character.css", "styles/actor-npc.css",
    "styles/items.css", "styles/chat.css", "styles/duel.css"
  ],
  "languages": [{ "lang": "pt-BR", "name": "Português (Brasil)", "path": "lang/pt-BR.json" }],
  "documentTypes": {
    "Actor": { "character": {}, "npc": {} },
    "Item": {
      "weapon": {}, "armor": {}, "gear": {},
      "gift": {}, "manifestation": {}
    }
  },
  "socket": true,
  "initiative": "2d6 + @initiativeBonus"
}
```

**Atenção:** `verified` deve refletir a geração 13 realmente testada; não escrever build exata nunca testada. A fórmula de iniciativa deve receber `initiativeBonus` do `getRollData()` dos dois tipos de Actor; verificar integração com o tracker v13. Omitir Token HP bars padrão: não há vida/Stress. Registrar a Determinação como recurso rastreável, se tecnicamente desejável e compatível com token HUD.

Não inserir URLs fictícias de GitHub (`manifest`, `download`, `url`) antes de existir uma publicação real.

---

## 3. IDs canônicos — JAMAIS dependam de tradução

Guardar internamente estes IDs; textos PT-BR ficam apenas na camada de apresentação.

### Atributos, de 0 a 3

| ID | Label |
|---|---|
| `physical` | Físico |
| `reflexes` | Reflexos |
| `intellect` | Intelecto |
| `presence` | Presença |
| `spirit` | Espírito |

### Skills, de 0 a 5

| ID | Label |
|---|---|
| `athletics` | Atletismo |
| `unarmed` | Combate Desarmado |
| `melee` | Armas Brancas |
| `ranged` | Pontaria |
| `stealth` | Furtividade |
| `perception` | Percepção |
| `investigation` | Investigação |
| `technology` | Tecnologia |
| `medicine` | Medicina |
| `knowledge` | Conhecimento |
| `influence` | Influência |
| `deception` | Subterfúgio |
| `channeling` | Canalização |
| `survival` | Sobrevivência |
| `piloting` | Pilotagem |

### Tipos de dano e faixas

- `damageType`: `physical | mental`.
- Consequências: `light | moderate | severe`.
- Distâncias: `immediate | short | medium | long | veryLong`.
- Posturas de duelo: `aggressive | defensive | technical`.
- Apostas de duelo: `0 | 1 | 2`.
- Categorias NPC: `extra | relevant | boss`.
- Resistência do Figurante: `light | moderate | severe`.

Os valores numéricos devem ser validados por schema + validação no service para impedir manipulações inválidas de dados.

---

## 4. Modelo de dados dos atores

### 4.1 `Actor.type = character`

**Modelo conceitual de campos em `actor.system`:**

```json
{
  "bio": {
    "alias": "", "age": "", "origin": "", "rank": "",
    "division": "", "affiliation": "MI13", "occupation": "",
    "appearance": "", "personality": "", "history": "",
    "notes": "", "portraitNotes": ""
  },
  "attributes": { "physical": 0, "reflexes": 0, "intellect": 0, "presence": 0, "spirit": 0 },
  "skills": {
    "athletics": 0, "unarmed": 0, "melee": 0, "ranged": 0,
    "stealth": 0, "perception": 0, "investigation": 0,
    "technology": 0, "medicine": 0, "knowledge": 0,
    "influence": 0, "deception": 0, "channeling": 0,
    "survival": 0, "piloting": 0
  },
  "determination": { "value": 3, "max": 3 },
  "wounds": {
    "light": null, "moderate": null, "severe": null
  },
  "downed": { "active": false, "lethal": false },
  "deathSaves": { "successes": 0, "failures": 0, "stabilized": false, "dead": false },
  "combatResources": { "reactionUsed": false, "mainActionUsed": false, "movementUsed": false },
  "characterCreation": { "attributeBudget": 7, "skillBudget": 18, "creationMode": false },
  "overrides": {
    "physicalDefense": null, "mentalDefense": null,
    "physicalThresholds": null, "mentalThresholds": null
  }
}
```

**Nota sobre o modelo:** `null` em campos opcionais precisa de schema compatível. Se uma `SchemaField` com valor null não for conveniente, usar `occupied: false` + campos tipados fixos, ou tipos opcionais adequados. O exemplo descreve a estrutura lógica; a implementação v13 deve declarar cada campo com `foundry.data.fields` corretamente. Evitar `ObjectField` indiscriminado para tudo.

**Wound payload (quando slot ocupado):**

```json
{
  "occupied": true,
  "kind": "physical",
  "label": "Fratura exposta no braço",
  "description": "Dificulta usar o braço esquerdo",
  "source": "Garras do Predador",
  "appliesTo": ["melee", "unarmed"],
  "createdAt": "registro-opcional",
  "notes": ""
}
```

A gravidade NÃO é campo livre do payload: deriva da **chave do slot** (`light`, `moderate`, `severe`) para não divergir. Uma consequência mental ocupa o **mesmo slot** que seria usado por consequência física.

### 4.2 Campos derivados NÃO devem ser persistidos como fonte de verdade

```text
initiativeBonus = reflexes + perception (personagem)
physicalDefenseBase = 9 + reflexes
mentalDefenseBase = 9 + spirit
physicalThresholds = { light: 6+physical, moderate: 9+physical, severe: 12+physical }
mentalThresholds   = { light: 6+spirit,   moderate: 9+spirit,   severe: 12+spirit }
physicalDefenseFinal = base + armadura aplicável + manifestação aplicável + modificadores contextuais
mentalDefenseFinal = base + proteção aplicável + manifestação aplicável + modificadores contextuais
spentAttributePoints = soma dos 5 atributos
spentSkillPoints = soma das 15 Skills
```

Os `overrides` permitem criaturas, poderes e mudanças arbitradas pelo Mestre; se forem preenchidos, substituir valores-base correspondentes **sem alterar Atributos**. A implementação deverá ter função explícita de prioridade e inspeção dos modificadores, mostrando tooltip “base + item + poder + condição”.

### 4.3 `Actor.type = npc`

Não obrigar NPC a possuir a lista detalhada de 5 Atributos / 15 Skills. Modelo simplificado:

```json
{
  "npc": { "category": "extra", "resistance": "moderate", "creatureType": "", "description": "", "notes": "" },
  "initiativeBonus": 3,
  "defenses": { "physical": 11, "mental": 10 },
  "thresholds": {
    "physical": { "light": 8, "moderate": 11, "severe": 14 },
    "mental": { "light": 7, "moderate": 10, "severe": 13 }
  },
  "bonusChecks": [ { "id": "perception", "label": "Percepção", "bonus": 3 } ],
  "wounds": { "light": null, "moderate": null, "severe": null },
  "downed": { "active": false, "lethal": false },
  "deathSaves": { "successes": 0, "failures": 0, "stabilized": false, "dead": false },
  "combatResources": { "reactionUsed": false, "mainActionUsed": false, "movementUsed": false },
  "notes": ""
}
```

NPC tem itens/ataques no `Actor.items`. Bônus de ataque são **totais prontos**. Não refazer soma de Atributo + Skill para NPC quando `attackBonus` explícito. Em ficha NPC, dano de ataque também vem **pronto** (`dice` + bônus já configurado), evitando somar atributo duas vezes.

**Figurantes:** `extra` com resistência `light` ou `moderate` ou `severe`. **Uma ÚNICA consequência de grau igual/superior à resistência declarada incapacita**; impactos abaixo do grau não precisam gerar acúmulo. Não aplicar automaticamente sistema de três slots a Figurantes. NPCs `relevant`/`boss` usam três slots compartilhados e agravamento completo. Chefes podem ter limiares personalizados, Dons e regras excepcionais, mas não HP oculto.

---

## 5. Tipos de itens e persistência

### `Item.weapon`

Campos mínimos:

```json
{
  "description": "", "equipped": false, "quantity": 1,
  "category": "firearm", "skillId": "ranged", "attributeId": "reflexes",
  "damageFormula": "2d4", "flatDamageBonus": 0,
  "attackBonus": null, "range": "medium",
  "damageType": "physical", "usesAttributeInDamage": true,
  "traits": [], "tags": [], "notes": ""
}
```

- `category`: `unarmed | melee | firearm | rangedSpecial | supernatural`.
- Personagens: rolagem de ataque usa Atributo + Skill e dano usa `damageFormula + attributeValue + min(shifts,3) + mods`.
- NPC: `attackBonus` total pronto e `flatDamageBonus` total configurado sem duplicar Atributo; opção `usesAttributeInDamage=false`.
- Campo tipo de dano `mental` disponível para armas/poderes apropriados.
- Formulário permite prévia de fórmula, alcance abstrato, traços e botão “Atacar”.

### `Item.armor`

```json
{
  "description": "", "equipped": false, "quantity": 1,
  "physicalDefenseBonus": 1, "mentalDefenseBonus": 0,
  "coverage": ["ballistic"], "limitations": "", "traits": []
}
```

- Armadura **aumenta Defesa**, não reduz dano.
- Só aplicar contra tipos/contextos compatíveis; não somar armadura balística à defesa mental ou contra ataque fisicamente inaplicável.
- Regra inicial: proteção normal 0..+3, +3 rara/excepcional; configurável pelo Mestre.
- Evitar múltiplas armaduras empilhadas acidentalmente. Padrão: maior bônus de armadura aplicável, não soma indiscriminada de coletes.

### `Item.gear`

`description`, `quantity`, `equipped`, `weightNote` (texto opcional, sem cálculo automático de peso), `category`, `notes`, `traits`.

### `Item.gift` (Dom Sobrenatural)

```json
{
  "origin": "pact",
  "concept": "",
  "domain": "",
  "activation": "",
  "range": "personal",
  "duration": "",
  "limitations": "",
  "price": "",
  "degree": 2,
  "notes": "",
  "active": true
}
```

**TODOS os campos acima devem aparecer e ser editáveis para CADA Dom**. Além deles, exibir `PM max=3*degree`, `PM gastos`, `PM livres` e lista de Manifestações associadas. Sem limite de quantidade de Dons por personagem. Novo Dom somente com permissão narrativa do Mestre; **nenhum custo universal por Dom adicional**. Alteração de grau apenas pelo Mestre, ou pelo proprietário se o mundo estiver em modo de edição aprovado.

### `Item.manifestation`

```json
{
  "giftId": "ID_DO_ITEM_GIFT_NO_MESMO_ACTOR",
  "effectType": "defenseBonus", "label": "Esquiva Sobrenatural",
  "description": "", "active": true,
  "intensity": "major", "bonus": 2,
  "pmCost": 3, "activation": "passive",
  "range": "personal", "area": "single", "duration": "persistent",
  "control": "", "limitations": "", "price": "",
  "attributeScope": "", "skillScope": [],
  "damageType": null, "damageFormula": "",
  "usesPerScene": null, "usesRemaining": null,
  "isAutomated": true, "metadata": {}
}
```

**Importante:** Foundry não precisa de documentos `Item` aninhados dentro de outros `Item`. Guardar **Dom e Manifestações como itens EMBUTIDOS irmãos no Actor**, relacionando pelo `giftId`. A ficha mostra as Manifestações *dentro do cartão do Dom* sem criar documentação aninhada de verdade. Ao duplicar/importar, reatribuir IDs sem quebrar vínculos. Ao excluir Dom com manifestações, apresentar confirmação “excluir manifestações associadas / deixar sem vínculo / cancelar”; padrão recomendado: excluir as associadas com confirmação.

**Custos iniciais:** intensidades Menor `+1 / 1 PM`, Maior `+2 / 3 PM`, Extremo `+3 / 6 PM`; Grau 1..5, PM=3×Grau. Custos podem ter complementos por ativação e especialidade; **não converter cada manifestação complexa automaticamente para o mesmo custo simples**.

**Ativação inicial sugerida:** Ação 0 PM extra; Reação +1; Passiva +3; Automática sem consciência +6; custos especiais precisam de revisão de balanceamento. Interface calcula custo total e mostra alerta quando exceder PM, sem perder dados.

---

## 6. Ficha de personagem — requisito visual detalhado

### 6.1. Identidade visual

**Tema:** MI13/C.O.P.S., arquivo sigiloso, combate tático sobrenatural. Preto predominante, vermelho para energia/ameaça/realces. Estilo elegante e legível, sem visual genérico medieval.

**Tokens CSS sugeridos:**

```css
.echoes-sheet {
  --e-bg: #0b0c0f;
  --e-surface: #14161b;
  --e-surface-raised: #1c1f26;
  --e-surface-hover: #252a33;
  --e-red: #b51f30;
  --e-red-bright: #e03849;
  --e-red-dark: #70131d;
  --e-text: #f0edf0;
  --e-muted: #a5a0a8;
  --e-line: #34343a;
  --e-good: #69b69a;
  --e-warning: #d8a15f;
  color: var(--e-text);
  background: var(--e-bg);
}
```

**Requisitos de UI:**
- Janela inicial da ficha: aproximadamente `940 × 740px`, redimensionável; mínimo prático `720 × 560px`.
- Fonte legível; cabeçalhos fortes; labels em português; contrastes acessíveis. Nunca usar vermelho puro escuro com texto ilegível.
- Bordas discretas cinza, contornos vermelhos para seleção e ações críticas, formas arredondadas discretas.
- Ícones SVG locais ou Font Awesome já disponível no Foundry; não depender de CDNs para carregar.
- Scrolling **dentro do conteúdo das abas**, mantendo cabeçalho/abas visíveis.
- Telas compactas: layout responsivo em colunas que se reorganizam; sem campos cortados.
- Respeitar foco por teclado, tooltip, labels acessíveis, feedback de rolagem e salvamento.
- Conservar tab ativa e scroll razoavelmente ao editar/renderizar; não perder texto digitado.
- Ícones e botões intuitivos, estados desabilitados com razão visível.

### 6.2. Estrutura hierárquica

```text
┌─────────────────────────────────────────────────────────────────────┐
│ [RETRATO] NOME DO AGENTE        CLASSE / DIVISÃO         PD ● ● ●    │
│ AÇÃO  ○  MOVIMENTO  ○  REAÇÃO  ○   INICIATIVA [+X] [ROLAR]          │
│ DEFESA FÍSICA [11]    DEFESA MENTAL [10]                           │
│ FÍSICO L/M/S [7/10/13]  MENTAL L/M/S [7/10/13]                      │
│ CONSEQUÊNCIAS: [LEVE] [MODERADA] [SEVERA]     [DEATH SAVE]          │
├─────────────────────────────────────────────────────────────────────┤
│ [BIO] [ATRIBUTOS E SKILLS] [DONS] [INVENTÁRIO]                     │
├─────────────────────────────────────────────────────────────────────┤
│                       CONTEÚDO DA ABA ATIVA                         │
└─────────────────────────────────────────────────────────────────────┘
```

**NÃO CRIAR ABA “COMBATE” OU “CONSEQUÊNCIAS”.** Resumo de combate é parte do cabeçalho permanente; ações detalhadas ficam distribuídas nas quatro abas ou em dialogs modais.

### 6.3. ABA 1 — BIO

Campos editáveis: nome principal (campo nativo `Actor.name`), retrato (campo nativo `Actor.img`), codinome, idade, origem, classe, divisão, afiliação, ocupação, aparência, personalidade, histórico, notas. Adicionar área espaçosa para história e identidade visual. Textos longos podem ser simples `textarea` com salvamento; editores ricos opcionais apenas se seguros/sanitizados.

Apresentar informações de organização MI13/C.O.P.S., sem restringir personagens a MI13. Não presumir ficha de personagem de RPG medieval.

### 6.4. ABA 2 — ATRIBUTOS E SKILLS

**Coluna de Atributos:** cinco cards com valor 0..3, botões +/- e campos numéricos, nome e pequena descrição. Atributo clicável abre dialog de teste (seleciona Skill, dificuldade e modificadores).

**Coluna Skills:** quinze linhas, valor 0..5, nome, botão do dado para rolar, tooltip, edição +/-, pesquisa/agrupamento visual opcional. Cada rolagem tem dialog com:
- Atributo selecionável (padrão sugerido por ação, mas livre).
- Skill correspondente.
- Dificuldade 7/10/13/16/19/22 ou customizada.
- Bônus/Penalidade circunstancial (validado).
- Quais Manifestações ativas/aplicáveis estão contribuindo.
- Prévia: `2d6 + atributo + skill + mods`.
- Botão “Rolar”.

**Criação de personagem:** orçamento inicial **7 pontos de Atributo e 18 pontos de Skill**, máximo inicial **uma Skill em 4** e demais até 3, sem Skill 5 na criação. **Esses custos são parâmetros do protótipo, não definitivos.** Modo “Criação” mostra contadores e erros; fora dele, Mestre pode ajustar valores sem bloqueios de criação, respeitando limites absolutos 0..3 e 0..5.

**Dificuldades do Alpha:** 7 Fácil, 10 Padrão, 13 Difícil, 16 Extrema, 19 Lendária, 22 Sobrenatural. Sucesso >= alvo. Não adicionar acertos críticos arbitrários nos resultados 2 ou 12 de 2d6 sem regra aprovada.

### 6.5. ABA 3 — DONS

Esta é uma área ampla e central do produto. Um jogador pode ter **N Dons**, cada um com ficha própria. Não abreviar campos.

**Lista:** cartões dos Dons; miniatura/ícone, Nome, Origem, Grau, `PM usados / total`, botão expandir, editar, excluir, adicionar Manifestação, ativar/desativar. Botão “Adicionar Dom”.

**Dom expandido deve exibir, sem exceção:**
1. Nome;
2. Origem;
3. Conceito (texto longo);
4. Domínio (texto longo);
5. Ativação (texto próprio do Dom);
6. Alcance (faixa abstrata ou texto excepcional);
7. Duração (texto);
8. Limitações (texto longo);
9. Preço (texto longo);
10. Grau 1..5;
11. Pontos de Manifestação: gastos, livres e total;
12. Lista de Manifestações com configuração individual.

**Manifestações:** botões “Adicionar Manifestação”, editar, duplicar, excluir, alternar estado, usar, rolar efeito (se rolagem), configurar PM, tipo mecânico, intensidade, ativação, alcance, área, duração, controle, bônus, descrição e condições. Visualizar claramente associação ao Dom pai. Ao alterar um valor, o cálculo da ficha deve atualizar sem reload manual.

**Efeitos automáticos Alpha:** +testes, +ataque, +dano, +Defesa Física/Mental, +limiares físicos/mentais, +iniciativa, +deslocamento por faixas; ataque sobrenatural configurável por dados. **Permissão narrativa sempre pode ser escrita sem qualquer automação.**

**Efeitos especiais:** cura, invocação, intangibilidade, imunidade, metamorfose, ações extras e reações extras devem ter item completo de descrição, estados e custos; automação parcial ou manual declarada na UI. Jamais simular que todos os efeitos são automaticamente aplicados se não forem.

### 6.6. ABA 4 — INVENTÁRIO

Subseções **dentro da mesma aba**: Armas, Armaduras, Equipamentos. Cada item possui ícone, nome, quantidade, equipado, editar, excluir e ações contextualizadas.

**Armas:** mostrar dados, Atributo/Skill usados, alcance, tipo de dano, botão “Atacar”, botão “Rolar dano” para manual.

**Armaduras:** mostrar bônus por tipo de Defesa, proteção relevante, equipado. Ficha recalcula defesa apenas quando aplicável. Permitir ao Mestre forçar a aplicabilidade por ataque.

**Equipamentos:** criar/editar/duplicar/quantidades/descrição; arrastar itens para ficha. Não implementar peso/capacidade sem regra aprovada.

### 6.7. Cabeçalho permanente — funcionalidades

- Contador **Determinação** 0..3; ações de gasto/recuperação.
- Dois cards de Defesa com decomposição por tooltip.
- Seis Limiares lado a lado (físico L/M/S; mental L/M/S).
- Slots Leve/Moderada/Severa: texto da consequência, tipo físico/mental, penalidade contextual (Leve sem penalidade fixa, Moderada -1, Severa -2), botão recuperar cada slot.
- Aviso vermelho “DOWNED” quando aplicável. Botão Death Save abre popup/modal.
- Estado da rodada: Ação, Movimento e Reação disponíveis/usados, com reset automático no turno relevante e ação manual do GM.
- Botões “Rolar iniciativa” e “Teste rápido”.

---

## 7. Ficha simplificada NPC / monstro

**Janela sugerida:** `~660 × 690px`, uma tela compacta rolável (sem exigir as quatro abas de jogador). Layout de leitura rápida em mesa.

Ordem dos blocos:
1. Retrato, nome, tipo da criatura, categoria **Figurante/Relevante/Chefe**, resistência do figurante (Leve/Moderada/Severa).
2. Iniciativa `2d6 + bonusPronto`, botão rolar; Defesa Física, Defesa Mental.
3. Limiares Físicos L/M/S e Mentais L/M/S editáveis (valores independentes, sem obrigação de atributos).
4. Consequências para Relevantes/Chefes; indicador simples de grau resistente para Figurantes.
5. **Ataques:** cada ataque com botão de rolagem, bônus completo, fórmula de dano pronta, alcance abstrato, tipo.
6. **Testes notáveis:** lista de bônus + nome (ex.: Percepção +4), adicionar/remover sem 15 Skills obrigatórias.
7. **Habilidades especiais e Dons resumidos:** texto com efeitos configuráveis quando possível.
8. Notas do Mestre (GM only se possível), descrição pública opcional, ação Death Save para NPCs quando aplicável.

**Figurantes:** um ataque que alcance seu grau de resistência incapacita; ataques inferiores não criam slots secretos. GM pode descrever a retirada como morte, fuga, desmaio ou rendição conforme a ficção e intenção do ataque.

**Relevantes:** três slots de Consequência compartilhados.

**Chefes:** três slots, limiares customizados e habilidades especiais (multiataques, resistência específica, fases narrativas etc.), mas **não dar HP oculto**.

---

## 8. Resolução de rolagens e dificuldades

### Teste normal

```text
resultado = soma de 2d6 + atributo (0..3) + skill (0..5) + bônus externos
sucesso = resultado >= dificuldade
shifts = max(0, resultado - dificuldade) SE sucesso; 0 se falhou
```

A rolagem deve produzir um `Roll` real, exibir faces individuais, bônus separados, dificuldade, sucesso/falha e shifts no chat. Não fazer `Math.random()` para dados de jogo; usar o motor de dados oficial Foundry.

### Testes de NPC

```text
resultado = 2d6 + bonusPronto + modificadores de situação
```

### Dificuldades protótipo

`7 fácil; 10 padrão; 13 difícil; 16 extrema; 19 lendária; 22 sobrenatural`. Custom opcional. Sem rolagem para tarefas triviais.

### Modificadores

- Origem do bônus rastreável (`sourceId`, `label`, `value`, `effectType`).
- Aplicar bônus de efeitos da mesma categoria pela **maior magnitude aplicável**, por padrão; não empilhar duas fontes equivalentes automaticamente.
- Dons Menor +1, Maior +2, Extremo +3.
- Poderes podem oferecer “Atributo Efetivo” para um subconjunto específico de testes sem reescrever o atributo real nem aumentar defesa/dano/limiares automaticamente.
- Não duplicar bônus de ataque e dano de um mesmo efeito: +ataque modifica a chance de acertar e influencia os shifts naturalmente; +dano é comprado/configurado separadamente.

---

## 9. Iniciativa e economia de ações

### Iniciativa

**PC:** `2d6 + Reflexos + Percepção`.  
**NPC:** `2d6 + iniciativaBonus` (pronto).  
Ordem decrescente. Empate: maior Reflexos para PCs; depois simultaneidade/adjudicação do GM. O tracker padrão deve funcionar, com override se necessário. Poderes podem adicionar bônus ou ações extras.

### Economia de ações

- **1 Ação Principal** por turno.
- **1 Movimento** por turno (mover **uma faixa**).
- **1 Reação** por rodada; regenera no início do turno relevante do ator.
- **Corrida:** consome Ação Principal e desloca **até duas faixas no total** durante o turno (não duas além do Movimento).
- **Recuo Cuidadoso:** consome Ação Principal para abandonar Engajamento sem Ataque de Oportunidade.
- Marcar estado visual de cada recurso; permitir GM resetar manualmente, inclusive fora de um Encounter ativo.
- Poderes podem conceder ações/reactions extras com propriedades específicas. NÃO somar infinitamente por bônus genéricos.

### Ataques de oportunidade

Gatilho: inimigo engajado abandona voluntariamente distância Imediata sem Recuo Cuidadoso. O agente ameaçador gasta Reação para efetuar ataque comum. Não dispara ao aproximar, mover sem sair do engajamento, ser empurrado ou teleportar normalmente. **Na Alpha, sugerir gatilho e solicitar confirmação ao GM/usuário, sem depender de detectar movimento automaticamente no canvas.** Registrar log da reação usada.

---

## 10. Distâncias abstratas / alcance / Engajamento

Faixas ordenadas:

`immediate (Imediata), short (Curta), medium (Média), long (Longa), veryLong (Muito Longa)`.

**NÃO converter obrigatoriamente em metros/pés/quadrados ou prometer sincronização automática com a régua.** A cena e posicionamento fornecem contexto narrativo; o Mestre seleciona a faixa em dialogs, e opcionalmente atribui distância via interface simples entre tokens.

- Movimento: 1 faixa; corrida: 2 no total.
- Se o alvo está **dentro do alcance efetivo** da arma: sem penalidade.
- Exatamente **1 faixa além**: `-2` ataque.
- **2+ faixas além:** normalmente inviável; GM pode aprovar exceção.
- Alcances iniciais: punho/faca/espada Imediata; escopeta Curta; pistola/SMG Média; rifle Longa; sniper Muito Longa.

**Engajamento** ≠ mera proximidade. Dois tokens Imediatos podem não estar engajados. Implementação Alpha:
- Dialog “Engajar alvo / Desengajar”.
- O estado de engajamento deve vincular **TokenDocument por IDs** (não apenas Actor) quando houver múltiplas cópias do mesmo NPC na cena.
- Quando não houver tokens posicionados, selecionar Engajamento manual no dialog de ataque.

### Pressão Numérica (flanco)

- 1 atacante corpo a corpo engajado contra o alvo: +0.
- 2 atacantes aliados engajados contra o mesmo alvo: **+1 no ataque**.
- 3+ atacantes aliados engajados: **+2 no ataque**, teto +2.
- Só contam ameaças reais, conscientes, capazes de lutar; corpo a corpo, não disparos.
- Não exige ângulos geométricos exatos, **nem** impõe automaticamente -2 na Defesa.
- Exibir quantos aliados contam e permitir correção pelo Mestre. Não usar “quantos tokens a menos de X pixels” como substituto de Engajamento.
- Fogo cruzado à distância é sistema futuro, sem bônus automático de flanco.

---

## 11. Ataques e dano — fluxo funcional completo

### Seleção e validação

1. Atacante escolhe arma/ataque ou Manifestação ofensiva.
2. Seleciona alvo via token marcado (`game.user.targets`) ou em dialog; permite “rolar sem alvo” apenas para teste/dano manual.
3. Determina Defesa Física/Mental do alvo e modificadores aplicáveis (armadura, cobertura, efeitos).
4. Seleciona distância abstrata e Engajamento/Pressão Numérica se cabível; aplicar alcance.
5. Marca flag **Surpresa** apenas se concedida pelo Mestre: **+4 DANO** (não +4 no ataque).
6. Calcula bônus ofensivo e rola `2d6 + bonus`.
7. Compara `>= Defesa`, calcula `shifts=max(0,resultado - defesa)` quando acertou.
8. Se acertou, rola dados de arma com `Roll` do Foundry.
9. Calcula `danoTotal = dado(s) da arma + atributoOfensivo (PC) + flatBonus + min(shifts,3) + (surpresa ? 4 : 0) + modificadores de dano válidos`.
10. **Armadura NÃO é subtraída do dano**. Já modificou a Defesa antes.
11. Consulta limiares do tipo físico/mental do alvo e determina a **maior consequência alcançada**. Um golpe não preenche todas as consequências intermediárias.
12. Mostra card de ataque e botão “Aplicar Consequência” com prévia antes/depois; apenas usuário com permissão/GM pode gravar no alvo. O GM pode editar/corrigir o resultado antes da aplicação.
13. Atualiza consequência/Downed se aplicável e publica card de resultado sem vazar informação oculta de monstro a jogadores indevidamente.

### Dados iniciais de armas (sem confirmar ajustes ainda propostos)

| Arma | Dano inicial | Alcance |
|---|---|---|
| Soco/chute | 1d4 | Imediata |
| Faca de combate | 1d6 | Imediata |
| Espada longa | 2d4 | Imediata |
| Pistola de serviço | 2d4 | Média |
| Rifle de assalto | 2d6 | Longa |
| Escopeta | 3d4 | Curta |
| Rifle antimaterial | 3d6 | Muito Longa |

Os ajustes `faca 1d6+1`, `pistola 2d4+1` foram apenas **sugestões posteriores de balanceamento**, não decisões fechadas. Incluir preset alternativo opcional nas Configurações do Mundo, desligado por padrão. Bônus por shifts máximo **+3 provisório**, configurável.

**Armas de fogo com Reflexos no dano:** regra atual prevê adicionar Atributo ofensivo, mas sua aplicação universal ainda era debatível. **No protótipo, permitir `usesAttributeInDamage=true/false` por arma**, padrão verdadeiro para a regra geral de arma PC; isso permite ajuste sem reprogramar.

### Armaduras

Bônus de Defesa +0/+1/+2/+3 conforme armadura equipada e tipo de ataque; proteção pesada +3 rara. Efeitos persistentes equivalentes seguem limites de acúmulo configuráveis; mostrar breakdown para evitar “Defesa 18 sem saber de onde veio”.

### Ataques mentais

Dano mental não recebe automaticamente `physical/reflexes`. Ataques oriundos de um Dom utilizam fórmula e modificadores explicitamente configurados; alvo resiste com Defesa Mental e aplica **limiares Mentais**, mas **os slots são compartilhados**.

---

## 12. Consequências, limiares, agravamento e Downed — núcleo crítico

### Limiares PC

```text
Físico Leve    = 6 + physical
Físico Moderado= 9 + physical
Físico Severo  = 12 + physical
Mental Leve    = 6 + spirit
Mental Moderado= 9 + spirit
Mental Severo  = 12 + spirit
```

NPC usa seis valores próprios customizáveis. Poderes podem alterar limiares específicos. Dano `< Limiar Leve` = nenhuma consequência. Dano `>= Severo` = Severa; senão `>= Moderado` = Moderada; senão `>= Leve` = Leve.

**NÃO criar HP, Stress, barra separada de dano físico e barra separada de dano mental**.

### Slots compartilhados

`light`, `moderate`, `severe`. Cada slot vazio/ocupado. Uma consequência registra `kind: physical|mental`, descrição, restrições narrativas, fonte. Penalidade contextual: Leve sem -fixo, Moderada -1, Severa -2. Limite agregado de penalidades por consequências **-2 por teste**.

Penalidade na Defesa NÃO deve ser automaticamente global: só quando a consequência realmente afeta esquiva/vontade, mediante configuração `appliesTo` ou confirmação no dialog. Mostrar opções de aplicação contextual.

### Algoritmo determinístico de agravamento

**Regra aprovada:** se dano gerou severidade cujo slot está ocupado, **AGRAVAR a consequência existente** para o próximo slot, **LIBERAR o anterior**; **não** criar um novo registro de ferimento separado naquele mesmo ataque quando houve agravamento. Se slot superior também está ocupado, agravar em cadeia, de cima para baixo. Novo Severo com Severo ocupado = Downed. Os três slots ocupados = Downed. Se falta espaço de agravamento, Downed.

**Pseudocódigo obrigatório para teste unitário:**

```js
function applyConsequence(slots, severity, newConsequence) {
  const order = ["light", "moderate", "severe"];
  const next = structuredClone(slots);
  const index = order.indexOf(severity);
  if (index < 0) throw new Error("Invalid severity");

  function promote(at) {
    if (at === 2) return false; // não há slot acima de Severa
    if (next[order[at + 1]] && !promote(at + 1)) return false;
    next[order[at + 1]] = next[order[at]];
    next[order[at]] = null;
    return true;
  }

  if (!next[order[index]]) next[order[index]] = newConsequence;
  else if (!promote(index)) return { slots, downed: true, reason: "overflow" };

  const allOccupied = order.every(k => Boolean(next[k]));
  return { slots: next, downed: allOccupied, reason: allOccupied ? "allSlots" : null };
}
```

A função acima é pseudocódigo de domínio; verificar compatibilidade JS alvo e adequar `structuredClone` se necessário. **Nunca fazer mutação parcial em Actor se a cadeia falhou**. Preservar tipo/nome do ferimento agravado e anotá-lo na descrição/log; uma consequência existente **não troca de físico para mental** por causa da origem do ataque desencadeador.

### Exemplos de aceitação

1. Vazio + Moderada → Moderada ocupada.
2. Moderada ocupada + nova Moderada → a antiga move para Severa; Moderada libera.
3. Leve + Moderada ocupadas + nova Leve → antiga Moderada move para Severa; antiga Leve move para Moderada; Leve livre.
4. Severa ocupada + nova Severa → Downed imediatamente.
5. Leve + Moderada + Severa ocupadas → Downed.
6. Ferimento mental Leve + físico Leve → agrava slot Leve existente para Moderada, sem criar uma segunda barra.
7. Dano 999 em personagem saudável → **apenas Severa**, não Downed automático (regra atual). “Dano Devastador Severo+6” é **opção NÃO aprovada**, não ativar no Alpha.
8. NPC Figurante resistente Moderada atingido por Leve → continua; atingido por Moderada → incapacita, sem trilha de três slots.

### Recuperação

Narrativa, controlada pelo Mestre. Botão `[Recuperar]` em cada slot remove a consequência e salva. Botão opcional “Recuperar todas” com confirmação e permissão. Não impor prazos ou testes automáticos. Depois de estabilizado e conforme narrativa, GM pode remover Downed e zerar Death Saves.

### Downed letal e não letal

- `downed.active=true` quando três slots preenchidos ou overflow.
- Se efeito terminal é **letal**: `downed.lethal=true`, iniciar Death Saves.
- Se **não letal**: incapacitado sem Death Saves automáticos.
- Dom psíquico pode ser letal se explicitamente configurado.
- GM pode alterar tipo de incapacitação para lidar com circunstâncias excepcionais.

---

## 13. Death Saves e estabilização

### 1d20 puro, sem modificadores

- `1` natural = +2 falhas.
- `2..10` = +1 falha.
- `11..19` = +1 sucesso.
- `20` natural = +2 sucessos.
- **3 falhas** → morto; **3 sucessos** → estabilizado.
- Realizar no início do turno do ator Downed letal (ou botão manual fora de combate). Não rolar automaticamente sem que jogador/GM veja e controle.
- Parar no instante em que um limite de 3 é atingido; clamp contadores em 3.
- Botão Death Save com contadores, histórico e mensagens no chat. Recurso de Determinação pode rerrolar um Death Save, *substituindo* o resultado anterior antes de confirmar sua aplicação, não apagando falhas antigas já aplicadas.

### Medicina para estabilizar

Proposta operacional para Alpha: estando Imediato, gastar Ação Principal e rolar `2d6 + Intelecto + Medicina` contra **13**. Sucesso estabiliza, falha não gera marca automaticamente. Sem material pode sofrer -2 de circunstância quando GM julgar apropriado. Mostrar prévia antes de gravar alteração; NPC/GM usa teste pronto de Medicina.

---

## 14. Pontos de Determinação (PD) — recurso do jogador

Recurso de agência, não poder sobrenatural. **3 PD por sessão**, máximo convencional 3; sem PD para NPCs por padrão (GM pode habilitar em chefes especiais).

**Gastos propostos como padrão Alpha:**
1. `1 PD`: rerrolar teste próprio de 2d6, **usar o novo resultado**.
2. `1 PD`: rerrolar Death Save, **usar o novo resultado** antes de registrar marcas.
3. `1 PD`: sugerir detalhe narrativo plausível favorável (GM aprova/aplica; evitar “comprei um fato incontestável”).
4. `2 PD`: reduzir em **um grau** a consequência **iminente**, depois de calcular dano e **antes de alterar slots**; Severa→Moderada, Moderada→Leve, Leve→nenhuma. Jogador deve confirmar gasto e ver prévia.

Uma intervenção de PD por mesma rolagem/ataque, para evitar repetição. Não permitir saldo negativo. Restauração manual pelo GM e botão “Nova sessão” para colocar 3 em todos PCs mediante confirmação. Complicação narrativa significativa voluntariamente aceita pode conceder +1 (geralmente máximo uma vez por cena, respeitando teto); GM concede via controle apropriado.

**Cuidado com autorizações:** jogadores não gastam PD de personagens de terceiros. GM pode corrigir quantidade e desfazer erro via log/ação controlada.

---

## 15. Sistema dos Dons — cálculos, biblioteca e permissões

### 15.1 Filosofia

Cada Dom: **Permissão Narrativa + Expressão Mecânica + Amplificação**. Um Dom não é só um bônus. Permite fazer algo sobrenatural; efeitos dentro da descrição podem ocorrer sem rolagem quando não há risco/oposição. Uso contestado exige teste; uso extraordinário pode exigir preparação, custos ou limites narrativos.

Origens: pacto, magia, relíquia, inato e outras. Cada Dom tem Conceito, Domínio, Ativação, Alcance, Duração, Limitações e Preço **além das Manifestações**. Manifestações são livremente desenvolvidas em Intensidade, Alcance, Área, Duração, Controle, Ativação e Versatilidade.

### 15.2 PM e intensidades

- Grau 1..5 = `PMmax = Grau*3`.
- Graus 1/2/3/4/5 = 3/6/9/12/15 PM.
- Intensidade Menor +1 = 1 PM; Maior +2 = 3 PM; Extremo +3 = 6 PM.
- Cada Dom possui orçamento independente, inclusive se personagem tiver vários.
- Progressão livre entre dimensões; não exigir que Dom de grau alto tenha dano superior.
- PM é **orçamento permanente de construção**, NÃO reserva gasta toda vez que usa poder. Não confundir com Stamina/Energia.

### 15.3 Biblioteca de efeitos (registrar no sistema como catálogo configurável)

**Amplificações:** bônus em teste, dano, Defesa Física/Mental, Limiares Físico/Mental, iniciativa, Atributo Efetivo, resistência especial, imunidade específica.

**Ofensiva/controle:** ataque sobrenatural, penetração, imobilização, deslocamento forçado, debilitação, condição especial, barreira, área.

**Mobilidade/transformação:** movimento ampliado, voo, teleporte, intangibilidade, metamorfose, adaptação ambiental.

**Conhecimento e manipulação:** sentido sobrenatural, revelação, ilusão, criação, invocação, manipulação de fenômenos, anulação, restauração.

**Alpha: automatizar plenamente apenas os efeitos quantitativos** (teste, dano, defesa, limiares, iniciativa, deslocamento e rolagem ofensiva). Outros efeitos devem possuir controles descritivos e status de resolução manual explícito. Dado que ações extras, imunidades, cura de ferimentos e invocações autônomas não são equivalentes a +1/+2/+3, não inventar custo padronizado.

### 15.4 Passivo, ativo e reativo

- Cada Manifestação tem ativação individual, além do campo geral de Ativação do Dom.
- Efeito passivo ativo só se `manifestation.active && gift.active`; ativar item não significa automaticamente consumir Ação Principal se descrição diz passivo.
- Efeito de reação exige recurso Reação disponível; custo adicional 1 PM sugerido.
- Efeito automático inconsciente tem custo sugerido 6 PM adicional.
- Manifestações de múltiplos Dons podem coexistir; **bônus numéricos da mesma natureza não somam automaticamente**, por padrão maior bônus aplicável.
- Permitir exceção definida pelo Mestre e registrar fonte de todos os modificadores.

### 15.5 Controle de escopo

Um `+2 em Defesa Física` não vira +2 em iniciativa/ataque/dano. Um `+3 em Físico Efetivo para erguer peso` não altera os limiares de ferimento nem o dano de socos sem aquisição própria. Bônus de Ataque já melhora shifts de dano e não dá +dano duplicado.

### 15.6 Exemplos para carga inicial

**Supervelocidade, Grau 3:** conceito completo; Esquiva Sobrenatural (+2 Defesa Física, 3 PM); modo passivo (+3 PM adicionais); Mobilidade Maior (+3 PM). Total 9/9.

**Superforça, Grau 3:** conceito completo; Potência Ofensiva (+2 dano em golpes de força, 3 PM); Físico Efetivo +3 exclusivamente em erguer/empurrar/quebrar, 6 PM. Total 9/9.

Esses exemplos servem a seeds e demonstrações; não torná-los única opção.

---

## 16. Duelos 1.0 — engine separada + interface própria

O duelo deve funcionar com **dados reais e dois participantes** (Actors ou Tokens) e fluxo específico. Não usar HP/Stress, nem aplicar dano a cada Troca. O usuário **aprovou o protótipo**, apesar de ser esperado playtest.

### 16.1 Estado de sessão

```json
{
  "id": "duel-unique-id",
  "status": "waiting",
  "round": 1,
  "actorAUuid": "...", "actorBUuid": "...",
  "tokenAUuid": null, "tokenBUuid": null,
  "ownerAUserId": "...", "ownerBUserId": "...",
  "baseInitiativeA": null, "baseInitiativeB": null,
  "momentumA": 0, "momentumB": 0,
  "tensionA": 0, "tensionB": 0,
  "advantagePendingA": false, "advantagePendingB": false,
  "advantageGrantedA": false, "advantageGrantedB": false,
  "priority": null,
  "stateVersion": 0,
  "lastResult": null
}
```

**Dados de escolha secreta** (`stance`, `bid`) NÃO devem aparecer em flags legíveis por todos, chat público ou broadcasts antes da revelação. Guardar escolhas temporárias no cliente do participante com envio privado a quem conduz o duelo, ou no estado exclusivo do GM com protocolo adequado. O socket de sistema simples é difusão; **não é um cofre secreto**: não enviar escolhas ocultas pelo broadcast a todos. Verificar mecanismo de queries direcionadas disponível no v13 ou fluxo em que GM coleta decisões e controla os estados, sem fingir proteção contra cliente malicioso. O GM é autoridade para validar e salvar cada Troca.

### 16.2 Recursos

- **Momentum** 0..5, ganhar 1..3 por Troca vencida.
- **Tensão** 0..6, +1 natural **no início de cada Troca** e +0/1/2 segundo aposta.
- **Limite de Tensão 6:** expõe a Golpe Decisivo se não conquistar vitória na própria Troca.
- 3 Momentum pela primeira vez: **+2 na próxima Troca**, uma única concessão quando cruza esse marco.
- 5 Momentum: vitória do duelo.
- Tensão e Momentum são exclusivos do duelo, NÃO são recursos de ficha normais.

### 16.3 Posturas / Jokenpô

`aggressive` vence `technical`; `technical` vence `defensive`; `defensive` vence `aggressive`. Postura vencedora **+2 na rolagem da Troca**. Iguais +0. Jogadores escolhem em segredo e revelam simultaneamente.

### 16.4 Apostas

| Aposta | Tensão adicional | + Iniciativa da Troca | + Rolagem da Troca |
|---|---:|---:|---:|
| Prudente | 0 | 0 | 0 |
| Determinado | 1 | +1 | +2 |
| Temerário | 2 | +2 | +4 |

Iniciativa-base de cada duelista é rolada **uma vez no início do duelo**: `2d6 + Reflexos + Percepção` (NPC usa bônus pronto). Prioridade por Troca considera iniciativa-base + aposta, com desempates definidos pelo GM / critérios conhecidos; **quem tiver Prioridade recebe +1 somente na PRIMEIRA Troca**; depois Prioridade serve para desempates. Não adicionar +1 a todas as Trocas.

### 16.5 Resolução de Troca

1. Incrementar Tensão natural de cada um em +1 (ainda sem finalizar).
2. Receber escolhas ocultas de postura e aposta de ambos.
3. Revelar simultaneamente, aplicar apostas à Tensão, recalcular Prioridade.
4. Calcular bônus de Jokenpô.
5. Cada um rola `2d6 + Atributo + Skill + bônusApostaTroca + bônusPostura + vantagemPendente (+2) + bônusPrioridadePrimeiraTroca (+1 se aplicável)`.
6. Comparar resultados. Empate: ganha +1 Momentum quem detiver Prioridade; sem Prioridade definida, ninguém ganha.
7. Margem 1..2 => +1 Momentum, 3..4 => +2, 5+ => +3.
8. Se cruzou 3 pela primeira vez, agendar vantagem +2 para a Troca SEGUINTE; nunca ativar na mesma Troca que gerou o marco. Vantagem consome uma vez.
9. **Antes de punir Tensão 6, verificar vitória por Momentum 5.** Quem fez a aposta fatal mas venceu a Troca pode conquistar o duelo.
10. Caso ninguém alcance Momentum 5, verificar Tensão >=6: o exposto concede Golpe Decisivo ao adversário.
11. Dupla exposição: vencedor da Troca realiza Golpe Decisivo; se empatada, prioridade; persistindo empate, uma rolagem oposta final de desempate.
12. Registrar evento e atualizar interface em ambas as telas.

**Cenário simultâneo 5 Momentum para ambos:** como somente um ganha Momentum em uma Troca (exceto regra especial futura), não deve acontecer normalmente; se estado editado produzir empate, resolver pela Prioridade/GM, evitando duplo vencedor automático.

### 16.6 Golpe Decisivo

- **Não letal:** vitória narrativa por desarme, rendição, imobilização ou incapacitação adequada; não cria dano obrigatório.
- **Letal:** abrir dialog de ataque final convencional com **+2 para acertar e +4 dano**, preservando Defesa, armadura, limiares, consequências e natureza do oponente; não matar automaticamente um imortal por vencer Momentum.
- NÃO aplicar rolagem de dano nas Trocas intermediárias.
- Ao terminar, arquivar/resumir o duelo e limpar estado temporário sem apagar histórico.

### 16.7 Janela de duelo — design

- ApplicationV2 própria, tema preto/vermelho; central e destacável, aproximadamente `1000 × 680px`.
- Dois painéis espelhados com retratos, nomes, competência selecionada, iniciativa-base, Prioridade, Momentum `[●●●●●]` e Tensão `[●●●●●●]`.
- Indicador “Troca N”; estado “Aguardando escolha A/B”, “Revelando”, “Resolvendo”, “Golpe Decisivo”, “Finalizado”.
- Botões das três posturas (Agressiva/Defensiva/Técnica), aposta 0/1/2; confirmação e travamento de escolha; permitir alterar apenas antes de confirmar.
- **Não mostrar escolhas secretas do adversário**; após as duas confirmações, revelar animação curta opcional (CSS sem atraso obrigatório).
- Rolar dados com card de resultado e lista de modificadores. Atualizar ao vivo para usuários conectados.
- Botão GM “Forçar continuar / Corrigir pontos / Encerrar / Resolver falha de conexão”.
- Se usuário desconectar, não travar indefinidamente; GM pode pausar ou resolver manualmente.
- Ativação do duelo por item no menu de token/ação da ficha, escolhendo dois participantes; nunca aceitar alvo ausente sem feedback.
- Manter histórico de Trocas legível e exportável para chat.

### 16.8 Segurança e sincronização

- Autoridade central GM; validar quem pode escolher pelo Actor e sessão.
- **Nunca executar mutação confiando em bônus/PM/estado enviados pelo cliente**; recomputar a partir dos Actors reais no GM.
- IDs de sessão e contador `stateVersion` para rejeitar comandos duplicados ou fora de ordem.
- Não armazenar escolhas secretas em campos `system` de documentos públicos.
- Evitar race conditions de dois cliques rápidos ou reconexão.
- Se não houver GM conectado, desabilitar iniciação/resolução multiplayer de duelo com mensagem clara, ou permitir somente modo local administrado pelo próprio GM, sem prometer sincronização multiplayer segura.

---

## 17. Cards de chat, logs e autorizações

### Cards mínimos

**Teste:** autor/ator, fórmula, faces, bônus discriminados, dificuldade, sucesso/falha, shifts.

**Ataque:** atacante, arma, alvo, alcance e modificadores, Defesa utilizada (quando revelável), acerto, shifts, rolagem de dano, dano total, consequência prevista, botão “Aplicar” para quem tem permissão.

**Consequência:** resultado do agravamento, slot liberado, Downed/estável/morrendo; detalhes de monstro secretos não devem ser expostos além do apropriado.

**Death Save:** dado individual, 1/20 crítico, marcadores e situação.

**Determinação:** custo, razão, saldo pós-gasto; sem revelar detalhes secretos de outros atores.

**Duelo:** postura e aposta reveladas somente no momento correto; resultado da Troca; Momentum/Tensão; Golpe Decisivo final.

### Permissões

- Proprietário do PC edita sua ficha e inicia rolagens de seu personagem.
- GM pode editar tudo.
- Ação que altera Actor **alheio** deve ser feita pelo dono autorizado ou por operação GM; nunca fazer update direto que falhará silenciosamente em jogadores comuns.
- Verificar `document.canUserModify(...)` / níveis de ownership antes de atualizar.
- Mostrar erro compreensível; nunca afirmar “aplicado” antes de confirmação da mutação.
- Modificadores ativos e efeitos de NPC secretos não devem ser revelados sem permissão.

---

## 18. Automação do combate do Foundry v13

### Combat Tracker

- Registrar fórmula de iniciativa + `getRollData` correto.
- Suportar Actors e tokens não vinculados e múltiplas cópias de NPCs.
- `combatResources` no contexto de combate: **atenção** a cópias de token; preferir armazenamento por Combatant/Token quando ação de instância e não por Actor mestre compartilhado.
- Reset automático de reação no início do próprio turno; controlar 1 ação e 1 movimento no turno do ator. Se não houver Combat ativo, permitir controle manual.
- Evitar atualizar PCs fora do combate por consequência de hooks de outro encontro.
- Resolver simultaneidade de iniciativa manualmente com orientação visual; não tentar criar múltiplos turnos no tracker padrão sem necessidade.

### Alvos / aplicação de consequências

- Ao clicar “Atacar”, usar alvos do Foundry e permitir escolha explícita se houver vários.
- Não aplicar consequências invisivelmente: apresentar prévia e botão de confirmação, e autorização correta.
- Ao ser aplicado, recalcular ficha alvo e refresh de HUD/abrir popup.
- Attack roll com sucesso automático? **Não**; resultado deve ser comparado à Defesa.
- Dano em ataques que erram só se GM acionar “rolar dano manual” e sem aplicação padrão.

### Distância e canvas

- As faixas NÃO derivam automaticamente de pixels/metragens do Foundry (jogo deliberadamente abstrato).
- Fornecer seletor manual e permitir GM rotular relações entre tokens; integração avançada com Canvas opcional pós-alpha.
- Engajamento é explícito e contextual; não deduzir apenas pela distância pixel.

---

## 19. Testes automatizados obrigatórios (lógica isolada)

Criar serviços puros testáveis por Node Test Runner ou Vitest, **sem exigir browser ou API Foundry**, usando adapters para dados/rolagens.

### Matemática

- Limiares para atributos 0: 6/9/12; atributos 3: 9/12/15.
- Defesa física Reflexos 0 = 9; Reflexos 3 = 12.
- Skill 0..5, atributo 0..3, erro de tentativa fora dos limites.
- `shifts` acerto empatado = 0; falha abaixo = não gera dano.
- Bônus por shifts 0,1,2,3,4,10 produz 0,1,2,3,3,3.
- Surpresa = exatamente +4 no dano, não na chance de acerto.
- Faixa uma além = -2; duas além inviável; mesma/menor sem penalidade.
- Flanco: 1=0, 2=+1, >=3=+2, apenas engaged melee.

### Ferimentos / slots

- Todos os 8 casos do item 12.
- Testar cadeia Leve → Moderada → Severa, mantendo tipos de dano e descrições.
- Queda ao preencher 3 slots.
- Uma Severa isolada não provoca Downed de PC saudável.
- Figurante Moderado com Leve não cai, com Moderado cai.
- Remover consequência específica não remove outras.
- Consequência mental e física ocupam slots comuns.
- Penalidades contextuais limitadas a -2.

### Death Saves e Determinação

- Natural1 soma 2 falhas; 10 soma 1 falha; 11 soma 1 sucesso; 20 soma 2 sucessos.
- 3 falhas morre, 3 sucessos estabiliza.
- Impedir rolar novamente em estado terminal sem reset explícito.
- PD não fica negativo, limite 3, gasto 2 reduz grau uma vez.
- Re-roll substitui resultado antes da finalização e não conta dados rejeitados.

### Dons

- Grau 1..5 produz 3/6/9/12/15 PM.
- Custos 1/3/6 das intensidades.
- Dom A não consome PM do Dom B.
- Ao remover Dom, Manifestações associadas não aparecem como órfãs ocultas.
- Bônus duplicados da mesma categoria não somam por padrão.
- Modificador limitado a escopo não afeta outros derivados.

### Duelos

- Jokenpô 3 relações e empate.
- Bids 0/1/2 e bônus corretos 0/2/4 na Troca e 0/1/2 na Prioridade.
- Tensão natural +1 por troca.
- Margem 1..2=1, 3..4=2, >=5=3 Momentum.
- Vantagem +2 concedida uma única vez ao alcançar 3; aplicada próxima Troca.
- Vitória por 5 Momentum verificada antes da exposição por Tensão 6.
- Exposição 6 quando não venceu gera Golpe Decisivo para outro.
- Exposição simultânea decidida por Troca/Prioridade/critério final.
- Duplo clique não executa duas Trocas; versão de sessão invalida comando antigo.
- Escolhas permanecem ocultas antes das duas confirmações.

---

## 20. Smoke tests reais na interface do Foundry — OBRIGATÓRIOS

No Foundry v13 local, com GM e pelo menos um usuário jogador em duas sessões:

1. Instalar sistema pelo diretório `Data/systems/echoes`; reiniciar Foundry; criar mundo Echoes; sem erro de manifest.
2. Criar PC, verificar **quatro e somente quatro abas** com nomes corretos; editar cada campo; fechar e reabrir; dados persistem.
3. Criar NPC Figurante, Relevante e Chefe; verificar editor simplificado; drag NPC a cena, criar dois tokens independentes.
4. Configurar PC Físico2, Reflexos2, Espírito1, Percepção3; conferir Iniciativa +5, Defesa Física11, Mental10, limiares Físicos 8/11/14 e Mentais 7/10/13.
5. Adicionar uma pistola, equipar, clicar Atacar, escolher alvo, rolar; verificar total, shifts e dados reais no card.
6. Repetir ataque com Armadura+2; conferir aumento da Defesa, **não subtração de dano**.
7. Marcar surpresa; dano incrementa +4; conferir apenas primeiro ataque configurado.
8. Aplicar ferimento físico Moderado; aplicar outro Moderado; conferir promoção para Severo liberando Moderado.
9. Aplicar consequências mental/física; verificar slots compartilhados e Downed correto.
10. Usar botão recuperar em slot; fechar/reabrir e conferir.
11. Usar Determinação: rerrolar teste, gastar 2 para reduzir consequência iminente, restaurar sessão; verificar saldo e log.
12. Death Saves: forçar rolagens em modo teste com resultados 1/10/11/20; conferir contadores, morte/estabilização; testar medicina.
13. Criar dois Dons completos com os campos exigidos; criar 2+ Manifestações por Dom; editar nome/preço/ativação; fechar e reabrir; confirmar associações e PM corretos.
14. Aplicar Manifestação passiva +2 Defesa Física, desativá-la, verificar defesa atualiza e não duplica bônus.
15. Adicionar 2 tokens aliados engajados; conferir +1; 3 aliados +2; remover engajamento e conferir bônus.
16. Ataque de oportunidade consome uma Reação; segundo ataque na mesma rodada é bloqueado; recuo seguro não provoca.
17. Corrida move até duas faixas **totais**, sem extrapolar movimento normal.
18. Iniciar Duelo entre PC jogador e NPC/PC. Cada um escolhe postura/aposta secretamente; usuário não vê escolhas contrárias; resultado simultâneo; 5 Momentum/6 Tensão resolvem conforme regra.
19. Desconectar um jogador durante duelo; GM continua conseguindo cancelar/recuperar sem estado preso.
20. Recarregar o browser durante ficha aberta e após combate; confirmar persistência e ausência de exceções no Console.
21. Conferir que abrir ficha de jogador não exibe informações secretas de NPC no chat.
22. Testar janela 720px de largura, scroll/tab, contraste; sem conteúdo sobreposto, campos cortados ou botões inacessíveis.
23. Exportar/importar PC com múltiplos Dons; verificar que referências de Manifestações são restauradas.
24. Salvar sistema em git e documentar como gerar ZIP e instalá-lo manualmente.

**Critério de aceite:** todos os itens obrigatórios testados e registrados com “passou/não passou/pendente”; nunca afirmar “100% funcional” apenas porque o JavaScript compila.

---

## 21. Fases de implementação (ordem mandatória sugerida)

### Fase A — Esqueleto executável

- Scaffold `system.json`, scripts, estilos, tradução, registro Actor/Item e modelos tipados.
- Duas fichas abrem sem erro; personagem com quatro abas visíveis e estilos iniciais.
- README e smoke test básico.

**Pronto quando:** Mundo Foundry com sistema `echoes` inicia e salva PC/NPC.

### Fase B — Ficha PC e dados

- Atributos, 15 Skills, rolagens, dificuldades, cabeçalho (PD, defesas, limiares, consequências).
- Criador com 7/18 pontos, checagem de limites. Persistência de todos os campos.
- Cards de teste no chat.

**Pronto quando:** pode-se rolar e editar um PC inteiramente pelo UI.

### Fase C — NPC e Inventário

- Ficha NPC compacta e categorias Figurante/Relevante/Chefe.
- ItemSheetV2 para arma/armadura/equipamento, embedded CRUD e drag-and-drop.
- Ataque com alvo e cálculo de dano; armaduras e alcance.

**Pronto quando:** PC e NPC se atacam e cards ficam corretos.

### Fase D — Consequências, Determinação, Death Save

- Agravamento, Downed, recuperações com botões, PD, médico, Death Save.
- Atualizações autorizadas multiplayer, prevenção de dupla aplicação.

**Pronto quando:** sequência completa ataque → consequência → Downed → morte/estabilização funciona.

### Fase E — Dons completos

- Múltiplos `gift` e `manifestation` associados, campos completos, PM, serviços de efeito, bônus convencionais e botões.
- Suporte a descrições narrativas livres e efeitos manualmente adjudicados.

**Pronto quando:** Superforça + Supervelocidade independentes funcionam na mesma ficha.

### Fase F — Tática e iniciativa

- Combat Tracker, economia ações, reações, ataques de oportunidade, movimento abstrato, Engajamento, flanco, logs, GM overrides.

**Pronto quando:** três tokens aliados cercam monstro, aplicam +2 corretamente e usam Reações.

### Fase G — Duelo dedicado

- Engine puro testado, ApplicationV2, sockets/GM autoridade, escolhas ocultas, apostas, prioridade, jokenpô, Tensão, Momentum, golpe decisivo.

**Pronto quando:** dois browsers em usuários distintos concluem duelo sem vazar apostas/posturas e sem bloqueio em reconexão.

### Fase H — Estabilização e release Alpha

- Testar todos fluxos, corrigir erros, documentação, `0.1.0` real, migração de dados e pacote ZIP instalável.
- Criar Compêndio inicial opcional com os exemplos de armas e Dons. Não atrasar Alpha por conteúdo extenso.

---

## 22. Convenções de código e robustez

- JSDoc ou TypeScript com configuração simples, mas gerar JavaScript/ESM compatível com v13. Não exigir build complexo sem necessidade.
- Arquivos/services pequenos e funções puras de regras: `calculateDefense`, `calculateThresholds`, `calculateHit`, `calculateDamage`, `classifyConsequence`, `applyConsequence`, `resolveDeathSave`, `getApplicableModifiers`, `getFlankBonus`, `resolveDuelExchange`.
- Sem `eval`, `Function()` ou strings JS arbitrárias para automatizar Dons. Efeitos têm `effectType` **whitelistado** e dados validados. Fórmulas de dados validada pelo motor `Roll` e preferencialmente modelos/limites seguros.
- Estado de UI separado de estado de regras e dados persistidos. Dados temporários de dialogs não sobrescrevem a ficha antes de confirmar.
- Toda alteração em Actor/Item: autorização, snapshot/previsão de mudança, update, tratamento de erro e feedback.
- Concurrency: chamadas simultâneas de consequência/PM/duelo devem ser serializadas por autoridade GM ou detectar conflito de versão. Não aplicar o mesmo ataque duas vezes com duplo clique.
- Os campos numéricos editáveis têm `min/max/step`, validação e mensagens de erro.
- Localização integral via `lang/pt-BR.json`; IDs de programa não dependem do idioma.
- CSS encapsulado com prefixo `.echoes-...` para evitar conflitar com janelas/estilos core e outros módulos.
- Evitar dependências obrigatórias de módulos terceiros. Integrações opcionais só após núcleo funcional.
- Dados de teste e overrides do GM jamais passam a ser conteúdo público ou efeitos permanentes por acidente.
- Adicionar `dataVersion`/migração de schema para poder evoluir após Alpha sem corromper fichas.
- Documentar os pontos experimentais e registrar alterações de balanceamento no `CHANGELOG.md`.

---

## 23. DECISÕES CONFIRMADAS vs parâmetros de protótipo

### Confirmado pelo design do jogo

- 2d6 + Atributo + Skill; atributos 0..3; Skills 0..5; cinco atributos e quinze Skills listadas.
- Defesa Física = esquiva, Defesa Mental; sem rolagem defensiva convencional.
- Defesa baseada em `9 + Reflexos` e `9 + Espírito` como fórmula atualmente adotada.
- Iniciativa 2d6 + Reflexos + Percepção; poderes podem ampliar e conceder ações extras.
- Armas têm rolagem de dano; Atributo ofensivo somado ao dano; armadura adiciona Defesa.
- Sem HP e sem Stress; seis limiares, três slots de consequência **compartilhados**.
- Fórmulas de limiar: 6/9/12 + Físico ou Espírito.
- Agravamento movimenta consequência existente para cima e libera slot; Downed por três slots ou Severa sobre Severa.
- Death Save puro 1d20, 1–10 falha/11–20 sucesso, 1 natural 2 falhas, 20 natural 2 sucessos, 3 termina.
- Surpresa +4 no dano.
- Economia: 1 Principal + 1 Movimento + 1 Reação; corrida 2 faixas totais, recuo seguro consome ação.
- Ataque de oportunidade e flanco +1 dupla / +2 trio ou mais.
- Cinco faixas abstratas e alcance efetivo com -2 uma faixa acima.
- Ficha PC quatro abas **Bio / Atributos e Skills / Dons / Inventário**.
- Ficha NPC simplificada; Figurantes podem exigir consequência Leve, Moderada ou Severa.
- Dons múltiplos, cada um com **todos** os campos Conceito, Domínio, Ativação, Alcance, Duração, Limitações, Preço e Manifestações.
- Liberdade narrativa; biblioteca de efeitos e progressão multidimensional.
- Duelo 1.0 aprovado como protótipo, com interface separada no Foundry.

### Padrões ainda experimentais/ajustáveis sem alterar arquitetura

- Bônus de dano por Shifts máximo +3.
- Dificuldades 7/10/13/16/19/22.
- Criação 7 pontos de Atributo + 18 de Skill, uma Skill até 4 na criação.
- Determinação 3 PD, efeitos e custos especificados.
- Armaduras +0..+3 e teto de empilhamento.
- Dados exatos de todas as armas e eventuais +1 em faca/pistola.
- Custo de PM das dimensões, 1/3/6 por intensidade e ativação especial.
- Medicina para estabilizar = 13.
- Suporte a ações extras, immunidades, invocações, condições especiais complexas.
- Dano Devastador (Severo+6) **não aprovado; DESLIGADO/não implementar como regra básica**.

**Se houver contradição entre um detalhe técnico provisório e uma decisão de design confirmada, priorizar a decisão confirmada.** Encaminhar divergência para configuração ou comentário `TODO: DESIGN`, mas entregar código operacional com default explícito.

---

## 24. INSTRUÇÕES FINAIS PARA O ANTIGRAVITY

1. Leia todo este arquivo antes de escrever código.
2. Inspecione repositório existente; caso vazio, inicie `echoes` do zero.
3. Consulte documentação oficial v13 nos links; não assuma sintaxe de outras versões.
4. Crie `AGENTS.md` resumindo decisões e padrões do projeto, para manter consistência nas próximas tarefas.
5. Planeje em fases A–H e execute somente uma fase por incremento revisável, sem quebrar as anteriores.
6. Entregue um sistema **de verdade**, não HTML de demonstração isolado.
7. Ao concluir cada fase, execute testes possíveis, registre `PASS/FAIL/PENDENTE` e indique exatamente os arquivos criados/alterados.
8. Se não houver Foundry rodando, não afirme que validou no aplicativo: crie testes isolados e forneça passos de validação manual.
9. Não use placeholders silenciosos; funções não implementadas devem ser identificadas como “manual / pendente”, sem botão inerte.
10. Priorize funcionalidade e persistência, depois polimento visual; preserve o tema preto e vermelho desde a Fase A.

**Definição de sucesso do Alpha:** instalar sistema Echoes no Foundry v13, criar PC de quatro abas, criar NPC simplificado, adicionar dois Dons completos e manifestações, equipar arma/armadura, rolar iniciativa/ataques, aplicar ferimento e agravamento, gastar PD, estabilizar com Death Save, usar reação/flanco/alcance abstrato, realizar duelo em janela própria, e persistir tudo corretamente sem erros graves ou vazamento de escolhas secretas.
