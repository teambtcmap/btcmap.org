import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { expectNotRemounted, locale, saveLanguage, stubMapData } from './helpers';

declare global {
	interface Window {
		savedNamesSeen?: string[];
	}
}

// A country, a community and an area with no type, as GET /v4/areas/saved
// lists them: the name of a country is the one from OSM
const AREAS = [
	{ id: 1, name: 'Germany', type: 'country', url_alias: 'de' },
	{ id: 2, name: 'Bitcoin Bulgaria', type: 'community', url_alias: 'bitcoin-bulgaria' },
	{ id: 3, name: 'Spain', type: '', url_alias: 'es' }
];

// Signed in with the three areas saved. Registered after stubMapData, whose
// catch-all also answers /v4/: Playwright tries the last route first.
async function signedInWithSavedAreas(page: Page) {
	await page.addInitScript(() => {
		localStorage.setItem(
			'btcmap_session',
			JSON.stringify({
				username: 'satoshi',
				token: 'test-token',
				savedPlaces: [],
				savedAreas: [1, 2, 3],
				npub: null
			})
		);
	});
	await stubMapData(page);
	await page.route('**/v4/**', (route) =>
		route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify(route.request().url().includes('/v4/areas/saved') ? AREAS : [])
		})
	);
}

const switchLanguage = async (page: Page, from: string, to: RegExp) => {
	await page.getByRole('button', { name: locale(from).footer.language }).click();
	await page.getByRole('dialog').getByRole('button', { name: to }).click();
};

// A saved country has the name of its own page, in the app language; a
// community keeps its name
test.describe('Saved country names', () => {
	test('/user/saved names a saved country in the app language', async ({ page }) => {
		await signedInWithSavedAreas(page);
		await saveLanguage(page, 'fr');
		await page.goto('/user/saved');

		const country = page.locator('a[href$="/country/de/merchants"]');
		await expect(country).toHaveText('Allemagne', { timeout: 30000 });
		await expect(country.locator('xpath=..').getByRole('button')).toHaveAttribute(
			'aria-label',
			/Allemagne/
		);
		await expect(page.locator('a[href$="/community/bitcoin-bulgaria/merchants"]')).toHaveText(
			'Bitcoin Bulgaria'
		);
		// No type: linked to its country page and named as a country
		await expect(page.locator('a[href$="/country/es/merchants"]')).toHaveText('Espagne');
	});

	test('/user/saved keeps the name on a language switch until the new one is in', async ({
		page
	}) => {
		await signedInWithSavedAreas(page);
		await saveLanguage(page, 'de');
		await page.goto('/user/saved');

		const country = page.locator('a[href$="/country/de/merchants"]');
		await expect(country).toHaveText('Deutschland', { timeout: 30000 });

		// To French and back: German is loaded by then, so the switch back
		// does not show the loading screen, which would remount the page
		await switchLanguage(page, 'de', /^Français/);
		await expect(country).toHaveText('Allemagne');

		// Every text the card shows during the switch back
		await country.evaluate((element) => {
			const seen: string[] = [];
			window.savedNamesSeen = seen;
			new MutationObserver(() => seen.push(element.textContent?.trim() ?? '')).observe(element, {
				childList: true,
				characterData: true,
				subtree: true
			});
			element.setAttribute('data-test-mark', 'before-switch');
		});
		await switchLanguage(page, 'fr', /^Deutsch/);

		await expect(country).toHaveText('Deutschland');
		await expectNotRemounted(country);
		const seen = (await page.evaluate(() => window.savedNamesSeen)) ?? [];
		expect(seen.filter((text) => text.includes('Germany'))).toEqual([]);
	});

	test('/user/activity names a saved country in the filter', async ({ page }) => {
		await signedInWithSavedAreas(page);
		await saveLanguage(page, 'fr');
		await page.goto('/user/activity');

		const options = page.locator('select option');
		await expect(options.filter({ hasText: 'Allemagne' })).toHaveCount(1, { timeout: 30000 });
		await expect(options.filter({ hasText: 'Bitcoin Bulgaria' })).toHaveCount(1);
		await expect(options.filter({ hasText: 'Germany' })).toHaveCount(0);
	});
});

// The texts around the names follow the app language too (#1099)
test.describe('Account pages in the app language', () => {
	test('/user/saved and the user menu are in German', async ({ page }) => {
		await signedInWithSavedAreas(page);
		await saveLanguage(page, 'de');
		await page.goto('/user/saved');
		const de = locale('de');

		await expect(page.getByRole('heading', { level: 1 })).toHaveText(de.saved.title, {
			timeout: 30000
		});
		await expect(page.getByRole('heading', { level: 2, name: de.saved.areas })).toBeVisible();
		await expect(
			page.locator('a[href$="/country/de/merchants"]').locator('xpath=..').getByRole('button')
		).toHaveAttribute('aria-label', de.saved.removeNamed.replace('{name}', 'Deutschland'));

		await page.locator('#user-menu-desktop-trigger').click();
		await expect(page.getByRole('link', { name: de.nav.mySaved })).toBeVisible();
		await expect(page.getByRole('link', { name: de.nav.myActivity })).toBeVisible();
		await expect(page.getByRole('button', { name: de.nav.logout })).toBeVisible();
	});

	test('/user/activity is in German', async ({ page }) => {
		await signedInWithSavedAreas(page);
		await saveLanguage(page, 'de');
		await page.goto('/user/activity');
		const de = locale('de').userActivity;

		await expect(page.getByRole('heading', { level: 1 })).toHaveText(de.title, { timeout: 30000 });
		await expect(page.getByRole('combobox', { name: de.filterLabel })).toBeVisible();
		// timeWindow is an ICU plural: the German "other" form, for 30 days
		await expect(page.getByText('Zeige Aktivität der letzten 30 Tage')).toBeVisible();
		for (const type of [
			de.typeAdded,
			de.typeUpdated,
			de.typeDeleted,
			de.typeCommented,
			de.typeBoosted
		]) {
			await expect(page.getByRole('button', { name: new RegExp(`^${type}`) })).toBeVisible();
		}
	});
});
