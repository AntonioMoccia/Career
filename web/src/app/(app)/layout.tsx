import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, emails } from "@/lib/db";
import { Nav } from "@/components/nav";
import { logout } from "@/app/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(emails)
    .where(and(eq(emails.userId, user.id), eq(emails.status, "pending")));

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <header className="sticky top-0 z-10 -mx-4 mb-6 border-b border-zinc-200 bg-[var(--background)]/90 px-4 pt-3 backdrop-blur">
        <div className="mb-2 flex items-center justify-between">
          <Link href="/" className="text-lg font-semibold tracking-tight">
            Career
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/applications/new" className="btn">
              + Candidatura
            </Link>
            <form action={logout}>
              <button className="text-xs text-zinc-500 hover:text-zinc-800" type="submit">
                Esci
              </button>
            </form>
          </div>
        </div>
        <Nav pending={n} />
      </header>
      <main>{children}</main>
    </div>
  );
}
