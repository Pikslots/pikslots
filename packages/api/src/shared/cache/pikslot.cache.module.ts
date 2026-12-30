import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { Cacheable } from 'cacheable';
import { createKeyv } from '@keyv/redis';
import { ConfigService } from '@nestjs/config';
import { Env } from '../config/env';
import { OtpService } from './otp/otp.service';
import { SessionCacheService } from './session/session.cache.service';
import { InviteOtpCacheService } from './invite/invite.otp.cache.service';
import { PasswordResetCacheService } from './password-reset/password.reset.cache.service';
import { CACHE } from './cache.tokens';
import { CustomerManageBookingCodeService } from './customer-manage-booking/customer.manage.booking.code.service';
import { OnboardingKeyService } from './onboarding-key/onboarding.key.service';

@Global()
@Module({
  providers: [
    {
      provide: CACHE,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const secondary = createKeyv(
          `redis://:${config.get('REDIS_PASSWORD')}@${config.get('REDIS_HOST')}:${config.get('REDIS_PORT')}/${config.get('REDIS_DB')}`,
          { namespace: 'cache' },
        );
        return new Cacheable({ secondary, ttl: '4h' });
      },
    },
    OtpService,
    SessionCacheService,
    PasswordResetCacheService,
    InviteOtpCacheService,
    CustomerManageBookingCodeService,
    OnboardingKeyService,
  ],
  exports: [
    CACHE,
    OtpService,
    SessionCacheService,
    PasswordResetCacheService,
    InviteOtpCacheService,
    CustomerManageBookingCodeService,
    OnboardingKeyService,
  ],
})
export class PikslotCacheModule implements OnModuleDestroy {
  constructor(@Inject(CACHE) private readonly cache: Cacheable) {}

  /** The CACHE provider's underlying ioredis connection (via @keyv/redis) has
   * no Nest lifecycle hook of its own since it's a plain factory value, so
   * without this the socket stays open past app.close() and Jest hangs on
   * an open handle in e2e runs. */
  async onModuleDestroy(): Promise<void> {
    await this.cache.disconnect();
  }
}
