# ADR 0004 — Ordem de serviço, aprovação de extras e caixa

- Status: aceito
- Data: 2026-10-11

## Decisões

1. **Fotos por link.** Sem storage: a equipe informa uma URL `http(s)` e uma legenda obrigatória
   (texto alternativo). Não há upload nem remoção de EXIF; o risco de privacidade da placa visível
   em links externos fica a cargo de quem cadastra.
2. **Itens pendentes não somam.** Item `PENDING` ou `REJECTED` fica fora dos totais; só
   `NOT_REQUIRED` e `APPROVED` entram. Peças pendentes já baixam estoque e o estorno acontece na
   recusa, remoção ou cancelamento (BR-14).
3. **Técnico sempre pede aprovação.** Serviço, peça ou taxa adicionados por técnico nascem
   `PENDING`; técnico não concede desconto.
4. **Agendamento `IN_PROGRESS → CANCELLED`.** A tabela B4 não previa, mas cancelar uma OS já
   iniciada exige levar o agendamento a um estado final coerente; a transição foi adicionada.
5. **Entrega.** Exige `paidInCents >= totalInCents`. O admin pode entregar com saldo informando
   motivo (auditado) e a dívida permanece visível na OS. O estorno de pagamento é exclusivo do admin
   e a OS com pagamento aprovado não cancela sem estorno prévio.
6. **Walk-in.** Cria um agendamento `COUNTER` no primeiro box livre (agora ou ao fim do serviço à
   frente, respeitando buffer e almoço) e faz o check-in na mesma chamada; a resposta informa a
   previsão de início.
7. **Notificações in-app.** Aprovação pendente, veículo pronto e entrega geram registro na caixa de
   entrada com texto completo. Push e e-mail ficam para a fase 5 (adapters).

## Consequências

- `reserveStock`/`releaseStock` em `shared/stock.ts` serão reutilizados pela loja (fase 4),
  eliminando a duplicação apontada em F10.
