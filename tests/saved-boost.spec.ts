import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { fulfillJson, MARKER_LOAD_TIMEOUT, signedInWithSaved } from './helpers';

// A live place: the drawer loads its details from the API, as on the map
const PLACE = { id: 6556, name: 'Kiosk 87', lat: 53.5584149, lon: 10.0124018 };

const apiPath = (path: string) => (u: URL) =>
	u.hostname === 'api.btcmap.org' && u.pathname === path;

// Signed in with PLACE saved, opens its drawer from the map pin on
// /user/saved and presses Boost. signedInWithSaved answers every other /v4
// call with [], /v4/place-boosts included, so no invoice can be minted.
async function boostFromSaved(page: Page) {
	await signedInWithSaved(page, [PLACE.id]);
	// Registered after signedInWithSaved's catch-all, so tried first
	await page.route(apiPath('/v4/places/saved'), (route) => fulfillJson(route, [PLACE]));
	await page.route(apiPath(`/v4/places/${PLACE.id}`), (route) => route.continue());

	await page.goto('/user/saved');

	// One saved place: the map centres on it. The pin is anchored by its
	// tip, so its body sits just above the centre.
	const canvas = page.locator('.maplibregl-canvas');
	await expect(canvas).toBeVisible({ timeout: MARKER_LOAD_TIMEOUT });
	const boostButton = page.locator('#boost-button');
	await expect(async () => {
		const box = await canvas.boundingBox();
		if (!box) throw new Error('no map');
		await canvas.click({ position: { x: box.width / 2, y: box.height / 2 - 15 } });
		await expect(boostButton).toBeVisible({ timeout: 2000 });
	}).toPass({ timeout: MARKER_LOAD_TIMEOUT });

	await boostButton.click();
}

const boostModal = (page: Page) => page.getByText('Boost Location', { exact: true });

// The place drawer of /user/saved opened nothing on Boost: the page had no
// boost modal (#1750)
test.describe('Boost from /user/saved', () => {
	// The saved lists and the place details go straight to api.btcmap.org;
	// blocking the service worker lets page.route see them
	test.use({ serviceWorkers: 'block' });

	test('the drawer opens the boost modal', async ({ page }) => {
		await boostFromSaved(page);

		await expect(boostModal(page)).toBeVisible();
		await expect(page.getByRole('button', { name: /5,000 sats/ })).toBeVisible();
	});

	// The modal has no backdrop, so the page's links stay clickable while it
	// is open. The next page that mounts a boost modal must not reopen it.
	test('a boost left open does not follow to the next page', async ({ page }) => {
		await boostFromSaved(page);
		await expect(boostModal(page)).toBeVisible();

		// The saved card's link: the drawer's title links to the place too
		await page
			.getByRole('button', { name: `Remove ${PLACE.name}` })
			.locator('..')
			.getByRole('link')
			.click();

		await expect(page).toHaveURL(new RegExp(`/merchant/${PLACE.id}$`));
		// The place page mounts its own boost modal along with the heading
		await expect(page.getByRole('heading', { name: PLACE.name, exact: true })).toBeVisible({
			timeout: 30000
		});
		await expect(boostModal(page)).toBeHidden();
	});
});
