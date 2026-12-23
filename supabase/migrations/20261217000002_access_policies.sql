-- Contrôle d'accès au niveau de la base.
-- L'application ouvre une transaction, prend le rôle app_user, puis déclare l'acteur
-- via app.* ; ces politiques s'appliquent même si un contrôle applicatif est oublié.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_user') then
    create role app_user nologin;
  end if;
end $$;
do $$ begin execute format('grant app_user to %I', current_user); end $$;

create function app_role() returns text language sql stable as
  $$ select nullif(current_setting('app.role', true), '') $$;
create function app_user_id() returns uuid language sql stable as
  $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
create function app_point() returns uuid language sql stable as
  $$ select nullif(current_setting('app.point_id', true), '')::uuid $$;
create function app_client_key() returns text language sql stable as
  $$ select nullif(current_setting('app.client_key', true), '') $$;

-- Fonctions security definer : évitent la récursion entre politiques.
create function has_consent(p_case uuid, p_scope text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from consent_records
                 where case_id = p_case and revoked_at is null and p_scope = any (scopes))
$$;

create function staff_can_access_case(p_case uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from visit_cases c
    where c.id = p_case
      and app_role() in ('agent', 'supervisor')
      and c.service_point_id = app_point()
      and c.status not in ('cancelled', 'expired')
      and (c.status = 'closed' or c.expires_at > now())
      and (c.origin = 'walk_in' or has_consent(c.id, 'summary')))
$$;

create function client_can_access_case(p_case uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app_role() = 'client' and (
    exists (select 1 from visit_cases where id = p_case and client_key = app_client_key())
    or exists (select 1 from case_access_grants
               where case_id = p_case and client_key = app_client_key() and expires_at > now()))
$$;

create function staff_can_read_transcript(p_conversation uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from visit_cases c
                 where c.conversation_id = p_conversation
                   and staff_can_access_case(c.id) and has_consent(c.id, 'transcript'))
$$;

-- RLS partout : toute table sans politique est inaccessible à app_user (et aux rôles Supabase).
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'schema_migrations' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

grant usage on schema public to app_user;
grant select, insert, update, delete on service_points, service_hours, service_exceptions,
  service_point_services, knowledge_documents, knowledge_chunks to app_user;
grant select on service_catalog, visit_cases, consent_records, case_events, audit_logs to app_user;
grant select (id, email, full_name, role, service_point_id, is_active, data_origin, created_at) on users to app_user;
grant select, insert on conversations, messages, case_notes, case_messages, feedback, case_checklist_items to app_user;
grant update (state, intent, locale, last_active_at) on conversations to app_user;
grant update (done_at, done_by) on case_checklist_items to app_user;
grant update (status, assigned_to, arrived_at, accepted_at, started_at, closed_at, outcome,
  closing_reason, recollect_minutes) on visit_cases to app_user;
grant insert on case_events to app_user;

-- Référentiels : lecture publique, écriture administrateur
create policy sp_read  on service_points for select to app_user using (is_active or app_role() = 'admin');
create policy sp_admin on service_points for all to app_user using (app_role() = 'admin') with check (app_role() = 'admin');
create policy sh_read  on service_hours for select to app_user using (true);
create policy sh_admin on service_hours for all to app_user using (app_role() = 'admin') with check (app_role() = 'admin');
create policy se_read  on service_exceptions for select to app_user using (true);
create policy se_admin on service_exceptions for all to app_user using (app_role() = 'admin') with check (app_role() = 'admin');
create policy sps_read  on service_point_services for select to app_user using (true);
create policy sps_admin on service_point_services for all to app_user using (app_role() = 'admin') with check (app_role() = 'admin');
create policy sc_read  on service_catalog for select to app_user using (true);

create policy kd_read  on knowledge_documents for select to app_user using (status = 'validated' or app_role() = 'admin');
create policy kd_admin on knowledge_documents for all to app_user using (app_role() = 'admin') with check (app_role() = 'admin');
create policy kc_read  on knowledge_chunks for select to app_user using (
  exists (select 1 from knowledge_documents d where d.id = document_id)); -- hérite de kd_read
create policy kc_admin on knowledge_chunks for all to app_user using (app_role() = 'admin') with check (app_role() = 'admin');

create policy users_read on users for select to app_user using (
  app_role() = 'admin' or id = app_user_id()
  or (app_role() in ('agent', 'supervisor') and service_point_id = app_point()));

-- Conversations : leur client uniquement ; l'agent seulement avec consentement « transcript »
create policy conv_client on conversations for all to app_user
  using (app_role() = 'client' and client_key = app_client_key())
  with check (app_role() = 'client' and client_key = app_client_key());
create policy msg_client on messages for all to app_user
  using (app_role() = 'client' and exists (select 1 from conversations c where c.id = conversation_id))
  with check (app_role() = 'client' and exists (select 1 from conversations c where c.id = conversation_id));
create policy msg_staff on messages for select to app_user using (staff_can_read_transcript(conversation_id));

-- Dossiers : l'administrateur n'a volontairement aucun accès au contenu
create policy vc_staff_read   on visit_cases for select to app_user using (staff_can_access_case(id));
create policy vc_client_read  on visit_cases for select to app_user using (client_can_access_case(id));
create policy vc_staff_update on visit_cases for update to app_user
  using (staff_can_access_case(id)) with check (service_point_id = app_point());

create policy ck_read   on case_checklist_items for select to app_user using (staff_can_access_case(case_id));
create policy ck_update on case_checklist_items for update to app_user using (staff_can_access_case(case_id));
create policy ev_read   on case_events for select to app_user
  using (staff_can_access_case(case_id) or client_can_access_case(case_id));
create policy ev_insert on case_events for insert to app_user
  with check (staff_can_access_case(case_id) and actor_type = 'staff' and actor_id = app_user_id());
create policy notes_staff on case_notes for select to app_user using (staff_can_access_case(case_id));
create policy notes_insert on case_notes for insert to app_user
  with check (staff_can_access_case(case_id) and author_id = app_user_id());
create policy cm_read on case_messages for select to app_user
  using (staff_can_access_case(case_id) or client_can_access_case(case_id));
create policy cm_staff_insert on case_messages for insert to app_user
  with check (staff_can_access_case(case_id) and author = 'agent' and author_id = app_user_id());
create policy cm_client_insert on case_messages for insert to app_user
  with check (client_can_access_case(case_id) and author = 'client' and author_id is null);
create policy consent_read on consent_records for select to app_user
  using (staff_can_access_case(case_id) or client_can_access_case(case_id));
create policy fb_read on feedback for select to app_user
  using (staff_can_access_case(case_id) or client_can_access_case(case_id));
create policy fb_insert on feedback for insert to app_user with check (client_can_access_case(case_id));

create policy audit_read on audit_logs for select to app_user using (
  app_role() = 'admin' or (app_role() = 'supervisor' and service_point_id = app_point()));
