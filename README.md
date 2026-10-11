# AutoCenter

App para Centro Automotivo / Lava-Rápido: agendamento por box, ordem de serviço com aprovação de
extras pelo cliente, caixa, loja com Mercado Pago (retirada na loja) e painel de gestão.

> Status: MVP (fases 0–4) concluído no backend e no app, com parte da fase 5 (lembretes,
> remarcação, relatórios). O app roda na **web**; APK e deploy ficam para uma etapa posterior.

## Estrutura

```
apps/api            API REST (Node 22, Express 5, TypeScript, Prisma, PostgreSQL)
apps/mobile         App Expo / React Native
packages/contracts  Schemas Zod e tipos compartilhados entre API e app
docs/adr            Decisões de arquitetura
```

## Pré-requisitos

- Node.js 22+
- Docker (banco PostgreSQL 16 e imagem da API)

## Como rodar

```bash
npm install
npm run build -w @autocenter/contracts

docker compose -f docker-compose.dev.yml up -d     # PostgreSQL local
cp apps/api/.env.example apps/api/.env             # ajuste JWT_SECRET e demais valores
npm run prisma:deploy -w @autocenter/api           # aplica as migrações
SEED_ADMIN_EMAIL=voce@email.com SEED_ADMIN_PASSWORD='uma-senha-forte' \
  npm run db:seed -w @autocenter/api               # catálogo, boxes, horários e admin inicial
npm run dev -w @autocenter/api                     # API em http://localhost:3333
npm run web -w @autocenter/mobile                  # app no navegador (http://localhost:8081)
```

No navegador, entre com o administrador criado no seed. O app aponta para `http://localhost:3333`
por padrão; use `EXPO_PUBLIC_API_URL` para outro endereço e inclua a origem do app em
`CORS_ORIGINS` da API (`http://localhost:8081` já vem no `.env.example`).

Novo administrador depois: `CREATE_ADMIN_PASSWORD='...' npm run create-admin -w @autocenter/api -- --name "Nome" --email e@x.com`.

Imagem de produção da API: `docker build -f apps/api/Dockerfile -t autocenter-api .`
(multi-stage, usuário não root, `node dist/server.js`). Aplique as migrações antes de subir:
`docker run --rm --env-file apps/api/.env autocenter-api npx prisma migrate deploy`.

## Integrações: o que falta preencher

A estrutura está pronta; sem as chaves abaixo o sistema funciona em modo degradado (nada quebra).
Preencha em `apps/api/.env` (ou no secret manager do ambiente).

| Integração                                 | Variáveis                                                                                                                                                   | Sem preencher                                                                   |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Mercado Pago (checkout da loja)            | `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`, `MERCADOPAGO_WEBHOOK_URL` (URL pública da API + `/v1/payments/webhook`), `MERCADOPAGO_RETURN_URL` | Dev: gateway de teste. Produção: checkout responde `503 PAYMENT_NOT_CONFIGURED` |
| E-mail transacional (recuperação de senha) | `EMAIL_API_KEY`, `EMAIL_FROM` (adapter Resend em `src/integrations/email`)                                                                                  | O link de redefinição só aparece no log em desenvolvimento; nada é enviado      |
| Link do app nos e-mails                    | `APP_RESET_URL` (padrão `autocenter://reset-password`)                                                                                                      | Usa o deep link padrão                                                          |
| CORS                                       | `CORS_ORIGINS` (lista, obrigatória em produção)                                                                                                             | Produção não sobe sem lista explícita                                           |
| Segredos                                   | `JWT_SECRET` (≥ 32 caracteres), `DATABASE_URL`, `DIRECT_URL`                                                                                                | A API não sobe                                                                  |

Imagens de produto, serviço e foto de OS são **URLs** informadas no cadastro (sem storage).

Push (Expo) existe como adapter desativado (`PUSH_ENABLED=false`): só passa a valer com o app
nativo publicado. Na web, os avisos aparecem na caixa de notificações do app (lembretes de
agendamento 24 h/2 h, OS pronta, aprovação pendente, pedido pronto, manutenção).

## Qualidade

| Comando                | O que faz                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| `npm run lint`         | ESLint em todo o monorepo                                                                 |
| `npm run typecheck`    | `tsc --noEmit` em cada workspace                                                          |
| `npm test`             | Vitest (API, contracts) e Jest (mobile). A API usa um Postgres real (`TEST_DATABASE_URL`) |
| `npm run format:check` | Prettier                                                                                  |
| `npm run audit:a11y`   | Auditoria estática de acessibilidade do app                                               |

A CI (`.github/workflows/ci.yml`) executa essas etapas com um Postgres de serviço e `npm audit`.

## API

Prefixo `/v1`, erros no envelope `{ error: { code, message, details } }` e listas paginadas
`{ data, pagination }`. Documentos principais:

- `auth`: cadastro, login, refresh rotativo, recuperação de senha, perfil, exportação e exclusão (LGPD)
- `vehicles`, `services`, `availability`, `appointments`, `work-orders`
- `products`, `cart`, `orders`, `payments` (checkout, retomada e webhook assinado)
- `staff/*` (atendimento e operação), `admin/*` (catálogo, equipe, agenda, políticas, auditoria)
- `/health` e `/ready` para o orquestrador

## Acessibilidade

Requisito de primeira classe (WCAG 2.2 AA, TalkBack/VoiceOver). Os tokens de cor das paletas clara,
escura e de alto contraste são verificados por teste automatizado
(`apps/mobile/src/theme/tokens.contrast.test.ts`) e o `audit:a11y` roda na CI.

Regras, verificações automáticas, **roteiro manual** e limitações conhecidas em
[docs/acessibilidade.md](docs/acessibilidade.md).

## Pendências conhecidas

- Execução do roteiro com leitor de tela em aparelhos reais (aguarda o APK).
- Pagamento online da OS (Mercado Pago) e "instalar na loja" a partir de um pedido.
- Clube de lavagens, fidelidade, 2FA do admin, NF-e e multiunidade (fase 6).
- Observabilidade externa (Sentry) e deploy.

## Convenções

- Commits seguem [Conventional Commits](https://www.conventionalcommits.org/).
- Dinheiro em centavos; datas em UTC no banco, regras no fuso `America/Sao_Paulo`.
- Decisões e desvios da especificação ficam em `docs/adr`.
