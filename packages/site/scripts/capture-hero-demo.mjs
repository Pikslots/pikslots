/**
 * Records the hero demo: adding a new business, seeing it next to the others, then creating
 * an appointment. The flow is played in the real app, in light and dark mode, and saved as a
 * series of frames plus a manifest that says where the pointer clicks on each frame.
 *
 *   PIKSLOTS_USER=... PIKSLOTS_PASSWORD=... node scripts/capture-hero-demo.mjs
 *   (from packages/site, with the app running)
 *
 * Output: src/assets/hero-demo/light/NN.webp, src/assets/hero-demo/dark/NN.webp
 *         src/assets/hero-demo/manifest.json
 * These are played back by src/components/sections/HeroDemo.astro.
 *
 * Nothing is saved in the app. The two requests that would create data (register business,
 * register booking) are answered by this script, and the business list is given one extra entry
 * afterwards, so the screens look exactly as they would after a real save. The script can be
 * re-run as often as needed.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(join(here, '..', '..', 'ui', 'package.json'))(
  '@playwright/test',
);
const sharp = createRequire(join(here, '..', 'package.json'))('sharp');

const app = process.env.PIKSLOTS_APP_URL ?? 'http://localhost:5173';
const user = process.env.PIKSLOTS_USER;
const password = process.env.PIKSLOTS_PASSWORD;
const outDir = join(here, '..', 'src', 'assets', 'hero-demo');

if (!user || !password) {
  console.error('Set PIKSLOTS_USER and PIKSLOTS_PASSWORD to a platform owner account.');
  process.exit(1);
}

/** The business added in the demo. */
const newBusiness = { name: 'Glow Salon', slug: 'glow-salon', industry: 'Salon & Beauty' };

/** Placeholder text from the development database, swapped before each frame is saved. */
const replacements = {
  'Testing Service': 'Hair Cut',
  'acme-studio': 'Acme Studio',
  'Munawar Jarwar': 'Sara Ahmed',
  'localhost:5173': 'pikslots.com',
};

const VIEWPORT = { width: 1280, height: 800 };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1.6 });
const page = await context.newPage();

// ── Requests answered by the script instead of the API ────────────────────────────────────
let businessAdded = false;

await page.route('**/businesses', async (route) => {
  if (route.request().method() !== 'GET') return route.fallback();
  const response = await route.fetch();
  const body = await response.json();
  if (businessAdded && Array.isArray(body.data) && body.data.length) {
    body.data.push({
      ...body.data[0],
      id: '00000000-0000-4000-8000-000000000001',
      name: newBusiness.name,
      slug: newBusiness.slug,
      industry: 'salon_and_beauty',
    });
  }
  await route.fulfill({ response, json: body });
});

await page.route('**/businesses/register', async (route) => {
  businessAdded = true;
  await route.fulfill({ status: 201, json: { data: {} } });
});

await page.route('**/bookings/register', (route) =>
  route.fulfill({ status: 201, json: { data: {} } }),
);

// ── Helpers ───────────────────────────────────────────────────────────────────────────────
const swapText = () =>
  page.evaluate((map) => {
    const swap = (text) =>
      Object.entries(map).reduce((result, [from, to]) => result.replaceAll(from, to), text);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeValue) node.nodeValue = swap(node.nodeValue);
    }
    for (const input of document.querySelectorAll('input')) {
      if (input.value !== swap(input.value)) input.value = swap(input.value);
    }
  }, replacements);

/** Where an element sits, in percent of the viewport. This is where the pointer will click. */
const boxOf = async (locator) => {
  const box = await locator.boundingBox();
  const pct = (value, total) => Math.round((value / total) * 10000) / 100;
  return {
    x: pct(box.x, VIEWPORT.width),
    y: pct(box.y, VIEWPORT.height),
    w: pct(box.width, VIEWPORT.width),
    h: pct(box.height, VIEWPORT.height),
  };
};

let theme = 'light';
let steps = [];

/**
 * Saves the current screen as the next frame.
 * `click` is the element the pointer clicks on this frame to get to the next one.
 */
const frame = async ({ phase, caption, click, hold = 0 }) => {
  await page.waitForTimeout(450);
  await swapText();
  const index = String(steps.length + 1).padStart(2, '0');
  const png = await page.screenshot();
  await sharp(png)
    .webp({ quality: 90 })
    .toFile(join(outDir, theme, `${index}.webp`));
  steps.push({ frame: index, phase, caption, hold, click: click ? await boxOf(click) : null });
  console.log(`${theme} ${index}  ${caption}`);
};

// ── Sign in ───────────────────────────────────────────────────────────────────────────────
await page.goto(`${app}/login`, { waitUntil: 'networkidle' });
await page.locator('input[name="email"]').fill(user);
await page.locator('input[name="password"]').fill(password);
await page.locator('button[type="submit"]').click();
await page.waitForURL('**/home**');

let manifest;

for (theme of ['light', 'dark']) {
  await mkdir(join(outDir, theme), { recursive: true });
  steps = [];
  businessAdded = false;

  await page.emulateMedia({ colorScheme: theme });
  await page.evaluate((value) => localStorage.setItem('theme', value), theme);
  await page.goto(`${app}/home`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  const switcher = page
    .locator('[data-slot="sidebar-header"] button, [data-sidebar="header"] button')
    .first();
  const sheet = page.locator('[data-slot="sheet-content"]');
  const dialog = page.getByRole('dialog');

  // 1. Add a business ────────────────────────────────────────────────────────────────────
  const ADD = 'Add a new business';
  await frame({ phase: 1, caption: ADD, click: switcher });

  await switcher.click();
  const newBusinessItem = page.getByRole('menuitem', { name: /New Business/ });
  await newBusinessItem.waitFor();
  await frame({ phase: 1, caption: ADD, click: newBusinessItem });

  await newBusinessItem.click();
  await sheet.waitFor();
  const nameInput = sheet.getByPlaceholder("Joe's Barbershop");
  await frame({ phase: 1, caption: ADD, click: nameInput });

  await nameInput.fill(newBusiness.name);
  await sheet.getByPlaceholder('joes-barbershop').fill(newBusiness.slug);
  await sheet.locator('[data-slot="select-trigger"]').click();
  await page.getByRole('option', { name: newBusiness.industry }).click();
  const createBusiness = sheet.locator('button[type="submit"]');
  await frame({ phase: 1, caption: ADD, click: createBusiness });

  await createBusiness.click();
  await sheet.waitFor({ state: 'hidden' });
  await page.getByText('Business created successfully').waitFor();
  await frame({ phase: 1, caption: 'Business created', click: switcher });

  // 2. Every business in one home ─────────────────────────────────────────────────────────
  await page.waitForTimeout(600);
  await switcher.click();
  await page.getByRole('menuitem', { name: newBusiness.name }).waitFor();
  await frame({
    phase: 2,
    caption: 'All your businesses live in one home',
    hold: 2200,
    click: null,
  });
  await page.keyboard.press('Escape');
  // Let the "created" toast clear before the booking part starts.
  await page.getByText('Business created successfully').waitFor({ state: 'hidden' });

  // 3. Take a booking ────────────────────────────────────────────────────────────────────
  const BOOK = 'Create an appointment';
  const newBooking = page.getByRole('button', { name: 'New booking' });
  await frame({ phase: 3, caption: BOOK, click: newBooking });

  await newBooking.click();
  await dialog.getByText('New appointment').waitFor();
  // Bookings need a working day: pick the next Monday, before the frame is saved.
  await dialog.locator('button[aria-haspopup="dialog"]').click();
  const day = page
    .locator('[data-bits-day]:not([data-disabled]):not([data-outside-month])')
    .filter({ hasNot: page.locator('[data-unavailable]') });
  const monday = await day.evaluateAll((cells) => {
    const index = cells.findIndex((cell) => {
      const value = cell.getAttribute('data-value');
      return (
        value &&
        new Date(`${value}T12:00:00`).getDay() === 1 &&
        !cell.hasAttribute('data-unavailable')
      );
    });
    return index;
  });
  await day.nth(monday).click();
  // Every booking needs a label. Set it now so it is in place for all the frames.
  await dialog.getByText('Add label').click();
  await page.getByRole('menuitem', { name: 'Confirmed' }).click();
  const serviceSelect = dialog.locator('[data-slot="select-trigger"]').first();
  await frame({ phase: 3, caption: BOOK, click: serviceSelect });

  await serviceSelect.click();
  await page.getByRole('option').first().click();
  const slot = dialog.getByRole('radio').nth(2);
  await slot.waitFor();
  await frame({ phase: 3, caption: BOOK, click: slot });

  await slot.click();
  const customer = dialog.getByPlaceholder('Search by name, email or phone...');
  await frame({ phase: 3, caption: BOOK, click: customer });

  await customer.click();
  await customer.pressSequentially('Mun', { delay: 60 });
  await dialog.locator('button', { hasText: 'Munawar' }).first().click();
  const createBooking = dialog.getByRole('button', { name: 'Create booking' });
  await createBooking.scrollIntoViewIfNeeded();
  await frame({ phase: 3, caption: BOOK, click: createBooking });

  await createBooking.click();
  await page.getByText('Booking created successfully').waitFor();
  await frame({ phase: 3, caption: 'Appointment booked', hold: 2600, click: null });
  await page.getByText('Booking created successfully').waitFor({ state: 'hidden' });

  // Click positions are the same in both themes; the manifest is written from the light run.
  manifest ??= { width: VIEWPORT.width, height: VIEWPORT.height, steps };
}

await writeFile(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
await browser.close();
console.log('Done.');
