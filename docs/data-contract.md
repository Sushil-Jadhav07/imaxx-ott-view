# Shared data fields

The Viewer talks to its data layer only through the typed adapter in `src/api-client` and the types in `src/contracts`.
Both projects carry an identical copy of the fields below so the two apps agree on them. **These are local demo contracts, not the IMAXX API.**
Replace them with the agreed IMAXX API schema when it exists, and keep the two copies in step until then.

The route shapes under `/api/demo/*` (for example `GET /api/demo/titles`, `POST /api/demo/titles/:id/publish`) are the demo contract too. They are served by
`src/server/demo/*-routes.ts` and called only from `src/api-client/viewer.ts`. To connect a real API, re-implement `createViewerApi` (or pass a `baseUrl`
and `fetcher`) and delete `src/server/demo`. The UI components do not import the demo server code.

## Title

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Slug-like id, stable across publish and unpublish |
| `type` | `"movie" \| "series"` | |
| `name`, `tagline`, `synopsis` | string | |
| `year`, `runtimeMin` | number | |
| `ageRating` | `0 \| 7 \| 13 \| 16 \| 18` | `0` shows as "U". Kids profiles only see `kids: true` titles within their age limit |
| `genres`, `language`, `audioLanguages`, `subtitleLanguages` | string / string[] | |
| `cast` | `{ name, role, photo? }[]` | `photo` is an absolute image URL |
| `kids` | boolean | |
| `access` | `"free" \| "subscription" \| "rent_buy"` | Drives the viewing access rules below |
| `rentPrice`, `buyPrice`, `rentHours` | number | INR; `rentHours` is the rental window, counted from payment success |
| `downloadable` | boolean | |
| `mediaId`, `trailerMediaId` | string? | Ids into the media library. `trailerYoutubeKey` is an alternative trailer played from YouTube |
| `introStartSec`, `introEndSec` | number? | Skip-intro window |
| `comingSoon`, `releaseDate` | boolean, ISO date? | Coming-soon titles list but do not play |
| `top10Rank`, `featured`, `popularity` | number? / boolean? / number | Merchandising |

## Publish state

`status`: `draft → submitted → published`, plus `scheduled` (with `publishAt`), `unpublished` and `rejected`.

* Only `published` titles are listed, searchable or playable. Scheduled titles flip to `published` when `publishAt` passes.
* Publishing is validated by the Admin app before a title can go live: a synopsis; a valid, fully processed main video (or published episodes with video for a series); no unapproved subtitle drafts; a rent or buy price for `rent_buy`; and a release date for Coming soon titles.
* Staff with the Creator role can only submit for review; a content manager publishes.
* Unpublishing needs a reason. A viewer who is already watching is stopped at the next heartbeat.

## Episode

`{ id, titleId, season, number, name, synopsis, durationMin, mediaId?, introStartSec?, introEndSec?, status: "draft" | "published" }`

## Artwork

`poster` and `backdrop` are URLs. Demo seed titles use generated SVG art from `/art/:kind?t=…&h=…&s=…` (kinds: poster, backdrop, hero, tile, avatar).
Admin uploads and TMDB imports use image URLs instead. `artHue` and `artStyle` only drive the generated art.

## Viewing access

`evaluateAccess` (`src/server/demo/access.ts`) returns an `AccessDecision`:
`{ allowed, action, reason?, code?, entitlement?, needsPin?, rentCountdownMs? }` where `action` is one of
`play, resume, subscribe, rent, buy, login, pin, blocked, unavailable, limit`.

Rules the demo applies, in order: published and released; signed in; profile age limit and blocked titles; PIN for locked profiles; device limit (distinct from the
screen limit); daily watch limit; then the entitlement: `free`, an active subscription whose plan allows the quality, an unexpired rental, or a purchase.
Playback returns `PlaybackSource` (renditions, audio tracks, subtitles, resume position, intro window, next episode).

## Not in scope here

Real payments, sign-in providers, messaging and streaming are simulated. See the README for the list.
