import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  IBusinessRepository,
  IPaymentProviderRepository,
  IPaymentSettingsRepository,
  ok,
  PaymentSettings,
} from '@pikslots/domain';
import type {
  BusinessNotFoundError,
  BusinessRepository,
  GetPaymentSettingsUseCase,
  InfrastructureError,
  PaymentProviderRepository,
  PaymentSettingsRepository,
  Result,
  UnauthorizedError,
  UpdatePaymentSettingsCommand,
  UpdatePaymentSettingsUseCase,
  ValidationError,
} from '@pikslots/domain';
import {
  CANNOT_MANAGE_PAYMENTS,
  canManagePayments,
} from 'src/modules/payment-providers/usecases/payment.access';
import { SecurityContext } from 'src/shared/security/context/security.context';

const businessNotFound = (id: string): BusinessNotFoundError => ({
  kind: 'business_not_found',
  by: 'id',
  value: id,
  message: 'Business not found',
  timestamp: new Date(),
});

// ── Get settings ──────────────────────────────────────────────────────────────

@Injectable()
export class GetPaymentSettingsUseCaseImpl implements GetPaymentSettingsUseCase {
  constructor(
    @Inject(IPaymentSettingsRepository)
    private readonly settings: PaymentSettingsRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(command: {
    businessId: string;
  }): Promise<
    Result<PaymentSettings, UnauthorizedError | InfrastructureError>
  > {
    if (!canManagePayments(this.securityContext, command.businessId))
      return err(CANNOT_MANAGE_PAYMENTS());

    const found = await this.settings.findByBusiness(command.businessId);
    if (!found.ok) return err(found.error);
    return ok(found.value ?? PaymentSettings.defaults(command.businessId));
  }
}

// ── Update settings ───────────────────────────────────────────────────────────

@Injectable()
export class UpdatePaymentSettingsUseCaseImpl implements UpdatePaymentSettingsUseCase {
  constructor(
    @Inject(IPaymentSettingsRepository)
    private readonly settings: PaymentSettingsRepository,
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    @Inject(IBusinessRepository)
    private readonly businesses: BusinessRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: UpdatePaymentSettingsCommand,
  ): Promise<
    Result<
      PaymentSettings,
      | BusinessNotFoundError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    if (!canManagePayments(this.securityContext, command.businessId))
      return err(CANNOT_MANAGE_PAYMENTS());

    const business = await this.businesses.findById(command.businessId);
    if (!business.ok) return err(business.error as InfrastructureError);
    if (!business.value) return err(businessNotFound(command.businessId));

    const [current, provider] = await Promise.all([
      this.settings.findByBusiness(command.businessId),
      this.providers.findActiveByBusiness(command.businessId),
    ]);
    if (!current.ok) return err(current.error);
    if (!provider.ok) return err(provider.error);

    const updated = (
      current.value ?? PaymentSettings.defaults(command.businessId)
    ).update(
      { ...command.settings, updatedBy: this.securityContext.userId },
      {
        currency: business.value.locationDetails.currency,
        providerStatus: provider.value?.status ?? null,
      },
    );
    if (!updated.ok) return err(updated.error);

    const saved = await this.settings.upsert(updated.value);
    if (!saved.ok) return err(saved.error);
    return ok(updated.value);
  }
}
