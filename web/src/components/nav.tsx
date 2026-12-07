"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Oggi" },
  { href: "/applications", label: "Candidature" },
  { href: "/inbox", label: "Mail" },
  { href: "/companies", label: "Aziende" },
  { href: "/reports", label: "Report" },
  { href: "/settings", label: "Impostazioni" },
];

export function Nav({ pending }: { pending: number }) {
  const path = usePathname();
  return (
    <nav className="-mx-1 flex gap-1 overflow-x-auto pb-1 text-sm">
      {LINKS.map((l) => {
        const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 ${
              active ? "bg-indigo-600 text-white" : "text-zinc-600 hover:bg-zinc-100"
            }`}
          >
            {l.label}
            {l.href === "/inbox" && pending > 0 && (
              <span className={`ml-1 rounded-full px-1.5 text-xs ${active ? "bg-white/25" : "bg-rose-100 text-rose-700"}`}>
                {pending}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
