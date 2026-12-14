import "./env";
import "./seed";
import { dbPath, resetStore, db, store } from "./store";

async function main() {
  const cmd = process.argv[2];
  if (cmd === "reset") {
    resetStore();
    console.log(`Demo data reset and reseeded at ${dbPath()}`);
  } else if (cmd === "seed") {
    db(); // opens the DB and seeds only when it is empty
    console.log(`Demo database ready at ${dbPath()} (${store.count("titles")} titles, ${store.count("users")} users). Use "npm run reset" to wipe and reseed.`);
  } else if (cmd === "tmdb-import") {
    const { importTmdbCatalog } = await import("./tmdb-import");
    const { tmdbEnabled } = await import("./tmdb");
    if (!tmdbEnabled()) { console.error("TMDB_READ_ACCESS_TOKEN is not set. Add it to .env at the repository root (see .env.example)."); process.exit(1); }
    db();
    try {
      const r = await importTmdbCatalog({ replace: !process.argv.includes("--add"), log: (m) => console.log(m) });
      console.log(`Done (${r.mode}): ${r.titles} titles, ${r.episodes} episodes, ${r.withTrailer} with YouTube trailers, ${r.skipped} skipped, ${r.remapped} stored records re-pointed.`);
    } catch (e) { console.error("Import failed:", (e as Error).message); process.exit(1); }
  } else {
    console.log("Usage: tsx cli.ts seed|reset|tmdb-import [--add]");
    process.exit(1);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
