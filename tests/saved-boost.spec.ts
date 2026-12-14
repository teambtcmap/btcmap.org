import { expect, test } from '@playwright/test';

import { fulfillJson, signedInWithSaved } from './helpers';

// A live place: the drawer loads its details from the API, as on the map
const PLACE = { id: 6556, name: 'Kiosk 87', lat: 53.5584149, lon: 10.0124018 };

// The place drawer of /user/saved opened nothing on Boost: the page had no
// boost modal (#1750)
test.describe('Boost from /user/saved', () => {
	// The saved lists and the place details go straight to api.btcmap.org;
	// blocking the service worker lets page.route see them
	test.use({ serviceWorkers: 'block' });

	test('the drawer opens the boost modal', async ({ page }) => {
		await signedInWithSaved(page, [PLACE.id]);
		// Registered after signedInWithSaved's catch-all, so tried first
		await page.route(
			(u) => u.hostname === 'api.btcmap.org' && u.pathname === '/v4/places/saved',
			(route) => fulfillJson(route, [PLACE])
		);
		await page.route(
			(u) => u.hostname === 'api.btcmap.org' && u.pathname === `/v4/places/${PLACE.id}`,
			(route) => route.continue()
		);
		// Nothing here asks for an invoice; one would mint a real one
		let invoices = 0;
		await page.route('**/v4/place-boosts', (route) => {
			invoices++;
			return route.abort();
		});

		await page.goto('/user/saved');

		// One saved place: the map centres on it, and its pin stands on it
		const canvas = page.locator('.maplibregl-canvas');
		await expect(canvas).toBeVisible({ timeout: 30000 });
		const boostButton = page.locator('#boost-button');
		await expect(async () => {
			const box = await canvas.boundingBox();
			if (!box) throw new Error('no map');
			await canvas.click({ position: { x: box.width / 2, y: box.height / 2 - 15 } });
			await expect(boostButton).toBeVisible({ timeout: 2000 });
		}).toPass({ timeout: 45000 });

		await boostButton.click();

		await expect(page.getByText('Boost Location', { exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: /5,000 sats/ })).toBeVisible();
		expect(invoices).toBe(0);
	});
});
