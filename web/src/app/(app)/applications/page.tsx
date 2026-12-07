import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listApplications } from "@/lib/queries";
import { STAGES } from "@/lib/stages";
import { Empty, StageBadge, daysAgo, fmtDate } from "@/components/ui";

export const metadata = { title: "Candidature" };

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await requireUser();
  const { view } = await searchParams;
  const apps = await listApplications(user.id);
  const asList = view === "list";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h1">Candidature ({apps.length})</h1>
        <div className="flex gap-1 text-sm">
          <Link href="/applications" className={asList ? "btn-ghost" : "btn"}>
            Bacheca
          </Link>
          <Link href="/applications?view=list" className={asList ? "btn" : "btn-ghost"}>
            Elenco
          </Link>
        </div>
      </div>

      {apps.length === 0 ? (
        <Empty>
          Nessuna candidatura.{" "}
          <Link className="text-indigo-600 hover:underline" href="/applications/new">
            Aggiungi la prima
          </Link>
          .
        </Empty>
      ) : asList ? (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-500">
              <tr>
                <th className="px-3 py-2">Azienda</th>
                <th className="px-3 py-2">Ruolo</th>
                <th className="px-3 py-2">Fase</th>
                <th className="px-3 py-2">Fonte</th>
                <th className="px-3 py-2">Inviata</th>
                <th className="px-3 py-2">Ultima attività</th>
              </tr>
            </thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id} className="border-t border-zinc-100 hover:bg-zinc-50">
                  <td className="px-3 py-2 font-medium">
                    <Link href={`/applications/${a.id}`}>{a.company}</Link>
                  </td>
                  <td className="px-3 py-2">
                    <Link href={`/applications/${a.id}`}>{a.role}</Link>
                  </td>
                  <td className="px-3 py-2">
                    <StageBadge stage={a.stage} />
                  </td>
                  <td className="px-3 py-2 text-zinc-500">{a.source ?? "—"}</td>
                  <td className="px-3 py-2 text-zinc-500">{fmtDate(a.appliedAt)}</td>
                  <td className="px-3 py-2 text-zinc-500">{daysAgo(a.lastActivityAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4">
          {STAGES.map((s) => {
            const col = apps.filter((a) => a.stage === s.value);
            return (
              <div key={s.value} className="w-64 shrink-0">
                <div className="mb-2 flex items-center justify-between">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.color}`}>{s.label}</span>
                  <span className="text-xs text-zinc-400">{col.length}</span>
                </div>
                <div className="space-y-2">
                  {col.map((a) => (
                    <Link
                      key={a.id}
                      href={`/applications/${a.id}`}
                      className="block rounded-lg border border-zinc-200 bg-white p-3 shadow-sm hover:border-indigo-300"
                    >
                      <p className="text-sm font-medium">{a.company}</p>
                      <p className="text-xs text-zinc-600">{a.role}</p>
                      <p className="mt-1 text-xs text-zinc-400">
                        {a.source ? `${a.source} · ` : ""}
                        {daysAgo(a.lastActivityAt)}
                      </p>
                    </Link>
                  ))}
                  {col.length === 0 && <div className="rounded-lg border border-dashed border-zinc-200 p-3 text-xs text-zinc-400">Vuoto</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
