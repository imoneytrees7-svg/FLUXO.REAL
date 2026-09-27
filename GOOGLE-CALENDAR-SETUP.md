# Google Agenda — ativação do Fluxo Real

O domínio canônico para a autorização é **https://fluxoreal.net.br**.

## 1. Banco de dados

Para uma instalação existente, faça a ativação em duas etapas para preservar os
agendamentos durante o deploy:

1. Antes do merge, crie somente a tabela protegida `google_calendar_connections`,
   seus índices, RLS e permissões de `service_role`. No ambiente de produção
   esta etapa foi registrada como `google_calendar_connections_additive`
   (`20260927023519`). As permissões de reserva pública permanecem ativas.
2. Publique a versão nova e confirme que o deploy está READY e que a rota
   pública de agendamento responde.
3. Execute a migration idempotente
   `supabase/migrations/20260926193000_google_calendar_connections_and_booking_integrity.sql`
   para remover a inserção anônima direta e instalar o bloqueio de reservas
   sobrepostas. Confira que a reserva pelo endpoint novo continua funcionando.

Em uma instalação nova e vazia, a migration completa pode ser aplicada antes
do primeiro deploy. O backend exige `SUPABASE_SERVICE_ROLE_KEY` somente na Vercel.

## 2. Google Cloud

1. Crie ou selecione o projeto Google Cloud da Fluxo Real e ative a **Google Calendar API**.
2. Configure o consentimento OAuth do aplicativo com audiência **External**.
3. Adicione os escopos `calendar.events`, `calendar.events.freebusy`, `openid` e `email`.
4. Crie um OAuth Client ID do tipo **Web application**.
5. Cadastre a URI de redirecionamento autorizada, exatamente:
   `https://fluxoreal.net.br/api/calendar/callback`
6. Durante os testes, adicione as contas de teste dos profissionais à lista de usuários de teste.
   Para uso estável por usuários externos, publique o aplicativo e cumpra a verificação
   solicitada pelo Google para os escopos escolhidos.

## 3. Variáveis privadas da Vercel

Em **Production**, configure:

- `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (já usadas pelo aplicativo).
- `SUPABASE_SERVICE_ROLE_KEY` (somente servidor; não prefixe com `NEXT_PUBLIC_`).
- `APP_ORIGIN=https://fluxoreal.net.br`.
- `GOOGLE_CALENDAR_CLIENT_ID` e `GOOGLE_CALENDAR_CLIENT_SECRET` do cliente Web.
- `GOOGLE_CALENDAR_TOKEN_KEY`: chave aleatória de 32 bytes codificada em base64.
  Você pode gerá-la com `openssl rand -base64 32`. Preserve a mesma chave em todos
  os deploys; trocá-la invalida os tokens já cifrados.

Não inclua os valores privados em commits, issues, mensagens ou variáveis `NEXT_PUBLIC_`.

## 4. Verificação

1. Cadastre um profissional ativo com o mesmo e-mail da conta Google que será usada.
   Para autorizar na própria sessão, ele deve ter uma conta ativa de colaborador na barbearia.
2. Em **Google Agenda**, clique em **Conectar Google** e autorize a conta.
3. No link público da barbearia, faça uma reserva de teste. Confira a linha em
   `bookings` e o evento na agenda do profissional.
   Repita com uma reserva criada manualmente no dashboard.
4. Crie um compromisso diretamente no Google no próximo horário de atendimento;
   abra novamente o link público e confirme que o intervalo ficou indisponível.
5. Cancele a reserva no dashboard e confira a remoção do evento.
6. Se houve falha temporária de comunicação, o proprietário pode usar
   **Sincronizar agendamentos pendentes** em Google Agenda.

O banco e a aplicação podem ser preparados sem as credenciais Google, mas o
botão de conexão só funcionará após os passos 2 e 3 e o deploy em produção.
