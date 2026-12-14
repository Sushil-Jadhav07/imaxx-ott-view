/** Original procedural SVG artwork so the demo needs no third-party images. */
import type { ArtStyle } from "../../contracts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)), ((h >>> 0) % 10000) / 10000);
}
const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${Math.round(h) % 360},${s}%,${l}%,${a})`;

function scene(style: ArtStyle, hue: number, w: number, h: number, r: () => number, subjectRight: boolean): string {
  const sx = subjectRight ? w * 0.74 : w * 0.5;
  let s = "";
  const horizon = h * 0.68;
  if (style === "rain") {
    for (let i = 0; i < 130; i++) {
      const x = r() * w, y = r() * h, len = 24 + r() * 60;
      s += `<line x1="${x.toFixed(0)}" y1="${y.toFixed(0)}" x2="${(x - len * 0.18).toFixed(0)}" y2="${(y + len).toFixed(0)}" stroke="${hsl(hue + 10, 50, 82, 0.1 + r() * 0.22)}" stroke-width="${(0.6 + r() * 1.4).toFixed(1)}"/>`;
    }
    s += `<ellipse cx="${w * 0.3}" cy="${h * 0.18}" rx="${w * 0.45}" ry="${h * 0.16}" fill="${hsl(hue, 30, 22, 0.55)}" filter="url(#blur)"/>`;
    s += `<ellipse cx="${w * 0.62}" cy="${horizon}" rx="${w * 0.5}" ry="${h * 0.12}" fill="${hsl(32, 90, 55, 0.16)}" filter="url(#blur)"/>`;
    for (let i = 0; i < 26; i++) {
      const bw = w * (0.025 + r() * 0.04), bh = h * (0.06 + r() * 0.2), bx = (i / 26) * w * 1.04;
      s += `<rect x="${bx.toFixed(0)}" y="${(horizon - bh).toFixed(0)}" width="${bw.toFixed(0)}" height="${bh.toFixed(0)}" fill="${hsl(hue, 42, 7 + r() * 4)}"/>`;
      for (let k = 0; k < 4; k++) if (r() > 0.6) s += `<rect x="${(bx + 3 + r() * Math.max(1, bw - 7)).toFixed(0)}" y="${(horizon - bh + 6 + r() * bh * 0.8).toFixed(0)}" width="2.5" height="3.5" fill="${hsl(40, 95, 62, 0.75)}"/>`;
    }
    s += `<rect y="${horizon}" width="${w}" height="${h - horizon}" fill="${hsl(hue, 40, 8, 0.9)}"/>`;
    for (let i = 0; i < 14; i++) s += `<ellipse cx="${(r() * w).toFixed(0)}" cy="${(horizon + r() * (h - horizon)).toFixed(0)}" rx="${10 + r() * 26}" ry="2.5" fill="none" stroke="${hsl(hue, 50, 75, 0.25)}"/>`;
  } else if (style === "city") {
    for (let i = 0; i < 22; i++) {
      const bw = w * (0.04 + r() * 0.06), bh = h * (0.2 + r() * 0.5), bx = (i / 22) * w + r() * 12;
      s += `<rect x="${bx.toFixed(0)}" y="${(horizon - bh).toFixed(0)}" width="${bw.toFixed(0)}" height="${(bh + h).toFixed(0)}" fill="${hsl(hue, 45, 6 + r() * 8)}"/>`;
      for (let k = 0; k < 8; k++) if (r() > 0.55) s += `<rect x="${(bx + 4 + r() * (bw - 8)).toFixed(0)}" y="${(horizon - bh + 8 + r() * bh * 0.8).toFixed(0)}" width="3" height="4" fill="${hsl(r() > 0.5 ? hue + 150 : 40, 90, 65, 0.8)}"/>`;
    }
    s += `<rect y="${h * 0.7}" width="${w}" height="${h * 0.3}" fill="${hsl(hue + 200, 80, 55, 0.12)}"/>`;
  } else if (style === "desert") {
    s += `<circle cx="${w * 0.72}" cy="${h * 0.32}" r="${h * 0.13}" fill="${hsl(35, 95, 62, 0.9)}" filter="url(#blur)"/>`;
    for (let i = 0; i < 4; i++) s += `<path d="M0 ${h * (0.62 + i * 0.07)} Q ${w * 0.3} ${h * (0.5 + i * 0.07 + r() * 0.06)} ${w * 0.6} ${h * (0.62 + i * 0.07)} T ${w} ${h * (0.6 + i * 0.07)} V ${h} H0Z" fill="${hsl(hue, 55, 8 + i * 4)}"/>`;
  } else if (style === "sea") {
    s += `<circle cx="${w * 0.3}" cy="${h * 0.3}" r="${h * 0.1}" fill="${hsl(hue + 20, 60, 85, 0.85)}"/>`;
    for (let i = 0; i < 6; i++) s += `<path d="M0 ${h * (0.6 + i * 0.06)} q ${w * 0.1} -14 ${w * 0.2} 0 t ${w * 0.2} 0 t ${w * 0.2} 0 t ${w * 0.2} 0 t ${w * 0.2} 0 V${h} H0Z" fill="${hsl(hue, 60, 10 + i * 3, 0.85)}"/>`;
  } else if (style === "kids") {
    for (let i = 0; i < 18; i++) s += `<circle cx="${(r() * w).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(h * (0.02 + r() * 0.08)).toFixed(0)}" fill="${hsl(hue + r() * 140, 85, 62, 0.8)}"/>`;
    s += `<path d="M0 ${h * 0.8} Q ${w * 0.5} ${h * 0.6} ${w} ${h * 0.8} V${h} H0Z" fill="${hsl(hue + 100, 60, 35)}"/>`;
  } else if (style === "noir") {
    for (let i = 0; i < 5; i++) s += `<polygon points="${w * 0.2 + i * w * 0.16},0 ${w * 0.26 + i * w * 0.16},0 ${w * 0.5 + i * w * 0.1},${h} ${w * 0.3 + i * w * 0.1},${h}" fill="${hsl(hue, 20, 80, 0.06)}"/>`;
  } else {
    for (let i = 0; i < 9; i++) s += `<circle cx="${(r() * w).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(h * (0.08 + r() * 0.3)).toFixed(0)}" fill="${hsl(hue + r() * 60, 70, 45, 0.18)}" filter="url(#blur)"/>`;
  }
  // a lone figure keeps every poster readable as a "subject"
  const fh = h * (subjectRight ? 0.52 : 0.38);
  const fy = horizon + (style === "rain" ? 22 : 0);
  const dark = hsl(hue, 50, 3);
  s += `<ellipse cx="${sx}" cy="${fy - fh * 0.5}" rx="${fh * 0.6}" ry="${fh * 0.75}" fill="${hsl(hue + 30, 90, 62, 0.14)}" filter="url(#blur)"/>`;
  s += `<g fill="${dark}">`;
  s += `<circle cx="${sx}" cy="${fy - fh * 0.8}" r="${fh * 0.055}"/>`;
  s += `<path d="M${sx - fh * 0.1} ${fy - fh * 0.74} Q${sx} ${fy - fh * 0.78} ${sx + fh * 0.1} ${fy - fh * 0.74} L${sx + fh * 0.15} ${fy - fh * 0.2} L${sx + fh * 0.06} ${fy - fh * 0.2} L${sx + fh * 0.05} ${fy} L${sx + fh * 0.005} ${fy} L${sx} ${fy - fh * 0.2} L${sx - fh * 0.005} ${fy} L${sx - fh * 0.05} ${fy} L${sx - fh * 0.06} ${fy - fh * 0.2} L${sx - fh * 0.15} ${fy - fh * 0.2} Z"/>`;
  if (style === "rain") {
    s += `<path d="M${sx - fh * 0.44} ${fy - fh * 0.86} Q${sx - fh * 0.3} ${fy - fh * 1.22} ${sx} ${fy - fh * 1.24} Q${sx + fh * 0.3} ${fy - fh * 1.22} ${sx + fh * 0.44} ${fy - fh * 0.86} Q${sx + fh * 0.33} ${fy - fh * 0.9} ${sx + fh * 0.22} ${fy - fh * 0.86} Q${sx + fh * 0.11} ${fy - fh * 0.9} ${sx} ${fy - fh * 0.86} Q${sx - fh * 0.11} ${fy - fh * 0.9} ${sx - fh * 0.22} ${fy - fh * 0.86} Q${sx - fh * 0.33} ${fy - fh * 0.9} ${sx - fh * 0.44} ${fy - fh * 0.86} Z"/>`;
    s += `<path d="M${sx + fh * 0.12} ${fy - fh * 0.62} L${sx + fh * 0.03} ${fy - fh * 0.9}" stroke="${dark}" stroke-width="${Math.max(3, fh * 0.012)}" fill="none"/>`;
  }
  s += "</g>";
  s += `<ellipse cx="${sx}" cy="${fy + fh * 0.03}" rx="${fh * 0.3}" ry="${fh * 0.025}" fill="${hsl(hue + 30, 80, 60, 0.18)}"/>`;
  return s;
}

export function renderArt(opts: { kind: "poster" | "backdrop" | "hero" | "tile" | "avatar"; title: string; hue: number; style: ArtStyle; textless?: boolean }): string {
  const { kind, title, hue, style } = opts;
  const [w, h] = kind === "poster" ? [600, 900] : kind === "tile" ? [800, 600] : kind === "avatar" ? [200, 200] : [1600, 900];
  const r = rng(`${title}${hue}${style}${kind}`);
  const sky = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hsl(hue, 55, 16)}"/><stop offset="0.65" stop-color="${hsl(hue + 18, 50, 9)}"/><stop offset="1" stop-color="${hsl(hue, 45, 4)}"/></linearGradient>`;
  const fade = kind === "hero" || kind === "backdrop";
  const body = kind === "avatar"
    ? `<rect width="${w}" height="${h}" fill="${hsl(hue, 60, 38)}"/><circle cx="100" cy="82" r="34" fill="rgba(255,255,255,.9)"/><path d="M36 190c0-40 28-62 64-62s64 22 64 62z" fill="rgba(255,255,255,.9)"/>`
    : scene(style, hue, w, h, r, kind === "hero" || kind === "backdrop");
  const upper = title.toUpperCase();
  // Poster titles: wrap to two lines when long, and force each line to an exact width (textLength) so the
  // result fits whichever fallback font the browser uses inside an <img> SVG, where web fonts do not load.
  const split = (() => {
    if (upper.length <= 11 || !upper.includes(" ")) return [upper];
    let best = 0; const mid = upper.length / 2;
    [...upper].forEach((ch, i) => { if (ch === " " && Math.abs(i - mid) < Math.abs(best - mid)) best = i; });
    return [upper.slice(0, best), upper.slice(best + 1)];
  })();
  const longest = Math.max(...split.map((l) => l.length), 5);
  const size = Math.min(116, Math.round(500 / (longest * 0.46)));
  const lines = split.map((l, i) => {
    const y = h * (split.length === 1 ? 0.855 : 0.745) + i * size * 0.95;
    return `<text x="${w / 2}" y="${Math.round(y)}" text-anchor="middle" font-family="Bebas Neue, Impact, sans-serif" font-size="${size}" fill="#fff" textLength="${Math.round(l.length * size * 0.46)}" lengthAdjust="spacingAndGlyphs">${esc(l)}</text>`;
  }).join("");
  const text = opts.textless || kind !== "poster"
    ? ""
    : `<rect y="${h * 0.6}" width="${w}" height="${h * 0.4}" fill="url(#shade)"/>${lines}<text x="${w / 2}" y="${h * 0.945}" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="22" fill="${hsl(40, 100, 62)}" letter-spacing="6">IMAXX ORIGINAL</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(title)} artwork">
<defs>${sky}<filter id="blur"><feGaussianBlur stdDeviation="${Math.round(h / 24)}"/></filter><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070E18" stop-opacity="0"/><stop offset="1" stop-color="#070E18" stop-opacity=".92"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#sky)"/>${body}${fade ? "" : ""}${text}</svg>`;
}

export const artUrl = (kind: "poster" | "backdrop" | "hero" | "tile" | "avatar", title: string, hue: number, style: ArtStyle) =>
  `/art/${kind}.svg?t=${encodeURIComponent(title)}&h=${hue}&s=${style}`;
