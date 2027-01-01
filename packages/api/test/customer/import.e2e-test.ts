import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { UserRole } from '@pikslots/domain';
import {
  CUSTOMER_ENDPOINTS,
  type CreateCustomerImportResponse,
  type CustomerImportResponse,
} from '@pikslots/shared';

import { authHeader, tokenFor } from '../common/auth';
import { endpointFor } from '../common/endpoint-path';
import { errorBody, successBody } from '../common/http-envelope';
import { s3ObjectExists } from '../common/s3-test-client';
import { setupCustomerTestContext } from './support/customer-test-context';
import {
  createCustomer,
  createOwningBusiness,
} from './support/customer-fixtures';

interface Caller {
  role: UserRole;
  businessId: string | null;
  userId: string;
}

describe('Customer CSV import', () => {
  const ctx = setupCustomerTestContext();
  let businessId: string;
  let owner: Caller;

  beforeAll(async () => {
    businessId = await createOwningBusiness(ctx);
    owner = { role: 'Business Owner', businessId, userId: randomUUID() };
  });

  async function auth(caller: Caller) {
    return authHeader(
      await tokenFor(
        ctx.sessionCacheService,
        caller.role,
        caller.businessId,
        caller.userId,
      ),
    );
  }

  async function createImport(
    caller: Caller,
    body: { fileName: string; size: number },
    targetBusinessId = businessId,
  ) {
    return request(ctx.app.getHttpServer())
      .post(
        endpointFor(CUSTOMER_ENDPOINTS.CREATE_IMPORT, {
          businessId: targetBusinessId,
        }),
      )
      .set(await auth(caller))
      .send(body);
  }

  async function startImport(caller: Caller, importId: string) {
    return request(ctx.app.getHttpServer())
      .post(endpointFor(CUSTOMER_ENDPOINTS.START_IMPORT, { importId }))
      .set(await auth(caller));
  }

  async function expectStatus(
    pending: Promise<request.Response>,
    status: number,
  ): Promise<request.Response> {
    const response = await pending;
    expect(response.status).toBe(status);
    return response;
  }

  async function findImport(caller: Caller, importId: string) {
    return request(ctx.app.getHttpServer())
      .get(endpointFor(CUSTOMER_ENDPOINTS.FIND_IMPORT, { importId }))
      .set(await auth(caller));
  }

  async function waitUntilFinished(
    importId: string,
  ): Promise<CustomerImportResponse> {
    const deadline = Date.now() + 20_000;
    for (;;) {
      const response = await findImport(owner, importId);
      const body = successBody<CustomerImportResponse>(response).data;
      if (body.status === 'completed' || body.status === 'failed') return body;
      if (Date.now() > deadline)
        throw new Error(`import ${importId} still ${body.status}`);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  /** create → upload to the presigned URL → start → wait for the worker. */
  async function importCsv(csv: string): Promise<CustomerImportResponse> {
    const created = await expectStatus(
      createImport(owner, {
        fileName: 'customers.csv',
        size: Buffer.byteLength(csv),
      }),
      201,
    );
    const { importId, uploadUrl } =
      successBody<CreateCustomerImportResponse>(created).data;

    const upload = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'text/csv' },
      body: csv,
    });
    expect(upload.ok).toBe(true);

    await expectStatus(startImport(owner, importId), 200);
    return waitUntilFinished(importId);
  }

  it('imports valid rows, reports invalid ones, and deletes the file', async () => {
    const tag = randomUUID().slice(0, 8);
    const csv = [
      '﻿First Name,Last Name,Email,Primary Phone,Instagram,Notes',
      `Ada,Lovelace,ada.${tag}@example.com,+44 20 7946 0958,https://instagram.com/ada,'=1+1`,
      `,Nobody,nobody.${tag}@example.com,,,`,
      `Alan,,alan.${tag}@example.com,,,`,
      `Copy,Cat,ADA.${tag}@example.com,,,`,
    ].join('\r\n');

    const result = await importCsv(csv);

    expect(result.status).toBe('completed');
    expect(result.created).toBe(2);
    expect(result.failed).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.issues).toEqual([
      { row: 3, kind: 'failed', errors: ['First Name is required'] },
      { row: 5, kind: 'skipped', errors: ['Same Email as row 2'] },
    ]);

    const ada = await ctx.db
      .selectFrom('customers')
      .selectAll()
      .where('business_id', '=', businessId)
      .where('email', '=', `ada.${tag}@example.com`)
      .executeTakeFirstOrThrow();
    expect(ada.notes).toBe('=1+1');
    expect(ada.customer_social_links).toEqual({
      instagram: 'https://instagram.com/ada',
    });

    const stored = await ctx.db
      .selectFrom('customer_imports')
      .select('file_key')
      .where('id', '=', result.id)
      .executeTakeFirstOrThrow();
    expect(
      await s3ObjectExists(
        { client: ctx.s3Client, bucket: ctx.s3Bucket },
        stored.file_key,
      ),
    ).toBe(false);
  });

  it('skips everything when the same file is imported again', async () => {
    const tag = randomUUID().slice(0, 8);
    const csv = [
      'First Name,Email',
      `Re,re1.${tag}@example.com`,
      `Re,re2.${tag}@example.com`,
    ].join('\n');

    expect((await importCsv(csv)).created).toBe(2);

    const again = await importCsv(csv);
    expect(again.created).toBe(0);
    expect(again.skipped).toBe(2);
    expect(again.issues[0].errors).toEqual([
      'Email already belongs to an existing customer',
    ]);
  });

  it('skips a row whose email belongs to a customer registered by hand', async () => {
    const existing = await createCustomer(ctx, businessId);
    const result = await importCsv(
      ['First Name,Email', `Hand,${existing.email!.toUpperCase()}`].join('\n'),
    );
    expect(result.created).toBe(0);
    expect(result.skipped).toBe(1);
  });

  it('fails a file without a First Name column', async () => {
    const result = await importCsv('Name,Email\nAda,ada@example.com');
    expect(result.status).toBe('failed');
    expect(result.error).toMatch(/First Name/);
  });

  it('denies importing into another business', async () => {
    const response = await createImport(
      {
        role: 'Business Owner',
        businessId: 'another-business',
        userId: randomUUID(),
      },
      { fileName: 'customers.csv', size: 10 },
    );
    expect(response.status).toBe(403);
    expect(errorBody(response).message).toBe('Access Denied');
  });

  it('rejects a file that is not a CSV, or too large', async () => {
    expect(
      (await createImport(owner, { fileName: 'customers.xlsx', size: 10 }))
        .status,
    ).toBe(400);
    expect(
      (
        await createImport(owner, {
          fileName: 'customers.csv',
          size: 21 * 1024 * 1024,
        })
      ).status,
    ).toBe(400);
  });

  it('allows one import at a time per business, and fails a start without an upload', async () => {
    const first = await expectStatus(
      createImport(owner, {
        fileName: 'customers.csv',
        size: 10,
      }),
      201,
    );
    const { importId } = successBody<CreateCustomerImportResponse>(first).data;

    const second = await createImport(owner, {
      fileName: 'customers.csv',
      size: 10,
    });
    expect(second.status).toBe(409);

    // Nothing was uploaded: starting fails the import, which frees the business.
    const start = await startImport(owner, importId);
    expect(start.status).toBe(400);
    expect(errorBody(start).message).toBe('The file has not been uploaded');

    await expectStatus(
      createImport(owner, { fileName: 'customers.csv', size: 10 }),
      201,
    );
  });

  it.each(['Admin', 'Enhanced', 'Standard'] as const)(
    'refuses %s, who may not import customers',
    async (role) => {
      const caller: Caller = { role, businessId, userId: randomUUID() };
      const response = await createImport(caller, {
        fileName: 'customers.csv',
        size: 10,
      });
      expect(response.status).toBe(403);
    },
  );

  it('only lets the creator start an import', async () => {
    const otherBusinessId = await createOwningBusiness(ctx);
    const creator: Caller = {
      role: 'Business Owner',
      businessId: otherBusinessId,
      userId: randomUUID(),
    };
    const created = await expectStatus(
      createImport(
        creator,
        { fileName: 'customers.csv', size: 10 },
        otherBusinessId,
      ),
      201,
    );
    const { importId } =
      successBody<CreateCustomerImportResponse>(created).data;

    const response = await startImport(
      {
        role: 'Business Owner',
        businessId: otherBusinessId,
        userId: randomUUID(),
      },
      importId,
    );
    expect(response.status).toBe(403);
  });
});
