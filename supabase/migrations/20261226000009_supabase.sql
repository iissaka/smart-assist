-- Supabase ouvre une API publique (rôles anon et authenticated) sur le schéma public, avec tous les droits par défaut.
-- L'application n'utilise pas cette API : on retire ces droits, sur les tables actuelles et futures.
-- Sans effet hors de Supabase, où ces rôles n'existent pas.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('revoke all on all functions in schema public from %I', r);
      execute format('alter default privileges in schema public revoke all on tables from %I', r);
      execute format('alter default privileges in schema public revoke all on sequences from %I', r);
      execute format('alter default privileges in schema public revoke all on functions from %I', r);
    end if;
  end loop;
end $$;
