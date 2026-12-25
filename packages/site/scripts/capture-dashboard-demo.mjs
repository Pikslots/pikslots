/**
 * Records the dashboard demo: today's appointments and the week ahead on the home screen, then
 * the calendar, then the next appointment opened, ready to change.
 *
 *   node scripts/capture-dashboard-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/dashboard-demo/. See scripts/lib/demo-recorder.mjs.
 * Nothing is changed: the flow only opens screens. It needs demo data in the
 * local database, with bookings in the week around today.
 */
import { recordDemo } from './lib/demo-recorder.mjs';

await recordDemo({
  name: 'dashboard-demo',
  replacements: {
    'Good morning, Afaq': 'Good morning, Sara',
    'Good afternoon, Afaq': 'Good afternoon, Sara',
    'Good evening, Afaq': 'Good evening, Sara',
    AJ: 'SA',
  }, // The greeting and avatar of the signed-in owner.
  flow: async ({ page, frame, goto }) => {
    const main = page.getByRole('main');

    // 1. Today ──────────────────────────────────────────────────────────────────────────
    await goto('/home');
    await main.getByText('Up next').waitFor();
    // The greeting shows a random quote, which can wrap differently in each theme and move the
    // buttons below it. Show the same one in both, so the click positions match.
    await page.evaluate((quote) => {
      const paragraph = [...document.querySelectorAll('main p')].find((p) =>
        p.textContent.includes(' — '),
      );
      if (paragraph) paragraph.textContent = quote;
    }, '“Until we can manage time, we can manage nothing else.” — Peter Drucker');
    await frame({ phase: 1, caption: 'Today at a glance', hold: 1800 });
    await frame({ phase: 1, caption: 'Who is coming in next', hold: 1600 });

    // 2. The week ahead ─────────────────────────────────────────────────────────────────
    const calendar = main.getByRole('button', { name: 'View calendar' });
    await frame({ phase: 2, caption: 'The week ahead, day by day', click: calendar, hold: 1400 });

    await calendar.click();
    await page.waitForURL('**/home/bookings');
    await page.waitForTimeout(1500);
    const next = page.locator('.fc-day-today .fc-event').first(); // Today's first appointment in the month view.
    await frame({ phase: 2, caption: 'Every booking on one calendar', click: next, hold: 1200 });

    // 3. Open the next one ──────────────────────────────────────────────────────────────
    await next.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await page.waitForTimeout(600);
    const edit = dialog.getByRole('button', { name: 'Edit' });
    await frame({ phase: 3, caption: 'Open the next appointment', click: edit, hold: 1800 });

    await edit.click();
    await page.getByText('Edit appointment').waitFor();
    await page.waitForTimeout(1000);
    await frame({ phase: 3, caption: 'Change it in a click', hold: 2400 });
  },
});
