import { expect, test } from '@playwright/test';

import {
	checkForConsoleErrors,
	fulfillJson,
	setupConsoleErrorCollection,
	waitForMarkersToLoad
} from './helpers';

// The map drawer's comment box entry point (#1489). `POST /v4/place-comments`
// mints a real invoice, so it is always intercepted and aborted: these tests
// stop at the form and never reach the payment step.
const MERCHANT_URL = '/map?merchant=6556#15/53.55573/10.00825';

// `n` short lines of comment text
const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i}`).join('\n');

// Whether the text runs past the field, and the field lets it scroll
const scrolls = (field: import('@playwright/test').Locator) =>
	field.evaluate(
		(el) => el.scrollHeight > el.clientHeight + 1 && getComputedStyle(el).overflowY !== 'hidden'
	);

test.describe('Map drawer — add comment', () => {
	test.beforeEach(async ({ page }) => {
		setupConsoleErrorCollection(page);
	});

	test.afterEach(async ({ page }) => {
		checkForConsoleErrors(page);
	});

	// Opens the drawer for merchant 6556 with `count` comments on its record
	// and `comments` as the list the comments endpoint returns.
	const openDrawer = async (
		page: import('@playwright/test').Page,
		count: number,
		comments: {
			id: number;
			text: string;
			created_at: string;
			anonymous?: boolean;
			user_id?: number;
		}[]
	) => {
		await page.route('**/v4/places/*/comments', async (route) => {
			await fulfillJson(route, comments);
		});
		// The details request carries ?fields=, which a glob without a query
		// doesn't match
		await page.route(
			(url) => url.pathname.endsWith('/v4/places/6556'),
			async (route) => {
				const response = await route.fetch();
				const json = await response.json();
				json.comments = count;
				json.deleted_at = null;
				await route.fulfill({ response, json });
			}
		);
		await page.goto(MERCHANT_URL, { waitUntil: 'load' });
		await waitForMarkersToLoad(page);
		const drawer = page.locator('[role="dialog"]');
		await expect(drawer).toBeVisible({ timeout: 15000 });
		return drawer;
	};

	test('a place without comments shows the empty state and the entry point', async ({ page }) => {
		const drawer = await openDrawer(page, 0, []);
		await expect(drawer.getByText('No comments yet.')).toBeVisible({ timeout: 10000 });
		await expect(drawer.getByRole('button', { name: 'Share how paying went' })).toBeVisible();
	});

	test('the form opens over the drawer; Escape closes only the form', async ({ page }) => {
		let posts = 0;
		await page.route('**/v4/place-comments', async (route) => {
			posts++;
			await route.abort();
		});
		const drawer = await openDrawer(page, 1, [
			{ id: 1, text: 'Great place!', created_at: '2025-01-15T12:00:00Z' }
		]);
		await expect(drawer.getByText('Great place!')).toBeVisible({ timeout: 10000 });

		const trigger = drawer.getByRole('button', { name: 'Share how paying went' });
		await trigger.click();

		const modal = page.getByRole('dialog', { name: 'Add Comment' });
		await expect(modal).toBeVisible();
		await expect(page.getByLabel('Your comment')).toBeFocused();

		// Tab stays inside the modal
		for (let i = 0; i < 6; i++) {
			await page.keyboard.press('Tab');
			expect(await modal.evaluate((el) => el.contains(document.activeElement))).toBe(true);
		}

		// Escape closes the form but not the drawer behind it, and focus returns
		await page.keyboard.press('Escape');
		await expect(modal).toBeHidden();
		await expect(drawer.getByText('Great place!')).toBeVisible();
		await expect(trigger).toBeFocused();

		// A second Escape now reaches the drawer
		await page.keyboard.press('Escape');
		await expect(drawer.getByText('Great place!')).toBeHidden();
		expect(posts).toBe(0);
	});

	test('posts the place id as a string, as the API requires', async ({ page }) => {
		// btcmap-api deserializes `place_id` as a String (PostPlaceCommentArgs), and
		// serde rejects a JSON number there. The drawer holds a numeric Place.id, so
		// it must convert; nothing else would notice, because every other test
		// aborts the request before it is parsed. Mocked: no real invoice is minted.
		let body: Record<string, unknown> | undefined;
		// The invoice step polls the status; keep it unpaid, off the real API
		await page.route('**/v4/invoices/*', async (route) => {
			await fulfillJson(route, { id: 'mock-invoice-id', status: 'unpaid' });
		});
		await page.route('**/v4/place-comments', async (route) => {
			body = route.request().postDataJSON();
			await fulfillJson(route, { invoice_id: 'mock-invoice-id', invoice: 'lnbc1mockinvoice' });
		});
		const drawer = await openDrawer(page, 0, []);
		await drawer.getByRole('button', { name: 'Share how paying went' }).click();
		await page.getByLabel('Your comment').fill('Great coffee, paid over Lightning');
		await page.getByRole('button', { name: 'Comment', exact: true }).click();

		await expect(page.getByText('Scan or click to pay with lightning')).toBeVisible();
		expect(body).toBeDefined();
		expect(body?.place_id).toBe('6556');
		expect(typeof body?.place_id).toBe('string');
		expect(body?.comment).toBe('Great coffee, paid over Lightning');
	});

	// Comment authors (#1764). The author is a stub (user 3, "Satoshi N."), and
	// so is their avatar (404, as for most accounts): no real account shows up.
	const stubAuthor = async (page: import('@playwright/test').Page) => {
		await page.route('**/v4/users/3', (route) =>
			fulfillJson(route, { id: 3, name: 'satoshi', display_name: 'Satoshi N.' })
		);
		await page.route('**/v4/users/3/avatar*', (route) =>
			fulfillJson(route, { message: 'User has no avatar' }, 404)
		);
	};

	test('a public comment shows its author; an anonymous one does not', async ({ page }) => {
		await stubAuthor(page);
		const drawer = await openDrawer(page, 2, [
			{
				id: 1,
				text: 'Great place!',
				anonymous: false,
				user_id: 3,
				created_at: '2025-01-15T12:00:00Z'
			},
			{ id: 2, text: 'Paid in sats', anonymous: true, created_at: '2025-01-16T12:00:00Z' }
		]);
		await expect(drawer.getByText('Great place!')).toBeVisible({ timeout: 10000 });
		await expect(drawer.getByText('Paid in sats')).toBeVisible();
		await expect(drawer.getByText('Satoshi N.')).toHaveCount(1);
	});

	// One public comment by user 3, the only card in the drawer
	const authoredComment = [
		{
			id: 1,
			text: 'Great place!',
			anonymous: false,
			user_id: 3,
			created_at: '2025-01-15T12:00:00Z'
		}
	];

	test('an author without a picture (404) gets the account icon', async ({ page }) => {
		await stubAuthor(page);
		const drawer = await openDrawer(page, 1, authoredComment);
		const card = drawer.locator('article', { hasText: 'Great place!' });
		await expect(card.getByText('Satoshi N.')).toBeVisible({ timeout: 10000 });
		await expect(card.locator('svg').first()).toBeVisible();
		await expect(card.locator('img')).toHaveCount(0);
	});

	test('an author with a picture gets it instead of the icon', async ({ page }) => {
		await page.route('**/v4/users/3', (route) =>
			fulfillJson(route, { id: 3, name: 'satoshi', display_name: 'Satoshi N.' })
		);
		await page.route('**/v4/users/3/avatar*', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'image/png',
				// A 1x1 transparent PNG
				body: Buffer.from(
					'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
					'base64'
				)
			})
		);
		const drawer = await openDrawer(page, 1, authoredComment);
		const card = drawer.locator('article', { hasText: 'Great place!' });
		await expect(card.locator('img')).toBeVisible({ timeout: 10000 });
		await expect(card.locator('svg')).toHaveCount(0);
	});

	// The author may well exist: a failed lookup names no one rather than
	// calling them anonymous
	test('an author whose lookup fails is neither named nor anonymous', async ({ page }) => {
		let lookups = 0;
		await page.route('**/v4/users/3', (route) => {
			lookups++;
			return fulfillJson(route, { message: 'Internal error' }, 500);
		});
		const drawer = await openDrawer(page, 1, authoredComment);
		const card = drawer.locator('article', { hasText: 'Great place!' });
		await expect(card).toBeVisible({ timeout: 10000 });
		await expect.poll(() => lookups).toBeGreaterThan(0);
		await expect(card.locator('[class*="animate-pulse"]')).toHaveCount(0);
		await expect(card.getByText('Anonymous')).toHaveCount(0);
		await expect(card.getByText('Satoshi N.')).toHaveCount(0);
	});

	test('signed in, the comment is public only when "Post as" is ticked', async ({ page }) => {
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
		await page.route('**/v4/invoices/*', async (route) => {
			await fulfillJson(route, { id: 'mock-invoice-id', status: 'unpaid' });
		});
		let body: Record<string, unknown> | undefined;
		await page.route('**/v4/place-comments', async (route) => {
			body = route.request().postDataJSON();
			await fulfillJson(route, { invoice_id: 'mock-invoice-id', invoice: 'lnbc1mockinvoice' });
		});
		const drawer = await openDrawer(page, 0, []);
		await drawer.getByRole('button', { name: 'Share how paying went' }).click();

		// The box shows once /v4/users/me confirms the user, and names them as
		// readers will see them: the display name
		const postAs = page.getByRole('checkbox', { name: 'Post as Satoshi N.' });
		await expect(postAs).toBeVisible();
		await expect(postAs).not.toBeChecked();
		await postAs.check();
		await page.getByLabel('Your comment').fill('Great coffee, paid over Lightning');
		await page.getByRole('button', { name: 'Comment', exact: true }).click();

		await expect(page.getByText('Scan or click to pay with lightning')).toBeVisible();
		expect(body?.anonymous).toBe(false);
	});

	// After a drag on the resize handle the user's height stands, and text
	// that doesn't fit still scrolls (#1793)
	test('a dragged comment field keeps its height and scrolls', async ({ page }) => {
		await page.route('**/v4/place-comments', async (route) => {
			await route.abort();
		});
		const drawer = await openDrawer(page, 0, []);
		await drawer.getByRole('button', { name: 'Share how paying went' }).click();
		const comment = page.getByLabel('Your comment');
		await expect(comment).toBeVisible();

		// Auto-grow has sized the field once: it sets an inline height
		await expect.poll(() => comment.evaluate((el) => el.style.height)).not.toBe('');
		// What the handle does: an inline height the field didn't set. The
		// field's transition-all animates it there
		const offsetHeight = () => comment.evaluate((el: HTMLTextAreaElement) => el.offsetHeight);
		const dragged = (await offsetHeight()) + 30;
		await comment.evaluate((el, h) => {
			el.style.height = `${h}px`;
		}, dragged);
		await expect.poll(offsetHeight).toBe(dragged);

		await comment.fill(lines(30));
		await expect.poll(() => scrolls(comment)).toBe(true);
		await expect.poll(offsetHeight).toBe(dragged);
	});

	// The mobile sheet traps focus while expanded and pulls anything that leaves
	// it back to its drag handle. The modal is portaled outside the sheet, so a
	// tap on its field used to lose focus at once and the keyboard never opened
	// (clicks still worked, which hid it). The desktop drawer has no such trap,
	// so this needs the phone viewport, real touch and a coarse pointer.
	test.describe('on a phone', () => {
		test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

		test('the comment field keeps focus when tapped, over the expanded sheet', async ({
			page
		}) => {
			await page.route('**/v4/place-comments', async (route) => {
				await route.abort();
			});
			await openDrawer(page, 0, []);

			// The trap only acts while the sheet is expanded
			await page.keyboard.press('ArrowUp');
			await expect(page.locator('[aria-controls="drawer-content"]')).toHaveAttribute(
				'aria-expanded',
				'true'
			);

			await page.getByRole('button', { name: 'Share how paying went' }).tap();
			const modal = page.getByRole('dialog', { name: 'Add Comment' });
			await expect(modal).toBeVisible();
			// Touch devices focus the dialog, not the field: no keyboard on open
			await expect(modal).toBeFocused();

			const comment = page.getByLabel('Your comment');
			await comment.tap();
			await expect(comment).toBeFocused();
			await page.keyboard.type('Paid with Lightning');
			await expect(comment).toHaveValue('Paid with Lightning');
		});

		// Phones have no resize handle, so the field grows with the text up to
		// six lines and only then scrolls inside (#1793)
		test('the comment field grows with the text, then scrolls', async ({ page }) => {
			await page.route('**/v4/place-comments', async (route) => {
				await route.abort();
			});
			await openDrawer(page, 0, []);
			// The collapsed sheet hides its content, the comment box with it
			await page.keyboard.press('ArrowUp');
			await expect(page.locator('[aria-controls="drawer-content"]')).toHaveAttribute(
				'aria-expanded',
				'true'
			);
			await page.getByRole('button', { name: 'Share how paying went' }).tap();
			const comment = page.getByLabel('Your comment');
			await expect(comment).toBeVisible();

			const height = () => comment.evaluate((el) => el.getBoundingClientRect().height);
			const lineHeight = await comment.evaluate((el) =>
				Number.parseFloat(getComputedStyle(el).lineHeight)
			);
			const start = await height();

			// 3 rows to start, so 4 lines add one line and 6 add three
			await comment.fill(lines(4));
			await expect.poll(height).toBeCloseTo(start + lineHeight, 0);
			await comment.fill(lines(6));
			await expect.poll(height).toBeCloseTo(start + 3 * lineHeight, 0);
			expect(await scrolls(comment)).toBe(false);

			// Past six, the height stays and the text scrolls inside
			await comment.fill(lines(20));
			await expect.poll(() => scrolls(comment)).toBe(true);
			await expect.poll(height).toBeCloseTo(start + 3 * lineHeight, 0);

			await comment.fill('');
			await expect.poll(height).toBe(start);
		});
	});
});
