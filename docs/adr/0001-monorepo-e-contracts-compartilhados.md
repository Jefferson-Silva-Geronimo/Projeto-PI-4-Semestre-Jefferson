# ADR 0001 — Monorepo com pacote de contratos compartilhados

- Status: aceito
- Data: 2026-10-11

## Contexto

O projeto de referência duplicava tipos entre API e app. O AutoCenter precisa de validação
consistente (placa, paginação, erros) nos dois lados.

## Decisão

Monorepo com npm workspaces: `apps/api`, `apps/mobile` e `packages/contracts`. O pacote
`contracts` guarda schemas Zod e tipos inferidos, compilado para ESM em `dist`.

## Consequências

- Uma única fonte de verdade para contratos; mudanças quebram o typecheck dos dois lados.
- `contracts` precisa ser construído (`npm run build -w @autocenter/contracts`) antes de
  typecheck/build dos consumidores; a CI e o Dockerfile já fazem isso.
- O app mobile usa TypeScript 6 (template Expo 57) enquanto o restante usa 5.7, isolados por
  workspace.
