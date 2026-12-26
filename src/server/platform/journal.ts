import { JOURNAL } from "@/lib/labels";
import type { Staff } from "../auth/staff";
import { platformOnly } from "../companies/service";
import { asSystem } from "../db";

export interface JournalLine {
  id: number;
  at: Date;
  /** Nom du compte de l'administration générale, ou « Automatique ». */
  who: string;
  action: string;
  label: string;
  company: { slug: string; name: string } | null;
  /** Au plus un nom de fichier : jamais de donnée de client. */
  detail: string | null;
}

/** Actions sans entreprise gardées dans le journal. */
const GLOBAL = ["plan.save", "request.close"];

/**
 * Ce que l'administration générale a fait, et ce qui s'est fait automatiquement, sur les entreprises.
 * L'entreprise est retrouvée par l'entité tracée ; les identifiants sont comparés en texte (certaines entités n'ont pas d'uuid).
 */
export async function platformJournal(s: Staff, opts: { slug?: string; limit?: number } = {}): Promise<JournalLine[]> {
  platformOnly(s);
  const rows = await asSystem((tx) => tx.query<{ id: string; at: Date; who: string | null; system: boolean; action: string; detail: string | null; slug: string | null; name: string | null }>(`
    with lines as (
      select a.id, a.at, a.action, a.actor_type = 'system' as system, u.full_name as who, a.metadata->>'file' as detail,
        case a.entity
          when 'company' then a.entity_id
          when 'user' then (select t.company_id::text from users t where t.id::text = a.entity_id)
          when 'lead' then (select l.company_id::text from company_leads l where l.id::text = a.entity_id)
        end as company_id
      from audit_logs a left join users u on u.id = a.actor_id
      where ((a.actor_type = 'staff' and u.is_platform) or a.actor_type = 'system')
        and a.action not in ('auth.login', 'access.denied') and a.action not like 'case.%'
    )
    select l.id::text as id, l.at, l.who, l.system, l.action, l.detail, c.slug, c.name
    from lines l left join companies c on c.id::text = l.company_id
    where (c.id is not null or l.action = any($3::text[])) and ($1::text is null or c.slug = $1)
    order by l.at desc, l.id desc limit $2`, [opts.slug ?? null, opts.limit ?? 200, GLOBAL]));
  return rows.map((r) => ({
    id: Number(r.id),
    at: new Date(r.at),
    who: r.system ? "Automatique" : (r.who ?? "Compte supprimé"),
    action: r.action,
    label: JOURNAL[r.action] ?? r.action,
    company: r.slug && r.name ? { slug: r.slug, name: r.name } : null,
    detail: r.detail,
  }));
}
