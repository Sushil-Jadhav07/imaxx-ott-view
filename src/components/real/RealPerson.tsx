"use client";
/** A cast or crew page from GET /people/{id}. Titles are listed when the response carries them (the live server sends a `titles` list although the API description does not show one). */
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, UserX } from "lucide-react";
import Link from "next/link";
import { buttonClass, EmptyState, ErrorState, Notice, Skeleton } from "@/ui";
import { ApiClientError } from "@/api-client/core";
import { liveError, pickPerson } from "@/api-client/live";
import { realApi } from "@/api-client/real";
import { errMsg, useMe } from "@/lib/client";
import { SafeImg, WRAP } from "../home/parts";

export function RealPerson({ id }: { id: string }) {
  const { me, loading } = useMe();
  const profileId = me?.activeProfileId;
  const q = useQuery({ queryKey: ["person", id, profileId ?? null], queryFn: async () => pickPerson(await realApi.person(id, profileId), id), enabled: !loading, retry: (n, e) => !(e instanceof ApiClientError && (e.status === 404 || e.status === 400 || e.code === "api_mismatch")) && n < 1 });
  const back = <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-text/85 transition hover:text-amber"><ArrowLeft className="size-4" aria-hidden />Home</Link>;
  if (loading || q.isLoading) return <div className={`${WRAP} py-8`}><Skeleton className="h-64 max-w-3xl" /></div>;
  if (q.error || !q.data) {
    const gone = q.error instanceof ApiClientError && (q.error.status === 404 || q.error.status === 400);
    return <div className="mx-auto max-w-xl p-6">{gone ? <EmptyState icon={<UserX className="size-8" />} title="Person not found" action={<Link href="/" className={buttonClass()}>Back to home</Link>}>This page does not exist, or it was removed.</EmptyState>
      : <ErrorState title="This page could not load" message={errMsg(liveError(q.error))} onRetry={() => q.refetch()} />}</div>;
  }
  const { person: p, credits } = q.data;
  return (
    <div className={`${WRAP} py-6 sm:py-10`} data-testid="person-page">
      {back}
      <div className="grid gap-6 sm:grid-cols-[12rem_1fr] sm:gap-8">
        <SafeImg src={p.photoUrl ?? undefined} fit="object-cover" className="aspect-square w-40 rounded-xl border border-line bg-surface-3 sm:w-48" />
        <div className="min-w-0">
          <h1 className="font-display text-5xl leading-none tracking-wide sm:text-6xl" data-testid="person-name">{p.name}</h1>
          {typeof p.creditCount === "number" && <p className="mt-2 text-sm text-muted" data-testid="person-credits">{p.creditCount === 1 ? "Credited on 1 title" : `Credited on ${p.creditCount} titles`}</p>}
          {p.bio ? <p className="mt-4 max-w-2xl whitespace-pre-line text-[15px] leading-relaxed text-text/85" data-testid="person-bio">{p.bio}</p> : <p className="mt-4 text-sm text-dim">No biography has been added yet.</p>}
        </div>
      </div>
      <section className="mt-10" aria-labelledby="credits-h"><h2 id="credits-h" className="mb-3 text-xl font-semibold">Titles</h2>
        {credits?.length ? (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6" data-testid="person-titles">{credits.map((t) => (
            <li key={t.id}><Link href={`/title/${encodeURIComponent(t.slug)}`} className="group block"><SafeImg src={t.posterUrl ?? undefined} className="aspect-[2/3] w-full rounded-lg border border-line bg-surface-3" /><p className="mt-2 truncate text-sm font-medium group-hover:text-amber">{t.title}</p>{(t.characterName || t.role) && <p className="truncate text-xs text-dim">{t.characterName ? `as ${t.characterName}` : t.role}</p>}</Link></li>))}</ul>
        ) : credits ? <p className="text-sm text-muted">No titles are listed for this person.</p>
          : <Notice tone="info">The server does not send this person’s titles yet, so they cannot be listed here.</Notice>}
      </section>
    </div>
  );
}
