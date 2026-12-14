# Integration tests (future work)

Viewer (`view`) and Admin (`admin`) are separate projects with **separate mock databases that do not sync**. Before the split, one end-to-end script
ran both apps against one shared SQLite file. These checks need both apps (or a shared backend / staging API) and therefore live
outside the per-app suites. They were removed from `scripts/e2e.mjs` and `scripts/ui-flows.mjs` in both repos.

Run them once the Viewer and Admin talk to the same backend or an explicitly configured staging API.

| # | Flow | Admin side | Viewer side |
| --- | --- | --- | --- |
| 1 | Publish reaches viewers | Create a title, attach media, publish | The title appears in search and browse, and starts playing; playback resumes from the saved position |
| 2 | Unpublish takes effect | Unpublish with a reason | Viewers watching are stopped at their next heartbeat; the title disappears from lists; direct playback is denied |
| 3 | Home page builder | Edit the hero headline | The Viewer home hero shows the new headline |
| 4 | Moderation | A moderator sees a report raised in the Viewer and decides with a reason | A viewer submits a report on a title |
| 5 | Support | A support agent replies to a ticket | The viewer sees the staff reply on their ticket |
| 6 | Creator live streams | A creator starts and stops a stream | A viewer sees no source while scheduled, a playable source while live, none once ended |
| 7 | Referral rule | Finance changes when a referral qualifies | A referred sign-up qualifies according to the rule |
| 8 | Refunds | Admin refunds a transaction | The viewer's entitlement or subscription is removed |
| 9 | Session separation | Admin routes reject a Viewer session cookie | Viewer routes expose no admin endpoints (covered in the Viewer suite already) |

The per-app suites keep every check that only needs one app.
