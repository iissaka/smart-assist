import { createHmac } from "node:crypto";
import type { Company } from "../companies/service";
import { appSecret } from "../config";
import { handleTurn, startConversation, type ConversationView } from "../conversation/service";
import { withActor } from "../db";
import { AppError } from "../errors";
import { rateLimit } from "../security/rate-limit";

export type ChannelKind = "telegram" | "whatsapp";
const DAY = 86_400_000;

/** Texte simple pour une messagerie : sans gras ni liens Markdown. */
export const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)").trim();

const lastReply = (v: ConversationView) => {
  let lastClient = -1;
  v.messages.forEach((m, i) => { if (m.role === "client") lastClient = i; });
  return v.messages.slice(lastClient + 1).filter((m) => m.role === "assistant").map((m) => plain(m.content)).join("\n\n");
};

/**
 * Une discussion Telegram ou WhatsApp = un client anonyme. L'identifiant de discussion n'est jamais gardé :
 * seule son empreinte sert de clé. Nouvelle conversation après 24 h de silence, ou sur /start.
 */
export async function channelAnswer(company: Company, kind: ChannelKind, chatId: string, text: string): Promise<string> {
  const key = `canal:${createHmac("sha256", appSecret()).update(`${kind}:${company.id}:${chatId}`).digest("hex")}`;
  try {
    await rateLimit(`canal-${kind}`, key, 30, 600);
  } catch (e) {
    if (e instanceof AppError) return "Vous envoyez beaucoup de messages. Réessayez dans quelques minutes.";
    throw e;
  }
  const question = text.trim().slice(0, 1000);
  if (question === "/start") return lastReply(await startConversation(key, "fr", company));
  const [recent] = await withActor({ kind: "client", clientKey: key }, (tx) => tx.query<{ id: string; at: Date }>(
    "select id, last_active_at as at from conversations where client_key=$1 and company_id=$2 and erased_at is null order by last_active_at desc limit 1", [key, company.id]));
  const id = recent && Date.now() - new Date(recent.at).getTime() < DAY ? recent.id : (await startConversation(key, "fr", company)).id;
  return lastReply(await handleTurn(key, id, { type: "text", text: question }));
}
