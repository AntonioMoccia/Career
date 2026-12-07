import type { Stage } from "@/lib/db/schema";
import { stageColor, stageLabel } from "@/lib/stages";

export function StageBadge({ stage }: { stage: Stage | null }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${stageColor(stage)}`}>
      {stageLabel(stage)}
    </span>
  );
}

const TZ = "Europe/Rome";

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
}

export function fmtDateTime(d: Date | null | undefined) {
  if (!d) return "—";
  return d.toLocaleString("it-IT", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  });
}

export function daysAgo(d: Date) {
  const n = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (n <= 0) return "oggi";
  if (n === 1) return "ieri";
  return `${n} giorni fa`;
}

export function Stars({ value }: { value: number | null }) {
  if (!value) return <span className="text-xs text-zinc-400">non valutata</span>;
  return (
    <span className="text-amber-500" aria-label={`${value} su 5`}>
      {"★".repeat(value)}
      <span className="text-zinc-300">{"★".repeat(5 - value)}</span>
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">{children}</div>;
}
