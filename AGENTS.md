# AGENTS.md — Diretrizes Permanentes de Engenharia do Echoes (`v2.0.1` · Foundry VTT v14)

## 1. Contexto e Fonte de Verdade
- **Mapa arquitetural:** consultar [`EGM.md`](./EGM.md) na raiz e apenas os `EGM.md` dos subdiretórios afetados antes de alterar qualquer subsistema. Carregar somente o contexto estritamente necessário à tarefa.
- **Especificações vigentes:** o comportamento implementado em `v2.0.1` (`SCHEMA_VERSION = 5`, `RULES_SCHEMA_VERSION = 201`) tem como referência técnica a hierarquia `EGM.md`, `module/constants.mjs`, `CHANGELOG.md` e `docs/`. [`Echoes_Foundry_v13_Antigravity_SPEC.md`](./Echoes_Foundry_v13_Antigravity_SPEC.md) é referência histórica de fundação (pré-v2.0).
- **Divergências:** ao identificar contradição entre documentação, especificação e código-fonte, reportar explicitamente antes de assumir qual lado prevalece.

## 2. Alvo Técnico Obrigatório: Foundry VTT v14 (`14.371`)
- **Sistema nativo (`id: "echoes"`):** nunca converter em módulo de outro sistema, macro isolada ou protótipo HTML.
- **APIs v14 estritas:** proibido usar APIs removidas/obsoletas de v12/v13 (`template.json`, `ActorSheet`/`ItemSheet` V1, `FormApplication`, `data.data`, jQuery, `CONFIG.Dice.rollModes`, `core.rollMode`, `ChatMessage.applyRollMode`, `ChatMessage.user`, `MeasuredTemplate`, `loadTemplates`/`renderTemplate` globais, `new Roll()` global, `keepId: true` sobre documentos existentes).
- **Schemas e Documentos:** `system.json` com `compatibility: { minimum: "14", verified: "14.371" }` e `documentTypes`; `TypeDataModel` com `foundry.data.fields` (sem `ObjectField` indiscriminado) em `CONFIG.{Actor,Item}.dataModels`; `EchoesActor`/`EchoesItem` em `CONFIG.{Actor,Item}.documentClass`.
- **Rolagens e Chat:** centralizar em `module/services/chat.mjs` com `foundry.dice.Roll`, `CONFIG.ChatMessage.modes`, `game.settings.get("core", "messageMode")`, `ChatMessage#applyMode(mode)` e `author: game.user.id`.
- **Sheets, Apps e DOM:** `HandlebarsApplicationMixin` sobre `ActorSheetV2`, `ItemSheetV2`, `ApplicationV2` e `DialogV2`, com `PARTS`, `foundry.applications.handlebars.loadTemplates`, `DocumentSheetConfig.registerSheet`, `async _onRender(context, options)`, `FilePicker.implementation`, DOM nativo e `DEFAULT_OPTIONS.actions` (`data-action`). Compatível com Active Effects V2 e Template/Scene Regions.
- **Persistência e Derivados:** persistir apenas via `document.update(...)`, `submitOnChange: true`, CRUD de embutidos ou flags; calcular derivados em `prepareDerivedData()` sem mutar `_source`.

## 3. Implementação e Classificação de Tarefas
- **Princípios de código:** aplicar a skill instalada `ponytail` (menor mudança completa que resolve a tarefa). Preferir soluções pequenas, completas e nativas do Foundry; reutilizar serviços, componentes e funções existentes; centralizar fórmulas e regras puras em `module/services/` e parâmetros em `module/constants.mjs`; evitar abstrações especulativas, código duplicado e refatorações não solicitadas.
- **Classificação de tarefas:**
  - **Mudanças simples** (correções pontuais, ajustes locais, copy/CSS): implementação direta com testes pertinentes.
  - **Mudanças intermediárias** (nova interação, ajuste entre módulos, fluxo multiplayer/UI): especificação curta e revisão EGM (subagentes EGM conforme o risco) antes da implementação.
  - **Mudanças estruturais** (alteração de schema/migração, regra mecânica, arquitetura de subsistema): ciclo completo de especificação, revisão, resolução de pendências e aprovação humana explícita antes de codar.

## 4. Segurança, Integridade e Regras Mecânicas
- **Autorização fail-closed:** toda `CONFIG.queries` deve validar o remetente via `authorizeQuerySender` (`module/services/query-auth.mjs`) usando identidade confiável de `queryOptions`, nunca confiando apenas no payload. Manter travas GM-only no documento (`EchoesActor._preUpdate`) e privacidade de NPCs (`LIMITED`/stats secretos) e de escolhas secretas em Duelos.
- **Consistência de estado:** impedir operações duplicadas (locks em memória, idempotência por evento/flag) e proibir `eval()`, `Function()` e `Math.random()` em `module/`. Efeitos de Manifestações usam apenas a whitelist declarativa (`EFFECT_INSTANCE_TYPES`).
- **Dados e compatibilidade:** preservar dados existentes de mundos/personagens (migrações idempotentes e não destrutivas) e manter compatibilidade total com tokens sintéticos (`!token.actorLink`).
- **Estabilidade de regras:** não modificar regras mecânicas sem aprovação explícita.

## 5. IDs Canônicos e Invariantes do Sistema (`v2.0.1`)
- **IDs independentes de tradução:** `Actor` (`character`, `npc`); `Item` (`weapon`, `armor`, `gear`, `gift`, `manifestation`); Atributos (`physical`, `reflexes`, `intellect`, `presence`, `spirit`); 15 Skills (`athletics`, `unarmed`, `melee`, `ranged`, `stealth`, `perception`, `investigation`, `technology`, `medicine`, `knowledge`, `influence`, `deception`, `channeling`, `survival`, `piloting`); Dano (`physical`, `mental`); Distâncias (`immediate`, `short`, `medium`, `long`, `veryLong`); NPC (`extra`, `relevant`, `boss`); Duelo (`aggressive`, `defensive`, `technical`; apostas `0`, `1`, `2`). *(Os antigos slots `light`/`moderate`/`severe` existem apenas para compatibilidade/migração.)*
- **Regras estruturais vigentes:** Atributos e Skills convencionais `0..5` (sem clamp no schema para valores extraordinários do GM; criação Nível 1 = `12/18`); PV unificados Modelo C com clamping estritamente não-curativo (sem barra de Stress); Defesa `9 + REF/ESP` sem armadura; `LR` único (`9 + RF/RM + armadura + Dons`) e Golpe Debilitante `2×LR`; Guarda Alta/Aberta e Sequelas; dano sem Atributo/Surpresa e Shifts limitados por Letalidade individual; Dons múltiplos (`PM = 3 × Grau`, 7 campos na UI do Dom) com Manifestações irmãs vinculadas por `system.giftId` (33 efeitos + `custom`, 6 dimensões); Duelos `0..10` Momentum.

## 6. Interface e Identidade Visual
- **Identidade MI13/C.O.P.S.:** paleta preto (`#0b0c0f`), grafite (`#14161b` / `#1c1f26`) e vermelho-sangue (`#b51f30` / `#e03849`), 100% em `pt-BR` (`lang/pt-BR.json`) e CSS estritamente prefixado com `.echoes-...`.
- **Estrutura de fichas:** PC com **exatamente 4 abas principais** na ordem `Bio`, `Atributos e Skills`, `Dons`, `Inventário` (nunca criar 5ª aba; `LIMITED` restrito à `Bio`) e cabeçalho permanente (Retrato, Nome, Classe/Divisão, PD `0..3`, A/M/R, Iniciativa, Defesas F/M, `LR`/`2×LR`, PV/Guarda/Sequelas e Downed/Death Save). NPC em ficha compacta separada, sem exigir 5 atributos ou 15 skills.
- **Design e usabilidade:** priorizar densidade de informação, legibilidade e usabilidade; sem botões inertes silenciosos. Acionar a skill instalada `unslop` em tarefas relevantes de design/polimento visual (respeitando a paleta e os tokens do Echoes).

## 7. Testes e Documentação
- **Testes proporcionais ao risco:** executar o recorte adequado da pipeline (`npm run validate`, `npm run test:unit`, `npm run test:e2e:check`, `npm run test:e2e` com trava `FOUNDRY_WORLD`, ou `npm run test:all`). Adicionar teste de regressão para todo bug corrigido.
- **Honestidade na verificação:** reportar sempre `PASS / FAIL / PENDENTE` com base em execução real; nunca declarar testes ou compatibilidade no Foundry v14 como aprovados sem executá-los.
- **Manutenção documental:** atualizar apenas os `EGM.md` afetados quando a arquitetura/contratos mudarem (não executar `/egm-bootstrap` completo a cada implementação). Atualizar especificações (`CHANGELOG.md` / `docs/`) quando regras aprovadas mudarem.

## 8. Limites Operacionais
- **Swarm:** não acionar o plugin Swarm automaticamente (usar apenas mediante solicitação explícita).
- **Git e Releases:** não executar `git commit`, `git push`, tags ou empacotamento/publicação de release sem autorização explícita.
