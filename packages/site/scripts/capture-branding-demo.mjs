/**
 * Records the branding demo: pick a brand colour and button shape, add a logo and a banner,
 * then see the booking page in the new look.
 *
 *   node scripts/capture-branding-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/branding-demo/. See scripts/lib/demo-recorder.mjs.
 * The logo and banner are drawn by this script. The uploads and saves are answered by the
 * script, and the booking page is given the new look, so nothing changes in the app.
 */
import { mkdtemp, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { answerBusinessUpdate, api, bookingPage, recordDemo } from './lib/demo-recorder.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(join(here, '..', 'package.json'))('sharp');

const COLOR = { name: 'Purple', hex: '#8e44ad' };
const SHAPE = 'pill';

// ── Demo images ───────────────────────────────────────────────────────────────────────────
const images = await mkdtemp(join(tmpdir(), 'pikslots-branding-'));
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#db2777"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><circle cx="200" cy="200" r="130" fill="none" stroke="#fff" stroke-width="14"/><text x="200" y="245" font-family="Georgia, serif" font-size="130" font-weight="700" fill="#fff" text-anchor="middle">A</text></svg>`;
const bubbles = Array.from(
  { length: 14 },
  (_, i) =>
    `<circle cx="${(i * 137) % 1600}" cy="${(i * 89) % 500}" r="${40 + ((i * 23) % 120)}" fill="#fff" fill-opacity="${0.05 + (i % 4) * 0.04}"/>`,
).join('');
const bannerSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="500"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4c1d95"/><stop offset="1" stop-color="#be185d"/></linearGradient></defs><rect width="1600" height="500" fill="url(#b)"/>${bubbles}<text x="800" y="275" font-family="Georgia, serif" font-size="96" fill="#fff" text-anchor="middle">Acme Studio</text></svg>`;
const logoFile = join(images, 'logo.png');
const bannerFile = join(images, 'banner.png');
await sharp(Buffer.from(logoSvg)).png().toFile(logoFile);
await sharp(Buffer.from(bannerSvg)).png().toFile(bannerFile);

/** Where the "uploaded" images are served from, once saved. Answered by the script. */
const assets = `${api}/demo-assets`;
const brandDetail = { brandLogoUrl: `${assets}/logo.png`, bannerImageUrl: `${assets}/banner.png` };

let lookSaved = false; // Set once the colour and shape are "saved"; reset for each theme.

await recordDemo({
  name: 'branding-demo',
  setup: async (page) => {
    await page.route(`${assets}/*`, async (route) => {
      const file = route.request().url().endsWith('banner.png') ? bannerFile : logoFile;
      await route.fulfill({ contentType: 'image/png', body: await readFile(file) });
    });
    // The presigned upload address points back at the API, where the default stub takes the PUT.
    await page.route(`${api}/s3/presigned-upload`, (route) =>
      route.fulfill({ status: 201, json: { data: { url: `${api}/demo-upload` } } }),
    );
    await answerBusinessUpdate(page, 'appearance', (business, body) => {
      business.brandAppearanceDetails = { ...business.brandAppearanceDetails, ...body };
      lookSaved = true;
    });
    // Once the look is "saved", the dashboard reads it back when a page loads.
    await page.route(new RegExp(`${api}/businesses(/[^/]+)?$`), async (route) => {
      if (route.request().method() !== 'GET' || !lookSaved) return route.fallback();
      const response = await route.fetch();
      const body = await response.json();
      for (const business of [body.data].flat()) {
        if (business?.brandAppearanceDetails) {
          Object.assign(business.brandAppearanceDetails, {
            brandColor: COLOR.hex,
            brandButtonShape: SHAPE,
          });
        }
      }
      await route.fulfill({ response, json: body });
    });
    await answerBusinessUpdate(page, 'brand-details', (business) => {
      business.brandDetail = { ...business.brandDetail, ...brandDetail };
      Object.assign(business.brandAppearanceDetails, {
        brandColor: COLOR.hex,
        brandButtonShape: SHAPE,
      }); // Keep the look saved in phase 1.
    });
    await page.route(`${api}/public-booking-page/*/booking-details`, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const { business } = body.data;
      business.brandDetail = { ...business.brandDetail, ...brandDetail };
      business.brandApperanceDetails = {
        ...business.brandApperanceDetails,
        brandColor: COLOR.hex,
        brandButtonShape: SHAPE,
      };
      await route.fulfill({ response, json: body });
    });
  },
  flow: async ({ page, frame, goto }) => {
    const main = page.getByRole('main');
    const dialog = page.getByRole('dialog');

    // 1. Colour and shape ──────────────────────────────────────────────────────────────────
    const LOOK = 'Pick your brand colour';
    lookSaved = false;
    await goto('/home/settings/brand/appearance');
    const color = main.getByRole('button', { name: COLOR.name, exact: true });
    await frame({ phase: 1, caption: LOOK, click: color, hold: 400 });

    await color.click();
    const shape = main.getByRole('button', { name: 'Pill', exact: true });
    await frame({ phase: 1, caption: 'Choose a button shape', click: shape });

    await shape.click();
    const saveLook = main.getByRole('button', { name: 'Save' });
    await frame({ phase: 1, caption: 'The preview follows along', click: saveLook });

    await saveLook.click();
    await page
      .getByText(/saved successfully/)
      .first()
      .waitFor();
    await page
      .getByText(/saved successfully/)
      .first()
      .waitFor({ state: 'hidden' });

    // 2. Logo and banner ───────────────────────────────────────────────────────────────────
    const IMAGES = 'Add your logo and banner';
    await goto('/home/settings/brand/brand-details');
    const uploadLogo = main.getByRole('button', { name: 'Upload logo' });
    await frame({ phase: 2, caption: IMAGES, click: uploadLogo });

    await page.getByTestId('logo-upload').setInputFiles(logoFile);
    const apply = dialog.getByRole('button', { name: 'Apply' });
    await apply.waitFor();
    await frame({ phase: 2, caption: IMAGES, click: apply });

    await apply.click();
    await dialog.waitFor({ state: 'hidden' });
    const uploadBanner = main.getByRole('button', { name: 'Upload banner image' });
    await frame({ phase: 2, caption: IMAGES, click: uploadBanner });

    await page.getByTestId('banner-upload').first().setInputFiles(bannerFile);
    await apply.waitFor();
    await frame({ phase: 2, caption: 'Frame your banner', click: apply });

    await apply.click();
    await dialog.waitFor({ state: 'hidden' });
    const saveImages = main.getByRole('button', { name: 'Save' });
    await frame({ phase: 2, caption: 'The preview follows along', click: saveImages });

    await saveImages.click();
    await page
      .getByText(/saved successfully/)
      .first()
      .waitFor();
    await frame({ phase: 2, caption: 'Your brand is saved', hold: 700 });
    await page
      .getByText(/saved successfully/)
      .first()
      .waitFor({ state: 'hidden' });

    // 3. The booking page ──────────────────────────────────────────────────────────────────
    await goto(bookingPage);
    await frame({ phase: 3, caption: 'Your booking page in your colours', hold: 2800 });
  },
});
