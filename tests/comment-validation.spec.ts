import { expect, test } from '@playwright/test';

import { descriptionAtFocus, ERROR_RED, recordDescriptionAtFocus } from './helpers';

// The merchant page's comment box reports an empty comment inline
// (#1410), the #1404 way, instead of a toast, and hands a typed one to the
// comment form (#1793). The merchant comes from the
// real API (as in merchant-comment-permalink.spec.ts); the comment
// endpoint is intercepted so nothing can mint an invoice on production.
const MERCHANT = '/merchant/1128';
const MESSAGE = 'Write your comment first.';

test.describe('Merchant comment — inline validation', () => {
	test('an empty or blank comment is marked on the field, not toasted', async ({
		page
	}) => {
		let posts = 0;
		await page.route('**/v4/place-comments', async (route) => {
			posts++;
			await route.abort();
		});
		await page.goto(MERCHANT);

		// The box on the page is the field itself
		const comment = page.locator('#comment-box');
		await expect(comment).toBeVisible({ timeout: 30000 });
		await expect(comment).toHaveAccessibleName('Your comment');
		await expect(page.locator('form:has(textarea)')).toHaveAttribute('novalidate', '');

		for (const value of ['', '   ']) {
			await comment.fill(value);
			await recordDescriptionAtFocus(comment);
			await page.getByRole('button', { name: 'Comment', exact: true }).click();

			await expect(comment).toBeFocused();
			await expect(comment).toHaveAttribute('aria-invalid', 'true');
			await expect(comment).toHaveAccessibleDescription(MESSAGE);
			expect(await descriptionAtFocus(page)).toBe(MESSAGE);
			await expect(comment).toHaveCSS('border-top-color', ERROR_RED);
			await expect(comment).toHaveCSS('outline-color', ERROR_RED);
			// One-shot read: a retrying check would wait out a toast.
			expect(await page.locator('[data-sonner-toast]').count()).toBe(0);
		}

		const text = 'Great coffee, paid over Lightning';
		await comment.fill(text);
		await expect(comment).not.toHaveAttribute('aria-invalid', 'true');
		await expect(page.getByText(MESSAGE)).toBeHidden();

		// Comment opens the form with the text in it; closing gives it back
		await page.getByRole('button', { name: 'Comment', exact: true }).click();
		const dialog = page.getByRole('dialog', { name: 'Add Comment' });
		await expect(dialog.getByLabel('Your comment')).toHaveValue(text);
		await dialog.getByLabel('Your comment').fill(`${text}!`);
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(comment).toHaveValue(`${text}!`);
		expect(posts).toBe(0);
	});
});
