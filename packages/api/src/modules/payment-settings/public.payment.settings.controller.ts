import {
  Controller,
  Get,
  HttpStatus,
  Inject,
  Param,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IBusinessRepository,
  IPaymentProviderRepository,
  IPaymentSettingsRepository,
  PaymentSettings,
} from '@pikslots/domain';
import type {
  BusinessRepository,
  PaymentProviderRepository,
  PaymentSettingsRepository,
} from '@pikslots/domain';
import { PAYMENT_SETTINGS_ENDPOINTS } from '@pikslots/shared';
import type { PublicPaymentOptionsResponse } from '@pikslots/shared';
import type { Response } from 'express';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';

/**
 * What the booking page needs before the customer books. No session: the
 * route is listed as public in SessionVerifcationMiddleware.
 */
@ApiTags('Payment settings')
@Controller('')
export class PublicPaymentSettingsController {
  constructor(
    @Inject(IBusinessRepository)
    private readonly businesses: BusinessRepository,
    @Inject(IPaymentSettingsRepository)
    private readonly settings: PaymentSettingsRepository,
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
  ) {}

  @ApiOperation({ summary: 'Whether and how the booking page takes payments' })
  @Get(PAYMENT_SETTINGS_ENDPOINTS.PUBLIC_OPTIONS)
  async paymentOptions(
    @Res({ passthrough: true }) res: Response,
    @Param('businessSlug') businessSlug: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<PublicPaymentOptionsResponse>
  > {
    const business = await this.businesses.findBySlug(businessSlug);
    if (!business.ok || !business.value) {
      res.status(HttpStatus.NOT_FOUND);
      return new PikslotsBaseErrorResponse(
        'Booking page not found',
        HttpStatus.NOT_FOUND,
      );
    }
    const [found, provider] = await Promise.all([
      this.settings.findByBusiness(business.value.id),
      this.providers.findActiveByBusiness(business.value.id),
    ]);
    const settings =
      (found.ok && found.value) || PaymentSettings.defaults(business.value.id);
    const usable = provider.ok && provider.value?.isUsable === true;
    const enabled = settings.takesPayments && usable;

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<PublicPaymentOptionsResponse>(
      {
        enabled,
        requirement: enabled ? settings.paymentRequirement : 'none',
        amountMode: settings.paymentAmount,
        depositType: settings.depositType,
        depositValue: settings.depositValue,
        currency: 'RUB',
        contactRequired: enabled && settings.receipts.enabled,
        holdMinutes: settings.pendingPaymentTimeoutMins,
      },
      HttpStatus.OK,
    );
  }
}
