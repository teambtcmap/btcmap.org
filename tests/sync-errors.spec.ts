import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
	recordTexts,
	saveLanguage,
	stubMapData,
	switchLanguage,
	textsSeen
} from './helpers';

// The syncs keep an error as its i18n key, and the page that toasts it
// translates it (#1099). Hermetic: the places come from the stubs and the
// failing request answers 500; the SW block lets page.route see the calls.
const PLACES_FROM_CDN =
	'Orte konnten nicht vom statischen CDN geladen werden, bitte versuche es erneut oder kontaktiere BTC Map.';
const AREAS_FROM_API =
	'Gebiete konnten nicht von der API geladen werden, bitte versuche es erneut oder kontaktiere BTC Map.';
// An error toast is gone after 4 s, so the wait starts at the navigation,
// not at its load event: the map pages load tiles for longer than that.
const TOAST_TIMEOUT = 15000;

const failAreas = (page: Page) =>
	page.route(
		(u) => u.hostname === 'api.btcmap.org' && u.pathname.startsWith('/v2/areas'),
		(route) => route.fulfill({ status: 500 })
	);

const toast = (page: Page, text: string) =>
	expect(page.getByText(text, { exact: true })).toBeVisible({ timeout: TOAST_TIMEOUT });

test.describe('Sync errors in the app language', () => {
	test.use({ serviceWorkers: 'block' });

	test.beforeEach(async ({ page }) => {
		await saveLanguage(page, 'de');
		await stubMapData(page);
	});

	test('a failed places download on the map', async ({ page }) => {
		await page.route('https://cdn.static.btcmap.org/api/v4/places.json', (route) =>
			route.request().method() === 'HEAD' ? route.fallback() : route.fulfill({ status: 500 })
		);
		await page.goto('/map', { waitUntil: 'commit' });

		await toast(page, PLACES_FROM_CDN);
	});

	test('a failed areas load on the communities map', async ({ page }) => {
		await failAreas(page);
		await page.goto('/communities/map', { waitUntil: 'commit' });

		await toast(page, AREAS_FROM_API);
	});

	test('a switch to a loaded language does not toast the error again', async ({ page }) => {
		await failAreas(page);
		await page.goto('/countries/europe', { waitUntil: 'commit' });
		await toast(page, AREAS_FROM_API);

		await recordTexts(page.getByRole('region', { name: /^Notifications/ }));
		await switchLanguage(page, 'de', /English/);
		await expect(page.getByRole('button', { name: 'Language' })).toBeVisible();

		// English is always loaded (the fallback), so the page stays mounted; a
		// second toast would come with the same update as the footer text
		expect((await textsSeen(page)).join('\n')).not.toContain('Could not load areas');
	});
});
