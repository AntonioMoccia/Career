"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  login,
  register,
  createApplication,
  importFromUrl,
  pasteEmail,
  type FormState,
} from "@/app/actions";
import { SOURCES, STAGES } from "@/lib/stages";

export function Submit({ children, className = "btn" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? "Attendi…" : children}
    </button>
  );
}

function Message({ state }: { state: FormState }) {
  if (state?.error) return <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.error}</p>;
  if (state?.ok) return <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{state.ok}</p>;
  return null;
}

export function LoginForm() {
  const [state, action] = useActionState(login, undefined);
  return (
    <form action={action} className="space-y-3">
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <Message state={state} />
      <Submit className="btn w-full">Accedi</Submit>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState(register, undefined);
  return (
    <form action={action} className="space-y-3">
      <div>
        <label className="label" htmlFor="name">Nome</label>
        <input className="input" id="name" name="name" autoComplete="name" required />
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">Password (almeno 8 caratteri)</label>
        <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <Message state={state} />
      <Submit className="btn w-full">Crea account</Submit>
    </form>
  );
}

export function ImportForm() {
  const [state, action] = useActionState(importFromUrl, undefined);
  return (
    <form action={action} className="space-y-2">
      <label className="label" htmlFor="import-url">Link all&apos;annuncio</label>
      <div className="flex gap-2">
        <input className="input" id="import-url" name="url" type="url" placeholder="https://…" required />
        <Submit>Importa</Submit>
      </div>
      <p className="text-xs text-zinc-500">
        Leggo azienda, ruolo, sede e RAL dalla pagina. La candidatura viene salvata come &quot;Salvata&quot;: la segni
        &quot;Inviata&quot; quando ti candidi.
      </p>
      <Message state={state} />
    </form>
  );
}

export function ApplicationForm({ companies }: { companies: string[] }) {
  const [state, action] = useActionState(createApplication, undefined);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="company">Azienda *</label>
        <input className="input" id="company" name="company" list="company-list" required />
        <datalist id="company-list">
          {companies.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
      <div>
        <label className="label" htmlFor="role">Ruolo *</label>
        <input className="input" id="role" name="role" required />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="url">Link annuncio</label>
        <input className="input" id="url" name="url" type="url" placeholder="https://…" />
      </div>
      <div>
        <label className="label" htmlFor="source">Fonte</label>
        <select className="input" id="source" name="source" defaultValue="LinkedIn">
          {SOURCES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="stage">Fase</label>
        <select className="input" id="stage" name="stage" defaultValue="applied">
          {STAGES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="location">Sede</label>
        <input className="input" id="location" name="location" placeholder="Es. Milano, ibrido" />
      </div>
      <div>
        <label className="label" htmlFor="salary">RAL</label>
        <input className="input" id="salary" name="salary" placeholder="Es. 35-40k" />
      </div>
      <div>
        <label className="label" htmlFor="appliedAt">Data candidatura</label>
        <input className="input" id="appliedAt" name="appliedAt" type="date" defaultValue={today} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="notes">Note</label>
        <textarea className="input min-h-20" id="notes" name="notes" />
      </div>
      <div className="sm:col-span-2 space-y-2">
        <Message state={state} />
        <Submit>Salva candidatura</Submit>
      </div>
    </form>
  );
}

export function PasteEmailForm() {
  const [state, action] = useActionState(pasteEmail, undefined);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="from">Mittente</label>
          <input className="input" id="from" name="from" type="email" placeholder="recruiter@azienda.it" />
        </div>
        <div>
          <label className="label" htmlFor="subject">Oggetto</label>
          <input className="input" id="subject" name="subject" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="body">Testo della mail *</label>
        <textarea className="input min-h-32" id="body" name="body" required />
      </div>
      <Message state={state} />
      <Submit>Analizza e collega</Submit>
    </form>
  );
}

export function ConfirmSubmit({
  children,
  message,
  className = "btn-danger",
}: {
  children: React.ReactNode;
  message: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {pending ? "Attendi…" : children}
    </button>
  );
}
