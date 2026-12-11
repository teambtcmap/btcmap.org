import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { locale, saveLanguage } from './helpers';

// The place hero has Save and "View on main map" over the map preview. Where
// the link label is long (ru, bg, it) and the hero is narrow (a phone, or its
// 360px column on desktop), the link covered Save, and a tap there opened the
// map. The place comes from the real API: the page is loaded on the server.
const PLACE = 1128;
// The deleted place of deleted-merchant.spec.ts: its hero has no Save
const DELETED_PLACE = 7361;
// The link sits 0.75rem inside the hero's 1px border
const LINK_RIGHT = 13;
// One line of text and py-1.5: Save (text-sm), the link (text-xs, 1px border)
const SAVE_HEIGHT = 32;
const LINK_HEIGHT = 30;
// The arrow after the link label (w-3)
const ARROW_WIDTH = 12;

async function openHero(page: Page, language: string, place: number) {
	await saveLanguage(page, language);
	await page.goto(`/merchant/${place}`);
	const link = page.getByRole('link', { name: locale(language).info.viewOnMainMap, exact: true });
	await expect(link).toBeVisible({ timeout: 30000 });
	const hero = link.locator('xpath=ancestor::section[1]');
	return { hero, link, save: hero.locator('button[aria-pressed]') };
}

async function box(locator: Locator) {
	const found = await locator.boundingBox();
	if (!found) throw new Error('not on the page');
	return found;
}

test.describe('Place hero: Save and the map link', () => {
	for (const [language, width] of [
		['ru', 320],
		['it', 320],
		['it', 360],
		['bg', 360],
		['it', 1280]
	] as const) {
		test(`stay apart in ${language} at ${width}px`, async ({ page }) => {
			await page.setViewportSize({ width, height: 900 });
			const { hero, link, save } = await openHero(page, language, PLACE);

			const s = await box(save);
			const l = await box(link);
			const h = await box(hero);
			expect(l.x - (s.x + s.width)).toBeGreaterThanOrEqual(8);
			expect(h.x + h.width - (l.x + l.width)).toBeCloseTo(LINK_RIGHT, 0);
			// The link label wraps; Save keeps its labels on one line, the link its arrow
			expect(s.height).toBeCloseTo(SAVE_HEIGHT, 0);
			expect((await box(link.locator('svg'))).width).toBeCloseTo(ARROW_WIDTH, 0);
			// A tap on Save reaches Save, not the link over it
			await save.click({ trial: true, timeout: 5000 });
		});
	}

	test('both keep their size where they fit (en, 390px)', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 900 });
		const { hero, link, save } = await openHero(page, 'en', PLACE);

		const s = await box(save);
		const l = await box(link);
		const h = await box(hero);
		expect(s.height).toBeCloseTo(SAVE_HEIGHT, 0);
		expect(l.height).toBeCloseTo(LINK_HEIGHT, 0);
		expect(h.x + h.width - (l.x + l.width)).toBeCloseTo(LINK_RIGHT, 0);
	});

	test('the link stays at the right on a deleted place', async ({ page }) => {
		const { hero, link, save } = await openHero(page, 'en', DELETED_PLACE);
		await expect(save).toHaveCount(0);

		const l = await box(link);
		const h = await box(hero);
		expect(h.x + h.width - (l.x + l.width)).toBeCloseTo(LINK_RIGHT, 0);
	});
});
