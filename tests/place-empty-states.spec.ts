import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
	checkForConsoleErrors,
	fulfillJson,
	setupConsoleErrorCollection,
	waitForMarkersToLoad
} from './helpers';

// Empty states and missing info in the map drawer (#1793, step 3 of the
// place page plan). Merchant 6556's record comes from the live API with its
// hours, phone, comment count and deletion overridden.
const MERCHANT_URL = '/map?merchant=6556#15/53.55573/10.00825';

const openDrawer = async (page: Page, overrides: Record<string, unknown>) => {
	await page.route('**/v4/places/*/comments', (route) => fulfillJson(route, []));
	// The details request carries ?fields=, which a glob without a query
	// doesn't match
	await page.route(
		(url) => url.pathname.endsWith('/v4/places/6556'),
		async (route) => {
			const response = await route.fetch();
			const json = await response.json();
			delete json.opening_hours;
			delete json.phone;
			delete json['osm:contact:phone'];
			// The Add links need the API's own editor link
			Object.assign(
				json,
				{
					comments: 0,
					deleted_at: null,
					osm_edit_url: 'https://www.openstreetmap.org/edit?node=6556'
				},
				overrides
			);
			await route.fulfill({ response, json });
		}
	);
	await page.goto(MERCHANT_URL, { waitUntil: 'load' });
	await waitForMarkersToLoad(page);
	const drawer = page.locator('[role="dialog"]');
	await expect(drawer).toBeVisible({ timeout: 15000 });
	return drawer;
};

test.describe('Map drawer — empty states and missing info', () => {
	test.beforeEach(async ({ page }) => {
		setupConsoleErrorCollection(page);
	});

	test.afterEach(async ({ page }) => {
		checkForConsoleErrors(page);
	});

	test('missing hours and phone read "Add …", opening the OSM editor', async ({ page }) => {
		const drawer = await openDrawer(page, {});
		for (const name of ['Add opening hours', 'Add a phone number']) {
			const link = drawer.getByRole('link', { name });
			await expect(link).toBeVisible({ timeout: 10000 });
			await expect(link).toHaveAttribute('target', '_blank');
			await expect(link).toHaveAttribute('href', /openstreetmap\.org/);
		}
	});

	test('no comments yet invites the first one', async ({ page }) => {
		const drawer = await openDrawer(page, {});
		await expect(drawer.getByText('No comments yet.')).toBeVisible({ timeout: 10000 });
		await expect(
			drawer.getByText('Been here? Be the first to share how paying went.')
		).toBeVisible();
	});

	test('a deleted place asks for nothing', async ({ page }) => {
		const drawer = await openDrawer(page, { deleted_at: '2026-01-01T00:00:00Z' });
		await expect(drawer.getByText('This merchant has been removed.')).toBeVisible({
			timeout: 10000
		});
		await expect(drawer.getByRole('link', { name: 'Add opening hours' })).toHaveCount(0);
		await expect(drawer.getByRole('link', { name: 'Add a phone number' })).toHaveCount(0);
		await expect(drawer.getByText('Been here?')).toHaveCount(0);
		await expect(drawer.getByRole('button', { name: 'Share how paying went…' })).toHaveCount(0);
	});
});
