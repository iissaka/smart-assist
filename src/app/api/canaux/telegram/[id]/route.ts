import { telegramUpdate } from "@/server/channels/service";

/** Messages envoyés au bot Telegram d'une entreprise. Telegram signe chaque appel avec l'en-tête secret donné au branchement. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const update = await req.json().catch(() => null);
  try {
    const ok = await telegramUpdate((await params).id, req.headers.get("x-telegram-bot-api-secret-token"), update);
    return new Response(null, { status: ok ? 200 : 401 });
  } catch (e) {
    console.error("[telegram]", e instanceof Error ? e.message : "erreur");
    return new Response(null, { status: 200 }); // pas de nouvel essai de Telegram sur la même question
  }
}
