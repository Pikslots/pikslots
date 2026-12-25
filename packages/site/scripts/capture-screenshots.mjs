/**
 * Captures the product screens used on the site, in light and dark mode, at 2x resolution.
 *
 *   PIKSLOTS_USER=... PIKSLOTS_PASSWORD=... node scripts/capture-screenshots.mjs
 *   (from packages/site, with the app running; then run `bun run screenshots` to crop them)
 *
 * Output: src/assets/screenshots/raw/<name>-light.png and <name>-dark.png, the input of
 * polish-screenshots.ts.
 *
 * Nothing is changed in the app: the theme is switched in the browser only, placeholder names
 * from the development database are replaced on the page just before each capture, and the
 * class screens only open dialogs and fill in fields, without saving anything. Screens whose
 * data the development database doesn't have (a "Manage booking" link, online payments, a
 * connected Umami) are given it by `routes`, which answers the app's requests in the browser.
 * Playwright is borrowed from packages/ui, where it is already installed for the e2e tests.
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '..', '..', 'ui', 'package.json'));
const { chromium } = require('@playwright/test');

const app = process.env.PIKSLOTS_APP_URL ?? 'http://localhost:5173';
const bookingPage = process.env.PIKSLOTS_BOOKING_URL ?? 'http://acme-studio.localhost:5173/';
const user = process.env.PIKSLOTS_USER;
const password = process.env.PIKSLOTS_PASSWORD;
const outDir = join(here, '..', 'src', 'assets', 'screenshots', 'raw');

if (!user || !password) {
  console.error('Set PIKSLOTS_USER and PIKSLOTS_PASSWORD to a dashboard account.');
  process.exit(1);
}

/** The class session opened for the `class-session` screen: one with a short guest list. */
const classSession = process.env.PIKSLOTS_CLASS_SESSION ?? 'Reformer Pilates (7/8)';

/** Opens the new-appointment dialog on its Classes tab, picks a class and adds three guests. */
async function newClassSession(page) {
  await page.locator('header [data-slot="dropdown-menu-trigger"]').click();
  await page.getByRole('menuitem', { name: 'New booking' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await page.waitForTimeout(600);
  await dialog.getByRole('tab', { name: 'Classes' }).click();
  await dialog.getByText('Select a class').click();
  await page.getByRole('option').first().click();
  const search = dialog.getByPlaceholder(/Search by name/).last();
  // Search matches the start of a name or email, so try a few letters until three are added
  let added = 0;
  for (const letter of 'eloamns') {
    if (added === 3) break;
    await search.fill(letter);
    await page.waitForTimeout(900);
    // Search results are the only buttons in the dialog that show an email address
    const result = dialog.getByRole('button').filter({ hasText: '@' }).first();
    if (await result.count()) {
      await result.click();
      added++;
    }
  }
  await search.fill('');
  await page.mouse.move(0, 0);
}

/** An hour-long booking next Tuesday at 10:00 in Karachi time, the demo business's time zone. */
const nextTuesday = (() => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + ((9 - date.getUTCDay()) % 7 || 7));
  date.setUTCHours(5, 0, 0, 0);
  return date;
})();
const at = (date, minutes) => new Date(date.getTime() + minutes * 60_000).toISOString();

/** What the "Manage booking" page shows for the link in a customer's email. */
const manageBooking = {
  businessSlug: 'acme-studio',
  businessName: 'Acme Studio',
  bookingRef: 'BK7Q2M4XD',
  serviceId: '00000000-0000-4000-8000-000000000001',
  serviceTitle: "Women's cut",
  durationInMins: 45,
  userId: null,
  teamMemberName: 'Maya Chen',
  bookingStartTime: nextTuesday.toISOString(),
  bookingEndTime: at(nextTuesday, 45),
  timeZone: 'Asia/Karachi',
  customerName: 'Emma Wilson',
  maskedEmail: 'em***@example.com',
  reschedule: { allowed: true, blockedReason: null },
  cancel: { allowed: true, blockedReason: null },
  cancellationPolicy: { unit: 'hours', value: 24 },
};

/** Online payments taken through YooKassa, newest first. */
const transaction = (n, amount, status, bookingPaymentStatus, minutesAgo, refunded = '0.00') => {
  const created = at(new Date(), -minutesAgo);
  return {
    id: `00000000-0000-4000-8000-00000000010${n}`,
    bookingRef: ['BK7Q2M4XD', 'BK3HN8LWE', 'BK9TC1RFA', 'BK5VD6KPZ', 'BK2JM7QSB'][n],
    target: { kind: 'booking', bookingId: `00000000-0000-4000-8000-00000000020${n}` },
    providerPaymentId: `2f1c${n}a7e-000f-5000-9000-1d4c8b${n}e2a61`,
    amount,
    currency: 'RUB',
    kind: 'full',
    status,
    bookingPaymentStatus,
    capture: true,
    cancellationReason: null,
    paymentMethod: 'bank_card',
    paymentMethodTitle: n % 2 ? 'Mir *4417' : 'Bank card *1024',
    commission: null,
    refundedAmount: refunded,
    refundableAmount:
      status === 'succeeded' ? (Number(amount) - Number(refunded)).toFixed(2) : '0.00',
    testMode: false,
    holdExpiresAt: at(new Date(created), 15),
    captureExpiresAt: null,
    paidAt: status === 'succeeded' ? created : null,
    createdAt: created,
    refunds:
      refunded === '0.00'
        ? []
        : [
            {
              id: `00000000-0000-4000-8000-00000000030${n}`,
              providerRefundId: `2f1c${n}a7e-refund`,
              amount: refunded,
              currency: 'RUB',
              status: 'succeeded',
              reason: 'Cancelled more than 24 hours ahead',
              createdAt: at(new Date(created), 90),
              createdBy: 'Maya Chen',
            },
          ],
  };
};
const payments = [
  transaction(0, '3500.00', 'succeeded', 'paid', 25),
  transaction(1, '6000.00', 'succeeded', 'paid', 140),
  transaction(2, '1500.00', 'succeeded', 'refunded', 1500, '1500.00'),
  transaction(3, '8000.00', 'waiting_for_capture', 'authorized', 2900),
  transaction(4, '2500.00', 'succeeded', 'paid', 4300),
];

const yookassa = {
  provider: {
    id: '00000000-0000-4000-8000-000000000400',
    name: 'yookassa',
    mode: 'api_key',
    status: 'connected',
    accountId: '318425',
    secretHint: '7f3a',
    credentialsExpireAt: null,
    lastWebhookAt: at(new Date(), -25),
    testMode: false,
    lastError: null,
    createdAt: at(new Date(), -60 * 24 * 12),
  },
  oauthAvailable: false,
  webhookUrl: 'https://api.pikslots.com/webhooks/yookassa/00000000-0000-4000-8000-000000000400',
  webhookEvents: [
    'payment.succeeded',
    'payment.waiting_for_capture',
    'payment.canceled',
    'refund.succeeded',
  ],
};

/** Answers a GET with `data`, wrapped the way the API wraps it. */
const answer = (page, pattern, data) =>
  page.route(pattern, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { data, statusCode: 200 } })
      : route.fallback(),
  );

/**
 * Screens to capture. `only` limits a run to some of them: node ... calendar team
 * `prepare` runs after the page has loaded, for screens that need a dialog open.
 * `routes` runs before the page opens, to give it data the development database doesn't have.
 */
const screens = [
  { name: 'booking-page', url: bookingPage },
  { name: 'appearance', url: `${app}/home/settings/brand/appearance` },
  { name: 'booking-setup', url: `${app}/home/settings/booking-preferences/booking-setup` },
  { name: 'booking-policies', url: `${app}/home/settings/booking-preferences/booking-policies` },
  { name: 'team', url: `${app}/home/settings/team` },
  { name: 'notifications', url: `${app}/home/settings/notifications/your-notifications` },
  { name: 'calendar', url: `${app}/home/bookings` },
  { name: 'dashboard', url: `${app}/home` },
  {
    name: 'class-session',
    url: `${app}/home/bookings`,
    prepare: async (page) => {
      await page.getByText(classSession).first().click();
      await page.getByRole('dialog').waitFor();
    },
  },
  { name: 'class-session-new', url: `${app}/home/bookings`, prepare: newClassSession },
  {
    name: 'manage-booking',
    url: `${bookingPage}manage-booking?token=demo`,
    routes: (page) => answer(page, '**/public-booking/manage/demo', manageBooking),
  },
  {
    name: 'payments',
    url: `${app}/home/payments`,
    routes: async (page) => {
      await answer(page, '**/businesses/*/payment-transactions*', {
        transactions: payments,
        nextCursor: null,
      });
      await answer(page, '**/businesses/*/payment-providers', yookassa);
    },
  },
  {
    name: 'umami',
    url: `${app}/home/integrations`,
    prepare: async (page) => {
      await page.getByText('Umami', { exact: true }).first().click();
      await page.getByRole('dialog').waitFor();
    },
    routes: (page) =>
      page.route('**/businesses/*', async (route) => {
        if (route.request().method() !== 'GET') return route.fallback();
        const response = await route.fetch();
        const json = await response.json();
        if (json.data?.analytics) {
          json.data.analytics.umami = {
            websiteId: '4f9c2e1a-7b3d-4e8f-9a6c-2d5b8e1f0c37',
            scriptUrl: '',
          };
        }
        await route.fulfill({ response, json });
      }),
  },
];
const only = process.argv.slice(2);

/** Text from the development setup, swapped for production-style text before capture. */
const replacements = {
  'Testing Service': 'Hair Cut',
  'Afaq Javed': 'Sara Ahmed',
  'afaq@afaqjaved.com': 'sara@acmestudio.com',
  'acme-studio.localhost:5173': 'acme-studio.pikslots.com',
  'localhost:5173': 'pikslots.com',
};

const browser = await chromium.launch();
// The viewport matches the window the crop coordinates in polish-screenshots.ts were measured in.
const context = await browser.newContext({
  viewport: { width: 1920, height: 929 },
  deviceScaleFactor: 2,
});
const page = await context.newPage();

// Sign in once. The session is shared by every capture below.
await page.goto(`${app}/login`, { waitUntil: 'networkidle' });
await page.locator('input[name="userNameOrEmail"]').fill(user);
await page.locator('input[name="password"]').fill(password);
await page.locator('button[type="submit"]').click();
await page.waitForURL('**/home**');

for (const theme of ['light', 'dark']) {
  await page.emulateMedia({ colorScheme: theme });
  // The dashboard reads its theme from localStorage; booking pages follow the colour scheme.
  await page.evaluate((value) => localStorage.setItem('theme', value), theme);

  for (const screen of screens) {
    if (only.length && !only.includes(screen.name)) continue;

    if (screen.routes) await screen.routes(page);
    await page.goto(screen.url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    if (screen.prepare) {
      await screen.prepare(page);
      // Dialogs focus their first control; a focus ring in a screenshot looks like a glitch
      await page.evaluate(
        () => document.activeElement instanceof HTMLElement && document.activeElement.blur(),
      );
      await page.waitForTimeout(600);
    }

    await page.evaluate((map) => {
      const swap = (text) =>
        Object.entries(map).reduce((result, [from, to]) => result.replaceAll(from, to), text);
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.nodeValue) node.nodeValue = swap(node.nodeValue);
      }
      for (const input of document.querySelectorAll('input')) input.value = swap(input.value);
    }, replacements);

    const file = join(outDir, `${screen.name}-${theme}.png`);
    await page.screenshot({ path: file });
    console.log(`Saved ${screen.name}-${theme}.png`);
    if (screen.routes) await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
}

await browser.close();
