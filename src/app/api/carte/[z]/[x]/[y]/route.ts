import { mapTile } from "@/server/locations/tiles";

/** Fond de carte servi par l'application : l'appareil du client ne contacte aucun service extérieur. */
export async function GET(_: Request, { params }: { params: Promise<{ z: string; x: string; y: string }> }) {
  const { z, x, y } = await params;
  const image = [z, x, y].every((v) => /^\d{1,6}$/.test(v)) ? await mapTile(+z, +x, +y) : null;
  if (!image) return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(new Uint8Array(image), { headers: { "content-type": "image/png", "cache-control": "public, max-age=604800" } });
}
