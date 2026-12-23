import { z } from "zod";
import { requireStaffApi } from "@/server/auth/staff";
import { runRetention } from "@/server/cases/retention";
import { config } from "@/server/config";
import { asSystem } from "@/server/db";
import { resetDemo } from "@/server/db/seed";
import { AppError } from "@/server/errors";
import { body, route } from "@/server/http";

export const POST = route(async (req) => {
  await requireStaffApi(["admin"]);
  const { task } = await body(req, z.object({ task: z.enum(["retention", "reset-demo"]) }));
  if (task === "retention") return runRetention();
  if (!config.demoMode) throw new AppError("forbidden", "La réinitialisation n'existe qu'en mode démonstration.");
  await asSystem(resetDemo);
});
