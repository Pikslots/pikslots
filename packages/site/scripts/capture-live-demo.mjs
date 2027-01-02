/**
 * Records the live demo's sign-in, shown on /demo/: open app.pikslots.com, paste the demo email
 * and password, and land on the dashboard.
 *
 *   node scripts/capture-live-demo.mjs   (from packages/site)
 *
 * Output: src/assets/live-demo/. See scripts/lib/demo-recorder.mjs.
 * Unlike the other recordings, this one plays on the public demo itself (app.pikslots.com and
 * api.pikslots.com), signed in with the shared demo account from src/config/site.ts. Set
 * PIKSLOTS_APP_URL and PIKSLOTS_API_URL to record another installation instead. The frames in the
 * repository were recorded locally, with PIKSLOTS_APP_URL=http://localhost:5173 and
 * PIKSLOTS_API_URL=http://localhost:3000 and a local demo@pikslots.com account (password
 * "pikslots") in the demo business; the address bar shows app.pikslots.com. Only the sign-in
 * reaches the API: anything that would change data is answered by the recorder.
 */
process.env.PIKSLOTS_APP_URL ??= 'https://app.pikslots.com';
process.env.PIKSLOTS_API_URL ??= 'https://api.pikslots.com';

const EMAIL = process.env.PIKSLOTS_DEMO_EMAIL ?? 'demo@pikslots.com'; // site.demo.email
const PASSWORD = process.env.PIKSLOTS_DEMO_PASSWORD ?? 'pikslots'; // site.demo.password

// Imported after the addresses are set: the recorder reads them when it loads.
const { recordDemo } = await import('./lib/demo-recorder.mjs');

await recordDemo({
  name: 'live-demo',
  signIn: false,
  replacements: { 'localhost:5173': 'app.pikslots.com' }, // Only matters when recording a local app.
  flow: async ({ page, frame, goto }) => {
    // Every run starts signed out, with the theme following the colour scheme.
    await page.context().clearCookies();
    await goto('/login');
    await page.evaluate(() => localStorage.clear());
    await goto('/login');

    const email = page.locator('input[name="email"]');
    const password = page.locator('input[name="password"]');
    const submit = page.locator('button[type="submit"]');

    // 1. Open the demo ──────────────────────────────────────────────────────────────────
    await frame({ phase: 1, caption: 'Open the live demo', click: email, hold: 500 });

    // 2. Paste the sign-in ──────────────────────────────────────────────────────────────
    await email.fill(EMAIL);
    await frame({ phase: 2, caption: 'Paste the demo email', click: password });

    await password.fill(PASSWORD);
    await frame({ phase: 2, caption: 'Paste the password', click: submit });

    // 3. Explore ────────────────────────────────────────────────────────────────────────
    // The frames swap text on screen, inputs included, so type the sign-in again as it is.
    await email.fill(EMAIL);
    await password.fill(PASSWORD);
    await submit.click();
    await page.waitForURL('**/home**');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);
    await frame({ phase: 3, caption: 'You are in the demo dashboard', hold: 2200 });
  },
});
