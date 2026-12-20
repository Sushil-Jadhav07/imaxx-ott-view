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
  } else {
    console.log("Usage: tsx cli.ts seed|reset");
    process.exit(1);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
