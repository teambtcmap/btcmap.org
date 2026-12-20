import { expect, test } from '@playwright/test';

import { descriptionAtFocus, ERROR_RED, fulfillJson, recordDescriptionAtFocus } from './helpers';

// The signup password states its length rule up front and a too-short one
// is marked inline (#1411), like add-location's payment group (#1397):
// the rule's own line turns into the error. No "Please lengthen this
// text" bubble. The account endpoint is intercepted, so nothing is
// created on production.
const RULE = 'Use at least 8 characters.';
const ERROR = 'Use at least 8 characters to continue.';

test.describe('Signup — inline validation', () => {
	test('a too-short password is marked on the field, not by the browser', async ({
		page
	}) => {
		let posts = 0;
		await page.route('**/v4/users**', async (route) => {
			posts++;
			await route.abort();
		});
		await page.goto('/signup');

		// Exact: the eye button's name, "Show password", contains it too
		const password = page.getByLabel('Password', { exact: true });
		await expect(password).toBeVisible();
		await expect(page.locator('form:has(#signup-password)')).toHaveAttribute(
			'novalidate',
			''
		);
		// The rule is the field's description before anyone submits, and it
		// sits where every form's messages sit: under the label, above the
		// field.
		await expect(password).toHaveAccessibleDescription(RULE);
		const label = page.locator('label[for="signup-password"]');
		const rule = page.locator('#signup-password-rule');
		const underLabel = async () => {
			const [l, r, p] = await Promise.all([
				label.boundingBox(),
				rule.boundingBox(),
				password.boundingBox()
			]);
			return r!.y >= l!.y + l!.height && r!.y + r!.height <= p!.y;
		};
		expect(await underLabel()).toBe(true);

		await page.getByLabel('Username').fill('satoshi');
		await password.fill('short');
		await recordDescriptionAtFocus(password);
		await page.getByRole('button', { name: 'Create account' }).click();

		await expect(password).toBeFocused();
		await expect(password).toHaveAttribute('aria-invalid', 'true');
		await expect(password).toHaveAccessibleDescription(ERROR);
		expect(await descriptionAtFocus(page)).toBe(ERROR);
		await expect(password).toHaveCSS('border-top-color', ERROR_RED);
		await expect(password).toHaveCSS('outline-color', ERROR_RED);
		// The error is that same line, still under the label.
		await expect(rule).toHaveText(ERROR);
		expect(await underLabel()).toBe(true);
		expect(posts).toBe(0);

		// Still short: the error stays; long enough: the rule line returns.
		await password.fill('shorter');
		await expect(password).toHaveAccessibleDescription(ERROR);
		await password.fill('long enough');
		await expect(password).not.toHaveAttribute('aria-invalid', 'true');
		await expect(password).toHaveAccessibleDescription(RULE);
		expect(posts).toBe(0);
	});

	// The API's rule for new names (#1799): told up front, checked by the
	// API, and its 400 turns the rule line into the error. The answer is
	// faked, so nothing is created on production.
	test('a name the API refuses for its characters is marked on the field', async ({
		page
	}) => {
		const USERNAME_RULE = 'Letters A–Z, numbers and _ only. Saved in lowercase.';
		const USERNAME_ERROR = 'Only letters A–Z, numbers and _ are allowed.';
		await page.route('**/v4/users', (route) =>
			fulfillJson(
				route,
				{ code: 'invalid_input', message: 'username may only contain a-z, A-Z, 0-9 and _' },
				400
			)
		);
		await page.goto('/signup');

		const username = page.locator('#signup-username');
		await expect(username).toBeVisible();
		await expect(username).toHaveAttribute('autocapitalize', 'none');
		await expect(username).toHaveAccessibleDescription(USERNAME_RULE);

		await username.fill('satoshi-1');
		await page.getByLabel('Password', { exact: true }).fill('long enough');
		await recordDescriptionAtFocus(username);
		await page.getByRole('button', { name: 'Create account' }).click();

		await expect(username).toBeFocused();
		await expect(username).toHaveAttribute('aria-invalid', 'true');
		await expect(username).toHaveAccessibleDescription(USERNAME_ERROR);
		// The error is on screen when focus lands, not the rule it replaces
		expect(await descriptionAtFocus(page)).toBe(USERNAME_ERROR);
		await expect(page.locator('#signup-username-rule')).toHaveText(USERNAME_ERROR);
		await expect(username).toHaveCSS('border-top-color', ERROR_RED);

		// An edit answers it: the rule line returns
		await username.fill('satoshi_1');
		await expect(username).not.toHaveAttribute('aria-invalid', 'true');
		await expect(username).toHaveAccessibleDescription(USERNAME_RULE);
	});
});
