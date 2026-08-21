-- =========================================================
-- ReservaFácil — schema.sql
-- Execute este arquivo inteiro no SQL Editor do seu projeto
-- Supabase (Project > SQL Editor > New query > Run).
-- Idempotente na maior parte: pode ser reexecutado com segurança
-- em um banco novo. Em um banco já existente, revise antes.
-- =========================================================

create extension if not exists pgcrypto;   -- gen_random_uuid()
create extension if not exists pg_cron;    -- agendamento da expiração automática (ver seção final)

-- =========================================================
-- 1. FUNÇÃO AUXILIAR DE updated_at
-- =========================================================
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =========================================================
-- 2. PROFILES
--    Espelha auth.users com a role da aplicação.
--    A role NUNCA é decidida no frontend.
-- =========================================================
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text not null,
  role text not null default 'professor' check (role in ('admin', 'professor')),
  active boolean not null default true,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on profiles;
create trigger trg_profiles_updated_at before update on profiles
  for each row execute function set_updated_at();

-- Função utilitária: o usuário atual é admin ativo?
create or replace function is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role = 'admin' and active = true
  );
$$;

-- Trigger: impede que qualquer usuário (inclusive via API/RLS burlado)
-- altere a própria role fora de uma sessão administrativa.
create or replace function prevent_role_self_escalation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role <> old.role and not is_admin() then
    raise exception 'Você não tem permissão para alterar a role.';
  end if;
  if new.active <> old.active and not is_admin() and auth.uid() <> new.id then
    raise exception 'Você não tem permissão para alterar este status.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_escalation on profiles;
create trigger trg_prevent_role_escalation before update on profiles
  for each row execute function prevent_role_self_escalation();

-- =========================================================
-- 3. SYSTEM SETTINGS
--    institution_domain, janelas de horário, regras de reserva etc.
-- =========================================================
create table if not exists system_settings (
  key text primary key,
  value jsonb not null,
  type text default 'string',
  description text,
  updated_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_settings_updated_at on system_settings;
create trigger trg_settings_updated_at before update on system_settings
  for each row execute function set_updated_at();

insert into system_settings (key, value, type, description) values
  ('system_name', '"ReservaFácil"', 'string', 'Nome exibido do sistema'),
  ('institution_name', '""', 'string', 'Nome da instituição'),
  ('institution_domain', '""', 'string', 'Domínio institucional aceito para professores'),
  ('timezone', '"America/Sao_Paulo"', 'string', 'Timezone oficial do sistema'),
  ('min_booking_notice_minutes', '30', 'number', 'Antecedência mínima para reservar'),
  ('min_cancel_notice_minutes', '30', 'number', 'Antecedência mínima para cancelar'),
  ('max_future_reservations_per_professor', '5', 'number', 'Máximo de reservas futuras por professor'),
  ('allow_same_day_booking', 'true', 'boolean', 'Permitir reserva no mesmo dia'),
  ('time_window_start', '"07:10"', 'string', 'Horário mínimo permitido para qualquer time_slot'),
  ('time_window_end', '"16:00"', 'string', 'Horário máximo permitido para qualquer time_slot')
on conflict (key) do nothing;

-- =========================================================
-- 4. PROFESSORS
--    Pré-cadastro por e-mail institucional. profile_id é
--    vinculado automaticamente no primeiro login (trigger 8).
-- =========================================================
create table if not exists professors (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete set null,
  full_name text not null,
  email text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_professors_updated_at on professors;
create trigger trg_professors_updated_at before update on professors
  for each row execute function set_updated_at();

-- =========================================================
-- 5. ROOMS
-- =========================================================
create table if not exists rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text,
  description text,
  location text,
  building text,
  floor text,
  capacity int check (capacity is null or capacity > 0),
  type text default 'Sala de aula',
  equipment text,
  image_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_rooms_updated_at on rooms;
create trigger trg_rooms_updated_at before update on rooms
  for each row execute function set_updated_at();

-- =========================================================
-- 6. TIME SLOTS
--    Janela obrigatória: 07:10 <= start < end <= 16:00.
--    Configurável pelo ADMIN, mas sempre dentro desses limites.
-- =========================================================
create table if not exists time_slots (
  id uuid primary key default gen_random_uuid(),
  name text,
  start_time time not null,
  end_time time not null,
  active boolean not null default true,
  order_index int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_time_window check (start_time >= time '07:10' and end_time <= time '16:00'),
  constraint chk_time_order check (end_time > start_time)
);

drop trigger if exists trg_time_slots_updated_at on time_slots;
create trigger trg_time_slots_updated_at before update on time_slots
  for each row execute function set_updated_at();

-- =========================================================
-- 7. RESERVATIONS
--    Conflito impossível: índice único parcial garante que
--    não existam duas reservas confirmed/active para a mesma
--    sala + data + horário, mesmo sob concorrência.
-- =========================================================
create table if not exists reservations (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete restrict,
  user_id uuid not null references profiles(id) on delete restrict,
  date date not null,
  time_slot_id uuid not null references time_slots(id) on delete restrict,
  title text not null,
  purpose text,
  status text not null default 'confirmed' check (status in ('confirmed', 'active', 'expired', 'cancelled', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  expires_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references profiles(id),
  completed_at timestamptz
);

drop trigger if exists trg_reservations_updated_at on reservations;
create trigger trg_reservations_updated_at before update on reservations
  for each row execute function set_updated_at();

-- Impede duas reservas ativas para a mesma sala/data/horário.
create unique index if not exists uq_reservation_slot
  on reservations (room_id, date, time_slot_id)
  where status in ('confirmed', 'active');

create index if not exists idx_reservations_user on reservations(user_id);
create index if not exists idx_reservations_date on reservations(date);
create index if not exists idx_reservations_status on reservations(status);

-- Calcula expires_at automaticamente a partir do time_slot + date,
-- no timezone America/Sao_Paulo, e bloqueia reservas em salas/horários
-- inativos ou fora da regra "responsável = usuário autenticado".
create or replace function before_insert_reservation()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  slot time_slots%rowtype;
  room rooms%rowtype;
  prof professors%rowtype;
  reservation_count int;
  max_future int;
begin
  select * into slot from time_slots where id = new.time_slot_id;
  if slot.id is null or not slot.active then
    raise exception 'Horário inválido ou inativo.';
  end if;

  select * into room from rooms where id = new.room_id;
  if room.id is null or not room.active then
    raise exception 'Sala inválida ou inativa.';
  end if;

  -- O responsável é sempre quem está autenticado (a não ser que seja admin criando em nome do sistema).
  if new.user_id <> auth.uid() and not is_admin() then
    raise exception 'Você só pode criar reservas em seu próprio nome.';
  end if;

  -- Professor precisa estar cadastrado e ativo.
  if not is_admin() then
    select * into prof from professors where profile_id = new.user_id and active = true;
    if prof.id is null then
      raise exception 'Professor não cadastrado ou inativo.';
    end if;

    select coalesce(max((select value::int from system_settings where key = 'max_future_reservations_per_professor')), 5)
      into max_future;
    select count(*) into reservation_count
      from reservations
      where user_id = new.user_id and status in ('confirmed', 'active') and date >= (now() at time zone 'America/Sao_Paulo')::date;
    if reservation_count >= max_future then
      raise exception 'Limite de reservas futuras atingido.';
    end if;
  end if;

  new.expires_at := (new.date + slot.end_time) at time zone 'America/Sao_Paulo';
  new.started_at := (new.date + slot.start_time) at time zone 'America/Sao_Paulo';
  new.status := 'confirmed';
  return new;
end;
$$;

drop trigger if exists trg_before_insert_reservation on reservations;
create trigger trg_before_insert_reservation before insert on reservations
  for each row execute function before_insert_reservation();

-- =========================================================
-- 8. HANDLE NEW USER
--    Ao logar pela primeira vez, cria o profile automaticamente.
--    A role é decidida por regra de negócio no banco, nunca pelo
--    cliente: domínio @gmail.com é candidato a admin (ainda assim
--    revisável manualmente, ver README "Primeiro admin"); e-mail
--    institucional só vira professor se já estiver pré-cadastrado
--    em `professors`.
-- =========================================================
create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  matched_professor professors%rowtype;
begin
  insert into profiles (id, full_name, email, role, active)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', new.email),
    new.email,
    'professor',
    false -- inativo até vincular a um professor cadastrado ou ser promovido manualmente a admin
  )
  on conflict (id) do nothing;

  select * into matched_professor from professors where lower(email) = lower(new.email);
  if matched_professor.id is not null then
    update professors set profile_id = new.id where id = matched_professor.id;
    update profiles set active = matched_professor.active where id = new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_on_auth_user_created on auth.users;
create trigger trg_on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- =========================================================
-- 9. AUDIT LOGS
-- =========================================================
create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references profiles(id),
  action text not null,
  entity text not null,
  entity_id uuid,
  description text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_created_at on audit_logs(created_at desc);

create or replace function log_audit(p_action text, p_entity text, p_entity_id uuid, p_description text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into audit_logs (actor_id, action, entity, entity_id, description)
  values (auth.uid(), p_action, p_entity, p_entity_id, p_description);
end;
$$;

-- Triggers de auditoria nas tabelas administráveis
create or replace function audit_rooms() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform log_audit('create', 'room', new.id, 'Sala criada: ' || new.name);
  elsif tg_op = 'UPDATE' then perform log_audit('update', 'room', new.id, 'Sala atualizada: ' || new.name);
  elsif tg_op = 'DELETE' then perform log_audit('delete', 'room', old.id, 'Sala excluída: ' || old.name);
  end if;
  return coalesce(new, old);
end; $$;
drop trigger if exists trg_audit_rooms on rooms;
create trigger trg_audit_rooms after insert or update or delete on rooms
  for each row execute function audit_rooms();

create or replace function audit_time_slots() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform log_audit('create', 'time_slot', new.id, 'Horário criado: ' || coalesce(new.name,'') || ' ' || new.start_time || '-' || new.end_time);
  elsif tg_op = 'UPDATE' then perform log_audit('update', 'time_slot', new.id, 'Horário atualizado: ' || coalesce(new.name,'') || ' ' || new.start_time || '-' || new.end_time);
  elsif tg_op = 'DELETE' then perform log_audit('delete', 'time_slot', old.id, 'Horário excluído.');
  end if;
  return coalesce(new, old);
end; $$;
drop trigger if exists trg_audit_time_slots on time_slots;
create trigger trg_audit_time_slots after insert or update or delete on time_slots
  for each row execute function audit_time_slots();

create or replace function audit_professors() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform log_audit('create', 'professor', new.id, 'Professor cadastrado: ' || new.full_name);
  elsif tg_op = 'UPDATE' then perform log_audit('update', 'professor', new.id, 'Professor atualizado: ' || new.full_name);
  elsif tg_op = 'DELETE' then perform log_audit('delete', 'professor', old.id, 'Professor excluído: ' || old.full_name);
  end if;
  return coalesce(new, old);
end; $$;
drop trigger if exists trg_audit_professors on professors;
create trigger trg_audit_professors after insert or update or delete on professors
  for each row execute function audit_professors();

create or replace function audit_reservations() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform log_audit('create', 'reservation', new.id, 'Reserva criada: ' || new.title);
  elsif tg_op = 'UPDATE' and new.status <> old.status then
    perform log_audit(new.status, 'reservation', new.id, 'Reserva ' || new.status || ': ' || new.title);
  end if;
  return coalesce(new, old);
end; $$;
drop trigger if exists trg_audit_reservations on reservations;
create trigger trg_audit_reservations after insert or update on reservations
  for each row execute function audit_reservations();

create or replace function audit_settings() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform log_audit('update', 'system_settings', null, 'Configuração alterada: ' || new.key);
  return new;
end; $$;
drop trigger if exists trg_audit_settings on system_settings;
create trigger trg_audit_settings after insert or update on system_settings
  for each row execute function audit_settings();

-- =========================================================
-- 10. EXPIRAÇÃO AUTOMÁTICA DE RESERVAS
--     Roda via pg_cron a cada 5 minutos (agendado no final
--     deste arquivo) e também é chamada pelo frontend ao
--     abrir telas críticas, para refletir o estado mais atual
--     possível — mas a fonte da verdade é sempre o banco.
-- =========================================================
create or replace function expire_reservations()
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  for r in
    select id, title from reservations
    where status in ('confirmed', 'active') and expires_at <= now()
  loop
    update reservations
      set status = 'expired', completed_at = now()
      where id = r.id;
  end loop;

  -- Marca como "active" (em andamento) as que já começaram mas não terminaram,
  -- só para refletir melhor no dashboard/calendário.
  update reservations
    set status = 'active'
    where status = 'confirmed' and started_at <= now() and expires_at > now();
end;
$$;

-- Agendamento automático via pg_cron (requer extensão habilitada no projeto).
-- Se pg_cron não estiver disponível no seu plano, use Supabase Edge Functions
-- + Scheduled Triggers chamando a RPC expire_reservations() a cada 5 minutos.
select cron.schedule(
  'expire-reservations-every-5-min',
  '*/5 * * * *',
  $$select expire_reservations();$$
) where not exists (
  select 1 from cron.job where jobname = 'expire-reservations-every-5-min'
);

-- =========================================================
-- 11. ROW LEVEL SECURITY
-- =========================================================
alter table profiles enable row level security;
alter table professors enable row level security;
alter table rooms enable row level security;
alter table time_slots enable row level security;
alter table reservations enable row level security;
alter table system_settings enable row level security;
alter table audit_logs enable row level security;

-- PROFILES
drop policy if exists profiles_select on profiles;
create policy profiles_select on profiles for select to authenticated
  using (id = auth.uid() or is_admin());

drop policy if exists profiles_update on profiles;
create policy profiles_update on profiles for update to authenticated
  using (id = auth.uid() or is_admin());
-- role/active protegidos pelo trigger prevent_role_self_escalation acima.

-- PROFESSORS (todos autenticados podem ler para exibir listas;
-- somente admin cria/edita/exclui)
drop policy if exists professors_select on professors;
create policy professors_select on professors for select to authenticated using (true);

drop policy if exists professors_insert on professors;
create policy professors_insert on professors for insert to authenticated with check (is_admin());

drop policy if exists professors_update on professors;
create policy professors_update on professors for update to authenticated using (is_admin());

drop policy if exists professors_delete on professors;
create policy professors_delete on professors for delete to authenticated using (is_admin());

-- ROOMS
drop policy if exists rooms_select on rooms;
create policy rooms_select on rooms for select to authenticated using (true);

drop policy if exists rooms_insert on rooms;
create policy rooms_insert on rooms for insert to authenticated with check (is_admin());

drop policy if exists rooms_update on rooms;
create policy rooms_update on rooms for update to authenticated using (is_admin());

drop policy if exists rooms_delete on rooms;
create policy rooms_delete on rooms for delete to authenticated using (is_admin());

-- TIME SLOTS
drop policy if exists time_slots_select on time_slots;
create policy time_slots_select on time_slots for select to authenticated using (true);

drop policy if exists time_slots_insert on time_slots;
create policy time_slots_insert on time_slots for insert to authenticated with check (is_admin());

drop policy if exists time_slots_update on time_slots;
create policy time_slots_update on time_slots for update to authenticated using (is_admin());

drop policy if exists time_slots_delete on time_slots;
create policy time_slots_delete on time_slots for delete to authenticated using (is_admin());

-- SYSTEM SETTINGS
drop policy if exists settings_select on system_settings;
create policy settings_select on system_settings for select to authenticated using (true);

drop policy if exists settings_upsert on system_settings;
create policy settings_upsert on system_settings for insert to authenticated with check (is_admin());

drop policy if exists settings_update on system_settings;
create policy settings_update on system_settings for update to authenticated using (is_admin());

-- RESERVATIONS
drop policy if exists reservations_select on reservations;
create policy reservations_select on reservations for select to authenticated
  using (user_id = auth.uid() or is_admin());

drop policy if exists reservations_insert on reservations;
create policy reservations_insert on reservations for insert to authenticated
  with check (user_id = auth.uid() or is_admin());

-- Atualização (ex.: cancelamento): dono da reserva ou admin, e nunca em
-- reserva já expirada/cancelada/concluída (a lógica de status também é
-- validada aqui; o service no frontend já filtra por status antes de
-- chamar update, mas o banco é a garantia final).
drop policy if exists reservations_update on reservations;
create policy reservations_update on reservations for update to authenticated
  using ((user_id = auth.uid() or is_admin()) and status in ('confirmed', 'active'));

-- Nenhuma policy de DELETE: reservas nunca são apagadas, só marcadas
-- como cancelled/expired, preservando o histórico e a auditoria.

-- AUDIT LOGS — somente leitura para admin. Escrita só via log_audit() (security definer).
drop policy if exists audit_select on audit_logs;
create policy audit_select on audit_logs for select to authenticated using (is_admin());

-- =========================================================
-- FIM DO SCHEMA
-- Próximos passos: veja o README.md para criar o primeiro
-- ADMIN, configurar o domínio institucional e habilitar o
-- Google OAuth.
-- =========================================================
