/**
 * Records the S3-compatible storage demo: upload photos to the business gallery, save, and see
 * them on the booking page.
 *
 *   node scripts/capture-storage-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/storage-demo/. See scripts/lib/demo-recorder.mjs.
 * The photos are drawn by this script. The uploads and the save are answered by the script,
 * and the booking page is given the photos, so nothing changes in the app or the bucket.
 */
import { mkdtemp, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { answerBusinessUpdate, api, bookingPage, recordDemo } from './lib/demo-recorder.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(join(here, '..', 'package.json'))('sharp');

// ── Demo photos: three salon corners, drawn as simple scenes ──────────────────────────────
const scenes = {
  'mirror.png': { wall: ['#f5e6d8', '#e8cdb5'], accent: '#c08457', shape: 'mirror' },
  'chairs.png': { wall: ['#e9e4f5', '#c9bde8'], accent: '#6d28d9', shape: 'chairs' },
  'plants.png': { wall: ['#e4f1ea', '#bcd9c8'], accent: '#15803d', shape: 'plants' },
};
const drawing = {
  mirror: (a) =>
    `<ellipse cx="600" cy="330" rx="170" ry="220" fill="#fff" fill-opacity="0.75" stroke="${a}" stroke-width="18"/><rect x="380" y="610" width="440" height="40" rx="8" fill="${a}"/><circle cx="960" cy="560" r="70" fill="${a}" fill-opacity="0.35"/>`,
  chairs: (a) =>
    [260, 600, 940]
      .map(
        (x) =>
          `<rect x="${x - 90}" y="380" width="180" height="150" rx="40" fill="${a}"/><rect x="${x - 70}" y="250" width="140" height="150" rx="40" fill="${a}" fill-opacity="0.8"/><rect x="${x - 8}" y="530" width="16" height="120" fill="#3f3f46"/><rect x="${x - 70}" y="640" width="140" height="18" rx="9" fill="#3f3f46"/>`,
      )
      .join(''),
  plants: (a) =>
    [300, 600, 900]
      .map(
        (x, i) =>
          `<rect x="${x - 70}" y="520" width="140" height="150" rx="14" fill="#a16207"/>${[0, 1, 2, 3, 4].map((j) => `<ellipse cx="${x + (j - 2) * 40}" cy="${430 - (j % 2) * 70 - i * 10}" rx="38" ry="110" fill="${a}" fill-opacity="${0.6 + j * 0.08}" transform="rotate(${(j - 2) * 18} ${x} 520)"/>`).join('')}`,
      )
      .join(''),
};
const images = await mkdtemp(join(tmpdir(), 'pikslots-storage-'));
const photos = [];
for (const [file, scene] of Object.entries(scenes)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${scene.wall[0]}"/><stop offset="1" stop-color="${scene.wall[1]}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#w)"/><rect y="660" width="1200" height="140" fill="#000" fill-opacity="0.08"/>${drawing[scene.shape](scene.accent)}</svg>`;
  const path = join(images, file);
  await sharp(Buffer.from(svg)).png().toFile(path);
  photos.push({ file, path });
}

/** Where the "uploaded" photos are served from once saved. Answered by the script. */
const assets = `${api}/demo-assets`;
const photoUrls = photos.map((photo) => `${assets}/${photo.file}`);

await recordDemo({
  name: 'storage-demo',
  setup: async (page) => {
    await page.route(`${assets}/*`, async (route) => {
      const photo = photos.find((each) => route.request().url().endsWith(each.file)) ?? photos[0];
      await route.fulfill({ contentType: 'image/png', body: await readFile(photo.path) });
    });
    // The presigned upload address points back at the API, where the default stub takes the PUT.
    await page.route(`${api}/s3/presigned-upload`, (route) =>
      route.fulfill({ status: 201, json: { data: { url: `${api}/demo-upload` } } }),
    );
    await answerBusinessUpdate(page, 'appearance', (business) => {
      business.brandAppearanceDetails = {
        ...business.brandAppearanceDetails,
        gallaryPhotosUrls: photoUrls,
      };
    });
    await page.route(`${api}/public-booking-page/*/booking-details`, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.data.business.brandApperanceDetails = {
        ...body.data.business.brandApperanceDetails,
        gallaryPhotosUrls: photoUrls,
      };
      await route.fulfill({ response, json: body });
    });
  },
  flow: async ({ page, frame, goto }) => {
    const main = page.getByRole('main');
    const dialog = page.getByRole('dialog');

    // 1. Upload ────────────────────────────────────────────────────────────────────────────
    const UPLOAD = 'Add photos to your gallery';
    await goto('/home/settings/brand/appearance');
    const open = main.getByRole('button', { name: 'Upload photos' });
    await open.scrollIntoViewIfNeeded();
    await frame({ phase: 1, caption: UPLOAD, click: open, hold: 400 });

    await open.click();
    const pick = dialog.getByRole('button', { name: 'Upload photos' });
    await pick.waitFor();
    await frame({ phase: 1, caption: UPLOAD, click: pick });

    for (const photo of photos) {
      await dialog.locator('input[type="file"]').setInputFiles(photo.path);
      await page.waitForTimeout(500);
    }
    const apply = dialog.getByRole('button', { name: 'Apply' });
    await frame({ phase: 1, caption: 'Pick the photos you want', click: apply });

    await apply.click();
    await dialog.waitFor({ state: 'hidden' });
    const save = main.getByRole('button', { name: 'Save' });
    await frame({ phase: 1, caption: 'Pick the photos you want', click: save });

    await save.click();
    await page
      .getByText(/saved successfully/)
      .first()
      .waitFor();
    await frame({ phase: 1, caption: 'Stored in your own S3 bucket', hold: 1200 });
    await page
      .getByText(/saved successfully/)
      .first()
      .waitFor({ state: 'hidden' });

    // 2. On the booking page ───────────────────────────────────────────────────────────────
    const SEE = 'Customers see them on your page';
    await goto(bookingPage);
    const gallery = page.getByRole('heading', { name: 'Gallery', level: 2 });
    await gallery.scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(600);
    const showAll = page.getByRole('button', { name: 'Show all photos' });
    await frame({ phase: 2, caption: SEE, click: showAll, hold: 1400 });

    await showAll.click();
    await page.waitForTimeout(1000);
    await frame({ phase: 2, caption: SEE, hold: 2200 });
  },
});
