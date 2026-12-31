import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IUserRepository } from '@pikslots/domain';
import type { UserRepository } from '@pikslots/domain';
import type { Env } from '../../shared/config/env';
import { OnboardingKeyService } from '../../shared/cache/onboarding-key/onboarding.key.service';

/**
 * On an empty install, prints the onboarding key and where to use it when the API starts.
 * Only someone who can read the server's logs can then create the platform owner.
 */
@Injectable()
export class OnboardingKeyAnnouncer implements OnApplicationBootstrap {
  private readonly logger = new Logger('Onboarding');

  constructor(
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
    private readonly onboardingKeyService: OnboardingKeyService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const platformOwners =
        await this.userRepository.findAllByRole('Platform Owner');
      if (!platformOwners.ok) throw platformOwners.error.cause;
      if (platformOwners.value.length > 0) return;

      const key = await this.onboardingKeyService.getOrCreate();
      const url = `${this.config.get('FRONTEND_PUBLIC_URL', { infer: true }).replace(/\/+$/, '')}/onboarding`;

      this.logger.warn(
        'Pikslots is not set up yet. To create the first account, open',
      );
      this.logger.warn(`    ${url}`);
      this.logger.warn('and enter this onboarding key:');
      this.logger.warn(`    ${key}`);
      this.logger.warn(
        'The key works until onboarding is done, and is shown again on every start until then.',
      );
    } catch (cause) {
      this.logger.error(
        `Couldn't prepare the onboarding key: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    }
  }
}
