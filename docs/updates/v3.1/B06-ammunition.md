# B6 — Munição e recarga

**Consultar somente quando necessário:** B01 §1/§3; B3.1; B05 (apenas como referência das categorias de CAP); PINs P08–P11. Numeração § preservada; mapa no README.

> **Ordem e centralização técnica:** Executado após `B4.1` e antes de `B4.2` e `B5`. Centraliza consumo, recarga, capacidade (`CAP`) e snapshots em serviços reutilizáveis por armas, munições e Manifestações (`B4.2`), sem implementações provisórias. Inclui migração idempotente incremental de schemas de armas/munições e validação incremental com um subconjunto representativo de armas existentes. A especificação de Manifestações de recarga abaixo é implementada em `B4.2` sobre estes serviços.

## 7. Munição, recargas e economia de ações

- Cada arma que usa munição possui CAP máxima e carga atual individual. Uma unidade de carga representa **uma ação de ataque**, não um projétil. Acerto, erro e crítico gastam 1; cada Ataque Adicional ou de Oportunidade elegível gasta sua própria unidade. Rerrolagem (normal ou por Virtude), dano isolado do mesmo ataque, ataque cancelado antes de confirmação e trocas comuns de Duelo não gastam adicional. Golpe Decisivo convencional gasta conforme a arma.
- Recarga consome uma Ação Principal em combate e uma unidade de recarga compatível no Inventário; restaura CAP. Fora de combate continua consumindo inventário. Não recuperar no descanso. Recarga antecipada descarta carga parcial, sem microgerenciar carregadores incompletos.
- O inventário e a ficha da arma permitem recarga com carga restante. O diálogo indica o descarte antes da confirmação. O GM pode editar a carga atual pela ficha da arma entre zero e a CAP efetiva, conservando o snapshot da munição carregada.
- Carga zero bloqueia apenas modos que dependam de munição; um modo corpo a corpo autorizado permanece disponível. Arma não concede ações adicionais por ter mais de um modo.
- Empunhar/trocar arma como Ação Livre, uma vez por turno. Diretriz de mesa, não limite automatizado de slots: normalmente uma principal e uma secundária em acesso rápido; sacar arma guardada ou inacessível pode custar Movimento/Ação Principal por decisão do GM. Não presumir troca livre durante reação alheia: validar disponibilidade de arma empunhada; exceções conforme regras vigentes.
- Munições especiais são unidades de recarga empilháveis com categoria, tags/propriedades e efeitos específicos. Guardar snapshot da munição carregada, independente de alterações posteriores na pilha de reserva. Não dar bônus de dano automaticamente.
- Munição Manifestada não gera qualquer munição especial arbitrariamente: o tipo/propriedade deve vir de efeito autorizado. Não permitir duplicar recarga por rerrolagem, duplo clique ou concorrência.

| Categoria (abreviação de catálogo) | Compatibilidade abstrata de jogo |
|---|---|
| Munição Leve (Leve) | Derringers, pistolas compactas/de serviço, submetralhadoras |
| Munição Pesada (Pesada) | Revólveres, pistolas pesadas |
| Cartuchos | Escopetas |
| Munição de Rifle (Rifle) | Carabinas, rifles de assalto/batalha, metralhadoras |
| Munição de Precisão (Precisão) | Rifles de precisão e antimaterial |
| Virotes | Bestas |
| Células / Reservatórios | Armas especiais; identidade ficcional, não compatibilidade real |

Arco: manter sem controle de carga na referência v0.4, por ora; aljavas abstratas sem ação de recarga continuam alternativa pendente. Armas arremessáveis são itens individuais, não pentes; sua gestão permanece narrativa nesta proposta, sem novo subsistema. Se o arco superar alternativas por logística sem custo, revisar aljavas no playtest.

| Munição especial | Efeito autorizado |
|---|---|
| Convencional | Nenhum extra |
| Prata / Ferro Frio | Propriedade correspondente |
| Consagrada / Encantada | Consagrado / Sobrenatural |
| Exorcista | ES e propriedades configuradas |
| Incendiária / Criogênica | IG / CR adicionais intrínsecos se a munição assim funcionar |
| Antimagia | Propriedade Antimagia; Penetração apenas se declarada |
| Penetrante | Ignora origem configurada (referência Equipamento) |

Manifestações de recarga (PM experimentais): Recarga Rápida 3 (Movimento); Recarga Instantânea 6 (Ação Livre 1×/turno), candidatas a intensidades do mesmo efeito; Capacidade Ampliada 3 (+2 CAP); Munição Manifestada 4 (dispensa reserva, mantém recarga). Munição Infinita removida da v0.2, eventual reinclusão pendente. A possibilidade de ataque sobrenatural sem munição não é autorização para transformar arma convencional em munição infinita gratuitamente.

## Aceite local

- **Munição:** Um consumo por ação, erro/crítico/reações/adicionais, carga 0, recarga compatível, descarte da carga restante, munição especial, snapshot, inventário e concorrência
