import { closeSession } from "@/server/auth/staff";
import { route } from "@/server/http";

export const POST = route(() => closeSession());
