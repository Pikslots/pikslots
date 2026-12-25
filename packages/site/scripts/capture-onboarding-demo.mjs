/**
 * Records the guided onboarding demo: a new business fills in its account and business details
 * on the first-run setup page, creates its workspace, signs in and lands on its dashboard.
 *
 *   node scripts/capture-onboarding-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/onboarding-demo/. See scripts/lib/demo-recorder.mjs.
 * The app shows onboarding only on a fresh install, so the script answers the status check as
 * "not set up yet", and the request that would create the workspace is answered by the
 * recorder's default stub. The sign-in at the end uses the local seeded account, shown under the
 * demo name, so nothing changes in the app.
 */
import { api, recordDemo } from './lib/demo-recorder.mjs';

const user = process.env.PIKSLOTS_USER ?? 'afaqjaved';
const password = process.env.PIKSLOTS_PASSWORD ?? 'admin12345';

let created = false; // Set once the workspace is "created"; the login page checks the status too.

await recordDemo({
  name: 'onboarding-demo',
  signIn: false,
  replacements: { Afaq: 'Sara' }, // The dashboard greets the account by first name.
  setup: async (page) => {
    await page.route(`${api}/onboarding/status`, (route) =>
      route.fulfill({ status: 200, json: { data: { isOnboardingComplete: created } } }),
    );
  },
  flow: async ({ page, frame, goto }) => {
    await page.context().clearCookies(); // The light run ends signed in; start each run signed out.
    created = false;

    // 1. Your account ────────────────────────────────────────────────────────────────────
    const ACCOUNT = 'Create your account';
    await goto('/onboarding');
    const main = page.getByRole('main');
    const firstName = main.getByRole('textbox', { name: 'First name' });
    await frame({ phase: 1, caption: 'Set up in one page', click: firstName, hold: 900 });

    await firstName.fill('Sara');
    await main.getByRole('textbox', { name: 'Last name' }).fill('Ahmed');
    await main.getByRole('textbox', { name: 'Work email' }).fill('sara@acmestudio.com');
    await main.getByRole('textbox', { name: 'Username' }).fill('sara');
    await main.getByRole('textbox', { name: 'Password' }).fill('demo-password-1');
    const businessName = main.getByRole('textbox', { name: 'Business name' });
    await businessName.scrollIntoViewIfNeeded();
    await frame({ phase: 1, caption: ACCOUNT, click: businessName });

    // 2. Your business ───────────────────────────────────────────────────────────────────
    await businessName.fill('Acme Studio');
    const industry = main.getByRole('button', { name: 'Industry' });
    await frame({ phase: 2, caption: 'Name your business', click: industry });

    await industry.click();
    const salon = page.getByRole('option', { name: /Salon/ }).first();
    await salon.waitFor();
    await frame({ phase: 2, caption: 'Pick your industry', click: salon });

    await salon.click();
    const timezone = main.getByRole('button', { name: 'Default timezone' });
    await timezone.click();
    await page.getByPlaceholder('Search timezones...').pressSequentially('London', { delay: 60 });
    const london = page.getByRole('option', { name: /London/ }).first();
    await london.waitFor();
    await frame({ phase: 2, caption: 'Choose your time zone', click: london });

    await london.click();
    const create = main.getByRole('button', { name: 'Create my workspace' });
    await create.scrollIntoViewIfNeeded();
    await frame({ phase: 2, caption: 'Create your workspace', click: create });

    // 3. Start taking bookings ───────────────────────────────────────────────────────────
    created = true;
    await create.click();
    await page.getByText('Welcome aboard!').waitFor();
    await frame({ phase: 3, caption: 'Your workspace is ready', hold: 900 });

    await page.waitForURL('**/login', { timeout: 15000 });
    await page.waitForLoadState('networkidle');
    await page.locator('input[name="userNameOrEmail"]').fill(user);
    await page.locator('input[name="password"]').fill(password);
    const signIn = page.locator('button[type="submit"]');
    await frame({ phase: 3, caption: 'Sign in', click: signIn });

    // The frame shows the demo name in the field; sign in with the real one.
    await page.locator('input[name="userNameOrEmail"]').fill(user);
    await signIn.click();
    await page.waitForURL('**/home**');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1200);
    await frame({ phase: 3, caption: 'Start taking bookings', hold: 2200 });
  },
});
