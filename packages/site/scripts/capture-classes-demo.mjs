/**
 * Records the group classes demo: schedule a session of a class in the calendar, then a
 * customer books a seat in it on the booking page.
 *
 *   node scripts/capture-classes-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/classes-demo/. See scripts/lib/demo-recorder.mjs.
 * Needs a "Styling workshop" class in the local demo data. The new
 * session and the seat are answered by the script, and the calendar and booking page are given
 * the new session, so nothing changes in the app.
 */
import { api, bookingPage, recordDemo } from './lib/demo-recorder.mjs';

const CLASS = 'Styling workshop';
const SESSION_ID = '00000000-0000-4000-8000-0000000c1a55';
const START = '15:30'; // In the business's time zone, on the next Monday.
const guest = {
  firstName: 'Emma',
  lastName: 'Wilson',
  phone: '7700900101',
  email: 'emma.wilson@example.com',
};

const CLASS_ADDRESS = 'acme-studio.pikslots.com'; // The class page's own address ends in a long id.

let created = null; // The session "created" in the calendar; reset for each theme.

await recordDemo({
  name: 'classes-demo',
  setup: async (page) => {
    await page.route(`${api}/class-sessions/register`, (route) => {
      created = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: { data: {} } });
    });
    // The calendar reads the new session back.
    await page.route(new RegExp(`${api}/class-sessions/business/[^/]+\\?`), async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const sample = body.data?.[0];
      if (created && sample) {
        body.data.push({
          ...sample,
          id: SESSION_ID,
          sessionRef: 'CS4MDEMO1',
          userId: created.userId,
          startTime: created.startTime,
          endTime: created.endTime,
          guestCount: 0,
          customerIds: [],
          label: created.label ?? sample.label,
        });
      }
      await route.fulfill({ response, json: body });
    });
    // The booking page lists it first, with every seat free.
    await page.route(`${api}/public-booking-page/*/classes/*`, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const sample = body.data?.sessions?.[0];
      if (created && sample) {
        body.data.sessions.unshift({
          ...sample,
          id: SESSION_ID,
          startTime: created.startTime,
          endTime: created.endTime,
          seatsLeft: sample.seats,
        });
      }
      await route.fulfill({ response, json: body });
    });
    await page.route(`${api}/public-booking/class-sessions/register`, (route) =>
      route.fulfill({
        status: 201,
        json: {
          data: {
            message: 'success',
            bookingRef: 'BK7Q2M4XP',
            sessionRef: 'CS4MDEMO1',
            payment: null,
          },
        },
      }),
    );
  },
  flow: async ({ page, frame, goto }) => {
    created = null;
    const dialog = page.getByRole('dialog', { name: 'New appointment' });

    // 1. Schedule a session ────────────────────────────────────────────────────────────────
    const SCHEDULE = 'Schedule a class session';
    await goto('/home/bookings');
    const add = page.locator('header [data-slot="dropdown-menu-trigger"]');
    await frame({ phase: 1, caption: SCHEDULE, click: add, hold: 600 });

    await add.click();
    const newBooking = page.getByRole('menuitem', { name: 'New booking' });
    await newBooking.waitFor();
    await frame({ phase: 1, caption: SCHEDULE, click: newBooking });

    await newBooking.click();
    await dialog.waitFor();
    await page.waitForTimeout(500);
    await dialog.getByRole('tab', { name: 'Classes' }).click();
    const panel = dialog.getByRole('tabpanel', { name: 'Classes' });
    const pickClass = panel.getByRole('button', { name: 'Select a class' });
    await frame({ phase: 1, caption: SCHEDULE, click: pickClass });

    await pickClass.click();
    const option = page.getByRole('option', { name: new RegExp(CLASS) });
    await option.waitFor();
    await frame({ phase: 1, caption: 'Pick the class, day and time', click: option });

    await option.click();
    // The next Monday, picked before the frame is saved.
    await panel.locator('button[aria-haspopup="dialog"]').first().click();
    const day = page.locator('[data-bits-day]:not([data-disabled]):not([data-outside-month])');
    const monday = await day.evaluateAll((cells) =>
      cells.findIndex((cell) => {
        const value = cell.getAttribute('data-value');
        return (
          value &&
          new Date(`${value}T12:00:00`).getDay() === 1 &&
          new Date(`${value}T12:00:00`) > new Date()
        );
      }),
    );
    await day.nth(monday).click();
    await dialog.getByRole('textbox', { name: 'Start time' }).fill(START);
    await panel.getByRole('button', { name: /Afaq Javed|Sara Ahmed/ }).click(); // Maya runs the workshops.
    await page.getByRole('option', { name: 'Maya Chen' }).click();
    await dialog.getByText('Add label').click();
    await page.getByRole('menuitem', { name: 'Confirmed' }).click();
    const create = dialog.getByRole('button', { name: 'Create booking' });
    await frame({ phase: 1, caption: 'Pick the class, day and time', click: create, hold: 900 });

    await create.click();
    await page.getByText('Class session created').waitFor();
    await page.waitForTimeout(800);
    await frame({ phase: 1, caption: 'The session is on the calendar', hold: 1400 });
    await page.getByText('Class session created').waitFor({ state: 'hidden' });

    // 2. A customer books a seat ───────────────────────────────────────────────────────────
    const BOOK = 'A customer books a seat';
    await goto(bookingPage);
    const classCard = page.getByRole('button', { name: new RegExp(`^${CLASS}`) });
    await classCard.scrollIntoViewIfNeeded();
    await frame({ phase: 2, caption: BOOK, click: classCard });

    await classCard.click();
    const session = page.getByRole('button', { name: /8 seats left/ }).first();
    await session.waitFor();
    await frame({ phase: 2, caption: BOOK, click: session, address: CLASS_ADDRESS });

    await session.click();
    await page.getByPlaceholder('Jane', { exact: true }).fill(guest.firstName);
    await page.getByPlaceholder('Doe', { exact: true }).fill(guest.lastName);
    await page.getByRole('textbox', { name: /^\+/ }).fill(guest.phone);
    await page.getByPlaceholder('jane@example.com').fill(guest.email);
    const confirm = page.getByRole('button', { name: 'Confirm booking' });
    await frame({
      phase: 2,
      caption: 'They add their details',
      click: confirm,
      address: CLASS_ADDRESS,
    });

    await confirm.click();
    await page.getByText('Booking confirmed successfully').waitFor();
    await page.waitForTimeout(1200);
    await frame({ phase: 2, caption: 'Their seat is booked', hold: 2600, address: CLASS_ADDRESS });
  },
});
