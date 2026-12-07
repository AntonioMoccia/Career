export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-10">
      <div className="mb-6 text-center">
        <p className="text-2xl font-semibold tracking-tight">Career</p>
        <p className="muted">Le tue candidature, le mail collegate, i follow-up giusti.</p>
      </div>
      <div className="card">{children}</div>
    </main>
  );
}
