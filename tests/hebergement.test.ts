import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { publicUrl } from "@/server/config";
import { poolOptions, asSystem, closeDb } from "@/server/db";

describe("hébergement", () => {
  // La base s'ouvre ici (migrations et jeu de démonstration), pas dans un test limité à 30 secondes.
  beforeAll(() => asSystem((tx) => tx.query("select 1")));
  afterAll(() => closeDb());

  it("prend l'adresse publique donnée par Render quand APP_URL est vide", () => {
    expect(publicUrl({ APP_URL: "https://chat.example.org/" })).toBe("https://chat.example.org");
    expect(publicUrl({ RENDER_EXTERNAL_URL: "https://smart-assist.onrender.com" })).toBe("https://smart-assist.onrender.com");
    expect(publicUrl({ APP_URL: "https://a.example", RENDER_EXTERNAL_URL: "https://b.onrender.com" })).toBe("https://a.example");
    expect(publicUrl({})).toBeNull();
  });

  it("vérifie le certificat de la base avec l'autorité fournie, même si l'adresse demande sslmode", () => {
    const pem = "-----BEGIN CERTIFICATE-----\nAAA\n-----END CERTIFICATE-----";
    const o = poolOptions("postgresql://u:p@db.example:5432/postgres?sslmode=require&application_name=x", true, pem.replace(/\n/g, "\\n"));
    expect(o.connectionString).toBe("postgresql://u:p@db.example:5432/postgres?application_name=x");
    expect(o.ssl).toEqual({ rejectUnauthorized: true, ca: pem });
    expect(poolOptions("postgresql://u:p@h/db", true, null).ssl).toEqual({ rejectUnauthorized: true });
    expect(poolOptions("postgresql://u:p@h/db", false, null).ssl).toBe(false);
  });

  it("retire aux rôles publics de Supabase tout accès aux tables", async () => {
    const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261226000009_supabase.sql"), "utf8");
    const rights = await asSystem(async (tx) => {
      // Ce que Supabase prépare sur chaque projet : deux rôles de l'API publique, avec tous les droits sur public.
      await tx.exec(`do $$ begin
        if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
        if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      end $$`);
      await tx.exec("grant usage on schema public to anon, authenticated; grant all on all tables in schema public to anon, authenticated");
      await tx.exec(sql);
      await tx.exec("create table hebergement_essai (id int)");
      return tx.query<{ users: boolean; leads: boolean; later: boolean }>(
        "select has_table_privilege('anon','users','select') as users, has_table_privilege('authenticated','company_leads','select') as leads, has_table_privilege('anon','hebergement_essai','select') as later");
    });
    expect(rights[0]).toEqual({ users: false, leads: false, later: false });
  });
});
