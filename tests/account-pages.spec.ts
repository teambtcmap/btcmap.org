import { expect, test } from '@playwright/test';

import { saveLanguage, signedInWithSavedAreas } from './helpers';

// The user menu, /user/saved and /user/activity in German (#1099). The texts
// are written out: a key missing from de.json falls back to English, and the
// check has to fail then.
test.describe('Account pages in the app language', () => {
	test.use({ serviceWorkers: 'block' });

	test('/user/saved and the user menu are in German', async ({ page }) => {
		await signedInWithSavedAreas(page);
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
		await signedInWithSavedAreas(page);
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
		await expect(
			page.getByText('Zeige Aktivität der letzten 30 Tage', { exact: true })
		).toBeVisible();
		for (const type of ['Hinzugefügt', 'Aktualisiert', 'Gelöscht', 'Kommentiert', 'Geboostet']) {
			await expect(page.getByRole('button', { name: new RegExp(`^${type}`) })).toBeVisible();
		}
	});
});
