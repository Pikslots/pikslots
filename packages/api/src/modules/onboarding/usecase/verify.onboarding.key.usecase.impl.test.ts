import { Test, TestingModule } from '@nestjs/testing';
import { err, ok, IUserRepository } from '@pikslots/domain';
import type { InfrastructureError } from '@pikslots/domain';
import { OnboardingKeyService } from '../../../shared/cache/onboarding-key/onboarding.key.service';
import { UserRepositoryTestImpl } from '../../user/repository/user.repository.fake.impl';
import { VerifyOnboardingKeyUseCaseImpl } from './verify.onboarding.key.usecase.impl';

describe('VerifyOnboardingKeyUseCaseImpl', () => {
  let useCase: VerifyOnboardingKeyUseCaseImpl;
  let userRepository: UserRepositoryTestImpl;
  let onboardingKeyService: { matches: jest.Mock<Promise<boolean>, [string]> };

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        VerifyOnboardingKeyUseCaseImpl,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        { provide: OnboardingKeyService, useValue: { matches: jest.fn() } },
      ],
    }).compile();

    useCase = moduleRef.get(VerifyOnboardingKeyUseCaseImpl);
    userRepository = moduleRef.get(IUserRepository);
    onboardingKeyService = moduleRef.get(OnboardingKeyService);

    jest.spyOn(userRepository, 'findAllByRole').mockResolvedValue(ok([])); // an install that isn't set up yet
  });

  it('accepts the current key', async () => {
    onboardingKeyService.matches.mockResolvedValue(true);

    const result = await useCase.execute({ onboardingKey: 'abcd efgh' });

    expect(result).toEqual(ok({ valid: true }));
    expect(onboardingKeyService.matches).toHaveBeenCalledWith('abcd efgh');
  });

  it('returns invalid_onboarding_key for any other key', async () => {
    onboardingKeyService.matches.mockResolvedValue(false);

    const result = await useCase.execute({ onboardingKey: 'wrong' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('invalid_onboarding_key');
  });

  it('returns onboarding_already_complete once a platform owner exists, without checking the key', async () => {
    jest.spyOn(userRepository, 'findAllByRole').mockRestore(); // the fake data's platform owner

    const result = await useCase.execute({ onboardingKey: 'anything' });

    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.error.kind).toBe('onboarding_already_complete');
    expect(onboardingKeyService.matches).not.toHaveBeenCalled();
  });

  it('propagates an InfrastructureError from findAllByRole', async () => {
    const infraError: InfrastructureError = {
      kind: 'infrastructure',
      message: 'DB unreachable',
      timestamp: new Date(),
      cause: new Error('boom'),
    };
    jest
      .spyOn(userRepository, 'findAllByRole')
      .mockResolvedValueOnce(err(infraError));

    const result = await useCase.execute({ onboardingKey: 'anything' });

    expect(result).toEqual(err(infraError));
  });
});
