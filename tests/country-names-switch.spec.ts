import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { ApiLeaderboardArea, Area } from '#lib/types.js';
import { expectNotRemounted, locale, saveLanguage, stubMapData, switchLanguage } from './helpers';

declare global {
	interface Window {
		countryNamesSeen?: string[];
	}
}

// Germany and Austria as the leaderboard and the areas sync list them: the
// names are the OSM ones
const TOP: ApiLeaderboardArea[] = [
	{
		id: 1,
		alias: 'de',
		name: 'Germany',
		icon: '/images/bitcoin.svg',
		places_total: 900,
		places_verified_1y: 450,
		grade: 4
	},
	{
		id: 2,
		alias: 'at',
		name: 'Austria',
		icon: '/images/bitcoin.svg',
		places_total: 300,
		places_verified_1y: 150,
		grade: 3
	}
];

const country = (id: string, name: string): Area => ({
	id,
	tags: {
		type: 'country',
		name,
		continent: 'Europe',
		url_alias: id,
		geo_json: {
			type: 'Polygon',
			coordinates: [
				[
					[0, 0],
					[1, 0],
					[1, 1],
					[0, 0]
				]
			]
		},
		'icon:square': ''
	},
	created_at: '2026-01-01T00:00:00.000Z',
	updated_at: '2026-01-01T00:00:00.000Z',
	deleted_at: ''
});
const AREAS = [country('de', 'Germany'), country('at', 'Austria')];

// Registered after stubMapData, whose catch-all also answers /v4/:
// Playwright tries the last route first
async function stubCountries(page: Page) {
	await stubMapData(page);
	await page.route('https://api.btcmap.org/v4/countries/top', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TOP) })
	);
	await page.route('https://api.btcmap.org/v2/areas?*', (route) =>
		route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify(route.request().url().includes('updated_since=2022-01-01') ? AREAS : [])
		})
	);
}

// Holds back the French country names (the i18n-iso-countries file, its own
// small chunk) until the test lets them through. The app texts are not held.
async function holdFrenchCountryNames(page: Page) {
	let release = () => {};
	const released = new Promise<void>((resolve) => {
		release = resolve;
	});
	await page.route('**/_app/immutable/chunks/*.js', async (route) => {
		const response = await route.fetch();
		const body = await response.text();
		if (body.length < 20000 && body.includes('Afghanistan') && body.includes('Allemagne')) {
			await released;
		}
		await route.fulfill({ response, body });
	});
	return release;
}

// Switches the page to French while the French country names are held back,
// with the French texts loaded already: de -> fr -> de first, so the switch
// that counts does not remount the page, whatever the time the texts take.
// Records every text the name shows from then on.
async function switchToFrenchWithNamesHeldBack(page: Page, name: Locator) {
	await switchLanguage(page, 'de', /^Français/);
	await expect(page.getByRole('button', { name: locale('fr').footer.language })).toBeVisible({
		timeout: 30000
	});
	await switchLanguage(page, 'fr', /^Deutsch/);
	await expect(name).toHaveText('Deutschland', { timeout: 30000 });

	await name.evaluate((element) => {
		const seen: string[] = [];
		window.countryNamesSeen = seen;
		new MutationObserver(() => seen.push(element.textContent?.trim() ?? '')).observe(element, {
			childList: true,
			characterData: true,
			subtree: true
		});
		element.setAttribute('data-test-mark', 'before-switch');
	});
	await switchLanguage(page, 'de', /^Français/);
	await expect(page.getByRole('button', { name: locale('fr').footer.language })).toBeVisible();
}

const englishSeen = async (page: Page) =>
	((await page.evaluate(() => window.countryNamesSeen)) ?? []).filter((text) =>
		text.includes('Germany')
	);

// On a switch to a language whose country names are still on their way, a
// country keeps its old name until the new one is in, as on its own page:
// it does not show the English OSM name in between (#1725)
test.describe('Country names on a language switch', () => {
	// The prod build's service worker hides the data requests from page.route
	test.use({ serviceWorkers: 'block' });

	const pages = [
		{
			what: 'the leaderboard table',
			url: '/countries/leaderboard',
			width: 1280,
			name: (page: Page) => page.getByRole('table').locator('a[href="/country/de"]')
		},
		{
			what: 'the leaderboard cards on a phone',
			url: '/countries/leaderboard',
			width: 390,
			name: (page: Page) => page.locator('a[href="/country/de"]:visible')
		},
		{
			what: 'the countries directory',
			url: '/countries/europe',
			width: 1280,
			name: (page: Page) => page.locator('a[href="/country/de"] [data-testid="country-name"]')
		}
	];

	for (const { what, url, width, name: nameOf } of pages) {
		test(`${what}: the old name stays until the new one is in`, async ({ page }) => {
			await page.setViewportSize({ width, height: 900 });
			await stubCountries(page);
			const release = await holdFrenchCountryNames(page);
			await saveLanguage(page, 'de');
			await page.goto(url);

			const name = nameOf(page);
			await expect(name).toHaveText('Deutschland', { timeout: 30000 });

			await switchToFrenchWithNamesHeldBack(page, name);
			await expect(name).toHaveText('Deutschland');

			release();
			await expect(name).toHaveText('Allemagne', { timeout: 10000 });
			await expectNotRemounted(name);
			expect(await englishSeen(page)).toEqual([]);
		});
	}
});
