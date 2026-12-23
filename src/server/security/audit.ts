import type { Tx } from "../db";

export interface AuditEntry {
  actorType: "client" | "staff" | "system" | "anonymous";
  actorId?: string | null;
  action: string;
  entity?: string;
  entityId?: string | null;
  pointId?: string | null;
  success?: boolean;
  /** Jamais de donnée personnelle ici : codes, compteurs et identifiants techniques uniquement. */
  metadata?: Record<string, string | number | boolean | null | string[]>;
}

/** À appeler avec une transaction système : app_user n'a aucun droit d'écriture sur le journal. */
export const audit = (tx: Tx, e: AuditEntry) =>
  tx.query(
    `insert into audit_logs (actor_type, actor_id, action, entity, entity_id, service_point_id, success, metadata)
     values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [e.actorType, e.actorId ?? null, e.action, e.entity ?? null, e.entityId ?? null, e.pointId ?? null, e.success ?? true, JSON.stringify(e.metadata ?? {})],
  );
