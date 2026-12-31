import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Inject,
  Param,
  Put,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IBusinessRepository } from '@pikslots/domain';
import type { BusinessRepository } from '@pikslots/domain';
import { PAYMENT_SETTINGS_ENDPOINTS } from '@pikslots/shared';
import type {
  GetPaymentSettingsResponse,
  PaymentSettingsResponse,
} from '@pikslots/shared';
import { AuditLog } from '../../shared/audit-log/audit.log.decorator';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { PIKSLOT_EVENTS } from '../../shared/queue/jobs/pikslot.events';
import { Roles } from '../../shared/security/guards/roles.decorator';
import { RolesGuard } from '../../shared/security/guards/roles.guard';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import { UpdatePaymentSettingsDto } from './dto/payment.settings.dtos';
import {
  mapPaymentSettingsError,
  type PaymentSettingsError,
} from './errors/payment.settings.errors.map';
import { PaymentSettingsUseCasesFactory } from './factory/payment.settings.usecases.factory';
import { PaymentSettingsResponseMapper } from './mappers/payment.settings.response.mapper';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

type Reply<T> = Promise<PikslotsBaseErrorResponse | PikslotsBaseResponse<T>>;

/** Settings → Payments → Booking page: how the booking page takes payments. */
@ApiTags('Payment settings')
@Controller('')
@UseGuards(RolesGuard)
@Roles('Platform Owner', 'Business Owner', 'Admin')
@UseInterceptors(AuditLogInterceptor)
export class PaymentSettingsController {
  constructor(
    private readonly useCases: PaymentSettingsUseCasesFactory,
    @Inject(IBusinessRepository)
    private readonly businesses: BusinessRepository,
  ) {}

  private fail(
    res: Response,
    error: PaymentSettingsError,
  ): PikslotsBaseErrorResponse {
    const response = mapPaymentSettingsError(error);
    res.status(response.statusCode);
    return response;
  }

  private send<T>(res: Response, data: T, status = HttpStatus.OK) {
    res.status(status);
    return new PikslotsBaseResponse<T>(data, status);
  }

  @ApiOperation({
    summary: 'The booking page payment settings, and the business currency',
  })
  @Get(PAYMENT_SETTINGS_ENDPOINTS.GET_SETTINGS)
  async getSettings(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) businessId: string,
  ): Reply<GetPaymentSettingsResponse> {
    const result = await this.useCases.getPaymentSettingsUseCase.execute({
      businessId,
    });
    if (!result.ok) return this.fail(res, result.error);

    const business = await this.businesses.findById(businessId);
    const currency =
      business.ok && business.value
        ? business.value.locationDetails.currency
        : '';

    return this.send(res, {
      settings: PaymentSettingsResponseMapper.settings(result.value),
      currency,
    });
  }

  @ApiOperation({ summary: 'Update the booking page payment settings' })
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.PAYMENT_SETTINGS_UPDATED,
    description: 'Updated the online payment settings',
  })
  @Put(PAYMENT_SETTINGS_ENDPOINTS.UPDATE_SETTINGS)
  async updateSettings(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) businessId: string,
    @Body() dto: UpdatePaymentSettingsDto,
  ): Reply<PaymentSettingsResponse> {
    const result = await this.useCases.updatePaymentSettingsUseCase.execute({
      businessId,
      settings: {
        onlinePaymentsEnabled: dto.onlinePaymentsEnabled,
        paymentRequirement: dto.paymentRequirement,
        paymentAmount: dto.paymentAmount,
        depositType: dto.depositType,
        depositValue: dto.depositValue,
        captureMode: dto.captureMode,
        pendingPaymentTimeoutMins: dto.pendingPaymentTimeoutMins,
        receipts: {
          enabled: dto.receipts.enabled,
          vatCode: dto.receipts.vatCode as never,
          taxSystemCode: (dto.receipts.taxSystemCode ?? null) as never,
          paymentSubject: 'service',
        },
      },
    });
    if (!result.ok) return this.fail(res, result.error);
    return this.send(res, PaymentSettingsResponseMapper.settings(result.value));
  }
}
