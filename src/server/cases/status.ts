export type CaseStatus = "submitted" | "accepted" | "in_progress" | "info_requested" | "closed" | "cancelled" | "expired";
export const OUTCOMES = ["resolved", "partially_resolved", "escalated", "not_resolved", "no_show"] as const;
export type Outcome = (typeof OUTCOMES)[number];
export const CASE_ACTIONS = ["arrive", "accept", "start", "request_info", "resume", "close"] as const;
export type CaseAction = (typeof CASE_ACTIONS)[number];

/** Transitions permises. L'arrivée du client est un horodatage, pas un statut. */
const FROM: Record<CaseAction, CaseStatus[]> = {
  arrive: ["submitted", "accepted", "info_requested"],
  accept: ["submitted"],
  start: ["accepted"],
  request_info: ["accepted", "in_progress"],
  resume: ["info_requested"],
  close: ["submitted", "accepted", "in_progress", "info_requested"],
};

export interface CaseFacts { status: CaseStatus; arrivedAt: Date | string | null; assignedTo: string | null }
export interface StaffFacts { userId: string; role: "agent" | "supervisor" | "admin" | "owner" | "member" }

/** null si l'action est permise, sinon la raison à afficher. */
export function blockedReason(action: CaseAction, c: CaseFacts, me: StaffFacts): string | null {
  if (me.role === "admin") return "L'administration consulte les dossiers sans les traiter.";
  if (!FROM[action].includes(c.status)) return "Action impossible à ce stade du dossier.";
  if (action === "arrive") return c.arrivedAt ? "L'arrivée du client est déjà enregistrée." : null;
  if (action === "accept") return null;
  if (c.assignedTo && c.assignedTo !== me.userId && me.role !== "supervisor") return "Ce dossier est pris en charge par un collègue.";
  if (action === "start" && !c.arrivedAt) return "Enregistrez d'abord l'arrivée du client.";
  return null;
}

/** Avant tout traitement, seule une absence du client peut justifier la clôture. */
export const closableOutcomes = (status: CaseStatus, arrived: boolean): Outcome[] =>
  status === "in_progress" || (status === "info_requested" && arrived)
    ? OUTCOMES.filter((o) => o !== "no_show") : ["no_show"];
