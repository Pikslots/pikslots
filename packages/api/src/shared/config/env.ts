import { Injectable } from '@nestjs/common';
import {
  plainToInstance,
  Transform,
  type TransformFnParams,
} from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
  ValidateIf,
  validateSync,
} from 'class-validator';
import {
  isExampleSigningSecret,
  MIN_SIGNING_SECRET_BYTES,
} from 'src/shared/security/signing/signing.key';

/**
 * Reads the raw value, not `value`: with enableImplicitConversion, class-transformer has
 * already turned the string "false" into Boolean("false"), which is true.
 */
function toBoolean({ obj, key }: TransformFnParams): boolean {
  const raw: unknown = (obj as Record<string, unknown>)[key];
  return raw === true || raw === 'true';
}

export enum NodeEnv {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

@Injectable()
export class Env {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv;

  @IsNumber()
  @Min(1)
  PORT: number = 3000;

  @IsOptional()
  @IsString()
  APP_VERSION: string = 'dev'; // set by the Docker image's APP_VERSION build arg; returned by /health

  @IsString()
  DATABASE_URL: string;

  @IsString()
  BACKEND_PUBLIC_URL: string;

  @IsString()
  FRONTEND_PUBLIC_URL: string;

  @IsString()
  @MinLength(MIN_SIGNING_SECRET_BYTES, {
    message: `TOKEN_SIGNING_SECRET must be at least ${MIN_SIGNING_SECRET_BYTES} characters (openssl rand -hex 32)`,
  })
  TOKEN_SIGNING_SECRET: string; // each token type signs with a key derived from it (SigningKeyService); changing it ends every link sent

  // Old per-purpose secrets. Each one, if set, is still used instead of the
  // derived key, so links sent before the upgrade keep working. To be removed.

  @IsOptional()
  @IsString()
  INVITE_JWT_SECRET?: string;

  @IsOptional()
  @IsString()
  REVIEW_TOKEN_SECRET?: string;

  @IsOptional()
  @IsString()
  MANAGE_BOOKING_TOKEN_SECRET?: string;

  @IsString()
  INVITE_JWT_EXPIRES_IN: string = '7d';

  @IsOptional()
  @IsBoolean()
  @Transform(toBoolean)
  ENABLE_API_DOCS: boolean = false;

  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value.split(',').map((s) => s.trim())
      : (value as string[]),
  )
  CORS_ORIGINS: string[];

  /**
   * Hosts a business may load its Umami tracker script from on its public booking
   * page, e.g. "cloud.umami.is,analytics.example.com". Booking pages are served from
   * the platform's own domain, so any other script host is refused.
   */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : (value as string[]),
  )
  UMAMI_SCRIPT_HOSTS: string[] = ['cloud.umami.is'];

  @IsString()
  REDIS_HOST: string;

  @IsString()
  REDIS_PASSWORD: string;

  @IsNumber()
  REDIS_PORT: number;

  /** Logical Redis database. The e2e suite uses its own so it can be wiped
   * without touching the cache, sessions and queues of a local dev server. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  REDIS_DB: number = 0;

  @IsString()
  MAIL_HOST: string;

  @IsNumber()
  MAIL_PORT: number;

  @IsString()
  MAIL_USER: string;

  @IsString()
  MAIL_PASS: string;

  @IsString()
  MAIL_FROM: string;

  @IsOptional()
  @IsBoolean()
  @Transform(toBoolean)
  S3_ENABLED: boolean = false;

  @ValidateIf((o: Env) => o.S3_ENABLED)
  @IsString()
  S3_ACCESS_KEY: string;

  @ValidateIf((o: Env) => o.S3_ENABLED)
  @IsString()
  S3_SECRET_KEY: string;

  @ValidateIf((o: Env) => o.S3_ENABLED)
  @IsString()
  S3_BUCKET_NAME: string;

  @ValidateIf((o: Env) => o.S3_ENABLED)
  @IsString()
  S3_HOST: string;

  @ValidateIf((o: Env) => o.S3_ENABLED)
  @IsString()
  S3_REGION: string;

  @IsOptional()
  @IsBoolean()
  @Transform(toBoolean)
  S3_FORCED_PATH_STYLE: boolean = false;

  // ── Online payments (YooKassa) ──────────────────────────────────────────────

  /**
   * The one key for everything the API encrypts at rest (EncryptionService,
   * AES-256-GCM), today the payment providers' secret keys and OAuth tokens.
   * 32 bytes as 64 hex characters or base64, e.g. `openssl rand -hex 32`.
   * Without it no payment provider can be connected. Losing it makes
   * everything encrypted with it unreadable.
   */
  @IsOptional()
  @IsString()
  ENCRYPTION_KEY?: string;

  /** Partner OAuth app. Both set turn on "Connect YooKassa"; else API-key mode only. */
  @IsOptional()
  @IsString()
  YOOKASSA_OAUTH_CLIENT_ID?: string;

  @IsOptional()
  @IsString()
  YOOKASSA_OAUTH_CLIENT_SECRET?: string;

  @IsOptional()
  @IsString()
  YOOKASSA_API_URL: string = 'https://api.yookassa.ru/v3';

  @IsOptional()
  @IsString()
  YOOKASSA_OAUTH_URL: string = 'https://yookassa.ru/oauth/v2';

  /** Where YooKassa sends notifications from. Others are refused. */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : (value as string[]),
  )
  YOOKASSA_WEBHOOK_IP_ALLOWLIST: string[] = [
    '185.71.76.0/27',
    '185.71.77.0/27',
    '77.75.153.0/25',
    '77.75.156.11',
    '77.75.156.35',
    '77.75.154.128/25',
    '2a02:5180::/32',
  ];

  @IsOptional()
  @IsBoolean()
  @Transform(toBoolean)
  RATE_LIMIT_ENABLED: boolean = true; // limits on the public routes; see shared/rate-limit

  @IsOptional()
  @IsNumber()
  @Min(1)
  RATE_LIMIT_PUBLIC_PER_MINUTE: number = 60; // per caller, per public route

  @IsOptional()
  @IsNumber()
  @Min(1)
  RATE_LIMIT_EMAIL_PER_IP_PER_HOUR: number = 5; // per caller, on public routes that send an email

  @IsOptional()
  @IsNumber()
  @Min(1)
  RATE_LIMIT_EMAIL_PER_BUSINESS_PER_HOUR: number = 30; // per business, on public routes that send an email

  @IsOptional()
  @IsNumber()
  @Min(1)
  RATE_LIMIT_INVITE_RESEND_PER_MINUTE: number = 1; // resends of one user's invite

  @IsOptional()
  @IsNumber()
  @Min(1)
  RATE_LIMIT_INVITE_RESEND_PER_HOUR: number = 5; // resends of one user's invite

  @IsOptional()
  @IsNumber()
  @Min(1)
  RATE_LIMIT_AUTH_PER_IP_PER_MINUTE: number = 10; // per caller, on login and each password or code route

  @IsOptional()
  @IsNumber()
  @Min(1)
  RATE_LIMIT_LOGIN_PER_ACCOUNT_PER_HOUR: number = 20; // login attempts on one account, from any address

  /**
   * Reverse proxies in front of the API, as IPs or CIDRs. X-Forwarded-For is
   * read only when the request comes straight from one of these.
   */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : (value as string[]),
  )
  TRUSTED_PROXY_IPS: string[] = [];
}

export function validateEnv(config: Record<string, unknown>): Env {
  const env = plainToInstance(Env, config, { enableImplicitConversion: true });

  const errors = validateSync(env, { skipMissingProperties: false });

  const messages = errors.map((e) =>
    Object.values(e.constraints ?? {}).join(', '),
  );

  // Development and test may keep the example from .env.example.
  if (
    env.NODE_ENV === NodeEnv.Production &&
    typeof env.TOKEN_SIGNING_SECRET === 'string' &&
    isExampleSigningSecret(env.TOKEN_SIGNING_SECRET)
  ) {
    messages.push(
      'TOKEN_SIGNING_SECRET is still the example value. Generate your own with openssl rand -hex 32',
    );
  }

  if (messages.length > 0) {
    throw new Error(
      `[PikslotsConfigModule] Invalid environment variables:\n  ${messages.join('\n  ')}`,
    );
  }

  return env;
}
