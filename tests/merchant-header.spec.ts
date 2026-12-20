import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { locale, saveLanguage } from './helpers';

// Save sits in the page header beside the name, and "Open map" alone on the
// map card (#1793). Before the split both shared the map overlay, where a
// long link label (ru, bg, it) covered Save. These checks keep each one whole
// in the narrowest languages and widths.
// The place comes from the real API: the page is loaded on the server, where
// page.route does not reach.
const PLACE = 1128;
// The deleted place of deleted-merchant.spec.ts, whose header has no Save.
// WARNING: as there, these tests depend on place 7361 staying in the API with
// deleted_at set. If it is purged, use another deleted place.
const DELETED_PLACE = 7361;
// The ru label before #1730, long enough to wrap at 320px
const LONG_LABEL = 'Посмотреть на основной карте';
// The it unsave label before #1730, words that Save could wrap
const LONG_SAVE_LABEL = 'Rimuovi dai salvati';

async function openPlace(page: Page, language: string, place: number) {
	await saveLanguage(page, language);
	await page.goto(`/merchant/${place}`);
	// Found by its target, so the layout checks also run on a build with the old label
	const link = page.locator('section a[href^="/map?merchant="]').first();
	await expect(link).toBeVisible({ timeout: 30000 });
	await expect(page.locator('html')).toHaveAttribute('lang', language);
	const card = link.locator('xpath=ancestor::section[1]');
	const header = page.locator('header:has(h1)');
	return {
		card,
		link,
		header,
		name: header.locator('h1'),
		save: header.locator('button[aria-pressed]'),
		arrow: link.locator('svg')
	};
}

async function box(locator: Locator) {
	const found = await locator.boundingBox();
	if (!found) throw new Error('not on the page');
	return found;
}

// How far the element is from the top, right and left edges of the container
async function insets(container: Locator, element: Locator) {
	const outer = await box(container);
	const inner = await box(element);
	return {
		top: inner.y - outer.y,
		right: outer.x + outer.width - (inner.x + inner.width),
		left: inner.x - outer.x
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

type Opened = Awaited<ReturnType<typeof openPlace>>;

// The link at the card's top right, as far in from the right as from the
// top, and inside the card on the left; its arrow keeps its width
async function expectLinkInCard({ card, link, arrow }: Opened) {
	const linkInsets = await insets(card, link);
	expect(linkInsets.right).toBeCloseTo(linkInsets.top, 0);
	expect(linkInsets.left).toBeGreaterThanOrEqual(linkInsets.top - 0.5);
	const arrowBox = await box(arrow);
	expect(arrowBox.width).toBeCloseTo(await widthAlone(arrow), 0);
	expect(arrowBox.x + arrowBox.width).toBeLessThanOrEqual((await linkContentRight(link)) + 0.5);
}

// Save keeps its label on one line, right of the name, inside the header
async function expectSaveBesideName({ header, name, save }: Opened) {
	const saveBox = await box(save);
	expect(saveBox.height).toBeCloseTo(await oneLineHeight(save), 0);
	const nameBox = await box(name);
	expect(saveBox.x).toBeGreaterThanOrEqual(nameBox.x + nameBox.width);
	expect((await insets(header, save)).right).toBeGreaterThanOrEqual(-0.5);
	await save.click({ trial: true, timeout: 5000 });
}

test.describe('Place header and map card: Save and the map link', () => {
	for (const [language, width] of [
		['ru', 320],
		['it', 320],
		['it', 360],
		['bg', 360],
		['it', 1280]
	] as const) {
		test(`stay whole in ${language} at ${width}px`, async ({ page }) => {
			await page.setViewportSize({ width, height: 900 });
			const opened = await openPlace(page, language, PLACE);
			await expectLinkInCard(opened);
			await expectSaveBesideName(opened);
			await expect(opened.link).toHaveText(locale(language).info.openMap);
		});
	}

	test('a label too long for one line wraps inside the card (ru, 320px)', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 900 });
		const opened = await openPlace(page, 'ru', PLACE);
		// Long enough to wrap even beside nothing
		await opened.link.evaluate((node, label) => {
			const text = [...node.childNodes].find((child) => child.nodeType === Node.TEXT_NODE);
			if (text) text.textContent = `${label} ${label}`;
		}, LONG_LABEL);

		expect((await box(opened.link)).height).toBeGreaterThan(await oneLineHeight(opened.link));
		await expectLinkInCard(opened);
	});

	test('a long Save label stays on one line (it, 320px)', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 900 });
		const opened = await openPlace(page, 'it', PLACE);
		// Save keeps the width of its longer label, the hidden one
		await opened.save.evaluate((node, label) => {
			const labels = node.querySelectorAll('span.grid > span');
			const unsave = labels.item(labels.length - 1);
			if (unsave) unsave.textContent = label;
		}, LONG_SAVE_LABEL);

		await expectSaveBesideName(opened);
	});

	test('the link stays at the right on a deleted place', async ({ page }) => {
		const opened = await openPlace(page, 'en', DELETED_PLACE);
		await expect(opened.save).toHaveCount(0);
		await expectLinkInCard(opened);
	});
});

// Phone: a place with photos leads with them, and the map card follows the
// actions as a strip with the address (#1779). The server counts the photos,
// where page.route doesn't reach, so these use real places.
// WARNING: 11274 (Friedel Richter) must keep its community photos, 1128 have
// none. If that changes, pick other places.
const PLACE_WITH_PHOTOS = 11274;

test.describe('Place page on the phone: photos lead, the map follows', () => {
	test('photos above the header and the map strip below the actions (en, 390px)', async ({
		page
	}) => {
		await page.setViewportSize({ width: 390, height: 900 });
		const { card, header } = await openPlace(page, 'en', PLACE_WITH_PHOTOS);
		const navigate = page.getByRole('link', { name: locale('en').merchant.navigate });
		const photos = page.getByRole('region', {
			name: locale('en').placePhotos.title,
			exact: true
		});

		expect((await box(photos)).y).toBeLessThan((await box(header)).y);
		expect((await box(card)).y).toBeGreaterThan((await box(navigate)).y);
		await expect(card.getByText(locale('en').merchant.address)).toBeVisible();
	});

	test('without photos the map stays on top (en, 390px)', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 900 });
		const { card, header } = await openPlace(page, 'en', PLACE);

		expect((await box(card)).y).toBeLessThan((await box(header)).y);
		await expect(card.getByText(locale('en').merchant.address)).toBeHidden();
	});
});
