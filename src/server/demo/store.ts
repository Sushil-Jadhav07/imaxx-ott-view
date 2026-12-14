/**
 * Server-side demo store for this app. One local SQLite file, created and seeded on first use. It is NOT shared with the other IMAXX app.
 * Document-style: table docs(coll, id, json). Replace with real API adapters later.
 */
import type { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export type Coll =
  | "titles" | "episodes" | "media" | "subtitles" | "users" | "profiles" | "sessions" | "devices" | "playback" | "progress" | "activity"
  | "watchlist" | "entitlements" | "subscriptions" | "plans" | "coupons" | "checkouts" | "transactions" | "ledger" | "referrals"
  | "reviews" | "reports" | "tickets" | "notifications" | "reminders" | "creators" | "live" | "reels" | "reelLikes" 
  | "banners" | "settings" | "otp" | "tvPairings" | "downloads" | "flags" | "watchStats" | "chat";

/** The repository root: the nearest folder (from the working directory upwards) that has a package.json. */
export function findRepoRoot(start = process.cwd()): string {
  let dir = path.resolve(start);
  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, "package.json"))) return dir;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return path.resolve(start);
}

export const repoRoot = () => findRepoRoot();
export const demoDir = () => path.join(process.env.IMAXX_DEMO_DIR ?? path.join(repoRoot(), ".demo"));
export const dbPath = () => process.env.IMAXX_DEMO_DB ?? path.join(demoDir(), "imaxx-demo.db");
export const uploadsDir = () => path.join(demoDir(), "uploads");

type G = typeof globalThis & { __imaxxDb?: DatabaseSync; __imaxxSeeding?: boolean };
const g = globalThis as G;

function open(): DatabaseSync {
  fs.mkdirSync(path.dirname(dbPath()), { recursive: true });
  const mod = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
  const d = new mod.DatabaseSync(dbPath());
  d.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=8000; PRAGMA synchronous=NORMAL;");
  d.exec("CREATE TABLE IF NOT EXISTS docs (coll TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (coll, id)); CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);");
  return d;
}

export function db(): DatabaseSync {
  if (!g.__imaxxDb) {
    g.__imaxxDb = open();
    ensureSeeded();
  }
  return g.__imaxxDb;
}

let seeder: (() => void) | undefined;
export function registerSeeder(fn: () => void) { seeder = fn; }

function ensureSeeded() {
  if (g.__imaxxSeeding) return;
  const d = g.__imaxxDb!;
  const row = d.prepare("SELECT v FROM meta WHERE k='seeded'").get() as { v: string } | undefined;
  if (row) return;
  g.__imaxxSeeding = true;
  try {
    d.exec("BEGIN IMMEDIATE");
    const again = d.prepare("SELECT v FROM meta WHERE k='seeded'").get();
    if (!again) {
      seeder?.();
      d.prepare("INSERT OR REPLACE INTO meta(k,v) VALUES('seeded', ?)").run(new Date().toISOString());
    }
    d.exec("COMMIT");
  } catch (e) {
    try { d.exec("ROLLBACK"); } catch { /* ignore */ }
    throw e;
  } finally {
    g.__imaxxSeeding = false;
  }
}

/** Wipe all documents and reseed. Used by the reset CLI and the demo reset tool. */
export function resetStore() {
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    d.exec("DELETE FROM docs; DELETE FROM meta;");
    seeder?.();
    d.prepare("INSERT OR REPLACE INTO meta(k,v) VALUES('seeded', ?)").run(new Date().toISOString());
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
  const up = uploadsDir();
  if (fs.existsSync(up)) fs.rmSync(up, { recursive: true, force: true });
}

const keyOf = (o: unknown): string => {
  const x = o as { id?: string; code?: string; token?: string };
  const k = x.id ?? x.code ?? x.token;
  if (!k) throw new Error("Document needs id, code or token");
  return k;
};

export const store = {
  all<T>(coll: Coll): T[] {
    return (db().prepare("SELECT json FROM docs WHERE coll=?").all(coll) as { json: string }[]).map((r) => JSON.parse(r.json) as T);
  },
  get<T>(coll: Coll, id: string | undefined | null): T | undefined {
    if (!id) return undefined;
    const r = db().prepare("SELECT json FROM docs WHERE coll=? AND id=?").get(coll, id) as { json: string } | undefined;
    return r ? (JSON.parse(r.json) as T) : undefined;
  },
  put<T extends object>(coll: Coll, item: T, key?: string): T {
    db().prepare("INSERT OR REPLACE INTO docs(coll,id,json) VALUES(?,?,?)").run(coll, key ?? keyOf(item), JSON.stringify(item));
    return item;
  },
  /** Insert only if the key is free. Returns false when it already existed (used for idempotency). */
  insertOnce<T extends object>(coll: Coll, item: T, key?: string): boolean {
    const r = db().prepare("INSERT OR IGNORE INTO docs(coll,id,json) VALUES(?,?,?)").run(coll, key ?? keyOf(item), JSON.stringify(item));
    return Number(r.changes) > 0;
  },
  del(coll: Coll, id: string) { db().prepare("DELETE FROM docs WHERE coll=? AND id=?").run(coll, id); },
  where<T>(coll: Coll, pred: (x: T) => boolean): T[] { return this.all<T>(coll).filter(pred); },
  first<T>(coll: Coll, pred: (x: T) => boolean): T | undefined { return this.all<T>(coll).find(pred); },
  update<T extends object>(coll: Coll, id: string, fn: (x: T) => void): T | undefined {
    const cur = this.get<T>(coll, id);
    if (!cur) return undefined;
    fn(cur);
    this.put(coll, cur, id);
    return cur;
  },
  count(coll: Coll) { return (db().prepare("SELECT COUNT(*) c FROM docs WHERE coll=?").get(coll) as { c: number }).c; },
  tx<T>(fn: () => T): T {
    const d = db();
    d.exec("BEGIN IMMEDIATE");
    try { const r = fn(); d.exec("COMMIT"); return r; } catch (e) { d.exec("ROLLBACK"); throw e; }
  },
};
