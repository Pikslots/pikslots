/**
 * Records the quick search demo: open search with the keyboard shortcut, jump to Customers and
 * open a customer, then jump to a settings page the same way.
 *
 *   node scripts/capture-quick-search-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/quick-search-demo/. See scripts/lib/demo-recorder.mjs.
 * Nothing is saved: the flow only opens pages.
 */
import { recordDemo } from './lib/demo-recorder.mjs';

await recordDemo({
  name: 'quick-search-demo',
  replacements: {
    'Jane Test': 'Jane Turner',
    Afaq: 'Sara', // The greeting uses the first name alone.
  },
  flow: async ({ page, frame, goto }) => {
    const input = page.getByRole('combobox', { name: 'Search pages' });
    const openSearch = async () => {
      await page.keyboard.press('ControlOrMeta+k');
      await input.waitFor();
      await page.waitForTimeout(300);
    };
    const type = async (text) => {
      await input.pressSequentially(text, { delay: 70 });
      await page.waitForTimeout(400);
    };

    // 1. Open search ─────────────────────────────────────────────────────────────────────
    await goto('/home');
    await frame({ phase: 1, caption: 'Press ⌘K anywhere', hold: 900 });

    await openSearch();
    await frame({ phase: 1, caption: 'Search opens over any page', hold: 500 });

    // 2. Jump to a customer ──────────────────────────────────────────────────────────────
    await type('cust');
    const customers = page.getByRole('option', { name: /^Customers/ });
    await frame({ phase: 2, caption: 'Type a few letters', click: customers });

    await customers.click();
    await page.waitForURL('**/home/customers');
    await page.waitForTimeout(800);
    const search = page.getByRole('main').getByRole('textbox', { name: 'Search' });
    await frame({ phase: 2, caption: 'Jump straight to Customers', click: search });

    await search.pressSequentially('Emma', { delay: 70 });
    await page.waitForTimeout(800);
    const emma = page.getByRole('main').getByRole('button', { name: 'E Emma Wilson' });
    await frame({ phase: 2, caption: 'Find the customer', click: emma });

    await emma.click();
    await page.waitForTimeout(900);
    await frame({ phase: 2, caption: 'Their details in one place', hold: 1400 });

    // 3. And to any setting ──────────────────────────────────────────────────────────────
    await openSearch();
    await type('polic');
    const policies = page.getByRole('option', { name: /^Booking policies/ });
    await frame({ phase: 3, caption: 'Settings are one search away too', click: policies });

    await policies.click();
    await page.waitForURL('**/booking-policies');
    await page.waitForTimeout(800);
    await frame({ phase: 3, caption: 'Settings are one search away too', hold: 1600 });
  },
});
