import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, users } from "@/lib/db";
import { htmlToText } from "@/lib/ai";
import { ingestEmail } from "@/lib/email-ingest";

/**
 * Webhook per la posta in entrata (formato JSON di Postmark Inbound).
 * L'utente inoltra le mail a  <indirizzo>+<token>@inbound.postmarkapp.com :
 * Postmark mette <token> in MailboxHash e chiama questo endpoint.
 * URL del webhook: https://<dominio>/api/inbound?secret=<INBOUND_SECRET>
 */
export async function POST(req: Request) {
  const secret = process.env.INBOUND_SECRET;
  const url = new URL(req.url);
  if (!secret || url.searchParams.get("secret") !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- payload JSON di Postmark
  const p = (await req.json().catch(() => null)) as Record<string, any> | null;
  if (!p) return NextResponse.json({ error: "bad request" }, { status: 400 });

  const token = String(
    p.MailboxHash ||
      (p.OriginalRecipient || p.To || "").match(/\+([a-z0-9]+)@/i)?.[1] ||
      "",
  ).toLowerCase();
  if (!token) return NextResponse.json({ ok: true, skipped: "no token" });

  const [user] = await db.select().from(users).where(eq(users.inboundToken, token)).limit(1);
  // Rispondiamo 200 anche se il token non esiste, così Postmark non riprova all'infinito.
  if (!user) return NextResponse.json({ ok: true, skipped: "unknown token" });

  const body = String(p.TextBody || (p.HtmlBody ? htmlToText(p.HtmlBody) : "") || p.StrippedTextReply || "");
  const result = await ingestEmail(user, {
    from: p.FromFull?.Email ?? p.From ?? null,
    fromName: p.FromFull?.Name ?? p.FromName ?? null,
    subject: String(p.Subject ?? "(senza oggetto)"),
    body,
    receivedAt: p.Date && !Number.isNaN(Date.parse(p.Date)) ? new Date(p.Date) : undefined,
  });

  return NextResponse.json({ ok: true, linked: result.autoLinked });
}
