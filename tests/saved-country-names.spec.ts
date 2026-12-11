import { expect, test } from '@playwright/test';

import {
	expectNotRemounted,
	recordTexts,
	saveLanguage,
	signedInWithSavedAreas,
	switchLanguage,
	textsSeen
} from './helpers';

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
		await recordTexts(country);
		await switchLanguage(page, 'fr', /^Deutsch/);

		await expect(country).toHaveText('Deutschland');
		await expectNotRemounted(country);
		const seen = await textsSeen(page);
		expect(seen).toContain('Deutschland');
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
