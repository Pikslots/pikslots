/**
 * Records the share demo: open "Share your Booking Page" from the sidebar, copy the link, take
 * the embed code for a website, then land on the booking page the link opens.
 *
 *   node scripts/capture-share-booking-page-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/share-booking-page-demo/. See scripts/lib/demo-recorder.mjs.
 * Nothing is saved: the flow only copies to the clipboard and opens pages.
 */
import { app, bookingPage, recordDemo } from './lib/demo-recorder.mjs';

await recordDemo({
  name: 'share-booking-page-demo',
  replacements: {
    'http://acme-studio.pikslots.com': 'https://acme-studio.pikslots.com', // Applied after the default swap of the dev host.
  },
  setup: async (page) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: app }); // Copy link and Copy code confirm with a toast only when the copy works.
  },
  flow: async ({ page, frame, goto }) => {
    const dialog = page.getByRole('dialog');
    const toastGone = (text) => page.getByText(text).waitFor({ state: 'hidden' });

    // 1. Share from the sidebar ─────────────────────────────────────────────────────────
    await goto('/home');
    const share = page
      .getByRole('region', { name: 'Share your Booking Page' })
      .getByRole('button', {
        name: 'Share',
        exact: true,
      });
    await frame({
      phase: 1,
      caption: 'Your Booking Page is one click away',
      click: share,
      hold: 600,
    });

    await share.click();
    await dialog.waitFor();
    const copyLink = dialog.getByRole('button', { name: 'Copy link' });
    await frame({
      phase: 1,
      caption: 'Every way to share in one place',
      click: copyLink,
      hold: 900,
    });

    await copyLink.click();
    await page.getByText('Link copied').waitFor();
    const addToWebsite = dialog.getByRole('button', { name: 'Add to website' });
    await frame({ phase: 1, caption: 'Copy your link in one click', click: addToWebsite });
    await toastGone('Link copied');

    // 2. Add it to a website ────────────────────────────────────────────────────────────
    await addToWebsite.click();
    const inline = dialog.getByRole('tab', { name: 'Inline embed' });
    await inline.waitFor();
    await frame({
      phase: 2,
      caption: 'Add a Book now button to your website',
      click: inline,
      hold: 600,
    });

    await inline.click();
    await page.waitForTimeout(300);
    const copyCode = dialog.getByRole('button', { name: 'Copy code' });
    await frame({ phase: 2, caption: 'Or show the page right inside your site', click: copyCode });

    await copyCode.click();
    await page.getByText('Code copied').waitFor();
    await frame({ phase: 2, caption: 'Copy the code and paste it in', hold: 900 });
    await toastGone('Code copied');

    // 3. Where the link goes ────────────────────────────────────────────────────────────
    await goto(bookingPage);
    await frame({ phase: 3, caption: 'Customers land on your Booking Page', hold: 2800 });
  },
});
