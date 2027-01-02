"use client";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "@/lib/client";
import { LogoCrop } from "../home/Brand";
import { SafeImg } from "../home/parts";

/** Real posters from the public home answer (nothing is invented). Unique, with an image. */
function usePosters() {
  return useQuery({
    queryKey: ["auth-posters"], staleTime: 600_000, retry: false,
    queryFn: async () => {
      const h = await api.getHome();
      const seen = new Set<string>(); const out: { id: string; poster: string }[] = [];
      for (const c of [...h.hero.flatMap((x) => (x.title ? [x.title] : [])), ...h.rows.flatMap((r) => r.items)]) {
        if (c.poster && !seen.has(c.id)) { seen.add(c.id); out.push({ id: c.id, poster: c.poster }); }
      }
      return out.slice(0, 40);
    },
  });
}

/**
 * The right half of the sign-in screens: poster columns drifting slowly, in alternate directions. Decorative only (hidden from screen
 * readers and not focusable). If there are no posters or they do not load, a plain black and gold panel stands in. Hidden below 1024px.
 */
export function PosterWall() {
  const q = usePosters();
  const cols = useMemo(() => {
    const list = q.data ?? [];
    if (list.length < 3) return [];
    const n = 5; const N = list.length;
    // Each column walks the list in order from its own start, so two neighbours in a column (and the seam where the loop restarts) are always
    // different posters. With few titles the run is a whole number of laps of the list, so the seam is a step of one as well.
    const len = N > 12 ? 12 : N * Math.ceil(8 / N);
    const step = Math.max(1, Math.floor(N / n));
    return Array.from({ length: n }, (_, c) => Array.from({ length: len }, (_, i) => list[(c * step + i) % N]));
  }, [q.data]);

  return (
    <div aria-hidden="true" className="relative hidden overflow-hidden bg-black lg:order-1 lg:block" data-testid="poster-wall">
      {cols.length > 0 ? (
        <div className="absolute inset-0 grid grid-cols-4 gap-3 px-3 xl:grid-cols-5">
          {cols.map((col, c) => (
            <div key={c} className={`overflow-hidden ${c === 4 ? "max-xl:hidden" : ""}`}>
              <div className="imx-drift flex flex-col gap-3" style={{ animation: `imaxx-drift ${80 + c * 14}s linear infinite`, animationDirection: c % 2 ? "reverse" : "normal", animationDelay: `${-c * 9}s` }}>
                {[...col, ...col].map((p, i) => <SafeImg key={i} src={p.poster} className="aspect-[2/3] w-full shrink-0 rounded-md" />)}
              </div>
            </div>
          ))}
          <span className="absolute inset-y-0 right-0 w-28 bg-gradient-to-l from-black to-transparent" />
          <span className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black to-transparent" />
          <span className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black to-transparent" />
          <span className="absolute inset-0 bg-black/20" />
        </div>
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_50%_40%,rgb(231_197_104/0.16),transparent_62%)]">
          <LogoCrop part="full" height="220px" />
        </div>
      )}
    </div>
  );
}
