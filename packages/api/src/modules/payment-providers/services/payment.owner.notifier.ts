import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IBusinessRepository, IUserRepository } from '@pikslots/domain';
import type { BusinessRepository, UserRepository } from '@pikslots/domain';
import type { Env } from '../../../shared/config/env';
import { PikslotEmailService } from '../../../shared/email/pikslot.email.service';
import { NotificationDispatchService } from '../../../shared/realtime/notification.dispatch.service';
import { NOTIFICATION_ICON_CLASS_NAMES } from '../../../shared/realtime/notification.dispatch.types';

/**
 * Notices to the business owner about online payments: the shop stopped
 * working, the OAuth access runs out, a late payment was refunded.
 */
/** The Integrations page, where the business manages its payment provider. */
const PROVIDER_SETTINGS_PATH = '/home/integrations';

@Injectable()
export class PaymentOwnerNotifier {
  private readonly logger = new Logger(PaymentOwnerNotifier.name);

  constructor(
    @Inject(IBusinessRepository)
    private readonly businesses: BusinessRepository,
    @Inject(IUserRepository)
    private readonly users: UserRepository,
    private readonly email: PikslotEmailService,
    private readonly notifications: NotificationDispatchService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** An in-app notice and an email to the business owner. Never throws. */
  async notifyOwner(
    businessId: string,
    notice: { heading: string; intro: string },
  ): Promise<void> {
    const actionUrl = new URL(
      PROVIDER_SETTINGS_PATH,
      this.config.get('FRONTEND_PUBLIC_URL', { infer: true }),
    ).toString();
    try {
      const found = await this.businesses.findById(businessId);
      const business = found.ok ? found.value : null;
      if (!business) return;
      await this.notifications.dispatch({
        kind: 'payment',
        iconClassName: NOTIFICATION_ICON_CLASS_NAMES.payment,
        userId: business.ownerId,
        title: notice.heading,
        message: notice.intro,
        href: PROVIDER_SETTINGS_PATH,
      });

      const owner = await this.users.findById(business.ownerId);
      if (!owner.ok || !owner.value) return;
      await this.email.sendEmail({
        to: owner.value.email,
        subject: notice.heading,
        template: 'payment-notice',
        context: {
          firstName: owner.value.name.firstName,
          heading: notice.heading,
          intro: notice.intro,
          actionUrl,
          actionLabel: 'Open payment settings',
          businessName: business.name,
        },
      });
    } catch (cause) {
      this.logger.warn(
        `Failed to notify the owner of business ${businessId}: ${String(cause)}`,
      );
    }
  }
}
