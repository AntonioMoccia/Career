import type { Stage } from "./db/schema";

export const STAGES: { value: Stage; label: string; color: string }[] = [
  { value: "saved", label: "Salvata", color: "bg-zinc-100 text-zinc-700" },
  { value: "applied", label: "Inviata", color: "bg-sky-100 text-sky-800" },
  { value: "screening", label: "Screening", color: "bg-indigo-100 text-indigo-800" },
  { value: "interview", label: "Colloquio", color: "bg-violet-100 text-violet-800" },
  { value: "offer", label: "Offerta", color: "bg-emerald-100 text-emerald-800" },
  { value: "rejected", label: "Rifiutata", color: "bg-rose-100 text-rose-800" },
  { value: "withdrawn", label: "Ritirata", color: "bg-amber-100 text-amber-800" },
];

export const STAGE_VALUES = STAGES.map((s) => s.value) as [Stage, ...Stage[]];

export function stageLabel(stage: Stage | null | undefined) {
  return STAGES.find((s) => s.value === stage)?.label ?? "—";
}

export function stageColor(stage: Stage | null | undefined) {
  return STAGES.find((s) => s.value === stage)?.color ?? "bg-zinc-100 text-zinc-700";
}

/** Ordine di avanzamento: serve per non far "tornare indietro" una candidatura da una mail. */
const ORDER: Record<Stage, number> = {
  saved: 0,
  applied: 1,
  screening: 2,
  interview: 3,
  offer: 4,
  rejected: 5,
  withdrawn: 5,
};

export function isForward(from: Stage, to: Stage) {
  if (from === to) return false;
  if (from === "rejected" || from === "withdrawn") return false;
  return ORDER[to] > ORDER[from];
}

export const CLOSED_STAGES: Stage[] = ["rejected", "withdrawn"];

/** Fasi che indicano che l'azienda ha risposto. */
export const RESPONDED_STAGES: Stage[] = ["screening", "interview", "offer", "rejected"];

export const SOURCES = [
  "LinkedIn",
  "Indeed",
  "InfoJobs",
  "StepStone",
  "Glassdoor",
  "Sito aziendale",
  "Segnalazione",
  "Recruiter",
  "Altro",
];

export const JOB_BOARD_DOMAINS = [
  "linkedin.com",
  "indeed.com",
  "indeed.it",
  "infojobs.it",
  "stepstone.it",
  "stepstone.de",
  "glassdoor.com",
  "glassdoor.it",
  "monster.it",
  "welcometothejungle.com",
  "lever.co",
  "greenhouse.io",
  "workable.com",
  "smartrecruiters.com",
  "teamtailor.com",
  "personio.de",
  "join.com",
];
