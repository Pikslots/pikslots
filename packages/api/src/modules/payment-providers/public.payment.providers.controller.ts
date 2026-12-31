import {
  Controller,
  Get,
  HttpStatus,
  Logger,
  Query,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { PAYMENT_PROVIDER_ENDPOINTS } from '@pikslots/shared';
import type { Response } from 'express';
import type { Env } from '../../shared/config/env';
import { OAuthCallbackDto } from './dto/payment.providers.dtos';
import { PaymentProvidersUseCasesFactory } from './factory/payment.providers.usecases.factory';

/**
 * YooKassa's OAuth callback. No session: the route is listed as public in
 * SessionVerifcationMiddleware.
 */
@ApiTags('Payment providers')
@Controller('')
export class PublicPaymentProvidersController {
  private readonly logger = new Logger(PublicPaymentProvidersController.name);

  constructor(
    private readonly useCases: PaymentProvidersUseCasesFactory,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** YooKassa sends the browser here after "Connect YooKassa". Always redirects to the dashboard. */
  @ApiExcludeEndpoint()
  @Get(PAYMENT_PROVIDER_ENDPOINTS.OAUTH_CALLBACK)
  async oauthCallback(
    @Res() res: Response,
    @Query() query: OAuthCallbackDto,
  ): Promise<void> {
    const frontend = this.config.get('FRONTEND_PUBLIC_URL', { infer: true });

    const result = await this.useCases.completeOAuthConnectUseCase.execute({
      code: query.code ?? null,
      state: query.state ?? null,
      error: query.error ?? null,
    });

    if (result.ok)
      return res.redirect(
        HttpStatus.FOUND,
        this.integrationsPageUrl(frontend, { yookassa: 'connected' }),
      );

    const error = result.error;
    let reason: string = 'exchange_failed';

    if (query.error === 'access_denied') reason = 'access_denied';
    else if (error.kind === 'payment_oauth') reason = error.reason;
    else if (error.kind === 'payment_provider_exists')
      reason = 'already_connected';

    this.logger.warn(
      `YooKassa OAuth callback failed: ${error.kind} ${error.message}`,
    );

    return res.redirect(
      HttpStatus.FOUND,
      this.integrationsPageUrl(frontend, { yookassa: 'error', reason }),
    );
  }

  /** Where the OAuth callback sends the browser back to, with the outcome. */
  private integrationsPageUrl(
    frontendPublicUrl: string,
    outcome: { yookassa: 'connected' } | { yookassa: 'error'; reason: string },
  ): string {
    const url = new URL('/home/integrations', frontendPublicUrl);
    url.search = new URLSearchParams(outcome).toString();
    return url.toString();
  }
}
