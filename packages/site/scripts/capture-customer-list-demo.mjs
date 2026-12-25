/**
 * Records the customer list demo: search for a customer, open their appointment history, then
 * read their notes and book them again.
 *
 *   node scripts/capture-customer-list-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/customer-list-demo/. See scripts/lib/demo-recorder.mjs.
 * Nothing is changed: the flow only searches and opens tabs. It needs demo data in the
 * local database, including a customer Emma Wilson with bookings and notes.
 */
import { recordDemo } from './lib/demo-recorder.mjs';

const CUSTOMER = 'Emma Wilson';

await recordDemo({
  name: 'customer-list-demo',
  // Customers from the development database that are not part of the demo data.
  replacements: {
    'Jane Test': 'Jane Turner',
    'jane.test@example.com': 'jane.turner@example.com',
  },
  flow: async ({ page, frame, goto }) => {
    const main = page.getByRole('main');

    // 1. Find a customer ───────────────────────────────────────────────────────────────
    const FIND = 'Find a customer';
    await goto('/home/customers');
    const search = main.getByRole('textbox', { name: 'Search' });
    await frame({ phase: 1, caption: FIND, click: search, hold: 600 });

    await search.pressSequentially('emm', { delay: 80 });
    await page.waitForTimeout(900);
    const result = main.getByRole('button', { name: `E ${CUSTOMER}` });
    await frame({ phase: 1, caption: FIND, click: result });

    await result.click();
    await page.waitForTimeout(1000);
    const appointments = main.getByRole('tab', { name: 'Appointments' });
    await frame({
      phase: 1,
      caption: 'Their details in one place',
      click: appointments,
      hold: 400,
    });

    // 2. Their history ─────────────────────────────────────────────────────────────────
    await appointments.click();
    await main
      .getByRole('tabpanel', { name: 'Appointments' })
      .getByRole('button')
      .first()
      .waitFor();
    await page.waitForTimeout(600);
    const notes = main.getByRole('tab', { name: 'Notes' });
    await frame({ phase: 2, caption: 'Every past and upcoming visit', click: notes, hold: 1600 });

    // 3. Their notes ───────────────────────────────────────────────────────────────────
    await notes.click();
    await page.waitForTimeout(1000);
    const book = main.getByRole('button', { name: 'Book appointment' });
    await frame({ phase: 3, caption: 'Notes the whole team can see', click: book, hold: 1800 });

    await book.click();
    await page.getByText('New appointment').waitFor();
    await page.waitForTimeout(1200);
    await frame({ phase: 3, caption: 'Book them again in a click', hold: 2200 });
  },
});
