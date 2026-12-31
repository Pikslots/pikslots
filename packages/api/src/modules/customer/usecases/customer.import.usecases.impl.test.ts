import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  CUSTOMER_IMPORT_UPLOAD_WINDOW_MS,
  CustomerImport,
  ICustomerImportRepository,
} from '@pikslots/domain';
import { CUSTOMER_IMPORT_LIMITS } from '@pikslots/shared';
import { SecurityContext } from '../../../shared/security/context/security.context';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { CUSTOMER_IMPORT_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  CUSTOMER_IMPORT_TEST_DATA,
  CustomerImportRepositoryTestImpl,
} from '../repository/customer.import.repository.fake.impl';
import { CreateCustomerImportUseCaseImpl } from './create.customer.import.usecase.impl';
import { StartCustomerImportUseCaseImpl } from './start.customer.import.usecase.impl';
import { FindCustomerImportUseCaseImpl } from './find.customer.import.usecase.impl';

jest.mock('uuid', () => ({ v7: () => 'import-new' }));

function existingImport(
  overrides: { id?: string; businessId?: string; createdBy?: string } = {},
): CustomerImport {
  const id = overrides.id ?? 'import-1';
  const businessId = overrides.businessId ?? 'business-1';
  return CustomerImport.create({
    id,
    businessId,
    createdBy: overrides.createdBy ?? 'user-1',
    fileKey: `businesses/${businessId}/customer-imports/${id}.csv`,
    fileName: 'customers.csv',
  });
}

function aged(customerImport: CustomerImport, ms: number): CustomerImport {
  return CustomerImport.reconstitute({
    ...customerImport.toProps(),
    createdAt: new Date(Date.now() - ms),
  });
}

describe('customer import use cases', () => {
  let securityContext: SecurityContext;
  let s3: jest.Mocked<PikslotS3Service>;
  let queue: { add: jest.Mock };
  let createUseCase: CreateCustomerImportUseCaseImpl;
  let startUseCase: StartCustomerImportUseCaseImpl;
  let findUseCase: FindCustomerImportUseCaseImpl;

  beforeEach(async () => {
    CUSTOMER_IMPORT_TEST_DATA.length = 0;
    securityContext = {
      userId: 'user-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };
    s3 = {
      getPresignedUploadUrl: jest
        .fn()
        .mockResolvedValue('https://upload.example/put'),
      getPresignedDownloadUrl: jest.fn(),
      deleteFile: jest.fn().mockResolvedValue(undefined),
      getObjectSize: jest.fn().mockResolvedValue(1024),
      getObjectText: jest.fn(),
      extractKeyFromUrl: jest.fn(),
    };
    queue = { add: jest.fn().mockResolvedValue(undefined) };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        CreateCustomerImportUseCaseImpl,
        StartCustomerImportUseCaseImpl,
        FindCustomerImportUseCaseImpl,
        {
          provide: ICustomerImportRepository,
          useClass: CustomerImportRepositoryTestImpl,
        },
        { provide: IPikslotS3Service, useValue: s3 },
        { provide: getQueueToken(CUSTOMER_IMPORT_QUEUE), useValue: queue },
        { provide: SecurityContext, useValue: securityContext },
      ],
    }).compile();

    createUseCase = moduleRef.get(CreateCustomerImportUseCaseImpl);
    startUseCase = moduleRef.get(StartCustomerImportUseCaseImpl);
    findUseCase = moduleRef.get(FindCustomerImportUseCaseImpl);
  });

  describe('CreateCustomerImportUseCaseImpl', () => {
    const command = {
      businessId: 'business-1',
      fileName: 'customers.csv',
      size: 2048,
    };

    it('creates an import awaiting upload, with a key the server chooses', async () => {
      const result = await createUseCase.execute(command);
      if (!result.ok) throw new Error(JSON.stringify(result.error));

      expect(result.value.uploadUrl).toBe('https://upload.example/put');
      expect(s3.getPresignedUploadUrl).toHaveBeenCalledWith({
        key: 'businesses/business-1/customer-imports/import-new.csv',
        contentType: 'text/csv',
      });
      expect(CUSTOMER_IMPORT_TEST_DATA).toHaveLength(1);
      expect(CUSTOMER_IMPORT_TEST_DATA[0].toProps()).toEqual(
        expect.objectContaining({
          status: 'awaiting_upload',
          createdBy: 'user-1',
          fileKey: 'businesses/business-1/customer-imports/import-new.csv',
          fileName: 'customers.csv',
        }),
      );
    });

    it('denies importing into another business', async () => {
      const result = await createUseCase.execute({
        ...command,
        businessId: 'business-2',
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('unauthorized');
      expect(CUSTOMER_IMPORT_TEST_DATA).toHaveLength(0);
    });

    it.each(['Admin', 'Enhanced', 'Standard', 'No Access'] as const)(
      'denies %s, even in their own business',
      async (role) => {
        Object.assign(securityContext, { role });
        const result = await createUseCase.execute(command);
        if (result.ok) throw new Error('expected an error');
        expect(result.error.kind).toBe('unauthorized');
        expect(CUSTOMER_IMPORT_TEST_DATA).toHaveLength(0);
      },
    );

    it('lets a Platform Owner import into any business', async () => {
      Object.assign(securityContext, {
        role: 'Platform Owner',
        businessId: null,
      });
      expect(
        (await createUseCase.execute({ ...command, businessId: 'business-2' }))
          .ok,
      ).toBe(true);
    });

    it.each([
      [{ fileName: 'customers.xlsx' }, 'Only .csv files can be imported'],
      [{ size: 0 }, 'The file is empty'],
      [
        { size: CUSTOMER_IMPORT_LIMITS.maxBytes + 1 },
        'The file is larger than 20 MB',
      ],
    ])('rejects %p', async (overrides, message) => {
      const result = await createUseCase.execute({ ...command, ...overrides });
      expect(result).toMatchObject({
        ok: false,
        error: {
          kind: 'customer_import_file_invalid',
          message,
        },
      });
    });

    it('refuses while another import of the business is in progress', async () => {
      CUSTOMER_IMPORT_TEST_DATA.push(existingImport());
      const result = await createUseCase.execute(command);
      expect(result).toMatchObject({
        ok: false,
        error: {
          kind: 'customer_import_already_active',
          importId: 'import-1',
        },
      });
    });

    it('fails an abandoned upload instead of being blocked by it', async () => {
      CUSTOMER_IMPORT_TEST_DATA.push(
        aged(existingImport(), CUSTOMER_IMPORT_UPLOAD_WINDOW_MS + 1000),
      );
      const result = await createUseCase.execute(command);
      expect(result.ok).toBe(true);
      const abandoned = CUSTOMER_IMPORT_TEST_DATA.find(
        (i) => i.id === 'import-1',
      );
      expect(abandoned?.status).toBe('failed');
    });

    it('ignores imports of other businesses', async () => {
      CUSTOMER_IMPORT_TEST_DATA.push(
        existingImport({ businessId: 'business-2' }),
      );
      expect((await createUseCase.execute(command)).ok).toBe(true);
    });
  });

  describe('StartCustomerImportUseCaseImpl', () => {
    beforeEach(() => {
      CUSTOMER_IMPORT_TEST_DATA.push(existingImport());
    });

    it('queues the import once, keyed by its id', async () => {
      const result = await startUseCase.execute('import-1');
      if (!result.ok) throw new Error(JSON.stringify(result.error));

      expect(result.value.status).toBe('queued');
      expect(CUSTOMER_IMPORT_TEST_DATA[0].status).toBe('queued');
      expect(queue.add).toHaveBeenCalledWith(
        'process',
        { importId: 'import-1' },
        { jobId: 'import-1' },
      );
    });

    it('returns not found for an unknown import', async () => {
      const result = await startUseCase.execute('missing');
      if (result.ok) throw new Error('expected an error');
      expect(result.error.kind).toBe('customer_import_not_found');
    });

    it('denies someone other than the creator', async () => {
      Object.assign(securityContext, {
        userId: 'user-2',
        role: 'Business Owner',
      });
      const result = await startUseCase.execute('import-1');
      if (result.ok) throw new Error('expected an error');
      expect(result.error.kind).toBe('unauthorized');
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('denies the creator once they are no longer an owner', async () => {
      Object.assign(securityContext, { role: 'Admin' });
      const result = await startUseCase.execute('import-1');
      if (result.ok) throw new Error('expected an error');
      expect(result.error.kind).toBe('unauthorized');
    });

    it('denies a caller from another business', async () => {
      Object.assign(securityContext, { businessId: 'business-2' });
      const result = await startUseCase.execute('import-1');
      if (result.ok) throw new Error('expected an error');
      expect(result.error.kind).toBe('unauthorized');
    });

    it('lets a Platform Owner start it', async () => {
      Object.assign(securityContext, {
        userId: 'platform-1',
        role: 'Platform Owner',
        businessId: null,
      });
      expect((await startUseCase.execute('import-1')).ok).toBe(true);
    });

    it('refuses to start twice', async () => {
      await startUseCase.execute('import-1');
      const again = await startUseCase.execute('import-1');
      if (again.ok) throw new Error('expected an error');
      expect(again.error.kind).toBe('customer_import_invalid_state');
      expect(queue.add).toHaveBeenCalledTimes(1);
    });

    it('refuses an upload that has expired', async () => {
      CUSTOMER_IMPORT_TEST_DATA[0] = aged(
        CUSTOMER_IMPORT_TEST_DATA[0],
        CUSTOMER_IMPORT_UPLOAD_WINDOW_MS + 1000,
      );
      const result = await startUseCase.execute('import-1');
      if (result.ok) throw new Error('expected an error');
      expect(result.error.kind).toBe('customer_import_invalid_state');
    });

    it.each([
      [null, 'The file has not been uploaded'],
      [0, 'The file is empty'],
      [CUSTOMER_IMPORT_LIMITS.maxBytes + 1, 'The file is larger than 20 MB'],
    ])(
      'fails the import and deletes the file when the object size is %p',
      async (size, message) => {
        s3.getObjectSize.mockResolvedValue(size);
        const result = await startUseCase.execute('import-1');
        expect(result).toMatchObject({
          ok: false,
          error: {
            kind: 'customer_import_file_invalid',
            message,
          },
        });
        expect(CUSTOMER_IMPORT_TEST_DATA[0].status).toBe('failed');
        expect(s3.deleteFile).toHaveBeenCalledWith(
          'businesses/business-1/customer-imports/import-1.csv',
        );
        expect(queue.add).not.toHaveBeenCalled();
      },
    );

    it('fails the import when it cannot be queued', async () => {
      queue.add.mockRejectedValue(new Error('redis down'));
      const result = await startUseCase.execute('import-1');
      if (result.ok) throw new Error('expected an error');
      expect(result.error.kind).toBe('infrastructure');
      expect(CUSTOMER_IMPORT_TEST_DATA[0].status).toBe('failed');
    });
  });

  describe('FindCustomerImportUseCaseImpl', () => {
    beforeEach(() => {
      CUSTOMER_IMPORT_TEST_DATA.push(existingImport());
    });

    it('returns the import to a Business Owner of the business', async () => {
      Object.assign(securityContext, { userId: 'user-2' });
      const result = await findUseCase.execute('import-1');
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      expect(result.value.id).toBe('import-1');
    });

    it('denies an Admin of the business', async () => {
      Object.assign(securityContext, { role: 'Admin' });
      const result = await findUseCase.execute('import-1');
      if (result.ok) throw new Error('expected an error');
      expect(result.error.kind).toBe('unauthorized');
    });

    it('denies a caller from another business', async () => {
      Object.assign(securityContext, { businessId: 'business-2' });
      const result = await findUseCase.execute('import-1');
      if (result.ok) throw new Error('expected an error');
      expect(result.error.kind).toBe('unauthorized');
    });

    it('returns not found for an unknown import', async () => {
      const result = await findUseCase.execute('missing');
      if (result.ok) throw new Error('expected an error');
      expect(result.error.kind).toBe('customer_import_not_found');
    });
  });
});
