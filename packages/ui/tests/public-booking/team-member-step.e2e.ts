import { expect, test, type Page } from '@playwright/test';
import { openBookingPage } from './support/booking-page-mock';

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const choose = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).click();
const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true }).click();

test.describe('service picked first', () => {
	test.beforeEach(async ({ page, baseURL }) => {
		await openBookingPage(page, baseURL!);
	});

	test('picking a team member goes straight to date and time', async ({ page }) => {
		await choose(page, /Women's cut/);
		await choose(page, /Maya Chen/);

		await expect(heading(page, 'Select a date & time')).toBeVisible();
	});

	test('only lists team members who offer the service', async ({ page }) => {
		await choose(page, /Women's cut/);

		await expect(page.getByRole('button', { name: /Maya Chen/ })).toBeVisible();
		await expect(page.getByRole('button', { name: /Zoe Park/ })).toBeVisible();
		await expect(page.getByRole('button', { name: /Omar Ali/ })).toHaveCount(0);
	});

	test('"Any available" picks someone who offers the service', async ({ page }) => {
		await choose(page, /Women's cut/);
		await page.evaluate(() => (Math.random = () => 0.99)); // the last one in the list
		const request = page.waitForRequest('**/users/available-dates/*');
		await choose(page, 'Any available team member');

		expect((await request).url()).toMatch(/\/zoe$/);
	});

	test('says so when nobody offers the service', async ({ page }) => {
		await choose(page, /Massage/);

		await expect(page.getByText('No team member offers this service yet.')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Any available team member' })).toHaveCount(0);
	});

	test('Back from date and time returns to the team member step', async ({ page }) => {
		await choose(page, /Women's cut/);
		await choose(page, /Maya Chen/);
		await expect(heading(page, 'Select a date & time')).toBeVisible();
		await back(page);

		await expect(heading(page, 'Select a team member')).toBeVisible();
	});
});

test('going back to the service list forgets the team member', async ({ page, baseURL }) => {
	await openBookingPage(page, baseURL!);
	await choose(page, 'Book now');
	await choose(page, /Women's cut/);
	await choose(page, /Maya Chen/);
	await expect(heading(page, 'Select a date & time')).toBeVisible();
	await back(page);
	await back(page);
	await choose(page, /Beard trim/); // Maya doesn't offer it

	await expect(heading(page, 'Select a team member')).toBeVisible();
});

test('a team member link still asks for one of their services', async ({ page, baseURL }) => {
	await openBookingPage(page, baseURL!, '/maya');

	await expect(heading(page, 'Select a service')).toBeVisible();
	await expect(page.getByRole('button', { name: /Beard trim/ })).toHaveCount(0);
	await choose(page, /Women's cut/);

	await expect(heading(page, 'Select a date & time')).toBeVisible();
});
