import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { locale, saveLanguage } from './helpers';

// The place hero has Save and "Open map" over the map preview. Where the link
// label was long (ru, bg, it) and the hero narrow (a phone, or its 360px
// column on desktop), the link covered Save, and a tap there opened the map.
// The place comes from the real API: the page is loaded on the server, where
// page.route does not reach.
const PLACE = 1128;
// The deleted place of deleted-merchant.spec.ts, whose hero has no Save.
// WARNING: as there, these tests depend on place 7361 staying in the API with
// deleted_at set. If it is purged, use another deleted place.
const DELETED_PLACE = 7361;
// gap-2 between Save and the link
const MIN_GAP = 8;
// The ru label before #1730, long enough to wrap at 320px
const LONG_LABEL = 'Посмотреть на основной карте';
// The it unsave label before #1730, words that Save could wrap
const LONG_SAVE_LABEL = 'Rimuovi dai salvati';

async function openHero(page: Page, language: string, place: number) {
	await saveLanguage(page, language);
	await page.goto(`/merchant/${place}`);
	// Found by its target, so the layout checks also run on a build with the old label
	const link = page.locator('section a[href^="/map?merchant="]').first();
	await expect(link).toBeVisible({ timeout: 30000 });
	await expect(page.locator('html')).toHaveAttribute('lang', language);
	const hero = link.locator('xpath=ancestor::section[1]');
	return { hero, link, save: hero.locator('button[aria-pressed]'), arrow: link.locator('svg') };
}

async function box(locator: Locator) {
	const found = await locator.boundingBox();
	if (!found) throw new Error('not on the page');
	return found;
}

// How far the element is from the top, right and left edges of the hero
async function insets(hero: Locator, element: Locator) {
	const heroBox = await box(hero);
	const elementBox = await box(element);
	return {
		top: elementBox.y - heroBox.y,
		right: heroBox.x + heroBox.width - (elementBox.x + elementBox.width),
		left: elementBox.x - heroBox.x
	};
}

// The height of the element with its text on one line: line height, padding
// and border, from its own styles
const oneLineHeight = (element: Locator) =>
	element.evaluate((node) => {
		const style = getComputedStyle(node);
		return (
			['lineHeight', 'paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'] as const
		).reduce((sum, property) => sum + Number.parseFloat(style[property]), 0);
	});

// The element's width outside the row: a copy of it on its own
const widthAlone = (element: Locator) =>
	element.evaluate((node) => {
		const copy = node.cloneNode(true) as Element;
		document.body.append(copy);
		const width = copy.getBoundingClientRect().width;
		copy.remove();
		return width;
	});

// Where the link's content ends: its right edge minus its padding and border
const linkContentRight = (link: Locator) =>
	link.evaluate((node) => {
		const style = getComputedStyle(node);
		return (
			node.getBoundingClientRect().right -
			Number.parseFloat(style.paddingRight) -
			Number.parseFloat(style.borderRightWidth)
		);
	});

type Hero = Awaited<ReturnType<typeof openHero>>;

async function expectSideBySide({ hero, link, save, arrow }: Hero) {
	const saveBox = await box(save);
	const linkBox = await box(link);
	const arrowBox = await box(arrow);
	expect(linkBox.x - (saveBox.x + saveBox.width)).toBeGreaterThanOrEqual(MIN_GAP);
	// The link as far in from the right edge as Save is from the left edge
	expect((await insets(hero, link)).right).toBeCloseTo((await insets(hero, save)).left, 0);
	// Save keeps its labels on one line
	expect(saveBox.height).toBeCloseTo(await oneLineHeight(save), 0);
	// The arrow keeps its width, inside the link's padding
	expect(arrowBox.width).toBeCloseTo(await widthAlone(arrow), 0);
	expect(arrowBox.x + arrowBox.width).toBeLessThanOrEqual((await linkContentRight(link)) + 0.5);
	// A tap on Save reaches Save, not the link
	await save.click({ trial: true, timeout: 5000 });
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
			const opened = await openHero(page, language, PLACE);
			await expectSideBySide(opened);
			await expect(opened.link).toHaveText(locale(language).info.openMap);
		});
	}

	test('a label too long for one line wraps beside Save (ru, 320px)', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 900 });
		const opened = await openHero(page, 'ru', PLACE);
		await opened.link.evaluate((node, label) => {
			const text = [...node.childNodes].find((child) => child.nodeType === Node.TEXT_NODE);
			if (text) text.textContent = label;
		}, LONG_LABEL);

		expect((await box(opened.link)).height).toBeGreaterThan(await oneLineHeight(opened.link));
		await expectSideBySide(opened);
	});

	test('a long Save label stays on one line, the link wraps (it, 320px)', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 900 });
		const opened = await openHero(page, 'it', PLACE);
		// Save keeps the width of its longer label, the hidden one
		await opened.save.evaluate((node, label) => {
			const labels = node.querySelectorAll('span.grid > span');
			const unsave = labels.item(labels.length - 1);
			if (unsave) unsave.textContent = label;
		}, LONG_SAVE_LABEL);

		expect((await box(opened.link)).height).toBeGreaterThan(await oneLineHeight(opened.link));
		await expectSideBySide(opened);
	});

	// it at 320px: with "Rimuovi dai salvati" as its other label, Save was too
	// wide for the link to stay on one line
	for (const [language, width] of [
		['en', 390],
		['it', 320]
	] as const) {
		test(`both keep their size where they fit (${language}, ${width}px)`, async ({ page }) => {
			await page.setViewportSize({ width, height: 900 });
			const { hero, link, save } = await openHero(page, language, PLACE);

			expect((await box(save)).height).toBeCloseTo(await oneLineHeight(save), 0);
			expect((await box(link)).height).toBeCloseTo(await oneLineHeight(link), 0);
			expect((await insets(hero, link)).right).toBeCloseTo((await insets(hero, save)).left, 0);
		});
	}

	test('the link stays at the right on a deleted place', async ({ page }) => {
		const { hero, link, save } = await openHero(page, 'en', DELETED_PLACE);
		await expect(save).toHaveCount(0);

		// No Save to compare with: as far in from the right edge as from the top
		const linkInsets = await insets(hero, link);
		expect(linkInsets.right).toBeCloseTo(linkInsets.top, 0);
	});
});
