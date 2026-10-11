# ADR 0002 — Ajustes ao schema Prisma de referência

- Status: aceito
- Data: 2026-10-11

## Contexto

O schema da especificação (B5) e a migração SQL complementar foram usados como ponto de partida.
Ao validá-los contra Prisma 6 e PostgreSQL 16 apareceram dois problemas.

## Decisões

1. **`OrderItem.product`**: `Product.orderItems` não tinha relação inversa, o que invalida o
   schema. Foi adicionada a relação `OrderItem.product → Product` (sem `onDelete`, preservando
   o histórico de vendas).
2. **Restrição EXCLUDE de agendamento**: `tstzrange(timestamp, timestamp)` não é imutável e
   não pode ser usada em índice. Como o Prisma grava `timestamp(3)` em UTC, a restrição usa
   `tsrange("startsAt", "endsAt", '[)')`.

As restrições ficam em migração separada (`*_constraints`) e são verificadas por testes de
integração contra Postgres real (`apps/api/test/integration/constraints.test.ts`).

## Consequências

- Todos os horários persistidos devem estar em UTC (BR-23), senão a comparação do EXCLUDE perde
  o sentido.
- O banco de desenvolvimento roda com `fsync=off` para acelerar os testes; nunca usar em produção.
