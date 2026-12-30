import { expect, test, type Page } from '@playwright/test';
import type { SessionResponse } from '@pikslots/shared';
import { openBookingPage } from '../public-booking/support/booking-page-mock';

const SESSION: SessionResponse = {
	id: 'session-1',
	userId: 'user-1',
	role: 'Business Owner',
	businessId: 'business-1',
	os: 'macOS',
	browser: 'Chrome',
	country: 'US',
	issuedAt: new Date().toISOString(),
	expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
	isExpired: false,
	isCurrent: true
};

/** Answers the session lookup as a signed-in team member, whichever origin the page is on. */
async function signIn(page: Page) {
	await page.route('**/sessions/me', (route) =>
		route.fulfill({
			json: { data: SESSION },
			headers: {
				'access-control-allow-origin': route.request().headers()['origin'] ?? '*',
				'access-control-allow-credentials': 'true'
			}
		})
	);
}

/** Records every socket.io connection the page opens. */
function watchSocket(page: Page) {
	const opened: string[] = [];
	page.on('websocket', (socket) => {
		if (socket.url().includes('/socket.io/')) opened.push(socket.url());
	});
	return opened;
}

test('the public booking page does not connect the team notification socket', async ({
	page,
	baseURL
}) => {
	await signIn(page);
	const opened = watchSocket(page);
	const session = page.waitForResponse('**/sessions/me');

	await openBookingPage(page, baseURL!);
	await session;
	await expect(page.getByRole('button', { name: /Women's cut/ })).toBeVisible();
	await page.waitForTimeout(500); // the socket used to connect right after the session came back

	expect(opened).toEqual([]);
});

test('entering the dashboard connects the socket without a reload', async ({ page }) => {
	await signIn(page);
	const opened = watchSocket(page);

	await page.goto('/login'); // signed in, the login page sends you on to /home in the app
	await expect(page).toHaveURL(/\/home/);

	await expect.poll(() => opened.length).toBeGreaterThan(0);
});
