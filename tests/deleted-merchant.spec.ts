import { test, expect } from '@playwright/test';
import { setupConsoleErrorCollection, checkForConsoleErrors } from './helpers';

// Known deleted merchant — "Tabaccheria Il Quadrifoglio" (deleted 2023-04-20)
// WARNING: These tests depend on merchant ID 7361 remaining in the API with
// deleted_at set. If this merchant gets fully purged from the API in the
// future, these tests will fail and will need to be updated to use a
// different deleted merchant ID.
const DELETED_MERCHANT_ID = 7361;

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
	});

	test('renders map for deleted merchant', async ({ page }) => {
		await page.goto(`/merchant/${DELETED_MERCHANT_ID}`);

		// Map container should still render for deleted merchants
		await expect(page.locator('.maplibregl-map')).toBeVisible({ timeout: 15000 });
	});
});
