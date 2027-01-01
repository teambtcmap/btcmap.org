# BTC Map Development Guidelines

Guidelines for coding agents working on this codebase (`CLAUDE.md` is a symlink to this file).

## ⚠️ PRE-COMMIT CHECKLIST

**BEFORE EVERY COMMIT, YOU MUST:**

1. **🎨 Format code:** Run `pnpm run format:fix` (REQUIRED - NO EXCEPTIONS)
2. **🔍 Svelte check:** Run `pnpm run check`
3. **🔎 TS type check:** Run `pnpm run typecheck`
4. **🧹 Lint:** Run `pnpm run lint`
5. **🗑️ Unused code:** Run `pnpm run knip` and delete the files, exports and dependencies it lists. Something used in a way knip can't see goes into `knip.jsonc`
6. **🧪 Unit tests:** Run `pnpm run test --run`
7. **📝 Commit format:** Use [Conventional Commits](https://www.conventionalcommits.org/) format with issue number

A husky pre-commit hook (lint-staged) runs `biome check --write --no-errors-on-unmatched` on staged `*.{js,ts,svelte,json,css}` files: formatting, safe lint fixes and import sorting land at commit time either way. Running `pnpm run lint:fix` (the same `biome check --write`) before staging keeps the hook a no-op and the diff predictable; `format:fix` alone covers only formatting. Biome formats only the `<script>` block of a `.svelte` file; template and style whitespace stay yours to keep consistent.

`pnpm run check` runs `svelte-kit sync` before `svelte-check`. If `pnpm run typecheck` reports errors in files you never touched right after adding a route, the generated types are stale: run `pnpm run check` first. The same goes for `pnpm run knip` reporting most of `src` as unused or unresolved: the sync writes `node_modules/$app/tsconfig.json`, which maps `$components` and `$types`, and `.svelte-kit/types`, where `./$types` imports resolve.

## Code Quality Commands

### Linting

```bash
pnpm run lint
```

Run this command to check for Biome lint errors. Always run this before committing changes to ensure code quality.

### Formatting

```bash
pnpm run format:fix
```

Run this command to automatically format code according to project standards. Always run this before committing changes.

### Type Checking

```bash
pnpm run check
```

Run this command to perform comprehensive TypeScript type checking and Svelte validation. Always run this before committing changes.

## Code Style Guidelines

### TypeScript: Prefer `type` over `interface`

- **Prefer `type` for new type definitions** - more flexible, handles unions/primitives/mapped types
- **Use `interface` only when needed** - declaration merging, or when a class must `implements` it
- **Gradually migrate** existing `interface` to `type` when touching those files

```typescript
// Preferred: type
type UserState = {
	name: string;
	isActive: boolean;
};
type ID = string | number;
type Status = 'pending' | 'active' | 'closed';

// Use interface only when necessary (e.g., class implementation)
interface Disposable {
	dispose(): void;
}
class Resource implements Disposable { ... }
```

### TypeScript: Use the real type, don't widen

- **Type a value by where it goes**, not by what happens to compile. A prop or argument that ends up in an API payload takes that field's type from the generated binding or the owning module (`PostPlaceCommentArgs["place_id"]`, `MerchantPageData["id"]`, `CommentSource`), not a hand-written `string | number`
- **Never widen a type to silence an error at a call site.** The error is saying the caller holds the wrong shape: convert there (`String(place.id)`), and keep the receiving type narrow. Widening hides the mismatch until runtime (#1489: a numeric `place_id` the API rejects)
- The same goes for `any`, `unknown` casts and bare `string` where a union or an indexed-access type already exists

```typescript
// ❌ Widened so both callers compile; the number reaches the API
type Props = { elementId: string | number | undefined };

// ✅ The API's own type; the caller with a numeric id converts
type Props = { elementId: PostPlaceCommentArgs["place_id"] | undefined };
<CommentAddButton elementId={String(merchant.id)} />
```

### Imports: Separate Types from Values

- **Never mix type and value imports** in the same statement
- Use `import type { ... }` for types only (removed at compile time)
- Use `import { ... }` for values only (needed at runtime)
- This improves tree-shaking and makes code intent clearer

```typescript
// ❌ Don't mix types and values
import { merchantList, type MerchantListMode } from '#lib/merchantListStore.js';

// ✅ Separate type imports from value imports
import type { MerchantListMode } from '#lib/merchantListStore.js';
import { merchantList } from '#lib/merchantListStore.js';

// ✅ Type-only imports use `import type`
import type { Place, AreaTags } from '#lib/types.js';
```

### Imports: `#lib`, not `$lib`

- SvelteKit 3 removed `$lib`. `src/lib` is reached through the `#lib` subpath import declared in `package.json` `imports`, with an explicit extension: `#lib/utils.js` for `utils.ts` (TypeScript maps `.js` to `.ts`), `#lib/x.svelte` for components. A bare `#lib/utils` doesn't resolve

### Generated API types (`$types/btcmap-api`)

- `src/types/btcmap-api/` is generated from btcmap-api's Rust response structs
  (ts-rs) — never hand-edit it; it is excluded from biome and must stay
  byte-identical to the generator's output
- Refresh with `pnpm types:api` — it fetches the committed `bindings/ts/`
  directory from btcmap-api's master on GitHub (no Rust toolchain or checkout
  needed; btcmap-api CI guarantees that directory matches its code). Commit
  the resulting diff — it documents the API change
- To develop against an unmerged btcmap-api branch:
  `npx degit "teambtcmap/btcmap-api/bindings/ts#<branch>" src/types/btcmap-api`
- Import these types (via the `$types` alias) when typing raw v4 API responses,
  e.g. `import type { SearchResponse } from "$types/btcmap-api/SearchResponse"`
- **Two `Place` types exist during the migration:** `Place` from `#lib/types.js`
  stays the app-facing type used by stores and components; the generated
  `$types/btcmap-api/Place` is the API contract shape for the `fields`-driven
  endpoints (all fields optional). Don't autocomplete the wrong one — if a
  store or component needs `Place`, it's the `#lib/types.js` one

### Tests

- A module with a sibling `*.test.ts` (e.g. `src/lib/session.ts`) gets new cases for every behavior change in the same PR, written before the change so they fail first
- Server routes under `src/routes/api/**` get a `server.test.ts` beside `+server.ts`, modeled on `src/routes/api/search/places/server.test.ts`: stub `request` and `fetch`, assert the status of every error path and the forwarded upstream call on success
- There are no component tests (no testing-library). Keep logic that needs testing in `src/lib` modules and keep components thin

### Comments

- **Avoid JSDoc comments** (`/** */` with `@param`, `@returns`, `@description`, etc.)
- Use inline `//` comments for explaining complex logic
- Keep code self-documenting with clear variable and function names
- TypeScript types serve as documentation - explicit JSDoc is redundant

### Example:

```typescript
// ❌ Don't use JSDoc
/**
 * Updates a single place in the store
 * @param placeId - The ID of the place
 * @returns The updated place or null
 */
export const updatePlace = async (placeId: string): Promise<Place | null> => {

// ✅ Do use inline comments when needed
export const updateSinglePlace = async (placeId: string | number): Promise<Place | null> => {
	// Fetch the updated place from the API
	const response = await axios.get<Place>(...);
```

### Buttons: width follows the role

- The button that completes a form or sheet (submit, pay, confirm) should be `w-full` at every breakpoint: it spans the form, and the form's own width (`max-w-sm` on `/login`, `md:w-[600px]` on `/verify-location`) keeps it in bounds on desktop
- An action inside content (a card, a row, a header) fits its label at every breakpoint: `w-fit`, a `min-w-*` floor if a short label looks lost, and `whitespace-nowrap` for a one- or two-word label (a longer one wraps, so it can't overflow a narrow container). Labels are translated, so a fixed width wraps the longer locales (#1754: German "Trinkgeld" in an 80 px Tip)
- A button drawn as the field it opens (the comment box, `CommentAddButton`) is `w-full` like the field would be; the pill inside it that reads as its action fits its label (`shrink-0 whitespace-nowrap`), as an action inside content does

## Git Commit Guidelines

Follow [Conventional Commits](https://www.conventionalcommits.org/) format for all commits:

```
<type>(<scope>): <description> #<issue-number>

[optional body]

🤖 Generated with [<tool>](<tool-url>)
```

Use the appropriate tool attribution based on which tool generated the commit:
- When using Claude Code: use `Co-Authored-By:` (Claude Code sets this automatically)
- When using opencode: `🤖 Generated with [opencode](https://opencode.ai)`
- When using pi: `🤖 Generated with [pi](https://github.com/mariozechner/pi-coding-agent)`

**Note:** Only Claude Code uses co-author attribution. Other tools use the `🤖 Generated with` line instead.

### Examples:

- `feat(map): add dark mode toggle #276`
- `fix(area-page): resolve TypeScript errors #345`
- `refactor(api): optimize data fetching logic #123`
- `docs(readme): update installation instructions #456`

**Note:** Use `#123` not `(#123)` or `[#123]` for issue references.

### Commit Types:

- `feat`: New feature
- `fix`: Bug fix
- `refactor`: Code refactoring
- `perf`: Performance improvement
- `style`: Code style changes (formatting, etc.)
- `docs`: Documentation changes
- `test`: Test-related changes
- `ci`: CI/CD configuration changes
- `chore`: Maintenance tasks
- `revert`: Undoes an earlier commit; name the reverted SHA in the body (`Reverts abc1234.`)

### Workflow:

1. Make your changes
2. Run `pnpm run format:fix`
3. Run `pnpm run check` to perform Svelte validation
4. Run `pnpm run typecheck` to perform project-wide TS type checking
5. Run `pnpm run lint` and `pnpm run knip` to verify no errors
6. Verify the commit type matches the change (e.g., `ci` for CI changes, `feat` only for new features, not config/tooling)
7. Stage and commit with conventional format
8. Include the issue number (e.g., `#276`). No issue yet? Create one first (CONTRIBUTING.md asks for an issue per feature) with `gh issue create` along the templates in `.github/ISSUE_TEMPLATE/`, then reference it in every commit and in the PR title so a squash-merge keeps it
9. Write the PR body along `.github/pull_request_template.md` and verify every claim in it against the diff before posting: which locales, which entry points, which events fire. Reviewers read the body as the spec
10. **UI changes need before/after screenshots in the PR body — no exceptions.** Any diff that changes what a user sees (markup, styles, copy, icons, layout, empty/error/loading states) gets one matched pair per affected view in the template's `Before | After` table. Rules:
    - Before = `main` (or btcmap.org), after = the branch (or its Netlify deploy preview); same route, viewport, theme, locale and app state, so the only difference is the change. Run the same script/steps twice rather than shooting by hand
    - Mobile (390px wide) and desktop if the change reaches both; light and dark if it touches colors
    - Compare the pair yourself before posting: anything that changed but isn't part of the PR (a vanished scale bar, a shifted button) is a regression to fix, not to ship
    - Upload with `gh pr create|edit --attach './path/x.png#alt'`; the body must reference the exact same path (`![alt](./path/x.png)`), otherwise gh appends the images in a separate block and the table stays broken
    - No visual change (refactor, tests, CI, deps)? Write `N/A, no UI change` under **Screenshots** with a one-line reason. Don't leave the section empty

## i18n / Translations

When editing locale files in `src/lib/i18n/locales/*.json`:

- **Never translate proper names or usernames.** Personal names (e.g. `Nathan Day`), brand names, and online handles (e.g. `secondl1ght`, `karnage`) must be kept verbatim across all locales. Translating them produces incorrect, sometimes nonsensical output (e.g. "Nathan Dag", "tweedelig").
- **Keep keys aligned with `en.json`.** When adding or renaming keys, update every locale file so the key sets match. Missing keys silently fall back to English at runtime. A section already missing keys in some locale is not a licence to leave the new key out too. Before committing, list where each locale diverges from `en.json` in either direction; the keys your PR adds or removes must not show up:
  ```bash
  for f in src/lib/i18n/locales/*.json; do jq -r --arg f "$f" --slurpfile en src/lib/i18n/locales/en.json '([paths(scalars)|join(".")]) as $k | ($en[0]|[paths(scalars)|join(".")]) as $e | (($e - $k)[] | "\($f): missing \(.)"), (($k - $e)[] | "\($f): extra \(.)")' "$f"; done
  ```
- **Use the file's existing HTML-entity style for diacritics** (`&euml;`, `&ouml;`, `&uuml;`, `&eacute;`, `&mdash;`) rather than mixing literal Unicode and entity forms within the same locale.
- **Don't translate honeypot fields.** Anti-spam honeypot inputs (the `name="honey"` fields on add-location, verify-location, communities/add, and VerifyCommunityForm) are rendered with `class="hidden"` and never seen by humans, so translating their `placeholder` provides zero UX value while bloating every locale. Inline the placeholder as a hardcoded English string at the call site instead of referencing an i18n key.

When reading translated strings in a component:

- **Call `$_()` where the text is used**: in the markup, inside a `$derived(...)` or `$effect`, or in the handler that shows it. Never keep `$_` itself in a `$derived` (`let t = $derived($_)`): svelte-i18n's `_` store hands out the same `formatMessage` for every language, and `$derived` compares by reference, so `t` never changes and its texts stay in the old language after a switch that doesn't remount the page (#1699, #1702). `get(_)` subscribes to nothing, so nothing calls it again after a switch: fine in a handler or a toast, never in markup (#1705), and a chart label or a popup built with it stays in the old language until it is built again.
- **Country names in the app language come from `src/lib/countryNames.svelte.ts`**: `createCountryName` for one country, `createSavedAreaNames` for a list. They look the name up again when the language changes; `getCountryName` from `src/lib/countryNames.ts` answers once, so a label built on it alone keeps the old language after a switch (#1725).

## API Base URL

All API fetch calls use `API_BASE` from `src/lib/api-base.ts` instead of hardcoding `https://api.btcmap.org`. The base URL is controlled by the `VITE_API_BASE_URL` environment variable:

- **Production / default (no env var set):** `https://api.btcmap.org`
- **Local API development:** Set `VITE_API_BASE_URL=/btcmap-api-proxy` in `.env` to route requests through the Vite dev proxy to a local `btcmap-api` on `127.0.0.1:8000`

When adding new API calls, always use `${API_BASE}/...` (imported from `#lib/api-base.js`) with the correct version/endpoint (e.g. `/v2/`, `/v3/`, `/v4/`, `/rpc`) — never hardcode `https://api.btcmap.org` directly.

User-facing URLs (Atom feed `href` attributes, OpenGraph image URLs) should remain hardcoded to the production API since they're rendered in HTML and must resolve publicly.

## Accounts & sessions

- `Session` (`src/lib/session.ts`) holds the Bearer token but never a password: the user knows their credentials, and a password in `localStorage` would turn any XSS into credential theft (see the file header). The throwaway accounts that once stored one are retired (#1325); `loadFromStorage` strips their old `password`/`autoGenerated` fields
- Auth calls go straight to the btcmap API from the client with the Bearer token (the API answers CORS preflights; #1348). Don't add server-side proxies or website-side input validation for them — the API owns validation; server routes are reserved for flows that need a server-held secret (`/api/submit-place`, `/api/gitea/*`)
- Calls as the signed-in user go through `authedClient()` (`src/lib/authedApi.ts`): it attaches the Bearer, scrubs credentials and request bodies from errors, retries only GET/DELETE, sends nothing once its session has ended, and `stillCurrent()` guards writes that land after a logout or account switch. A one-call lib function takes `client: AuthedClient = authedClient()` last; a step of a caller-pinned flow (upload + undo, request + session write, the notes store's load) requires the client; a module that follows a session itself (the notes store, the `currentUser` cache) uses `authedClient(token)` and keeps its own guard. `session.logout` is the only hand-built user Bearer

## Nostr

Profile and event data comes from arbitrary public relays — treat all of it as fully untrusted input.

### NIP Reference

Use [https://nostrhub.io/nips](https://nostrhub.io/nips) as the definitive NIP source — it includes core NIPs from the official repo plus community additions.

### Security

**CRITICAL:** Nostr private keys (`nsec`) are stored in plaintext in `localStorage`. Any JavaScript running on the origin can steal them. A single XSS means permanent, unrecoverable key theft across every Nostr client the user uses. **Treat XSS mitigation as the top-priority security concern.**

- **Sanitize event-sourced URLs.** Before binding a relay-provided URL (e.g. a kind:0 `picture`) into `src`/`href`, validate the scheme is `http(s)` — reject `javascript:`, `data:`, and unparseable values (see `safeHttpUrl` in `src/lib/safeUrl.ts` — dependency-free on purpose, usable outside Nostr code too, e.g. the community favicon). Keep `referrerpolicy="no-referrer"` on remote images so the page URL doesn't leak to a hostile host.
- **Never `{@html}` event content.** Bind event-sourced strings as text so Svelte escapes them, or run them through DOMPurify (`src/lib/utils.ts`) first.
- **Sanitize event-sourced strings interpolated into CSS.** A malicious `font-family` or `url()` value can break out of the CSS context and inject rules.
- **CSP is defense-in-depth**, not primary defense. Never relax it with `'unsafe-eval'`, `'unsafe-inline'` on `script-src`, or wildcard sources.
- **Filter by `authors` when trust is implied.** Nostr is permissionless — signatures prove authorship, not trustworthiness. For admin/moderator queries and addressable events (kinds 30000–39999), always constrain by trusted pubkeys. The `d` tag alone is not a trust boundary.
  ```ts
  // ❌ Anyone can publish with any d-tag value
  nostr.query([{ kinds: [30078], "#d": ["app-organizers"], limit: 1 }]);

  // ✅ Only trust admin authors
  nostr.query([{ kinds: [30078], authors: ADMIN_PUBKEYS, "#d": ["app-organizers"], limit: 1 }]);
  ```

### NIP Selection

- **Review existing NIPs first** on [nostrhub.io](https://nostrhub.io/nips). The goal is to find the closest existing solution.
- **Prefer extending existing NIPs** over creating custom kinds, even if it requires minor schema compromises. Custom kinds fragment the ecosystem.
- **When existing NIPs are close but not perfect**, use the existing kind as the base and add domain-specific tags. Document extensions in `NIP.md`.
- **Only generate a new kind** when no existing NIP covers the core functionality, the data structure is fundamentally different, or the use case needs different storage characteristics.
- **Custom kinds MUST include a NIP-31 `alt` tag** with a human-readable description.

### Kind Ranges

- **Regular** (1000 ≤ kind < 10000): stored permanently by relays. Notes, articles, etc.
- **Replaceable** (10000 ≤ kind < 20000): only the latest event per `pubkey+kind` is stored. Profile metadata (kind 0), contact lists (kind 3).
- **Addressable** (30000 ≤ kind < 40000): identified by `pubkey+kind+d-tag`; only the latest per combo is stored. Long-form content, application data.
- Kinds below 1000 are legacy regular; their storage behavior is per-kind (e.g. kind 1 is regular, kind 3 is replaceable).

### Tag Design

- **Kind = schema, tags = semantics.** Don't create new kinds just to represent a different category of the same data.
- **Relays only index single-letter tags.** Use `t` for categories so NIP-12-style filters work at the relay level. Multi-letter tags force inefficient client-side filtering.
- **Filter at the relay.** Pass tag filters in the query rather than fetching everything and filtering in JS. Combine kinds into one filter instead of running parallel queries.

### Content Field

- **Use `content` for** large freeform text or existing industry-standard JSON formats (GeoJSON, etc.). Kind 0 is the exception where structured JSON goes in `content`.
- **Use tags for** queryable metadata — anything you might filter on. If you need to filter by a field, it **must** be a tag (relays don't index content).
- **`content: ""` is idiomatic** for tag-only events.

### NIP-19 Identifiers

- **Decode NIP-19 → hex before querying** (see `toHex` in `src/lib/nostrProfile.ts`); treat an undecodable or unexpected-prefix identifier as a miss, never as raw query input. Filters only accept hex.
- Never treat `nsec1` or unknown prefixes as valid input.

## Project Structure Notes

- `src/lib/sync/places.ts` always runs first and populates the `$places` store with `Place[]` data
- Use `Place` type for v4 API data; the remaining v2 surfaces (area/event/user crawls via `createSyncFactory`) use their own types (`Area`, `Event`, `User`) — there is no `Element` type anymore. Tagging issues come from v4: `/v4/places/{id}/issues` for one place (`PlaceIssue`), `/v4/place-issues` for an area (`PlaceIssueSummary`), both generated types. Area report history is no longer synced/crawled: it comes from `GET /v4/areas/{id}/reports`, typed as the generated `AreaReport` (`$types/btcmap-api/AreaReport`)
- Prefer editing existing files over creating new ones
- Only create documentation files when explicitly requested
- **Key routes (`docs/key-routes.md`)** — the routes shared links land on, cold; the doc lists them and the rules for changing one: keep its content server-rendered, add no API round trip, don't gate first content on the global places sync. The `Cold Start` workflow measures them on every PR that touches `src/`, `static/`, dependencies or the Vite config, against its base, and posts what changed as a PR comment; a slower key route the PR means to ship needs a reason in the body
- **Area pages (`/community/[area]/*`, `/country/[area]/*`)** — sections are literal route directories (`merchants|events|stats|activity|maintain`, the `AREA_SECTIONS`/`AreaSection` union in `src/lib/areaSectionLoad.ts`), not a `[section]` param; the `[...section]` catch-all only 302s unknown sections to `/merchants`. Each section's `+page.server.ts` is a one-liner calling `loadCommunityArea`/`loadCountryArea` from `src/lib/area/routeConfigs.ts` (there is no layout `load` — every section runs the full `loadAreaSection`, keeping tab-switch refetch parity), and each `+page.svelte` is a one-line wrapper around the shared `$components/area/Area*Section.svelte`. The per-type `+layout.svelte` mounts `$components/area/AreaLayout.svelte`, which owns the chrome, the containment sweep, the taggers fetch and the reports state (`areaReports` newest-first + `reportsError`, both fed from the section's SSR `data.reports` — the loader fetches `/v4/areas/{alias}/reports` for the `stats` and `merchants` sections only, and degrades to `[]` + `reportsError` on failure) and shares them through store-valued context (`AREA_SECTION_CONTEXT` / `getAreaSectionContext()` in `src/lib/area/sectionContext.ts`), together with the area `name`: the country layout passes it to `AreaLayout` in the app language (`createCountryName`), community pages leave it to the OSM name. That context is the only sanctioned way for a section component to read the `name`, `filteredPlaces`, `sweepDone`, `areaReports`, `reportsError` or the taggers — don't re-derive them from `page.data`. Page instances are reused across X→Y area navigation, so section-side triggers (e.g. `ensureTaggers()`) belong in a reactive `$effect` over the context stores, never in `onMount`. `data.events` is fetched on every section because the tab badge counts it: only `/events` 502s on an upstream error, the other sections degrade to `[]` so an events hiccup can't take down the area.
- **Svelte 5, mixed-mode → runes** — the app runs Svelte 5 with runes-mode and legacy (Svelte-4 syntax) components side by side; #1208 tracks the conversion. A file that uses any rune (`$props()`, `$state`, `$derived`, `$effect`) is runes-mode, as the compiler decides; without one it is legacy. Write NEW components in runes mode, also when the new file is modeled on a legacy sibling: a copy is still a new file, port it while writing. Runes references to copy from: `src/routes/map/components/MapMenuModal.svelte` (typed `Props` + `$props()`, `$bindable`, `$derived`, `onclick`) and `src/components/form/OpeningHoursEditor.svelte`. A form handler takes the `SubmitEvent` and calls `event.preventDefault()` itself; `on:submit|preventDefault` is legacy syntax. **Boy-scout rule: when a PR makes meaningful changes to a legacy component, convert that file to runes mode in the same PR** — as its own commit, so the conversion diff stays separately reviewable from the feature change. Conversions are whole-file (runes and legacy syntax cannot mix within one file) and include the template idioms: `on:` → event attributes, `<svelte:component>` → dynamic components, slots → snippets where practical. Exceptions — do NOT convert as a drive-by: trivial edits (a one-line fix doesn't obligate converting a large file), and the #1208 hotspots that need deliberate hand-conversion (`CommunityCard`, `MerchantListPanel`, `merchant/[id]/+page.svelte`, `Socials`, `area/MerchantCard`, `routes/map/+page.svelte`, and `area/AreaLayout` — its sweep reset/trigger `$:` pair relies on source-order evaluation, the #1177 lesson; a runes conversion has to re-establish that ordering by hand). Tick converted files/folders off in #1208. Never use the removed imperative component API (`new Component()`/`$destroy`) — use `mount()`/`unmount()` from `svelte`.
- **Forms (TanStack Form)** — forms are built on `@tanstack/svelte-form` with the app's inline-validation semantics; copy `$components/area/VerifyCommunityForm.svelte` or `$components/auth/SignupForm.svelte`. The rules live in a DOM-free `src/lib/*Validation.ts` module (`validateX(input)` returns a rule code per failed field, plus a `FIELD_ORDER` for focus) with its own `*.test.ts`; the template maps codes to i18n messages. Wire them with `ruleValidation({ order, validate, controls })` from `src/lib/ruleValidation.ts`: spread `validation.options` into `createForm`, submit through `validation.submit(form)` (not `form.handleSubmit()`), mark the `<form>` `novalidate`. Render fields with `$components/form/*` (`TextField`, `TextArea`, `FormSelect`, `CaptchaField`) fed `{...inputProps(field)}`; a hand-rolled control reads `fieldError(field)`, styles its border with `fieldBorderClasses` from `src/lib/fieldStyles.ts`, and points `aria-describedby` at the `FieldError` id. UI state that depends on a field's content (e.g. disabling a control) uses the same helper as the rule, so the form can't block what the rule demands.
- **TanStack Table v9** — every table shares the feature set from `src/lib/tableFeatures.ts` (`btcmapTableFeatures`, which registers the typed `'fuzzy'` filterFn). Create tables with `createTable({ features: btcmapTableFeatures, get data() { ... } })` getter options in a runes-mode component; read state via `table.atoms.<slice>.get()`; render header cells with the shared `$components/leaderboard/SortableHeaderCell.svelte` inside `<th aria-sort={resolveAriaSort(header)}>` (don't hand-roll the sort button — that duplication was removed in #1244); render body cells with `<FlexRender cell={cell} />` / `renderComponent()`. No writable-options stores, no `getCoreRowModel()` — those are v8 patterns.
- **Tailwind v4** — uses `@tailwindcss/vite` plugin, not the v3 PostCSS setup; do not use `theme.extend` patterns from v3 docs
- **`$components` path alias** resolves to `src/components/` — use it instead of relative paths or `src/lib/components`. It and `$types` are declared in `sveltekit({ alias })` in `vite.config.ts` (SvelteKit 3 has no `svelte.config.js`; all Kit options live there). Kit 3 deprecates `alias` in favour of subpath imports, so build output warns `config_option_deprecated_alias` until they move to `#components`/`#types`
- **Environment variables** — declared in `src/env.ts` (`defineEnvVars`) and imported from `$app/env/private` / `$app/env/public`; `$env/*` and `$app/environment` are gone. A new variable goes into `src/env.ts` first, with a schema if it may be unset (Kit refuses to start or build on a missing schema-less variable)
- **Offline icon bundle** — `src/lib/icons/generated/iconData.json` (per-prefix IconifyJSON) is generated by `pnpm icons:generate` and rendered at runtime so the map/`<Icon>` don't burst-fetch `api.iconify.design` (which Cloudflare-rate-limits). Never hand-edit it; it's excluded from biome. It's deterministic from the committed pin vocabulary (`scripts/pin-icons.json`) plus the pinned `@iconify-json/*` sets, the app's `<Icon>` usages and the note picker's `NOTE_ICONS` (`src/lib/noteIcons.ts`) — `format-and-lint` CI fails if it's stale. Run `pnpm icons:refresh` (rescans the places API → rewrites the vocabulary) when a new tag/category appears, then `icons:generate`; the live API stays a fallback for anything unbundled
- **Analytics** — every user-facing entry point (link, button, menu row) fires `trackEvent` with an event from the `EventPayloads` map in `src/lib/analytics.ts`; add it there first, in sorted order, with its payload type (`undefined` for none, literal unions for dimensions). Umami keys never get renamed. Funnels pair a `*_click` with a `*_success` event, and a link that appears in several menus fires the same event from each. A call that can fail adds a `*_failure` event fired through `trackFailure(name, data, error)`: it derives `status` from the error (`failureStatus` in `src/lib/apiError.ts`) and stays silent when the session ended before the call was sent (`SessionChangedError`); a request already in flight at logout still reports its failure
