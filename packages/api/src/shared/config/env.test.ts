import { validateEnv } from './env';

// Just enough for validation to pass; each test changes one value.
const VALID: Record<string, unknown> = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://localhost/pikslots',
  BACKEND_PUBLIC_URL: 'http://localhost:3000',
  FRONTEND_PUBLIC_URL: 'http://localhost:5173',
  TOKEN_SIGNING_SECRET: 'a'.repeat(32),
  CORS_ORIGINS: 'http://localhost:5173',
  REDIS_HOST: 'localhost',
  REDIS_PASSWORD: 'password',
  REDIS_PORT: '6379',
  MAIL_HOST: 'localhost',
  MAIL_PORT: '1025',
  MAIL_USER: 'user',
  MAIL_PASS: 'pass',
  MAIL_FROM: 'noreply@example.com',
};

describe('validateEnv: TOKEN_SIGNING_SECRET', () => {
  it('starts with a 32-character secret and none of the old secrets', () => {
    expect(() => validateEnv(VALID)).not.toThrow();
  });

  it('refuses to start without it', () => {
    const { TOKEN_SIGNING_SECRET, ...rest } = VALID;
    expect(() => validateEnv(rest)).toThrow(/TOKEN_SIGNING_SECRET/);
  });

  it('refuses to start when it is too short', () => {
    expect(() =>
      validateEnv({ ...VALID, TOKEN_SIGNING_SECRET: 'too-short' }),
    ).toThrow(/TOKEN_SIGNING_SECRET must be at least 32/);
  });
});

describe('validateEnv: example TOKEN_SIGNING_SECRET', () => {
  const EXAMPLE = 'change-me-to-at-least-32-random-bytes-0123456789'; // the value in .env.example

  it('refuses to start in production with the example value', () => {
    expect(() =>
      validateEnv({
        ...VALID,
        NODE_ENV: 'production',
        TOKEN_SIGNING_SECRET: EXAMPLE,
      }),
    ).toThrow(/TOKEN_SIGNING_SECRET is still the example value/);
  });

  it('refuses to start in production with an edited example', () => {
    expect(() =>
      validateEnv({
        ...VALID,
        NODE_ENV: 'production',
        TOKEN_SIGNING_SECRET: 'CHANGE-ME-please-0123456789abcdef0123',
      }),
    ).toThrow(/TOKEN_SIGNING_SECRET/);
  });

  it('starts in production with a generated secret', () => {
    expect(() =>
      validateEnv({
        ...VALID,
        NODE_ENV: 'production',
        TOKEN_SIGNING_SECRET: '9f06a7442187e558f4aafa0209a7f903',
      }),
    ).not.toThrow();
  });

  it.each(['development', 'test'])(
    'keeps accepting the example value in %s',
    (nodeEnv) => {
      expect(() =>
        validateEnv({
          ...VALID,
          NODE_ENV: nodeEnv,
          TOKEN_SIGNING_SECRET: EXAMPLE,
        }),
      ).not.toThrow();
    },
  );
});

describe('validateEnv: APP_VERSION', () => {
  it("defaults to 'dev' outside an image", () => {
    expect(validateEnv(VALID).APP_VERSION).toBe('dev');
  });

  it('keeps the version the image sets', () => {
    expect(validateEnv({ ...VALID, APP_VERSION: '1.4.0' }).APP_VERSION).toBe(
      '1.4.0',
    );
  });
});

describe('validateEnv: boolean settings', () => {
  const S3 = {
    S3_ACCESS_KEY: 'access',
    S3_SECRET_KEY: 'secret',
    S3_BUCKET_NAME: 'pikslots',
    S3_HOST: 'http://localhost:9000',
    S3_REGION: 'us-east-1',
  };

  it.each(['ENABLE_API_DOCS', 'S3_ENABLED', 'S3_FORCED_PATH_STYLE'] as const)(
    '%s is on for "true", off for "false" and off when unset',
    (name) => {
      expect(validateEnv({ ...VALID, ...S3, [name]: 'true' })[name]).toBe(true);
      expect(validateEnv({ ...VALID, ...S3, [name]: 'false' })[name]).toBe(
        false,
      );
      expect(validateEnv({ ...VALID, ...S3 })[name]).toBe(false);
    },
  );
});
