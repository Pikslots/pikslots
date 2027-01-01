import { expect, test, type Page } from '@playwright/test';
import type { SessionResponse, UserRole } from '@pikslots/shared';

const CURRENT = 'OldPassword123!';
const NEW = 'NewPassword123!';

const session = (role: UserRole): SessionResponse => ({
	id: 'session-1',
	userId: 'user-1',
	role,
	businessId: 'business-1',
	os: 'macOS',
	browser: 'Chrome',
	country: 'US',
	issuedAt: new Date().toISOString(),
	expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
	isExpired: false,
	isCurrent: true
});

/** Signs in with a stubbed session, and answers the password change with `status` instead of changing a seed user's password. */
async function openSecurity(page: Page, role: UserRole, status = 200) {
	const sent: unknown[] = [];
	const cors = (origin?: string) => ({
		'access-control-allow-origin': origin ?? '*',
		'access-control-allow-credentials': 'true',
		'access-control-allow-headers': 'content-type'
	});

	// A real API would answer the other requests with "session expired", since the session is
	// made up, and the app would go to the login page. So none of them reach it.
	await page.route('**/*', (route) => {
		const request = route.request();
		if (!['xhr', 'fetch'].includes(request.resourceType())) return route.fallback();
		const isOwnOrigin = new URL(request.url()).origin === new URL(request.frame().url()).origin;
		return isOwnOrigin ? route.fallback() : route.abort();
	});
	await page.route('**/sessions/me', (route) =>
		route.fulfill({
			json: { data: session(role) },
			headers: cors(route.request().headers()['origin'])
		})
	);
	await page.route('**/users/password/change', (route) => {
		const request = route.request();
		const headers = cors(request.headers()['origin']);
		if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
		sent.push(request.postDataJSON());
		return route.fulfill({
			status,
			headers,
			json: status === 200 ? { data: { message: 'success' } } : { message: 'x', statusCode: status }
		});
	});

	await page.goto('/home/settings/security');
	await expect(page.getByLabel('Current password')).toBeVisible();
	return sent;
}

async function submit(page: Page, current: string, next: string, retyped = next) {
	await page.getByLabel('Current password').fill(current);
	await page.getByLabel('New password', { exact: true }).fill(next);
	await page.getByLabel('Confirm new password').fill(retyped);
	await page.getByRole('button', { name: 'Change password' }).click();
}

test('a Standard member finds Security in the sidebar and changes their password', async ({
	page
}) => {
	const sent = await openSecurity(page, 'Standard');
	await expect(page.getByRole('link', { name: 'Security' })).toHaveAttribute(
		'href',
		/\/home\/settings\/security$/
	);

	await submit(page, CURRENT, NEW);

	await expect(page.getByText('Password changed')).toBeVisible();
	await expect(page.getByLabel('Current password')).toHaveValue('');
	await expect(page.getByLabel('New password', { exact: true })).toHaveValue('');
	expect(sent).toEqual([{ currentPassword: CURRENT, newPassword: NEW }]);
});

test('a wrong current password is shown under its own field', async ({ page }) => {
	await openSecurity(page, 'Business Owner', 400);

	await submit(page, 'WrongPassword1!', NEW);

	await expect(page.getByRole('alert')).toHaveText('Current password is incorrect');
	await expect(page.getByLabel('New password', { exact: true })).toHaveValue(NEW); // kept, to try again
});

test('the eye shows and hides the current password, without sending the form', async ({ page }) => {
	const sent = await openSecurity(page, 'Standard');
	const current = page.getByLabel('Current password');
	await current.fill(CURRENT);
	await expect(current).toHaveAttribute('type', 'password');

	await page.getByRole('button', { name: 'Show password' }).click();
	await expect(current).toHaveAttribute('type', 'text');
	await expect(current).toHaveValue(CURRENT);

	await page.getByRole('button', { name: 'Hide password' }).click();
	await expect(current).toHaveAttribute('type', 'password');
	expect(sent).toEqual([]);
});

// One page each: the form writes its values back just after a submit, over anything typed that fast
for (const { mistake, next, retyped, message } of [
	{
		mistake: 'retyped differently',
		next: NEW,
		retyped: 'SomethingElse1!',
		message: 'Passwords do not match'
	},
	{
		mistake: 'the same as the current one',
		next: CURRENT,
		retyped: CURRENT,
		message: 'Your new password must be different from your current one'
	},
	{
		mistake: 'too short',
		next: 'short',
		retyped: 'short',
		message: 'Password must be at least 8 characters'
	}
]) {
	test(`a new password that is ${mistake} is caught before anything is sent`, async ({ page }) => {
		const sent = await openSecurity(page, 'Admin');

		await submit(page, CURRENT, next, retyped);

		await expect(page.getByText(message)).toBeVisible();
		expect(sent).toEqual([]);
	});
}

test('too many attempts says to wait', async ({ page }) => {
	await openSecurity(page, 'Enhanced', 429);

	await submit(page, CURRENT, NEW);

	await expect(page.getByText('Too many attempts. Try again in a minute.')).toBeVisible();
});
