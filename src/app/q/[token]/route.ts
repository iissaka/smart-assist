import { redirect } from "next/navigation";
import { currentStaff } from "@/server/auth/staff";
import { lookupCase } from "@/server/cases/staff";
import { AppError } from "@/server/errors";
import { rateLimit } from "@/server/security/rate-limit";

/** Cible du QR code. Sans session d'agent autorisé, rien n'est révélé, pas même l'existence du dossier. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const staff = await currentStaff();
  if (!staff) redirect(`/connexion?suite=${encodeURIComponent(`/q/${token.slice(0, 60)}`)}`);
  let id: string | null = null;
  try {
    await rateLimit("lookup", staff.id, 30, 300);
    id = await lookupCase(staff, { token });
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
  }
  redirect(id ? `/agent/dossiers/${id}` : "/agent/accueil?introuvable=1");
}
