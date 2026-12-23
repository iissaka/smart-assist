import { config } from "../config";
import { asSystem } from "../db";
import { audit } from "../security/audit";
import { eraseConversation, scrubCase } from "./erase";

/** Marque les dossiers échus. La RLS les cache aux agents dès l'échéance, même avant ce passage. */
export const expireStale = () => asSystem(async (tx) => {
  const rows = await tx.query<{ id: string; was: string }>(
    `with old as (select id, status from visit_cases where status not in ('closed','cancelled','expired') and expires_at <= now() for update)
     update visit_cases c set status='expired' from old where c.id=old.id returning c.id, old.status::text as was`);
  for (const r of rows) {
    await tx.query("insert into case_events (case_id, type, from_status, to_status, actor_type) values ($1,'expired',$2,'expired','system')", [r.id, r.was]);
  }
  return rows.length;
});

/** Purge à exécuter chaque jour : POST /api/maintenance, ou page Administration. */
export async function runRetention() {
  const expired = await expireStale();
  return asSystem(async (tx) => {
    const cases = await tx.query<{ id: string }>(
      `select id from visit_cases where scrubbed_at is null and status in ('closed','cancelled','expired')
         and coalesce(closed_at, expires_at) < now() - $1::int * interval '1 day'`, [config.caseRetentionDays]);
    for (const c of cases) await scrubCase(tx, c.id);
    const convs = await tx.query<{ id: string }>(
      `select id from conversations c where erased_at is null and last_active_at < now() - $1::int * interval '1 day'
         and not exists (select 1 from visit_cases v where v.conversation_id=c.id and v.status not in ('closed','cancelled','expired'))`, [config.conversationRetentionDays]);
    for (const c of convs) await eraseConversation(tx, c.id);
    await tx.query("delete from staff_sessions where expires_at < now()");
    await tx.query("delete from rate_limits where window_start < now() - interval '1 day'");
    const result = { expired, scrubbedCases: cases.length, erasedConversations: convs.length };
    await audit(tx, { actorType: "system", action: "retention.run", metadata: result });
    return result;
  });
}
