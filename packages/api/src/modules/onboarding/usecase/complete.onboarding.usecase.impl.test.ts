import { Test, TestingModule } from '@nestjs/testing';
import {
  BusinessAlreadyExistsError,
  CompleteOnBoardingCommand,
  err,
  ok,
  IBusinessRepository,
  IOnboardingRepository,
  IUserRepository,
  InfrastructureError,
  InvalidOnboardingKeyError,
  Onboarding,
  OnboardingAlreadyCompleteError,
  PlatformOwnerAlreadyExist,
  UserAlreadyExistsError,
} from '@pikslots/domain';
import { OnboardingKeyService } from '../../../shared/cache/onboarding-key/onboarding.key.service';
import { PasswordHashingService } from '../../../shared/security/hashing/password.hashing.service';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { UserRepositoryTestImpl } from '../../user/repository/user.repository.fake.impl';
import { OnboardingRepositoryTestImpl } from '../repository/onboarding.repository.fake.impl';
import { ONBOARDING_TEST_DATA } from '../repository/onboarding.test.data';
import { CompleteOnboardingUseCaseImpl } from './complete.onboarding.usecase.impl';

let mockUuidCounter = 0;

jest.mock('uuid', () => ({
  v7: () => `mock-uuid-${++mockUuidCounter}`,
}));

function buildCommand(
  overrides: Partial<CompleteOnBoardingCommand> = {},
): CompleteOnBoardingCommand {
  return {
    onboardingKey: 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ',
    platformOwner: {
      username: 'platform_owner_new',
      password: 'password123',
      name: { firstName: 'Alice', lastName: 'Walker' },
      email: 'alice.new@pikslots.com',
      phone: '+1000000001',
    },
    business: {
      slug: 'new-salon-and-spa',
      name: 'New Salon & Spa',
      industry: 'salon_and_beauty',
      defaultTimeZone: 'America/Chicago',
    },
    ...overrides,
  };
}

describe('CompleteOnboardingUseCaseImpl', () => {
  let useCase: CompleteOnboardingUseCaseImpl;
  let userRepository: UserRepositoryTestImpl;
  let businessRepository: BusinessRepositoryTestImpl;
  let onboardingRepository: OnboardingRepositoryTestImpl;
  let passwordHashingService: jest.Mocked<PasswordHashingService>;
  let onboardingKeyService: {
    matches: jest.Mock<Promise<boolean>, [string]>;
    delete: jest.Mock<Promise<void>, []>;
  };
  let originalData: Onboarding[];

  beforeEach(async () => {
    mockUuidCounter = 0;
    if (!originalData) originalData = [...ONBOARDING_TEST_DATA];
    ONBOARDING_TEST_DATA.length = 0;
    ONBOARDING_TEST_DATA.push(...originalData);

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        CompleteOnboardingUseCaseImpl,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        {
          provide: IOnboardingRepository,
          useClass: OnboardingRepositoryTestImpl,
        },
        { provide: IBusinessRepository, useClass: BusinessRepositoryTestImpl },
        {
          provide: PasswordHashingService,
          useValue: { hash: jest.fn() },
        },
        {
          provide: OnboardingKeyService,
          useValue: { matches: jest.fn(), delete: jest.fn() },
        },
      ],
    }).compile();

    useCase = moduleRef.get(CompleteOnboardingUseCaseImpl);
    userRepository = moduleRef.get(IUserRepository);
    businessRepository = moduleRef.get(IBusinessRepository);
    onboardingRepository = moduleRef.get(IOnboardingRepository);
    passwordHashingService = moduleRef.get(PasswordHashingService);
    passwordHashingService.hash.mockResolvedValue('hashed-password');
    onboardingKeyService = moduleRef.get(OnboardingKeyService);
    onboardingKeyService.matches.mockResolvedValue(true);
    onboardingKeyService.delete.mockResolvedValue();

    // The fake user data has a platform owner; most tests start from an install that isn't set up yet
    jest.spyOn(userRepository, 'findAllByRole').mockResolvedValue(ok([]));
  });

  describe('onboarding key and set-up install', () => {
    it('returns onboarding_already_complete once a platform owner exists, and writes nothing', async () => {
      jest.spyOn(userRepository, 'findAllByRole').mockRestore(); // the fake data's platform owner
      const registerSpy = jest.spyOn(
        onboardingRepository,
        'registerOnboarding',
      );

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as OnboardingAlreadyCompleteError).kind).toBe(
          'onboarding_already_complete',
        );
      }
      expect(registerSpy).not.toHaveBeenCalled();
      expect(onboardingKeyService.matches).not.toHaveBeenCalled();
    });

    it('returns invalid_onboarding_key when the key does not match, and writes nothing', async () => {
      onboardingKeyService.matches.mockResolvedValue(false);
      const registerSpy = jest.spyOn(
        onboardingRepository,
        'registerOnboarding',
      );

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as InvalidOnboardingKeyError).kind).toBe(
          'invalid_onboarding_key',
        );
      }
      expect(onboardingKeyService.matches).toHaveBeenCalledWith(
        'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ',
      );
      expect(registerSpy).not.toHaveBeenCalled();
      expect(onboardingKeyService.delete).not.toHaveBeenCalled();
    });

    it('creates the user as the Platform Owner whatever the request contains', async () => {
      const registerSpy = jest.spyOn(
        onboardingRepository,
        'registerOnboarding',
      );
      const command = buildCommand();
      const withRole = {
        ...command,
        platformOwner: { ...command.platformOwner, role: 'Standard' },
      } as CompleteOnBoardingCommand;

      const result = await useCase.execute(withRole);

      expect(result.ok).toBe(true);
      expect(registerSpy.mock.calls[0][0].platformOwner.role).toBe(
        'Platform Owner',
      );
    });

    it('deletes the key once onboarding succeeds', async () => {
      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
      expect(onboardingKeyService.delete).toHaveBeenCalledTimes(1);
    });

    it('keeps the key when onboarding fails, so it can be tried again', async () => {
      const result = await useCase.execute(
        buildCommand({
          business: {
            ...buildCommand().business,
            slug: 'alices-salon-and-spa',
          },
        }),
      );

      expect(result.ok).toBe(false);
      expect(onboardingKeyService.delete).not.toHaveBeenCalled();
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

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(infraError);
    });
  });

  describe('validation', () => {
    it('returns platform_owner_already_exist when the platform owner email is taken', async () => {
      const registerSpy = jest.spyOn(
        onboardingRepository,
        'registerOnboarding',
      );

      const result = await useCase.execute(
        buildCommand({
          platformOwner: {
            ...buildCommand().platformOwner,
            email: 'alice@pikslots.com',
          },
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as PlatformOwnerAlreadyExist).kind).toBe(
          'platform_owner_already_exist',
        );
        expect((result.error as PlatformOwnerAlreadyExist).field).toBe('email');
      }
      expect(registerSpy).not.toHaveBeenCalled();
    });

    it('returns platform_owner_already_exist when the platform owner username is taken', async () => {
      const registerSpy = jest.spyOn(
        onboardingRepository,
        'registerOnboarding',
      );

      const result = await useCase.execute(
        buildCommand({
          platformOwner: {
            ...buildCommand().platformOwner,
            username: 'platform_owner',
          },
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as PlatformOwnerAlreadyExist).kind).toBe(
          'platform_owner_already_exist',
        );
        expect((result.error as PlatformOwnerAlreadyExist).field).toBe(
          'username',
        );
      }
      expect(registerSpy).not.toHaveBeenCalled();
    });

    it('returns business_already_exists when the business slug is taken', async () => {
      const registerSpy = jest.spyOn(
        onboardingRepository,
        'registerOnboarding',
      );

      const result = await useCase.execute(
        buildCommand({
          business: {
            ...buildCommand().business,
            slug: 'alices-salon-and-spa',
          },
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BusinessAlreadyExistsError).kind).toBe(
          'business_already_exists',
        );
        expect((result.error as BusinessAlreadyExistsError).field).toBe('slug');
      }
      expect(registerSpy).not.toHaveBeenCalled();
    });
  });

  describe('repository failures', () => {
    it('propagates an InfrastructureError from existsByEmail', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'DB unreachable',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest
        .spyOn(userRepository, 'existsByEmail')
        .mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
    });

    it('propagates an InfrastructureError from existsBySlug', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'DB unreachable',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest
        .spyOn(businessRepository, 'existsBySlug')
        .mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
    });

    it('propagates an InfrastructureError from registerOnboarding', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Failed to save user',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest
        .spyOn(onboardingRepository, 'registerOnboarding')
        .mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
    });

    it('propagates a UserAlreadyExistsError from registerOnboarding', async () => {
      const alreadyExistsError: UserAlreadyExistsError = {
        kind: 'user_already_exists',
        message: 'A user with this email already exists',
        timestamp: new Date(),
        field: 'email',
      };
      jest
        .spyOn(onboardingRepository, 'registerOnboarding')
        .mockResolvedValueOnce(err(alreadyExistsError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UserAlreadyExistsError).kind).toBe(
          'user_already_exists',
        );
      }
    });
  });

  describe('successful onboarding', () => {
    it('hashes the platform owner password with the hashing service', async () => {
      const command = buildCommand();

      await useCase.execute(command);

      expect(passwordHashingService.hash).toHaveBeenCalledTimes(1);
      expect(passwordHashingService.hash).toHaveBeenCalledWith(
        command.platformOwner.password,
      );
    });

    it('registers an Onboarding entity matching the command', async () => {
      const command = buildCommand();
      const registerSpy = jest.spyOn(
        onboardingRepository,
        'registerOnboarding',
      );

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toEqual({ message: 'success' });
      }

      expect(registerSpy).toHaveBeenCalledTimes(1);
      const [onboarding] = registerSpy.mock.calls[0];

      expect(onboarding.platformOwner.id).toBe('mock-uuid-1');
      expect(onboarding.platformOwner.username).toBe(
        command.platformOwner.username,
      );
      expect(onboarding.platformOwner.password).toBe('hashed-password');
      expect(onboarding.platformOwner.email).toBe(command.platformOwner.email);
      expect(onboarding.platformOwner.businessId).toBe('mock-uuid-2');
      expect(onboarding.platformOwner.createdBy).toBe('mock-uuid-1');

      expect(onboarding.business.id).toBe('mock-uuid-2');
      expect(onboarding.business.ownerId).toBe('mock-uuid-1');
      expect(onboarding.business.slug).toBe(command.business.slug);
      expect(onboarding.business.name).toBe(command.business.name);
      expect(onboarding.business.industry).toBe(command.business.industry);
      expect(onboarding.business.locationDetails.timeZone).toBe(
        command.business.defaultTimeZone,
      );
      expect(onboarding.business.createdBy).toBe('mock-uuid-1');
    });

    it('persists the onboarding in the fake repository', async () => {
      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);

      const persisted = ONBOARDING_TEST_DATA.find(
        (o) => o.platformOwner.id === 'mock-uuid-1',
      );
      expect(persisted).toBeDefined();
      expect(persisted?.business.id).toBe('mock-uuid-2');
      expect(persisted?.business.ownerId).toBe('mock-uuid-1');
    });
  });
});
