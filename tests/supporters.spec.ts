import { readFileSync } from 'node:fs';

import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type en from '#lib/i18n/locales/en.json';

import { stubMapData } from './helpers';

// Typed as en.json: the supporters.* keys this spec reads are in every
// locale file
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

test.describe('Supporters page', () => {
	// The prod build's service worker hides the data requests from page.route
	test.use({ serviceWorkers: 'block' });

	for (const language of ['en', 'de']) {
		test(`shows the tier links and "Powered by" in the app language (${language})`, async ({
			page
		}) => {
			await stubMapData(page);
			await saveLanguage(page, language);
			await page.goto('/supporters');

			await expect(page.locator('#sponsors article a[href^="mailto:"]')).toHaveText(
				tierLinks(language),
				{ timeout: 30000 }
			);
			await expect(
				page
					.locator('#pleb-supporters')
					.getByText(locale(language).supporters.individual.poweredBy, { exact: true })
			).toBeVisible();
		});
	}
});
