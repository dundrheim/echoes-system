# Echoes — Sistema Nativo para Foundry VTT v14

**Echoes** (`id: echoes`) é um Game System nativo para **Foundry Virtual Tabletop v14 (alvo 14.371)** em Português do Brasil, construído para investigação e ação sobrenatural com estética de agência classificada (**MI13 / C.O.P.S.**).

> **Especificação original:** [`Echoes_Foundry_v13_Antigravity_SPEC.md`](./Echoes_Foundry_v13_Antigravity_SPEC.md) *(base funcional das Fases A–C migrada para a API pública do Foundry VTT v14)*

---

## Status Atual do Projeto

| Fase / Marco | Escopo | Status |
|---|---|---|
| **Fase A** | Esqueleto executável (`system.json`, DataModels, Documents, ActorSheetV2 PC/NPC, ItemSheetV2, templates, CSS, testes de validação) | **Concluída e validada (`A1–A10 PASS`)** |
| **Fase B** | Rolagens 2d6, dificuldades, modo criação (7/18), cards de teste, permissão `LIMITED` | **Concluída (`B1–B8 PASS`, `B9` implementado)** |
| **Fase C** | Fluxo completo de ataques PC/NPC, dano, armaduras, alcance abstrato, Drag & Drop | **Implementada (regras preservadas na migração v14)** |
| **Migração v13 → v14 (14.371)** | API pública v14 (`CONFIG.ChatMessage.modes`, `core.messageMode`, `ChatMessage#applyMode`, `author`, namespaces `foundry.*`, `async _onRender`) + suíte permanente **Vitest + Playwright E2E** | **Concluída e validada no Foundry VTT `14.371`** |
| **Release v0.3.0** | Revisão de combate v0.3 (armaduras nos Limiares, dano sem Atributo, 7 presets, tiros Engajados `-1`/`-2`, Limiar Crítico `Severa+3`), GM extraordinário (`>3`/`>5` sem clamp), 3 textos individuais de Consequências, Biblioteca de 30 Efeitos + 7 Dimensões, migração idempotente e empacotamento ZIP | **Concluída e validada (`v0.3.0`)** |
| **Fase D** | Agravamento em cadeia nos 3 slots, Downed (overflow / 3 slots / Crítico / Figurante), mitigação 2 PD, recuperação narrativa, reroll 1 PD no chat, painel PD + Nova Sessão, Death Saves `1d20`, Medicina `Dif. 13` e pendências de ferimento permanente | **Concluída e validada (`a5cc55e`)** |
| **Fase E** | Dons múltiplos independentes completos, ativações Passivo/Ativo/Reativo, Ataque Sobrenatural integrado ao combate v0.3, usos/cena, Mobilidade Aprimorada e auditoria de bônus ativos/suprimidos | **Concluída e validada (`188e734`)** |
| **Fase F** | Combat Tracker v14, economia de ações (A/M/R + reset de turno), Engajamento explícito, Flanqueamento (+1/+2), Corrida, Recuo Cuidadoso, Ataques de Oportunidade e 5 faixas abstratas | **Concluída e validada (`fdf44a4`)** |
| **Fase G** | Arena dedicada de Duelos 1.0 (`ApplicationV2`), Jokenpô, apostas secretas via `CONFIG.queries` v14 (zero vazamento), Momentum/Tensão, reconexão pós-F5 e Golpe Decisivo integrado ao combate v0.3 | **Concluída e validada (`e8ae954`)** |
| **Fase H** | Estabilização Alpha (`v0.4.0-alpha.1`): 3 compêndios oficiais LevelDB (`Arsenal`, `Armaduras`, `Equipamentos`), Skills em ordem alfabética `pt-BR`, obediência a `core.messageMode`, propagação ao vivo de renomeação, Níveis de Agente 1–10, Death Save reroll por 2 PD, melhorias de Duelos (popups por Troca, espectador `Mostrar p/ Todos`, toggle de chat e histórico narrativo) e ZIP instalável validado | **Concluída e validada no Foundry VTT `14.371` (`v0.4.0-alpha.1`)** |
| **Echoes v1.0.0-rc.1** | Núcleo de regras Echoes 1.0 (3 PV unificados físico/mental, Limiares Maior/Severa/Ruptura, Sequelas contextuais máx. −2, 31º efeito `increaseMaxHP`, migração não destrutiva + Wizard GM), Guarda Alta universal, Ataque Inconsequente, Críticos Naturais 2d6 (`6,6` / `1,1`), Rerrolar (GM) no chat, Ataque sem alvo com `Rolar dano` diferido, Drag-to-Hotbar de armas, Duelo 10 Momentum (`+1` em 3–4 / `+2` em 5–9) + Tensão `6`/`9` configurável e correção visual do botão Death Save | **Concluída (`v1.0.0-rc.1`)** |
| **Echoes v1.1.0** | Balanceamento 1.1: Atributos `0–5` (criação N1: 12 pts até rank 4; N10: 18 pts), dificuldades **8 / 11 / 14 / 17 / 20 / 23** e Medicina **Dif. 14**, Defesas fixas (`9 + Atributo`), Limiares com **Resistência derivada `round(Atributo × 0,6)`**, cap de dano por Shifts **+5**, 32º efeito `Ataque Adicional` + 33º efeito `Potencial Ofensivo` (`+1/+2/+3` no cap), Escopeta `3d6+1` com migração segura, Radar Chart pentagonal (`Perfil de Capacidades`), PV Base livre pelo GM, aplicação direta de dano + engrenagem + janela de Sequela e melhorias de Duelos (estilo de ataque e Guia Rápido) | **Release v1.1.0 (Foundry VTT `14.371`)** |
| **Echoes v2.0.0** | Motor de Dano v2.0: **Limiar de Resistência (LR)** único (`9 + RF/RM + armadura + mods`) com degrau de 3 pontos por PV, **Golpe Debilitante (`2×LR`)** e **Resiliência Sobrenatural** para chefes/criaturas, **5 PV base** para novos PCs (custos `Ampliar Pontos de Vida` `2/5/9 PM`), **Letalidade** individual por arma/ataque + efeito **Ampliar Letalidade** (`+1/+2/+3`), **Arsenal v2.0 (15 armas)** no compêndio oficial e migração idempotente não destrutiva | **Release v2.0.0 (Foundry VTT `14.371`)** |
| **Echoes v3.0.0** | **Evolution Update (`2d10`)**: motor `2d10` (`19–20` crítico / `2–3` falha crítica), 11 CDs (`8..30`), Defesas `13 + REF/ESP`, dano crítico dobrando apenas dados elegíveis, Duelos `2d10` (Tensão `9`, desempate em 10 Momentum), progressão Níveis `1–10` sem XP, Graus de Dom `1–10` + orçamento compartilhado + `Treinamento Extraordinário` (CBQ), Iniciativa `REF + INT`, Competências Passivas (`Traquejo`/`Erudição`/`Atenção`), Análise Tática & Vantagem Tática (`+2`/`+3`) e migração idempotente `v2 → v3` (`SCHEMA_VERSION = 6`) | **Checkpoint local v3.0.0 (Foundry VTT `14.371`)** |

---

## Requisitos

- **Foundry Virtual Tabletop v14 (testado/alvo 14.371).**
- Para desenvolvimento e validação local fora do Foundry:
  - **Node.js 22+** (`npm test` via `node --test`).
  - **Python 3.10+** (`python3 tests/validate-phase-a.py`).

---

## Instalação no Foundry VTT v14

### Opção 1 — Instalação via Manifest URL (direto no Foundry v14)

1. Abra o Foundry VTT v14 → **Game Systems** → **Install System**.
2. No campo **Manifest URL**, cole:

```text
https://github.com/dundrheim/echoes-system/releases/latest/download/system.json
```

3. Clique em **Install** para instalar a versão publicada indicada pelo manifesto.
4. Em **Game Worlds → Create World**, selecione **Echoes** como sistema e inicie o mundo.

### Opção 2 — Link simbólico (recomendado para desenvolvimento no Linux/macOS)

1. Localize o diretório `Data/systems/` do seu Foundry VTT v14 (normalmente `~/.local/share/FoundryVTT/Data/systems` no Linux).
2. Crie um link simbólico apontando este repositório para `echoes`:

```bash
ln -s "/home/crw/Documentos/Echoes System" "$HOME/.local/share/FoundryVTT/Data/systems/echoes"
```

3. Reinicie o servidor do Foundry VTT v14.
4. Na tela **Game Systems**, verifique se **Echoes** aparece listado sem erros.
5. Em **Game Worlds → Create World**, selecione **Echoes** como sistema e inicie o mundo.

### Opção 3 — Compilação de Compêndios e Empacotamento ZIP oficial (`npm run build:release`)

```bash
npm run build:packs
npm run build:release
```

Compila os 3 compêndios oficiais LevelDB (`packs/arsenal`, `packs/armors`, `packs/gear`) a partir de `packs-src/*.json`, e gera/valida automaticamente `dist/echoes-v0.4.0-alpha.1.zip`, `dist/system.json` e `dist/RELEASE_NOTES_v0.4.0-alpha.1.md` sem incluir `node_modules`, testes ou segredos. Extraia o ZIP dentro de `Data/systems/echoes/` e reinicie o Foundry VTT v14.

---

## Estrutura do Projeto (Fase A)

```text
echoes/
├── system.json                            # Manifest v13 (documentTypes, esmodules, styles, lang)
├── package.json                           # Metadados e scripts de validação/teste
├── AGENTS.md                              # Regras técnicas e invariantes do projeto
├── README.md                              # Guia de instalação e desenvolvimento
├── CHANGELOG.md                           # Histórico de mudanças
├── Echoes_Foundry_v13_Antigravity_SPEC.md # Especificação completa (fonte de verdade)
├── lang/
│   └── pt-BR.json                         # Localização integral em Português (Brasil)
├── assets/
│   ├── placeholder-portrait.svg           # Retrato padrão temático MI13/C.O.P.S.
│   └── icons/                             # Ícones SVG locais por tipo de item
├── styles/
│   ├── variables.css                      # Tokens de tema preto/grafite/vermelho
│   ├── base.css                           # Estilos base encapsulados (.echoes-...)
│   ├── actor-character.css                # Ficha PC (cabeçalho permanente + 4 abas)
│   ├── actor-npc.css                      # Ficha NPC compacta
│   ├── items.css                          # Fichas de Item (weapon, armor, gear, gift, manifestation)
│   ├── chat.css                           # Base visual para cards de chat
│   └── duel.css                           # Base visual para arena de duelos (Fase G)
├── templates/
│   ├── actor/
│   │   ├── npc.hbs                        # Ficha compacta de NPC
│   │   └── parts/                         # Partes modulares da ficha PC (ActorSheetV2 PARTS)
│   │       ├── character-header.hbs
│   │       ├── character-tabs.hbs
│   │       ├── character-bio.hbs
│   │       ├── character-stats.hbs
│   │       ├── character-gifts.hbs
│   │       ├── character-inventory.hbs
│   │       ├── consequences.hbs
│   │       └── determination.hbs
│   └── item/
│       ├── weapon.hbs
│       ├── armor.hbs
│       ├── gear.hbs
│       ├── gift.hbs
│       └── manifestation.hbs
├── module/
│   ├── main.mjs                           # Entrypoint v13 (hooks init/ready, registros)
│   ├── config.mjs                         # Labels, catálogos e configuração centralizada
│   ├── constants.mjs                      # IDs canônicos e parâmetros de protótipo
│   ├── data/                              # TypeDataModels (2 Actors + 5 Items)
│   ├── documents/                         # EchoesActor e EchoesItem
│   ├── sheets/                            # ActorSheetV2 (PC/NPC) e ItemSheetV2
│   └── services/
│       └── calculations.mjs               # Cálculos puros (defesas, limiares, iniciativa, PM)
└── tests/
    ├── validate-phase-a.py                # Validação estrutural, JSON, referências e regras v13
    └── MANUAL-SMOKE-TESTS.md              # Checklist de validação manual no Foundry v13
```

---

## Execução de Testes e Validação

### Instalação de dependências de teste (uma única vez)

```bash
npm install
npx playwright install chromium
cp .env.example .env   # ajuste FOUNDRY_URL, FOUNDRY_WORLD e FOUNDRY_USER (nunca versione senhas)
```

### Comandos disponíveis

| Comando | O que executa |
|---|---|
| `npm run validate` | Validação estática v14 (`system.json`, imports ESM, regras v14, templates Handlebars, chaves `pt-BR`) |
| `npm run test:unit` | Testes unitários **Vitest** (`tests/unit/*.test.mjs`: 2d6, shifts, defesas, limiares, iniciativa, armas, armaduras, dano, normalização v14) |
| `npm run test:e2e:check` | Verifica conectividade com o servidor Foundry v14 e a trava de segurança `FOUNDRY_WORLD` |
| `npm run test:e2e` | Suíte **Playwright** E2E + visual contra a instância real do Foundry VTT v14 (cria e limpa apenas documentos `[E2E]`) |
| `npm run test:all` | Executa validação estática + Vitest + Playwright E2E com resumo consolidado e código de saída rigoroso |

### Pré-requisitos para rodar os testes E2E no Foundry VTT v14

1. O servidor Foundry VTT v14 deve estar ativo em `FOUNDRY_URL` (padrão `http://localhost:30000`) com o **mundo exclusivo de testes** ativo (padrão `FOUNDRY_WORLD=echoes-test`). A trava de segurança em `scripts/check-foundry.mjs` aborta automaticamente caso outro mundo esteja ativo, protegendo mundos de campanha.
2. Os usuários dedicados de teste padrão são `TestBotGM` (GM) e `TestBotPlayer` (Player), configuráveis via `FOUNDRY_USER` e `FOUNDRY_PLAYER_USER` no `.env` local (nunca versionado). Eles precisam estar desconectados durante a execução do Playwright.
3. Para testar alterações locais imediatamente no Foundry sem reinstalar o ZIP, use um link simbólico de `Data/systems/echoes` apontando para este repositório.
4. Em caso de falha E2E, screenshots, vídeos e rastros (`trace.zip`) são gravados automaticamente em `test-results/` e o relatório HTML em `playwright-report/`. Screenshots de referência visual ficam em `tests/e2e/screenshots/`.

### Smoke tests manuais no Foundry VTT v14

Consulte também o checklist completo em [`tests/MANUAL-SMOKE-TESTS.md`](./tests/MANUAL-SMOKE-TESTS.md).
