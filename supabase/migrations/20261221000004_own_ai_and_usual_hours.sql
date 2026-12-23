-- IA du projet : ce que le réseau a compris de chaque message, les phrases corrigées par l'administration, les modèles réentraînés.
alter table messages add column heard text, add column heard_score real;

create table ai_examples (
  id         uuid primary key default gen_random_uuid(),
  text       text not null check (length(text) between 1 and 1000),
  label      text, -- null : phrase écartée, à ne plus proposer
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (text)
);
create table ai_models (
  id         bigint generated always as identity primary key,
  trained_at timestamptz not null default now(),
  control    real not null,
  learned    integer not null,
  weights    text not null
);
-- Aucune politique : seul le service interne y accède, après contrôle du rôle.
alter table ai_examples enable row level security;
alter table ai_models enable row level security;

-- Heure de fermeture habituelle, connue même quand le reste de l'horaire ne l'est pas.
alter table service_points add column usual_closes time;
update service_points set usual_closes = '20:00' where data_origin = 'real' and hours_status = 'unknown';
