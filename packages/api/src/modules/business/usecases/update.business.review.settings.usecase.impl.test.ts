import { Test, TestingModule } from '@nestjs/testing';
import {
  Business,
  IBusinessRepository,
  UnauthorizedError,
} from '@pikslots/domain';
import { UpdateBusinessReviewSettingsUseCaseImpl } from './update.business.review.settings.usecase.impl';
import { BusinessRepositoryTestImpl } from '../repository/business.repository.fake.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { BUSINESS_TEST_DATA } from '../repository/business.fake.data';

const ON = {
  sendReviewEmails: true,
  sendAfter: { value: 2, unit: 'hours' as const },
  autoPublish: true,
};

describe('UpdateBusinessReviewSettingsUseCaseImpl', () => {
  let useCase: UpdateBusinessReviewSettingsUseCaseImpl;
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
        UpdateBusinessReviewSettingsUseCaseImpl,
        { provide: IBusinessRepository, useClass: BusinessRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
      ],
    }).compile();

    useCase = moduleRef.get(UpdateBusinessReviewSettingsUseCaseImpl);
    repository = moduleRef.get(IBusinessRepository);
  });

  it('saves both settings and who changed them', async () => {
    const updateSpy = jest.spyOn(repository, 'update');

    const result = await useCase.execute({
      id: 'business-1',
      reviewSettings: ON,
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.reviewSettings).toEqual(ON);
    const [saved] = updateSpy.mock.calls[0];
    expect(saved.updatedBy).toBe('user-business-owner-1');
  });

  it('leaves the other settings alone', async () => {
    const before = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');

    const result = await useCase.execute({
      id: 'business-1',
      reviewSettings: ON,
    });

    if (!result.ok) throw new Error('update failed');
    expect(result.value.analytics).toEqual(before?.analytics);
    expect(result.value.customerNotifications).toEqual(
      before?.customerNotifications,
    );
  });

  it.each([
    [{ value: 31, unit: 'days' as const }],
    [{ value: -5, unit: 'minutes' as const }],
  ])('refuses a wait of %j and saves nothing', async (sendAfter) => {
    const updateSpy = jest.spyOn(repository, 'update');

    const result = await useCase.execute({
      id: 'business-1',
      reviewSettings: { ...ON, sendAfter },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('validation');
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("refuses another business's settings", async () => {
    const result = await useCase.execute({
      id: 'business-2',
      reviewSettings: ON,
    });

    expect(result.ok).toBe(false);
    if (!result.ok)
      expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
  });

  it('refuses a Standard team member', async () => {
    securityContext.role = 'Standard';

    const result = await useCase.execute({
      id: 'business-1',
      reviewSettings: ON,
    });

    expect(result.ok).toBe(false);
  });

  it('returns business_not_found for an unknown business', async () => {
    securityContext.role = 'Platform Owner';

    const result = await useCase.execute({
      id: 'missing',
      reviewSettings: ON,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('business_not_found');
  });
});
