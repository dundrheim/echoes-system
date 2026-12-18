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
| B3.1 | [STATUS.md](STATUS.md) + `design-lab/` | Implementação da UX aprovada no Foundry (grid 12 cols, pílulas LR, Guarda Inquebrável, Tática popover, Passivas horizontais, 5 abas) | B1–B3 + homologação visual do Design Lab |
| B4.1 | B04-manifestations.md | §6 (Manifestações independentes de munição: §§6.1–6.3 + depreciação incremental legado) | B1–B3, B3.1 |
| B6 | B06-ammunition.md | §7 (Infraestrutura central de munição, recarga, CAP e snapshots, validada em subconjunto representativo de armas existentes) | B1–B3, B3.1 |
| B4.2 | B04-manifestations.md + B06-ammunition.md | §7 (Manifestações dependentes de munição: Recarga Rápida/Instantânea, Capacidade Ampliada, Munição Manifestada) | B4.1, B6 |
| B5 | B05-arsenal.md | §§8–9 (Expansão e reconciliação definitiva do arsenal e ataque sobrenatural sobre schemas finais de B6/B4) | B1, B4.1, B6, B4.2 |
| B7 | B07-equipment.md | §10 (Equipamentos defensivos e migração incremental de armaduras) | B2, B3.1, B4.1 |
| B8 | B08-gameplay.md | §2.5 (Off-Time), §2.6 (Duelos), §13 (Investigação e chat) | B1–B3, B3.1, B6 (contrato de Golpe Decisivo) |
| B9 | B09-migration.md | §11, §14.1, §16 (Bestiário, reconciliação global de migrações, auditoria e regressão final) | B1–B8 |
| PINs | PINS.md | §17 | consulta localizada |
| Apêndice | APPENDIX-mathlab.md | §18 e tabelas históricas | opcional, não fonte de regra |

Ordem técnica reorganizada sem alterar o escopo mecânico aprovado, eliminando retrabalho e dependências circulares. Consumo, recarga, capacidade (`CAP`) e snapshots são centralizados em serviços reutilizáveis de B6 (consumidos por armas, munições e B4.2), sem versões provisórias ou duplicadas. Cada bloco executa testes incrementais ao final e introduz as migrações idempotentes dos schemas persistentes que altera; B9 realiza a reconciliação global, auditoria e regressão final.

## Decisões recentes que não devem ser reabertas

Cada ataque tem natureza Física ou Mental e usa a DEF e o LR correspondentes. Dano convencional afeta VIT. Perdas e gastos explícitos de LUC usam um fluxo separado da Guarda. Virtude impede perda involuntária de LUC e oferece rerrolagem gratuita. Ataques Mentais e Psíquicos continuam causando consequências à VIT, inclusive sob Virtude.

O teto natural de Vitalidade é 7 VIT, enquanto Lucidez Máxima Natural segue `3 + Espírito + ⌊(Nível − 1) / 2⌋` até 12 LUC na progressão convencional, antes de bônus. Determinação segue a regra vigente. Debilitante Mental válido causa Colapso Mental imediato e Sequela Mental obrigatória. Colapso Mental dura até o fim da cena. A segunda Aflição restaura LUC inteira. Consulte os módulos para Duelos, Off-Time e condições, e [PINS.md](PINS.md) para decisões abertas.

## Entrega por módulo

Status (concluído/parcial/bloqueado), arquivos e símbolos alterados, testes executados e resultado, PINs locais, próximo módulo desbloqueado. Preferir resumo de até 10 linhas; detalhes técnicos só quando necessários. Atualizar STATUS.md sem copiar histórico integral da conversa.
