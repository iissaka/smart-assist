import type { LucideIcon } from "lucide-react";
import type { Measure } from "@/server/analytics/service";

/** Rangée de chiffres séparés par des filets : lecture en ligne, sans empilement de cartes. */
export function Figures({ children }: { children: React.ReactNode }) {
  return <dl className="card grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))]">{children}</dl>;
}
export function Figure({ label, value, note, testId }: { label: string; value: string | number; note?: string; testId?: string }) {
  return (
    <div className="bg-surface px-4 py-3.5">
      <dt className="text-[15px] text-muted">{label}</dt>
      <dd className="num text-[26px] font-bold leading-tight" data-testid={testId}>{value}</dd>
      {note && <dd className="text-sm text-muted">{note}</dd>}
    </div>
  );
}
export const sample = (m: Measure, unit = "dossier") => (m.n ? `sur ${m.n} ${unit}${m.n > 1 ? "s" : ""}` : "pas encore mesuré");

const HUE = { red: "bg-brand-tint text-brand", blue: "bg-work-tint text-[#2374e1]", green: "bg-done-tint text-[#1f9d4d]", violet: "bg-check-tint text-check" } as const;
/** Chiffre clé du dashboard : une pastille de couleur par état, la même que dans la liste. */
export function StatCard({ icon: Icon, hue, label, value, note, testId }: { icon: LucideIcon; hue: keyof typeof HUE; label: string; value: string | number; note?: string; testId?: string }) {
  return (
    <div className="card flex items-center gap-3 p-3.5 sm:gap-4 sm:p-4.5">
      <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-full sm:size-14 ${HUE[hue]}`}><Icon className="size-5.5 sm:size-7" /></span>
      <dl className="min-w-0 leading-tight">
        <dt className="text-[15px] font-medium">{label}</dt>
        <dd className="num mt-0.5 text-[26px] font-bold leading-tight sm:text-[30px]" data-testid={testId}>{value}</dd>
        {note && <dd className="mt-0.5 text-[13px] text-muted">{note}</dd>}
      </dl>
    </div>
  );
}
