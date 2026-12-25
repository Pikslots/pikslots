/**
 * Cuts the full-window captures down to the focused crops used on the site.
 *
 *   bun run screenshots        (from packages/site)
 *
 * Input:  src/assets/screenshots/raw/<source>-light.png and <source>-dark.png,
 *         written by scripts/capture-screenshots.mjs
 * Output: src/assets/screenshots/<name>.png (light) and <name>-dark.png (dark)
 *
 * Crop rectangles are given on a 1568px-wide grid, whatever the capture's real resolution is,
 * so they stay valid if captures are taken at a different pixel density. If the app's layout
 * changes, open a raw capture, measure the new region and update the recipe.
 */
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'screenshots');
const rawDir = join(root, 'raw');

/** Width of the grid the rectangles below are measured on. */
const GRID = 1568;

type Theme = 'light' | 'dark';
type Rect = { left: number; top: number; width: number; height: number };

interface Recipe {
  /** Raw capture name, without the -light/-dark suffix. */
  source: string;
  /** Themes to produce. Defaults to both. */
  themes?: Theme[];
  crops: { name: string; rect: Rect }[];
}

const recipes: Recipe[] = [
  {
    source: 'booking-page',
    crops: [{ name: 'booking-page', rect: { left: 362, top: 0, width: 832, height: 628 } }],
  },
  {
    source: 'appearance',
    crops: [
      { name: 'branding-options', rect: { left: 428, top: 140, width: 562, height: 384 } },
      { name: 'branding-preview', rect: { left: 1076, top: 231, width: 365, height: 528 } },
    ],
  },
  {
    source: 'booking-setup',
    crops: [{ name: 'booking-setup', rect: { left: 428, top: 118, width: 592, height: 586 } }],
  },
  {
    source: 'booking-policies',
    crops: [{ name: 'booking-policies', rect: { left: 428, top: 150, width: 620, height: 140 } }],
  },
  {
    source: 'team',
    crops: [{ name: 'team', rect: { left: 424, top: 56, width: 900, height: 304 } }],
  },
  {
    source: 'notifications',
    crops: [{ name: 'notifications', rect: { left: 428, top: 122, width: 620, height: 286 } }],
  },
  {
    // The light calendar on the site is a hand-picked capture with more bookings in it,
    // so only the dark one is produced here. It is used whole, in a browser frame.
    source: 'calendar',
    themes: ['dark'],
    crops: [{ name: 'calendar', rect: { left: 0, top: 0, width: 1568, height: 759 } }],
  },
  {
    // The session dialog, opened on a class session with a short guest list
    source: 'class-session',
    crops: [{ name: 'class-session', rect: { left: 601, top: 52, width: 366, height: 656 } }],
  },
  {
    // The Classes tab of the new-appointment dialog: class, price, seats and three guests
    source: 'class-session-new',
    crops: [{ name: 'class-session-new', rect: { left: 552, top: 134, width: 464, height: 469 } }],
  },
  {
    // The page a customer opens from "Manage booking" in their email
    source: 'manage-booking',
    crops: [{ name: 'manage-booking', rect: { left: 503, top: 212, width: 563, height: 340 } }],
  },
  {
    // Online payments and refunds taken through YooKassa
    source: 'payments',
    crops: [{ name: 'payments', rect: { left: 222, top: 72, width: 1330, height: 322 } }],
  },
  {
    // The Umami dialog on Integrations, connected
    source: 'umami',
    crops: [{ name: 'umami', rect: { left: 418, top: 120, width: 732, height: 520 } }],
  },
];

for (const recipe of recipes) {
  for (const theme of recipe.themes ?? (['light', 'dark'] as Theme[])) {
    const file = join(rawDir, `${recipe.source}-${theme}.png`);
    const { width = GRID, height = 0 } = await sharp(file).metadata();
    const scale = width / GRID;

    for (const crop of recipe.crops) {
      const left = Math.round(crop.rect.left * scale);
      const top = Math.round(crop.rect.top * scale);
      const region = {
        left,
        top,
        width: Math.min(Math.round(crop.rect.width * scale), width - left),
        height: Math.min(Math.round(crop.rect.height * scale), height - top),
      };
      const name = theme === 'dark' ? `${crop.name}-dark.png` : `${crop.name}.png`;
      await sharp(file).extract(region).png({ compressionLevel: 9 }).toFile(join(root, name));
      console.log(`${recipe.source}-${theme}.png -> ${name} (${region.width}x${region.height})`);
    }
  }
}
