/**
 * Captures the screens behind the home page's reviews section, in light and dark mode, at 2x:
 * Settings → Reviews in the dashboard, the reviews on a booking page, and the page a customer
 * opens from a review email.
 *
 *   PIKSLOTS_USER=... PIKSLOTS_PASSWORD=... node scripts/capture-reviews.mjs
 *   (from packages/site, with the app running)
 *
 * Output: src/assets/reviews/raw/<screen>-<theme>.png, the input of compose-reviews.mjs.
 *
 * Nothing is changed in the app. The review requests are answered by this script with the demo
 * reviews below, so the screens look the same whatever the development database holds.
 */
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(join(here, '..', '..', 'ui', 'package.json'))(
  '@playwright/test',
);

const app = process.env.PIKSLOTS_APP_URL ?? 'http://localhost:5173';
const bookingPage = process.env.PIKSLOTS_BOOKING_URL ?? 'http://acme-studio.localhost:5173/';
const user = process.env.PIKSLOTS_USER;
const password = process.env.PIKSLOTS_PASSWORD;
const outDir = join(here, '..', 'src', 'assets', 'reviews', 'raw');

if (!user || !password) {
  console.error('Set PIKSLOTS_USER and PIKSLOTS_PASSWORD to a dashboard account.');
  process.exit(1);
}

const daysAgo = (days, hour = 10) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
};

/** The demo reviews, newest first. */
const reviews = [
  {
    name: 'Amina Khan',
    service: 'Haircut & Style',
    rating: 5,
    status: 'pending',
    days: 0,
    comment:
      'Booked online in under a minute and Sara was ready for me right on time. Best cut I have had in years.',
  },
  {
    name: 'Daniel Brooks',
    service: 'Beard Trim',
    rating: 5,
    status: 'published',
    days: 1,
    comment:
      'Friendly team, spotless studio and the reminder email meant I did not forget. Will be back.',
    reply: 'Thanks Daniel! See you next month.',
  },
  {
    name: 'Laura Méndez',
    service: 'Colour Treatment',
    rating: 4,
    status: 'published',
    days: 3,
    comment:
      'Lovely colour and great advice on aftercare. Ran ten minutes late, but they kept me posted.',
    reply: 'Thank you Laura, and sorry for the wait. Enjoy the new colour!',
  },
  {
    name: 'Omar Haddad',
    service: 'Haircut & Style',
    rating: 5,
    status: 'published',
    days: 6,
    comment:
      'Easy to reschedule from the confirmation email when my plans changed. Great haircut too.',
  },
  {
    name: 'Grace Lee',
    service: 'Scalp Massage',
    rating: 5,
    status: 'published',
    days: 9,
    comment: 'So relaxing. I booked my next visit before I even left.',
  },
  {
    name: 'Tom Walsh',
    service: 'Beard Trim',
    rating: 2,
    status: 'hidden',
    days: 12,
    comment: 'Wrong shop, sorry!',
  },
].map((review, index) => ({
  id: `demo-review-${index + 1}`,
  bookingId: `demo-booking-${index + 1}`,
  customerId: `demo-customer-${index + 1}`,
  customerName: review.name,
  serviceTitle: review.service,
  bookingStartTime: daysAgo(review.days + 1, 9),
  rating: review.rating,
  comment: review.comment,
  status: review.status,
  publishedAt: review.status === 'published' ? daysAgo(review.days, 12) : null,
  reply: review.reply ?? null,
  repliedAt: review.reply ? daysAgo(review.days, 14) : null,
  createdAt: daysAgo(review.days, 11),
}));

const published = reviews.filter((review) => review.status === 'published');
const average = (list) =>
  Math.round((list.reduce((sum, r) => sum + r.rating, 0) / list.length) * 10) / 10;

const summary = {
  averageRating: average(published),
  publishedCount: published.length,
  pendingCount: reviews.filter((r) => r.status === 'pending').length,
  hiddenCount: reviews.filter((r) => r.status === 'hidden').length,
  totalCount: reviews.length,
};

/** "Amina Khan" → "Amina K.", as the booking page shows names. */
const shortName = (name) => {
  const [first, last] = name.split(' ');
  return last ? `${first} ${last[0]}.` : first;
};

const json = (data) => ({ status: 200, json: { data } });

async function answerReviewRequests(context) {
  await context.route(
    (url) => /\/businesses\/[^/]+\/reviews$/.test(url.pathname),
    (route) => {
      const status = new URL(route.request().url()).searchParams.get('status');
      const list = status ? reviews.filter((r) => r.status === status) : reviews;
      return route.fulfill(json({ reviews: list, nextCursor: null, summary }));
    },
  );
  await context.route(
    (url) => /\/public-booking-page\/[^/]+\/reviews$/.test(url.pathname),
    (route) =>
      route.fulfill(
        json({
          reviews: published.map((r) => ({
            id: r.id,
            customerName: shortName(r.customerName),
            serviceTitle: r.serviceTitle,
            rating: r.rating,
            comment: r.comment,
            reply: r.reply,
            repliedAt: r.repliedAt,
            createdAt: r.createdAt,
          })),
          nextCursor: null,
          averageRating: summary.averageRating,
          count: published.length,
        }),
      ),
  );
  await context.route(
    (url) => /\/public-reviews\/[^/]+$/.test(url.pathname),
    (route) =>
      route.fulfill(
        json({
          businessSlug: 'acme-studio',
          businessName: 'Acme Studio',
          serviceTitle: 'Haircut & Style',
          bookingStartTime: daysAgo(0, 9),
          timeZone: 'Europe/London',
          customerFirstName: 'Amina',
          alreadyReviewed: false,
        }),
      ),
  );
}

/** Text from the development setup, swapped for production-style text before capture. */
const replacements = {
  'acme-studio.localhost:5173': 'acme-studio.pikslots.com',
  'localhost:5173': 'pikslots.com',
};

async function polishText(page) {
  await page.evaluate((map) => {
    const swap = (text) =>
      Object.entries(map).reduce((result, [from, to]) => result.replaceAll(from, to), text);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeValue) node.nodeValue = swap(node.nodeValue);
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, replacements);
}

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
});
await answerReviewRequests(context);
const page = await context.newPage();

await page.goto(`${app}/login`, { waitUntil: 'networkidle' });
await page.locator('input[name="email"]').fill(user);
await page.locator('input[name="password"]').fill(password);
await page.locator('button[type="submit"]').click();
await page.waitForURL('**/home**');

for (const theme of ['light', 'dark']) {
  await page.emulateMedia({ colorScheme: theme });
  // The dashboard reads its theme from localStorage on its own origin; booking pages follow
  // the colour scheme.
  await page.goto(`${app}/home`, { waitUntil: 'networkidle' });
  await page.evaluate((value) => localStorage.setItem('theme', value), theme);

  // Settings → Reviews: the list a business moderates and replies from
  await page.goto(`${app}/home/settings/reviews`, { waitUntil: 'networkidle' });
  await page.getByText(reviews[0].comment).waitFor();
  await page.waitForTimeout(800);
  await polishText(page);
  await page.screenshot({ path: join(outDir, `dashboard-${theme}.png`) });

  // The booking page's reviews, average rating first
  await page.goto(bookingPage, { waitUntil: 'networkidle' });
  const heading = page.getByRole('heading', { name: 'Reviews', exact: true });
  await heading.waitFor();
  const section = heading.locator('xpath=..');
  await section.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await polishText(page);
  await section.screenshot({ path: join(outDir, `booking-page-${theme}.png`) });

  // The page a customer opens from the email's stars
  await page.goto(`${bookingPage}review?token=demo&rating=5`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const comment = page.locator('textarea').first();
  if (await comment.count()) {
    await comment.fill('Booked online in under a minute and Sara was ready for me right on time.');
  }
  await polishText(page);
  const card = page
    .getByRole('heading', { name: 'How was your visit?' })
    .locator('xpath=ancestor::*[contains(@class, "border")][1]');
  await card.screenshot({ path: join(outDir, `review-page-${theme}.png`) });

  console.log(`Saved the ${theme} screens`);
}

await browser.close();
