import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Post,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  PAYMENT_PROVIDER_ENDPOINTS,
  YOOKASSA_WEBHOOK_EVENTS,
} from '@pikslots/shared';
import type {
  PaymentProviderResponse,
  PaymentProviderSetupResponse,
  StartOAuthConnectResponse,
} from '@pikslots/shared';
import { AuditLog } from '../../shared/audit-log/audit.log.decorator';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { PIKSLOT_EVENTS } from '../../shared/queue/jobs/pikslot.events';
import { Roles } from '../../shared/security/guards/roles.decorator';
import { RolesGuard } from '../../shared/security/guards/roles.guard';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import { ConnectYooKassaApiKeyDto } from './dto/payment.providers.dtos';
import {
  mapPaymentProviderError,
  type PaymentProviderError,
} from './errors/payment.providers.errors.map';
import { PaymentProvidersUseCasesFactory } from './factory/payment.providers.usecases.factory';
import { PaymentProviderResponseMapper } from './mappers/payment.provider.response.mapper';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

type Reply<T> = Promise<PikslotsBaseErrorResponse | PikslotsBaseResponse<T>>;

/** Settings → Payments → Integrations: the business's connected YooKassa shop. */
@ApiTags('Payment providers')
@Controller('')
@UseGuards(RolesGuard)
@Roles('Platform Owner', 'Business Owner', 'Admin')
@UseInterceptors(AuditLogInterceptor)
export class PaymentProvidersController {
  constructor(private readonly useCases: PaymentProvidersUseCasesFactory) {}

  private fail(
    res: Response,
    error: PaymentProviderError,
  ): PikslotsBaseErrorResponse {
    const response = mapPaymentProviderError(error);
    res.status(response.statusCode);
    return response;
  }

  private send<T>(res: Response, data: T, status = HttpStatus.OK) {
    res.status(status);
    return new PikslotsBaseResponse<T>(data, status);
  }

  @ApiOperation({
    summary:
      'The connected YooKassa shop, whether OAuth is offered, and the webhook URL',
  })
  @Get(PAYMENT_PROVIDER_ENDPOINTS.GET_SETUP)
  async getSetup(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) businessId: string,
  ): Reply<PaymentProviderSetupResponse> {
    const result = await this.useCases.getPaymentProviderSetupUseCase.execute({
      businessId,
    });
    if (!result.ok) return this.fail(res, result.error);
    return this.send(res, {
      provider: result.value.provider
        ? PaymentProviderResponseMapper.provider(result.value.provider)
        : null,
      oauthAvailable: result.value.oauthAvailable,
      webhookUrl: result.value.webhookUrl,
      webhookEvents: YOOKASSA_WEBHOOK_EVENTS,
    });
  }

  @ApiOperation({
    summary: 'Connect a YooKassa shop with its shopId and secret key',
  })
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.PAYMENT_PROVIDER_CONNECTED,
    description: 'Connected a YooKassa shop with an API key',
  })
  @Post(PAYMENT_PROVIDER_ENDPOINTS.CONNECT_API_KEY)
  async connectApiKey(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) businessId: string,
    @Body() dto: ConnectYooKassaApiKeyDto,
  ): Reply<PaymentProviderResponse> {
    const result = await this.useCases.connectWithApiKeyUseCase.execute({
      businessId,
      shopId: dto.shopId,
      secretKey: dto.secretKey,
    });
    if (!result.ok) return this.fail(res, result.error);
    return this.send(
      res,
      PaymentProviderResponseMapper.provider(result.value),
      HttpStatus.CREATED,
    );
  }

  @ApiOperation({
    summary: 'Disconnect the YooKassa shop; turns online payments off',
  })
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.PAYMENT_PROVIDER_DISCONNECTED,
    description: 'Disconnected the YooKassa shop',
  })
  @Delete(PAYMENT_PROVIDER_ENDPOINTS.DISCONNECT)
  async disconnect(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) businessId: string,
  ): Reply<{ message: 'disconnected' }> {
    const result = await this.useCases.disconnectPaymentProviderUseCase.execute(
      { businessId },
    );
    if (!result.ok) return this.fail(res, result.error);
    return this.send(res, { message: 'disconnected' as const });
  }

  @ApiOperation({
    summary:
      'Start "Connect YooKassa" (partner OAuth); 404 when not set up on this server',
  })
  @Get(PAYMENT_PROVIDER_ENDPOINTS.OAUTH_START)
  async startOAuth(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) businessId: string,
  ): Reply<StartOAuthConnectResponse> {
    const result = await this.useCases.startOAuthConnectUseCase.execute({
      businessId,
    });
    if (!result.ok) return this.fail(res, result.error);
    return this.send(res, result.value);
  }
}
