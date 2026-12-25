/**
 * Records the team and roles demo: invite a team member, pick their role, then see them in the
 * team with that role.
 *
 *   node scripts/capture-team-roles-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/team-roles-demo/. See scripts/lib/demo-recorder.mjs.
 * The invite is answered by the script, and the team list is given the invited member, so
 * nothing changes in the app and no email is sent.
 */
import { api, recordDemo } from './lib/demo-recorder.mjs';

const invitee = {
  firstName: 'Nora',
  lastName: 'Ali',
  username: 'nora.ali',
  email: 'nora.ali@example.com',
  role: 'Enhanced',
};
const INVITEE_ID = '00000000-0000-4000-8000-00000000a11e';

let invited = false; // Set once the invite is "sent"; reset for each theme.

/** The invited member, built from another member so it has every field the app reads. */
const asInvitee = (member) => ({
  ...member,
  id: INVITEE_ID,
  username: invitee.username,
  email: invitee.email,
  name: { firstName: invitee.firstName, lastName: invitee.lastName },
  role: invitee.role,
  status: 'invited',
  avatarUrl: null,
  bookingUrl: invitee.username,
  emailVerified: false,
  inviteExpired: false,
  lastLoginAt: null,
});

await recordDemo({
  name: 'team-roles-demo',
  replacements: { Afaq: 'Sara', Javed: 'Ahmed' }, // The team list shows first and last names as separate text.
  setup: async (page) => {
    await page.route(`${api}/users/invite`, (route) => {
      invited = true;
      return route.fulfill({ status: 201, json: { data: {} } });
    });
    await page.route(`${api}/users/business/*`, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      if (invited && Array.isArray(body.data) && body.data.length) {
        body.data.push(asInvitee(body.data[body.data.length - 1]));
      }
      await route.fulfill({ response, json: body });
    });
    // Anything the app asks about the invited member alone has no data behind it.
    await page.route(new RegExp(`${api}/.*${INVITEE_ID}`), async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      return route.fulfill({ json: { data: [] } });
    });
  },
  flow: async ({ page, frame, goto }) => {
    invited = false;
    const main = page.getByRole('main');
    const dialog = page.getByRole('dialog');

    // 1. Invite ────────────────────────────────────────────────────────────────────────────
    const INVITE = 'Invite a team member';
    await goto('/home/settings/team');
    const open = main.getByText('Your team').locator('xpath=following::button[1]');
    await frame({ phase: 1, caption: INVITE, click: open, hold: 400 });

    await open.click();
    const first = dialog.getByPlaceholder('John', { exact: true });
    await first.waitFor();
    await frame({ phase: 1, caption: INVITE, click: first });

    await first.fill(invitee.firstName);
    await dialog.getByPlaceholder('Doe', { exact: true }).fill(invitee.lastName);
    await dialog.getByPlaceholder('john_doe').fill(invitee.username);
    await dialog.getByPlaceholder('john@example.com').fill(invitee.email);

    // 2. Role ──────────────────────────────────────────────────────────────────────────────
    const ROLE = 'Pick what they can do';
    const role = dialog.getByRole('button', { name: 'Select a role' });
    await frame({ phase: 2, caption: ROLE, click: role });

    await role.click();
    const option = page.getByRole('option', { name: invitee.role, exact: true });
    await option.waitFor();
    // Only the platform owner can hand out "Platform Owner"; a business owner never sees it.
    await page.getByRole('option', { name: 'Platform Owner' }).evaluate((node) => node.remove());
    await frame({ phase: 2, caption: 'Each role sees a little more', click: option });

    await option.click();
    const send = dialog.getByRole('button', { name: 'Send Invite' });
    await frame({ phase: 2, caption: ROLE, click: send });

    // 3. In the team ───────────────────────────────────────────────────────────────────────
    await send.click();
    await page.getByText('Team member invited successfully').waitFor();
    const member = main.getByRole('button', {
      name: new RegExp(`${invitee.firstName} ${invitee.lastName}`),
    });
    await member.waitFor();
    await frame({ phase: 3, caption: 'The invite is on its way', click: member, hold: 600 });
    await page.getByText('Team member invited successfully').waitFor({ state: 'hidden' });

    await member.click();
    await page.waitForTimeout(1000);
    await frame({ phase: 3, caption: 'Their role sets what they can do', hold: 2400 });
  },
});
