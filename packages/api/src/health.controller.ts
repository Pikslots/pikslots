import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Env } from './shared/config/env';

export interface HealthCheckResponse {
  status: 'up';
  version: string; // the image's APP_VERSION build arg, 'dev' outside an image
}

@ApiTags('Health')
@Controller('/health')
export class HealtController {
  constructor(private readonly config: ConfigService<Env, true>) {}

  @Get('')
  healthCheck(): HealthCheckResponse {
    return {
      status: 'up',
      version: this.config.get('APP_VERSION', { infer: true }),
    };
  }
}
