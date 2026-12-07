import "server-only";
import { and, asc, desc, eq, lte, notInArray, sql } from "drizzle-orm";
import { db, applications, companies, emails, reminders, stageEvents, type Stage } from "./db";
import { CLOSED_STAGES, RESPONDED_STAGES } from "./stages";

export async function listApplications(userId: string) {
  return db
    .select({
      id: applications.id,
      role: applications.role,
      stage: applications.stage,
      source: applications.source,
      location: applications.location,
      appliedAt: applications.appliedAt,
      lastActivityAt: applications.lastActivityAt,
      company: companies.name,
      companyId: companies.id,
    })
    .from(applications)
    .innerJoin(companies, eq(companies.id, applications.companyId))
    .where(eq(applications.userId, userId))
    .orderBy(desc(applications.lastActivityAt));
}

export async function getApplication(userId: string, id: string) {
  const [row] = await db
    .select({ app: applications, company: companies })
    .from(applications)
    .innerJoin(companies, eq(companies.id, applications.companyId))
    .where(and(eq(applications.id, id), eq(applications.userId, userId)))
    .limit(1);
  if (!row) return null;
  const [events, mails, rems] = await Promise.all([
    db.select().from(stageEvents).where(eq(stageEvents.applicationId, id)).orderBy(desc(stageEvents.occurredAt)),
    db.select().from(emails).where(and(eq(emails.applicationId, id), eq(emails.userId, userId))).orderBy(desc(emails.receivedAt)),
    db.select().from(reminders).where(and(eq(reminders.applicationId, id), eq(reminders.userId, userId))).orderBy(asc(reminders.dueAt)),
  ]);
  return { ...row, events, mails, reminders: rems };
}

export async function companyNames(userId: string) {
  const rows = await db.select({ name: companies.name }).from(companies).where(eq(companies.userId, userId)).orderBy(asc(companies.name));
  return rows.map((r) => r.name);
}

export type TodoItem =
  | { kind: "reminder"; id: string; title: string; dueAt: Date; overdue: boolean; applicationId: string | null; label: string | null }
  | { kind: "followup"; applicationId: string; label: string; days: number }
  | { kind: "interview"; applicationId: string; label: string };

export async function getTodo(userId: string, followUpDays: number) {
  const soon = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  const stale = new Date(Date.now() - followUpDays * 24 * 60 * 60 * 1000);

  const [rems, staleApps, interviews, pending] = await Promise.all([
    db
      .select({ r: reminders, company: companies.name, role: applications.role })
      .from(reminders)
      .leftJoin(applications, eq(applications.id, reminders.applicationId))
      .leftJoin(companies, eq(companies.id, applications.companyId))
      .where(and(eq(reminders.userId, userId), eq(reminders.done, false), lte(reminders.dueAt, soon)))
      .orderBy(asc(reminders.dueAt)),
    db
      .select({ id: applications.id, role: applications.role, company: companies.name, last: applications.lastActivityAt })
      .from(applications)
      .innerJoin(companies, eq(companies.id, applications.companyId))
      .where(and(eq(applications.userId, userId), eq(applications.stage, "applied"), lte(applications.lastActivityAt, stale)))
      .orderBy(asc(applications.lastActivityAt))
      .limit(10),
    db
      .select({ id: applications.id, role: applications.role, company: companies.name })
      .from(applications)
      .innerJoin(companies, eq(companies.id, applications.companyId))
      .where(and(eq(applications.userId, userId), eq(applications.stage, "interview"))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(emails)
      .where(and(eq(emails.userId, userId), eq(emails.status, "pending"))),
  ]);

  const items: TodoItem[] = [
    ...rems.map((x) => ({
      kind: "reminder" as const,
      id: x.r.id,
      title: x.r.title,
      dueAt: x.r.dueAt,
      overdue: x.r.dueAt.getTime() < Date.now(),
      applicationId: x.r.applicationId,
      label: x.company ? `${x.company} · ${x.role}` : null,
    })),
    ...interviews.map((a) => ({ kind: "interview" as const, applicationId: a.id, label: `${a.company} · ${a.role}` })),
    ...staleApps.map((a) => ({
      kind: "followup" as const,
      applicationId: a.id,
      label: `${a.company} · ${a.role}`,
      days: Math.floor((Date.now() - a.last.getTime()) / 86_400_000),
    })),
  ];
  return { items, pendingEmails: pending[0]?.n ?? 0 };
}

export async function getStats(userId: string) {
  const apps = await db
    .select({
      id: applications.id,
      stage: applications.stage,
      source: applications.source,
      appliedAt: applications.appliedAt,
      createdAt: applications.createdAt,
    })
    .from(applications)
    .where(eq(applications.userId, userId));

  const events = await db
    .select({ applicationId: stageEvents.applicationId, stage: stageEvents.stage, at: stageEvents.occurredAt })
    .from(stageEvents)
    .where(eq(stageEvents.userId, userId))
    .orderBy(asc(stageEvents.occurredAt));

  const reached = new Map<string, Set<Stage>>();
  const firstResponse = new Map<string, Date>();
  for (const e of events) {
    if (!reached.has(e.applicationId)) reached.set(e.applicationId, new Set());
    reached.get(e.applicationId)!.add(e.stage as Stage);
    if (RESPONDED_STAGES.includes(e.stage as Stage) && !firstResponse.has(e.applicationId)) {
      firstResponse.set(e.applicationId, e.at);
    }
  }

  const sent = apps.filter((a) => a.stage !== "saved");
  const has = (a: (typeof apps)[number], stages: Stage[]) =>
    stages.includes(a.stage as Stage) || stages.some((s) => reached.get(a.id)?.has(s));

  const responded = sent.filter((a) => has(a, RESPONDED_STAGES));
  const interviews = sent.filter((a) => has(a, ["interview", "offer"]));
  const offers = sent.filter((a) => has(a, ["offer"]));

  const bySource = new Map<string, { sent: number; responded: number; interviews: number }>();
  for (const a of sent) {
    const k = a.source || "Non indicata";
    const row = bySource.get(k) ?? { sent: 0, responded: 0, interviews: 0 };
    row.sent++;
    if (has(a, RESPONDED_STAGES)) row.responded++;
    if (has(a, ["interview", "offer"])) row.interviews++;
    bySource.set(k, row);
  }

  const delays: number[] = [];
  for (const a of sent) {
    const r = firstResponse.get(a.id);
    const start = a.appliedAt ? new Date(a.appliedAt) : a.createdAt;
    if (r) delays.push(Math.max(0, (r.getTime() - start.getTime()) / 86_400_000));
  }

  // candidature inviate per settimana, ultime 8 settimane
  const weeks: { label: string; count: number }[] = [];
  const now = new Date();
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  for (let i = 7; i >= 0; i--) {
    const start = new Date(monday.getTime() - i * 7 * 86_400_000);
    const end = new Date(start.getTime() + 7 * 86_400_000);
    const count = sent.filter((a) => {
      const d = a.appliedAt ? new Date(a.appliedAt) : a.createdAt;
      return d >= start && d < end;
    }).length;
    weeks.push({ label: start.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" }), count });
  }

  const byStage = new Map<Stage, number>();
  for (const a of apps) byStage.set(a.stage as Stage, (byStage.get(a.stage as Stage) ?? 0) + 1);

  return {
    total: apps.length,
    sent: sent.length,
    responded: responded.length,
    interviews: interviews.length,
    offers: offers.length,
    open: apps.filter((a) => !CLOSED_STAGES.includes(a.stage as Stage)).length,
    avgResponseDays: delays.length ? delays.reduce((s, d) => s + d, 0) / delays.length : null,
    bySource: [...bySource.entries()].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.sent - a.sent),
    byStage,
    weeks,
  };
}

export async function listCompanies(userId: string) {
  return db
    .select({
      c: companies,
      apps: sql<number>`count(${applications.id})::int`,
    })
    .from(companies)
    .leftJoin(applications, eq(applications.companyId, companies.id))
    .where(eq(companies.userId, userId))
    .groupBy(companies.id)
    .orderBy(asc(companies.name));
}

export async function pendingEmails(userId: string) {
  return db
    .select()
    .from(emails)
    .where(and(eq(emails.userId, userId), eq(emails.status, "pending")))
    .orderBy(desc(emails.receivedAt));
}

export async function recentEmails(userId: string) {
  return db
    .select({ e: emails, company: companies.name, role: applications.role })
    .from(emails)
    .leftJoin(applications, eq(applications.id, emails.applicationId))
    .leftJoin(companies, eq(companies.id, applications.companyId))
    .where(and(eq(emails.userId, userId), eq(emails.status, "linked")))
    .orderBy(desc(emails.receivedAt))
    .limit(20);
}

export async function openApplicationsForSelect(userId: string) {
  return db
    .select({ id: applications.id, role: applications.role, company: companies.name })
    .from(applications)
    .innerJoin(companies, eq(companies.id, applications.companyId))
    .where(and(eq(applications.userId, userId), notInArray(applications.stage, CLOSED_STAGES)))
    .orderBy(asc(companies.name));
}

