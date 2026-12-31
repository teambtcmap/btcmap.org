import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { Area, Event, User } from '#lib/types.js';

import {
	fulfillJson,
	locale,
	MARKER_LOAD_TIMEOUT,
	saveLanguage,
	stubMapData,
	stubReverseGeocode
} from './helpers';

// Labels that were English in every language (#1099), with German saved as
// the app language. Hermetic but for the deleted merchant, which the server
// loads, as in deleted-merchant.spec.ts; the SW block lets page.route see the
// calls.
const de = locale('de');
const DAY = '2026-01-01T00:00:00.000Z';

const CONTINENTS = [
	'africa',
	'asia',
	'europe',
	'north-america',
	'oceania',
	'south-america'
] as const;
// One community per continent: the page draws its chart only with all six
const COMMUNITIES: Area[] = CONTINENTS.map((continent) => ({
	id: `community-${continent}`,
	tags: {
		type: 'community',
		name: `Community ${continent}`,
		continent,
		url_alias: `community-${continent}`,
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
		// The page skips communities without an icon
		'icon:square': 'https://static.btcmap.org/images/areas/stub.png',
		// As some areas have it: must not become an entry in the picker
		organization: ''
	},
	created_at: DAY,
	updated_at: DAY,
	deleted_at: ''
}));

const EVENT: Event = {
	id: 1,
	user_id: 7,
	element_id: 'node:1',
	type: 'create',
	tags: {},
	created_at: DAY,
	updated_at: DAY,
	deleted_at: ''
};

const USER: User = {
	id: 7,
	osm_json: {
		id: 7,
		display_name: 'satoshi',
		description: '',
		img: null,
		account_created: DAY
	},
	tags: {},
	created_at: DAY,
	updated_at: DAY,
	deleted_at: ''
};

// The first sync call answers with the rows, the later ones with none
const stubSync = (page: Page, table: string, rows: unknown[]) =>
	page.route(`https://api.btcmap.org/v2/${table}?*`, (route) =>
		fulfillJson(route, route.request().url().includes('updated_since=2022-01-01') ? rows : [])
	);

test.describe('Labels in German', () => {
	test.use({ serviceWorkers: 'block' });

	test.beforeEach(async ({ page }) => {
		await saveLanguage(page, 'de');
		await stubMapData(page);
	});

	test('the continents on the communities page', async ({ page }) => {
		await stubSync(page, 'areas', COMMUNITIES);
		await page.route('https://static.btcmap.org/images/areas/*', (route) => route.abort());
		await page.goto('/communities/north-america');

		await expect(
			page.getByRole('heading', { name: de.countries.northAmerica, exact: true })
		).toBeVisible({ timeout: 15000 });
		await expect(page.locator('select option')).toHaveText([
			`--${de.communities.continents}--`,
			de.countries.africa,
			de.countries.asia,
			de.countries.europe,
			de.countries.northAmerica,
			de.countries.oceania,
			de.countries.southAmerica,
			`--${de.communities.organizations}--`
		]);
		// Chart.js sets the display style on the canvas it draws on
		await expect(page.locator('canvas')).toHaveAttribute('style', /display: block/);
	});

	test('an entry on the activity page', async ({ page }) => {
		await stubSync(page, 'events', [EVENT]);
		await stubSync(page, 'users', [USER]);
		await page.goto('/activity');

		const { was, created, by } = de.areaActivity;
		await expect(page.locator('#taggers')).toContainText(
			new RegExp(`${was}\\s+${created}\\s+${by}\\s+satoshi`),
			{ timeout: 15000 }
		);
		await expect(page.getByText(de.maintain.dataUpdatedNote, { exact: true })).toBeVisible();
	});

	test('the supporter link on the map', async ({ page }) => {
		await page.goto('/map', { waitUntil: 'commit' });

		const link = page.getByRole('link', { name: de.map.supportLink, exact: true });
		await expect(link).toBeVisible({ timeout: MARKER_LOAD_TIMEOUT });
		await expect(link).toHaveAttribute('title', de.map.supportLinkTitle);
	});

	// ?language= applies once the page is mounted, so the map is built in the
	// saved language first
	test('the supporter link on a map opened with ?language=de', async ({ page }) => {
		await saveLanguage(page, 'en');
		await page.goto('/map?language=de', { waitUntil: 'commit' });

		await expect(page.getByRole('link', { name: de.map.supportLink, exact: true })).toBeVisible({
			timeout: MARKER_LOAD_TIMEOUT
		});
	});

	test('the map without WebGL2', async ({ page }) => {
		await page.addInitScript(() => {
			const getContext = HTMLCanvasElement.prototype.getContext;
			HTMLCanvasElement.prototype.getContext = function (
				this: HTMLCanvasElement,
				...args: unknown[]
			) {
				return args[0] === 'webgl2'
					? null
					: (getContext as (...a: unknown[]) => unknown).apply(this, args);
			} as typeof getContext;
		});
		await page.goto('/map');

		await expect(page.getByRole('heading', { name: de.map.unsupportedTitle })).toBeVisible({
			timeout: 15000
		});
		await expect(page.getByText(de.map.unsupportedMessage)).toBeVisible();
	});

	test('the categories in the add form', async ({ page }) => {
		await stubReverseGeocode(page);
		await page.goto('/map?add=form#17/42.2762511/42.7024218', { waitUntil: 'commit' });

		const category = page.locator('#category');
		await expect(category).toBeVisible({ timeout: MARKER_LOAD_TIMEOUT });
		// The value sent stays the same in every language
		await expect(category.locator('option[value="groceries"]')).toHaveText(
			de.categories.groceries
		);
	});

	test('the name of a deleted merchant', async ({ page }) => {
		await page.goto('/merchant/7361');

		await expect(page.getByRole('heading', { level: 1 })).toContainText(
			`(${de.merchant.deletedLabel})`,
			{ timeout: 15000 }
		);
	});
});
