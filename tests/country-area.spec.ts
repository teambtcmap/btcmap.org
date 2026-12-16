import { expect, test } from '@playwright/test';

import {
	expectGradeTable,
	expectNotRemounted,
	recordTexts,
	saveLanguage,
	switchLanguage,
	switchToEnglish,
	textsSeen
} from './helpers';

declare global {
	interface Window {
		sameDocument?: boolean;
	}
}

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

	// The bounds form of /map's ?lat&long query fits the worklist to the
	// country, instead of wherever the visitor last left the map.
	test('the maintain section links the issues map framed on the country', async ({ page }) => {
		test.setTimeout(60000);
		await page.goto('/country/za/maintain');

		const link = page.getByRole('link', { name: 'View issues on the map' });
		await expect(link).toHaveAttribute('data-sveltekit-reload', '', { timeout: 30000 });
		const url = new URL((await link.getAttribute('href')) ?? '', 'https://btcmap.org');
		expect(url.pathname).toBe('/map');
		expect(url.searchParams.has('issues')).toBe(true);

		const [south, north] = url.searchParams.getAll('lat').map(Number);
		const [west, east] = url.searchParams.getAll('long').map(Number);
		// Cape Town and Johannesburg inside, the rest of Africa outside
		for (const [lon, lat] of [
			[18.42, -33.92],
			[28.05, -26.2]
		]) {
			expect(lon).toBeGreaterThan(west);
			expect(lon).toBeLessThan(east);
			expect(lat).toBeGreaterThan(south);
			expect(lat).toBeLessThan(north);
		}
		expect(east - west).toBeLessThan(30);
		expect(north - south).toBeLessThan(30);
	});

	// The map is a WebGL canvas: AreaMap tells how many places it got
	// (window.__areaMapPlaces). The same AreaMap stays on a move to another
	// country without a reload, and its area-change effect has to give the
	// map the new country's places.
	test('a move to another country without a reload brings its places to the map', async ({
		page
	}) => {
		// the ~29k places come from the CDN before the containment sweep
		test.setTimeout(240000);
		const placesOnMap = () =>
			page.evaluate(
				() =>
					(window as unknown as { __areaMapPlaces?: { name: string; count: number } })
						.__areaMapPlaces
			);
		await page.goto('/country/za/merchants');
		await expect
			.poll(async () => (await placesOnMap())?.count ?? 0, { timeout: 120000 })
			.toBeGreaterThan(0);
		const before = await placesOnMap();

		// A link the router handles, so the same AreaMap stays
		await page.evaluate(() => {
			window.sameDocument = true;
			const link = document.createElement('a');
			link.href = '/country/de/merchants';
			link.id = 'test-country-link';
			link.textContent = 'next country';
			document.querySelector('main')?.append(link);
		});
		await page.locator('#test-country-link').click();
		await expect(page).toHaveURL(/\/country\/de\/merchants$/, { timeout: 30000 });

		await expect
			.poll(
				async () => {
					const now = await placesOnMap();
					return now && now.name !== before?.name ? now.count : 0;
				},
				{ timeout: 60000 }
			)
			.toBeGreaterThan(0);
		expect(await page.evaluate(() => window.sameDocument)).toBe(true);
	});
});

// The page shows one name for the country: the one the breadcrumb has, in the
// app language. The name from OSM is English.
test.describe('Country name in the app language', () => {
	test('a language switch keeps the name until the new one is in', async ({ page }) => {
		test.setTimeout(90000);
		await saveLanguage(page, 'de');
		await page.goto('/country/za/merchants');

		const heading = page.getByRole('heading', { level: 1 });
		const mapTitle = page.locator('#map-section h3');
		await expect(heading).toHaveText('Südafrika', { timeout: 30000 });

		// To French and back: German is loaded by then, so the switch back
		// does not show the loading screen, which would remount the page
		await switchLanguage(page, 'de', /^Français/);
		await expect(heading).toHaveText('Afrique du Sud');

		// Every text the heading and the map title show during the switch
		await recordTexts(page.locator('#profile h1, #map-section h3'));
		await switchLanguage(page, 'fr', /^Deutsch/);

		await expect(heading).toHaveText('Südafrika');
		await expect(mapTitle).toContainText('Südafrika');
		await expect(page.getByRole('link', { name: 'Südafrika', exact: true })).toBeVisible();
		await expectNotRemounted(heading);
		const seen = await textsSeen(page);
		expect(seen).toContain('Südafrika');
		expect(seen.filter((text) => text.includes('South Africa'))).toEqual([]);
	});

	// The info button next to the stars of the map opens the grade table
	test('the grade table of the map is in the app language, also after a switch', async ({
		page
	}) => {
		test.setTimeout(90000);
		await saveLanguage(page, 'de');
		await page.goto('/country/za/merchants');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Südafrika', {
			timeout: 30000
		});

		const mapTitle = page.locator('#map-section h3');
		const gradeInfo = mapTitle.getByRole('button');
		await expect(gradeInfo).toHaveAccessibleName('Informationen über Bewertungs-Metrik');
		await expectGradeTable(page, gradeInfo, 'de');

		await switchToEnglish(page, 'de', mapTitle);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('South Africa');
		await expect(gradeInfo).toHaveAccessibleName('Information about Grade metric');
		await expectGradeTable(page, gradeInfo, 'en');
		await expectNotRemounted(mapTitle);
	});

	test('a move to another country without a reload shows its name', async ({ page }) => {
		test.setTimeout(90000);
		await saveLanguage(page, 'fr');
		await page.goto('/country/za/merchants');

		const heading = page.getByRole('heading', { level: 1 });
		await expect(heading).toHaveText('Afrique du Sud', { timeout: 30000 });

		// A link the router handles, like any link to another country
		await page.evaluate(() => {
			window.sameDocument = true;
			const link = document.createElement('a');
			link.href = '/country/de/merchants';
			link.id = 'test-country-link';
			link.textContent = 'next country';
			document.querySelector('main')?.append(link);
		});
		await page.locator('#test-country-link').click();

		// The router changes the URL once the new page's data is in
		await expect(page).toHaveURL(/\/country\/de\/merchants$/, { timeout: 30000 });
		await expect(heading).toHaveText('Allemagne', { timeout: 30000 });
		await expect(page.locator('#map-section h3')).toContainText('Allemagne');
		await expect(page.getByRole('link', { name: 'Allemagne', exact: true })).toBeVisible();
		expect(await page.evaluate(() => window.sameDocument)).toBe(true);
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
