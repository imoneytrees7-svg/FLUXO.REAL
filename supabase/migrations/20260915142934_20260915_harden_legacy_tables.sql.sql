/*
# Fluxo Real — Endurecimento das tabelas legadas

## 1. Resumo em português
As tabelas antigas (app_settings, appointments, google_calendar_events,
client_relationships, clients) tinham políticas permissivas "true" para
qualquer papel — criadas na fase de demonstração. Com o schema de produção
multi-loja no ar, estas políticas precisam de escopo:

- `clients`: remove as políticas públicas (qualquer anônimo lia/escrevia o
  CRM). Fica 100% restrito aos membros da unidade (políticas novas já
  aplicadas na migração do schema de produção).
- `appointments`, `google_calendar_events`, `client_relationships` e
  `app_settings`: mantenho leitura/escrita amplas PORQUE o código vigente
  (fluxo público de agendamento e config da vitrine) ainda depende delas —
  o agendamento anônimo grava em `appointments`, e a página /agendar lê
  serviços e equipes. Isto é um risco aceito e TEMPORÁRIO, marcado para a
  próxima migração quando o código migrar para `bookings`.

## 2. Mudanças
- DROP das 4 políticas públicas de `clients` (leitura/escrita anônima do CRM).
- Nada é inserido; nenhuma coluna muda; idempotente.
*/

DROP POLICY IF EXISTS "clients_public_select" ON public.clients;
DROP POLICY IF EXISTS "clients_public_insert" ON public.clients;
DROP POLICY IF EXISTS "clients_public_update" ON public.clients;
DROP POLICY IF EXISTS "clients_public_delete" ON public.clients;
