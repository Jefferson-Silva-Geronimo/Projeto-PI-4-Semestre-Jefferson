# ADR 0005 — Loja, pagamentos e painel

- Status: aceito
- Data: 2026-10-11

## Decisões

1. **Adapter de pagamento.** `PaymentGateway` isola o Mercado Pago (Checkout Pro). Sem
   `MERCADOPAGO_ACCESS_TOKEN`, desenvolvimento usa um gateway de teste e produção responde
   `503 PAYMENT_NOT_CONFIGURED` em vez de simular cobrança. Em produção, informar o token exige
   `MERCADOPAGO_WEBHOOK_SECRET`.
2. **Webhook.** Valida a assinatura (`x-signature`, HMAC-SHA256 com `ts`, `request-id` e
   `data.id`), consulta o pagamento no provedor e confere o valor em centavos. É idempotente
   (atualização condicional pelo status lido) e uma notificação `pending` atrasada nunca rebaixa
   um pagamento decidido.
3. **Pagamento aprovado após expirar.** Tenta reservar o estoque novamente; sem saldo, registra
   `PAYMENT_APPROVED_AFTER_EXPIRY` para reembolso manual.
4. **Estorno no provedor.** Cancela o pedido e gera alerta de auditoria; o estoque não volta
   sozinho (BR-20). Cancelamento pela equipe devolve o estoque e deixa o reembolso para o
   Mercado Pago, registrando o motivo.
5. **Sem rota de criação direta de pedido** (F2): pedidos só nascem pelo checkout.
6. **Expiração.** Job a cada minuto (advisory lock) fecha pedidos vencidos e devolve a reserva
   (F3); o cliente pode retomar o pagamento enquanto não expirar (F4).
7. **Container.** `createContainer` compõe os serviços; HTTP e jobs compartilham instâncias.

## Consequências

- Para ativar pagamentos o negócio só precisa preencher as variáveis `MERCADOPAGO_*` e informar a
  URL pública do webhook (`/v1/payments/webhook`).
