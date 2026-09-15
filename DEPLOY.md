# Fluxo Real — Guia de Deploy em Produção (fluxoreal.app)

Este guia cobre a publicação do Fluxo Real na Vercel ou Netlify, conectado ao
Supabase, com o sistema iniciando **zerado** e pronto para o proprietário
cadastrar seus próprios dados.

---

## 1. Variáveis de ambiente

O projeto é **Next.js**, portanto as variáveis usam o prefixo `NEXT_PUBLIC_`
(o equivalente Next.js do `VITE_` — variáveis `VITE_*` não teriam efeito).

Copie o arquivo `.env.example` e preencha:

| Variável | Onde pegar | Para que serve |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | Endereço do banco |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → anon public | Chave pública do navegador |
| `NEXT_PUBLIC_USE_MOCK_DATA` | Você define | `false` em produção (sistema limpo); `true` só em desenvolvimento local com dados de teste |

> A `anon key` é pública por design — a segurança vem das políticas RLS do
> banco (já aplicadas). Nunca use a `service_role key` no navegador.

## 2. Supabase: checagens antes de publicar

1. **Migrações aplicadas**: o schema de produção (`barbershops`, `profiles`,
   `services`, `professionals`, `clients`, `bookings`, `staff_invites`,
   bucket `service-media`) já foi aplicado. Confira em
   Supabase → Database → Migrations.
2. **Autenticação → URL Configuration**: adicione as URLs do site publicado
   (ex.: `https://fluxoreal.app`, `https://fluxoreal.app/login`) em
   *Redirect URLs*.
3. **Auth → Providers → Email**: habilitado (padrão). Confirmação por
   e-mail desligada = o dono entra direto após o cadastro (fica pendente de
   aprovação, que é o mecanismo de controle).
4. **Storage → service-media**: bucket criado automaticamente (público,
   5 MB, JPG/PNG/WebP).

## 3. Deploy na Vercel

1. Suba o projeto para um repositório GitHub.
2. Em vercel.com → *Add New Project* → importe o repositório.
3. Em *Environment Variables*, cadrie as três variáveis da tabela acima
   (marque para Production, Preview e Development).
4. Clique em *Deploy*. A Vercel detecta Next.js automaticamente.

## 3b. Deploy na Netlify (alternativa)

1. Em app.netlify.com → *Add new site* → *Import an existing project*.
2. Build command: `npm run build` (o `netlify.toml` já está configurado com
   o plugin oficial do Next.js).
3. Em *Site configuration → Environment variables*, cadastre as mesmas três
   variáveis.
4. *Deploy site*.

## 4. Domínio fluxoreal.app

**Vercel**: Project → Settings → Domains → *Add* → `fluxoreal.app` e
`www.fluxoreal.app`. A Vercel mostra os registros DNS:

- Na sua registradora, aponte `A @` para o IP indicado pela Vercel e
  `CNAME www` para `cname.vercel-dns.com`.

**Netlify**: Site configuration → Domain management → *Add a domain* →
siga os mesmos registros (o Netlify usa load balancer próprio, ex.
`apex-loadbalancer.netlify.app`).

O certificado SSL é emitido automaticamente nas duas plataformas.

## 5. Primeiro acesso (pós-deploy)

1. Acesse `https://fluxoreal.app/login` → aba **Criar Conta** → tipo
   **Barbeiro / Admin**.
2. A primeira conta de proprietário é **aprovada automaticamente** ao criar
   a barbearia (nome + endereço público do link).
3. Cadastre serviços (com fotos de capa), equipe (convidando barbeiros com
   o código de convite na aba Profissionais) e personalize as configurações.
4. Teste o link público: `https://fluxoreal.app/agendar/<seu-slug>`.

> Contas de **dono/equipe criadas depois** da primeira ficam pendentes e
> aparecem no card "Aprovações pendentes" do dashboard do dono.

## 6. Checklist final

- [ ] As 3 variáveis de ambiente cadastradas na plataforma de deploy
- [ ] `NEXT_PUBLIC_USE_MOCK_DATA=false` em produção
- [ ] Redirect URLs do Supabase incluem o domínio final
- [ ] DNS do fluxoreal.app propagado e HTTPS ativo
- [ ] Conta do dono criada, barbearia criada, aprovação automática OK
- [ ] Serviço de teste com foto de capa enviada
- [ ] Agendamento de teste pelo link público funcionando

## 7. Backup dos dados de demonstração

O backup completo dos dados anteriores à virada está em
`backups/supabase-demo-backup-2026-09-15.json` (agendamentos, equipe,
configurações e eventos de calendário). Não é necessário restaurá-lo em
produção — serve de arquivo histórico.
