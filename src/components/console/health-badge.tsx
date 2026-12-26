import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import type { Health, Tone } from "@/server/platform/overview";

const LOOK: Record<Tone, { icon: typeof CheckCircle2; cls: string }> = {
  ok: { icon: CheckCircle2, cls: "bg-success-subtle text-success-emphasis" },
  watch: { icon: AlertTriangle, cls: "bg-warning-subtle text-warning-emphasis" },
  blocked: { icon: XCircle, cls: "bg-danger-subtle text-danger-emphasis" },
};

/** État d'une entreprise : toujours une icône et un texte, jamais la couleur seule. */
export function HealthBadge({ health, testId = "health" }: { health: Health; testId?: string }) {
  const { icon: Icon, cls } = LOOK[health.tone];
  return (
    <span className={`badge rounded-pill d-inline-flex align-items-center gap-1 fw-semibold ${cls}`} data-testid={testId} data-tone={health.tone}>
      <Icon aria-hidden size={14} />{health.reason}
    </span>
  );
}
