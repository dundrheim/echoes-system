# Prompts operacionais (para o usuário; agente não precisa ler)

## B0 — primeira conversa

Leia AGENTS.md e `docs/updates/v3.1/README.md`. Execute somente B0; audite o código pertinente por busca dirigida, registre mapa, comandos, dependências e PINs em STATUS.md. Não edite código. Retorne plano curto e pare.

## Implementação — repetir por módulo

Execute somente B<n> de `docs/updates/v3.1/README.md`. Leia STATUS.md e o módulo correspondente, consulte dependências por trecho. Siga AGENTS/EGM/Ponytail. Implemente e teste o escopo desbloqueado, preserve dados e regras fora dele. Atualize STATUS/changelog/contratos. Não resolva PINs. Reporte resultado e pare.

## Retomar após contexto longo

Retome pelo STATUS.md de `docs/updates/v3.1/`. Não reaudite módulos concluídos sem evidência de problema. Execute apenas o próximo módulo autorizado, com testes e registro de progresso.

## B9 — verificação final

Execute B9. Valide regressões, migrações idempotentes em cópia e multiplayer GM/jogador; liste testes não executados e PINs bloqueantes. Não publique nem migre mundo ativo.
