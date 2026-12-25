import { readFileSync } from 'node:fs';

import type { Locator, Page, Route } from '@playwright/test';
import { expect } from '@playwright/test';

import type en from '#lib/i18n/locales/en.json';
import type { Session } from '#lib/session.js';

export const MARKER_LOAD_TIMEOUT = 60000;

// Answers a stubbed request with JSON, 200 unless another status is given
export const fulfillJson = (route: Route, body: unknown, status = 200) =>
	route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

// A toast with this text. An error toast is gone after 4 s: go to the page
// with waitUntil: 'commit', as the map pages fire their load event later.
export const expectToast = (page: Page, text: string) =>
	expect(page.getByText(text, { exact: true })).toBeVisible({ timeout: 15000 });

// The search proxy returns { places, total, hasMore } — `total` is the server's
// full match count, which can exceed the rows it returned.
export const searchBody = (places: unknown[] = [], total = places.length) => ({
	places,
	total,
	hasMore: total > places.length
});

// Deterministic bulk-feed fixture for hermetic map specs (#1185). Fields are
// exactly what the pipeline reads: places.ts wants a non-empty array;
// buildFeatureCollectionFor reads id/lat/lon/icon/comments/boosted_until/
// name; the nearby-list local path reads deleted_at plus lat/lon against the
// buffered viewport. Coordinates sit inside the specs' shared
// #17/42.2762511/42.7024218 viewport so nearby counts are deterministic too.
// verified_at is deliberately absent — matching the real CDN feed.
export const STUB_PLACES = [
	{ id: 1, lat: 42.2762, lon: 42.7024, icon: 'restaurant', name: 'Stub Cafe' },
	{ id: 2, lat: 42.277, lon: 42.703, icon: 'question_mark', name: 'Stub Shop' },
	{
		id: 3,
		lat: 42.2755,
		lon: 42.7018,
		icon: 'cafe',
		name: 'Stub Bar',
		boosted_until: '2099-01-01T00:00:00Z'
	}
];

// Stub every btcmap data request the /map page makes at boot so a spec runs
// hermetically: the CDN bulk feed (GET + the HEAD staleness probe) serves the
// fixture, and every api.btcmap.org /v4/places* call (update check, radius
// search, count, enrichment, verified dates) serves []. A catch-all for both
// data hosts is registered FIRST so the specific routes win (Playwright
// matches routes in reverse registration order) and any request this
// inventory missed gets a stubbed [] instead of a live hit.
//
// IMPORTANT for callers: the prod build registers a service worker whose
// fetch handler does NOT bypass cdn.static.btcmap.org, and page.route cannot
// see SW-mediated fetches — specs using this helper MUST also set
// `test.use({ serviceWorkers: 'block' })`.
export async function stubMapData(page: Page, places: unknown[] = STUB_PLACES) {
	await page.route(
		(u) =>
			(u.hostname === 'api.btcmap.org' || u.hostname === 'cdn.static.btcmap.org') &&
			(u.pathname.startsWith('/v4/') || u.pathname.startsWith('/api/v4/')),
		(route) => fulfillJson(route, [])
	);
	await page.route('https://cdn.static.btcmap.org/api/v4/places.json', async (route) => {
		if (route.request().method() === 'HEAD') {
			// A current Last-Modified keeps the staleness check happy so the
			// update-check cursor stays deterministic.
			await route.fulfill({
				status: 200,
				headers: { 'last-modified': new Date().toUTCString() }
			});
			return;
		}
		await fulfillJson(route, places);
	});
	await page.route(
		(u) => u.hostname === 'api.btcmap.org' && u.pathname.startsWith('/v4/places'),
		(route) => fulfillJson(route, [])
	);
}

// A country, a community and an area with no type, as GET /v4/areas/saved
// lists them: the name of a country is the one from OSM
const SAVED_AREAS = [
	{ id: 1, name: 'Germany', type: 'country', url_alias: 'de' },
	{ id: 2, name: 'Bitcoin Bulgaria', type: 'community', url_alias: 'bitcoin-bulgaria' },
	{ id: 3, name: 'Spain', type: '', url_alias: 'es' }
];

// Signed in with the three areas saved, and the places given. Registered
// after stubMapData, whose catch-all also answers /v4/: Playwright tries the
// last route first.
export async function signedInWithSaved(
	page: Page,
	savedPlaces: Session['savedPlaces'] = []
) {
	await page.addInitScript((places) => {
		localStorage.setItem(
			'btcmap_session',
			JSON.stringify({
				username: 'satoshi',
				token: 'test-token',
				savedPlaces: places,
				savedAreas: [1, 2, 3],
				npub: null
			})
		);
	}, savedPlaces);
	await stubMapData(page);
	await page.route('**/v4/**', (route) =>
		fulfillJson(route, route.request().url().includes('/v4/areas/saved') ? SAVED_AREAS : [])
	);
}

// Wait for places API response and markers to render on the map.
// MapLibre draws pins on a WebGL canvas (no DOM markers like Leaflet had),
// so DOM-count probes won't work. Use querySourceFeatures on the
// "places" source to detect that real features have flowed in.
// skipApiWait: stubbed specs answer instantly, so the response can land
// before this helper starts listening — the try/catch below would then eat a
// silent 30s. The __mapPlacesCount poll is the real gate either way.
export async function waitForMarkersToLoad(
	page: Page,
	opts: { skipApiWait?: boolean } = {}
) {
	if (!opts.skipApiWait) {
		// First wait for the places API to respond
		try {
			await page.waitForResponse(
				(response) => response.url().includes('api.btcmap.org/v4/places') && response.ok(),
				{ timeout: 30000 }
			);
		} catch {
			// API may have already responded before we started waiting
			// Continue and check if markers exist
		}
	}

	// MapLibre canvas must be present before features can be queried.
	await page.waitForSelector('.maplibregl-canvas', { state: 'visible' });

	// Poll a global hook /map exposes — `window.__mapPlacesCount` is set
	// (with the rendered feature count) inside syncPlacesToSource each
	// time the source is refreshed. The hook is a no-op in prod; tests
	// pin against it. waitForFunction's SECOND parameter is the page-
	// function arg — the options object goes third, or the timeout
	// silently falls back to actionTimeout (5s locally).
	await page.waitForFunction(
		() =>
			(window as unknown as { __mapPlacesCount?: number }).__mapPlacesCount !==
			undefined &&
			(window as unknown as { __mapPlacesCount: number }).__mapPlacesCount > 0,
		undefined,
		{ timeout: MARKER_LOAD_TIMEOUT }
	);
}

// Stub the Nominatim reverse lookup the add-location form fires on arrival
// (#1315). The default fixture composes to "Freiheitsstraße 21, 10115
// Berlin"; pass null to answer with Nominatim's unresolvable-point payload
// so a spec exercises the optional-field fallback. Register BEFORE goto —
// the lookup fires from onMount.
export async function stubReverseGeocode(
	page: Page,
	result: Record<string, unknown> | null = {
		address: {
			house_number: '21',
			road: 'Freiheitsstraße',
			city: 'Berlin',
			postcode: '10115'
		}
	}
) {
	await page.route(
		(u) => u.hostname === 'nominatim.openstreetmap.org',
		(route) => fulfillJson(route, result ?? { error: 'Unable to geocode' })
	);
}

// Inline form validation (#1404, #1406). The theme's `error` colour
// (#DF3C3C, tailwind.config.js), for border and focus-outline checks.
export const ERROR_RED = 'rgb(223, 60, 60)';

type FocusProbe = { __descAtFocus?: string };

// Screen readers read a field's description as focus lands, not later
// changes — so record it from the focus event itself, then read it back
// with descriptionAtFocus.
export async function recordDescriptionAtFocus(field: Locator) {
	await field.evaluate((el) => {
		el.addEventListener(
			'focus',
			() => {
				(window as unknown as FocusProbe).__descAtFocus = (
					el.getAttribute('aria-describedby') ?? ''
				)
					.split(/\s+/)
					.filter(Boolean)
					.map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
					.join(' ');
			},
			{ once: true }
		);
	});
}

export async function descriptionAtFocus(page: Page) {
	return page.evaluate(() => (window as unknown as FocusProbe).__descAtFocus);
}

// A form's captcha, answering with a fixed secret.
export async function stubCaptcha(page: Page, secret = 'test-captcha-secret') {
	await page.route('**/captcha', async (route) => {
		await fulfillJson(route, {
			captcha: '<svg xmlns="http://www.w3.org/2000/svg" width="275" height="100"></svg>',
			captchaSecret: secret
		});
	});
}

// Setup console error collection for a test. Call this in beforeEach hook.
export function setupConsoleErrorCollection(page: Page) {
	const errors: string[] = [];
	page.on('console', (msg) => {
		if (msg.type() === 'error') {
			errors.push(msg.text());
		}
	});
	page.on('pageerror', (error) => {
		errors.push(error.message);
	});
	// Store errors on page object for access in afterEach
	(page as unknown as { _consoleErrors: string[] })._consoleErrors = errors;
}

// Check for critical console errors and fail if found. Call this in afterEach hook.
export function checkForConsoleErrors(page: Page) {
	const errors = (page as unknown as { _consoleErrors: string[] })._consoleErrors || [];
	// Filter out non-critical errors (resource loading failures, minified JS noise, WebGL initialization)
	const criticalErrors = errors.filter((error) => {
		// Skip single-character errors (minified JS noise)
		if (error.length <= 2) return false;
		if (error.includes('Failed to load resource')) return false;
		if (error.includes('net::ERR_')) return false;
		// Skip WebGL initialization errors (expected in headless browser).
		// When WebGL2 context creation fails, maplibre-gl v6 fires an
		// ErrorEvent carrying a GPUInitializationError whose message starts
		// "WebGL2 is required to display this map"; unhandled, it reaches
		// the console via a single console.error. The v5-era strings
		// ("Failed to initialize WebGL" etc.) no longer exist in v6.
		if (error.includes('WebGL2 is required')) return false;
		// Skip MapLibre/Leaflet errors related to missing WebGL
		if (error.includes("Cannot read properties of undefined (reading 'remove')")) return false;
		return true;
	});
	if (criticalErrors.length > 0) {
		throw new Error(`Console errors detected:\n${criticalErrors.join('\n')}`);
	}
}

/**
 * Mock the boost invoice API to prevent real invoice creation in production.
 * Returns static mock data that matches the production API response structure.
 * This should be called at the beginning of any test that triggers invoice generation.
 */
export async function mockBoostInvoiceAPI(page: Page) {
	await page.route('**/v4/place-boosts', async (route) => {
		const request = route.request();
		const postData = request.postDataJSON();

		// Validate request - return error for missing parameters
		if (!postData.place_id || !postData.days) {
			await fulfillJson(route, { message: 'Missing required parameters: place_id, days' }, 400);
			return;
		}

		// Validate request - return error for invalid days
		if (postData.days <= 0) {
			await fulfillJson(
				route,
				{ message: 'Invalid days parameter: must be a positive integer (30, 90, or 365)' },
				400
			);
			return;
		}

		// Return mock successful response with static invoice data
		await fulfillJson(route, {
			invoice: 'lnbc50000n1pj9x7xzpp5mock1nv01c3t3stm0ck3xam3pl3test1nv01c3x',
			invoice_id: '12345678-1234-1234-1234-123456789abc'
		});
	});
}

// The texts of a locale file. Typed as en.json: read only keys that every
// locale file has.
export const locale = (language: string): typeof en =>
	JSON.parse(
		readFileSync(new URL(`../src/lib/i18n/locales/${language}.json`, import.meta.url), 'utf8')
	);

// The language as a returning visitor has it saved, so the page renders in
// it from the start
export const saveLanguage = (page: Page, language: string) =>
	page.addInitScript((code) => localStorage.setItem('language', code), language);

// Switches the open page from one language to another with the language
// picker. A language the page has not loaded yet remounts the page if its
// texts take longer than svelte-i18n's loadingDelay (200 ms).
export async function switchLanguage(page: Page, from: string, to: RegExp) {
	await page.getByRole('button', { name: locale(from).footer.language }).click();
	await page.getByRole('dialog').getByRole('button', { name: to }).click();
}

// Switches the open page from another language to English. English is loaded
// already, as the fallback, so the switch does not remount the page. The
// section is marked before it: check with expectNotRemounted, after the new
// texts are in, that it is still the same one.
export async function switchToEnglish(page: Page, from: string, section: Locator) {
	await section.evaluate((element) => element.setAttribute('data-test-mark', 'before-switch'));
	await switchLanguage(page, from, /^English/);
}

export async function expectNotRemounted(section: Locator) {
	await expect(section).toHaveAttribute('data-test-mark', 'before-switch');
}

// Records every text the elements show from now on (a MutationObserver, read
// back with textsSeen) and marks them, so expectNotRemounted can tell they are
// still the same elements
export async function recordTexts(elements: Locator) {
	await elements.evaluateAll((list) => {
		const seen: string[] = [];
		(window as Window & { textsSeen?: string[] }).textsSeen = seen;
		for (const element of list) {
			new MutationObserver(() => seen.push(element.textContent?.trim() ?? '')).observe(element, {
				childList: true,
				characterData: true,
				subtree: true
			});
			element.setAttribute('data-test-mark', 'before-switch');
		}
	});
}

// The texts the elements of recordTexts showed, in order
export const textsSeen = async (page: Page) =>
	(await page.evaluate(() => (window as Window & { textsSeen?: string[] }).textsSeen)) ?? [];

// The grade table an info button opens (#1705): the column headers, and each
// grade as stars with a label, in the language given. Moves the mouse away
// after, so the table closes.
export async function expectGradeTable(page: Page, button: Locator, language: string) {
	const texts = locale(language);
	await button.hover();
	const table = page.getByRole('tooltip').getByRole('table');
	await expect(table.getByRole('columnheader')).toHaveText([
		texts.gradeTable.upToDate,
		texts.areaLeaderboard.grade
	]);
	const stars = table.getByRole('img');
	await expect(stars).toHaveText(['★★★★★', '★★★★☆', '★★★☆☆', '★★☆☆☆', '★☆☆☆☆']);
	for (const [i, grade] of ['5', '4', '3', '2', '1'].entries()) {
		await expect(stars.nth(i)).toHaveAccessibleName(
			texts.gradeDisplay.ariaLabel.replace('{grade}', grade)
		);
	}
	await page.mouse.move(0, 0);
	await expect(page.getByRole('tooltip')).toHaveCount(0);
}
