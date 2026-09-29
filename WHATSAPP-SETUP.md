# WhatsApp por barbearia — Fluxo Real

## Estado e responsabilidades

O botão **Conectar WhatsApp pela Meta** em Configurações só é liberado quando o
aplicativo empresarial do Fluxo Real estiver configurado. Informar apenas o
número no campo WhatsApp permite envio **manual** via WhatsApp Web; não autoriza
envio automático. Cada proprietário autoriza sua conta empresarial no cadastro
oficial da Meta. O PIN de registro, quando necessário, é informado na própria
plataforma e enviado à Meta sem ser gravado.

O backend associa WABA, telefone e token criptografado à unidade do proprietário.
O número retornado pela Meta é verificado consultando a lista de telefones da
WABA autorizada; valores do navegador não são aceitos como comprovação.
O token nunca é disponibilizado pela API da plataforma a clientes ou profissionais.
Status do modelo aprovado e do registro do número determinam se o envio está ativo.
Não há modo de usar um número global para clientes de outras barbearias.

## Configuração inicial única do Fluxo Real na Meta

1. Criar/configurar uma aplicação empresarial da Meta elegível para
   **WhatsApp Embedded Signup** (Tech Provider ou Solution Partner conforme o
   produto); concluir verificações e permissões comerciais requeridas pela Meta.
   Configurar a modalidade de coexistência se for necessário manter o número
   num aplicativo WhatsApp Business existente. Esta autorização é interativa.
2. Em **Facebook Login for Business**, criar a configuração de Embedded Signup
   para WhatsApp e permitir o domínio `fluxoreal.net.br` entre os domínios
   JavaScript/OAuth aceitos. Obter o App ID e o Configuration ID.
3. Na Meta, configurar webhook com URL
   `https://fluxoreal.net.br/api/whatsapp/webhook`, o mesmo token de verificação
   da variável `META_WEBHOOK_VERIFY_TOKEN`, assinar o campo **messages** e
   usar o App Secret para a verificação HMAC de eventos recebidos.
4. Para uso no domínio principal, adicionar em **Vercel → Environment Variables → Production**:
   `META_APP_ID`, `META_APP_SECRET`, `META_EMBEDDED_SIGNUP_CONFIG_ID`,
   `META_GRAPH_API_VERSION` (`vNN.N`), `META_WEBHOOK_VERIFY_TOKEN`,
   `WHATSAPP_TOKEN_KEY` (32 bytes em base64; gerar com `openssl rand -base64 32`)
   e `BOOKING_CANCELLATION_SECRET` (gerar com `openssl rand -hex 32`).
   O segredo de cancelamento deve permanecer estável: trocá-lo invalida os links.
   Nenhuma destas variáveis usa o prefixo `NEXT_PUBLIC_`.
5. Aplicar primeiro a migration
   `supabase/migrations/20260927150327_whatsapp_connections_per_barbershop.sql`
   e `supabase/migrations/20260928000429_whatsapp_token_expiration.sql`,
   verificar RLS e publicar o código. As duas migrations já foram aplicadas ao
   projeto Supabase de produção; verificar o histórico antes de rodar novamente. Não é necessário inserir tokens da
   barbearia em variáveis da Vercel.

## Teste da prévia PR #10 (não publicado no domínio principal)

A branch `codex/whatsapp-per-barbershop-embedded-signup` possui deploy Preview
protegido por autenticação da Vercel. `APP_ORIGIN`, `META_APP_ID`,
`META_EMBEDDED_SIGNUP_CONFIG_ID`, `META_GRAPH_API_VERSION`,
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e
`NEXT_PUBLIC_SITE_URL` foram configuradas somente nessa branch. As chaves
privadas continuam apenas em Production; portanto, **o botão não pode conectar
um número nessa prévia até habilitar as credenciais necessárias no Preview**.
Atribuir `META_APP_SECRET`, `WHATSAPP_TOKEN_KEY`,
`BOOKING_CANCELLATION_SECRET`, `META_WEBHOOK_VERIFY_TOKEN` e
`SUPABASE_SERVICE_ROLE_KEY` a esta branch daria à prévia acesso ao aplicativo
Meta e ao banco de produção. Esta ampliação de acesso exige aprovação específica
antes da alteração; nunca copiar valores para a documentação ou para o chat.
As variáveis de ambiente alteradas só entram num novo deploy Preview.

Para o login Google funcionar na prévia, autorizar o caminho exato `/auth/callback`
do hostname da prévia na lista de redirects do Supabase Auth. Permitir também
o hostname exato da prévia para o JavaScript SDK no aplicativo Meta. O dono
precisará obter acesso à prévia protegida antes do teste. Sem essas permissões,
não instruir o dono a conectar. O template de cancelamento aponta ao domínio
principal: teste completo do link só é possível após disponibilizar a rota
`/cancelar/[token]` também nesse domínio, com avaliação do impacto nas reservas.

## Proprietário da barbearia

1. Abrir **Configurações → WhatsApp → Conectar WhatsApp pela Meta**;
   entrar na Meta, selecionar a empresa e autorizar o telefone. A Meta pode
   exigir confirmação do número e aceite dos seus termos.
2. Quando solicitado, informar o PIN de seis dígitos de verificação em duas
   etapas para concluir o registro na Cloud API. Este PIN não é persistido.
3. A plataforma cria ou consulta automaticamente o modelo Utility
   `fluxo_real_agendamento_confirmado`, idioma `pt_BR`, com seis variáveis
   (cliente, barbearia, serviço, data/hora, profissional e endereço) e botão
   de URL dinâmica `https://fluxoreal.net.br/cancelar/{{1}}`.
   A aprovação depende da Meta e pode não ser imediata. Até estar
   **APPROVED**, a plataforma informa a pendência e não envia automaticamente.

## Agendamentos e recuperação manual

Ao reservar, o cliente decide se autoriza receber a confirmação por WhatsApp.
A reserva persiste mesmo se a API da Meta falhar. A plataforma só envia se
houver consentimento, número registrado e modelo aprovado naquela barbearia.
O link assinado de cancelamento respeita antecedência mínima de três horas.

Na **Agenda → Enviar mensagem manual**, um profissional pode digitar nome,
WhatsApp do cliente, serviço, profissional, data e horário, ajustar a mensagem
e abrir o WhatsApp Web. O envio depende da confirmação humana no navegador e
funciona mesmo sem Cloud API. A agenda também oferece o botão de mensagem
para reservas existentes quando a unidade informa o número de WhatsApp.

## Testes necessários antes de ativar para clientes

- Em duas barbearias reais, conectar números diferentes e verificar que a
  confirmação sai do número da unidade correta.
- Fazer reservas com e sem consentimento e verificar recebimento, falha e
  estado `delivered` recebido pelo webhook.
- Cancelar por link antes e depois das três horas; confirmar atualização do
  horário e remoção do evento Google da reserva quando existir.
- Desconectar/expirar credenciais na Meta e verificar que reservas continuam
  aceitas sem anunciar que uma mensagem foi entregue.

Documentação oficial: [Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview),
[implantação](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/implementation),
[onboarding Tech Provider](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-customers-as-a-tech-provider).
