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
| Map drawer link `/map?merchant=[id]` | `/map?merchant=6556#15/53.55573/10.00825` | the drawer shows the place |
| Community page `/community/[area]/merchants` | `/community/bitcoin-bulgaria/merchants` | the latest merchants (or "none yet") are listed |
| Country page `/country/[area]/merchants` | `/country/za/merchants` | the latest merchants (or "none yet") are listed |
| Home `/` | `/` | the heading is on screen |

These are the pages the app's own share links point at: a place, the map
opened on a place, and an area's merchants. The list lives
in `scripts/cold-start/key-routes.mjs`; keep it and this table in step.

## What we measure

`scripts/cold-start/measure.mjs` loads each route in a fresh browser with an
empty cache and no service worker, emulating a mid-range phone: a 390 px wide
screen, slow 4G (150 ms round trip, 1.6 Mbit/s down) and a CPU four times
slower than the machine running it, as Lighthouse's mobile preset does. Each
route loads three times and the median counts.

- **Ready**: when the route shows what the visitor came for, as in the table
  above. This is the number to watch. LCP alone can't tell a skeleton from the
  content behind it.
- **LCP** and **server time (TTFB)**: TTFB is unthrottled, so it is the real
  time SSR and its API calls take.
- **JS** and **all bytes**: everything the page asked for until it had loaded
  and was ready. Bytes are uncompressed (`vite preview` doesn't compress);
  Netlify sends about a third of that.
- **API calls**: the BTC Map API and CDN requests made before ready.

## Where the time goes on `main` (December 2026)

| Route | Ready | LCP | Server | JS | All bytes |
| --- | --- | --- | --- | --- | --- |
| Place page | 1.6 s | 4.9 s | 0.8 s | 501 KB | 701 KB |
| Place page, no photos | 1.5 s | 4.9 s | 0.7 s | 501 KB | 733 KB |
| Map drawer link | 16.3 s | 0.8 s | 0.2 s | 867 KB | 1.7 MB |
| Community page | 17.8 s | 1.9 s | 1.0 s | 820 KB | 2.7 MB |
| Country page | 18.7 s | 2.1 s | 1.3 s | 828 KB | 2.7 MB |
| Home | 3.2 s | 2.6 s | 0.2 s | 277 KB | 1.1 MB |

The place page renders on the server, so its content is on screen as soon as
the HTML arrives. The map drawer link and both area pages wait for the whole
places dataset (`cdn.static.btcmap.org/api/v4/places.json`, every place on the
map) to download and parse before they show the one place or the area's
merchants. On a slow connection that is most of their 16 to 19 seconds. That
download also starts on every other page, after it mounts, and competes with
the page's own images and scripts.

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

## The CI check

`.github/workflows/cold-start.yml` builds the PR and its base, measures both
with the PR's script and posts the comparison in the run's summary. It fails
when a key route breaks a budget (`BUDGETS` in `scripts/cold-start/compare.mjs`):

- **Ready** or **LCP** got more than 25 % *and* more than 1 s slower. Over
  10 % and 300 ms only warns: timings wobble a little on shared CI machines.
  LCP counts because a design can keep the content fast and still make the
  page look unfinished for longer, as a lead photo that loads late does.
- **JS** before ready grew by more than 20 KB (uncompressed).
- A route **never got ready** within two minutes.

A new BTC Map API call on the cold path shows as a warning.

When a PR means to ship a slower or heavier key route, say why in the PR and
add the `cold-start: accepted` label; the check then passes and the table still
shows the cost.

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
