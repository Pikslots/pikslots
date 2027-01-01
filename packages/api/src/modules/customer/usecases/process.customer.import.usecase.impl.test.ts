import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  Customer,
  CustomerImport,
  ICustomerImportRepository,
  ICustomerRepository,
} from '@pikslots/domain';
import {
  CUSTOMER_CSV_SOCIAL_COLUMNS,
  CUSTOMER_IMPORT_LIMITS,
} from '@pikslots/shared';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { NotificationDispatchService } from '../../../shared/realtime/notification.dispatch.service';
import { AUDIT_LOG_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import { CUSTOMER_TEST_DATA } from '../repository/customer.test.data';
import { CustomerRepositoryTestImpl } from '../repository/customer.repository.fake.impl';
import {
  CUSTOMER_IMPORT_TEST_DATA,
  CustomerImportRepositoryTestImpl,
} from '../repository/customer.import.repository.fake.impl';
import { toCustomersCsv } from '../mappers/customer.csv.mapper';
import {
  CUSTOMER_IMPORT_CHUNK_SIZE,
  ProcessCustomerImportUseCaseImpl,
} from './process.customer.import.usecase.impl';

let nextId = 0;
jest.mock('uuid', () => ({
  v7: () => `uuid-${String(++nextId).padStart(6, '0')}`,
}));

const BUSINESS = 'business-1';
const EMPTY_BUSINESS = 'business-import-target';

function queuedImport(businessId = BUSINESS): CustomerImport {
  const created = CustomerImport.create({
    id: 'import-1',
    businessId,
    createdBy: 'user-1',
    fileKey: `businesses/${businessId}/customer-imports/import-1.csv`,
    fileName: 'customers.csv',
  });
  const queued = created.markQueued();
  if (!queued.ok) throw new Error('expected queued');
  return queued.value;
}

const csv = (...lines: string[]) => lines.join('\r\n');

/** `count` valid rows with unique emails and phones, numbered from `from`. */
function rows(count: number, from = 1): string[] {
  return Array.from({ length: count }, (_, i) => {
    const n = from + i;
    return `Person${n},Test,person${n}@import.test,+9-000-${String(n).padStart(4, '0')}`;
  });
}

const HEADER = 'First Name,Last Name,Email,Primary Phone';

describe('ProcessCustomerImportUseCaseImpl', () => {
  let useCase: ProcessCustomerImportUseCaseImpl;
  let customerRepository: CustomerRepositoryTestImpl;
  let s3: jest.Mocked<PikslotS3Service>;
  let dispatch: jest.Mock;
  let auditQueue: { add: jest.Mock };
  let originalCustomers: Customer[];

  function current(): CustomerImport {
    const found = CUSTOMER_IMPORT_TEST_DATA.find((i) => i.id === 'import-1');
    if (!found) throw new Error('import missing');
    return found;
  }

  function importedInto(businessId: string): Customer[] {
    return CUSTOMER_TEST_DATA.filter(
      (c) =>
        c.businessId === businessId &&
        c.createdBy === 'user-1' &&
        c.id.startsWith('uuid-'),
    );
  }

  async function run(text: string, customerImport = queuedImport()) {
    CUSTOMER_IMPORT_TEST_DATA.push(customerImport);
    s3.getObjectText.mockResolvedValue(text);
    return useCase.execute('import-1');
  }

  beforeEach(async () => {
    if (!originalCustomers) originalCustomers = [...CUSTOMER_TEST_DATA];
    CUSTOMER_TEST_DATA.length = 0;
    CUSTOMER_TEST_DATA.push(...originalCustomers);
    CUSTOMER_IMPORT_TEST_DATA.length = 0;
    nextId = 0;

    s3 = {
      getPresignedUploadUrl: jest.fn(),
      getPresignedDownloadUrl: jest.fn(),
      deleteFile: jest.fn().mockResolvedValue(undefined),
      getObjectSize: jest.fn(),
      getObjectText: jest.fn(),
      extractKeyFromUrl: jest.fn(),
    };
    dispatch = jest.fn().mockResolvedValue(undefined);
    auditQueue = { add: jest.fn().mockResolvedValue(undefined) };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        ProcessCustomerImportUseCaseImpl,
        { provide: ICustomerRepository, useClass: CustomerRepositoryTestImpl },
        {
          provide: ICustomerImportRepository,
          useClass: CustomerImportRepositoryTestImpl,
        },
        { provide: IPikslotS3Service, useValue: s3 },
        { provide: NotificationDispatchService, useValue: { dispatch } },
        { provide: getQueueToken(AUDIT_LOG_QUEUE), useValue: auditQueue },
      ],
    }).compile();

    useCase = moduleRef.get(ProcessCustomerImportUseCaseImpl);
    customerRepository = moduleRef.get(ICustomerRepository);
  });

  describe('a normal file', () => {
    it('creates the valid rows and reports the invalid ones', async () => {
      const result = await run(
        csv(
          HEADER,
          'Ada,Lovelace,ada@import.test,+44-20-7946-0001',
          ',NoFirstName,nofirst@import.test,',
          'Grace,Hopper,not-an-email,',
          'Alan,,alan@import.test,',
        ),
      );
      if (!result.ok) throw new Error(JSON.stringify(result.error));

      const done = current();
      expect(done.status).toBe('completed');
      expect(done.totalRows).toBe(4);
      expect(done.processedRows).toBe(4);
      expect(done.createdCount).toBe(2);
      expect(done.failedCount).toBe(2);
      expect(done.skippedCount).toBe(0);
      expect(done.issues).toEqual([
        { row: 3, kind: 'failed', errors: ['First Name is required'] },
        {
          row: 4,
          kind: 'failed',
          errors: ['Email is not a valid email address'],
        },
      ]);

      const created = importedInto(BUSINESS);
      expect(created.map((c) => c.name.firstName)).toEqual(['Ada', 'Alan']);
      expect(created[0].createdBy).toBe('user-1');
      expect(created[0].profileImageUrl).toBeNull();
    });

    it('skips blank lines without counting them', async () => {
      await run(
        csv(
          HEADER,
          'Ada,L,ada@import.test,',
          ',,,',
          '',
          'Alan,T,alan@import.test,',
        ),
      );
      expect(current().createdCount).toBe(2);
      expect(current().issues).toEqual([]);
    });

    it('cleans up the file, notifies the creator and writes an audit entry', async () => {
      await run(csv(HEADER, 'Ada,L,ada@import.test,'));

      expect(s3.deleteFile).toHaveBeenCalledWith(
        'businesses/business-1/customer-imports/import-1.csv',
      );
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          businessId: BUSINESS,
          title: 'Customer import finished',
          message: 'customers.csv: 1 created, 0 skipped, 0 failed',
          href: '/home/customers',
        }),
      );
      expect(auditQueue.add).toHaveBeenCalledWith(
        'audit.log.customer.import.finished',
        expect.objectContaining({
          entityType: 'customer_import',
          entityId: 'import-1',
          businessId: BUSINESS,
          userId: 'user-1',
        }),
      );
    });

    it('completes a header-only file with nothing created', async () => {
      await run(HEADER);
      expect(current().status).toBe('completed');
      expect(current().createdCount).toBe(0);
    });
  });

  describe('invalid values', () => {
    it('fails a row whose phone is text or whose first name is only spaces', async () => {
      const result = await run(
        csv(
          HEADER,
          'Ada,Lovelace,ada@import.test,call me',
          '   ,Blank,blank@import.test,',
        ),
      );
      if (!result.ok) throw new Error(JSON.stringify(result.error));

      const done = current();
      expect(done.createdCount).toBe(0);
      expect(done.issues).toEqual([
        {
          row: 2,
          kind: 'failed',
          errors: ['Primary Phone must be a phone number of 6 to 15 digits'],
        },
        { row: 3, kind: 'failed', errors: ['First Name is required'] },
      ]);
    });
  });

  describe('duplicates', () => {
    it('skips a row reusing a contact from an earlier row, across chunks', async () => {
      const lines = rows(CUSTOMER_IMPORT_CHUNK_SIZE + 50);
      lines.push('Copy,Cat,PERSON1@import.test,');
      lines.push('Phone,Twin,,+9-000-0007');
      await run(csv(HEADER, ...lines));

      const done = current();
      expect(done.createdCount).toBe(CUSTOMER_IMPORT_CHUNK_SIZE + 50);
      expect(done.skippedCount).toBe(2);
      expect(done.issues).toEqual([
        { row: 552, kind: 'skipped', errors: ['Same Email as row 2'] },
        { row: 553, kind: 'skipped', errors: ['Same Primary Phone as row 8'] },
      ]);
    });

    it.each([
      ['Email', 'X,Y,brian.chen@example.com,'],
      ['Email (any case)', 'X,Y,ALICE.Walker@Example.com,'],
      ['Primary Phone', 'X,Y,,+1-555-0101'],
    ])(
      'skips a row whose %s belongs to an existing customer',
      async (label, line) => {
        await run(csv(HEADER, line));
        expect(current().createdCount).toBe(0);
        expect(current().issues[0]).toEqual(
          expect.objectContaining({ row: 2, kind: 'skipped' }),
        );
        expect(current().issues[0].errors[0]).toMatch(
          /already belongs to an existing customer/,
        );
        expect(label).toBeTruthy();
      },
    );

    it('checks Additional Email and Additional Phone against their own columns', async () => {
      await run(
        csv(
          'First Name,Additional Email,Additional Phone,Email',
          'A,,+1-555-0199,a@import.test',
          'B,brian.chen@example.com,,b@import.test',
        ),
      );
      // +1-555-0199 is customer-2's additional phone: a clash.
      // brian.chen@example.com is only someone's main email: no clash.
      expect(current().createdCount).toBe(1);
      expect(current().issues).toEqual([
        {
          row: 2,
          kind: 'skipped',
          errors: ['Additional Phone already belongs to an existing customer'],
        },
      ]);
    });

    it("does not treat a deleted customer's email as taken", async () => {
      await run(csv(HEADER, 'Grace,Kim,grace.kim@example.com,'));
      expect(current().createdCount).toBe(1);
    });

    it('skips a row whose contact was added while importing', async () => {
      jest.spyOn(customerRepository, 'findContactConflicts').mockResolvedValue({
        ok: true,
        value: {
          emails: [],
          additionalEmails: [],
          primaryPhones: [],
          additionalPhones: [],
        },
      });
      // Only the additional email and phone are still unique in the database.
      await run(
        csv(
          'First Name,Last Name,Email,Additional Email',
          'X,Y,x.y@import.test,b.chen.alt@example.com',
        ),
      );
      expect(current().createdCount).toBe(0);
      expect(current().issues).toEqual([
        {
          row: 2,
          kind: 'skipped',
          errors: [
            'A customer with the same email or phone was added during the import',
          ],
        },
      ]);
    });
  });

  describe('resuming', () => {
    it('continues after the last saved chunk without counting rows twice', async () => {
      const lines = rows(CUSTOMER_IMPORT_CHUNK_SIZE + 20);
      // Row 2 + CHUNK_SIZE repeats row 2's email: still a duplicate after a resume.
      lines.push('Copy,Cat,person1@import.test,');

      // An earlier attempt saved the first chunk, then the worker died.
      const processing = queuedImport().markProcessing(lines.length);
      if (!processing.ok) throw new Error('expected processing');
      const firstChunk = processing.value.recordChunk({
        processedRows: CUSTOMER_IMPORT_CHUNK_SIZE,
        created: CUSTOMER_IMPORT_CHUNK_SIZE,
        skipped: 0,
        failed: 0,
        issues: [],
      });
      if (!firstChunk.ok) throw new Error('expected chunk');

      const getConflicts = jest.spyOn(
        customerRepository,
        'findContactConflicts',
      );
      await run(csv(HEADER, ...lines), firstChunk.value);

      const done = current();
      expect(done.status).toBe('completed');
      expect(done.processedRows).toBe(lines.length);
      expect(done.createdCount).toBe(CUSTOMER_IMPORT_CHUNK_SIZE + 20);
      expect(done.issues).toEqual([
        {
          row: CUSTOMER_IMPORT_CHUNK_SIZE + 22,
          kind: 'skipped',
          errors: ['Same Email as row 2'],
        },
      ]);
      // Only the rows after the checkpoint were looked up and inserted.
      expect(getConflicts).toHaveBeenCalledTimes(1);
      expect(importedInto(BUSINESS)).toHaveLength(20);
    });

    it('does nothing for an import that already finished', async () => {
      const processing = queuedImport().markProcessing(1);
      if (!processing.ok) throw new Error('expected processing');
      const completed = processing.value.complete();
      if (!completed.ok) throw new Error('expected completed');

      const result = await run(csv(HEADER, 'Ada,L,,'), completed.value);
      expect(result.ok).toBe(true);
      expect(s3.getObjectText).not.toHaveBeenCalled();
      expect(dispatch).not.toHaveBeenCalled();
    });

    it('returns null for an import that no longer exists', async () => {
      expect(await useCase.execute('gone')).toEqual({ ok: true, value: null });
    });
  });

  describe('a bad file', () => {
    it.each([
      [
        csv('Name,Email', 'Ada,ada@import.test'),
        'The file has no "First Name" column. Use the import template.',
      ],
      ['', 'The file is empty'],
      [
        csv(HEADER, 'Ada,"never closed'),
        'Row 2 has a quoted value that is never closed',
      ],
    ])('fails the import for %p', async (text, reason) => {
      const result = await run(text);
      expect(result.ok).toBe(true);
      expect(current().status).toBe('failed');
      expect(current().error).toBe(reason);
      expect(s3.deleteFile).toHaveBeenCalled();
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Customer import failed' }),
      );
    });

    it('fails a file with more rows than allowed', async () => {
      const text =
        HEADER + '\nA,B,,'.repeat(CUSTOMER_IMPORT_LIMITS.maxRows + 1);
      await run(text);
      expect(current().status).toBe('failed');
      expect(current().error).toBe('The file has more than 100,000 rows');
      expect(importedInto(BUSINESS)).toHaveLength(0);
    });

    it('fails a file that is not UTF-8', async () => {
      CUSTOMER_IMPORT_TEST_DATA.push(queuedImport());
      s3.getObjectText.mockRejectedValue(
        new TypeError('The encoded data was not valid'),
      );
      await useCase.execute('import-1');
      expect(current().status).toBe('failed');
      expect(current().error).toMatch(/not UTF-8/);
    });

    it('asks for a retry when storage cannot be read', async () => {
      CUSTOMER_IMPORT_TEST_DATA.push(queuedImport());
      s3.getObjectText.mockRejectedValue(new Error('connection reset'));
      const result = await useCase.execute('import-1');
      expect(result.ok).toBe(false);
      expect(current().status).toBe('queued');
    });
  });

  describe('markFailed', () => {
    it('fails an unfinished import and notifies the creator', async () => {
      CUSTOMER_IMPORT_TEST_DATA.push(queuedImport());
      await useCase.markFailed('import-1', 'Server error');
      expect(current().status).toBe('failed');
      expect(current().error).toBe('Server error');
      expect(dispatch).toHaveBeenCalledTimes(1);
    });

    it('leaves a finished import alone', async () => {
      const failed = queuedImport().fail('first');
      if (!failed.ok) throw new Error('expected failed');
      CUSTOMER_IMPORT_TEST_DATA.push(failed.value);
      await useCase.markFailed('import-1', 'second');
      expect(current().error).toBe('first');
      expect(dispatch).not.toHaveBeenCalled();
    });
  });

  describe('round trip', () => {
    it('imports an export back with the same customer data', async () => {
      const exported = CUSTOMER_TEST_DATA.filter(
        (c) => c.businessId === BUSINESS && !c.isDeleted,
      );
      const text = '﻿' + toCustomersCsv(exported);

      const result = await run(text, queuedImport(EMPTY_BUSINESS));
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      expect(current().failedCount).toBe(0);
      expect(current().skippedCount).toBe(0);

      const imported = importedInto(EMPTY_BUSINESS);
      expect(imported).toHaveLength(exported.length);

      const comparable = (c: Customer) => ({
        name: c.name,
        email: c.email,
        additionalEmail: c.additionalEmail,
        primaryPhone: c.primaryPhone,
        additionalPhone: c.additionalPhone,
        company: c.company,
        address: c.address,
        city: c.city,
        state: c.state,
        zipCode: c.zipCode,
        country: c.country,
        notes: c.notes,
        additionalFields:
          c.additionalFields && Object.keys(c.additionalFields).length > 0
            ? c.additionalFields
            : null,
        // Keys may differ in casing; the links themselves must match.
        socialLinks: Object.fromEntries(
          CUSTOMER_CSV_SOCIAL_COLUMNS.map((platform) => [
            platform,
            Object.entries(c.customerSocialLinks).find(
              ([key, value]) =>
                key.toLowerCase() === platform.toLowerCase() && value,
            )?.[1] ?? '',
          ]),
        ),
      });

      expect(imported.map(comparable)).toEqual(exported.map(comparable));
    });
  });
});
