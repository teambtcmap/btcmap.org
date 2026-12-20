import type { Page } from '@playwright/test';
import { test, expect } from '@playwright/test';
import {
	waitForMarkersToLoad,
	setupConsoleErrorCollection,
	checkForConsoleErrors,
	fulfillJson,
	saveLanguage
} from './helpers';

test.describe('Map Drawer', () => {
	// Collect console errors during tests - map JS errors should fail the test
	test.beforeEach(async ({ page }) => {
		setupConsoleErrorCollection(page);
	});

	test.afterEach(async ({ page }) => {
		checkForConsoleErrors(page);
	});

	test('drawer opens via URL hash and "See full profile" navigates to merchant detail page', async ({
		page
	}) => {
		test.setTimeout(180000);
		// MapLibre draws pins on a WebGL canvas, so the test can't probe
		// DOM markers the way the legacy Leaflet suite did. Use the URL
		// drawer pathway instead — `?merchant=` opens the drawer the same
		// way a marker click does.
		await page.goto('/map?merchant=6556#15/53.55573/10.00825', { waitUntil: 'load' });
		await expect(page).toHaveTitle(/BTC Map/);

		const zoomInButton = page.getByRole('button', { name: 'Zoom in' });
		await expect(zoomInButton).toBeVisible();

		await waitForMarkersToLoad(page);

		// Wait for drawer to open
		const drawer = page.locator('[role="dialog"]');
		await expect(drawer).toBeVisible({ timeout: 15000 });

		// Look for "See full profile" button in drawer
		const viewDetailsButton = page.locator('a:has-text("See full profile")');
		await expect(viewDetailsButton).toBeVisible({ timeout: 10000 });

		const merchantHref = await viewDetailsButton.getAttribute('href');
		expect(merchantHref).toContain('/merchant/6556');

		await viewDetailsButton.click();

		await expect(page).toHaveURL(/\/merchant\//);

		const timeout = process.env.CI ? 30000 : 10000;
		await expect(page.getByText('Verify Location')).toBeVisible({ timeout });
		await expect(page.locator('#boost-button')).toBeVisible();
		// Comments / Activity are tabs at every size, Comments open (#1793)
		await expect(page.getByRole('tab', { name: /Comments/ })).toHaveAttribute('aria-selected', 'true');
	});

	test('drawer shows Comments button with count', async ({ page }) => {
		// Use a merchant we know has comments — `?merchant=` opens the
		// drawer without needing to click a WebGL-canvas pin.
		await page.goto('/map?merchant=6556#15/53.55573/10.00825', { waitUntil: 'load' });
		await expect(page).toHaveTitle(/BTC Map/);

		const zoomInButton = page.getByRole('button', { name: 'Zoom in' });
		await expect(zoomInButton).toBeVisible();

		await waitForMarkersToLoad(page);

		// Check drawer comments button
		const commentsButton = page.locator('a[href*="#comments"]');
		await expect(commentsButton).toBeVisible({ timeout: 10000 });

		// The chip reads as the count, then its label
		await expect(commentsButton).toHaveText(/^\s*\d+\s*Comments\s*$/);
	});

	test('drawer opens from URL query param on initial page load (mobile)', async ({ page }) => {
		// Set mobile viewport
		await page.setViewportSize({ width: 375, height: 667 });

		// Navigate directly to map with merchant query parameter
		await page.goto('/map?merchant=6556#15/53.55573/10.00825', { waitUntil: 'load' });
		await expect(page).toHaveTitle(/BTC Map/);

		// Wait for map to load
		const zoomInButton = page.getByRole('button', { name: 'Zoom in' });
		await expect(zoomInButton).toBeVisible();

		// Wait for markers to load before query parameter can trigger drawer
		await waitForMarkersToLoad(page);

		// Wait for mobile drawer to open (appears at bottom)
		const drawer = page.locator('[role="dialog"]');
		await expect(drawer).toBeVisible({ timeout: 15000 });

		// Wait for merchant data
		try {
			await page.waitForResponse(
				(response) =>
					response.url().includes('api.btcmap.org/v4/places/6556') && response.status() === 200,
				{ timeout: 10000 }
			);
		} catch (error) {
			console.error('API response wait failed:', error);
		}

		// Verify drawer has content (merchant should be loaded)
		const drawerContent = drawer.locator('h3, a');
		await expect(drawerContent.first()).toBeVisible({ timeout: 10000 });
	});

	test('boost view opens from query parameter', async ({ page }) => {
		// Navigate with boost view parameter
		await page.goto('/map?merchant=6556&view=boost#15/53.55573/10.00825', { waitUntil: 'load' });
		await expect(page).toHaveTitle(/BTC Map/);

		// Wait for map to load
		const zoomInButton = page.getByRole('button', { name: 'Zoom in' });
		await expect(zoomInButton).toBeVisible();

		// Wait for markers to load before query parameter can trigger drawer
		await waitForMarkersToLoad(page);

		// Wait for drawer to open
		const drawer = page.locator('[role="dialog"]');
		await expect(drawer).toBeVisible({ timeout: 15000 });

		// Verify "Back" button is visible (indicates we're in a nested view like boost)
		const backButton = page.getByRole('button', { name: /back/i });
		await expect(backButton).toBeVisible({ timeout: 10000 });

		// Verify "Boost" text appears in header or content
		const boostText = page.locator('span:has-text("boost"), span:has-text("Boost")');
		await expect(boostText.first()).toBeVisible({ timeout: 10000 });
	});

	test('comments re-appear after switching to merchant without comments and back', async ({
		page
	}) => {
		let commentsFetchCount = 0;

		// Mock the comments API: merchant 6556 has comments, others return empty
		await page.route('**/v4/places/*/comments', async (route) => {
			commentsFetchCount++;
			const url = route.request().url();
			if (url.includes('/places/6556/')) {
				await fulfillJson(route, [
					{ id: 1, text: 'Great place!', created_at: '2025-01-15T12:00:00Z' }
				]);
			} else {
				await fulfillJson(route, []);
			}
		});

		// Mock the single-place API so both merchants resolve with appropriate comment counts
		await page.route('**/v4/places/6556', async (route) => {
			const response = await route.fetch();
			const json = await response.json();
			json.comments = 1;
			await route.fulfill({ response, json });
		});
		await page.route('**/v4/places/1', async (route) => {
			const response = await route.fetch();
			const json = await response.json();
			json.comments = 0;
			await route.fulfill({ response, json });
		});

		// Open merchant 6556 (has comments)
		await page.goto('/map?merchant=6556#15/53.55573/10.00825', { waitUntil: 'load' });
		await waitForMarkersToLoad(page);

		const drawer = page.locator('[role="dialog"]');
		await expect(drawer).toBeVisible({ timeout: 15000 });

		// Verify comments appear
		await expect(drawer.getByText('Great place!')).toBeVisible({ timeout: 10000 });
		const firstFetchCount = commentsFetchCount;
		expect(firstFetchCount).toBeGreaterThanOrEqual(1);

		// Switch to merchant 1 (no comments)
		await page.evaluate(() => {
			history.pushState(null, '', '/map?merchant=1#15/53.55573/10.00825');
			window.dispatchEvent(new Event('merchant-url-change'));
		});

		// Wait for drawer to update — comments should be gone
		await expect(drawer.getByText('Great place!')).not.toBeVisible({ timeout: 10000 });

		// Switch back to merchant 6556
		await page.evaluate(() => {
			history.pushState(null, '', '/map?merchant=6556#15/53.55573/10.00825');
			window.dispatchEvent(new Event('merchant-url-change'));
		});

		// Comments must re-appear (this is the bug scenario)
		await expect(drawer.getByText('Great place!')).toBeVisible({ timeout: 10000 });

		// Verify a new fetch was triggered
		expect(commentsFetchCount).toBeGreaterThan(firstFetchCount);
	});

	test('drawer dismisses on swipe down from peek state (mobile)', async ({ page }) => {
		// Set mobile viewport
		await page.setViewportSize({ width: 375, height: 667 });

		// Navigate with merchant query param to open drawer directly
		await page.goto('/map?merchant=6556#15/53.55573/10.00825', { waitUntil: 'load' });

		// Wait for map to load
		const zoomInButton = page.getByRole('button', { name: 'Zoom in' });
		await expect(zoomInButton).toBeVisible();

		// Wait for markers to load before query parameter can trigger drawer
		await waitForMarkersToLoad(page);

		// Wait for drawer to open
		const drawer = page.locator('[role="dialog"]');
		await expect(drawer).toBeVisible({ timeout: 15000 });

		// Get drawer position
		const box = await drawer.boundingBox();
		if (!box) throw new Error('Drawer not found');

		// Simulate swipe down gesture from peek state
		const startX = box.x + box.width / 2;
		const startY = box.y + 20;

		await page.mouse.move(startX, startY);
		await page.mouse.down();
		await page.mouse.move(startX, startY + 100, { steps: 5 });
		await page.mouse.up();

		// Drawer should be dismissed
		await expect(drawer).not.toBeVisible({ timeout: 5000 });
	});

	test.describe('place name', () => {
		// The place requests go straight to api.btcmap.org: blocking the
		// service worker lets page.route answer them
		test.use({ serviceWorkers: 'block' });

		// Sets the names on the live place records, which upstream edits can
		// rename
		const mockPlaceNames = (
			page: Page,
			names: Record<string, { name: string; localized_name?: Record<string, string> }>
		) =>
			page.route(
				(url) => /^\/v4\/places\/\d+$/.test(url.pathname),
				async (route) => {
					const id = new URL(route.request().url()).pathname.split('/').pop() ?? '';
					const response = await route.fetch();
					const json = await response.json();
					if (names[id]) {
						json.name = names[id].name;
						json.localized_name = names[id].localized_name ?? {};
					}
					await route.fulfill({ response, json });
				}
			);

		test('tab title names the place the drawer shows, and the site once it closes', async ({
			page
		}) => {
			await mockPlaceNames(page, {
				'6556': { name: 'Kiosk Eins' },
				'10970': { name: 'Café Zwei' }
			});

			await page.goto('/map?merchant=6556#15/53.55573/10.00825', { waitUntil: 'load' });
			await expect(page).toHaveTitle('Kiosk Eins - BTC Map', { timeout: 15000 });

			await page.evaluate(() => {
				history.pushState(null, '', '/map?merchant=10970#15/53.55573/10.00825');
				window.dispatchEvent(new Event('merchant-url-change'));
			});
			await expect(page).toHaveTitle('Café Zwei - BTC Map');

			await page.getByRole('button', { name: 'Close merchant details' }).click();
			await expect(page).toHaveTitle('BTC Map');
		});

		test('mobile peek and tab title name the place in the app language', async ({ page }) => {
			await saveLanguage(page, 'fr');
			await page.setViewportSize({ width: 375, height: 667 });
			await mockPlaceNames(page, {
				'6556': { name: 'Kiosk 87', localized_name: { fr: 'Kiosque 87' } }
			});

			await page.goto('/map?merchant=6556#15/53.55573/10.00825', { waitUntil: 'load' });

			const drawer = page.locator('[role="dialog"]');
			await expect(drawer.getByRole('heading', { name: 'Kiosque 87' })).toBeVisible({
				timeout: 15000
			});
			await expect(page).toHaveTitle('Kiosque 87 - BTC Map');
		});
	});
});
