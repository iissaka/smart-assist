-- La plateforme installe et règle le chat de chaque entreprise. Les entreprises reçoivent leur chat, sans accès aux réglages.
alter table users add column is_platform boolean not null default false;
update users set is_platform = true where role = 'admin';
-- L'ancien accès des entreprises à leurs réglages est fermé (comptes gardés, désactivés).
update users set is_active = false where role = 'owner';

-- Une entreprise demande son chat depuis la page publique ; l'administration générale le crée.
create table company_requests (
  id         uuid primary key default gen_random_uuid(),
  company    text not null check (length(company) between 2 and 60),
  full_name  text not null check (length(full_name) between 2 and 120),
  contact    text not null check (length(contact) between 4 and 200), -- téléphone ou e-mail, pour rappeler la personne
  message    text not null default '' check (length(message) <= 1000),
  status     text not null default 'new' check (status in ('new', 'done')),
  company_id uuid references companies(id) on delete set null,
  created_at timestamptz not null default now()
);
-- Lue et écrite par le serveur seulement : aucune règle d'accès pour le rôle applicatif.
alter table company_requests enable row level security;
