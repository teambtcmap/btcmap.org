import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { ApiLeaderboardArea } from '#lib/types.js';
import { expectNotRemounted, locale, saveLanguage, stubMapData, switchToEnglish } from './helpers';

test.describe('Leaderboard pages', () => {
	test('communities leaderboard loads data when accessed directly', async ({ page }) => {
		// Navigate directly to the leaderboard (cold start, no prior data)
		await page.goto('/communities/leaderboard');

		// Wait for the table to load with data (gold medal in first position cell)
		// This confirms the data sync completed and table rendered
		await expect(page.getByRole('cell', { name: '🥇' })).toBeVisible({ timeout: 30000 });

		// Verify the header is present
		await expect(page.getByRole('heading', { name: /Community Leaderboard/ })).toBeVisible();
	});

	test('countries leaderboard loads data when accessed directly', async ({ page }) => {
		// Navigate directly to the leaderboard (cold start, no prior data)
		await page.goto('/countries/leaderboard');

		// Wait for the table to load with data (gold medal in first position cell)
		// This confirms the data sync completed and table rendered
		await expect(page.getByRole('cell', { name: '🥇' })).toBeVisible({ timeout: 30000 });

		// Verify the header is present (i18n: countries.leaderboardHero = "Top Countries")
		await expect(page.getByRole('heading', { name: /Top Countries/ })).toBeVisible();
	});
});

// Some of the places verified, and none of them: 0% is a percentage too
const AREAS: ApiLeaderboardArea[] = [
	{
		id: 1,
		alias: 'mt',
		name: 'Malta',
		icon: '/images/bitcoin.svg',
		places_total: 8,
		places_verified_1y: 6,
		grade: 4
	},
	{
		id: 2,
		alias: 'cy',
		name: 'Cyprus',
		icon: '/images/bitcoin.svg',
		places_total: 5,
		places_verified_1y: 0,
		grade: 1
	}
];

const GRADES = [
	{ stars: '★★★★☆', grade: '4', percentage: '75.0' },
	{ stars: '★☆☆☆☆', grade: '1', percentage: '0.0' }
];

const starsOf = (page: Page, stars: string) =>
	page.getByRole('table').getByText(stars, { exact: true });

// The label and the tooltip of the stars. The tooltip opens on hover, and
// there is exactly one: an old one that stays would open along with it.
async function expectGradeTexts(page: Page, language: string) {
	const { ariaLabelWithPercentage, upToDate } = locale(language).gradeDisplay;

	for (const { stars, grade, percentage } of GRADES) {
		await expect(starsOf(page, stars)).toHaveAccessibleName(
			ariaLabelWithPercentage.replace('{grade}', grade).replace('{percentage}', percentage),
			{ timeout: 30000 }
		);
		await starsOf(page, stars).hover();
		await expect(page.getByRole('tooltip')).toHaveText([
			upToDate.replace('{percentage}', percentage)
		]);
	}
}

// The grade table of the "Grade" column, opened by its info button: the
// column headers, and each grade as stars with a label (#1705)
async function expectGradeTable(page: Page, language: string) {
	const texts = locale(language);
	await page.getByRole('button', { name: texts.areaLeaderboard.gradeTooltipInfo }).hover();
	const table = page.getByRole('tooltip').getByRole('table');
	await expect(table.getByRole('columnheader')).toHaveText([
		texts.gradeTable.upToDate,
		texts.areaLeaderboard.grade
	]);
	const stars = table.getByRole('img');
	await expect(stars).toHaveText(['★★★★★', '★★★★☆', '★★★☆☆', '★★☆☆☆', '★☆☆☆☆']);
	for (const [i, grade] of ['5', '4', '3', '2', '1'].entries()) {
		await expect(stars.nth(i)).toHaveAccessibleName(
			texts.gradeDisplay.ariaLabel.replace('{grade}', grade)
		);
	}
	await page.mouse.move(0, 0);
	await expect(page.getByRole('tooltip')).toHaveCount(0);
}

test.describe('Grades on the leaderboards', () => {
	// The prod build's service worker hides the data requests from page.route
	test.use({ serviceWorkers: 'block' });

	for (const areas of ['countries', 'communities']) {
		test(`the ${areas} show the grade texts in the app language, also after a switch`, async ({
			page
		}) => {
			await stubMapData(page);
			await page.route(`https://api.btcmap.org/v4/${areas}/top`, (route) =>
				route.fulfill({
					status: 200,
					contentType: 'application/json',
					body: JSON.stringify(AREAS)
				})
			);
			await saveLanguage(page, 'de');
			await page.goto(`/${areas}/leaderboard`);

			await expectGradeTexts(page, 'de');

			const stars = starsOf(page, GRADES[0].stars);
			await switchToEnglish(page, 'de', stars);

			await expectGradeTexts(page, 'en');
			await expectNotRemounted(stars);
		});

		test(`the grade table of the ${areas} is in the app language, also after a switch`, async ({
			page
		}) => {
			await stubMapData(page);
			await page.route(`https://api.btcmap.org/v4/${areas}/top`, (route) =>
				route.fulfill({
					status: 200,
					contentType: 'application/json',
					body: JSON.stringify(AREAS)
				})
			);
			await saveLanguage(page, 'de');
			await page.goto(`/${areas}/leaderboard`);
			await expect(starsOf(page, GRADES[0].stars)).toBeVisible({ timeout: 30000 });

			await expectGradeTable(page, 'de');

			const table = page.getByRole('table');
			await switchToEnglish(page, 'de', table);

			await expectGradeTable(page, 'en');
			await expectNotRemounted(table);
		});
	}
});
