import { z } from "zod";
import { authenticate, homeOf, openSession } from "@/server/auth/staff";
import { body, clientIp, route } from "@/server/http";
import { rateLimit } from "@/server/security/rate-limit";

export const POST = route(async (req) => {
  const b = await body(req, z.object({ email: z.string().trim().min(3).max(200), password: z.string().min(1).max(200) }));
  await rateLimit("login-ip", await clientIp(), 60, 900);
  const { token, staff } = await authenticate(b.email, b.password);
  await openSession(token);
  return { role: staff.role, home: homeOf(staff) };
});
