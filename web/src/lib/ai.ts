import "server-only";
import { generateObject } from "ai";
import { z } from "zod";
import type { Stage } from "./db/schema";
import { STAGE_VALUES } from "./stages";

const MODEL = process.env.AI_MODEL || "anthropic/claude-haiku-5.5";

export function aiEnabled() {
  return process.env.AI_DISABLED !== "1";
}

/* ------------------------------------------------------------------ */
/* Estrazione annuncio da pagina web                                   */
/* ------------------------------------------------------------------ */

export type ExtractedJob = {
  company: string | null;
  role: string | null;
  location: string | null;
  salary: string | null;
  description: string | null;
};

function decodeEntities(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

export function htmlToText(html: string) {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h\d|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

function meta(html: string, prop: string) {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`,
    "i",
  );
  const m = html.match(re);
  return m ? decodeEntities(m[1] ?? m[2] ?? "").trim() || null : null;
}

/** Molti siti di annunci espongono uno schema JobPosting in JSON-LD: è la fonte più affidabile. */
function fromJsonLd(html: string): Partial<ExtractedJob> {
  const blocks = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)];
  for (const b of blocks) {
    try {
      const parsed = JSON.parse(b[1].trim());
      const items: unknown[] = Array.isArray(parsed) ? parsed : parsed["@graph"] ?? [parsed];
      for (const raw of items) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- JSON-LD senza schema fisso
        const it = raw as Record<string, any>;
        if (it?.["@type"] !== "JobPosting") continue;
        const loc = Array.isArray(it.jobLocation) ? it.jobLocation[0] : it.jobLocation;
        const addr = loc?.address ?? {};
        const location =
          [addr.addressLocality, addr.addressRegion, addr.addressCountry?.name ?? addr.addressCountry]
            .filter((x) => typeof x === "string" && x)
            .join(", ") || null;
        const sal = it.baseSalary?.value;
        const salary = sal
          ? [sal.minValue, sal.maxValue].filter(Boolean).join("–") +
            (it.baseSalary?.currency ? ` ${it.baseSalary.currency}` : "") +
            (sal.unitText ? ` / ${sal.unitText}` : "")
          : null;
        return {
          company: it.hiringOrganization?.name ?? null,
          role: it.title ?? null,
          location,
          salary: salary || null,
          description: it.description ? htmlToText(String(it.description)).slice(0, 4000) : null,
        };
      }
    } catch {
      // JSON-LD non valido: si ignora
    }
  }
  return {};
}

export async function extractJobFromUrl(url: string): Promise<ExtractedJob> {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36",
      "Accept-Language": "it-IT,it;q=0.9,en;q=0.8",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`La pagina ha risposto ${res.status}`);
  const html = (await res.text()).slice(0, 1_500_000);

  const ld = fromJsonLd(html);
  const title = meta(html, "og:title") ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? null;
  const site = meta(html, "og:site_name");

  let job: ExtractedJob = {
    company: ld.company ?? null,
    role: ld.role ?? (title ? decodeEntities(title) : null),
    location: ld.location ?? null,
    salary: ld.salary ?? null,
    description: ld.description ?? meta(html, "og:description"),
  };

  const complete = ld.company && ld.role;
  if (!complete && aiEnabled()) {
    try {
      const text = htmlToText(html).slice(0, 14_000);
      const { object } = await generateObject({
        model: MODEL,
        schema: z.object({
          company: z.string().nullable().describe("Nome dell'azienda che assume, non del portale di annunci"),
          role: z.string().nullable().describe("Titolo della posizione"),
          location: z.string().nullable().describe("Sede o modalità (es. Milano, ibrido, remoto)"),
          salary: z.string().nullable().describe("RAL o retribuzione se indicata, altrimenti null"),
          description: z
            .string()
            .nullable()
            .describe("Riassunto in italiano di 3-5 righe: responsabilità e requisiti principali"),
        }),
        system:
          "Estrai i dati di un annuncio di lavoro dal testo di una pagina web. Se un dato non c'è, usa null. Non inventare.",
        prompt: `URL: ${url}\nTitolo pagina: ${title ?? ""}\nSito: ${site ?? ""}\n\n${text}`,
      });
      job = {
        company: job.company ?? object.company,
        role: ld.role ?? object.role ?? job.role,
        location: job.location ?? object.location,
        salary: job.salary ?? object.salary,
        description: object.description ?? job.description,
      };
    } catch (err) {
      console.error("Estrazione AI fallita", err);
    }
  }
  return job;
}

/* ------------------------------------------------------------------ */
/* Classificazione mail                                                */
/* ------------------------------------------------------------------ */

export type OpenApplication = {
  id: string;
  company: string;
  domain: string | null;
  role: string;
  stage: Stage;
};

export type EmailClassification = {
  applicationId: string | null;
  stage: Stage | null;
  confidence: number;
  summary: string | null;
};

const STAGE_KEYWORDS: { stage: Stage; words: RegExp }[] = [
  {
    stage: "rejected",
    words:
      /purtroppo|non (?:è|e') stat[ao] selezionat|abbiamo deciso di (?:proseguire|procedere) con altr|altri candidati|unfortunately|not (?:been )?selected|move forward with other|regret to inform|leider|absage/i,
  },
  { stage: "offer", words: /offerta di lavoro|proposta (?:di assunzione|contrattuale)|job offer|offer letter|lieto di offrirti|pleased to offer/i },
  {
    stage: "interview",
    words: /colloquio|intervista tecnica|technical interview|interview|invito a un incontro|fissare un (?:incontro|appuntamento)|vorstellungsgespräch/i,
  },
  { stage: "screening", words: /call conoscitiva|breve telefonata|phone screen|screening|test tecnico|coding challenge|assessment/i },
  {
    stage: "applied",
    words: /abbiamo ricevuto la tua candidatura|grazie per (?:la tua candidatura|esserti candidat)|application received|thank you for applying|we have received your application/i,
  },
];

export function heuristicStage(text: string): Stage | null {
  for (const { stage, words } of STAGE_KEYWORDS) {
    if (words.test(text)) return stage;
  }
  return null;
}

function domainOf(address: string | null) {
  const d = address?.split("@")[1]?.toLowerCase().trim();
  return d ? d.replace(/^mail\.|^email\.|^jobs\.|^careers\./, "") : null;
}

export function heuristicMatch(
  email: { from: string | null; subject: string; body: string },
  apps: OpenApplication[],
): { app: OpenApplication | null; score: number } {
  const fromDomain = domainOf(email.from);
  const hay = `${email.subject}\n${email.body}`.toLowerCase();
  let best: OpenApplication | null = null;
  let bestScore = 0;
  for (const a of apps) {
    let score = 0;
    if (fromDomain && a.domain && (fromDomain === a.domain || fromDomain.endsWith(`.${a.domain}`))) score += 3;
    if (a.company.length > 2 && hay.includes(a.company.toLowerCase())) score += 2;
    const roleWords = a.role.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    if (roleWords.length && roleWords.some((w) => email.subject.toLowerCase().includes(w))) score += 1;
    if (score > bestScore) {
      best = a;
      bestScore = score;
    }
  }
  return { app: best, score: bestScore };
}

export async function classifyEmail(
  email: { from: string | null; fromName: string | null; subject: string; body: string },
  apps: OpenApplication[],
): Promise<EmailClassification> {
  const text = `${email.subject}\n${email.body}`;
  const h = heuristicMatch(email, apps);
  const fallback: EmailClassification = {
    applicationId: h.score >= 2 ? h.app!.id : null,
    stage: heuristicStage(text),
    confidence: h.score >= 3 ? 0.75 : h.score >= 2 ? 0.55 : 0.2,
    summary: null,
  };

  if (!aiEnabled() || apps.length === 0) return fallback;

  try {
    const ids = apps.map((a) => a.id) as [string, ...string[]];
    const { object } = await generateObject({
      model: MODEL,
      schema: z.object({
        applicationId: z.enum(ids).nullable().describe("Id della candidatura a cui si riferisce la mail, null se nessuna"),
        stage: z
          .enum(STAGE_VALUES)
          .nullable()
          .describe(
            "Fase indicata dalla mail: applied=conferma ricezione, screening=call conoscitiva o test, interview=invito a colloquio, offer=offerta, rejected=rifiuto. null se non cambia nulla",
          ),
        confidence: z.number().min(0).max(1).describe("Quanto sei sicuro del collegamento e della fase"),
        summary: z.string().describe("Una frase in italiano su cosa dice la mail e cosa deve fare il candidato"),
      }),
      system:
        "Sei l'assistente di un candidato che traccia le proprie candidature. Collega una mail ricevuta alla candidatura giusta e riconosci la fase del processo. Se non sei sicuro, abbassa la confidenza.",
      prompt: `Candidature aperte:\n${apps
        .map((a) => `- id=${a.id} | azienda=${a.company} | dominio=${a.domain ?? "?"} | ruolo=${a.role} | fase=${a.stage}`)
        .join("\n")}\n\nMail\nDa: ${email.fromName ?? ""} <${email.from ?? ""}>\nOggetto: ${email.subject}\n\n${email.body.slice(0, 8000)}`,
    });
    return {
      applicationId: object.applicationId,
      stage: object.stage,
      confidence: object.confidence,
      summary: object.summary,
    };
  } catch (err) {
    console.error("Classificazione AI fallita", err);
    return fallback;
  }
}
