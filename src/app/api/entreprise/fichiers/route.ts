import { requirePlatformApi } from "@/server/auth/staff";
import { MAX_FILE } from "@/server/companies/extract";
import { addFile, managerFor } from "@/server/companies/service";
import { AppError } from "@/server/errors";
import { route, upload } from "@/server/http";
import { rateLimit } from "@/server/security/rate-limit";

/** L'entreprise réglée : ?c=slug */
const target = async (req: Request) => managerFor(await requirePlatformApi(), new URL(req.url).searchParams.get("c") ?? "");

export const POST = route(async (req) => {
  const staff = await target(req);
  await rateLimit("company-file", staff.id, 60, 3600);
  const file = await upload(req, MAX_FILE, "Fichier trop lourd : 10 Mo au maximum.");
  if (!file) throw new AppError("bad_request", "Choisissez un fichier.");
  return addFile(staff, file.name, file.bytes);
});
