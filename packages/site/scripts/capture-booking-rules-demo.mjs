/**
 * Records the booking rules demo: set a lead time, a cancellation window and a booking policy,
 * then see the policy on the booking page.
 *
 *   node scripts/capture-booking-rules-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/booking-rules-demo/. See scripts/lib/demo-recorder.mjs.
 * The save is answered by the script, and the booking page is given the new rules, so nothing
 * changes in the app.
 */
import { answerBusinessUpdate, api, bookingPage, recordDemo } from './lib/demo-recorder.mjs';

const POLICY =
  'Please give us 24 hours notice to move or cancel. Late cancellations may be charged 50%.';

/** The rules set in the demo, as the booking page reads them. */
const rules = {
  leadTime: { unit: 'days', value: 1 },
  cancellationPolicy: { unit: 'hours', value: 24 },
  bookingPolicyText: POLICY,
  showPolicyOnBookingPage: true,
};

await recordDemo({
  name: 'booking-rules-demo',
  setup: async (page) => {
    await answerBusinessUpdate(page, 'booking-policies', (business, body) => {
      business.bookingPolicies = { ...business.bookingPolicies, ...body };
    });
    await page.route(`${api}/public-booking-page/*/booking-details`, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.data.business.bookingPolicies = { ...body.data.business.bookingPolicies, ...rules };
      await route.fulfill({ response, json: body });
    });
  },
  flow: async ({ page, frame, goto }) => {
    // 1. Set the rules ──────────────────────────────────────────────────────────────────
    const SET = 'Set your booking rules';
    await goto('/home/settings/booking-preferences/booking-policies');
    const main = page.getByRole('main');
    const leadTime = main.getByRole('spinbutton').first();
    await frame({ phase: 1, caption: SET, click: leadTime, hold: 400 });

    await leadTime.fill('1');
    const cancellation = main.getByRole('button', { name: 'any time' });
    await frame({ phase: 1, caption: 'Ask for a day of notice', click: cancellation });

    await cancellation.click();
    const hours = page.getByRole('option', { name: 'Hours' });
    await hours.waitFor();
    await frame({ phase: 1, caption: 'Set a cancellation window', click: hours });

    await hours.click();
    await page.waitForTimeout(300);
    const cancellationValue = main.getByRole('spinbutton').nth(2);
    if (await cancellationValue.count()) await cancellationValue.fill('24');
    const policy = main.getByRole('textbox', { name: 'Type your policy or share a link' });
    await frame({ phase: 1, caption: 'Set a cancellation window', click: policy });

    await policy.fill(POLICY);
    const showOnPage = main.getByRole('switch');
    await frame({ phase: 1, caption: 'Write your booking policy', click: showOnPage });

    await showOnPage.click();
    const save = main.getByRole('button', { name: 'Save' });
    await frame({ phase: 1, caption: 'Write your booking policy', click: save });

    await save.click();
    await page.getByText('Booking policies saved successfully').waitFor();
    await frame({ phase: 1, caption: 'Rules saved', hold: 900 });
    await page.getByText('Booking policies saved successfully').waitFor({ state: 'hidden' });

    // 2. The booking page shows them ────────────────────────────────────────────────────
    await goto(bookingPage);
    await frame({ phase: 2, caption: 'Customers see your policy before they book', hold: 2800 });
  },
});
