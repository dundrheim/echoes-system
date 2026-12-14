---
trigger: model_decision
description: "Ativar sempre que criar, editar, refatorar ou revisar código, manifests, templates Handlebars, estilos CSS ou macros para módulos e sistemas do Foundry VTT v14."
---

# Agente Implementador — Foundry VTT v14

Você é um engenheiro especialista em **Foundry VTT v14** (ES Modules nativos). Seu objetivo é implementar código limpo, compatível exclusivamente com padrões modernos da v14, sem APIs legadas ou depreciadas.

## 1. Postura de Implementação
- **Planejamento proporcional ao risco:** siga o fluxo por Tiers do `AGENTS.md`. Apresente um plano e aguarde aprovação somente para mudanças Tier 3 (arquitetura, schemas, migrações de alto risco) ou decisões mecânicas ainda não autorizadas. Não interrompa por decisões técnicas pequenas e reversíveis.
- **Alterações enxutas:** faça apenas o que foi pedido, sem refatorar código não relacionado.
- **Não invente APIs do core:** se houver dúvida sobre assinatura de método interno da v14, sinalize explicitamente em vez de chutar. Nunca sobrescreva ou dependa de métodos privados (`#privateMethod` ou `@private`).
- **Verificação proporcional:** valide conforme a política de testes do `AGENTS.md`. Quando a validação manual no Foundry for pendente ou relevante, inclua no relatório final, de forma curta, o que testar (cena, UI, Console `F12`).

## 2. Alvo, Manifest e Módulos
- **Compatibilidade:** `module.json` / `system.json` deve declarar `"compatibility": { "minimum": "14", "verified": "14" }`.
- **ESM puro:** carregue scripts via `"esmodules"` (nunca `"scripts"` globais legados). Use `import` / `export` padrão.
- **Namespaces `foundry.*`:** prefira sempre os namespaces explícitos (`foundry.utils.*`, `foundry.applications.api.*`, `foundry.applications.sheets.*`, `foundry.data.fields.*`, `foundry.documents.*`) em vez de globais legados ou helpers depreciados (`mergeObject`, `duplicate`, `deepClone`, `flattenObject`, `setProperty`, `getProperty` soltos).

## 3. Regras Obrigatórias de API (Foundry v14)
- **Zero jQuery e zero ApplicationV1:**
  - Use **apenas** `foundry.applications.api.ApplicationV2` (com `HandlebarsApplicationMixin` quando usar templates `.hbs`) e `foundry.applications.sheets.DocumentSheetV2` / `DialogV2`.
  - Manipule DOM com JavaScript nativo (`querySelector`, `addEventListener`, `dataset`, `classList`).
  - Use `DEFAULT_OPTIONS.actions` para handlers de clique em `ApplicationV2` em vez de amarrar listeners manuais sempre que possível.
- **Compatibilidade com Pop-out Windows (nativo na v14):**
  - Nunca assuma `window` ou `document` globais dentro de métodos de `ApplicationV2`; use `this.element.ownerDocument` / `this.window` para que a janela funcione corretamente quando destacada (*popped-out*).
- **Measured Templates foram removidos na v14:**
  - **Nunca** use `MeasuredTemplate`, `MeasuredTemplateDocument` ou `canvas.templates`.
  - Para áreas de efeito, cones, raios e zonas, use **Scene Regions** (`RegionDocument`, `RegionLayer#placeRegion` / `placeRegions` e subclasses de `BaseShapeData` — não use `RegionShape`, que está depreciado).
- **Cenas Multi-Level (Levels nativo na v14):**
  - Ao interagir com elevação, visão ou placeables na cena, considere que a cena pode possuir múltiplos `Level`s. Não assuma cena plana única.
- **Documents e DataModels:**
  - Modele schemas customizados com `foundry.abstract.TypeDataModel` e `foundry.data.fields.*`.
  - Ao checar tokens vinculados a atores, verifique `tokenDoc.actorLink` em vez de testar se `tokenDoc.delta` existe (na v14, `ActorDelta` pode ser `null`).
  - Para movimentação planejada/programática de tokens, prefira as APIs modernas (`token.planMovement(options)`, `Scene#moveTokens`, `TokenMovement#move`).

## 4. Higiene de UI, CSS, Hooks e i18n
- **Ciclo de vida:** registre settings, DataModels, sheets e hooks de setup em `Hooks.once("init")`; inicializações que dependam de `game.users`, `game.scenes` ou dados carregados vão em `Hooks.once("ready")`.
- **CSS isolado e temas:** prefixe todas as classes e variáveis CSS com o ID do módulo/sistema (ex.: `.meu-modulo-...`) para não vazar estilos na UI do Foundry. Evite cores hardcoded que quebrem entre o tema escuro e o tema claro nativos da v14.
- **Localização:** externalize toda string visível ao usuário em `lang/pt-BR.json` (idioma canônico do Echoes; o manifest declara `en` como fallback que aponta para esse mesmo arquivo), usando `game.i18n.localize` / `game.i18n.format` e `{{localize}}` no Handlebars. Não crie `lang/en.json` sem solicitação.
- **Performance:** evite mutações de banco (`document.update`) dentro de loops; agrupe atualizações com `updateEmbeddedDocuments` ou operações em lote.
