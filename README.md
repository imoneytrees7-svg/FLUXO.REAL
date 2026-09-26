# FLUXO.REAL

[![Open in Bolt](https://bolt.new/static/open-in-bolt.svg)](https://bolt.new/~/sb1-q1vazcq5)

## Checkout de assinaturas (em preparação)

A migração `supabase/migrations/20260926003001_prepare_billing_subscriptions_without_enforcement.sql` foi aplicada ao projeto Supabase Fluxo Real em 26/09/2026. As tabelas `owner_shops` e `billing_accounts` e as regras de acesso já existem. O padrão de `billing_required` é **false**: barbearias atuais e novas continuam acessíveis enquanto a Stripe não estiver configurada. Nenhuma cobrança foi ativada. As alterações da aplicação estão no PR #1 em rascunho e ainda não foram publicadas em produção.

### Quando a ligação à Stripe estiver corrigida

1. Crie na Stripe preços recorrentes mensais em BRL: Starter R$ 49, Pro VIP R$ 97 e Empire R$ 197. Configure o Customer Portal para esses planos.
2. Na Vercel, defina `STRIPE_SECRET_KEY`, `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_EMPIRE`, `SUPABASE_SERVICE_ROLE_KEY` e `APP_ORIGIN` (URL HTTPS pública). Nunca use o prefixo `NEXT_PUBLIC_` nas chaves secretas. Mantenha `BILLING_ENABLED=false`.
3. Configure na Stripe o webhook `https://www.fluxoreal.net.br/api/billing/webhook` para `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.created`, `customer.subscription.updated` e `customer.subscription.deleted`. Defina `STRIPE_WEBHOOK_SECRET` na Vercel.
4. Publique o PR, teste uma compra e os eventos de assinatura num ambiente de teste isolado, confirme o cadastro de barbearia e as regras de cada plano. Só depois, numa **nova migração** no Supabase de produção, execute `ALTER TABLE public.barbershops ALTER COLUMN billing_required SET DEFAULT true;` e defina `BILLING_ENABLED=true` na Vercel com redeploy. Essa alteração do padrão aplica-se somente a barbearias criadas a partir daí. As existentes só entram na cobrança quando pagarem a primeira assinatura.

Não reaplique manualmente a migração do PR ao projeto Supabase Fluxo Real: ela já consta no histórico do banco como versão `20260926003001`. Para outros ambientes Supabase, aplique as migrações normalmente na ordem. O fluxo de pagamento real e o webhook ainda dependem de validação com credenciais Stripe.
