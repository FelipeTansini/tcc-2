# ReservaFácil — Sistema de Reservas de Salas (Gestão Escolar)

Sistema real e completo de reservas de salas, com backend no **Supabase
(PostgreSQL + Auth + RLS)**. Sem mocks, sem dados falsos, sem
armazenamento em array ou LocalStorage: tudo o que o ADMIN cadastra ou
configura fica persistido no banco.

O painel visual (`index.html` / `style.css`) enviado originalmente foi
preservado como base — sidebar, cards, cores e componentes continuam os
mesmos; o que mudou foi conectar tudo a dados reais e adicionar as telas
administrativas.

## 1. Requisitos

- Node.js 18+
- Uma conta gratuita no [Supabase](https://supabase.com)
- (Opcional) Conta Google Cloud para habilitar login com Google

## 2. Criando o projeto no Supabase

1. Acesse [supabase.com](https://supabase.com) → **New project**.
2. Anote a **Project URL** e a **anon public key** (Settings → API). Você
   vai usá-las no `.env` — **nunca** use a `service_role key` no frontend.
3. Em **Database → Extensions**, habilite `pgcrypto` e `pg_cron` (o
   `schema.sql` também tenta habilitá-las, mas em alguns planos é
   necessário habilitar pela interface).

## 3. Rodando o schema.sql

1. Abra **SQL Editor** no painel do Supabase.
2. Cole todo o conteúdo de `supabase/schema.sql` e execute.
   Esse arquivo cria: tabelas, constraints, índices, triggers, funções
   (incluindo a expiração automática de reservas), RLS e todas as
   policies de segurança.
3. (Opcional, só em ambiente de desenvolvimento) Rode `supabase/seed.sql`
   para ter algumas salas e horários de exemplo. Não rode isso em
   produção — reservas e professores não devem ser "fingidos".

Se seu plano do Supabase não suportar `pg_cron`, veja a seção
**"Expiração automática sem pg_cron"** abaixo.

## 4. Variáveis de ambiente

```bash
cp .env.example .env
```

Preencha:

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_ANON_KEY_PUBLICA
```

## 5. Instalação e execução local

```bash
npm install
npm run dev
```

Acesse `http://localhost:5173/login.html` para entrar, e
`http://localhost:5173/index.html` para o painel (redireciona para o
login automaticamente se não houver sessão).

## 6. Autenticação e Auth

O sistema usa **Supabase Auth** (e-mail/senha por padrão). Ao criar um
usuário novo, o trigger `handle_new_user()` (dentro do `schema.sql`) cria
automaticamente uma linha em `profiles`, com `role = professor` e
`active = false` até que:

- exista um registro em `professors` com o mesmo e-mail (feito pelo
  ADMIN antes do primeiro login do professor), ou
- um ADMIN promova o usuário manualmente (veja seção 7).

### 6.1 Google OAuth (opcional)

1. No Google Cloud Console, crie credenciais OAuth 2.0 (tipo "Web
   application") e adicione como Redirect URI a URL que o Supabase
   mostrar em **Authentication → Providers → Google**.
2. Cole o Client ID/Secret no painel do Supabase e habilite o provider.
3. O botão "Entrar com Google" na tela de login já está pronto para
   funcionar assim que o provider estiver habilitado.

## 7. Criando o primeiro ADMIN (importante!)

Por segurança, **nenhum admin é criado automaticamente**. Depois do seu
primeiro login (com qualquer e-mail), rode no SQL Editor do Supabase:

```sql
update profiles
set role = 'admin', active = true
where email = 'seu-email@gmail.com';
```

Isso só pode ser feito diretamente no banco (com suas credenciais de
projeto), nunca pelo frontend — o `schema.sql` bloqueia qualquer
tentativa de um usuário comum alterar a própria `role` ou o próprio
`active` (trigger `prevent_role_self_escalation`).

O domínio `@gmail.com` é apenas uma convenção sugerida na especificação
do produto para identificar administradores "candidatos" — a segurança
real nunca depende do domínio do e-mail, só da `role` gravada no banco.

## 8. Cadastrando professores

1. Faça login como ADMIN.
2. Vá em **Professores → Novo professor** e informe nome + e-mail
   institucional.
3. Configure o domínio institucional aceito em **Configurações →
   Instituição** (ex.: `instituicao.edu.br`) — isso é só para orientação
   visual/documental; o vínculo real acontece pelo e-mail exato
   cadastrado em `professors`.
4. Quando o professor fizer login pela primeira vez com esse e-mail, o
   trigger `handle_new_user()` vincula automaticamente `profiles.id` a
   `professors.profile_id` e ativa o acesso — desde que o registro em
   `professors` esteja `active = true`.

## 9. Horários (time_slots)

Os horários **não são fixos no código**. O ADMIN cria os intervalos em
**Horários**, sempre dentro da janela `07:10`–`16:00`. O banco valida
isso com `CHECK` constraints (`chk_time_window`, `chk_time_order`) —
mesmo que alguém tente inserir um horário fora da janela via API
diretamente, o PostgreSQL recusa.

## 10. Expiração automática das reservas

A função `expire_reservations()` (em `schema.sql`) varre reservas
`confirmed`/`active` cujo `expires_at` já passou e marca como `expired`,
preenchendo `completed_at`. Ela é agendada via **pg_cron** para rodar a
cada 5 minutos:

```sql
select cron.schedule(
  'expire-reservations-every-5-min',
  '*/5 * * * *',
  $$select expire_reservations();$$
);
```

O frontend também chama essa função (via `supabase.rpc('expire_reservations')`)
ao abrir telas críticas (dashboard, reservas, calendário, tela de nova
reserva), só para refletir o estado mais atualizado possível na
interface — mas a fonte da verdade e a garantia de que isso acontece
mesmo sem ninguém com o navegador aberto é sempre o `pg_cron` no banco.

### Expiração automática sem pg_cron

Se seu plano Supabase não tiver `pg_cron` disponível, use uma
**Supabase Edge Function agendada (Scheduled Trigger / Cron Job)** que
simplesmente chama:

```ts
await supabase.rpc('expire_reservations');
```

a cada 5 minutos. Isso continua sendo 100% server-side — não depende do
computador do administrador estar ligado.

## 11. Conflito de reservas

Duas reservas para a mesma sala + data + horário são impedidas por um
**índice único parcial** no PostgreSQL
(`uq_reservation_slot`), então mesmo duas requisições simultâneas não
conseguem gerar uma dupla reserva — o banco recusa a segunda com erro
`23505`, que o frontend traduz para uma mensagem amigável.

## 12. RLS — o que cada papel pode fazer

| Ação                              | Professor | Admin |
|-----------------------------------|:---------:|:-----:|
| Ver salas/horários                | ✅        | ✅    |
| Criar/editar/excluir salas        | ❌        | ✅    |
| Criar/editar/excluir horários     | ❌        | ✅    |
| Cadastrar/editar professores      | ❌        | ✅    |
| Criar reserva em próprio nome     | ✅        | ✅    |
| Ver reservas de outros professores| ❌        | ✅    |
| Cancelar própria reserva          | ✅        | ✅    |
| Cancelar reserva de outro         | ❌        | ✅    |
| Ver/editar configurações          | ❌        | ✅    |
| Ver auditoria                     | ❌        | ✅    |
| Alterar a própria role            | ❌        | ❌ (só via SQL direto) |

Tudo isso é garantido no PostgreSQL (RLS + triggers), não apenas
escondendo botões no frontend.

## 13. Estrutura do projeto

```
src/
├── auth/          → login, sessão, guarda de rotas
├── components/     → sidebar, topbar, modal (reaproveitam o CSS original)
├── lib/            → cliente Supabase único
├── pages/          → cada tela do painel (dashboard, salas, horários...)
├── services/       → toda a comunicação com o Supabase (CRUD real)
├── styles/         → style.css original + adições
├── utils/          → formatação, toasts
├── login.js
└── main.js         → router (hash-based) + bootstrap da app
supabase/
├── schema.sql       → schema completo, RLS, triggers, funções
└── seed.sql         → dados de exemplo (dev apenas)
```

## 14. Build e Deploy

```bash
npm run build
npm run preview   # testar o build localmente
```

O projeto gera dois entry points: `index.html` (painel) e `login.html`.

### Vercel

1. Importe o repositório.
2. Framework preset: **Vite**.
3. Configure as env vars `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`
   em Project Settings → Environment Variables.
4. Build command: `npm run build` · Output dir: `dist`.

### Netlify

1. Build command: `npm run build`
2. Publish directory: `dist`
3. Configure as mesmas env vars em Site settings → Environment variables.

## 15. Disponibilidade 24/7

O frontend é 100% estático (Vercel/Netlify) e o backend é o Supabase —
nada depende do computador do administrador estar ligado. Não há
`setInterval` de heartbeat nem loops artificiais no código: a
disponibilidade do banco é responsabilidade do plano Supabase
contratado, e a expiração automática roda dentro do próprio Postgres via
`pg_cron`.

## 16. Timezone

Todo o sistema trata datas/horas em `America/Sao_Paulo`
(`src/utils/format.js` no frontend e `at time zone 'America/Sao_Paulo'`
nas funções do banco).

## 17. Segurança — resumo

- Toda escrita sensível passa por RLS + `is_admin()`.
- `service_role key` nunca é usada no frontend.
- Role e status `active` de um usuário só mudam via SQL direto (admin)
  ou por um admin autenticado através da própria aplicação.
- Constraints de banco (não só validação de formulário) impedem
  horários fora da janela permitida e reservas conflitantes.
- Auditoria (`audit_logs`) registra automaticamente criação/edição/
  exclusão de salas, horários, professores, reservas e configurações.

## 18. O que ainda vale revisar antes de produção

- Ajustar as regras de antecedência mínima/cancelamento em
  `before_insert_reservation()` para aplicar `min_booking_notice_minutes`
  e `min_cancel_notice_minutes` conforme a necessidade exata da sua
  instituição (a estrutura de configuração já existe em
  `system_settings`; a validação de antecedência pode ser adicionada na
  função sem mudar o restante do sistema).
- Testar exaustivamente as policies de RLS com usuários reais de cada
  papel antes de liberar em produção (ver seção 52 da especificação
  original — testes de ADMIN, PROFESSOR e tentativas de acesso
  administrativo por professor).
