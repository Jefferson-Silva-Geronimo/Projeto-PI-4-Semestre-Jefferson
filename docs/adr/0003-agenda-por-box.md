# ADR 0003 — Decisões da agenda por box

- Status: aceito
- Data: 2026-10-11

## Decisões

1. **Confirmação automática.** Agendamento feito pelo cliente nasce `CONFIRMED`. Só nasce
   `SCHEDULED` (aguardando a equipe) quando o cliente tem 3 ou mais `NO_SHOW` nos últimos 90 dias
   (BR-08). A tabela de estados continua válida: `SCHEDULED → CONFIRMED` segue sendo ação da equipe.
2. **Equipe sem antecedência mínima.** Agendamentos criados pela equipe (balcão/telefone) ignoram
   `leadTimeMinutes` e o horizonte de 30 dias (horizonte de 365 dias), pois atendem demanda
   imediata (RF-AGE-07).
3. **Walk-in como agendamento.** O atendimento sem hora marcada (RF-AGE-09, fase 3) criará um
   `Appointment` com `source = COUNTER` iniciando "agora" no primeiro box livre. Assim a restrição
   `EXCLUDE` e o cálculo de disponibilidade cobrem walk-in sem tratamento especial.
4. **Reversão de no-show.** A tabela B4 trata `NO_SHOW` como estado final; a reversão citada em
   BR-10 não foi implementada e fica para decisão do negócio.
5. **Exceções de agenda.** Exceção da unidade com `closed = false` e horários substitui o
   expediente do dia (sem almoço); exceção de box com `closed = true` retira o box do dia.
6. **Jobs.** Tarefas recorrentes usam `pg_try_advisory_xact_lock` dentro de uma transação, evitando
   execução duplicada com várias instâncias e funcionando com pool de conexões.

## Consequências

- O teste de concorrência (50 reservas simultâneas, 3 boxes) comprova exatamente 3 sucessos e
  47 `SLOT_UNAVAILABLE`.
- Toda leitura/escrita de horário usa UTC no banco e luxon com o fuso das configurações.
