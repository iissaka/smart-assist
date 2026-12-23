-- SaaS : abonnements des entreprises, rapports d'activité et canaux du chat (Telegram, WhatsApp).
-- Toutes ces tables sont lues et écrites par le serveur seulement, après contrôle de l'administration générale.

create table plans (
  id        uuid primary key default gen_random_uuid(),
  name      text not null unique check (length(name) between 2 and 40),
  price     integer check (price between 0 and 100000000), -- FCFA ; vide : prix à fixer
  days      integer not null check (days between 1 and 3660),
  trial     boolean not null default false,
  is_active boolean not null default true,
  sort      integer not null default 0
);
insert into plans (name, price, days, trial, sort) values ('Essai', 0, 14, true, 1), ('Mensuel', null, 30, false, 2), ('Annuel', null, 365, false, 3);

create table subscriptions (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  plan_id    uuid references plans(id) on delete set null,
  plan_name  text not null, -- recopiés : un changement de formule ne réécrit pas le passé
  price      integer,
  trial      boolean not null default false,
  starts_on  date not null,
  ends_on    date not null check (ends_on >= starts_on),
  note       text not null default '' check (length(note) <= 500),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index subscriptions_company_idx on subscriptions (company_id, ends_on desc);

create table payments (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references companies(id) on delete cascade,
  subscription_id uuid references subscriptions(id) on delete set null,
  amount          integer not null check (amount between 1 and 100000000),
  method          text not null check (method in ('especes', 'airtel_money', 'mobile_money', 'virement', 'autre')),
  reference       text not null default '' check (length(reference) <= 120),
  paid_on         date not null,
  created_by      uuid references users(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index payments_company_idx on payments (company_id, paid_on desc);

-- manual : suspendu par l'administration ; subscription : abonnement expiré depuis plus de 7 jours.
alter table companies add column suspended_by text check (suspended_by in ('manual', 'subscription'));
update companies set suspended_by = 'manual' where not is_active;
alter table companies add column report_frequency text not null default 'none' check (report_frequency in ('none', 'daily', 'weekly'));
alter table companies add column report_email text not null default '' check (length(report_email) <= 200);
alter table companies add column report_phone text not null default '' check (length(report_phone) <= 30);

create table company_reports (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references companies(id) on delete cascade,
  kind         text not null check (kind in ('daily', 'weekly', 'manual')),
  period_start timestamptz not null,
  period_end   timestamptz not null,
  data         jsonb not null, -- chiffres figés au moment du rapport
  created_at   timestamptz not null default now(),
  emailed_at   timestamptz,
  email_error  text,
  whatsapp_at  timestamptz,
  unique (company_id, kind, period_start)
);

create table company_channels (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  kind       text not null check (kind in ('telegram', 'whatsapp')),
  public     jsonb not null default '{}', -- nom du bot, numéro affiché : jamais de secret
  secret     text not null,               -- chiffré (AES-256-GCM)
  status     text not null default 'pending' check (status in ('pending', 'connected')),
  created_at timestamptz not null default now(),
  unique (company_id, kind)
);

alter table plans            enable row level security;
alter table subscriptions    enable row level security;
alter table payments         enable row level security;
alter table company_reports  enable row level security;
alter table company_channels enable row level security;
