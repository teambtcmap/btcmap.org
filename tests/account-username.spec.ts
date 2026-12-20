import type { Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { descriptionAtFocus, fulfillJson, recordDescriptionAtFocus } from './helpers';

// Renaming the account under the API's rule for new names (#1799): the rule
// line under the label turns into the error when the API refuses a name for
// its characters, as on signup. The rename is faked, so no account changes.
const RULE = 'Letters A–Z, numbers and _ only. Saved in lowercase.';
const ERROR = 'Only letters A–Z, numbers and _ are allowed.';
const REFUSAL = {
	code: 'invalid_input',
	message: 'username may only contain a-z, A-Z, 0-9 and _'
};

// Signed in as satoshi on /user/account; the rename answers through rename
async function openAccount(page: Page, rename: (route: Route) => Promise<void>) {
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
	await page.route('**/v4/users/me/username', rename);
	await page.goto('/user/account');
	const username = page.locator('#account-username');
	await expect(username).toBeVisible({ timeout: 30000 });
	await expect(username).toHaveAccessibleDescription(RULE);
	return {
		username,
		save: page.locator('form:has(#account-username) button[type="submit"]')
	};
}

test.describe('Account — username rule', () => {
	test('a name the API refuses for its characters is marked on the field', async ({
		page
	}) => {
		const { username, save } = await openAccount(page, (route) =>
			fulfillJson(route, REFUSAL, 400)
		);

		await username.fill('satoshi-1');
		await recordDescriptionAtFocus(username);
		await save.click();

		await expect(username).toBeFocused();
		await expect(username).toHaveAttribute('aria-invalid', 'true');
		await expect(username).toHaveAccessibleDescription(ERROR);
		// Screen readers read the description as focus lands: the error has
		// to be on screen by then, not the rule it replaces
		expect(await descriptionAtFocus(page)).toBe(ERROR);
	});

	test('a refusal that arrives after an edit leaves the new name alone', async ({
		page
	}) => {
		let release = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const { username, save } = await openAccount(page, async (route) => {
			await held;
			await fulfillJson(route, REFUSAL, 400);
		});

		await username.fill('satoshi-1');
		await save.click();
		await expect(save).toHaveText('Saving…');
		// The user fixes the name while the request for the old one runs
		await username.fill('satoshi_1');
		release();
		await expect(save).toHaveText('Save username');

		await expect(username).not.toHaveAttribute('aria-invalid', 'true');
		await expect(username).toHaveAccessibleDescription(RULE);
	});
});
