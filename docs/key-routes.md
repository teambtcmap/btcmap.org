# Key routes and their cold start

Most visits to BTC Map don't start on the home page. They start from a link
someone shared, a search result or a social preview, and land on a place, a
community or a country, with nothing cached. That first load is the cold start,
and on these routes it decides whether the visitor stays.

Area pages taught us what happens when nobody watches it: they grew until they
took so long to load and present everything that they became hard to use. This
document names the routes we protect and how, so a design change can't make
them slower without anyone noticing.

## The key routes

| Route | Example | Ready when |
| --- | --- | --- |
| Place page `/merchant/[id]` | `/merchant/11274` (photos), `/merchant/6556` (none) | the place's name is on screen |
| Photo link `/merchant/[id]?photo=[id]` | `/merchant/11274?photo=636` | the shared photo has loaded in the viewer |
| Map drawer link `/map?merchant=[id]` | `/map?merchant=6556#15/53.55573/10.00825` | the drawer shows the place |
| Community page `/community/[area]/merchants` | `/community/bitcoin-bulgaria/merchants` | the latest merchants (or "none yet") are listed |
| Country page `/country/[area]/merchants` | `/country/za/merchants` | the latest merchants (or "none yet") are listed |
| Home `/` | `/` | the heading is on screen |

These are the pages the app's own share links point at: a place, a place's
photo, the map opened on a place, and an area's merchants. A bare
`/community/[area]` or `/country/[area]` link redirects to `/merchants`, one
more round trip on top. Home is here as the front door. The list lives in
`scripts/cold-start/key-routes.mjs`; keep it and this table in step.

## What we measure

`scripts/cold-start/measure.mjs` loads each route in a fresh browser with an
empty cache and no service worker, emulating a mid-range phone: a 390 px wide
screen, slow 4G (150 ms round trip, 1.6 Mbit/s down) and a CPU four times
slower than the machine running it. Those are Lighthouse's mobile numbers,
applied by the browser rather than simulated, so it is close to Lighthouse,
not the same. Each route loads once unmeasured, so the API has resized and
cached its photos for both sides alike, then three times cold; the median
counts.

- **Ready**: when the route shows what the visitor came for, as in the table
  above. This is the number to watch. LCP alone can't tell a skeleton from the
  content behind it.
- **LCP** and **TTFB**: TTFB is when the first byte of the HTML arrived,
  so it includes the throttled round trip, not only the time SSR and its API
  calls take (those run unthrottled).
- **JS** and **all bytes**: what went over the wire, gzip-compressed as
  `vite preview` and Netlify send it, for every request the page made until
  it had both loaded and shown its content ("while loading" in the comment).
- **API calls**: the BTC Map API and CDN requests made in that time.

## Where the time goes on `main` (December 2026)

| Route | Ready | LCP | TTFB | JS (gzip) | All bytes |
| --- | --- | --- | --- | --- | --- |
| Place page | 1.6 s | 6.9 s | 0.8 s | 501 KB | 701 KB |
| Place page, no photos | 1.5 s | 4.9 s | 0.7 s | 501 KB | 733 KB |
| Photo link | 8 to 10 s | 8 to 10 s | 0.7 s | 667 KB | 1.4 MB |
| Map drawer link | 16.3 s | 0.8 s | 0.2 s | 867 KB | 1.7 MB |
| Community page | 17.8 s | 1.9 s | 1.0 s | 820 KB | 2.7 MB |
| Country page | 18.7 s | 2.1 s | 1.3 s | 828 KB | 2.7 MB |
| Home | 3.2 s | 2.6 s | 0.2 s | 277 KB | 1.1 MB |

The place page renders on the server, so its content is on screen as soon as
the HTML arrives. Its photos and the photo link's viewer wait for hydration,
then for the photo list from the API, before the first image is even asked
for, at about 6 s.

Both area pages wait for the whole places dataset
(`cdn.static.btcmap.org/api/v4/places.json`, every place on the map) to
download and parse before they list the area's merchants. On a slow
connection that is most of their 16 to 19 seconds. That download starts on
every page, after it mounts, and competes with the page's own requests: the
map drawer link doesn't wait for it, but asks for its one place only once the
map has started, over a link the download is already filling, which costs it
11 to 16 seconds.

## Rules for changes that touch a key route

- **Render what the visitor came for on the server.** The place page's content
  comes from its `+page.server.ts`; keep it there. Don't move first content
  behind a client-side fetch.
- **Don't gate first content on the global places sync** (`$places`,
  `src/lib/sync/places.ts`). A page that needs a few places asks the API for
  those, as the place page's nearby list does.
- **No new blocking API calls on the cold path.** Add a call to the server
  `load`'s `Promise.all`, not after it, and not as a second round trip. A
  section below the fold can load after the page is ready.
- **Load heavy pieces when they're used.** A photo viewer, a map, a chart or an
  editor the visitor may never open gets a dynamic `import()`, not a static one.
- **Images below the fold get `loading="lazy"`,** and the lead image a width
  and height so the layout doesn't jump.

## The PR comment

`.github/workflows/cold-start.yml` builds the PR and its base, measures both
with the PR's script, and posts one comment on the PR, which each push
updates (`scripts/cold-start/compare.mjs` writes it). The comment opens with
what changed, in words, and names the cause where it can:

> **Place page** `/merchant/11274`: the largest thing on screen appears
> **3.3 s later** (6.9 s → 10.2 s, +48 %).
> Largest element: `img` `api.btcmap.org/v4/places/11274/images/636?h=800`,
> requested at 5.9 s. Before: `img` `api.btcmap.org/v4/places/11274/images/636?h=224`.

(The photo lead in PR 10 of the fork, measured against `main`.)

The full table sits collapsed under it. A route gets a line when:

- **Ready** or **LCP** moved by more than 10 % *and* more than 0.5 s, either
  way. Timings wobble a few hundred ms on shared CI machines. LCP counts
  because a design can keep the content fast and still make the page look
  unfinished for longer, as a lead photo that loads late does.
- **JS** while loading grew or shrank by more than 20 KB (gzip).
- It makes a BTC Map API call while loading that the base didn't.
- It stopped showing its content within two minutes in every load, or shows
  it again. A route that fails on both sides is listed as not measured, not
  blamed on the PR.

A slower key route doesn't fail the check. It's a trade-off for the PR's
author and reviewers to make with the numbers in front of them: say in the PR
why it is worth it, or fix it first. The check fails only when the PR itself
doesn't build or serve, and then the comment says so. A base that won't build
gets the PR's numbers alone. A PR from a fork gets a read-only token, so its
report only lands in the run's summary.

## Running it yourself

```bash
pnpm build && pnpm preview          # serves on http://127.0.0.1:4173
pnpm cold-start --out head.json     # all key routes, three runs each
pnpm cold-start --only "Place page" --runs 1 --out quick.json
pnpm cold-start:compare base.json head.json
```

Measure the base the same way from a checkout of `main` on another port
(`pnpm preview --port 4174`, then `--base-url http://127.0.0.1:4174`).
`CHROMIUM_PATH` points the script at a Chromium other than the one
`pnpm playwright install` fetched.
