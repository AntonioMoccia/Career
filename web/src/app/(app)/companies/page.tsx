import { requireUser } from "@/lib/auth";
import { listCompanies } from "@/lib/queries";
import { updateCompany } from "@/app/actions";
import { Submit } from "@/components/forms";
import { Empty, Stars } from "@/components/ui";

export const metadata = { title: "Aziende" };

export default async function CompaniesPage() {
  const user = await requireUser();
  const rows = await listCompanies(user.id);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="h1">Aziende ({rows.length})</h1>
        <p className="muted">
          Le valutazioni sono private: servono a te per ricordare com&apos;è andato il processo di selezione. Il dominio
          email serve a collegare le mail in automatico.
        </p>
      </div>
      {rows.length === 0 ? (
        <Empty>Le aziende compaiono qui quando aggiungi una candidatura.</Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {rows.map(({ c, apps }) => (
            <details key={c.id} id={c.id} className="card">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-zinc-500">
                    {apps} candidatur{apps === 1 ? "a" : "e"}
                    {c.domain ? ` · ${c.domain}` : ""}
                  </p>
                </div>
                <Stars value={c.rating} />
              </summary>
              <form action={updateCompany} className="mt-3 space-y-2">
                <input type="hidden" name="id" value={c.id} />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="label">Valutazione processo</label>
                    <select className="input" name="rating" defaultValue={c.rating ?? ""}>
                      <option value="">—</option>
                      <option value="5">5 · ottimo</option>
                      <option value="4">4 · buono</option>
                      <option value="3">3 · nella media</option>
                      <option value="2">2 · scarso</option>
                      <option value="1">1 · pessimo</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Dominio email</label>
                    <input className="input" name="domain" defaultValue={c.domain ?? ""} placeholder="azienda.it" />
                  </div>
                </div>
                <div>
                  <label className="label">Perché questo voto</label>
                  <input
                    className="input"
                    name="ratingNote"
                    defaultValue={c.ratingNote ?? ""}
                    placeholder="Tempi, trasparenza sulla RAL, qualità dei colloqui…"
                  />
                </div>
                <div>
                  <label className="label">Note</label>
                  <textarea className="input min-h-16" name="notes" defaultValue={c.notes ?? ""} />
                </div>
                <Submit>Salva</Submit>
              </form>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
