import { expect, test } from '@playwright/test';
import { LoginPage } from '../../login/support/login-page.pom';
import { USER } from '../../common/user-data';

test('a time off keeps its repeat when it is saved and edited', async ({ page }) => {
	const loginPage = new LoginPage(page);
	await loginPage.goto();
	await loginPage.login(USER.PLATFORM_OWNER.username, USER.PLATFORM_OWNER.password);
	await page.goto('/home/settings/team');
	await page.getByRole('tab', { name: 'Time off' }).click();

	const title = `Repeat ${Date.now()}`; // unique, so a retry never finds an older one
	const entry = page
		.getByRole('tabpanel')
		.locator('[role=presentation]')
		.filter({ hasText: title });
	const dialog = page.getByRole('dialog');
	const repeat = dialog.getByRole('button', {
		name: /^(Does not repeat|Weekly on \w+|Monthly on \w+ \w+)$/
	});
	const openEdit = async () => {
		await entry.hover(); // the edit and remove buttons only show on hover
		await entry.getByRole('button').first().click();
	};

	await page.getByRole('button', { name: 'Add time off' }).click();
	await dialog.getByPlaceholder('e.g. Vacation').fill(title);
	await repeat.click();
	await page.getByRole('option', { name: /^Weekly on/ }).click();
	await expect(dialog.getByText('End date')).toBeHidden();
	await expect(dialog.getByRole('radio', { name: 'Never' })).toBeChecked();
	await dialog.getByRole('radio', { name: 'After' }).check();
	await dialog.getByLabel('Number of times').fill('5');
	await dialog.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(entry).toContainText('· Weekly');

	await page.reload();
	await page.getByRole('tab', { name: 'Time off' }).click();
	await openEdit();
	await expect(repeat).toHaveText(/^\s*Weekly on \w+/);
	await expect(dialog.getByRole('radio', { name: 'After' })).toBeChecked();
	await expect(dialog.getByLabel('Number of times')).toHaveValue('5');
	await dialog.getByRole('button', { name: 'Save', exact: true }).click(); // nothing changed
	await expect(dialog).toBeHidden();
	await expect(entry).toContainText('· Weekly');

	await openEdit();
	await repeat.click();
	await page.getByRole('option', { name: /^Monthly on/ }).click();
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(entry).toContainText('· Monthly');

	await entry.hover();
	await entry.getByRole('button').last().click();
	await expect(entry).toBeHidden();
});
