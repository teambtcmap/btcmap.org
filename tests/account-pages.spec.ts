import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { ActivityItem } from '#lib/activity.js';

import { fulfillJson, saveLanguage, signedInWithSaved } from './helpers';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600000).toISOString();

// One event of each type, as GET /v4/activity lists them. The update has no
// mapper: a card names one only when it has it.
const ACTIVITY: ActivityItem[] = [
	{
		type: 'place_added',
		place_id: 10,
		place_name: 'Cafe Bitcoin',
		osm_user_id: 1,
		osm_user_name: 'satoshi',
		date: hoursAgo(1)
	},
	{ type: 'place_updated', place_id: 20, place_name: 'Bitcoin Bar', date: hoursAgo(2) },
	{
		type: 'place_deleted',
		place_id: 30,
		place_name: 'Old Shop',
		osm_user_id: 2,
		osm_user_name: 'hal',
		date: hoursAgo(3)
	},
	{
		type: 'place_commented',
		place_id: 10,
		place_name: 'Cafe Bitcoin',
		comment: 'Toller Kaffee',
		date: hoursAgo(4)
	},
	{
		type: 'place_boosted',
		place_id: 20,
		place_name: 'Bitcoin Bar',
		duration_days: 30,
		date: hoursAgo(5)
	}
];

// The feed answers with these events. Registered after signedInWithSaved, so
// it is tried first.
const stubActivity = (page: Page, events: ActivityItem[]) =>
	page.route(
		(url) => url.pathname === '/v4/activity',
		(route) => fulfillJson(route, events)
	);

// The feed fails to load
const stubActivityFailure = (page: Page) =>
	page.route(
		(url) => url.pathname === '/v4/activity',
		(route) => route.fulfill({ status: 500 })
	);

// The user menu, /user/saved, /user/activity and the prompt to save without an
// account in German (#1099). The texts are written out: a key missing from
// de.json falls back to English, and the check has to fail then.
test.describe('Account pages in the app language', () => {
	test.use({ serviceWorkers: 'block' });

	test('/user/saved and the user menu are in German', async ({ page }) => {
		await signedInWithSaved(page);
		await saveLanguage(page, 'de');
		await page.goto('/user/saved');

		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gespeichert', {
			timeout: 30000
		});
		await expect(
			page.getByRole('heading', { level: 2, name: 'Gebiete', exact: true })
		).toBeVisible();
		await expect(
			page.locator('a[href$="/country/de/merchants"]').locator('xpath=..').getByRole('button')
		).toHaveAttribute('aria-label', 'Deutschland entfernen');

		await page.locator('#user-menu-desktop-trigger').click();
		await expect(page.getByRole('link', { name: 'Gespeichert', exact: true })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Meine Aktivität', exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Abmelden', exact: true })).toBeVisible();
	});

	test('/user/activity is in German', async ({ page }) => {
		await signedInWithSaved(page);
		await saveLanguage(page, 'de');
		await page.goto('/user/activity');

		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meine Aktivität', {
			timeout: 30000
		});
		await expect(
			page.getByRole('combobox', {
				name: 'Aktivität nach gespeichertem Eintrag filtern',
				exact: true
			})
		).toBeVisible();
		// timeWindow is an ICU plural: the German "other" form, for 30 days
		await expect(page.getByText('Aktivität der letzten 30 Tage', { exact: true })).toBeVisible();
		for (const type of ['Hinzugefügt', 'Aktualisiert', 'Gelöscht', 'Kommentiert', 'Geboostet']) {
			await expect(page.getByRole('button', { name: new RegExp(`^${type}`) })).toBeVisible();
		}
	});

	test('the activity cards and their save buttons are in German', async ({ page }) => {
		await signedInWithSaved(page, [20]);
		await stubActivity(page, ACTIVITY);
		// Saving fails; the page's own GET of the saved places goes on as before
		let saves = 0;
		await page.route(
			(url) => url.pathname === '/v4/places/saved',
			(route) => {
				if (route.request().method() !== 'POST') return route.fallback();
				saves++;
				return route.fulfill({ status: 500 });
			}
		);
		await saveLanguage(page, 'de');
		await page.goto('/user/activity');

		// A line is put together from several areaActivity keys around the links
		for (const line of [
			'Cafe Bitcoin — erstellt von satoshi',
			'Bitcoin Bar — aktualisiert',
			'Old Shop — gelöscht von hal',
			'Cafe Bitcoin — "Toller Kaffee"',
			'Bitcoin Bar — geboostet für 30 Tage'
		]) {
			await expect(page.getByText(line, { exact: true })).toBeVisible({ timeout: 30000 });
		}

		// Cafe Bitcoin is not saved, Bitcoin Bar is; a deleted place has no button
		const save = page.getByRole('button', { name: 'Speichern', exact: true });
		await expect(save).toHaveCount(2);
		await expect(page.getByRole('button', { name: 'Entfernen', exact: true })).toHaveCount(2);

		await save.first().click();
		await expect(page.getByText('Speichern fehlgeschlagen', { exact: true })).toBeVisible();
		expect(saves).toBe(1);
	});

	test('the activity that fails to load says so in German', async ({ page }) => {
		await signedInWithSaved(page);
		await stubActivityFailure(page);
		await saveLanguage(page, 'de');
		await page.goto('/user/activity');

		const retry = page.getByRole('button', { name: 'Erneut versuchen', exact: true });
		await expect(page.locator('p', { has: retry })).toHaveText(
			'Aktivität konnte nicht geladen werden. Erneut versuchen',
			{ timeout: 30000 }
		);
	});

	// nl said "30 dagen geleden" ("30 days ago") for how long a boost lasts
	test('a boost lasts "voor 30 dagen" in Dutch', async ({ page }) => {
		await signedInWithSaved(page);
		await stubActivity(page, ACTIVITY);
		await saveLanguage(page, 'nl');
		await page.goto('/user/activity');

		await expect(
			page.getByText('Bitcoin Bar is geboost voor 30 dagen', { exact: true })
		).toBeVisible({ timeout: 30000 });
		await expect(page.getByText('Cafe Bitcoin — "Toller Kaffee"', { exact: true })).toBeVisible();
	});
});

// Signed out, Save opens a prompt to log in or sign up. The place and the area
// come from the real API: their pages are loaded on the server, where
// page.route does not reach.
test.describe('Saving without an account in the app language', () => {
	test('a place, and the comment button while the comment form is open', async ({ page }) => {
		// The form never sends: a comment would mint a real invoice
		await page.route('**/v4/place-comments', (route) => route.abort());
		await saveLanguage(page, 'de');
		await page.goto('/merchant/1128');

		await page.getByRole('button', { name: 'Speichern', exact: true }).click({ timeout: 30000 });
		const prompt = page.getByRole('dialog', { name: 'Diesen Ort speichern' });
		await expect(prompt).toContainText(
			'Melde dich bei deinem bestehenden Konto an oder erstelle ein neues, um deine gespeicherten Orte zu behalten.'
		);
		await page.keyboard.press('Escape');
		await expect(prompt).toBeHidden();

		// The page's box is the field: Kommentieren hands the text to the form
		await page.getByPlaceholder('Erzähl, wie das Bezahlen lief…').fill('Mit Lightning bezahlt');
		await page.getByRole('button', { name: 'Kommentieren', exact: true }).click();
		await expect(page.getByText('Kommentieren...', { exact: true })).toBeVisible();
	});

	test('an area', async ({ page }) => {
		test.setTimeout(90000);
		await saveLanguage(page, 'de');
		await page.goto('/country/za/merchants');

		await page.getByRole('button', { name: 'Speichern', exact: true }).click({ timeout: 30000 });
		await expect(page.getByRole('dialog', { name: 'Dieses Gebiet speichern' })).toContainText(
			'Melde dich bei deinem bestehenden Konto an oder erstelle ein neues, um deine gespeicherten Gebiete zu behalten.'
		);
	});
});
