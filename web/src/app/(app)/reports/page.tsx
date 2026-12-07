import { requireUser } from "@/lib/auth";
import { getStats } from "@/lib/queries";
import { STAGES } from "@/lib/stages";
import { Empty } from "@/components/ui";

export const metadata = { title: "Report" };

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export default async function ReportsPage() {
  const user = await requireUser();
  const s = await getStats(user.id);

  if (s.sent === 0) {
    return (
      <div className="space-y-4">
        <h1 className="h1">Report</h1>
        <Empty>I report compaiono quando hai almeno una candidatura inviata.</Empty>
      </div>
    );
  }

  const funnel = [
    { label: "Inviate", value: s.sent },
    { label: "Con risposta", value: s.responded },
    { label: "Colloqui", value: s.interviews },
    { label: "Offerte", value: s.offers },
  ];
  const maxWeek = Math.max(1, ...s.weeks.map((w) => w.count));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="h1">Report</h1>
        <p className="muted">
          Risposta nel {pct(s.responded, s.sent)} dei casi
          {s.avgResponseDays !== null ? `, in media dopo ${s.avgResponseDays.toFixed(1)} giorni` : ""}.
          {s.sent < 15 && " Con meno di 15 candidature le percentuali dicono ancora poco."}
        </p>
      </div>

      <section className="card">
        <h2 className="h2 mb-3">Imbuto</h2>
        <div className="space-y-2">
          {funnel.map((f) => (
            <div key={f.label} className="flex items-center gap-3 text-sm">
              <span className="w-28 shrink-0 text-zinc-600">{f.label}</span>
              <div className="h-6 flex-1 rounded bg-zinc-100">
                <div className="h-6 rounded bg-indigo-500" style={{ width: `${(f.value / s.sent) * 100}%` }} />
              </div>
              <span className="w-20 shrink-0 text-right tabular-nums">
                {f.value} <span className="text-xs text-zinc-400">{pct(f.value, s.sent)}</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="card overflow-x-auto">
        <h2 className="h2 mb-3">Per fonte</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-zinc-500">
            <tr>
              <th className="py-1">Fonte</th>
              <th className="py-1 text-right">Inviate</th>
              <th className="py-1 text-right">Risposte</th>
              <th className="py-1 text-right">Colloqui</th>
              <th className="py-1 text-right">% risposta</th>
            </tr>
          </thead>
          <tbody>
            {s.bySource.map((r) => (
              <tr key={r.source} className="border-t border-zinc-100">
                <td className="py-1.5">{r.source}</td>
                <td className="py-1.5 text-right tabular-nums">{r.sent}</td>
                <td className="py-1.5 text-right tabular-nums">{r.responded}</td>
                <td className="py-1.5 text-right tabular-nums">{r.interviews}</td>
                <td className="py-1.5 text-right tabular-nums">{pct(r.responded, r.sent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2 className="h2 mb-3">Candidature inviate per settimana</h2>
        <div className="flex h-36 items-end gap-2">
          {s.weeks.map((w) => (
            <div key={w.label} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs tabular-nums text-zinc-500">{w.count}</span>
              <div className="w-full rounded-t bg-indigo-500" style={{ height: `${(w.count / maxWeek) * 96}px` }} />
              <span className="text-[10px] text-zinc-400">{w.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="h2 mb-3">Fase attuale</h2>
        <div className="flex flex-wrap gap-2">
          {STAGES.map((st) => (
            <span key={st.value} className={`rounded-full px-3 py-1 text-sm ${st.color}`}>
              {st.label}: {s.byStage.get(st.value) ?? 0}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
