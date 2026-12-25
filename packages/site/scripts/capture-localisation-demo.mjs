/**
 * Records the localisation demo: switch the booking page to Russian, a 24-hour clock and weeks
 * that start on Sunday, then see the booking page and its calendar follow.
 *
 *   node scripts/capture-localisation-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/localisation-demo/. See scripts/lib/demo-recorder.mjs.
 * The save is answered by the script, and the booking page is given the new settings, so
 * nothing changes in the app.
 */
import { answerBusinessUpdate, api, bookingPage, recordDemo } from './lib/demo-recorder.mjs';

/** The settings chosen in the demo, as the booking page reads them. */
const customization = { language: 'ru', timeFormat: '24 hours', weekStartsOn: 'sunday' };

/** Section labels as a Russian business would set them; the defaults are English words. */
const labels = { service: 'Услуги', class: 'Занятия', teamMember: 'Команда' };

await recordDemo({
  name: 'localisation-demo',
  replacements: { AJ: 'SA' }, // The account owner's initials, next to the demo name.
  setup: async (page) => {
    await answerBusinessUpdate(page, 'booking-customization', (business, body) => {
      for (const key of Object.keys(business.bookingCustomization)) {
        if (key in body) business.bookingCustomization[key] = body[key]; // The body also holds the label fields, which live elsewhere.
      }
    });
    await page.route(`${api}/public-booking-page/*/booking-details`, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      Object.assign(body.data.business.bookingCustomization, customization);
      Object.assign(body.data.business.bookingLabelOverrides, labels);
      await route.fulfill({ response, json: body });
    });
  },
  flow: async ({ page, frame, goto }) => {
    const main = page.getByRole('main');
    const pick = async (current, option, caption, phase = 1) => {
      const button = main.getByRole('button', { name: current, exact: true });
      await button.click();
      const choice = page.getByRole('option', { name: option, exact: true });
      await choice.waitFor();
      await frame({ phase, caption, click: choice });
      await choice.click();
      await page.waitForTimeout(300);
    };

    // 1. Choose the settings ─────────────────────────────────────────────────────────────
    await goto('/home/settings/booking-preferences/customization');
    await frame({
      phase: 1,
      caption: 'Pick a language',
      click: main.getByRole('button', { name: 'English', exact: true }),
      hold: 400,
    });
    await pick('English', 'Russian', 'Pick a language');

    await frame({
      phase: 1,
      caption: 'Choose a 12 or 24 hour clock',
      click: main.getByRole('button', { name: '12 Hours', exact: true }),
    });
    await pick('12 Hours', '24 Hours', 'Choose a 12 or 24 hour clock');

    await frame({
      phase: 1,
      caption: 'Start the week on any day',
      click: main.getByRole('button', { name: 'Monday', exact: true }),
    });
    await pick('Monday', 'Sunday', 'Start the week on any day');

    const save = main.getByRole('button', { name: 'Save' });
    await frame({ phase: 1, caption: 'Start the week on any day', click: save });

    await save.click();
    await page.getByText('Customization saved successfully').waitFor();
    await frame({ phase: 1, caption: 'Settings saved', hold: 600 });
    await page.getByText('Customization saved successfully').waitFor({ state: 'hidden' });

    // 2. The booking page follows ────────────────────────────────────────────────────────
    await goto(bookingPage);
    const member = page.getByRole('button', { name: 'MC Maya Chen' });
    await member.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await frame({
      phase: 2,
      caption: 'Your booking page speaks Russian',
      click: member,
      hold: 1200,
    });

    await member.click();
    const service = page.getByRole('button', { name: /^Women's cut/ });
    await service.waitFor();
    await frame({ phase: 2, caption: 'Your booking page speaks Russian', click: service });

    // 3. And so does the calendar ────────────────────────────────────────────────────────
    await service.click();
    await page.getByRole('application').waitFor();
    await page.waitForTimeout(1500);
    await frame({ phase: 3, caption: 'Weeks start on Sunday, times in 24 hours', hold: 2600 });
  },
});
