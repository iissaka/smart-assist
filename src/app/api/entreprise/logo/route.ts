import { requirePlatformApi } from "@/server/auth/staff";
import { managerFor, setLogo } from "@/server/companies/service";
import { route, upload } from "@/server/http";

/** L'entreprise réglée : ?c=slug */
const target = async (req: Request) => managerFor(await requirePlatformApi(), new URL(req.url).searchParams.get("c") ?? "");

/** Sans fichier : retire le logo. */
export const POST = route(async (req) => {
  const staff = await target(req);
  const file = await upload(req, 400_000, "Logo trop lourd.");
  await setLogo(staff, file?.bytes ?? null);
});
