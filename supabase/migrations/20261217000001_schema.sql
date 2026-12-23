-- Airtel Smart Assist (prototype indépendant) : schéma relationnel
-- Compatible PostgreSQL 15+ / Supabase et PGlite (mode démonstration).

create extension if not exists vector;
create extension if not exists unaccent;

create type user_role     as enum ('agent', 'supervisor', 'admin');
create type point_kind    as enum ('agence', 'point_agree', 'revendeur');
create type hours_status  as enum ('verified', 'unverified', 'unknown');
create type case_status   as enum ('submitted', 'accepted', 'in_progress', 'info_requested', 'closed', 'cancelled', 'expired');
create type case_priority as enum ('normal', 'elevated', 'high');
create type case_origin   as enum ('prepared', 'walk_in');
create type case_outcome  as enum ('resolved', 'partially_resolved', 'escalated', 'not_resolved', 'no_show');
create type doc_status    as enum ('draft', 'validated', 'archived');
-- seed : jeu fictif livré ; demo_live : activité créée pendant une démo ; real : pilote autorisé
create type data_origin   as enum ('seed', 'demo_live', 'real');

-- ───────────── Points de service ─────────────
create table service_points (
  id                     uuid primary key default gen_random_uuid(),
  code                   text not null unique check (code ~ '^[A-Z0-9-]{3,20}$'),
  name                   text not null check (length(name) between 3 and 120),
  kind                   point_kind not null,
  capabilities_confirmed boolean not null default false,
  city                   text not null,
  district               text not null default '',
  address                text not null default '',
  lat                    double precision not null check (lat between -90 and 90),
  lng                    double precision not null check (lng between -180 and 180),
  phone                  text,
  hours_status           hours_status not null default 'unknown',
  hours_source           text,
  hours_verified_at      date,
  is_active              boolean not null default true,
  data_origin            data_origin not null default 'seed',
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check (hours_status <> 'verified' or hours_verified_at is not null)
);
create index service_points_geo_idx  on service_points (lat, lng) where is_active;
create index service_points_city_idx on service_points (lower(city));

create table service_hours (
  id               uuid primary key default gen_random_uuid(),
  service_point_id uuid not null references service_points(id) on delete cascade,
  weekday          smallint not null check (weekday between 1 and 7), -- 1 = lundi
  opens            time not null,
  closes           time not null,
  check (closes > opens),
  unique (service_point_id, weekday, opens)
);

create table service_exceptions (
  id               uuid primary key default gen_random_uuid(),
  service_point_id uuid not null references service_points(id) on delete cascade,
  on_date          date not null,
  is_closed        boolean not null default true,
  opens            time,
  closes           time,
  reason           text not null default '',
  is_confirmed     boolean not null default false,
  check (is_closed or (opens is not null and closes is not null and closes > opens)),
  unique (service_point_id, on_date)
);

create table service_catalog (
  code      text primary key check (code ~ '^[a-z_]{3,40}$'),
  label_fr  text not null,
  label_ha  text not null,
  position  smallint not null default 0,
  is_active boolean not null default true
);

create table service_point_services (
  service_point_id uuid not null references service_points(id) on delete cascade,
  service_code     text not null references service_catalog(code) on delete cascade,
  primary key (service_point_id, service_code)
);
create index sps_code_idx on service_point_services (service_code);

-- ───────────── Utilisateurs internes ─────────────
create table users (
  id               uuid primary key default gen_random_uuid(),
  email            text not null unique check (email = lower(email)),
  full_name        text not null,
  password_hash    text not null,
  role             user_role not null,
  service_point_id uuid references service_points(id) on delete restrict,
  is_active        boolean not null default true,
  failed_attempts  smallint not null default 0,
  locked_until     timestamptz,
  data_origin      data_origin not null default 'seed',
  created_at       timestamptz not null default now(),
  check (role = 'admin' or service_point_id is not null)
);

create table staff_sessions (
  token_hash text primary key,
  user_id    uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index staff_sessions_user_idx on staff_sessions (user_id);

-- ───────────── Base documentaire ─────────────
create table knowledge_documents (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null,
  locale          text not null check (locale ~ '^[a-z]{2}$'),
  domain          text not null references service_catalog(code),
  title           text not null check (length(title) between 3 and 200),
  content         text not null check (length(content) between 20 and 20000),
  simple_summary  text,
  is_guide        boolean not null default false, -- procédure pas à pas : un paragraphe = une étape
  status          doc_status not null default 'draft',
  source_label    text not null,
  injection_flags text[] not null default '{}',
  version         integer not null default 1,
  validated_by    uuid references users(id) on delete set null,
  validated_at    timestamptz,
  data_origin     data_origin not null default 'seed',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (slug, locale),
  -- Un document suspect ne peut jamais être validé, même par erreur applicative.
  check (status <> 'validated' or (validated_at is not null and cardinality(injection_flags) = 0))
);

create table knowledge_chunks (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references knowledge_documents(id) on delete cascade,
  position    smallint not null,
  content     text not null,
  tsv         tsvector not null,
  embedding   vector(384) not null,
  unique (document_id, position)
);
create index knowledge_chunks_tsv_idx on knowledge_chunks using gin (tsv);
create index knowledge_chunks_vec_idx on knowledge_chunks using hnsw (embedding vector_cosine_ops);

-- ───────────── Conversations ─────────────
create table conversations (
  id             uuid primary key default gen_random_uuid(),
  client_key     text not null, -- empreinte SHA-256 du jeton anonyme du navigateur
  locale         text not null default 'fr',
  state          jsonb not null default '{}',
  intent         text references service_catalog(code),
  data_origin    data_origin not null,
  started_at     timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  erased_at      timestamptz
);
create index conversations_client_idx  on conversations (client_key, last_active_at desc);
create index conversations_started_idx on conversations (started_at);

create table messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references conversations(id) on delete cascade,
  role            text not null check (role in ('client', 'assistant')),
  content         text not null,
  payload         jsonb not null default '{}',
  provider        text,
  was_redacted    boolean not null default false,
  created_at      timestamptz not null default clock_timestamp()
);
create index messages_conversation_idx on messages (conversation_id, id);

-- ───────────── Dossiers de visite ─────────────
create table visit_cases (
  id                 uuid primary key default gen_random_uuid(),
  reference          text not null unique, -- opaque et aléatoire
  qr_token_hash      text not null unique,
  conversation_id    uuid references conversations(id) on delete set null,
  client_key         text,
  origin             case_origin not null default 'prepared',
  service_point_id   uuid not null references service_points(id) on delete restrict,
  service_code       text not null references service_catalog(code),
  locale             text not null default 'fr',
  summary            text not null default '',
  summary_provider   text not null default 'local',
  details            jsonb not null default '{}',
  recommended_action text not null default '',
  priority           case_priority not null default 'normal',
  priority_reason    text not null default '',
  status             case_status not null default 'submitted',
  assigned_to        uuid references users(id) on delete set null,
  submitted_at       timestamptz not null default now(),
  arrived_at         timestamptz,
  accepted_at        timestamptz,
  started_at         timestamptz,
  closed_at          timestamptz,
  outcome            case_outcome,
  closing_reason     text,
  recollect_minutes  smallint check (recollect_minutes between 0 and 240),
  expires_at         timestamptz not null,
  scrubbed_at        timestamptz,
  data_origin        data_origin not null,
  check (origin = 'walk_in' or client_key is not null),
  check (status <> 'closed' or (closed_at is not null and outcome is not null))
);
create unique index visit_cases_one_open_per_conversation
  on visit_cases (conversation_id) where status not in ('cancelled', 'expired');
create index visit_cases_queue_idx  on visit_cases (service_point_id, status, submitted_at desc);
create index visit_cases_client_idx on visit_cases (client_key);
create index visit_cases_expiry_idx on visit_cases (expires_at) where status not in ('closed', 'cancelled', 'expired');

-- Accès accordé à un autre navigateur après vérification « référence + code de dossier »
create table case_access_grants (
  case_id    uuid not null references visit_cases(id) on delete cascade,
  client_key text not null,
  expires_at timestamptz not null,
  primary key (case_id, client_key)
);

create table case_checklist_items (
  id         uuid primary key default gen_random_uuid(),
  case_id    uuid not null references visit_cases(id) on delete cascade,
  position   smallint not null,
  label      text not null,
  required   boolean not null default true,
  agent_only boolean not null default false, -- contrôle réservé à un agent habilité
  done_at    timestamptz,
  done_by    uuid references users(id) on delete set null,
  unique (case_id, position)
);

create table case_events (
  id          bigint generated always as identity primary key,
  case_id     uuid not null references visit_cases(id) on delete cascade,
  type        text not null,
  from_status case_status,
  to_status   case_status,
  actor_type  text not null check (actor_type in ('client', 'staff', 'system')),
  actor_id    uuid references users(id) on delete set null,
  created_at  timestamptz not null default clock_timestamp()
);
create index case_events_case_idx on case_events (case_id, id);

-- Notes internes : jamais visibles par le client (voir politiques RLS)
create table case_notes (
  id         uuid primary key default gen_random_uuid(),
  case_id    uuid not null references visit_cases(id) on delete cascade,
  author_id  uuid references users(id) on delete set null,
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp()
);
create index case_notes_case_idx on case_notes (case_id, created_at);

-- Échanges visibles par le client (demandes de complément)
create table case_messages (
  id         uuid primary key default gen_random_uuid(),
  case_id    uuid not null references visit_cases(id) on delete cascade,
  author     text not null check (author in ('agent', 'client')),
  author_id  uuid references users(id) on delete set null,
  body       text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default clock_timestamp()
);
create index case_messages_case_idx on case_messages (case_id, created_at);

create table consent_records (
  id              uuid primary key default gen_random_uuid(),
  case_id         uuid not null references visit_cases(id) on delete cascade,
  scopes          text[] not null check (scopes <@ array['summary', 'transcript'] and 'summary' = any (scopes)),
  policy_version  text not null,
  locale          text not null,
  granted_at      timestamptz not null default now(),
  revoked_at      timestamptz
);
create unique index consent_active_idx on consent_records (case_id) where revoked_at is null;

create table feedback (
  id         uuid primary key default gen_random_uuid(),
  case_id    uuid not null unique references visit_cases(id) on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  comment    text check (length(comment) <= 500),
  created_at timestamptz not null default now()
);

-- ───────────── Sécurité ─────────────
create table audit_logs (
  id               bigint generated always as identity primary key,
  at               timestamptz not null default clock_timestamp(),
  actor_type       text not null check (actor_type in ('client', 'staff', 'system', 'anonymous')),
  actor_id         uuid, -- pas de clé étrangère : la trace survit au compte
  action           text not null,
  entity           text,
  entity_id        text,
  service_point_id uuid,
  success          boolean not null default true,
  metadata         jsonb not null default '{}'
);
create index audit_logs_at_idx     on audit_logs (at desc);
create index audit_logs_action_idx on audit_logs (action, at desc);

create table rate_limits (
  key          text not null,
  window_start timestamptz not null,
  count        integer not null default 1,
  primary key (key, window_start)
);
