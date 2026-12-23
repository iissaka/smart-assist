import { runRetention } from "@/server/cases/retention";
import { config } from "@/server/config";
import { safeEqual } from "@/server/crypto";
import { AppError } from "@/server/errors";
import { route } from "@/server/http";

/** Purge planifiée (cron). Désactivée tant que CRON_SECRET n'est pas défini. */
export const POST = route(async (req) => {
  const given = req.headers.get("authorization") ?? "";
  if (!config.cronSecret || !safeEqual(given, `Bearer ${config.cronSecret}`)) throw new AppError("not_found", "Introuvable.");
  return runRetention();
});
