import { Test, TestingModule } from '@nestjs/testing';
import {
  Business,
  BusinessNotFoundError,
  err,
  IBusinessRepository,
  InfrastructureError,
  UpdateBusinessBookingSetupCommand,
} from '@pikslots/domain';
import { BusinessRepositoryTestImpl } from '../repository/business.repository.fake.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { UpdateBusinessBookingSetupUseCaseImpl } from './update.business.booking.setup.usecase.impl';
import { BUSINESS_TEST_DATA } from '../repository/business.fake.data';

function buildCommand(
  overrides: Partial<UpdateBusinessBookingSetupCommand> = {},
): UpdateBusinessBookingSetupCommand {
  return {
    id: 'business-1',
    bookAppointmentSectionVisible: false,
    bookClassSectionVisible: true,
    aboutUsSectionVisible: false,
    ourTeamSectionVisible: false,
    servicesSectionVisible: true,
    classesSectionVisible: true,
    showFirstAvailable: true,
    skipTeamSelection: true,
    allowToBookMultipleServices: true,
    bypassTeamMemberSelection: true,
    customerLoginEnabled: true,
    customerLoginRequired: true,
    hidePikslotsBranding: true,
    accordionView: false,
    allowRescheduling: true,
    allowCancellations: true,
    showBookNewButton: true,
    nameEnabled: true,
    nameRequired: false,
    emailEnabled: true,
    emailRequired: true,
    phoneEnabled: false,
    phoneRequired: false,
    addressEnabled: true,
    addressRequired: true,
    customFields: [
      { label: 'city', enabled: true, required: true, type: 'text' },
    ],
    ...overrides,
  };
}

describe('UpdateBusinessBookingSetupUseCaseImpl', () => {
  let useCase: UpdateBusinessBookingSetupUseCaseImpl;
  let repository: BusinessRepositoryTestImpl;
  let securityContext: SecurityContext;
  let originalData: Business[];

  beforeEach(async () => {
    if (!originalData) originalData = [...BUSINESS_TEST_DATA];
    BUSINESS_TEST_DATA.length = 0;
    BUSINESS_TEST_DATA.push(...originalData);

    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        UpdateBusinessBookingSetupUseCaseImpl,
        {
          provide: IBusinessRepository,
          useClass: BusinessRepositoryTestImpl,
        },
        { provide: SecurityContext, useValue: securityContext },
      ],
    }).compile();

    useCase = moduleRef.get(UpdateBusinessBookingSetupUseCaseImpl);
    repository = moduleRef.get(IBusinessRepository);
  });

  describe('authorization', () => {
    it.each([
      ['an Admin of another business', 'Admin', 'business-999'],
      [
        'a Business Owner of another business',
        'Business Owner',
        'business-999',
      ],
      ['an Enhanced member of the business', 'Enhanced', 'business-1'],
      ['a Standard member of the business', 'Standard', 'business-1'],
    ])(
      'refuses %s without touching the business',
      async (_, role, businessId) => {
        Object.assign(securityContext, { role, businessId });
        const findByIdSpy = jest.spyOn(repository, 'findById');
        const updateSpy = jest.spyOn(repository, 'update');

        const result = await useCase.execute(buildCommand());

        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error.kind).toBe('unauthorized');
        expect(findByIdSpy).not.toHaveBeenCalled();
        expect(updateSpy).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['a Business Owner of the business', 'Business Owner', 'business-1'],
      ['an Admin of the business', 'Admin', 'business-1'],
      ['the Platform Owner', 'Platform Owner', null],
    ])('allows %s', async (_, role, businessId) => {
      Object.assign(securityContext, { role, businessId });

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
    });
  });

  describe('not found', () => {
    // Only the Platform Owner can reach a business that is not their own.
    beforeEach(() => {
      Object.assign(securityContext, {
        role: 'Platform Owner',
        businessId: null,
      });
    });

    it('returns business_not_found when the business does not exist', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ id: 'non-existent-business' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BusinessNotFoundError).kind).toBe(
          'business_not_found',
        );
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('treats a soft-deleted business as not found', async () => {
      const result = await useCase.execute(
        buildCommand({ id: 'business-deleted-1' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BusinessNotFoundError).kind).toBe(
          'business_not_found',
        );
      }
    });
  });

  describe('repository failures', () => {
    it('propagates an InfrastructureError from findById', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'DB unreachable',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest.spyOn(repository, 'findById').mockResolvedValueOnce(err(infraError));
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('propagates an InfrastructureError from update', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Failed to update business',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest.spyOn(repository, 'update').mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
    });

    it('propagates a BusinessNotFoundError raised by update itself', async () => {
      const notFoundError: BusinessNotFoundError = {
        kind: 'business_not_found',
        by: 'id',
        value: 'business-1',
        message: 'Business not found',
        timestamp: new Date(),
      };
      jest
        .spyOn(repository, 'update')
        .mockResolvedValueOnce(err(notFoundError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BusinessNotFoundError).kind).toBe(
          'business_not_found',
        );
      }
    });
  });

  describe('successful update', () => {
    it('updates bookingSetup and returns the updated entity', async () => {
      const command = buildCommand({
        id: 'business-1',
        bookAppointmentSectionVisible: false,
        showFirstAvailable: true,
        skipTeamSelection: true,
        allowToBookMultipleServices: true,
        bypassTeamMemberSelection: true,
        customerLoginEnabled: true,
        customerLoginRequired: true,
        hidePikslotsBranding: true,
        accordionView: false,
        allowRescheduling: true,
        allowCancellations: true,
        showBookNewButton: true,
      });

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.bookingSetup).toEqual({
          bookAppointmentSectionVisible: command.bookAppointmentSectionVisible,
          bookClassSectionVisible: command.bookClassSectionVisible,
          aboutUsSectionVisible: command.aboutUsSectionVisible,
          ourTeamSectionVisible: command.ourTeamSectionVisible,
          servicesSectionVisible: command.servicesSectionVisible,
          classesSectionVisible: command.classesSectionVisible,
          showFirstAvailable: command.showFirstAvailable,
          skipTeamSelection: command.skipTeamSelection,
          allowToBookMultipleServices: command.allowToBookMultipleServices,
          bypassTeamMemberSelection: command.bypassTeamMemberSelection,
          customerLoginEnabled: command.customerLoginEnabled,
          customerLoginRequired: command.customerLoginRequired,
          hidePikslotsBranding: command.hidePikslotsBranding,
          accordionView: command.accordionView,
          allowRescheduling: command.allowRescheduling,
          allowCancellations: command.allowCancellations,
          showBookNewButton: command.showBookNewButton,
        });
      }
    });

    it('updates bookingContactFields to match the name/email/phone/address enabled+required flags', async () => {
      const command = buildCommand({
        id: 'business-1',
        nameEnabled: true,
        nameRequired: false,
        emailEnabled: true,
        emailRequired: true,
        phoneEnabled: false,
        phoneRequired: false,
        addressEnabled: true,
        addressRequired: true,
      });

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.bookingContactFields.name).toEqual({
          enabled: command.nameEnabled,
          required: command.nameRequired,
        });
        expect(result.value.bookingContactFields.email).toEqual({
          enabled: command.emailEnabled,
          required: command.emailRequired,
        });
        expect(result.value.bookingContactFields.phone).toEqual({
          enabled: command.phoneEnabled,
          required: command.phoneRequired,
        });
        expect(result.value.bookingContactFields.address).toEqual({
          enabled: command.addressEnabled,
          required: command.addressRequired,
        });
      }
    });

    it('sets customFields on bookingContactFields from the command', async () => {
      const result = await useCase.execute(buildCommand({ id: 'business-1' }));

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.bookingContactFields.customFields).toEqual([
          { label: 'city', enabled: true, required: true, type: 'text' },
        ]);
      }
    });

    it('saves every field type, trimming labels and options', async () => {
      const result = await useCase.execute(
        buildCommand({
          id: 'business-1',
          customFields: [
            {
              label: ' Notes ',
              enabled: true,
              required: false,
              type: 'textarea',
            },
            { label: 'Agree', enabled: true, required: true, type: 'checkbox' },
            {
              label: 'Newsletter',
              enabled: true,
              required: false,
              type: 'switch',
            },
            {
              label: 'Size',
              enabled: true,
              required: true,
              type: 'select',
              options: [' Small ', 'Large'],
            },
            {
              label: 'City',
              enabled: true,
              required: false,
              type: 'text',
              options: ['x'],
            },
          ],
        }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.bookingContactFields.customFields).toEqual([
          { label: 'Notes', enabled: true, required: false, type: 'textarea' },
          { label: 'Agree', enabled: true, required: true, type: 'checkbox' },
          {
            label: 'Newsletter',
            enabled: true,
            required: false,
            type: 'switch',
          },
          {
            label: 'Size',
            enabled: true,
            required: true,
            type: 'select',
            options: ['Small', 'Large'],
          },
          { label: 'City', enabled: true, required: false, type: 'text' },
        ]);
      }
    });

    it('rejects a select with no options without saving', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({
          id: 'business-1',
          customFields: [
            {
              label: 'Size',
              enabled: true,
              required: false,
              type: 'select',
              options: [],
            },
          ],
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.kind).toBe('invalid_custom_contact_fields');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('rejects two custom fields with the same label', async () => {
      const result = await useCase.execute(
        buildCommand({
          id: 'business-1',
          customFields: [
            { label: 'City', enabled: true, required: false, type: 'text' },
            { label: 'city', enabled: true, required: false, type: 'textarea' },
          ],
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.kind).toBe('invalid_custom_contact_fields');
      }
    });

    it('sets updatedBy to the calling SecurityContext userId', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      await useCase.execute(buildCommand({ id: 'business-1' }));

      const [savedArg] = updateSpy.mock.calls[0];
      expect(savedArg.updatedBy).toBe('user-business-owner-1');
    });

    it('preserves unrelated fields, like name, slug, and businessHours', async () => {
      const before = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');

      await useCase.execute(buildCommand({ id: 'business-1' }));

      const after = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');
      expect(after?.name).toBe(before?.name);
      expect(after?.slug).toBe(before?.slug);
      expect(after?.businessHours).toEqual(before?.businessHours);
    });
  });
});
