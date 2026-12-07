import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getStats, getTodo } from "@/lib/queries";
import { completeReminder, markFollowUp, addReminder } from "@/app/actions";
import { Empty, fmtDate } from "@/components/ui";
import { ImportForm, Submit } from "@/components/forms";

export const metadata = { title: "Oggi" };

export default async function Today() {
  const user = await requireUser();
  const [{ items, pendingEmails }, stats] = await Promise.all([
    getTodo(user.id, user.followUpDays),
    getStats(user.id),
  ]);
  const responseRate = stats.sent ? Math.round((stats.responded / stats.sent) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="h1">Ciao{user.name ? ` ${user.name}` : ""}</h1>
        <p className="muted">
          {stats.open} candidature aperte · {stats.sent} inviate · risposta nel {responseRate}% dei casi
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-4">
        {[
          { label: "Inviate", value: stats.sent },
          { label: "Risposte", value: stats.responded },
          { label: "Colloqui", value: stats.interviews },
          { label: "Offerte", value: stats.offers },
        ].map((k) => (
          <div key={k.label} className="card">
            <p className="text-xs text-zinc-500">{k.label}</p>
            <p className="text-2xl font-semibold">{k.value}</p>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="h2">Da fare</h2>
          {pendingEmails > 0 && (
            <Link href="/inbox" className="text-sm text-indigo-600 hover:underline">
              {pendingEmails} mail da confermare →
            </Link>
          )}
        </div>
        {items.length === 0 ? (
          <Empty>Niente in scadenza. Aggiungi una candidatura o importa un annuncio qui sotto.</Empty>
        ) : (
          <ul className="space-y-2">
            {items.map((it) => {
              if (it.kind === "reminder") {
                const late = it.overdue;
                return (
                  <li key={`r-${it.id}`} className="card flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">{it.title}</p>
                      <p className={`text-xs ${late ? "text-rose-600" : "text-zinc-500"}`}>
                        {late ? "Scaduto il " : "Entro il "}
                        {fmtDate(it.dueAt)}
                        {it.label && (
                          <>
                            {" · "}
                            <Link className="hover:underline" href={`/applications/${it.applicationId}`}>
                              {it.label}
                            </Link>
                          </>
                        )}
                      </p>
                    </div>
                    <form action={completeReminder}>
                      <input type="hidden" name="id" value={it.id} />
                      <Submit className="btn-ghost">Fatto</Submit>
                    </form>
                  </li>
                );
              }
              if (it.kind === "interview") {
                return (
                  <li key={`i-${it.applicationId}`} className="card flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">Prepara il colloquio</p>
                      <Link className="text-xs text-zinc-500 hover:underline" href={`/applications/${it.applicationId}`}>
                        {it.label}
                      </Link>
                    </div>
                    <Link className="btn-ghost" href={`/applications/${it.applicationId}`}>
                      Apri
                    </Link>
                  </li>
                );
              }
              return (
                <li key={`f-${it.applicationId}`} className="card flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Nessuna risposta da {it.days} giorni: scrivi un follow-up</p>
                    <Link className="text-xs text-zinc-500 hover:underline" href={`/applications/${it.applicationId}`}>
                      {it.label}
                    </Link>
                  </div>
                  <form action={markFollowUp}>
                    <input type="hidden" name="id" value={it.applicationId} />
                    <Submit className="btn-ghost">Inviato</Submit>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="card">
          <h2 className="h2 mb-3">Importa un annuncio</h2>
          <ImportForm />
        </div>
        <div className="card">
          <h2 className="h2 mb-3">Nuovo promemoria</h2>
          <form action={addReminder} className="space-y-2">
            <input className="input" name="title" placeholder="Es. Aggiornare il CV" required />
            <div className="flex gap-2">
              <input className="input" name="dueAt" type="date" required />
              <Submit>Aggiungi</Submit>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
