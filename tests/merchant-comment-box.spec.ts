import { expect, test } from '@playwright/test';

import { checkForConsoleErrors, fulfillJson, setupConsoleErrorCollection } from './helpers';

// The hint under the place page's comment box (#1793). Merchant 1128 ("Maia")
// is the same live place merchant-comment-permalink.spec.ts uses; the box and
// its hint show whether or not it has comments.
const MERCHANT_URL = '/merchant/1128';
const SIGNED_OUT = 'Comments are anonymous. Sign in to post under your name.';
const FEE = 'We collect a small fee in sats as a spam protection measure.';

test.describe('Merchant page — comment box hint', () => {
	test.beforeEach(async ({ page }) => {
		setupConsoleErrorCollection(page);
	});

	test.afterEach(async ({ page }) => {
		checkForConsoleErrors(page);
	});

	// The box is the comment field itself (#1793)
	const commentBox = (page: import('@playwright/test').Page) =>
		page.getByPlaceholder('Share how paying went…');

	test('signed out, the hint says comments are anonymous, and the fee', async ({ page }) => {
		await page.goto(MERCHANT_URL);
		const hint = page.getByText(FEE).first();
		await expect(commentBox(page)).toBeVisible();
		await expect(hint).toBeVisible();
		await expect(hint).toContainText(SIGNED_OUT);
	});

	test('signed in, the hint gives only the fee', async ({ page }) => {
		await page.addInitScript(() => {
			localStorage.setItem(
				'btcmap_session',
				JSON.stringify({
					username: 'satoshi',
					token: 'test-token',
					savedPlaces: [],
					savedAreas: [],
					npub: null
				})
			);
		});
		// The signed-in calls, kept off the real API (the test token would get 401s)
		await page.route(/\/v4\/(users\/me(\/.*)?|places\/saved|areas\/saved)(\?.*)?$/, (route) =>
			fulfillJson(
				route,
				/\/v4\/users\/me(\?.*)?$/.test(route.request().url())
					? { id: 3, name: 'satoshi', display_name: 'Satoshi N.', roles: ['user'] }
					: []
			)
		);
		await page.goto(MERCHANT_URL);
		const hint = page.getByText(FEE).first();
		await expect(commentBox(page)).toBeVisible();
		await expect(hint).toBeVisible();
		await expect(page.getByText(SIGNED_OUT)).toHaveCount(0);
	});
});
