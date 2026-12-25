/**
 * Records the documented API demo: find an endpoint in the API reference, then try it against
 * the API and read the answer.
 *
 *   node scripts/capture-api-demo.mjs   (from packages/site, with the API running and ENABLE_API_DOCS=true)
 *
 * Output: src/assets/api-demo/. See scripts/lib/demo-recorder.mjs.
 * The reference is the published one (PIKSLOTS_DOCS_URL, by default docs.pikslots.com), which
 * has no "try it" panel, so the endpoint is tried in the interactive docs the API itself serves
 * at /api. The request is a GET to a public endpoint, so nothing changes in the app.
 */
import { api, recordDemo } from './lib/demo-recorder.mjs';

const docs = process.env.PIKSLOTS_DOCS_URL ?? 'https://docs.pikslots.com';
const SLUG = 'acme-studio';
const OPERATION = '/public-booking-page/{businessSlug}/booking-details';

await recordDemo({
  name: 'api-demo',
  signIn: false,
  flow: async ({ page, frame, goto }) => {
    // 1. Find the endpoint ────────────────────────────────────────────────────────────────
    await goto(`${docs}/en/reference/`);
    await frame({ phase: 1, caption: 'Every endpoint is documented', hold: 1400 });

    const operation = page.getByRole('link', { name: /Get public booking page details/ });
    await operation.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 220)); // Leave the section heading in view.
    await page.waitForTimeout(400);
    await frame({ phase: 1, caption: 'Find the endpoint you need', click: operation });

    await operation.click();
    await page.waitForURL('**/public-booking-get-booking-page-details/**');
    await page.waitForLoadState('networkidle');
    await frame({ phase: 1, caption: 'Parameters, responses and examples', hold: 1800 });

    // 2. Try it ──────────────────────────────────────────────────────────────────────────
    const TRY = 'Try it against your API';
    const address = 'api.pikslots.com/api'; // Without the hash Swagger UI adds for the open endpoint.
    await goto(`${api}/api`);
    await page.addStyleTag({ content: '.swagger-ui .topbar { display: none; }' }); // It follows the colour scheme itself.
    const block = page.locator('.opblock').filter({ hasText: OPERATION }).first();
    const summary = block.locator('.opblock-summary');
    await summary.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -160));
    await frame({ phase: 2, caption: TRY, click: summary, address });

    await summary.click();
    const tryItOut = block.getByRole('button', { name: 'Try it out' });
    await tryItOut.waitFor();
    await frame({ phase: 2, caption: TRY, click: tryItOut, address });

    await tryItOut.click();
    await block.locator('input[placeholder="businessSlug"]').fill(SLUG);
    const execute = block.getByRole('button', { name: 'Execute' });
    await execute.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 200));
    await frame({ phase: 2, caption: 'Fill in the business slug', click: execute, address });

    await execute.click();
    const result = block.locator('.responses-inner .live-responses-table').first();
    await result.waitFor();
    await block.getByText('Server response').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 120));
    await frame({ phase: 2, caption: 'The real answer from the API', hold: 2600, address });
  },
});
