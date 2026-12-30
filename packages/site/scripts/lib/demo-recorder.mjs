/**
 * Shared code for the recording scripts (scripts/capture-<id>-demo.mjs). A recording is a flow
 * played in the real app, in light and dark mode, saved as one WebP per step plus a
 * manifest.json that FlowDemo plays back (see src/components/ui/FlowDemo.astro).
 *
 *   node scripts/capture-branding-demo.mjs   (from packages/site, with the API and app running)
 *
 * What every recording gets from here:
 *
 *  - Sign-in with the local seeded platform owner (owner@pikslots.com / admin12345, from
 *    packages/api/src/shared/database/seeders/01-seed.platform.owner.sql). Set PIKSLOTS_USER and
 *    PIKSLOTS_PASSWORD to use another account. Fill the local database with demo data first, so the screens
 *    aren't empty (see "Record a feature demo" in the README).
 *  - Nothing is saved in the app. Every request to the API that would change data (anything
 *    but GET, apart from sign-in and the few POSTs that only read) is answered by the script
 *    with an empty success. A flow can answer one more precisely with `page.route`.
 *  - Development names are swapped for demo ones on screen before each frame is saved:
 *    `localhost:5173` becomes `pikslots.com`, the account owner becomes "Sara Ahmed", and so
 *    on. A flow can add its own with `replacements`.
 *  - The address bar text of each frame is recorded from the page address.
 *
 * Captions are written in English and translated in src/i18n/locales/*.json under
 * "demos.<name>.captions". A caption is used as a translation key, so keep "." and ":" out of it.
 *
 * Good to know when writing a flow:
 *
 *  - The flow runs twice, light then dark, on the same page. Reset anything the script keeps
 *    between steps (e.g. a list of things "deleted") at the start of the flow.
 *  - The text swap also rewrites input values. If a frame is saved with something typed in that
 *    must reach the API as it is (a username, a password), fill it in again before submitting.
 *  - The recorder's own sign-in is a real one: each run adds a login entry to the audit log and
 *    a session, which a flow showing either may want to filter out of the GET response.
 *  - Avatar initials ("AJ") are not swapped by default, being too short to swap safely.
 *  - The public booking page names the appearance field `brandApperanceDetails`, the dashboard
 *    `brandAppearanceDetails`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '..', '..');
// Playwright is borrowed from packages/ui, where it is installed for the e2e tests.
const { chromium } = createRequire(join(site, '..', 'ui', 'package.json'))('@playwright/test');
const sharp = createRequire(join(site, 'package.json'))('sharp');

export const app = process.env.PIKSLOTS_APP_URL ?? 'http://localhost:5173';
export const api = process.env.PIKSLOTS_API_URL ?? 'http://localhost:3000';
/** The demo business's public booking page. */
export const bookingPage = process.env.PIKSLOTS_BOOKING_URL ?? 'http://acme-studio.localhost:5173/';

const user = process.env.PIKSLOTS_USER ?? 'owner@pikslots.com';
const password = process.env.PIKSLOTS_PASSWORD ?? 'admin12345';

export const VIEWPORT = { width: 1440, height: 900 };

/** Placeholder text from the development database, swapped before each frame is saved. */
const defaultReplacements = {
  'Testing Service': 'Haircut',
  'Hair Cut': 'Haircut',
  'Afaq Javed': 'Sara Ahmed',
  'afaq@afaqjaved.com': 'sara@acmestudio.com',
  afaqjaved: 'sara',
  Afaq: 'Sara', // First and last names are often separate text, e.g. "Good morning, Afaq".
  Javed: 'Ahmed',
  'Platform Owner': 'Business Owner',
  'acme-studio.localhost:5173': 'acme-studio.pikslots.com',
  'localhost:5173': 'pikslots.com',
  'localhost:3000': 'api.pikslots.com',
};

/**
 * More swaps for your own development data that shouldn't be in the repository, such as a
 * customer you created with your real phone number: { "<on screen>": "<in the frame>" }.
 * The file is ignored by git.
 */
const localFile = join(here, '..', 'demo-replacements.local.json');
const localReplacements = existsSync(localFile) ? JSON.parse(readFileSync(localFile, 'utf8')) : {};

/** POSTs that only read data, so they still go to the API. */
const readOnlyPosts = [
  /\/users\/login$/,
  /\/users\/available-dates\//,
  /\/customers\/[^/]+\/search$/,
];

/**
 * Answers a business settings save (PATCH /businesses/:id/<section>) the way the API would:
 * with the business as it is now, changed by `apply(business, body)`. The app puts that answer
 * in its store, so the screen shows the change without anything being saved.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} section E.g. "booking-policies" (see packages/shared/src/api/business).
 * @param {(business: any, body: any) => void} apply
 */
export async function answerBusinessUpdate(page, section, apply) {
  await page.route(new RegExp(`/business(es)?/[^/]+/${section}$`), async (route) => {
    const request = route.request();
    if (!['PATCH', 'PUT', 'POST'].includes(request.method())) return route.fallback();
    const id = new URL(request.url()).pathname.split('/')[2];
    const current = await page.context().request.get(`${api}/businesses/${id}`);
    const json = await current.json();
    if (!json.data)
      throw new Error(
        `Could not read business ${id}: ${current.status()} ${JSON.stringify(json).slice(0, 200)}`,
      );
    apply(json.data, request.postDataJSON());
    await route.fulfill({ status: 200, json });
  });
}

/**
 * Records one demo.
 *
 * @param {object} options
 * @param {string} options.name The folder in src/assets, e.g. "branding-demo".
 * @param {(context: FlowContext) => Promise<void>} options.flow Plays the flow once, calling
 *   `frame` for each step. It runs once per theme, so it must start from the same state.
 * @param {Record<string, string>} [options.replacements] More text to swap on screen.
 * @param {(page: import('@playwright/test').Page) => Promise<void>} [options.setup] Runs once
 *   after sign-in, e.g. to add `page.route` answers.
 * @param {boolean} [options.signIn] Sign in first (default true).
 *
 * @typedef {object} FlowContext
 * @property {import('@playwright/test').Page} page
 * @property {'light' | 'dark'} theme
 * @property {(step: { phase: number, caption: string, click?: import('@playwright/test').Locator | null, hold?: number, address?: string }) => Promise<void>} frame
 *   Saves the screen as the next frame. `click` is what the pointer clicks to get to the next one.
 * @property {(path: string) => Promise<void>} goto Opens a page of the app and waits for it to settle.
 */
export async function recordDemo({ name, flow, replacements = {}, setup, signIn = true }) {
  const outDir = join(site, 'src', 'assets', name);
  const swaps = { ...defaultReplacements, ...localReplacements, ...replacements };

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1.25,
    timezoneId: process.env.PIKSLOTS_TIME_ZONE ?? 'Asia/Karachi', // The demo business's time zone.
    locale: 'en-GB',
  });
  const page = await context.newPage();

  // Requests that would change data are answered here. Routes added later, by `setup` or the
  // flow, are tried first, so a flow can answer one of them with something more specific.
  await page.route(`${api}/**`, (route) => {
    const request = route.request();
    const method = request.method();
    if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return route.fallback();
    const path = new URL(request.url()).pathname;
    if (method === 'POST' && readOnlyPosts.some((pattern) => pattern.test(path))) {
      return route.fallback();
    }
    return route.fulfill({ status: method === 'POST' ? 201 : 200, json: { data: {} } });
  });

  if (signIn) {
    await page.goto(`${app}/login`, { waitUntil: 'networkidle' });
    await page.locator('input[name="email"]').fill(user);
    await page.locator('input[name="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('**/home**');
  }
  if (setup) await setup(page);

  const swap = (text) =>
    Object.entries(swaps).reduce((result, [from, to]) => result.replaceAll(from, to), text);

  const swapText = () =>
    page.evaluate((map) => {
      const apply = (text) =>
        Object.entries(map).reduce((result, [from, to]) => result.replaceAll(from, to), text);
      const walk = (root) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.nodeValue && node.nodeValue !== apply(node.nodeValue)) {
            node.nodeValue = apply(node.nodeValue);
          }
        }
      };
      walk(document.body);
      for (const field of document.querySelectorAll('input, textarea')) {
        if (field.value !== apply(field.value)) field.value = apply(field.value);
        if (field.placeholder && field.placeholder !== apply(field.placeholder)) {
          field.placeholder = apply(field.placeholder);
        }
      }
    }, swaps);

  /** Where an element sits, in percent of the viewport. This is where the pointer clicks. */
  const boxOf = async (locator) => {
    const box = await locator.boundingBox();
    if (!box) throw new Error(`Nothing to click for ${locator}`);
    const pct = (value, total) => Math.round((value / total) * 10000) / 100;
    return {
      x: pct(box.x, VIEWPORT.width),
      y: pct(box.y, VIEWPORT.height),
      w: pct(box.width, VIEWPORT.width),
      h: pct(box.height, VIEWPORT.height),
    };
  };

  const addressOf = (url) => swap(url.replace(/^https?:\/\//, '').replace(/\/$/, ''));

  let manifest;
  for (const theme of ['light', 'dark']) {
    await rm(join(outDir, theme), { recursive: true, force: true });
    await mkdir(join(outDir, theme), { recursive: true });
    const steps = [];

    await page.emulateMedia({ colorScheme: theme });
    // The dashboard reads its theme from localStorage, on its own origin (the last run may have
    // ended on a booking page); booking pages follow the colour scheme.
    if (signIn) {
      await page.goto(`${app}/home`, { waitUntil: 'networkidle' });
      await page.evaluate((value) => localStorage.setItem('theme', value), theme);
    }

    const frame = async ({ phase, caption, click = null, hold = 0, address }) => {
      if (/[.:]/.test(caption)) throw new Error(`Keep "." and ":" out of captions: "${caption}"`);
      await page.waitForTimeout(450);
      // A focus ring or a hover state left by the last click looks like a glitch in a still.
      await page.evaluate(
        () => document.activeElement instanceof HTMLElement && document.activeElement.blur(),
      );
      await page.mouse.move(0, VIEWPORT.height - 1);
      await swapText();
      const index = String(steps.length + 1).padStart(2, '0');
      const png = await page.screenshot();
      await sharp(png)
        .webp({ quality: 90 })
        .toFile(join(outDir, theme, `${index}.webp`));
      steps.push({
        frame: index,
        phase,
        caption,
        hold,
        click: click ? await boxOf(click) : null,
        address: address ?? addressOf(page.url()),
      });
      console.log(`${theme} ${index}  ${caption}`);
    };

    const goto = async (path) => {
      await page.goto(path.startsWith('http') ? path : `${app}${path}`, {
        waitUntil: 'networkidle',
      });
      await page.waitForTimeout(800);
    };

    await flow({ page, theme, frame, goto });

    // Click positions are the same in both themes; the manifest is written from the light run.
    manifest ??= { width: VIEWPORT.width, height: VIEWPORT.height, steps };
    if (steps.length !== manifest.steps.length) {
      throw new Error(
        `The ${theme} run saved ${steps.length} frames, the light run ${manifest.steps.length}.`,
      );
    }
    // The manifest's click boxes come from the light run, so the dark frames must match them.
    steps.forEach((step, index) => {
      const light = manifest.steps[index].click;
      const moved =
        Boolean(light) !== Boolean(step.click) ||
        (light && ['x', 'y', 'w', 'h'].some((key) => Math.abs(light[key] - step.click[key]) > 1));
      if (moved) console.warn(`Warning: frame ${step.frame} clicks elsewhere in the ${theme} run.`);
    });
  }

  await writeFile(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  await browser.close();
  console.log(`Saved ${manifest.steps.length} frames to src/assets/${name}/`);
}
