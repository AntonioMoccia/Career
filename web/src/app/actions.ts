"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  users,
  applications,
  companies,
  stageEvents,
  reminders,
  emails,
  type Stage,
} from "@/lib/db";
import {
  createSession,
  destroySession,
  hashPassword,
  newInboundToken,
  requireUser,
  verifyPassword,
} from "@/lib/auth";
import { extractJobFromUrl } from "@/lib/ai";
import { ingestEmail, applyEmailToApplication } from "@/lib/email-ingest";
import { JOB_BOARD_DOMAINS, STAGE_VALUES } from "@/lib/stages";

export type FormState = { error?: string; ok?: string } | undefined;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};

function refresh() {
  revalidatePath("/", "layout");
}

/* ----------------------------- Auth ----------------------------- */

export async function register(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = z
    .object({
      name: z.string().min(1, "Inserisci il nome"),
      email: z.email("Email non valida"),
      password: z.string().min(8, "La password deve avere almeno 8 caratteri"),
    })
    .safeParse({ name: str(fd, "name") ?? "", email: (str(fd, "email") ?? "").toLowerCase(), password: fd.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const exists = await db.select({ id: users.id }).from(users).where(eq(users.email, parsed.data.email)).limit(1);
  if (exists.length) return { error: "Esiste già un account con questa email" };

  const [user] = await db
    .insert(users)
    .values({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
      inboundToken: newInboundToken(),
    })
    .returning();
  await createSession(user.id);
  redirect("/");
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = (str(fd, "email") ?? "").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "Email o password errate" };
  }
  await createSession(user.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

/* -------------------------- Aziende ----------------------------- */

function domainFromUrl(url: string | null) {
  if (!url) return null;
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    if (JOB_BOARD_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) return null;
    return host.replace(/^(jobs|careers|career|lavora-con-noi)\./, "");
  } catch {
    return null;
  }
}

async function findOrCreateCompany(userId: string, name: string, url: string | null) {
  const clean = name.trim().slice(0, 200);
  const [found] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.userId, userId), sql`lower(${companies.name}) = lower(${clean})`))
    .limit(1);
  if (found) {
    const domain = domainFromUrl(url);
    if (!found.domain && domain) {
      await db.update(companies).set({ domain }).where(eq(companies.id, found.id));
    }
    return found.id;
  }
  const [created] = await db
    .insert(companies)
    .values({ userId, name: clean, domain: domainFromUrl(url) })
    .returning({ id: companies.id });
  return created.id;
}

export async function updateCompany(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id");
  if (!id) return;
  const rating = Number(fd.get("rating"));
  await db
    .update(companies)
    .set({
      rating: rating >= 1 && rating <= 5 ? rating : null,
      ratingNote: str(fd, "ratingNote"),
      domain: str(fd, "domain")?.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "").toLowerCase() ?? null,
      notes: str(fd, "notes"),
    })
    .where(and(eq(companies.id, id), eq(companies.userId, user.id)));
  refresh();
}

/* ------------------------- Candidature -------------------------- */

const stageSchema = z.enum(STAGE_VALUES);

export async function createApplication(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const company = str(fd, "company");
  const role = str(fd, "role");
  if (!company || !role) return { error: "Azienda e ruolo sono obbligatori" };
  const stage = stageSchema.catch("applied").parse(str(fd, "stage"));
  const url = str(fd, "url");
  const companyId = await findOrCreateCompany(user.id, company, url);
  const appliedAt = str(fd, "appliedAt") ?? (stage === "saved" ? null : new Date().toISOString().slice(0, 10));

  const [app] = await db
    .insert(applications)
    .values({
      userId: user.id,
      companyId,
      role,
      url,
      source: str(fd, "source"),
      location: str(fd, "location"),
      salary: str(fd, "salary"),
      description: str(fd, "description"),
      notes: str(fd, "notes"),
      stage,
      appliedAt,
    })
    .returning({ id: applications.id });
  await db.insert(stageEvents).values({ userId: user.id, applicationId: app.id, stage, origin: "create" });
  refresh();
  redirect(`/applications/${app.id}`);
}

export async function importFromUrl(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const url = str(fd, "url");
  if (!url || !/^https?:\/\//i.test(url)) return { error: "Incolla un link completo (https://…)" };

  let job;
  try {
    job = await extractJobFromUrl(url);
  } catch (e) {
    return {
      error: `Non riesco a leggere la pagina (${(e as Error).message}). Alcuni siti, come LinkedIn, richiedono il login: compila il modulo a mano.`,
    };
  }
  if (!job.company && !job.role) {
    return { error: "Non ho trovato azienda e ruolo nella pagina: compila il modulo a mano." };
  }

  const companyId = await findOrCreateCompany(user.id, job.company ?? "Azienda da completare", url);
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  })();
  const source = host.includes("linkedin")
    ? "LinkedIn"
    : host.includes("indeed")
      ? "Indeed"
      : host.includes("infojobs")
        ? "InfoJobs"
        : host.includes("stepstone")
          ? "StepStone"
          : host.includes("glassdoor")
            ? "Glassdoor"
            : "Sito aziendale";

  const [app] = await db
    .insert(applications)
    .values({
      userId: user.id,
      companyId,
      role: job.role ?? "Ruolo da completare",
      url,
      source,
      location: job.location,
      salary: job.salary,
      description: job.description,
      stage: "saved",
    })
    .returning({ id: applications.id });
  await db.insert(stageEvents).values({ userId: user.id, applicationId: app.id, stage: "saved", origin: "create" });
  refresh();
  redirect(`/applications/${app.id}?imported=1`);
}

export async function updateApplication(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id");
  const company = str(fd, "company");
  const role = str(fd, "role");
  if (!id || !company || !role) return;
  const url = str(fd, "url");
  const companyId = await findOrCreateCompany(user.id, company, url);
  await db
    .update(applications)
    .set({
      companyId,
      role,
      url,
      source: str(fd, "source"),
      location: str(fd, "location"),
      salary: str(fd, "salary"),
      description: str(fd, "description"),
      notes: str(fd, "notes"),
      appliedAt: str(fd, "appliedAt"),
      updatedAt: new Date(),
    })
    .where(and(eq(applications.id, id), eq(applications.userId, user.id)));
  refresh();
}

export async function changeStage(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id");
  const stage = stageSchema.safeParse(str(fd, "stage"));
  if (!id || !stage.success) return;
  const now = new Date();
  const [app] = await db
    .select({ stage: applications.stage, appliedAt: applications.appliedAt })
    .from(applications)
    .where(and(eq(applications.id, id), eq(applications.userId, user.id)))
    .limit(1);
  if (!app) return;
  await db
    .update(applications)
    .set({
      stage: stage.data,
      lastActivityAt: now,
      updatedAt: now,
      appliedAt: app.appliedAt ?? (stage.data !== "saved" ? now.toISOString().slice(0, 10) : null),
    })
    .where(eq(applications.id, id));
  await db.insert(stageEvents).values({
    userId: user.id,
    applicationId: id,
    stage: stage.data,
    note: str(fd, "note"),
    origin: "manual",
    occurredAt: now,
  });
  refresh();
}

export async function markFollowUp(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id");
  if (!id) return;
  const [app] = await db
    .select({ stage: applications.stage })
    .from(applications)
    .where(and(eq(applications.id, id), eq(applications.userId, user.id)))
    .limit(1);
  if (!app) return;
  const now = new Date();
  await db.update(applications).set({ lastActivityAt: now, updatedAt: now }).where(eq(applications.id, id));
  await db.insert(stageEvents).values({
    userId: user.id,
    applicationId: id,
    stage: app.stage as Stage,
    note: "Follow-up inviato",
    origin: "manual",
    occurredAt: now,
  });
  refresh();
}

export async function deleteApplication(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id");
  if (!id) return;
  await db.delete(applications).where(and(eq(applications.id, id), eq(applications.userId, user.id)));
  refresh();
  redirect("/applications");
}

/* -------------------------- Promemoria -------------------------- */

export async function addReminder(fd: FormData) {
  const user = await requireUser();
  const title = str(fd, "title");
  const due = str(fd, "dueAt");
  if (!title || !due) return;
  const applicationId = str(fd, "applicationId");
  if (applicationId) {
    const [own] = await db
      .select({ id: applications.id })
      .from(applications)
      .where(and(eq(applications.id, applicationId), eq(applications.userId, user.id)))
      .limit(1);
    if (!own) return;
  }
  await db.insert(reminders).values({
    userId: user.id,
    applicationId,
    title,
    dueAt: new Date(`${due}T09:00:00`),
  });
  refresh();
}

export async function completeReminder(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id");
  if (!id) return;
  await db
    .update(reminders)
    .set({ done: true })
    .where(and(eq(reminders.id, id), eq(reminders.userId, user.id)));
  refresh();
}

/* ----------------------------- Mail ----------------------------- */

export async function pasteEmail(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const body = str(fd, "body");
  if (!body) return { error: "Incolla il testo della mail" };
  const res = await ingestEmail(user, {
    from: str(fd, "from"),
    fromName: null,
    subject: str(fd, "subject") ?? "(senza oggetto)",
    body,
  });
  refresh();
  return {
    ok: res.autoLinked
      ? "Mail collegata in automatico alla candidatura."
      : "Mail salvata: conferma qui sotto a quale candidatura appartiene.",
  };
}

export async function confirmEmail(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id");
  const applicationId = str(fd, "applicationId");
  const stage = stageSchema.safeParse(str(fd, "stage"));
  if (!id || !applicationId) return;
  const [mail] = await db
    .select()
    .from(emails)
    .where(and(eq(emails.id, id), eq(emails.userId, user.id)))
    .limit(1);
  const [app] = await db
    .select({ id: applications.id, stage: applications.stage })
    .from(applications)
    .where(and(eq(applications.id, applicationId), eq(applications.userId, user.id)))
    .limit(1);
  if (!mail || !app) return;
  await db.update(emails).set({ applicationId, status: "linked" }).where(eq(emails.id, id));
  await applyEmailToApplication(
    user.id,
    applicationId,
    app.stage as Stage,
    stage.success ? stage.data : null,
    mail.subject ?? "",
  );
  refresh();
}

export async function ignoreEmail(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id");
  if (!id) return;
  await db
    .update(emails)
    .set({ status: "ignored" })
    .where(and(eq(emails.id, id), eq(emails.userId, user.id)));
  refresh();
}

/* -------------------------- Impostazioni ------------------------ */

export async function updateSettings(fd: FormData) {
  const user = await requireUser();
  const days = Number(fd.get("followUpDays"));
  await db
    .update(users)
    .set({
      name: str(fd, "name") ?? user.name,
      followUpDays: Number.isFinite(days) && days >= 3 && days <= 60 ? Math.round(days) : user.followUpDays,
    })
    .where(eq(users.id, user.id));
  refresh();
}
