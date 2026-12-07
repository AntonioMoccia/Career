import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getApplication } from "@/lib/queries";
import { SOURCES, STAGES, stageLabel } from "@/lib/stages";
import {
  addReminder,
  changeStage,
  completeReminder,
  deleteApplication,
  markFollowUp,
  updateApplication,
} from "@/app/actions";
import { ConfirmSubmit, Submit } from "@/components/forms";
import { StageBadge, Stars, daysAgo, fmtDate, fmtDateTime } from "@/components/ui";

export const metadata = { title: "Candidatura" };

export default async function ApplicationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ imported?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const { imported } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getApplication(user.id, id);
  if (!data) notFound();
  const { app, company, events, mails, reminders } = data;

  return (
    <div className="space-y-5">
      {imported && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Annuncio importato. Controlla i dati qui sotto e segna &quot;Inviata&quot; quando ti candidi.
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/applications" className="text-xs text-zinc-500 hover:underline">
            ← Candidature
          </Link>
          <h1 className="h1">{app.role}</h1>
          <p className="muted">
            <Link href={`/companies#${company.id}`} className="hover:underline">
              {company.name}
            </Link>
            {app.location ? ` · ${app.location}` : ""}
            {app.salary ? ` · ${app.salary}` : ""}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <StageBadge stage={app.stage} />
            <span className="text-xs text-zinc-400">ultima attività {daysAgo(app.lastActivityAt)}</span>
            <Stars value={company.rating} />
          </div>
        </div>
        {app.url && (
          <a href={app.url} target="_blank" rel="noreferrer" className="btn-ghost">
            Apri annuncio ↗
          </a>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <section className="card">
            <h2 className="h2 mb-3">Cambia fase</h2>
            <form action={changeStage} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={app.id} />
              <select name="stage" defaultValue={app.stage} className="input w-auto">
                {STAGES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <input name="note" className="input min-w-40 flex-1" placeholder="Nota (es. call con HR giovedì)" />
              <Submit>Aggiorna</Submit>
            </form>
            {app.stage === "applied" && (
              <form action={markFollowUp} className="mt-3">
                <input type="hidden" name="id" value={app.id} />
                <Submit className="btn-ghost">Ho inviato un follow-up</Submit>
              </form>
            )}
          </section>

          <section className="card">
            <h2 className="h2 mb-3">Mail collegate ({mails.length})</h2>
            {mails.length === 0 ? (
              <p className="muted">
                Nessuna mail. Inoltrale al tuo indirizzo dedicato (in{" "}
                <Link className="text-indigo-600 hover:underline" href="/settings">
                  Impostazioni
                </Link>
                ) o incollale in{" "}
                <Link className="text-indigo-600 hover:underline" href="/inbox">
                  Mail
                </Link>
                .
              </p>
            ) : (
              <ul className="space-y-3">
                {mails.map((m) => (
                  <li key={m.id} className="border-t border-zinc-100 pt-3 first:border-0 first:pt-0">
                    <details>
                      <summary className="cursor-pointer list-none">
                        <p className="text-sm font-medium">{m.subject}</p>
                        <p className="text-xs text-zinc-500">
                          {m.fromName || m.fromAddress} · {fmtDateTime(m.receivedAt)}
                          {m.suggestedStage ? ` · ${stageLabel(m.suggestedStage)}` : ""}
                        </p>
                        {m.summary && <p className="mt-1 text-sm text-zinc-700">{m.summary}</p>}
                      </summary>
                      <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-xs text-zinc-700">
                        {m.body}
                      </pre>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2 className="h2 mb-3">Dati della candidatura</h2>
            <form action={updateApplication} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={app.id} />
              <div>
                <label className="label">Azienda</label>
                <input className="input" name="company" defaultValue={company.name} required />
              </div>
              <div>
                <label className="label">Ruolo</label>
                <input className="input" name="role" defaultValue={app.role} required />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Link annuncio</label>
                <input className="input" name="url" type="url" defaultValue={app.url ?? ""} />
              </div>
              <div>
                <label className="label">Fonte</label>
                <select className="input" name="source" defaultValue={app.source ?? ""}>
                  <option value="">—</option>
                  {SOURCES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Data candidatura</label>
                <input className="input" name="appliedAt" type="date" defaultValue={app.appliedAt ?? ""} />
              </div>
              <div>
                <label className="label">Sede</label>
                <input className="input" name="location" defaultValue={app.location ?? ""} />
              </div>
              <div>
                <label className="label">RAL</label>
                <input className="input" name="salary" defaultValue={app.salary ?? ""} />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Descrizione</label>
                <textarea className="input min-h-28" name="description" defaultValue={app.description ?? ""} />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Note</label>
                <textarea className="input min-h-20" name="notes" defaultValue={app.notes ?? ""} />
              </div>
              <div className="sm:col-span-2">
                <Submit>Salva modifiche</Submit>
              </div>
            </form>
          </section>
        </div>

        <div className="space-y-4">
          <section className="card">
            <h2 className="h2 mb-3">Promemoria</h2>
            <ul className="mb-3 space-y-2">
              {reminders.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className={r.done ? "text-zinc-400 line-through" : ""}>
                    {r.title}
                    <span className="block text-xs text-zinc-500">{fmtDate(r.dueAt)}</span>
                  </span>
                  {!r.done && (
                    <form action={completeReminder}>
                      <input type="hidden" name="id" value={r.id} />
                      <Submit className="btn-ghost">Fatto</Submit>
                    </form>
                  )}
                </li>
              ))}
              {reminders.length === 0 && <li className="muted">Nessun promemoria.</li>}
            </ul>
            <form action={addReminder} className="space-y-2">
              <input type="hidden" name="applicationId" value={app.id} />
              <input className="input" name="title" placeholder="Es. Scrivere al recruiter" required />
              <div className="flex gap-2">
                <input className="input" name="dueAt" type="date" required />
                <Submit>+</Submit>
              </div>
            </form>
          </section>

          <section className="card">
            <h2 className="h2 mb-3">Storico</h2>
            <ol className="space-y-3 border-l border-zinc-200 pl-3">
              {events.map((e) => (
                <li key={e.id} className="text-sm">
                  <p className="font-medium">
                    {stageLabel(e.stage)}
                    {e.origin === "email" && <span className="ml-1 text-xs text-indigo-600">da mail</span>}
                  </p>
                  {e.note && <p className="text-xs text-zinc-600">{e.note}</p>}
                  <p className="text-xs text-zinc-400">{fmtDateTime(e.occurredAt)}</p>
                </li>
              ))}
            </ol>
          </section>

          <form action={deleteApplication}>
            <input type="hidden" name="id" value={app.id} />
            <ConfirmSubmit className="btn-danger w-full" message="Eliminare questa candidatura con mail, storico e promemoria?">
              Elimina candidatura
            </ConfirmSubmit>
          </form>
        </div>
      </div>
    </div>
  );
}
