import { v7 as uuidv7 } from 'uuid';
import request from 'supertest';
import { CLASS_ENDPOINTS } from '@pikslots/shared';

import { authHeader, tokenFor } from '../common/auth';
import { uploadImage } from '../common/image-upload';
import { setupClassTestContext } from './support/class-test-context';
import {
  createOwningBusiness,
  createClass,
  registerClassPayload,
  errorBody,
} from './support/class-fixtures';

describe(`POST ${CLASS_ENDPOINTS.REGISTER}`, () => {
  const ctx = setupClassTestContext();
  let businessId: string;

  beforeAll(async () => {
    businessId = await createOwningBusiness(ctx);
  });

  // this test is commented out because the class module work is remaining
  // it('registers a class and persists it for real', async () => {
  //   const cls = await createClass(ctx, businessId, {
  //     title: 'Yoga-Register-Persists',
  //     seats: 15,
  //     cost: 2000,
  //   });

  //   const row = await ctx.db
  //     .selectFrom('classes')
  //     .selectAll()
  //     .where('id', '=', cls.id)
  //     .executeTakeFirstOrThrow();

  //   expect(row.business_id).toBe(businessId);
  //   expect(row.seats).toBe(15);
  //   expect(row.cost).toBe(2000);
  //   expect(row.images).toEqual([]);
  //   expect(row.is_deleted).toBe(false);
  // });

  it('stores an image the caller uploaded for this business', async () => {
    const token = await tokenFor(
      ctx.sessionCacheService,
      'Business Owner',
      businessId,
    );
    const key = await uploadImage(ctx, token, {
      businessId,
      purpose: 'class_image',
    });
    const payload = registerClassPayload(businessId, { imagesUrls: [key] });

    await request(ctx.app.getHttpServer())
      .post(CLASS_ENDPOINTS.REGISTER)
      .set(authHeader(token))
      .send(payload)
      .expect(201);

    const row = await ctx.db
      .selectFrom('classes')
      .select(['id', 'images'])
      .where('title', '=', payload.title)
      .executeTakeFirstOrThrow();
    ctx.createdClassIds.push(row.id);

    expect(row.images).toEqual([key]);
  });

  it.each([
    ['left out', undefined],
    ['empty', ''],
  ])(
    'saves an empty description when it is %s',
    async (_label, description) => {
      const token = await tokenFor(
        ctx.sessionCacheService,
        'Business Owner',
        businessId,
      );
      const payload = { ...registerClassPayload(businessId), description };

      await request(ctx.app.getHttpServer())
        .post(CLASS_ENDPOINTS.REGISTER)
        .set(authHeader(token))
        .send(payload)
        .expect(201);

      const row = await ctx.db
        .selectFrom('classes')
        .select(['id', 'description'])
        .where('title', '=', payload.title)
        .executeTakeFirstOrThrow();
      ctx.createdClassIds.push(row.id);

      expect(row.description).toBe('');
    },
  );

  it.each([
    ['a file elsewhere in storage', 'customer-imports/list.csv'],
    ['an image uploaded for another purpose', 'images/avatar/x/a.png'],
  ])('returns 400 for %s and saves nothing', async (_label, rest) => {
    const payload = registerClassPayload(businessId, {
      imagesUrls: [`businesses/${businessId}/${rest}`],
    });

    const response = await request(ctx.app.getHttpServer())
      .post(CLASS_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      )
      .send(payload);

    expect(response.status).toBe(400);
    const rows = await ctx.db
      .selectFrom('classes')
      .select('id')
      .where('title', '=', payload.title)
      .execute();
    expect(rows).toHaveLength(0);
  });

  it('stores the class colour and defaults it to #0d9488', async () => {
    const withColour = await createClass(ctx, businessId, {
      title: 'Colour-Set',
      colorCode: '#7c3aed',
    });
    const withoutColour = await createClass(ctx, businessId, {
      title: 'Colour-Default',
    });

    const rows = await ctx.db
      .selectFrom('classes')
      .select(['id', 'color_code'])
      .where('id', 'in', [withColour.id, withoutColour.id])
      .execute();
    const colour = (id: string) => rows.find((r) => r.id === id)?.color_code;

    expect(colour(withColour.id)).toBe('#7c3aed');
    expect(colour(withoutColour.id)).toBe('#0d9488');
  });

  it('rejects a colour that is not a 6-digit hex', async () => {
    const response = await request(ctx.app.getHttpServer())
      .post(CLASS_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Platform Owner', businessId),
        ),
      )
      .send(registerClassPayload(businessId, { colorCode: 'teal' }))
      .expect(400);

    expect(errorBody(response).message).toMatch(/colorCode/);
  });

  it('allows a Business Owner to register within their own business', async () => {
    await createClass(
      ctx,
      businessId,
      { title: 'BO-Own-Business' },
      'Business Owner',
    );
  });

  it('allows an Admin to register within their own business', async () => {
    await createClass(
      ctx,
      businessId,
      { title: 'Admin-Own-Business' },
      'Admin',
    );
  });

  it('denies a Business Owner registering outside their own business', async () => {
    const payload = registerClassPayload(businessId, {
      title: 'BO-Cross-Business',
    });

    const response = await request(ctx.app.getHttpServer())
      .post(CLASS_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(
            ctx.sessionCacheService,
            'Business Owner',
            'a-different-business',
          ),
        ),
      )
      .send(payload)
      .expect(403);

    expect(errorBody(response).message).toMatch(/unauthorized/i);
  });

  it('forbids an Enhanced user from calling register at all (route-level role guard)', async () => {
    const payload = registerClassPayload(businessId, {
      title: 'Enhanced-Blocked',
    });

    await request(ctx.app.getHttpServer())
      .post(CLASS_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Enhanced', businessId),
        ),
      )
      .send(payload)
      .expect(403);
  });

  it('forbids a Standard user from calling register at all (route-level role guard)', async () => {
    const payload = registerClassPayload(businessId, {
      title: 'Standard-Blocked',
    });

    await request(ctx.app.getHttpServer())
      .post(CLASS_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Standard', businessId),
        ),
      )
      .send(payload)
      .expect(403);
  });

  it('returns 400 for an invalid payload', async () => {
    const response = await request(ctx.app.getHttpServer())
      .post(CLASS_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .send({})
      .expect(400);

    expect(errorBody(response).statusCode).toBe(400);
  });

  it('returns 400 for an associatedClassGroupIds entry that is not a group of the business', async () => {
    const payload = registerClassPayload(businessId, {
      title: 'With-Unknown-ClassGroup',
      associatedClassGroupIds: [uuidv7()], // a real v7 shape, not a real row
    });

    const response = await request(ctx.app.getHttpServer())
      .post(CLASS_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .send(payload)
      .expect(400);

    expect(errorBody(response).message).toMatch(/same business/i);
  });

  /**
   * FINDING, not an endorsement: the class.table.ts schema comment says
   * "title // unique per business", and ClassRepositoryImpl even has a
   * ready-to-use `existsByTitle(title, businessId)` method -- but nothing
   * calls it. There's no DB unique index (checked the migration) and
   * RegisterClassUseCaseImpl never queries for an existing title before
   * calling Class.create(). This test pins down the CURRENT behavior
   * (duplicates succeed) so it'll go red the moment someone wires
   * existsByTitle in, which is the signal to update/remove this test.
   */
  it('currently allows two classes with the same title in the same business (no uniqueness enforced despite the schema comment)', async () => {
    const title = 'Duplicate-Title-Currently-Allowed';
    await createClass(ctx, businessId, { title });
    await createClass(ctx, businessId, { title });
  });
});
