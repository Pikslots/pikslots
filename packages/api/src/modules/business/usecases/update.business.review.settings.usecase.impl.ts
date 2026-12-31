import { Inject, Injectable } from '@nestjs/common';
import {
  Business,
  IBusinessRepository,
  InfrastructureError,
  Result,
  err,
  ok,
  validateReviewSendAfter,
} from '@pikslots/domain';
import type {
  BusinessNotFoundError,
  BusinessRepository,
  UnauthorizedError,
  UpdateBusinessReviewSettingsCommand,
  UpdateBusinessReviewSettingsUseCase,
  ValidationError,
} from '@pikslots/domain';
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

/** Saves whether review emails go out, how long after the booking, and whether new reviews publish themselves. */
@Injectable()
export class UpdateBusinessReviewSettingsUseCaseImpl implements UpdateBusinessReviewSettingsUseCase {
  constructor(
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: UpdateBusinessReviewSettingsCommand,
  ): Promise<
    Result<
      Business,
      | BusinessNotFoundError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    if (!canUpdateBusinessSettings(this.securityContext, command.id))
      return err(CANNOT_UPDATE_BUSINESS());

    const sendAfter = validateReviewSendAfter(command.reviewSettings.sendAfter);
    if (!sendAfter.ok) return err(sendAfter.error);

    const findResult = await this.businessRepository.findById(command.id);
    if (!findResult.ok) return err(findResult.error as InfrastructureError);

    const business = findResult.value;
    if (!business) return err(BUSINESS_NOT_FOUND(command.id));

    const updated = business.updateReviewSettings({
      reviewSettings: {
        sendReviewEmails: command.reviewSettings.sendReviewEmails,
        sendAfter: sendAfter.value,
        autoPublish: command.reviewSettings.autoPublish,
      },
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
