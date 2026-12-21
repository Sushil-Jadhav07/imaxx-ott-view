# IMAXX TV Viewer

The viewer-facing web app for IMAXX TV, an OTT platform: browse and search, title pages, an HTML5 player, profiles and Kids mode, plans, rent and buy, account,
rewards, help centre, live, reels and a TV preview (`/tv`, `/activate`). Built with Next.js, React and TypeScript.

The catalogue is fictional and comes from a bundled seed stored in a local SQLite file. Payments, OTP delivery, streaming protection and casting hardware are simulated.
With one flag, sign-in, accounts, the catalogue and search come from the real IMAXX API instead (see [Real API](#real-api)).

## Run

Requires Node 22.13 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` then `npm run start` | Production build and server on port 3000 |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |
| `npm run seed` | Create and seed the demo store if it is empty |
| `npm run reset` | Wipe and reseed the demo store |

Demo accounts (password `demo1234`): `family@imaxx.demo`, `basic@imaxx.demo`, `new@imaxx.demo`, `limit@imaxx.demo`.

## Environment variables

All are optional. Copy `.env.example` to `.env` for local use. Never commit `.env`.

| Variable | Effect |
| --- | --- |
| `IMAXX_OPTIONAL_FEATURES` | Comma list of `adTier, gift, watchParty, tipping, ppv, menuI18n`. All off by default |
| `IMAXX_SUPPORT_WHATSAPP` | Support number, digits with country code. Empty shows no WhatsApp link |
| `IMAXX_OTP_TTL_SEC`, `IMAXX_TV_CODE_TTL_SEC` | Demo OTP and TV code lifetimes, default 300 and 120 seconds |
| `IMAXX_DEMO_DIR`, `IMAXX_DEMO_DB` | Location of the demo store, default `.demo/imaxx-demo.db` |
| `NEXT_PUBLIC_REAL_AUTH` | `true` uses the real IMAXX API for accounts, catalogue and search. Any other value keeps the whole app on the demo |
| `NEXT_PUBLIC_API_BASE_URL` | Base URL of the IMAXX API, used when the flag is on |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | OAuth web client id for Google sign-in. Empty hides the button |

`NEXT_PUBLIC_*` values are built into the app: restart `npm run dev` or rebuild after changing them.

## Real API

With `NEXT_PUBLIC_REAL_AUTH=true`:

* **Real API:** email-code, password and Google sign-in, sign-up, email verification, password and account recovery, account settings, account deletion, devices, profiles, parental PIN and TV sign-in.
* **Catalogue:** Home, Movies, Series, browse, search, title pages, episodes and trailers. All of it works signed out; with a profile picked, its age limit applies.
* **Shown as coming soon:** watching and live, reels, My List, history, downloads, reviews, plans, billing, rewards, help articles and chat, and notifications.

The API has to allow the web address the app runs on (CORS). `http://localhost:3000` is allowed.

## Deploy on Vercel

1. Import the repository in Vercel. The Next.js preset and default build settings work.
2. Add the environment variables you need under **Settings → Environment Variables**, then deploy.
3. Set `IMAXX_DEMO_DIR=/tmp/imaxx-demo`. Only `/tmp` is writable on Vercel, so the demo store cannot be created without it.
4. With the flag on, ask the backend team to allow the deployed domain (CORS), and add the domain to the Google OAuth client's authorised JavaScript origins.

The demo store on Vercel is temporary and separate for each server instance: demo accounts, purchases and progress can reset at any time.
