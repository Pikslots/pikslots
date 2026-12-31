import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Business,
  IBusinessRepository,
  InfrastructureError,
  Result,
  err,
  isUmamiWebsiteId,
  ok,
  resolveUmamiScriptUrl,
} from '@pikslots/domain';
import type {
  BusinessNotFoundError,
  UnauthorizedError,
  BusinessRepository,
  InvalidAnalyticsSettingsError,
  UpdateBusinessAnalyticsCommand,
  UpdateBusinessAnalyticsUseCase,
} from '@pikslots/domain';
import type { Env } from '../../../shared/config/env';
import { SecurityContext } from '../../../shared/security/context/security.context';
import {
  CANNOT_UPDATE_BUSINESS,
  canUpdateBusinessSettings,
} from './business.access';

const BUSINESS_NOT_FOUND = (id: string): BusinessNotFoundError => ({
  kind: 'business_not_found',
  by: 'id',
  value: id,
  message: `Business not found against ${id}`,
  timestamp: new Date(),
});

const INVALID = (
  field: InvalidAnalyticsSettingsError['field'],
  message: string,
): InvalidAnalyticsSettingsError => ({
  kind: 'invalid_analytics_settings',
  field,
  message,
  timestamp: new Date(),
});

/**
 * Saves the Umami website of the business's public booking page. An empty
 * website ID turns analytics off and is always accepted. Otherwise the ID must
 * be a UUID and the tracker script must be https on a host listed in
 * UMAMI_SCRIPT_HOSTS (an empty script URL means Umami Cloud).
 */
@Injectable()
export class UpdateBusinessAnalyticsUseCaseImpl implements UpdateBusinessAnalyticsUseCase {
  constructor(
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    private readonly securityContext: SecurityContext,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  async execute(
    command: UpdateBusinessAnalyticsCommand,
  ): Promise<
    Result<
      Business,
      | BusinessNotFoundError
      | UnauthorizedError
      | InvalidAnalyticsSettingsError
      | InfrastructureError
    >
  > {
    if (!canUpdateBusinessSettings(this.securityContext, command.id))
      return err(CANNOT_UPDATE_BUSINESS());

    const websiteId = command.analytics.umami.websiteId.trim();
    const scriptUrl = command.analytics.umami.scriptUrl.trim();

    if (websiteId !== '') {
      if (!isUmamiWebsiteId(websiteId)) {
        return err(
          INVALID(
            'websiteId',
            'Website ID must be the UUID shown in Umami under Settings → Websites',
          ),
        );
      }

      const allowedHosts = this.configService.get('UMAMI_SCRIPT_HOSTS', {
        infer: true,
      });

      if (!resolveUmamiScriptUrl(scriptUrl, allowedHosts)) {
        return err(
          INVALID(
            'scriptUrl',
            allowedHosts.length > 0
              ? `Script URL must be an https link on ${allowedHosts.join(', ')}`
              : 'Umami analytics are not enabled on this platform',
          ),
        );
      }
    }

    const findResult = await this.businessRepository.findById(command.id);

    if (!findResult.ok) return err(findResult.error as InfrastructureError);

    const business = findResult.value;
    if (!business) return err(BUSINESS_NOT_FOUND(command.id));

    const updated = business.updateAnalytics({
      analytics: { umami: { websiteId, scriptUrl } },
      updatedBy: this.securityContext.userId,
    });

    const updateResult = await this.businessRepository.update(updated);
    if (!updateResult.ok)
      return err(
        updateResult.error as BusinessNotFoundError | InfrastructureError,
      );

    return ok(updated);
  }
}
