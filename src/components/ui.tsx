import { AlertTriangle, CheckCircle2, Clock, Info, Loader, MessageCircleQuestion, XCircle, type LucideIcon } from "lucide-react";
import type { Locale } from "@/i18n/locales";
import { STATUS } from "@/lib/labels";
import type { CaseStatus } from "@/server/cases/status";
import { Robot } from "./art";

export const TONE = {
  wait: "bg-wait-tint text-wait", work: "bg-work-tint text-work", check: "bg-check-tint text-check", done: "bg-done-tint text-done", off: "bg-canvas text-muted", alert: "bg-alert-tint text-alert",
} as const;
export type Tone = keyof typeof TONE;

export function Badge({ tone, icon: Icon, children }: { tone: Tone; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold ${TONE[tone]}`}>
      {Icon && <Icon aria-hidden className="size-3.5 shrink-0" />}
      {children}
    </span>
  );
}

const ICONS: Record<CaseStatus, LucideIcon> = {
  submitted: Clock, accepted: CheckCircle2, in_progress: Loader, info_requested: MessageCircleQuestion, closed: CheckCircle2, cancelled: XCircle, expired: XCircle,
};
export const StatusBadge = ({ status, locale = "fr" }: { status: CaseStatus; locale?: Locale }) => (
  <Badge tone={STATUS[status].tone} icon={ICONS[status]}>{STATUS[status][locale]}</Badge>
);

export function Notice({ tone, children, role }: { tone: "info" | "error" | "ok" | "warn"; children: React.ReactNode; role?: "status" | "alert" }) {
  const [cls, Icon] = { info: [TONE.work, Info], error: [TONE.alert, AlertTriangle], ok: [TONE.done, CheckCircle2], warn: [TONE.wait, AlertTriangle] }[tone] as [string, LucideIcon];
  return (
    <div role={role} className={`flex items-start gap-2.5 rounded-ctl px-3.5 py-2.5 ${cls}`}>
      <Icon aria-hidden className="mt-1 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: React.ReactNode; htmlFor: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block font-semibold">{label}</label>
      {children}
      {hint && <p id={`${htmlFor}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}

/** Logo officiel : affiché seulement si NEXT_PUBLIC_LOGO pointe vers un fichier dont l'usage est autorisé. */
const LOGO = process.env.NEXT_PUBLIC_LOGO;

export function Mark({ light = false, name = "Airtel Smart Assist", sub = "Votre conseiller" }: { light?: boolean; name?: string; sub?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      {LOGO && name.startsWith("Airtel")
        // eslint-disable-next-line @next/next/no-img-element -- fichier local fourni par l'exploitant
        ? <img src={LOGO} alt="Airtel" className="h-9 w-auto shrink-0" />
        : <span className={`grid size-10 shrink-0 place-items-center rounded-full ${light ? "bg-white" : "bg-brand-tint"}`}><Robot className="size-7.5" /></span>}
      <span className={`leading-tight ${light ? "text-white" : "text-ink"}`}>
        <span className={`block whitespace-nowrap text-[17px] font-bold ${light ? "" : "text-brand"}`}>{name}</span>
        <span className={`block text-[13px] ${light ? "text-white/80" : "text-muted"}`}>{sub}</span>
      </span>
    </span>
  );
}
