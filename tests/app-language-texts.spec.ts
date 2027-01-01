import type { Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { ApiLeaderboardArea, Area } from '#lib/types.js';
import {
	expectToast,
	fulfillJson,
	saveLanguage,
	stubMapData,
	waitForMarkersToLoad
} from './helpers';

// The last English texts of #1099, with German saved as the app language.
// Hermetic but for the area page, which loads its area on the server, as in
// country-area.spec.ts; the SW block lets page.route see the calls.

// The specs' map viewport (#17/42.2762511/42.7024218) sits in this square
const AROUND_THE_PIN = [
	[
		[42.6, 42.2],
		[42.8, 42.2],
		[42.8, 42.4],
		[42.6, 42.4],
		[42.6, 42.2]
	]
];

// Five communities at the pin: the mobile rail shows four and links to the
// community map with "+1"
const COMMUNITIES: Area[] = Array.from({ length: 5 }, (_, i) => ({
	id: `community-${i + 1}`,
	tags: {
		type: 'community',
		name: `Community ${i + 1}`,
		continent: 'Asia',
		url_alias: `community-${i + 1}`,
		geo_json: { type: 'Polygon', coordinates: AROUND_THE_PIN },
		'icon:square': ''
	},
	created_at: '2026-01-01T00:00:00.000Z',
	updated_at: '2026-01-01T00:00:00.000Z',
	deleted_at: ''
}));

const row = (alias: string, name: string): ApiLeaderboardArea => ({
	id: 1,
	alias,
	name,
	icon: '/images/bitcoin.svg',
	places_total: 900,
	places_verified_1y: 450,
	grade: 4
});

const LEADERBOARDS = [
	{ route: '/countries/leaderboard', api: 'countries', row: row('de', 'Germany'), name: 'Deutschland' },
	{
		route: '/communities/leaderboard',
		api: 'communities',
		row: row('bitcoin-berlin', 'Bitcoin Berlin'),
		name: 'Bitcoin Berlin'
	}
];

const stubLeaderboard = (page: Page, api: string, answer: (route: Route) => Promise<void>) =>
	page.route(`https://api.btcmap.org/v4/${api}/top`, answer);

test.describe('Texts in the app language', () => {
	test.use({ serviceWorkers: 'block' });

	test.beforeEach(async ({ page }) => {
		await saveLanguage(page, 'de');
		await stubMapData(page);
	});

	test('the community rail on the map', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.route('https://api.btcmap.org/v2/areas?*', (route) =>
			fulfillJson(route, route.request().url().includes('updated_since=2022-01-01') ? COMMUNITIES : [])
		);
		await page.goto('/map#17/42.2762511/42.7024218');
		// The rail waits for the map style; the pins need it too
		await waitForMarkersToLoad(page, { skipApiWait: true });

		const more = page.getByRole('link', {
			name: 'Alle Communities auf der Communitykarte ansehen',
			exact: true
		});
		await expect(more).toBeVisible({ timeout: 15000 });
		await expect(more).toHaveAttribute('title', '+1 weitere');
	});

	test('a failed area leaderboard load', async ({ page }) => {
		await stubLeaderboard(page, 'countries', (route) => route.fulfill({ status: 500 }));
		await page.goto('/countries/leaderboard', { waitUntil: 'commit' });

		await expectToast(
			page,
			'Die Rangliste konnte nicht geladen werden, bitte versuche es erneut oder kontaktiere BTC Map.'
		);
	});

	for (const { route, api, row: top, name } of LEADERBOARDS) {
		for (const width of [1280, 390]) {
			test(`the avatar of a leaderboard row: ${route}, ${width}`, async ({ page }) => {
				await page.setViewportSize({ width, height: 900 });
				await stubLeaderboard(page, api, (r) => fulfillJson(r, [top]));
				await page.goto(route);

				await expect(page.getByRole('img', { name: `Avatar von ${name}`, exact: true })).toBeVisible({
					timeout: 15000
				});
			});
		}
	}

	test('a failed top editors load on an area page', async ({ page }) => {
		await page.route(
			(u) => u.hostname === 'api.btcmap.org' && u.pathname.endsWith('/top-editors'),
			(route) => route.fulfill({ status: 500 })
		);
		await page.goto('/country/za/activity');

		await expect(
			page.getByText(
				'Die Top-Supertagger konnten nicht geladen werden. Bitte versuche es später erneut.',
				{ exact: true }
			)
		).toBeVisible({ timeout: 60000 });
	});

	test('the heading of the apps built on BTC Map', async ({ page }) => {
		await page.goto('/apps');

		await expect(page.getByRole('heading', { name: 'Basierend auf BTC Map', exact: true })).toBeVisible();
	});
});
