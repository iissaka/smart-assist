import nodemailer from "nodemailer";

/**
 * Envoi d'e-mails par SMTP (Gmail, Outlook, hébergeur…). Les réglages sont lus à chaque envoi.
 * SMTP_HOST=json : rien ne part, le message est gardé en mémoire (tests).
 */
export const mailConfigured = () => !!process.env.SMTP_HOST;

export interface Mail { to: string; subject: string; text: string; html: string }
const g = globalThis as typeof globalThis & { __asaOutbox?: Mail[] };

export async function sendMail(m: Mail): Promise<void> {
  const host = process.env.SMTP_HOST;
  if (!host) throw new Error("E-mail non configuré.");
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || "Smart Assist <no-reply@localhost>";
  if (host === "json") {
    await nodemailer.createTransport({ jsonTransport: true }).sendMail({ from, ...m });
    (g.__asaOutbox ??= []).push(m);
    return;
  }
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER;
  const transport = nodemailer.createTransport({
    host, port, secure: port === 465,
    auth: user ? { user, pass: process.env.SMTP_PASSWORD ?? "" } : undefined,
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
  });
  await transport.sendMail({ from, ...m });
}
