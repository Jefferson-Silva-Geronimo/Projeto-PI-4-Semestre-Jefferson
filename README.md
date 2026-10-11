# AutoCenter

App para Centro Automotivo / Lava-Rápido: agendamento por box, ordem de serviço com aprovação de
extras pelo cliente, caixa, loja com Mercado Pago (retirada na loja) e painel de gestão.

> Status: **Fase 0 – Fundação** em andamento.

## Estrutura

```
apps/api            API REST (Node 22, Express 5, TypeScript, Zod)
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

cp apps/api/.env.example apps/api/.env      # ajuste JWT_SECRET e demais valores
npm run dev -w @autocenter/api               # API em http://localhost:3333
npm run start -w @autocenter/mobile          # app Expo
```

Banco local: `docker compose -f docker-compose.dev.yml up -d`.

Imagem de produção da API: `docker build -f apps/api/Dockerfile -t autocenter-api .`
(multi-stage, usuário não root, `node dist/server.js`).

## Qualidade

| Comando                | O que faz                               |
| ---------------------- | --------------------------------------- |
| `npm run lint`         | ESLint em todo o monorepo               |
| `npm run typecheck`    | `tsc --noEmit` em cada workspace        |
| `npm test`             | Vitest (API, contracts) e Jest (mobile) |
| `npm run format:check` | Prettier                                |

A CI (`.github/workflows/ci.yml`) executa essas etapas e `npm audit`.

## Variáveis de ambiente (API)

Veja `apps/api/.env.example`. O boot falha se `JWT_SECRET` tiver menos de 32 caracteres ou se
`CORS_ORIGINS` for vazio/`*` em produção.

## Acessibilidade

Requisito de primeira classe (WCAG 2.2 AA, TalkBack/VoiceOver). Os tokens de cor das paletas clara,
escura e de alto contraste são verificados por teste automatizado de contraste
(`apps/mobile/src/theme/tokens.contrast.test.ts`).

Limitações conhecidas serão listadas aqui a cada fase.

## Convenções

- Commits seguem [Conventional Commits](https://www.conventionalcommits.org/).
- Dinheiro em centavos; datas em UTC no banco, regras no fuso `America/Sao_Paulo`.
