# AGENTS.md — Diretrizes de Engenharia para Echoes (Foundry VTT v14)

## Fonte de Verdade
- O documento de requisitos, regras, interface, modelos e fases A–H é [`Echoes_Foundry_v13_Antigravity_SPEC.md`](./Echoes_Foundry_v13_Antigravity_SPEC.md) na raiz do repositório, **com plataforma técnica migrada para Foundry VTT v14 (14.371)** após a conclusão da Fase C.
- Em caso de conflito entre um parâmetro experimental de protótipo e uma decisão confirmada de design (seção 23 da SPEC), priorizar a decisão confirmada e registrar qualquer divergência em `module/constants.mjs` ou `TODO: DESIGN`.

## Alvo Técnico Obrigatório: Foundry VTT v14 (14.371)
- **Foundry VTT v14.** Não usar APIs removidas/obsoletas de v12 ou v13 (`CONFIG.Dice.rollModes`, `core.rollMode`, `ChatMessage.applyRollMode`, `ChatMessage.user`, `MeasuredTemplate` legado, `keepId: true` sobre documentos existentes).
- **Sistema nativo (`id: "echoes"`):** nunca transformar em módulo de outro sistema, macro ou protótipo HTML isolado.
- **Manifest:** `system.json` na raiz usando `compatibility: { minimum: "14", verified: "14" }`, `documentTypes` (sem `template.json` legado), `esmodules`, `styles`, `languages`, `socket: true` e `initiative`.
- **DataModels:** estender `foundry.abstract.TypeDataModel` com `foundry.data.fields` e registrar em `CONFIG.Actor.dataModels` e `CONFIG.Item.dataModels` no hook `init`. Não usar `ObjectField` indiscriminadamente.
- **Document classes:** `EchoesActor extends foundry.documents.Actor` e `EchoesItem extends foundry.documents.Item` registradas em `CONFIG.Actor.documentClass` e `CONFIG.Item.documentClass`.
- **Rolagens e Chat v14:** usar `foundry.dice.Roll`, `CONFIG.ChatMessage.modes`, `game.settings.get("core", "messageMode")`, `ChatMessage#applyMode(mode)` e `author: game.user.id` (centralizados em `module/services/chat.mjs`).
- **Sheets e Apps:** usar `foundry.applications.api.HandlebarsApplicationMixin` sobre `foundry.applications.sheets.ActorSheetV2`, `foundry.applications.sheets.ItemSheetV2` e `foundry.applications.api.ApplicationV2`, com `async _onRender(context, options)` e `foundry.applications.apps.FilePicker.implementation`.
- **Active Effects V2 e Template Regions:** compatível com Active Effects V2; não usar `MeasuredTemplate` legado (usar Template Regions / Scene Regions quando recursos espaciais forem necessários).
- **Registro de sheets:** usar `foundry.applications.apps.DocumentSheetConfig.registerSheet` (e `unregisterSheet` para desregistrar folhas core padrão quando apropriado).
- **Templates:** usar `PARTS` declarativo + `foundry.applications.handlebars.loadTemplates` para parciais. Não usar `loadTemplates` global legado.
- **DOM e Eventos:** usar DOM nativo (`HTMLElement`, `querySelector`) e `DEFAULT_OPTIONS.actions` com `data-action`. Nunca usar jQuery, `ActorSheet` V1, `FormApplication` ou `data.data`.
- **Persistência:** sempre persistir via `document.update(...)`, `submitOnChange: true`, `createEmbeddedDocuments`, `updateEmbeddedDocuments`, `deleteEmbeddedDocuments` ou flags. Nunca mutar `actor.system` esperando salvamento automático.
- **Derivados:** calcular em `prepareDerivedData()` sem sobrescrever `_source` / valores-fonte.

## IDs Canônicos (Independentes de Tradução)
- **Actor types:** `character`, `npc`.
- **Item types:** `weapon`, `armor`, `gear`, `gift`, `manifestation`.
- **Atributos (0..3):** `physical`, `reflexes`, `intellect`, `presence`, `spirit`.
- **Skills (0..5):** `athletics`, `unarmed`, `melee`, `ranged`, `stealth`, `perception`, `investigation`, `technology`, `medicine`, `knowledge`, `influence`, `deception`, `channeling`, `survival`, `piloting`.
- **Tipos de dano:** `physical`, `mental`.
- **Consequências (3 slots compartilhados):** `light`, `moderate`, `severe`.
- **Distâncias abstratas:** `immediate`, `short`, `medium`, `long`, `veryLong`.
- **Categorias NPC:** `extra`, `relevant`, `boss`.
- **Posturas de duelo:** `aggressive`, `defensive`, `technical`; **Apostas:** `0`, `1`, `2`.

## Invariantes de Regras e Interface
- **Tema:** preto (`#0b0c0f`), grafite (`#14161b` / `#1c1f26`) e vermelho-sangue (`#b51f30` / `#e03849`), estética MI13/C.O.P.S. Todo CSS deve usar prefixo `.echoes-...`.
- **Idioma:** toda a interface em Português do Brasil via `lang/pt-BR.json`.
- **Ficha PC:** **exatamente 4 abas principais**, nesta ordem: `Bio`, `Atributos e Skills`, `Dons`, `Inventário`. Nunca criar uma 5ª aba principal (como "Combate" ou "Consequências").
- **Cabeçalho permanente PC:** Retrato, Nome, Classe/Divisão, Pontos de Determinação (PD 0..3), Estado da Rodada (Ação/Movimento/Reação), Iniciativa, Defesa Física e Mental, 6 Limiares (Físicos L/M/S e Mentais L/M/S), 3 Slots compartilhados de Consequência e estado Downed / Death Save.
- **Sem HP e sem Stress:** jamais introduzir barras de vida ou stress.
- **Ficha NPC:** compacta e separada (~660×690px), sem exigir 5 atributos e 15 skills; usa bônus prontos, Defesas, 6 limiares editáveis, categoria (`extra`/`relevant`/`boss`) e resistência do figurante (`light`/`moderate`/`severe`).
- **Dons múltiplos:** sem limite de quantidade nem custo universal por Dom adicional. Cada Dom (`gift`) exibe e persiste todos os campos: Nome, Origem, Conceito, Domínio, Ativação, Alcance, Duração, Limitações, Preço, Grau (1..5), PM (`3 × Grau`, gastos, livres) e lista de Manifestações.
- **Manifestações:** itens embutidos irmãos no mesmo `Actor`, vinculados ao Dom por `system.giftId`.
- **Sem botões inertes silenciosos:** todo botão deve executar sua ação real ou estar explicitamente desabilitado/rotulado indicando a fase em que será implementado.
- **Segurança:** nunca usar `eval()` ou `Function()`. Efeitos de Manifestações usam `effectType` em whitelist.

## Arquitetura e Fases
- Regras de domínio devem viver em funções puras dentro de `module/services/` (testáveis fora do Foundry) e constantes experimentais em `module/constants.mjs`.
- Seguir estritamente a ordem incremental das fases:
  - **Fase A:** Esqueleto executável (manifest, DataModels, Documents, ActorSheetV2/ItemSheetV2, 4 abas PC, NPC compacto, CSS tema, validação e checklist).
  - **Fase B:** Rolagens 2d6, dificuldades, criador 7/18, cards de teste no chat.
  - **Fase C:** Fluxo completo NPC + Inventário, ataques, dano, armaduras e alcance.
  - **Fase D:** Consequências, agravamento em cadeia, Downed, Determinação (PD), Death Saves e Medicina.
  - **Fase E:** Sistema completo de Dons e Manifestações (cálculo de PM, efeitos quantitativos automáticos, permissões narrativas).
  - **Fase F:** Combat Tracker, economia de ações, reações, ataques de oportunidade, engajamento e flanco.
  - **Fase G:** Engine e ApplicationV2 dedicada de Duelos (escolhas secretas, GM autoridade, Jokenpô, Tensão, Momentum, Golpe Decisivo).
  - **Fase H:** Estabilização, compêndios iniciais, migração de schema e pacote ZIP Alpha `0.1.0`.

## Verificação Obrigatória ao Final de Cada Fase
1. Executar todos os testes automatizados disponíveis no ambiente.
2. Reportar honestamente `PASS / FAIL / PENDENTE` — nunca declarar "testado no Foundry" sem execução real em instância Foundry v13.
3. Listar arquivos criados/alterados e eventuais limitações/pendências antes de avançar de fase.
