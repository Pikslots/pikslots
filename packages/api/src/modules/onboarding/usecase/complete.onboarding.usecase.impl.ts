import { Inject, Injectable } from '@nestjs/common';
import {
  BusinessAlreadyExistsError,
  businessOwnerAlreadyExist,
  CompleteOnBoardingCommand,
  CompleteOnBoardingUseCase,
  err,
  ok,
  IBusinessRepository,
  InfrastructureError,
  IOnboardingRepository,
  IUserRepository,
  Onboarding,
  PlatformOwnerAlreadyExist,
  Result,
} from '@pikslots/domain';
import type {
  BusinessRepository,
  InvalidOnboardingKeyError,
  OnboardingAlreadyCompleteError,
  OnboardingRepository,
  UserAlreadyExistsError,
  UserRepository,
} from '@pikslots/domain';
import { OnboardingKeyService } from '../../../shared/cache/onboarding-key/onboarding.key.service';
import { PasswordHashingService } from '../../../shared/security/hashing/password.hashing.service';
import {
  invalidOnboardingKey,
  onboardingAlreadyComplete,
} from '../errors/onboarding.errors';
import { v7 as uuidv7 } from 'uuid';

@Injectable()
export class CompleteOnboardingUseCaseImpl implements CompleteOnBoardingUseCase {
  constructor(
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
    @Inject(IOnboardingRepository)
    private readonly onboardingRepository: OnboardingRepository,
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    private readonly passwordHasingService: PasswordHashingService,
    private readonly onboardingKeyService: OnboardingKeyService,
  ) {}

  async execute(
    command: CompleteOnBoardingCommand,
  ): Promise<
    Result<
      { message: 'success' },
      | OnboardingAlreadyCompleteError
      | InvalidOnboardingKeyError
      | UserAlreadyExistsError
      | PlatformOwnerAlreadyExist
      | businessOwnerAlreadyExist
      | BusinessAlreadyExistsError
      | InfrastructureError
    >
  > {
    // Onboarding sets up an empty install once. After that, users only join by invite.
    const platformOwners =
      await this.userRepository.findAllByRole('Platform Owner');
    if (!platformOwners.ok) return err(platformOwners.error);
    if (platformOwners.value.length > 0)
      return err(onboardingAlreadyComplete());

    if (!(await this.onboardingKeyService.matches(command.onboardingKey)))
      return err(invalidOnboardingKey());

    const emailExists = await this.userRepository.existsByEmail(
      command.platformOwner.email,
    );

    if (!emailExists.ok) return err(emailExists.error);

    if (emailExists.value) {
      return err<PlatformOwnerAlreadyExist>({
        kind: 'platform_owner_already_exist',
        message: 'A platform owner is already registered',
        field: 'email',
        timestamp: new Date(),
      });
    }

    const usernameExists = await this.userRepository.existsByUsername(
      command.platformOwner.username,
    );

    if (!usernameExists.ok) return err(usernameExists.error);

    if (usernameExists.value) {
      return err<PlatformOwnerAlreadyExist>({
        kind: 'platform_owner_already_exist',
        message: 'A platform owner is already registered',
        field: 'username',
        timestamp: new Date(),
      });
    }

    const businessAlreadyExistBySlug =
      await this.businessRepository.existsBySlug(command.business.slug);

    if (!businessAlreadyExistBySlug.ok)
      return err(businessAlreadyExistBySlug.error);

    if (businessAlreadyExistBySlug.value)
      return err<BusinessAlreadyExistsError>({
        kind: 'business_already_exists',
        message: 'business with this name is already exist',
        field: 'slug',
        timestamp: new Date(),
      });

    const platformOwnerHashPasswrod = await this.passwordHasingService.hash(
      command.platformOwner.password,
    );

    const platformOwnerId = uuidv7();
    const businessId = uuidv7();

    const onboarding = Onboarding.create({
      platformOwner: {
        id: platformOwnerId,
        username: command.platformOwner.username,
        password: platformOwnerHashPasswrod,
        name: command.platformOwner.name,
        email: command.platformOwner.email,
        phone: command.platformOwner.phone ?? undefined,
        status: 'active',
        role: 'Platform Owner', // never taken from the request
        businessId,
        bookingUrl: '',
        createdBy: platformOwnerId,
      },
      business: {
        id: businessId,
        ownerId: platformOwnerId,
        slug: command.business.slug,
        name: command.business.name,
        industry: command.business.industry,
        defaultTimeZone: command.business.defaultTimeZone,
        language: command.business.language,
        createdBy: platformOwnerId,
      },
    });

    const result =
      await this.onboardingRepository.registerOnboarding(onboarding);

    if (!result.ok) return err(result.error);

    await this.onboardingKeyService.delete(); // the key is single use

    return ok({ message: 'success' });
  }
}
