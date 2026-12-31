import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { CustomerLinks } from '@pikslots/domain';
import { CUSTOMER_ENDPOINTS, parseCsv } from '@pikslots/shared';

import { authHeader, tokenFor } from '../common/auth';
import { endpointFor } from '../common/endpoint-path';
import { setupCustomerTestContext } from './support/customer-test-context';
import { createOwningBusiness } from './support/customer-fixtures';

/** More than one page of the streamed export (1,000 rows per page). */
const CUSTOMER_COUNT = 1_005;

describe(`GET ${CUSTOMER_ENDPOINTS.EXPORT_BY_BUSINESS}`, () => {
  const ctx = setupCustomerTestContext();
  let businessId: string;

  beforeAll(async () => {
    businessId = await createOwningBusiness(ctx);
    const createdBy = randomUUID();
    const now = new Date();
    const audit = {
      created_at: now,
      created_by: createdBy,
      updated_at: now,
      updated_by: createdBy,
    };

    await ctx.db
      .insertInto('customers')
      .values(
        Array.from({ length: CUSTOMER_COUNT }, (_, i) => ({
          id: randomUUID(),
          first_name: `Export${i}`,
          last_name: 'Test',
          email: `export.${i}.${businessId}@example.com`,
          customer_social_links: {
            instagram: `https://instagram.com/e${i}`,
          } as unknown as CustomerLinks,
          business_id: businessId,
          is_deleted: false,
          ...audit,
        })),
      )
      .execute();

    // A soft-deleted customer must not be exported.
    await ctx.db
      .insertInto('customers')
      .values({
        id: randomUUID(),
        first_name: 'Deleted',
        last_name: 'Customer',
        email: `deleted.${businessId}@example.com`,
        customer_social_links: {} as CustomerLinks,
        business_id: businessId,
        ...audit,
        is_deleted: true,
        deleted_at: new Date(),
        deleted_by: createdBy,
      })
      .execute();
  });

  it('streams every active customer as a CSV that the import parser reads back', async () => {
    const response = await request(ctx.app.getHttpServer())
      .get(endpointFor(CUSTOMER_ENDPOINTS.EXPORT_BY_BUSINESS, { businessId }))
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      )
      .buffer(true)
      .parse((res, done) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (text += chunk));
        res.on('end', () => done(null, text));
      })
      .expect(200);

    expect(response.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(response.headers['content-disposition']).toMatch(
      /^attachment; filename="customers-\d{4}-\d{2}-\d{2}\.csv"$/,
    );

    const text = response.body as string;
    expect(text.startsWith('﻿')).toBe(true);

    const parsed = parseCsv(text);
    if (!parsed.ok) throw new Error('export is not valid CSV');
    const [header, ...rows] = parsed.rows;

    expect(header[0]).toBe('Customer ID');
    expect(rows).toHaveLength(CUSTOMER_COUNT);
    expect(new Set(rows.map((row) => row[0])).size).toBe(CUSTOMER_COUNT);
    expect(rows.some((row) => row[1] === 'Deleted')).toBe(false);
    expect(rows[0][header.indexOf('Instagram')]).toMatch(
      /^https:\/\/instagram\.com\/e\d+$/,
    );
  });

  it.each(['Admin', 'Enhanced', 'Standard'] as const)(
    'refuses %s, who may not export customers',
    async (role) => {
      const response = await request(ctx.app.getHttpServer())
        .get(endpointFor(CUSTOMER_ENDPOINTS.EXPORT_BY_BUSINESS, { businessId }))
        .set(
          authHeader(await tokenFor(ctx.sessionCacheService, role, businessId)),
        );
      expect(response.status).toBe(403);
    },
  );

  it('denies a caller from another business', async () => {
    const response = await request(ctx.app.getHttpServer())
      .get(endpointFor(CUSTOMER_ENDPOINTS.EXPORT_BY_BUSINESS, { businessId }))
      .set(
        authHeader(
          await tokenFor(
            ctx.sessionCacheService,
            'Business Owner',
            'another-business',
          ),
        ),
      );

    expect(response.status).toBe(403);
    expect((response.body as { message: string }).message).toBe(
      'Access Denied',
    );
  });

  it('returns 400 for a business id that is not a UUID', async () => {
    const response = await request(ctx.app.getHttpServer())
      .get(
        endpointFor(CUSTOMER_ENDPOINTS.EXPORT_BY_BUSINESS, { businessId: 'x' }),
      )
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      );

    expect(response.status).toBe(400);
    expect((response.body as { message: string }).message).toBe(
      'businessId must be a UUID',
    );
  });
});
