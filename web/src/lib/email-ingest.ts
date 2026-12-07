import "server-only";
import { and, eq, notInArray } from "drizzle-orm";
import { db, applications, companies, emails, stageEvents, type Stage } from "./db";
import { classifyEmail } from "./ai";
import { CLOSED_STAGES, isForward } from "./stages";

const AUTO_LINK_THRESHOLD = 0.8;

export type IncomingEmail = {
  from: string | null;
  fromName: string | null;
  subject: string;
  body: string;
  receivedAt?: Date;
};

/**
 * Se l'utente inoltra a mano una mail, il mittente è lui stesso.
 * Cerchiamo il mittente originale nell'intestazione dell'inoltro ("Da:" / "From:").
 */
export function unwrapForward(mail: IncomingEmail, userEmail: string): IncomingEmail {
  const isSelf = mail.from?.toLowerCase() === userEmail.toLowerCase();
  const looksForwarded = /^(fwd?|i|inoltro|tr|wg)\s*:/i.test(mail.subject) || /forwarded message|messaggio inoltrato/i.test(mail.body);
  if (!isSelf && !looksForwarded) return mail;

  const m = mail.body.match(/^\s*(?:\*?)(?:From|Da|De|Von)\s*:\s*\*?\s*(?:"?([^"<\n]*)"?\s*)?<?([^\s<>@]+@[^\s<>]+?)>?\s*$/im);
  const subjectLine = mail.body.match(/^\s*(?:\*?)(?:Subject|Oggetto|Betreff)\s*:\s*\*?\s*(.+)$/im);
  return {
    ...mail,
    from: m?.[2] ?? mail.from,
    fromName: m?.[1]?.trim() || mail.fromName,
    subject: subjectLine?.[1]?.trim() || mail.subject.replace(/^(fwd?|i|inoltro|tr|wg)\s*:\s*/i, ""),
  };
}

export async function ingestEmail(user: { id: string; email: string }, raw: IncomingEmail) {
  const mail = unwrapForward(raw, user.email);

  const open = await db
    .select({
      id: applications.id,
      role: applications.role,
      stage: applications.stage,
      company: companies.name,
      domain: companies.domain,
    })
    .from(applications)
    .innerJoin(companies, eq(companies.id, applications.companyId))
    .where(and(eq(applications.userId, user.id), notInArray(applications.stage, CLOSED_STAGES)));

  const result = await classifyEmail(
    { from: mail.from, fromName: mail.fromName, subject: mail.subject, body: mail.body },
    open,
  );

  const target = open.find((a) => a.id === result.applicationId) ?? null;
  const autoLink = !!target && result.confidence >= AUTO_LINK_THRESHOLD;

  const [saved] = await db
    .insert(emails)
    .values({
      userId: user.id,
      applicationId: autoLink ? target!.id : null,
      fromAddress: mail.from,
      fromName: mail.fromName,
      subject: mail.subject,
      body: mail.body.slice(0, 50_000),
      receivedAt: mail.receivedAt ?? new Date(),
      suggestedApplicationId: target?.id ?? null,
      suggestedStage: result.stage,
      summary: result.summary,
      confidence: result.confidence,
      status: autoLink ? "linked" : "pending",
    })
    .returning();

  if (autoLink) {
    await applyEmailToApplication(user.id, target!.id, target!.stage, result.stage, mail.subject);
  }

  return { email: saved, autoLinked: autoLink };
}

export async function applyEmailToApplication(
  userId: string,
  applicationId: string,
  currentStage: Stage,
  newStage: Stage | null,
  subject: string,
) {
  const now = new Date();
  if (newStage && isForward(currentStage, newStage)) {
    await db
      .update(applications)
      .set({ stage: newStage, lastActivityAt: now, updatedAt: now })
      .where(and(eq(applications.id, applicationId), eq(applications.userId, userId)));
    await db.insert(stageEvents).values({
      userId,
      applicationId,
      stage: newStage,
      origin: "email",
      note: `Da mail: ${subject}`.slice(0, 300),
      occurredAt: now,
    });
  } else {
    await db
      .update(applications)
      .set({ lastActivityAt: now, updatedAt: now })
      .where(and(eq(applications.id, applicationId), eq(applications.userId, userId)));
  }
}
