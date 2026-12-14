import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { renderArt } from "./art";
import { uploadsDir, repoRoot } from "./store";
import type { ArtStyle } from "../../contracts";

const MIME: Record<string, string> = { ".mp4": "video/mp4", ".webm": "video/webm", ".vtt": "text/vtt; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml" };
const bundled = () => path.join(repoRoot(), "assets");

/** Serves bundled sample media and uploads with HTTP Range support (needed for seeking). */
export function serveDemoAsset(req: Request, segments: string[]): Response {
  const [root, ...rest] = segments;
  const base = root === "uploads" ? uploadsDir() : path.join(bundled(), root ?? "");
  const file = path.resolve(base, ...(root === "uploads" ? rest : rest));
  if (!file.startsWith(path.resolve(base)) || segments.some((s) => s.includes("..")) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return new Response("Not found", { status: 404 });
  const size = fs.statSync(file).size;
  const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  const range = req.headers.get("range");
  const headers: Record<string, string> = { "content-type": type, "accept-ranges": "bytes", "cache-control": "public, max-age=3600" };
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    const start = m?.[1] ? Number(m[1]) : 0;
    const end = m?.[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    const stream = Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream;
    return new Response(stream, { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) } });
  }
  return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, { status: 200, headers: { ...headers, "content-length": String(size) } });
}

export function serveArt(kind: string, url: URL): Response {
  const k = (["poster", "backdrop", "hero", "tile", "avatar"].includes(kind) ? kind : "poster") as "poster";
  const svg = renderArt({ kind: k, title: url.searchParams.get("t") ?? "IMAXX", hue: Number(url.searchParams.get("h") ?? 210) || 210, style: (url.searchParams.get("s") ?? "abstract") as ArtStyle });
  return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=600" } });
}
