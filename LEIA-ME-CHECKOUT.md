# Fluxo Real — entrega técnica do checkout de assinaturas

## O que esta atualização prepara

- Página pública `/planos` com os três planos e página `/plano` dentro do painel.
- Criação de Checkout Stripe mensal, portal de assinaturas, webhook assinado e sincronização de acesso no Supabase.
- Starter: no máximo três profissionais ativos. Pro VIP: links VIP, CRM `/marketing` e personalização visual. Empire: múltiplas unidades. Após downgrade para Starter, os profissionais ativos além dos três mais antigos são pausados, sem apagar seus registros. Após downgrade do Empire, agendas das unidades adicionais ficam indisponíveis.
- Barbearias existentes preservam o acesso anterior até optarem por pagar pela primeira vez. Uma vez assinantes, cancelamento ou expiração suspendem o acesso pago.

## Ordem de publicação

1. Copie os arquivos do ZIP para os mesmos caminhos no repositório GitHub. Compare alterações já feitas no GitHub antes de substituir arquivos existentes. Não inclua o `.env` local. O projeto utiliza `npm install` e `npm run build` por padrão.
2. Na Stripe, crie três produtos com preços **recorrentes mensais em BRL**: Starter R$ 49, Pro VIP R$ 97, Empire R$ 197. Copie os três identificadores `price_...`. No Customer Portal, habilite alteração entre exatamente esses três preços, atualização de cartão e cancelamento. Defina as regras de prorrateio que serão apresentadas ao cliente. Configure a marca Fluxo Real (logo e cores) na Stripe. Se desejar `checkout.fluxoreal.net.br`, configure o domínio personalizado e DNS na Stripe; é um recurso tarifado pela Stripe.
3. Na Vercel, cadastre em **Production**: `STRIPE_SECRET_KEY`, `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_EMPIRE`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_ORIGIN` (exatamente a origem HTTPS em que o site é acessado, incluindo `www` se for o caso). Mantenha as variáveis Supabase públicas já existentes. Configure `BILLING_ENABLED=false` no primeiro deploy. Nunca prefixe as chaves secretas com `NEXT_PUBLIC_`.
4. Faça esse primeiro deploy. No SQL Editor do Supabase **do mesmo projeto usado na Vercel**, execute **uma vez** o conteúdo integral de `supabase/migrations/20260925150000_billing_subscriptions.sql`. Confirme que a execução terminou sem erro. A migração cria tabelas, regras e funções; lojas já existentes recebem `billing_required=false`.
5. Na Stripe, configure endpoint de webhook `https://SEU-DOMINIO/api/billing/webhook` e selecione `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. Copie o segredo `whsec_...` para `STRIPE_WEBHOOK_SECRET` em Production na Vercel.
6. Verifique os preços, as chaves, a migração e o endpoint na **mesma modalidade** (teste ou produção). Ative `BILLING_ENABLED=true` em Production e faça redeploy. Teste uma conta nova em Starter, upgrade, downgrade, cartão recusado, cancelamento, links VIP e criação de unidade Empire. Antes de cobrar clientes reais, use uma conta Stripe em modalidade de teste e um ambiente Vercel de teste com Supabase separado.

## Limitações verificadas

- Não há conta Stripe conectada neste ambiente: produtos, chaves, DNS, webhook e pagamentos reais **não** foram criados nem testados ponta a ponta. O código compila com `npm run build` e `npm run typecheck`; a SQL não foi executada no banco de produção.
- O controle de Google Calendar atual do projeto **não** realiza OAuth nem sincroniza com a API do Google: a ação de conectar foi desabilitada na interface para não mostrar conexão fictícia. A opção prometida no Pro VIP ainda exige implementação antes de lançar comercialmente esse plano com essa descrição.
- O suporte prioritário e o gerente de conta do Empire exigem processo operacional fora do código. Confirme a capacidade de oferecê-los antes de publicar essa oferta.
- Os três produtos de teste criados na loja Shopify anterior permanecem **rascunhos** e não participam desta cobrança dedicada.
