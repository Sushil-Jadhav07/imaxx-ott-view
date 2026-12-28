/**
 * A small, safe Markdown renderer for the pages the API serves (terms, privacy, refunds, about).
 * Everything becomes React elements, so text is always escaped: raw HTML in a page is shown as plain text and never run.
 * Links only open http(s), mailto, tel or a path on this site; anything else (javascript:, data:…) is shown as plain text.
 * Supported: headings, paragraphs, bold, italic, inline code, links, bullet and numbered lists, quotes, rules, code blocks.
 */
import { Fragment, type ReactNode } from "react";

const SAFE_URL = /^(https?:\/\/|mailto:|tel:|\/(?!\/))/i;
export const safeHref = (url: string) => (SAFE_URL.test(url.trim()) ? url.trim() : undefined);

/** `**bold**`, `*italic*`/`_italic_`, `` `code` ``, `[text](url)`. Images are shown as their alt text. */
function inline(text: string, key = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`\n]+`)|(!?\[([^\]\n]*)\]\(((?:[^()\s]|\([^()\s]*\))*)(?:\s+"[^"]*")?\))|(\*\*[^*\n]+\*\*|__[^_\n]+__)|(\*[^*\n]+\*|_[^_\n]+_)/g;
  let last = 0, n = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${n++}`;
    if (m[1]) out.push(<code key={k} className="rounded bg-surface-3 px-1 py-0.5 text-[0.9em]">{m[1].slice(1, -1)}</code>);
    else if (m[2]) {
      const label = m[3], href = m[4];
      const safe = m[2].startsWith("!") ? undefined : safeHref(href);
      if (m[2].startsWith("!")) out.push(label);
      else if (safe) out.push(<a key={k} href={safe} target={safe.startsWith("/") ? undefined : "_blank"} rel="noopener noreferrer nofollow" className="text-amber underline">{inline(label, k)}</a>);
      else out.push(label);
    } else if (m[5]) out.push(<strong key={k}>{inline(m[5].slice(2, -2), k)}</strong>);
    else if (m[6]) out.push(<em key={k}>{inline(m[6].slice(1, -1), k)}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

type Block =
  | { t: "h"; level: number; text: string } | { t: "p"; text: string } | { t: "ul" | "ol"; items: string[] }
  | { t: "quote"; text: string } | { t: "hr" } | { t: "code"; text: string };

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^```/.test(line)) {
      const body: string[] = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++]);
      i++; blocks.push({ t: "code", text: body.join("\n") }); continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) { blocks.push({ t: "h", level: h[1].length, text: h[2] }); i++; continue; }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) { blocks.push({ t: "hr" }); i++; continue; }
    if (/^\s*>/.test(line)) {
      const q: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ""));
      blocks.push({ t: "quote", text: q.join(" ") }); continue;
    }
    const li = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      const ordered = /\d/.test(li[1]); const items: string[] = [];
      while (i < lines.length) {
        const x = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]);
        if (x && /\d/.test(x[1]) === ordered) { items.push(x[2]); i++; }
        else if (/^\s{2,}\S/.test(lines[i]) && items.length) { items[items.length - 1] += " " + lines[i].trim(); i++; }
        else break;
      }
      blocks.push({ t: ordered ? "ol" : "ul", items }); continue;
    }
    const p: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|\s*>|\s*([-*+]|\d+[.)])\s+)/.test(lines[i]) && !/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(lines[i])) p.push(lines[i++].trim());
    blocks.push({ t: "p", text: p.join(" ") });
  }
  return blocks;
}

const HEADING = ["", "font-display text-4xl sm:text-5xl", "mt-10 text-2xl font-semibold", "mt-8 text-xl font-semibold", "mt-6 text-lg font-semibold", "mt-5 font-semibold", "mt-5 text-sm font-semibold"];

export function Markdown({ source, className = "" }: { source: string; className?: string }) {
  return (
    <div className={`grid gap-4 text-[15px] leading-relaxed text-text/90 ${className}`} data-testid="markdown">
      {parseMarkdown(source).map((b, k) => {
        const key = `b${k}`;
        switch (b.t) {
          case "h": { const L = (`h${Math.min(6, b.level + 1)}`) as "h2"; return <L key={key} className={HEADING[Math.min(6, b.level)]}>{inline(b.text, key)}</L>; }
          case "p": return <p key={key}>{inline(b.text, key)}</p>;
          case "ul": return <ul key={key} className="list-disc space-y-1 pl-6">{b.items.map((x, j) => <li key={j}>{inline(x, `${key}-${j}`)}</li>)}</ul>;
          case "ol": return <ol key={key} className="list-decimal space-y-1 pl-6">{b.items.map((x, j) => <li key={j}>{inline(x, `${key}-${j}`)}</li>)}</ol>;
          case "quote": return <blockquote key={key} className="border-l-2 border-amber/60 pl-4 text-muted">{inline(b.text, key)}</blockquote>;
          case "hr": return <hr key={key} className="border-line" />;
          case "code": return <pre key={key} className="overflow-x-auto rounded-lg bg-surface-3 p-3 text-sm"><code>{b.text}</code></pre>;
          default: return <Fragment key={key} />;
        }
      })}
    </div>
  );
}
