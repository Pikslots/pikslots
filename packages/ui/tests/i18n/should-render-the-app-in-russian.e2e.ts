import { expect, test } from '@playwright/test';
import { USER } from '../common/user-data';

test.describe('Russian translation', () => {
	test('login page follows a Russian browser before any business is known', async ({ browser }) => {
		const context = await browser.newContext({ locale: 'ru-RU' });
		const page = await context.newPage();

		await page.goto('/login');

		await expect(page.getByTestId('login-heading')).toHaveText('Вход в аккаунт');
		await expect(page.locator('html')).toHaveAttribute('lang', 'ru');

		await context.close();
	});

	test('app switches to Russian when the business language is Russian', async ({ page }) => {
		// The seeded business is English; answer as if its language had been set to Russian.
		const setRussian = (value: unknown): void => {
			if (Array.isArray(value)) return value.forEach(setRussian);
			if (!value || typeof value !== 'object') return;
			const record = value as Record<string, unknown>;
			const location = record.locationDetails as Record<string, unknown> | undefined;
			if (location) location.language = 'ru';
			Object.values(record).forEach(setRussian);
		};

		await page.route(/business/i, async (route) => {
			const request = route.request();
			if (request.method() !== 'GET' || request.resourceType() === 'document') {
				return route.fallback();
			}
			// Requests cut short by the reload into Russian, and bodies that are not JSON, pass through.
			try {
				const response = await route.fetch();
				let body: unknown;
				try {
					body = await response.json();
				} catch {
					return await route.fulfill({ response });
				}
				setRussian(body);
				await route.fulfill({ response, json: body });
			} catch {
				// the page navigated away before the response arrived
			}
		});

		await page.goto('/login');
		await page.getByTestId('email').fill(USER.PLATFORM_OWNER.email);
		await page.getByTestId('password').fill(USER.PLATFORM_OWNER.password);
		await page.getByTestId('login-btn').click();
		await expect(page).toHaveURL(/\/home/);

		// The business language wins over the (English) browser: the app reloads into Russian.
		await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
		await expect(page.getByRole('link', { name: 'Записи', exact: true })).toBeVisible();

		await page.goto('/home/customers');
		await expect(
			page.getByRole('heading', { level: 2, name: 'Клиенты', exact: true })
		).toBeVisible();
	});
});
