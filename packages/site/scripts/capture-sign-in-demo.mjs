/**
 * Records the secure sign-in demo: reset a forgotten password with an emailed code, sign in,
 * then review a team member's sessions and sign one of them out.
 *
 *   node scripts/capture-sign-in-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/sign-in-demo/. See scripts/lib/demo-recorder.mjs.
 * The password reset and the session removal are answered by the script, and the sessions list
 * is a fixed demo list, so nothing changes in the app. Only the sign-in itself reaches the API,
 * with the seeded platform owner (a demo address is typed on screen instead of its username).
 */
import { api, app, recordDemo } from './lib/demo-recorder.mjs';

const USER = process.env.PIKSLOTS_USER ?? 'afaqjaved'; // The seeded platform owner. Typed on screen as DEMO_EMAIL.
const DEMO_EMAIL = 'sara@acmestudio.com';
const PASSWORD = process.env.PIKSLOTS_PASSWORD ?? 'admin12345';
const NEW_PASSWORD = 'Morning-Light-42'; // Only ever typed into masked fields.

/** The sessions shown for the team member, newest first. */
const demoSessions = (template, userId) => {
  const hours = (n) => new Date(Date.now() - n * 3_600_000).toISOString();
  const days = (n) => new Date(Date.now() + n * 86_400_000).toISOString();
  return [
    {
      id: '7f3c2a10-4b1d-4e2a-9c51-0d6a1b2c3d41',
      os: 'macOS',
      browser: 'Chrome',
      country: 'GB',
      issuedAt: hours(1),
      expiresAt: days(7),
      isExpired: false,
    },
    {
      id: '2b8e6d4f-91a0-4c7b-8e3f-5a2d1c0b9e72',
      os: 'iOS',
      browser: 'Safari',
      country: 'GB',
      issuedAt: hours(20),
      expiresAt: days(6),
      isExpired: false,
    },
    {
      id: 'c41d9e83-6f25-4a1b-b7d0-3e8f2a6c5b13',
      os: 'Windows',
      browser: 'Edge',
      country: 'DE',
      issuedAt: hours(70),
      expiresAt: days(4),
      isExpired: false,
    },
  ].map((session) => ({ ...template, ...session, userId }));
};

const removed = new Set(); // Sessions signed out during the current run.

await recordDemo({
  name: 'sign-in-demo',
  signIn: false,
  replacements: { Afaq: 'Sara', Javed: 'Ahmed' }, // The owner's names also appear on their own, e.g. "Good morning, Afaq".
  setup: async (page) => {
    // The address typed on screen is a demo one; the API gets the seeded account's username.
    await page.route(`${api}/users/login`, (route) => {
      const body = route.request().postDataJSON();
      if (body?.usernameOrEmail === DEMO_EMAIL) body.usernameOrEmail = USER;
      return route.fallback({ postData: JSON.stringify(body) });
    });
    await page.route(`${api}/users/password/verify-otp`, (route) =>
      route.fulfill({ status: 201, json: { data: { resetToken: 'demo-reset-token' } } }),
    );

    await page.route(new RegExp(`${api}/sessions/user/[^/]+$`), async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const userId = new URL(route.request().url()).pathname.split('/').pop();
      const response = await route.fetch();
      const body = await response.json();
      const template = { role: 'Admin', businessId: null, ...(body.data?.[0] ?? {}) };
      body.data = demoSessions(template, userId).filter((session) => !removed.has(session.id));
      await route.fulfill({ response, json: body });
    });
    await page.route(new RegExp(`${api}/sessions/[0-9a-f-]+$`), (route) => {
      if (route.request().method() !== 'DELETE') return route.fallback();
      removed.add(new URL(route.request().url()).pathname.split('/').pop());
      return route.fulfill({ status: 200, json: { data: { message: 'success' } } });
    });
  },
  flow: async ({ page, frame, goto }) => {
    // Every run starts signed out, with the theme following the colour scheme.
    removed.clear();
    await page.context().clearCookies();
    await goto('/login');
    await page.evaluate(() => localStorage.clear());

    // 1. Reset a password ───────────────────────────────────────────────────────────────
    const RESET = 'Forgot your password';
    await goto('/login');
    const forgot = page.getByRole('link', { name: 'Forgot your password?' });
    await frame({ phase: 1, caption: RESET, click: forgot, hold: 400 });

    await forgot.click();
    await page.getByRole('heading', { name: 'Forgot your password?' }).waitFor();
    await page.getByRole('textbox', { name: 'Email' }).fill(DEMO_EMAIL);
    const sendCode = page.getByRole('button', { name: 'Send code' });
    await frame({ phase: 1, caption: 'Get a code by email', click: sendCode });

    await sendCode.click();
    const otp = page.locator('input[autocomplete="one-time-code"], [data-input-otp]').first();
    await otp.waitFor();
    await otp.pressSequentially('482913', { delay: 40 });
    const verify = page.getByRole('button', { name: 'Verify code' });
    await frame({ phase: 1, caption: 'Enter the 6-digit code', click: verify });

    await verify.click();
    const passwords = page.locator('input[type="password"]');
    await passwords.first().waitFor();
    await passwords.nth(0).fill(NEW_PASSWORD);
    await passwords.nth(1).fill(NEW_PASSWORD);
    const setPassword = page.locator('button[type="submit"]').last();
    await frame({ phase: 1, caption: 'Choose a new password', click: setPassword });

    await setPassword.click();
    const backToLogin = page.getByRole('button', { name: /login/i }).last();
    await backToLogin.waitFor();
    await frame({ phase: 1, caption: 'Password changed', click: backToLogin, hold: 600 });

    // 2. Sign in ─────────────────────────────────────────────────────────────────────────
    await backToLogin.click();
    await page.waitForURL('**/login');
    await page.waitForTimeout(600);
    await page.locator('input[name="userNameOrEmail"]').fill(DEMO_EMAIL);
    await page.locator('input[name="password"]').fill(PASSWORD);
    const login = page.locator('button[type="submit"]');
    await frame({ phase: 2, caption: 'Sign in', click: login });

    await login.click();
    await page.waitForURL('**/home**');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1200);
    await frame({ phase: 2, caption: 'Signed in to your dashboard', hold: 900 });

    // 3. Review sessions ─────────────────────────────────────────────────────────────────
    const REVIEW = 'See where your team is signed in';
    await goto(`${app}/home/settings/team`);
    const maya = page.getByRole('button', { name: /Maya Chen/ });
    await frame({ phase: 3, caption: REVIEW, click: maya });

    await maya.click();
    const sessionsTab = page.getByRole('tab', { name: 'Sessions' });
    await page.waitForTimeout(600);
    await frame({ phase: 3, caption: REVIEW, click: sessionsTab });

    await sessionsTab.click();
    await page.getByText('Windows · Edge').waitFor();
    const signOut = page.getByRole('tabpanel').getByRole('button').last();
    await frame({
      phase: 3,
      caption: 'Sign out a device you do not know',
      click: signOut,
      hold: 900,
    });

    await signOut.click();
    await page.getByText('Windows · Edge').waitFor({ state: 'hidden' });
    await frame({ phase: 3, caption: 'That device is signed out', hold: 1600 });
  },
});
