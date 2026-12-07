import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { openApplicationsForSelect, pendingEmails, recentEmails } from "@/lib/queries";
import { STAGES, stageLabel } from "@/lib/stages";
import { confirmEmail, ignoreEmail } from "@/app/actions";
import { PasteEmailForm, Submit } from "@/components/forms";
import { Empty, fmtDateTime } from "@/components/ui";

export const metadata = { title: "Mail" };

export default async function InboxPage() {
  const user = await requireUser();
  const [pending, recent, apps] = await Promise.all([
    pendingEmails(user.id),
    recentEmails(user.id),
    openApplicationsForSelect(user.id),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="h1">Mail</h1>
        <p className="muted">
          Le mail inoltrate al tuo indirizzo dedicato arrivano qui. Se sono sicuro della candidatura le collego da solo,
          altrimenti ti chiedo conferma.{" "}
          <Link className="text-indigo-600 hover:underline" href="/settings">
            Trova il tuo indirizzo
          </Link>
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="h2">Da confermare ({pending.length})</h2>
        {pending.length === 0 ? (
          <Empty>Nessuna mail in attesa.</Empty>
        ) : (
          pending.map((m) => (
            <div key={m.id} className="card space-y-3">
              <div>
                <p className="text-sm font-medium">{m.subject}</p>
                <p className="text-xs text-zinc-500">
                  {m.fromName || m.fromAddress || "mittente sconosciuto"} · {fmtDateTime(m.receivedAt)}
                </p>
                {m.summary && <p className="mt-1 text-sm text-zinc-700">{m.summary}</p>}
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-indigo-600">Mostra testo</summary>
                  <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-xs">{m.body}</pre>
                </details>
              </div>
              <form action={confirmEmail} className="flex flex-wrap gap-2">
                <input type="hidden" name="id" value={m.id} />
                <select name="applicationId" className="input w-auto min-w-48 flex-1" defaultValue={m.suggestedApplicationId ?? ""} required>
                  <option value="" disabled>
                    Scegli la candidatura…
                  </option>
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.company} · {a.role}
                    </option>
                  ))}
                </select>
                <select name="stage" className="input w-auto" defaultValue={m.suggestedStage ?? ""}>
                  <option value="">Fase invariata</option>
                  {STAGES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <Submit>Collega</Submit>
              </form>
              <form action={ignoreEmail}>
                <input type="hidden" name="id" value={m.id} />
                <button className="text-xs text-zinc-500 hover:text-zinc-800" type="submit">
                  Ignora questa mail
                </button>
              </form>
            </div>
          ))
        )}
      </section>

      <section className="card">
        <h2 className="h2 mb-1">Incolla una mail</h2>
        <p className="muted mb-3">Utile finché non hai configurato l&apos;inoltro automatico.</p>
        <PasteEmailForm />
      </section>

      <section className="space-y-2">
        <h2 className="h2">Collegate di recente</h2>
        {recent.length === 0 ? (
          <Empty>Ancora nessuna mail collegata.</Empty>
        ) : (
          <ul className="card divide-y divide-zinc-100 p-0">
            {recent.map(({ e, company, role }) => (
              <li key={e.id} className="px-4 py-3">
                <Link href={`/applications/${e.applicationId}`} className="block hover:underline">
                  <p className="text-sm font-medium">{e.subject}</p>
                </Link>
                <p className="text-xs text-zinc-500">
                  {company} · {role} · {fmtDateTime(e.receivedAt)}
                  {e.suggestedStage ? ` · ${stageLabel(e.suggestedStage)}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
