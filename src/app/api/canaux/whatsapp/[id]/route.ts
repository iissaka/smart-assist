import { whatsappUpdate, whatsappVerify } from "@/server/channels/service";

type Ctx = { params: Promise<{ id: string }> };

/** Vérification de l'adresse par Meta, lors du réglage du webhook. */
export async function GET(req: Request, { params }: Ctx) {
  const q = new URL(req.url).searchParams;
  const challenge = await whatsappVerify((await params).id, q.get("hub.mode"), q.get("hub.verify_token"), q.get("hub.challenge"));
  return challenge === null ? new Response("Refusé", { status: 403 }) : new Response(challenge, { headers: { "content-type": "text/plain" } });
}

/** Messages reçus sur le numéro WhatsApp d'une entreprise, signés par Meta. */
export async function POST(req: Request, { params }: Ctx) {
  const raw = await req.text();
  if (raw.length > 200_000) return new Response(null, { status: 413 });
  try {
    const ok = await whatsappUpdate((await params).id, raw, req.headers.get("x-hub-signature-256"));
    return new Response(null, { status: ok ? 200 : 401 });
  } catch (e) {
    console.error("[whatsapp]", e instanceof Error ? e.message : "erreur");
    return new Response(null, { status: 200 });
  }
}
