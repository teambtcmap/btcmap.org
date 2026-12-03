import { test, expect } from '@playwright/test';

import { locale, saveLanguage } from './helpers';

test.describe('Country Area Pages', () => {
	test('loads country page and redirects to merchants', async ({ page }) => {
		// Increase timeout for this slow test due to heavy API calls
		test.setTimeout(60000);

		await page.goto('/country/za');
		await expect(page).toHaveURL(/\/country\/za\/merchants$/);
		await page.waitForLoadState('domcontentloaded');

		const pageTitle = await page.title();
		expect(pageTitle).toContain('South Africa');

		// Verify page heading is visible
		await expect(page.getByRole('heading', { name: 'South Africa', exact: true })).toBeVisible();
	});

	test('handles section navigation', async ({ page }) => {
		// Reasonable timeout - focus on navigation, not heavy data loading
		test.setTimeout(60000);

		const testSections = ['merchants', 'stats', 'activity', 'maintain'];

		for (const section of testSections) {
			await page.goto(`/country/za/${section}`);

			// Verify URL matches
			await expect(page).toHaveURL(new RegExp(`/country/za/${section}$`));

			// Verify basic page structure loads (before heavy API calls)
			await page.waitForSelector('h1:has-text("South Africa")', { timeout: 20000 });
			await page.waitForSelector(
				`button:has-text("${section.charAt(0).toUpperCase() + section.slice(1)}")`,
				{ timeout: 10000 }
			);

			// For merchants, verify the section content starts loading
			if (section === 'merchants') {
				await page.waitForSelector('h3:has-text("South Africa Map")', { timeout: 10000 });
			}

			// Don't wait for heavy data loading - just verify navigation works
			await page.waitForLoadState('domcontentloaded');
		}
	});
});

// The page shows one name for the country: the one the breadcrumb has, in the
// app language. The name from OSM is English.
test.describe('Country name in the app language', () => {
	test('the heading and the map title, also after a switch', async ({ page }) => {
		test.setTimeout(90000);
		await saveLanguage(page, 'fr');
		await page.goto('/country/za/merchants');

		const heading = page.getByRole('heading', { level: 1 });
		const mapTitle = page.locator('#map-section h3');
		await expect(heading).toHaveText('Afrique du Sud', { timeout: 30000 });
		await expect(mapTitle).toContainText('Afrique du Sud');

		await page.getByRole('button', { name: locale('fr').footer.language }).click();
		await page.getByRole('dialog').getByRole('button', { name: /^Deutsch/ }).click();

		await expect(heading).toHaveText('Südafrika');
		await expect(mapTitle).toContainText('Südafrika');
		await expect(page.getByRole('link', { name: 'Südafrika', exact: true })).toBeVisible();
	});

	for (const [section, titles] of [
		['stats', ['#charts h3']],
		['activity', ['#taggers h3']],
		['maintain', ['#issues h3', '#tickets h3']]
	] as const) {
		test(`the titles of the ${section} section`, async ({ page }) => {
			test.setTimeout(90000);
			await saveLanguage(page, 'fr');
			await page.goto(`/country/za/${section}`);

			for (const title of titles) {
				await expect(page.locator(title)).toContainText('Afrique du Sud', { timeout: 30000 });
			}
			await expect(page.locator('h3', { hasText: 'South Africa' })).toHaveCount(0);
		});
	}
});
