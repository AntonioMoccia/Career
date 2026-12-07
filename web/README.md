# Career — web app

Tracciamento delle candidature dal lato del candidato: fasi, mail collegate, promemoria, report.

Stack: Next.js 16 (App Router, server actions), Postgres su Neon (UE) con Drizzle, AI SDK tramite Vercel AI Gateway.

## Cosa fa (MVP)

- Candidature con fasi: salvata, inviata, screening, colloquio, offerta, rifiutata, ritirata; storico dei cambi.
- Import da link: legge azienda, ruolo, sede e RAL (JSON-LD JobPosting, poi LLM se serve).
- Mail: inoltro a un indirizzo dedicato (Postmark Inbound) o testo incollato. Collegamento automatico alla candidatura sopra l'80% di confidenza, altrimenti conferma manuale.
- Oggi: promemoria in scadenza, follow-up suggeriti dopo N giorni senza risposta, colloqui da preparare.
- Report: imbuto, risposte per fonte, tempi medi di risposta, candidature per settimana.
- Aziende con valutazione privata del processo di selezione.
- PWA installabile dal telefono.

## Sviluppo locale

```bash
cp .env.example .env   # compila DATABASE_URL e AI_GATEWAY_API_KEY
pnpm install
pnpm dev
```

Migrazioni: `npx drizzle-kit generate` crea l'SQL in `drizzle/`; `npx drizzle-kit migrate` lo applica.

## Posta in entrata (Postmark)

1. Crea un server su Postmark e apri lo stream "Inbound": ti dà un indirizzo tipo `abc123@inbound.postmarkapp.com`.
2. Imposta come webhook `https://<dominio>/api/inbound?secret=<INBOUND_SECRET>`.
3. Su Vercel imposta `INBOUND_EMAIL_BASE=abc123@inbound.postmarkapp.com` e `INBOUND_SECRET`.
4. Ogni utente trova in Impostazioni il proprio indirizzo `abc123+<token>@inbound.postmarkapp.com`.
