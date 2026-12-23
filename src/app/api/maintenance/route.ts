import { runRetention } from "@/server/cases/retention";
import { config } from "@/server/config";
import { safeEqual } from "@/server/crypto";
import { AppError } from "@/server/errors";
import { route } from "@/server/http";
import { tick } from "@/server/scheduler";

/** Purge, abonnements expirés et rapports, pour un hébergement sans processus permanent. Désactivée tant que CRON_SECRET n'est pas défini. */
export const POST = route(async (req) => {
  const given = req.headers.get("authorization") ?? "";
  if (!config.cronSecret || !safeEqual(given, `Bearer ${config.cronSecret}`)) throw new AppError("not_found", "Introuvable.");
  return { retention: await runRetention(), ...(await tick()) };
});
