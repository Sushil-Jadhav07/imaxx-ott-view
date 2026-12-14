/**
 * Loads <repo root>/.env into process.env for the CLI scripts (tsx does not read .env files; Next does it for the app itself).
 * Real environment variables always win. Every setting is optional.
 */
import fs from "node:fs";
import path from "node:path";
import { repoRoot } from "./store";

try {
  const file = path.join(repoRoot(), ".env");
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (!m || line.trimStart().startsWith("#")) continue;
      const v = m[2].replace(/^(['"])(.*)\1$/, "$2");
      if (process.env[m[1]] === undefined && v !== "") process.env[m[1]] = v;
    }
  }
} catch { /* a missing or unreadable .env is fine: every setting is optional */ }
