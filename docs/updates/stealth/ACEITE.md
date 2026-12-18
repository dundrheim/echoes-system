# Aceite de Furtividade e dano crítico

Branch `feature/v3.1`, HEAD `800ee4f`. Referências `8f71741` (VT e Guarda) e `179fb9d` (ataque modular). Base 3.1.2, versão de entrega 3.2.0. Alterações preexistentes preservadas.

## Evidências

- PASS em 460 testes de 65 arquivos com Vitest, 27 verificações de npm run validate e git diff --check.
- Foundry v14.371, mundo echoes-test, manifesto carregado 3.1.2, código local. Playwright 24 passou para Guarda e VT. O cenário 26 passou com GM e jogador em sessões separadas, token sintético, VT e crítico manual. O primeiro ensaio combinado usou 0,95 no gerador do Foundry e produziu falha crítica. O ensaio corrigido com 0,05 confirmou o natural. A última execução ampliada antes da interrupção deixou o registro do Playwright como passed. Não há relatório detalhado dessa execução.
- PENDENTE em navegador após as últimas mudanças de validação de revisão, seleção múltipla e token removido. O servidor passou a informar que nenhum mundo estava ativo. Não houve ativação de mundo ou publicação. Não foi localizada auditoria matemática específica de Furtividade no projeto.
- PASS indica evidência direta por teste unitário (U) ou navegador (E). PENDENTE indica lacuna de design ou cenário sem verificação suficiente.

## Critérios individuais

| ID | Resultado | Evidência ou limite |
|---|---|---|
| AF01 | PASS | U 0 → 8 |
| AF02 | PASS | U 4 → 16 |
| AF03 | PASS | U 8 → 24 |
| AF04 | PASS | U 10 → 28 |
| AF05 | PASS | U 12 → 32 |
| AF06 | PASS | U competência recalculada com diferentes pares de Reflexos e Percepção |
| AF07 | PASS | U igualdade em todas as CDs |
| AF08 | PASS | U 19 e 3 naturais prevalecem |
| AF09 | PASS | E modificador +3 na fórmula |
| AF10 | PASS | E VT pelo jogador, nova tentativa bloqueada |
| FA01 | PASS | U testes convencionais e E retorno ao seletor |
| FA02 | PASS | E token único na janela |
| FA03 | PASS | E CD privada 16 |
| FA04 | PASS | E alternância reversível |
| FA05 | PASS | E confirmação desabilitada sem alvo |
| FA06 | PASS | U múltiplos rejeitados, aviso em navegador pendente |
| FA07 | PASS | U token removido rejeitado, aviso em navegador pendente |
| FA08 | PASS | E NPC sem propriedade, CD e Shifts ausentes nas flags |
| FA09 | PASS | E mesmo UUID e CD após VT |
| FA10 | PASS | E alteração de Atenção não alterou a CD 16 |
| FA11 | PASS | U troca de UUID rejeitada, sem concessão automática |
| FA12 | PASS | U card sem declaração não gera origem de Surpresa |
| FA13 | PASS | U CD do cliente ignorada em favor do registro do GM |
| FA14 | PASS | E card do personagem, observador, dados e avaliação |
| SP01 | PASS | E mesma fórmula com e sem Surpresa |
| SP02 | PASS | E 1d6+2 virou 2d6+2 |
| SP03 | PASS | E erro sem dano, declaração restrita ao ataque |
| SP04 | PASS | E natural e Surpresa resultaram em 2d6+2 |
| SP05 | PASS | E parcela fixa +2 preservada |
| SP06 | PASS | U Shifts limitados por LET |
| SP07 | PASS | E isNaturalCrit falso no acerto furtivo comum |
| SP08 | PASS | E ataque seguinte com 1d6+2 |
| SP09 | PASS | U ataque adicional mantém seu próprio contexto e limites |
| SP10 | PASS | U ambas as Guardas e E regressão de Guarda Aberta |
| SP11 | PASS | U rerrolagem para acerto ou erro com Surpresa |
| SP12 | PASS | E ataque convencional com dados normais |
| SP13 | PENDENTE | Mudança de circunstâncias depende do GM, sem trava entre testes |
| SP14 | PASS | E origem no card e U identificação de Surpresa |
| CM01 | PASS | E clique esquerdo de jogador no dano pendente |
| CM02 | PASS | E diálogo nativo do GM |
| CM03 | PASS | E confirmação e 2d6+2 |
| CM04 | PASS | E cancelamento manteve o botão disponível |
| CM05 | PASS | U remetente inválido e E jogador sem concessão |
| CM06 | PASS | U composição de origens sem nova duplicação |
| CM07 | PASS | E dano recusado após erro |
| CM08 | PASS | E bônus +2 preservado |
| CM09 | PASS | U fórmula e Shifts separados |
| CM10 | PASS | E duas chamadas simultâneas, uma resolução |
| CM11 | PASS | U origem manual independente do marcador natural |
| CM12 | PASS | U regressões de afinidade e Guarda, E aplicação física |
| CM13 | PASS | U exclusão mútua, E VT e Forçar o Limite |
| CM14 | PASS | E marcador manual sincronizado, U identificação da origem |
| CM15 | PASS | U três origens, uma amplificação |
| CM16 | PASS | E segunda rolagem recusada e aplicação protegida |

## Arquivos da entrega

- Versão, idioma e entrada — system.json, package.json, package-lock.json, lang/pt-BR.json, module/constants.mjs, module/main.mjs.
- Serviços em module/services — stealth.mjs, rolls.mjs, determination.mjs, chat-reroll.mjs, combat.mjs e consequences.mjs.
- Interface — module/ui/dialogs.mjs, templates/dialogs/roll-test.hbs, templates/chat/roll-card.hbs e attack-card.hbs.
- Testes em tests/unit — stage4-surprise-attack-bonus, attack-pd-reroll, combat-weapons-damage e v3-m8-migration-release. Em tests/e2e, casos 18 e 26.
- Documentação — CHANGELOG.md, docs/ux-cleanup-inventory-v1.md, docs/updates/stealth/{RuleSpecs,ACEITE}.md e contratos EGM da raiz, module, module/services, module/ui, templates/chat, templates/dialogs, tests, tests/unit e tests/e2e. Também tests/MANUAL-SMOKE-TESTS.md.
