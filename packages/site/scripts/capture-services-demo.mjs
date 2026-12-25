/**
 * Records the services demo: add a service, put it in a service group and see it in the list.
 *
 *   node scripts/capture-services-demo.mjs   (from packages/site, with the API and app running)
 *
 * Output: src/assets/services-demo/. See scripts/lib/demo-recorder.mjs.
 * The new service is never saved: the create request is answered by the script, and the
 * service lists are given the new service afterwards, as they would be after a real save.
 */
import { api, recordDemo } from './lib/demo-recorder.mjs';

const NEW_ID = 'de300000-0000-7000-80ff-000000000001';
const newService = {
  title: 'Balayage',
  description: 'Hand-painted highlights for a soft, natural look.',
  duration: '150',
  cost: '9500',
  group: 'Colour',
};

let created = null; // The body of the create request, once it has been sent.

/** Answers a GET with the real response, changed by `change(data)` once the service exists. */
const addAfterCreate = (page, pattern, change) =>
  page.route(pattern, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const response = await route.fetch();
    const json = await response.json();
    if (created && Array.isArray(json.data)) change(json.data);
    await route.fulfill({ response, json });
  });

await recordDemo({
  name: 'services-demo',
  setup: async (page) => {
    let groups = [];
    await page.route(`${api}/service-groups/by-business/*`, async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      groups = json.data;
      await route.fulfill({ response, json });
    });
    await page.route(`${api}/services/register`, async (route) => {
      created = route.request().postDataJSON();
      await route.fulfill({
        status: 201,
        json: { data: { id: NEW_ID, ...created, colorCode: created.colorCode ?? '#db2777' } },
      });
    });
    await addAfterCreate(page, `${api}/services/by-business/*`, (data) =>
      data.push({
        id: NEW_ID,
        title: created.title,
        description: created.description,
        serviceAvatar: '',
        durationInMins: created.durationInMins,
        bufferTimeInMins: created.bufferTimeInMins,
        cost: created.cost,
        isHiddenFromBookingPage: false,
        businessId: created.businessId,
        colorCode: created.colorCode ?? '#db2777',
      }),
    );
    await addAfterCreate(page, `${api}/service-group-assignments/by-group/*`, (data) => {
      const groupId = groups.find((group) => group.name === newService.group)?.id;
      if (
        created.associatedServiceGroups?.includes(groupId) &&
        !data.some((s) => s.id === NEW_ID)
      ) {
        data.push({ id: NEW_ID, name: created.title });
      }
    });
    await page.route(`${api}/service-user-assignments/by-service/${NEW_ID}`, async (route) => {
      const users = await page.context().request.get(`${api}/users/business/${created.businessId}`);
      const { data } = await users.json();
      const people = (Array.isArray(data) ? data : (data?.items ?? []))
        .filter((user) => created.associatedUsers.includes(user.id))
        .map((user) => ({
          id: user.id,
          firstName: user.name.firstName,
          lastName: user.name.lastName,
        }));
      await route.fulfill({ status: 200, json: { data: people } });
    });
  },
  flow: async ({ page, frame, goto }) => {
    created = null;
    const main = page.getByRole('main');

    // 1. Add a service ─────────────────────────────────────────────────────────────────
    const ADD = 'Add a service';
    await goto('/home/services');
    const add = main.getByRole('button', { name: 'Add', exact: true });
    await frame({ phase: 1, caption: ADD, click: add, hold: 300 });

    await add.click();
    const serviceItem = page.getByRole('menuitem', { name: 'Service' });
    await serviceItem.waitFor();
    await frame({ phase: 1, caption: ADD, click: serviceItem });

    await serviceItem.click();
    await page.waitForURL('**/services/new');
    await page.waitForTimeout(800);
    const everyone = main.getByRole('checkbox', { name: 'Select all' });
    await frame({ phase: 1, caption: 'Choose who offers it', click: everyone });

    await everyone.click();
    const title = main.getByRole('textbox', { name: 'Title *' });
    await frame({ phase: 1, caption: 'Name it', click: title });

    await title.fill(newService.title);
    await main.getByRole('textbox', { name: 'Description' }).fill(newService.description);
    await main.getByRole('spinbutton', { name: 'Duration *' }).fill(newService.duration);
    await main.getByRole('spinbutton', { name: 'Cost' }).fill(newService.cost);
    const groupsButton = main.getByRole('button', { name: 'Select service groups' });
    await frame({ phase: 1, caption: 'Set its length and price', click: groupsButton });

    // 2. Put it in a group ───────────────────────────────────────────────────────────────
    const GROUP = 'Put it in a group';
    await groupsButton.click();
    const option = page.getByRole('option', { name: newService.group });
    await option.waitFor();
    await frame({ phase: 2, caption: GROUP, click: option });

    await option.click();
    await page.keyboard.press('Escape');
    const create = main.getByRole('button', { name: 'Create' });
    await frame({ phase: 2, caption: GROUP, click: create });

    // 3. See it in the list ─────────────────────────────────────────────────────────────
    await create.click();
    await page.waitForURL('**/home/services');
    await page.getByText('Service created successfully').waitFor();
    await page.waitForTimeout(800);
    const group = main.getByRole('button', { name: newService.group, exact: true });
    await frame({ phase: 3, caption: 'Service created', click: group, hold: 600 });
    await page.getByText('Service created successfully').waitFor({ state: 'hidden' });

    await group.click();
    await main.getByRole('button', { name: new RegExp(`^${newService.title}`) }).waitFor();
    await frame({ phase: 3, caption: 'It sits in its group', hold: 2400 });
  },
});
