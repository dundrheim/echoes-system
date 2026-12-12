# Echoes v3.1 — Grande Update | Índice de execução

Foundry VTT v14 · sistema `echoes` · revisão 12/12/2026 (Rev12). Este pacote modular é a referência para a v3.1. Consulte a [especificação v3.0](../../v3-evolution/SPEC-v3.0-EGM.md) para a base histórica e o [Math Lab](APPENDIX-mathlab.md) para as hipóteses de balanceamento.

## Contrato curto para o agente

- Leia AGENTS.md e contratos EGM pertinentes; Ponytail: menor solução completa, reaproveitar serviços, centralizar regras, preservar compatibilidade e dados. Não criar abstrações especulativas.
- [DECIDIDO] obrigatório; [PLAYTEST] provisório para ambiente de teste; [PIN] não arbitrar. Não reabrir regra fechada. Só leia PINS.md nos itens relevantes; apêndice apenas para balanceamento.
- Use [STATUS.md](STATUS.md) para retomar a partir do checkpoint e das dependências do módulo. Use [TESTES.md](TESTES.md) para comandos e critérios de validação.
- Após autorização, um módulo por execução. Ler o arquivo correspondente e trechos dependentes somente. Testar e revisar diff; atualizar STATUS.md, changelog e contratos afetados. Não reler módulos completos já concluídos. Não executar B9/release prematuramente.
- Branch de desenvolvimento; não publicar, alterar mundo ativo, descartar trabalho existente ou fazer migração destrutiva. Operações idempotentes, GM autoritativo e testes em cópia. Não alegar teste não executado.
- Fonte: Grande Update Unificado + Bestiary & Arsenal v0.5 + decisões posteriores do GM. Código de produção não inspecionado nesta consolidação. Números experimentais não são garantia de balanceamento.

## Ordem e mapa de seções

| Etapa | Arquivo | Seções | Dependência principal |
|---|---|---|---|
| B0, B0.1 e B0.2 | [STATUS.md](STATUS.md) | auditoria, checkpoint e sincronização Rev12 | AGENTS, EGM, spec e código vigente |
| B1.1 | B01-core.md | §3, naturezas, tipos, propriedades e modos | B0.2 |
| B1.2 | B01-core.md | §1 e §2.1, VIT e LUC | B1.1, P01 para progressão e migração |
| B2 | B02-combat.md | §§4–5, §14 (pipeline) | B1; contrato B03 para consequências |
| B3 | B03-health.md | §2.2–2.5 (saúde), §12 | B1/B2; contrato B08 para Duelo |
| B4 | B04-manifestations.md | §6 | B1–B3 |
| B5 | B05-arsenal.md | §§8–9 | B1/B4; contrato B06 para campos CAP |
| B6 | B06-ammunition.md | §7 | B1/B5 |
| B7 | B07-equipment.md | §10 | B2/B4 |
| B8 | B08-gameplay.md | §2.5 (Off-Time), §2.6, §13 | B1–B3 |
| B9 | B09-migration.md | §11, §14.1, §16 | B1–B8 |
| PINs | PINS.md | §17 | consulta localizada |
| Apêndice | APPENDIX-mathlab.md | §18 e tabelas históricas | opcional, não fonte de regra |

B2/B3 têm dependência de contrato, não precisam de duas implementações do motor. B0 pode ajustar ordem técnica e dividir módulo, sem alterar escopo. Migrações de schema necessárias devem ser preparadas incrementalmente; B9 consolida e valida, não posterga toda compatibilidade.

## Decisões recentes que não devem ser reabertas

Cada ataque tem natureza Física ou Mental e usa a DEF e o LR correspondentes. Dano convencional afeta VIT. Perdas e gastos explícitos de LUC usam um fluxo separado da Guarda. Virtude impede perda involuntária de LUC e oferece rerrolagem gratuita. Ataques Mentais e Psíquicos continuam causando consequências à VIT, inclusive sob Virtude.

Os tetos naturais são 7 VIT e 10 LUC, com fórmula pendente. Determinação segue a regra vigente. Debilitante Mental válido causa Colapso Mental imediato e Sequela Mental obrigatória. Colapso Mental dura até o fim da cena. A segunda Aflição restaura LUC inteira. Consulte os módulos para Duelos, Off-Time e condições, e [PINS.md](PINS.md) para decisões abertas.

## Entrega por módulo

Status (concluído/parcial/bloqueado), arquivos e símbolos alterados, testes executados e resultado, PINs locais, próximo módulo desbloqueado. Preferir resumo de até 10 linhas; detalhes técnicos só quando necessários. Atualizar STATUS.md sem copiar histórico integral da conversa.
