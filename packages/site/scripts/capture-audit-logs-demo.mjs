/**
 * Records the audit logs demo: edit a booking, then find the change in the activity log.
 *
 *   node scripts/capture-audit-logs-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/audit-logs-demo/. See scripts/lib/demo-recorder.mjs.
 * The edit is answered by the script, which then adds the entry the API would have written to
 * the activity log, so nothing changes in the app. Sign-in entries (each recording run adds
 * one) are left out of the log, so it reads like a working week.
 */
import { api, recordDemo } from './lib/demo-recorder.mjs';

const NOTE = 'Asked for a fringe trim too';

let edited = null; // The booking edited in this run, once saved: { id, at }.

await recordDemo({
  name: 'audit-logs-demo',
  replacements: { Afaq: 'Sara' },
  setup: async (page) => {
    await page.route(new RegExp(`^${api}/bookings/[^/?]+$`), async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      const id = new URL(route.request().url()).pathname.split('/').pop();
      edited = { id, at: new Date().toISOString() };
      await route.fulfill({ status: 200, json: { data: { message: 'success' } } });
    });

    await page.route(`${api}/audit-logs**`, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      const body = await response.json();
      const logs = body.data.filter((log) => !/\.user\.log(in|out)$/.test(log.action));
      if (edited) {
        const { user } = body.data.find((log) => log.user?.username === 'afaqjaved') ?? {};
        logs.unshift({
          id: '00000000-0000-4000-8000-00000000a001',
          businessId: logs[0]?.businessId ?? null,
          userId: user?.id ?? logs[0]?.userId,
          userType: 'user',
          action: 'audit.log.booking.updated',
          description: 'Booking was updated',
          entityType: 'booking',
          entityId: edited.id,
          occurredAt: edited.at,
          ipAddress: null,
          metadata: null,
          createdAt: edited.at,
          user: user ?? null,
        });
      }
      await route.fulfill({ response, json: { ...body, data: logs } });
    });
  },
  flow: async ({ page, frame, goto }) => {
    edited = null;
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }); // YYYY-MM-DD in the demo business's time zone.

    // 1. Edit a booking ──────────────────────────────────────────────────────────────────
    const EDIT = 'Edit a booking';
    await goto('/home/bookings');
    const booking = page.locator(`[data-date="${today}"]`).getByText('Blow-dry').first();
    await frame({ phase: 1, caption: EDIT, click: booking, hold: 400 });

    await booking.click();
    const details = page.getByRole('dialog');
    const edit = details.getByRole('button', { name: 'Edit' });
    await edit.waitFor();
    await frame({ phase: 1, caption: EDIT, click: edit });

    await edit.click();
    const form = page.getByRole('dialog', { name: 'Edit appointment' });
    await form.waitFor();
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape'); // The service list opens by itself; close it.
    if (!(await form.isVisible())) throw new Error('Escape closed the edit form');
    const notes = form.getByRole('textbox', {
      name: 'Anything to remember for this appointment...',
    });
    await frame({ phase: 1, caption: 'Add a note', click: notes });

    await notes.fill(NOTE);
    const save = form.getByRole('button', { name: 'Save changes' });
    await frame({ phase: 1, caption: 'Add a note', click: save });

    await save.click();
    await page.getByText('Booking updated successfully').waitFor();
    await frame({ phase: 1, caption: 'Booking updated', hold: 600 });
    await page.getByText('Booking updated successfully').waitFor({ state: 'hidden' });

    // 2. See it in the log ───────────────────────────────────────────────────────────────
    const settings = page.getByRole('link', { name: 'Settings' });
    await frame({ phase: 2, caption: 'Open the activity log', click: settings });

    await goto('/home/settings');
    const logsLink = page.getByRole('link', { name: 'Activity Logs' });
    await frame({ phase: 2, caption: 'Open the activity log', click: logsLink });

    await logsLink.click();
    await page.waitForURL('**/settings/logs');
    await page.getByText('Booking was updated').first().waitFor();
    await page.waitForTimeout(600);
    await frame({ phase: 2, caption: 'Who changed what, and when', hold: 2400 });
  },
});
