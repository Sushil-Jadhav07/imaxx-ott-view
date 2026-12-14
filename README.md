# IMAXX TV Viewer

The viewer-facing web app for IMAXX TV, an OTT platform: browse, search, title pages, a real HTML5 player, profiles and Kids mode, plans, rent and buy, My Account,
rewards and referrals, a help centre, live and reels, and a remote-friendly **TV preview** (`/tv`, `/activate`).

It is a standalone frontend demo. There is no backend, hosted database or credentials to set up: it runs from local seed data and a local SQLite file.
Payments, OTP delivery, Google sign-in, WhatsApp, streaming protection and casting hardware are **simulated and labelled as such** in the UI.

> This folder is one half of the IMAXX demo. The staff dashboard is a separate, standalone project in the sibling `admin` folder.
> **The two apps do not share a database and do not sync.** Publishing a title in the Admin demo does not make it appear here.
> Real Admin-to-Viewer publishing will go through the shared IMAXX backend or an explicitly configured staging API (see [Connecting a real API](#connecting-a-real-api)).

## Standalone folder

This folder (`view`) is self-contained: it has its own `package.json`, `package-lock.json` and `node_modules`, and nothing is installed in the parent folder.
It does not import from the sibling `admin` folder or from the old `apps/` and `packages/` folders. You can copy it anywhere and run `npm install` and `npm run build` there.
The Viewer always runs on port 3000. Use PowerShell or any terminal, for example:

```powershell
cd "C:\Asynk clients\IMAXX OTT project\view"
npm install
npm run dev
```

The local demo stores of the two apps **sync only once both are connected to a shared API**. Until then, changes made in one app never appear in the other.

## Quick start

Requirements: **Node 22.13 or newer** (the demo store uses the built-in `node:sqlite`; verified on v22.23.3) and npm 10+. Google Chrome is only needed for the browser tests.

```bash
npm install
npm run dev        # http://localhost:3000
```

The first request creates `.demo/imaxx-demo.db` and seeds it. The seed is deterministic, so everyone starts from the same data.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` then `npm run start` | Production build and run on port 3000 |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |
| `npm run seed` | Open the demo store, seeding it only when empty |
| `npm run reset` | Wipe and reseed the demo store (also `POST /api/demo/dev/reset`) |
| `npm run tmdb:import` | Optional: replace the seed catalogue with real TMDB titles (needs your own `TMDB_READ_ACCESS_TOKEN`). Add `-- --add` to keep the seed titles |
| `npm test` | Viewer API checks, then browser checks (the app must be running) |

## Demo sign-ins

Password `demo1234`. Sign-in sends an OTP; the demo shows the code on screen, labelled DEMO.

| Account | Shows |
| --- | --- |
| `family@imaxx.demo` | Premium quarterly plan with AutoPay. Profiles: **Aarav** (adult), **Meera** (PIN `1234`), **Kiddo** (Kids, age 7, 60 min a day). Watch history, a rental, a purchase, an expired rental, rewards, referrals (code `AARAV100`) |
| `basic@imaxx.demo` | Basic plan with one screen, already in use on "Bedroom TV": starting playback shows the **screen limit** denial |
| `new@imaxx.demo` | No plan. Try subscribe, trial, coupons (`WELCOME20`, `RENT50`, `IMAXX10`; `OLDSALE` is expired), rent and buy |
| `limit@imaxx.demo` | Registered devices are full: shows the **device limit** screen, which is separate from the screen limit |

## Configuration (all optional)

Copy `.env.example` to `.env`. Next.js reads it for the app; `tsx` scripts read it through `src/server/demo/env.ts`.

| Variable | Effect |
| --- | --- |
| `IMAXX_OPTIONAL_FEATURES` | Comma list from `adTier, gift, watchParty, tipping, ppv, menuI18n`. All off by default |
| `TMDB_READ_ACCESS_TOKEN` | TMDB **API Read Access Token**, server side only, used by `npm run tmdb:import`. Never sent to the browser or logged |
| `IMAXX_SUPPORT_WHATSAPP` | Real support number (digits). Only then does the Help centre show a `wa.me` button |
| `IMAXX_OTP_TTL_SEC`, `IMAXX_TV_CODE_TTL_SEC` | OTP and TV code lifetimes (300 and 120 seconds) |
| `IMAXX_DEMO_DIR`, `IMAXX_DEMO_DB` | Move the local store |

## How it is built

```
src/app/            Next.js App Router pages, plus thin route handlers: /api/demo/[...path], /art/[kind], /demo-assets/[...path]
src/components/     Viewer UI (home, player, title page, checkout, account, TV preview...)
src/lib/client.ts   The one place the UI creates the API client
src/api-client/     Typed feature methods the UI calls (getTitle, startCheckout, startPlayback ...) and the transport
src/contracts/      Types and Zod schemas for the fields the Viewer uses
src/ui/             Shared UI kit (buttons, fields, dialogs, tables, toasts) and the design tokens in styles.css
src/server/demo/    The local demo backend: router, access rules, auth, billing, playback, community, rewards, SQLite store, seed
assets/             Bundled sample clips (360p/480p/720p), a vertical reel and sample subtitles. Original, generated for the demo
```

* UI code calls only the typed methods in `src/api-client`. A thin route handler hands each request to `src/server/demo`.
* The store is a local SQLite file (`.demo/`, git-ignored). No `localStorage` for catalogue, purchases, progress, profiles or tickets.
* **Access rules live in one place** (`src/server/demo/access.ts`, `evaluateAccess`). The title page, player start, heartbeat and TV preview all use it, so a Kids profile cannot reach an adult title by direct link, and an unpublished title or expired rental stops playback at the next heartbeat.
* **Rental rule (demo choice):** the rental clock starts when payment succeeds and lasts the title's `rentHours`.
* **Device limit vs screen limit:** devices are registered sign-ins (limit per plan); screens are concurrent playback sessions (limit per plan, stale after 45 s without a heartbeat).
* Payment confirmation is idempotent: confirming the same checkout twice returns `duplicate: true` and never creates a second transaction or entitlement.

Shared field definitions (titles, episodes, publish state, artwork, viewing access): [docs/data-contract.md](docs/data-contract.md).

## Demo data and the Admin app

* The seed catalogue is **fictional**: titles, people, prices and artwork are made up or generated. Nothing needs an external service.
* This Viewer has its own seed and its own store. The Admin project has a different one. They **do not sync**, even when run side by side on one machine.
* Anything that needs both apps (publish reaching viewers, moderation, support replies...) is listed in [docs/integration-tests.md](docs/integration-tests.md) as future integration testing.
* Stale or missing data? `npm run reset` returns to the seed.

### Optional: real TMDB data

`npm run tmdb:import` fetches about 70 real titles (posters, backdrops, cast photos, ratings, official YouTube trailers) with **your own** token and writes them to this app's local store.
Images load straight from TMDB's image servers; nothing is copied into the project. Trailers play from YouTube. **Play still uses the bundled sample clips**, because TMDB has no film streams.

* Set `TMDB_READ_ACCESS_TOKEN` in `.env` (see `.env.example`), then run the import. `npm run reset` goes back to the fictional seed.
* While the token is set, the About page shows the TMDB logo and the required notice. TMDB data is free for non-commercial use under TMDB's terms. Check them before any commercial launch.
* The imported data lives only in `.demo/`, which is git-ignored. Do not commit TMDB data.

## Connecting a real API

Replace the demo pieces; the UI does not import `src/server/demo`.

| Demo piece | File | Replace with |
| --- | --- | --- |
| Transport | `src/api-client/core.ts` (`baseUrl`, `fetcher`) | Real API base URL and auth |
| Typed methods | `src/api-client/viewer.ts` | Calls to the real IMAXX endpoints |
| OTP, Google, sessions, devices | `src/server/demo/auth.ts` | Real identity provider |
| Checkout, AutoPay, invoices | `src/server/demo/billing.ts` | Payment gateway and mandates |
| Playback sources, heartbeat, downloads | `src/server/demo/playback.ts`, `assets.ts` | Packaged HLS/DASH with DRM and a CDN |
| Support bot, TV pairing, notifications | `community.ts`, `notify.ts` | Support desk, WhatsApp Business API |
| Persistence and seed | `store.ts`, `seed.ts` | Your database |

The `/api/demo/*` route shapes are a **demo contract**, not the IMAXX API.

## Tests

The app must be running (`npm run dev`, or `npm run build && npm run start`). Both suites reset the demo store first.

* `npm run test:api` runs `scripts/e2e.mjs`: kids vs adult and direct links, playback and resume, billing (failure, retry, duplicate confirmation, rental expiry), devices and screens, reviews, reports and tickets, rewards and referrals, TV pairing, live streams, the absence of any admin route.
* `npm run test:ui` runs `scripts/ui-flows.mjs` and `scripts/ui-checkout.mjs` in Chrome via Playwright: the player, TV remote keys, TV pairing across two browsers, checkout and rental-expiry UI.
* `scripts/tour.mjs` and `scripts/shot.mjs` are helpers that visit pages and report overflow and console errors.

## Known limits

* Tested in Chrome only. No Safari, Firefox or real TV remote testing. No screen-reader pass (semantic markup, labels, focus rings and keyboard paths are in place).
* The `/tv` preview is designed for a 10-foot screen. On a 390 px phone it is cramped and scrolls horizontally.
* Not built, because they need native apps, devices or providers: real SMS OTP and Google OAuth, push notifications, offline encrypted downloads, DRM, live ingest, native TV apps.
#   i m a x x - o t t - v i e w  
 