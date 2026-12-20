/** Centred column used by every sign-in screen. */
export function Shell({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto grid min-h-[75dvh] w-full max-w-md content-center px-4 py-10">
      <h1 className="font-display text-5xl">{title}</h1>
      {sub && <p className="mt-1 text-muted">{sub}</p>}
      <div className="mt-6 grid gap-4">{children}</div>
    </div>
  );
}
