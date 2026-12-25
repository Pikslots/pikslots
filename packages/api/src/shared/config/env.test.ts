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
