import { readFileSync } from 'node:fs';

import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type en from '#lib/i18n/locales/en.json';

import { stubMapData } from './helpers';

// Typed as en.json: the supporters.* and footer.language keys this spec
// reads are in every locale file
const locale = (language: string): typeof en =>
	JSON.parse(
		readFileSync(new URL(`../src/lib/i18n/locales/${language}.json`, import.meta.url), 'utf8')
	);

// The sponsorship tiers in the page's order, highest first. The tier names
// stay English in every language; the text around them is translated.
const TIERS = ['pioneer', 'navigator', 'cartographer', 'wayfinder', 'explorer'] as const;

const tierLinks = (language: string) => {
	const { tiers } = locale(language).supporters;
	return TIERS.map((tier) => tiers[tier].cta);
};

// The language as a returning visitor has it saved, so the page renders in
// it from the start
const saveLanguage = (page: Page, language: string) =>
	page.addInitScript((code) => localStorage.setItem('language', code), language);

// One text from each part of the page: the hero (the page itself), the tier
// links (SupportSection), the pleb headline and "Powered by" (PlebSection)
// and the QR buttons (DonationOption)
async function expectTexts(page: Page, language: string) {
	const { supporters } = locale(language);
	const plebs = page.locator('#pleb-supporters');

	await expect(page.locator('#sponsors article a[href^="mailto:"]')).toHaveText(
		tierLinks(language),
		{ timeout: 30000 }
	);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(supporters.hero);
	await expect(plebs.getByText(supporters.tiers.pleb.headline, { exact: true })).toBeVisible();
	await expect(plebs.getByText(supporters.individual.poweredBy, { exact: true })).toBeVisible();
	await expect(
		page.getByRole('button', { name: supporters.donate.scanOrClick, exact: true })
	).toHaveCount(2);
}

test.describe('Supporters page', () => {
	// The prod build's service worker hides the data requests from page.route
	test.use({ serviceWorkers: 'block' });

	for (const language of ['en', 'de']) {
		test(`shows the texts in the app language (${language})`, async ({ page }) => {
			await stubMapData(page);
			await saveLanguage(page, language);
			await page.goto('/supporters');

			await expectTexts(page, language);
		});
	}

	test('updates the texts when the language changes on the open page', async ({ page }) => {
		await stubMapData(page);
		await saveLanguage(page, 'de');
		await page.goto('/supporters');

		await expectTexts(page, 'de');

		// English is loaded already, as the fallback, so the switch does not
		// remount the page; the mark shows the same section is updated
		const sponsors = page.locator('#sponsors');
		await sponsors.evaluate((element) => element.setAttribute('data-test-mark', 'before-switch'));
		await page.getByRole('button', { name: locale('de').footer.language }).click();
		await page.getByRole('dialog').getByRole('button', { name: /^English/ }).click();

		await expectTexts(page, 'en');
		await expect(sponsors).toHaveAttribute('data-test-mark', 'before-switch');
	});

	test('follows ?language= on a first visit', async ({ page }) => {
		await stubMapData(page);
		await page.goto('/supporters?language=de');

		await expectTexts(page, 'de');
	});
});
