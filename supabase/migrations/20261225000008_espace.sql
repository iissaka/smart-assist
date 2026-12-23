-- Espace entreprise : le gérant (owner) et ses employés (member) suivent l'activité de leur chat sur /espace.
-- Les réglages du chat (fichiers, apparence, abonnement, canaux) restent à l'administration générale.
alter type user_role add value if not exists 'member';
alter table users drop constraint users_check;
alter table users add constraint users_check check (role::text in ('admin', 'owner', 'member') or service_point_id is not null);

-- Client qui demande à être rappelé depuis le chat, avec son accord. Effacé 30 jours après la demande.
create table company_leads (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name       text not null check (length(name) between 2 and 80),
  phone      text not null check (phone ~ '^[0-9 +().-]{6,20}$'),
  question   text not null default '' check (length(question) <= 500),
  status     text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now(),
  done_at    timestamptz,
  done_by    uuid references users(id) on delete set null
);
create index company_leads_company_idx on company_leads (company_id, created_at desc);
-- Lue et écrite par le serveur seulement, toujours filtrée sur l'entreprise de la session.
alter table company_leads enable row level security;
