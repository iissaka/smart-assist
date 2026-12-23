import type { PayMethod, SubStatus } from "@/server/billing/service";

export const STATUS: Record<SubStatus, { label: string; tone: string }> = {
  none: { label: "Sans abonnement", tone: "bg-secondary-subtle text-secondary-emphasis" },
  trial: { label: "Essai", tone: "bg-info-subtle text-info-emphasis" },
  active: { label: "Actif", tone: "text-bg-success bg-opacity-75" },
  ending: { label: "Expire bientôt", tone: "bg-warning-subtle text-warning-emphasis" },
  expired: { label: "Expiré", tone: "text-bg-danger" },
};
export const SubBadge = ({ status }: { status: SubStatus }) => (
  <span data-testid="sub-status" className={`badge rounded-pill ${STATUS[status].tone}`}>{STATUS[status].label}</span>
);

export const METHODS: Record<PayMethod, string> = {
  especes: "Espèces", airtel_money: "Airtel Money", mobile_money: "Autre mobile money", virement: "Virement", autre: "Autre",
};
export const money = (n: number | null) => (n === null ? "Prix à fixer" : n === 0 ? "Gratuit" : `${n.toLocaleString("fr-FR")} F`);
/** AAAA-MM-JJ → « 24 déc. 2026 », sans décalage de fuseau. */
export const day = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—");
export const daysLeft = (today: string, end: string) => Math.round((Date.parse(end) - Date.parse(today)) / 86_400_000);
