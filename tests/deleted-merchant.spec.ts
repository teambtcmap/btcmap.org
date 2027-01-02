import { test, expect } from '@playwright/test';
import { setupConsoleErrorCollection, checkForConsoleErrors } from './helpers';

// Known deleted merchant — "Tabaccheria Il Quadrifoglio" (deleted 2023-04-20)
// WARNING: These tests depend on merchant ID 7361 remaining in the API with
// deleted_at set. If this merchant gets fully purged from the API in the
// future, these tests will fail and will need to be updated to use a
// different deleted merchant ID.
const DELETED_MERCHANT_ID = 7361;

// A deleted place with places nearby — "Fluid Float", Winnipeg (deleted
// 2026-10-02). Same caveat as above: it must stay deleted in the API, with
// places accepting bitcoin within 5 km.
const DELETED_WITH_NEIGHBOURS_ID = 29236;

// A live place with places nearby — "Friedel Richter", Berlin
const LIVE_MERCHANT_ID = 11274;

test.describe('Deleted Merchant Page', () => {
	test.beforeEach(async ({ page }) => {
		setupConsoleErrorCollection(page);
	});

	test.afterEach(async ({ page }) => {
		checkForConsoleErrors(page);
	});

	test('shows deleted notice banner', async ({ page }) => {
		await page.goto(`/merchant/${DELETED_MERCHANT_ID}`);

		await expect(
			page.getByText('This merchant has been removed from BTC Map')
		).toBeVisible();

		await expect(
			page.getByText('outdated and for reference only')
		).toBeVisible();
	});

	test('displays merchant name with Deleted suffix', async ({ page }) => {
		await page.goto(`/merchant/${DELETED_MERCHANT_ID}`);

		await expect(
			page.getByRole('heading', { name: /Tabaccheria Il Quadrifoglio.*Deleted/i })
		).toBeVisible();
	});

	test('hides Verify and Boost', async ({ page }) => {
		await page.goto(`/merchant/${DELETED_MERCHANT_ID}`);

		await expect(
			page.getByText('This merchant has been removed from BTC Map')
		).toBeVisible();
		await expect(page.getByRole('link', { name: 'Verify Location' })).toHaveCount(0);
		await expect(page.locator('#boost-button')).toHaveCount(0);
		// Nor the header's Boost pill
		await expect(page.getByRole('button', { name: 'Boost', exact: true })).toHaveCount(0);
	});

	test('hides the edit summary', async ({ page }) => {
		await page.goto(`/merchant/${DELETED_MERCHANT_ID}`);

		await expect(
			page.getByText('This merchant has been removed from BTC Map')
		).toBeVisible();
		// Its last "edit" is the deletion, so the page names no editor
		await expect(page.getByText(/Last edit by/)).toHaveCount(0);
		await expect(page.getByText(/\d+ edits? by \d+ (person|people)/)).toHaveCount(0);
	});

	test('renders map for deleted merchant', async ({ page }) => {
		await page.goto(`/merchant/${DELETED_MERCHANT_ID}`);

		// Map container should still render for deleted merchants
		await expect(page.locator('.maplibregl-map')).toBeVisible({ timeout: 15000 });
	});

	test('leads with the places nearby, above the tabs', async ({ page }) => {
		await page.goto(`/merchant/${DELETED_WITH_NEIGHBOURS_ID}`);

		const nearby = page.getByRole('heading', {
			name: 'Places nearby that accept bitcoin'
		});
		await expect(nearby).toBeVisible();
		await expect(
			page.locator('section[aria-labelledby="merchant-nearby-heading"] li').first()
		).toBeVisible();
		// Before the Comments tab in the page's order
		const tab = page.getByRole('tab', { name: /comments/i }).first();
		const [nearbyBox, tabBox] = await Promise.all([nearby.boundingBox(), tab.boundingBox()]);
		expect(nearbyBox!.y).toBeLessThan(tabBox!.y);
	});

	test('points at the map when nothing is nearby', async ({ page }) => {
		await page.goto(`/merchant/${DELETED_MERCHANT_ID}`);

		const link = page.getByRole('link', { name: 'Look on the map' });
		await expect(link).toBeVisible();
		await expect(link).toHaveAttribute('href', /\/map#14\/40\.58/);
	});
});

test.describe('Live merchant page', () => {
	test('keeps Nearby below the tabs, under its plain heading', async ({ page }) => {
		await page.goto(`/merchant/${LIVE_MERCHANT_ID}`);

		const nearby = page.getByRole('heading', { name: 'Nearby', exact: true });
		await expect(nearby).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Places nearby that accept bitcoin' })).toHaveCount(0);
		const tab = page.getByRole('tab', { name: /comments/i }).first();
		const [nearbyBox, tabBox] = await Promise.all([nearby.boundingBox(), tab.boundingBox()]);
		expect(nearbyBox!.y).toBeGreaterThan(tabBox!.y);
	});
});

test.describe('Deleted Merchant Drawer', () => {
	test.beforeEach(async ({ page }) => {
		setupConsoleErrorCollection(page);
	});

	test.afterEach(async ({ page }) => {
		checkForConsoleErrors(page);
	});

	test('hides Verify and Boost', async ({ page }) => {
		await page.goto(`/map?merchant=${DELETED_MERCHANT_ID}#15/40.58026/17.83728`);

		const drawer = page.locator('[role="dialog"]');
		await expect(drawer.getByText('This merchant has been removed.')).toBeVisible({
			timeout: 15000
		});
		await expect(drawer.getByRole('link', { name: 'Verify Location' })).toHaveCount(0);
		await expect(page.locator('#boost-button')).toHaveCount(0);
		// Nor the action row's Boost
		await expect(drawer.getByRole('button', { name: 'Boost', exact: true })).toHaveCount(0);
	});

	test('an old boost link lands on the details', async ({ page }) => {
		await page.goto(`/map?merchant=${DELETED_MERCHANT_ID}&view=boost#15/40.58026/17.83728`);

		const drawer = page.locator('[role="dialog"]');
		await expect(drawer.getByText('This merchant has been removed.')).toBeVisible({
			timeout: 15000
		});
		await expect(page).not.toHaveURL(/view=boost/);
	});
});
