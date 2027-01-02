"use client";
/** A content page (terms, privacy, refunds, about…) from GET /pages/{slug}, rendered as safe Markdown. */
import { useQuery } from "@tanstack/react-query";
import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { buttonClass, EmptyState, ErrorState, Skeleton } from "@/ui";
import { accountError } from "@/api-client/account";
import { ApiClientError } from "@/api-client/core";
import { realApi } from "@/api-client/real";
import { errMsg, fmtDate } from "@/lib/client";
import { Markdown } from "@/lib/markdown";

export function RealPage({ slug, fallback }: { slug: string; fallback?: React.ReactNode }) {
  const q = useQuery({ queryKey: ["page", slug], queryFn: () => realApi.page(slug), staleTime: 600_000, retry: (n, e) => !(e instanceof ApiClientError && e.status === 404) && n < 1 });
  if (q.isLoading) return <div className="max-w-3xl space-y-3 px-4 pb-10 pt-8 sm:pt-12 sm:px-6 lg:pl-10 lg:pr-12 lg:pt-5"><Skeleton className="h-12 w-72" /><Skeleton className="h-64" /></div>;
  const notFound = q.error instanceof ApiClientError && q.error.code === "PAGE_NOT_FOUND";
  if (notFound && fallback) return <>{fallback}</>;
  if (notFound) return <div className="mx-auto max-w-xl px-4 py-16"><EmptyState icon={<FileQuestion className="size-8" />} title="This page is not available" action={<Link href="/" className={buttonClass()}>Back to home</Link>}>It has not been published.</EmptyState></div>;
  if (q.error || !q.data) return <div className="mx-auto max-w-xl px-4 py-16"><ErrorState title="This page could not load" message={errMsg(accountError(q.error))} onRetry={() => q.refetch()} /></div>;
  const p = q.data;
  return (
    <article className="max-w-3xl px-4 pb-10 pt-8 sm:pt-12 sm:px-6 lg:pl-10 lg:pr-12 lg:pt-5" data-testid="content-page">
      <h1 className="text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">{p.title}</h1>
      <p className="mt-1 text-xs text-dim">Version {p.version} · updated {fmtDate(p.updatedAt)}</p>
      <Markdown source={p.body} className="mt-6" />
    </article>
  );
}
