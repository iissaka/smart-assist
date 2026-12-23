import type { Tx } from "../db";

/** Efface le contenu et ne garde que les horodatages et la catégorie, nécessaires aux statistiques. */
export async function scrubCase(tx: Tx, id: string) {
  await tx.query(`update visit_cases set summary='', details='{}', recommended_action='', priority_reason='', closing_reason=null, scrubbed_at=now() where id=$1`, [id]);
  await tx.query("delete from case_notes where case_id=$1", [id]);
  await tx.query("delete from case_messages where case_id=$1", [id]);
  await tx.query("update feedback set comment=null where case_id=$1", [id]);
}

export async function eraseConversation(tx: Tx, id: string) {
  await tx.query("delete from messages where conversation_id=$1", [id]);
  await tx.query("update conversations set state='{}', client_key='efface', erased_at=now() where id=$1", [id]);
}
