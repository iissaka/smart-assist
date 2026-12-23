import fs from "node:fs";
import path from "node:path";
import { config } from "../config";

/** Interface minimale commune à PGlite (démo) et PostgreSQL / Supabase. */
export interface Tx {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
}
interface Driver {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export type Actor =
  /** Propriétaire des tables, contourne la RLS : réservé aux services internes qui ont déjà vérifié les droits. */
  | { kind: "system" }
  | { kind: "public" }
  | { kind: "client"; clientKey: string }
  | { kind: "staff"; userId: string; role: "agent" | "supervisor" | "admin" | "owner" | "member"; pointId: string | null; companyId: string }
  /** Fichiers et chat d'une seule entreprise. `manager` : droit d'écriture. */
  | { kind: "company"; companyId: string; manager: boolean };

async function openPglite(): Promise<Driver> {
  const [{ PGlite }, { vector }, { unaccent }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("@electric-sql/pglite-pgvector"),
    import("@electric-sql/pglite/contrib/unaccent"),
  ]);
  if (!config.pgliteDir.includes("://")) fs.mkdirSync(path.dirname(config.pgliteDir), { recursive: true });
  const db = await PGlite.create({ dataDir: config.pgliteDir, extensions: { vector, unaccent } });
  return {
    transaction: (fn) =>
      db.transaction((t) =>
        fn({
          query: async <T,>(sql: string, params?: unknown[]) => (await t.query<T>(sql, params)).rows,
          exec: async (sql) => void (await t.exec(sql)),
        }),
      ),
    close: () => db.close(),
  };
}

/**
 * Connexion PostgreSQL : le certificat est toujours vérifié quand SSL est actif.
 * `sslmode` est retiré de l'adresse, car pg le ferait passer avant ces réglages et ignorerait l'autorité fournie.
 */
export function poolOptions(url: string, ssl: boolean, ca: string | null) {
  const u = new URL(url);
  u.searchParams.delete("sslmode");
  return {
    connectionString: u.toString(),
    ssl: ssl ? { rejectUnauthorized: true, ...(ca ? { ca: ca.replace(/\\n/g, "\n") } : {}) } : (false as const),
  };
}

async function openPostgres(url: string): Promise<Driver> {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ ...poolOptions(url, config.databaseSsl, config.databaseSslCa), max: 10 });
  return {
    async transaction(fn) {
      const c = await pool.connect();
      try {
        await c.query("begin");
        const out = await fn({
          query: async <T,>(sql: string, params?: unknown[]) => (await c.query(sql, params)).rows as T[],
          exec: async (sql) => void (await c.query(sql)),
        });
        await c.query("commit");
        return out;
      } catch (e) {
        await c.query("rollback").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },
    close: () => pool.end(),
  };
}

async function migrate(driver: Driver) {
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), "supabase", "migrations");
  await driver.transaction(async (tx) => {
    await tx.exec("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
    await tx.exec("alter table schema_migrations enable row level security");
    await tx.exec("lock table schema_migrations in exclusive mode");
    const done = new Set((await tx.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name));
    for (const name of fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(name)) continue;
      await tx.exec(fs.readFileSync(path.join(dir, name), "utf8"));
      await tx.query("insert into schema_migrations (name) values ($1)", [name]);
    }
  });
}

// Conservé sur globalThis : le rechargement à chaud de Next.js ne doit pas rouvrir la base.
const g = globalThis as typeof globalThis & { __asaDb?: Promise<Driver> };

function driver(): Promise<Driver> {
  g.__asaDb ??= (async () => {
    const d = config.databaseUrl ? await openPostgres(config.databaseUrl) : await openPglite();
    await migrate(d);
    if (config.demoMode) {
      const { seedIfEmpty } = await import("./seed");
      await d.transaction(seedIfEmpty);
    } else {
      const { installIfEmpty } = await import("./seed/install");
      await d.transaction(installIfEmpty);
    }
    return d;
  })().catch((e) => {
    g.__asaDb = undefined;
    throw e;
  });
  return g.__asaDb;
}

/**
 * Exécute `fn` dans une transaction, avec l'identité de l'acteur appliquée au niveau PostgreSQL.
 * Ne jamais imbriquer deux appels ni y attendre un service externe : PGlite n'a qu'une connexion.
 */
export async function withActor<T>(actor: Actor, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return (await driver()).transaction(async (tx) => {
    if (actor.kind !== "system") {
      await tx.exec("set local role app_user");
      await tx.query(
        "select set_config('app.role',$1,true), set_config('app.user_id',$2,true), set_config('app.point_id',$3,true), set_config('app.client_key',$4,true), set_config('app.company_id',$5,true)",
        [
          actor.kind === "staff" ? actor.role : actor.kind === "company" ? (actor.manager ? "manager" : "visitor") : actor.kind,
          actor.kind === "staff" ? actor.userId : "",
          actor.kind === "staff" ? (actor.pointId ?? "") : "",
          actor.kind === "client" ? actor.clientKey : "",
          actor.kind === "staff" || actor.kind === "company" ? actor.companyId : "",
        ],
      );
    }
    return fn(tx);
  });
}

export const asSystem = <T>(fn: (tx: Tx) => Promise<T>) => withActor({ kind: "system" }, fn);

export async function closeDb() {
  const p = g.__asaDb;
  g.__asaDb = undefined;
  await (await p)?.close();
}
