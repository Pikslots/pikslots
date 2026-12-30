import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from './env';

@Injectable()
export class PrintLoadedEnv {
  private readonly logger: Logger = new Logger(PrintLoadedEnv.name);
  private readonly sensitiveKeys: Array<keyof Env> = [
    'DATABASE_URL',
    'TOKEN_SIGNING_SECRET',
    'INVITE_JWT_SECRET',
    'INVITE_JWT_EXPIRES_IN',
    'REVIEW_TOKEN_SECRET',
    'MANAGE_BOOKING_TOKEN_SECRET',
    'REDIS_PASSWORD',
    'MAIL_HOST',
    'MAIL_PORT',
    'MAIL_PASS',
    'MAIL_USER',
    'S3_ACCESS_KEY',
    'S3_SECRET_KEY',
    'ENCRYPTION_KEY',
    'YOOKASSA_OAUTH_CLIENT_SECRET',
  ];

  private readonly envKeys: Array<keyof Env> = [
    'NODE_ENV',
    'APP_VERSION',
    'PORT',
    'DATABASE_URL',
    'TOKEN_SIGNING_SECRET',
    'INVITE_JWT_SECRET',
    'INVITE_JWT_EXPIRES_IN',
    'REVIEW_TOKEN_SECRET',
    'MANAGE_BOOKING_TOKEN_SECRET',
    'CORS_ORIGINS',
    'UMAMI_SCRIPT_HOSTS',
    'REDIS_HOST',
    'REDIS_PORT',
    'MAIL_HOST',
    'MAIL_PORT',
    'MAIL_USER',
    'MAIL_PASS',
    'MAIL_FROM',
    'FRONTEND_PUBLIC_URL',
    'BACKEND_PUBLIC_URL',
    'ENABLE_API_DOCS',
    'S3_ENABLED',
    'S3_ACCESS_KEY',
    'S3_SECRET_KEY',
    'S3_HOST',
    'S3_REGION',
    'S3_FORCED_PATH_STYLE',
    'S3_BUCKET_NAME',
    'ENCRYPTION_KEY',
    'YOOKASSA_OAUTH_CLIENT_ID',
    'YOOKASSA_OAUTH_CLIENT_SECRET',
    'YOOKASSA_API_URL',
    'YOOKASSA_WEBHOOK_IP_ALLOWLIST',
    'TRUSTED_PROXY_IPS',
    'RATE_LIMIT_ENABLED',
    'RATE_LIMIT_PUBLIC_PER_MINUTE',
    'RATE_LIMIT_EMAIL_PER_IP_PER_HOUR',
    'RATE_LIMIT_EMAIL_PER_BUSINESS_PER_HOUR',
    'RATE_LIMIT_INVITE_RESEND_PER_MINUTE',
    'RATE_LIMIT_INVITE_RESEND_PER_HOUR',
    'RATE_LIMIT_AUTH_PER_IP_PER_MINUTE',
    'RATE_LIMIT_LOGIN_PER_ACCOUNT_PER_HOUR',
  ];

  constructor(private readonly configService: ConfigService<Env, true>) {}

  public logEnv(): void {
    this.logger.log('Loaded environment variables:');
    for (const key of this.envKeys) {
      const raw = String(this.configService.get(key, { infer: true }));
      const value = this.sensitiveKeys.includes(key)
        ? '*'.repeat(raw.length)
        : raw;
      this.logger.log(`${key} = ${value}`);
    }
  }
}
