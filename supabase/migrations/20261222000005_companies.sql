-- SaaS : chaque entreprise a son chat, ses fichiers et ses conversations. Rien n'est partagé entre elles.
alter type user_role add value if not exists 'owner'; -- gère le chat d'une entreprise ; ne voit aucune table du module « visites »

create table companies (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'),
  name       text not null check (length(name) between 2 and 60),
  -- standard : répond d'après les fichiers déposés. visits : en plus, parcours guidé, points de service et dossiers.
  engine     text not null default 'standard' check (engine in ('standard', 'visits')),
  color      text not null default '#0f766e' check (color ~ '^#[0-9a-f]{6}$'),
  contact    text not null default '' check (length(contact) <= 200),
  logo       text, -- image en base64, contrôlée à l'envoi
  logo_type  text check (logo_type in ('image/png', 'image/jpeg', 'image/webp')),
  -- Change à chaque réglage : l'index de recherche en mémoire se relit et le logo se recharge.
  revision   integer not null default 1,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
insert into companies (id, slug, name, engine, color) values ('00000000-0000-4000-8000-000000000001', 'airtel', 'Airtel', 'visits', '#e10512');

create table company_files (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name       text not null check (length(name) between 1 and 160),
  size       integer not null default 0,
  passages   integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (company_id, name)
);
create table company_passages (
  id         bigint generated always as identity primary key,
  company_id uuid not null references companies(id) on delete cascade,
  file_id    uuid not null references company_files(id) on delete cascade,
  kind       text not null check (kind in ('text', 'row', 'qa')),
  context    text not null default '', -- titres parents, utiles à la recherche
  heading    text not null default '',
  content    text not null
);
create index company_passages_company_idx on company_passages (company_id, id);

alter table users add column company_id uuid not null default '00000000-0000-4000-8000-000000000001' references companies(id) on delete cascade;
alter table users drop constraint users_check;
alter table users add constraint users_check check (role::text in ('admin', 'owner') or service_point_id is not null);
alter table conversations add column company_id uuid not null default '00000000-0000-4000-8000-000000000001' references companies(id) on delete cascade;
alter table conversations add column is_test boolean not null default false; -- essai de l'entreprise elle-même, hors des chiffres
create index conversations_company_idx on conversations (company_id, started_at desc);
-- Question restée sans réponse : l'entreprise la voit et peut y répondre une fois pour toutes.
alter table messages add column unanswered boolean not null default false;

create function app_company() returns uuid language sql stable as
  $$ select nullif(current_setting('app.company_id', true), '')::uuid $$;

alter table companies        enable row level security;
alter table company_files    enable row level security;
alter table company_passages enable row level security;
grant select on companies to app_user;
grant update (name, color, contact, logo, logo_type, revision) on companies to app_user;
grant select, insert, update, delete on company_files, company_passages to app_user;
create policy co_read   on companies for select to app_user using (id = app_company());
create policy co_manage on companies for update to app_user using (id = app_company() and app_role() = 'manager') with check (id = app_company());
create policy cf_manage on company_files for all to app_user
  using (company_id = app_company() and app_role() = 'manager') with check (company_id = app_company() and app_role() = 'manager');
create policy cf_read   on company_files for select to app_user using (company_id = app_company());
create policy cp_manage on company_passages for all to app_user
  using (company_id = app_company() and app_role() = 'manager') with check (company_id = app_company() and app_role() = 'manager');
create policy cp_read   on company_passages for select to app_user using (company_id = app_company());

-- L'administration d'une entreprise ne voit ni les comptes, ni le journal des autres.
grant select (company_id) on users to app_user;
drop policy users_read on users;
create policy users_read on users for select to app_user using (
  id = app_user_id()
  or (company_id = app_company() and (app_role() = 'admin' or (app_role() in ('agent', 'supervisor') and service_point_id = app_point()))));
drop policy audit_read on audit_logs;
create policy audit_read on audit_logs for select to app_user using (
  (app_role() = 'admin' and (actor_id is null or exists (select 1 from users u where u.id = actor_id)))
  or (app_role() = 'supervisor' and service_point_id = app_point()));
