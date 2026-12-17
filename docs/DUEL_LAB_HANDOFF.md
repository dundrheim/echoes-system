# Echoes · ECHOES-DUEL-LAB-20261216-04

Desenvolvimento → Game Design Studio · 16/12/2026. Finaliza o retorno ECHOES-DUEL-LAB-20261216-03 da ida ECHOES-DUEL-LAB-20261214-01. Base do Studio 3.1.1 (37bf47f) → Echoes 3.1.2 (feature/v3.1, 8f71741 e alterações locais).

**DUEL-LAB/draft-01** permanece experimental. A usuária aprovou a Fase A, a integração B, o acesso clássico pela Arena, a direção visual e o +1 de Virtude prévia no experimento. A usuária aprovou a Fase B para playtest em 16/12/2026. Implementação experimental concluída. Playtest de mesa pendente. Publicação na branch de desenvolvimento autorizada. Nenhuma promoção ao índice oficial ou alteração de balanceamento.

## Atualização visual · ECHOES-DUEL-LAB-20261216-05

A opção de mundo agora se chama **Duelos**. A configuração continua desligada por padrão. O nome visível muda sem migrar `experimentalDuels`, `experimentalDuelState`, consultas ou APIs. Uma futura troca de chaves exigiria leitura das antigas, migração idempotente e validação antes da remoção. O status das regras permanece inalterado.

O resultado identifica quem desistiu e quem venceu. A Arena e o chat usam a diferença entre os valores reais de Momentum. A crônica local distingue margem de até três pontos das maiores apenas para variar a redação. Reviravolta exige mudança de sinal. O mestre abre **Novo Duelo** a partir do resultado.

**Validação do redesign** — 445 testes unitários aprovados em 65 arquivos. O cenário 25 passou no Foundry 14.371 em echoes-test, com GM e dois jogadores. As capturas cobrem criação, confronto, janela estreita, sigilo, desistência, inversão de liderança, crítico, desempate, Aflição e Colapso. Os cards foram capturados em cópia do elemento renderizado com largura de 272 px. Não houve playtest humano. O redesign foi executado diretamente por autorização da usuária, sem delegação ou custo externo.

## Roteiro de validação manual e playtest

Use um mundo de desenvolvimento, um mestre e dois jogadores, cada qual proprietário de uma ficha de teste distinta. Anote LUC e condições iniciais. As apostas alteram as fichas de verdade.

1. **Ativação e acesso.** Com a flag desligada, abra o Duelo pela ficha e confirme a Arena clássica. Nas configurações do mundo, ative **Duelos** e reabra pela ficha. Teste o botão **Duelo clássico** e volte ao laboratório. Escolha as duas fichas e **Relâmpago** (±4, 3 trocas). Mantenha as políticas iniciais.
2. **Sigilo e F5.** A confirma postura, abordagem e aposta de 1 LUC. B deve ver só a confirmação, sem detalhes ou débito. Recarregue o navegador do mestre, reabra a Arena e confirme que a trava foi liberada sem custo. A escolhe de novo. B confirma com aposta zero.
3. **Revelação e Momentum.** Confira uma única troca no histórico, A com −1 LUC e +2 na rolagem, B sem custo. A régua avança para o vencedor (A positivo, B negativo). Verifique vitória no extremo ou por liderança ao fim da terceira troca. Se ficar em zero, a troca final usa a iniciativa fixa em caso de empate. Se a iniciativa também empatar, repita.
4. **Lucidez no limite.** Em outra partida, use fichas com 1 LUC e aposte 1. Confira um único 1d20 por ficha que zerou por gasto, mesmo com vitória provisória. Permanecer em zero e apostar zero não gera novo teste. Registre só resultados observados.

| 1d20 | Conferência com as políticas iniciais |
|---|---|
| 1–11, sem Aflição | Recebe Aflição, recupera 2 LUC até o máximo e sofre −2 uma única vez nas próximas trocas. |
| 1–11, já Aflito | Sofre Colapso e restaura toda a LUC. Sem vitória já estabelecida, perde o duelo. Colapso simultâneo nesse caso deixa o duelo inconclusivo. |
| 12–19 | Persevera com zero LUC. |
| 20 | Recebe Virtude, remove Aflição e ganha +1 nas próximas trocas. Virtude prévia já concede +1, sem acumular. |

5. **Encerramento.** Verifique que o vencedor pode registrar o desfecho sem ataque, dano ou gasto de munição. Em partidas separadas, teste desistência e interrupção pelo mestre. Desative a flag e confirme o retorno à Arena clássica. Desativar não estorna custos nem apaga o duelo experimental.
6. **Retorno ao Studio.** Compare com o formato Clássico do laboratório (±6, 5 trocas). Registre formato, políticas, duração, trocas, viradas, custo de LUC, condições, desfecho e casos não observados. Cada jogador deve indicar se entendeu o risco da aposta e em qual troca sentiu que sua decisão fez diferença.

## Integração e limites

- `module/services/duel-lab/` mantém o núcleo do ZIP. O controlador usa consultas do Foundry, OWNER/GM e fila por duelo. Escolhas pendentes ficam na memória do GM. Reconexão libera travas órfãs. A porta de persistência recebe também o próximo envelope para gravar fichas e Setting em um lote v14, com locks e eventos por lado e revisão em `mental-health.mjs`. O fluxo clássico de perda de LUC foi preservado.
- `module/ui/duel-lab-app.mjs`, templates de Arena e chat, `styles/duel.css` e traduções pt-BR implementam os dois painéis e a trilha compartilhada. O setting de mundo é legível pelos clientes. “Exibir a Arena a todos” regula a interface e a publicação, sem garantir confidencialidade do histórico resolvido. A LUC e os detalhes das trocas de NPC são omitidos desse histórico. O proprietário e o GM consultam a ficha para a LUC atual.
- Apenas fichas do mundo. Não houve validação de atores sintéticos, queda do servidor no meio da gravação ou troca entre dois GMs ativos. O laboratório altera a LUC real das fichas. Não executar em campanha para fins de teste.

## Evidência anterior ao redesign

- Node 22.23.5, `npm run test:unit -- --configLoader native --no-cache --reporter=dot` passou em 435/435 casos, 64 arquivos. São 47 do laboratório, incluindo a enumeração de 10.000 pares de resultados, simulação de falha do lote, tabela de Aflição, Colapso, Virtude e idempotência.
- Foundry 14.371, Chromium, mundo autorizado `echoes-test`. `npm run test:e2e -- 25-duel-lab` passou com GM e dois jogadores. Cobriu acesso clássico com a flag ligada e desligada, sigilo no setting, identidade falsa, falta de permissão, F5, replay, débito nas duas fichas, desistência, desfecho, saldo alterado durante a espera e interrupção. O trecho de desempate e Virtude usa RNG controlado no cliente do GM.
- A regressão clássica 12 passou em cópia temporária com limpeza restrita às mensagens de teste.
- Para o Studio ficam a comparação dos presets e políticas, a visibilidade definitiva de NPC e o playtest. A reprodução do bug antigo e a aprovação oficial continuam pendentes.

## Pendências independentes do Duelo clássico

Em 16/12/2026, repetimos 09 e 16 em Chromium no mesmo Foundry 14.371 e mundo `echoes-test`. O Playwright serviu aos navegadores os arquivos do sistema extraídos de `8f71741bf3be78daf87eb9dad385ffb4bdc4e757` via `git archive`. Em ambos os testes, GM e jogador carregaram a Arena clássica sem registro de `experimentalDuels`. Os dois arquivos de teste eram idênticos aos da Fase B. A comparação isolou a versão do sistema, sem restaurar um mundo histórico.

| Pendência | Resultado idêntico na base anterior e na Fase B |
|---|---|
| 09 · `09-phase-g-duel-multiplayer.spec.mjs:128` | Esperava `3` em `duel-tension-A`. O elemento não existia. |
| 16 · `16-v1-g4-duel-10-momentum-multiplayer.spec.mjs:73` | Esperava `/6` em `duelist-panel-A`. O painel mostrava “Lucidez: 4/4”. |

As duas falhas antecedem o laboratório. Na base, `module/services/duel-controller.mjs` inicia em 3.1 e `templates/dialogs/duel-arena.hbs:303–309` exibe Lucidez nesse ramo. Revisar separadamente qual versão cada cenário deve cobrir. As etapas posteriores às falhas continuam sem validação nesses testes. Nenhuma expectativa ou mecânica clássica foi alterada.

## Piloto DevStack das fases A e B

Na Fase A, uma tentativa de delegar testes isolados do adaptador falhou antes de START. A preparação exigiu conferência tarifária, autorização e contrato. Sem patch para revisar ou refazer. A equipe corrigiu o executor em 49f4848. Na Fase B, o registro original permitia somente o teste já concluído. Não houve renovação, repetição ou nova tarefa. Execução direta das integrações sensíveis. Total acumulado de zero requisições ao DeepSeek e US$ 0,00. Sem economia observável ou métrica de tokens.
