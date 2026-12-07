import { requireUser } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai";
import { updateSettings } from "@/app/actions";
import { Submit } from "@/components/forms";

export const metadata = { title: "Impostazioni" };

/** INBOUND_EMAIL_BASE es. "abc123@inbound.postmarkapp.com" → "abc123+<token>@inbound.postmarkapp.com" */
function inboundAddress(token: string) {
  const base = process.env.INBOUND_EMAIL_BASE;
  if (!base || !base.includes("@")) return null;
  const [local, domain] = base.split("@");
  return `${local}+${token}@${domain}`;
}

export default async function SettingsPage() {
  const user = await requireUser();
  const address = inboundAddress(user.inboundToken);

  return (
    <div className="space-y-4">
      <h1 className="h1">Impostazioni</h1>

      <section className="card space-y-2">
        <h2 className="h2">Il tuo indirizzo per le mail</h2>
        {address ? (
          <>
            <p className="select-all rounded-lg bg-zinc-100 px-3 py-2 font-mono text-sm">{address}</p>
            <p className="muted">
              Inoltra a questo indirizzo le mail delle candidature, oppure crea un filtro in Gmail o Outlook che le
              inoltri da solo (es. mail che contengono &quot;candidatura&quot;, &quot;colloquio&quot;, &quot;application&quot;).
              Le collego alla candidatura giusta e aggiorno la fase.
            </p>
          </>
        ) : (
          <p className="muted">
            L&apos;inoltro automatico non è ancora configurato sul server (manca INBOUND_EMAIL_BASE). Nel frattempo puoi
            incollare le mail nella pagina Mail.
          </p>
        )}
      </section>

      <section className="card">
        <h2 className="h2 mb-3">Profilo e promemoria</h2>
        <form action={updateSettings} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Nome</label>
            <input className="input" name="name" defaultValue={user.name ?? ""} />
          </div>
          <div>
            <label className="label">Suggerisci un follow-up dopo (giorni senza risposta)</label>
            <input className="input" name="followUpDays" type="number" min={3} max={60} defaultValue={user.followUpDays} />
          </div>
          <div className="sm:col-span-2">
            <Submit>Salva</Submit>
          </div>
        </form>
      </section>

      <section className="card space-y-1">
        <h2 className="h2">Account</h2>
        <p className="muted">Email: {user.email}</p>
        <p className="muted">Analisi AI di annunci e mail: {aiEnabled() ? "attiva" : "disattivata"}</p>
      </section>
    </div>
  );
}
