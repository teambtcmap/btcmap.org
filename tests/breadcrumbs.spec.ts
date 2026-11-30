import type { Locator } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { locale, stubCaptcha, stubMapData } from './helpers';

// A phone, a tablet and the xl layout: the page has the header's side gutter
// in the first two and the centered 1200px column in the last
const WIDTHS = [390, 768, 1280];

const left = async (element: Locator) => (await element.boundingBox())?.x ?? NaN;

test.describe('Breadcrumbs', () => {
	// The prod build's service worker hides the data requests from page.route
	test.use({ serviceWorkers: 'block' });

	for (const width of WIDTHS) {
		test(`start at the left edge of the header logo (${width}px)`, async ({ page }) => {
			const { aria, addCommunityForm } = locale('en');
			await stubMapData(page);
			await stubCaptcha(page);
			await page.setViewportSize({ width, height: 844 });
			await page.goto('/communities/add');

			const logo = page.getByRole('banner').getByRole('img', { name: aria.logoAlt });
			const crumb = page.getByRole('main').getByRole('link').first();
			await expect(crumb).toHaveText(addCommunityForm.breadcrumbCommunities, {
				timeout: 30000
			});

			await expect.poll(async () => (await left(crumb)) - (await left(logo))).toBeCloseTo(0, 0);
		});
	}
});
