import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import {
	expectNotRemounted,
	locale,
	saveLanguage,
	stubCaptcha,
	stubMapData,
	switchToEnglish
} from './helpers';

const PAGE = '/communities/add';

// Both breadcrumb texts differ from the English ones in French. In German the
// first one is "Communities" too, so it would not show a stale breadcrumb.
const LANGUAGE = 'fr';

const crumbTexts = (language: string) => {
	const { addCommunityForm } = locale(language);
	return [addCommunityForm.breadcrumbCommunities, addCommunityForm.breadcrumbAdd];
};

const addForm = (page: Page) => page.locator('#add-community');

// The breadcrumbs have no id; they are the block right above the heading
const crumbs = (page: Page) =>
	addForm(page).locator('xpath=preceding-sibling::div[1]').getByRole('link');

test.describe('Add Community — breadcrumbs', () => {
	// The prod build's service worker hides the data requests from page.route
	test.use({ serviceWorkers: 'block' });

	test.beforeEach(async ({ page }) => {
		await stubMapData(page);
		await stubCaptcha(page);
	});

	test('are in the app language', async ({ page }) => {
		await saveLanguage(page, LANGUAGE);
		await page.goto(PAGE);

		await expect(crumbs(page)).toHaveText(crumbTexts(LANGUAGE), { timeout: 30000 });
	});

	test('change with the language on the open page', async ({ page }) => {
		await saveLanguage(page, LANGUAGE);
		await page.goto(PAGE);
		await expect(crumbs(page)).toHaveText(crumbTexts(LANGUAGE), { timeout: 30000 });

		await switchToEnglish(page, LANGUAGE, addForm(page));

		await expect(crumbs(page)).toHaveText(crumbTexts('en'));
		await expectNotRemounted(addForm(page));
	});

	test('follow ?language= on a first visit', async ({ page }) => {
		await page.goto(`${PAGE}?language=${LANGUAGE}`);

		await expect(crumbs(page)).toHaveText(crumbTexts(LANGUAGE), { timeout: 30000 });
	});
});
