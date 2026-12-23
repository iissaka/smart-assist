-- Le dossier appartient à l'agence : l'administration lit tous les dossiers, le client n'en ouvre aucun.

create or replace function staff_can_access_case(p_case uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from visit_cases c
    where c.id = p_case
      and (app_role() = 'admin' or (app_role() in ('agent', 'supervisor') and c.service_point_id = app_point()))
      and c.status not in ('cancelled', 'expired')
      and (c.status = 'closed' or c.expires_at > now())
      and (c.origin = 'walk_in' or has_consent(c.id, 'summary')))
$$;

-- Traiter reste réservé au point de service : l'administration consulte, sans modifier.
create function staff_can_treat_case(p_case uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app_role() in ('agent', 'supervisor') and staff_can_access_case(p_case)
$$;
alter policy vc_staff_update on visit_cases using (staff_can_treat_case(id));
alter policy ck_update on case_checklist_items using (staff_can_treat_case(case_id));
alter policy ev_insert on case_events with check (staff_can_treat_case(case_id) and actor_type = 'staff' and actor_id = app_user_id());
alter policy notes_insert on case_notes with check (staff_can_treat_case(case_id) and author_id = app_user_id());
alter policy cm_staff_insert on case_messages with check (staff_can_treat_case(case_id) and author = 'agent' and author_id = app_user_id());

-- Le client ne garde que son reçu : référence, QR code, accord et avis. Plus d'ouverture depuis un autre appareil.
create or replace function client_can_access_case(p_case uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app_role() = 'client' and exists (select 1 from visit_cases where id = p_case and client_key = app_client_key())
$$;
alter policy ev_read on case_events using (staff_can_access_case(case_id));
alter policy cm_read on case_messages using (staff_can_access_case(case_id));
drop policy cm_client_insert on case_messages;
drop table case_access_grants;
