import { z } from "zod";
import { requireClientKey } from "@/server/auth/client";
import { body, route } from "@/server/http";
import { placeLabel } from "@/server/locations/places";
import { closestPoints } from "@/server/locations/service";
import { rateLimit } from "@/server/security/rate-limit";

/** Nomme la position du client et donne les points les plus proches. En POST : la position n'apparaît ni dans une adresse, ni dans un journal. Rien n'est enregistré. */
export const POST = route(async (req) => {
  await rateLimit("where", await requireClientKey(), 30, 60);
  const at = await body(req, z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }));
  const { points } = await closestPoints(at);
  return { place: placeLabel(at), points: points.map(({ id, name, lat, lng, hours }) => ({ id, name, lat, lng, hours })) };
});
