import type { ConfigService } from '@nestjs/config';
import type { ProviderCredentials } from '@pikslots/domain';
import type { Env } from 'src/shared/config/env';
import { YooKassaService } from './yookassa.service';

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
}

/** YooKassaService with fetch replaced: records each call and answers from a queue. */
class TestYooKassaService extends YooKassaService {
  readonly calls: Call[] = [];
  answers: { status: number; body: unknown }[] = [];

  constructor(oauth = true) {
    const values: Record<string, string | undefined> = {
      YOOKASSA_API_URL: 'https://api.test/v3/',
      YOOKASSA_OAUTH_URL: 'https://oauth.test/oauth/v2',
      YOOKASSA_OAUTH_CLIENT_ID: oauth ? 'client' : undefined,
      YOOKASSA_OAUTH_CLIENT_SECRET: oauth ? 'secret' : undefined,
    };
    super({
      get: (key: string) => values[key],
    } as unknown as ConfigService<Env, true>);
    this.fetchFn = (input: string | URL | Request, init?: RequestInit) => {
      this.calls.push({
        url: input instanceof Request ? input.url : input.toString(),
        method: init?.method ?? 'GET',
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: init?.body as string | undefined,
      });
      const answer = this.answers.shift() ?? { status: 200, body: {} };
      return Promise.resolve(
        new Response(JSON.stringify(answer.body), { status: answer.status }),
      );
    };
  }
}

const apiKey: ProviderCredentials = {
  name: 'yookassa',
  mode: 'api_key',
  accountId: '100500',
  secretKey: 'test_key',
};
const oauth: ProviderCredentials = {
  name: 'yookassa',
  mode: 'oauth',
  accountId: '100500',
  accessToken: 'token_1',
};

describe('YooKassaService', () => {
  it('authenticates an API key with Basic shopId:secretKey and an OAuth token with Bearer', async () => {
    const service = new TestYooKassaService();
    service.answers = [
      { status: 200, body: { account_id: '100500', test: true } },
      { status: 200, body: { account_id: '100500', test: false } },
    ];

    expect(await service.verifyCredentials(apiKey)).toEqual({
      ok: true,
      value: { accountId: '100500', testMode: true },
    });
    await service.verifyCredentials(oauth);

    expect(service.calls[0].url).toBe('https://api.test/v3/me');
    expect(service.calls[0].headers.Authorization).toBe(
      `Basic ${Buffer.from('100500:test_key').toString('base64')}`,
    );
    expect(service.calls[1].headers.Authorization).toBe('Bearer token_1');
  });

  it('turns a refused key into payment_provider_auth', async () => {
    const service = new TestYooKassaService();
    service.answers = [
      {
        status: 401,
        body: { code: 'invalid_credentials', description: 'Bad key' },
      },
    ];
    const result = await service.verifyCredentials(apiKey);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('payment_provider_auth');
  });

  it('exchanges an OAuth code for the token as secrets, with its expiry', async () => {
    const service = new TestYooKassaService();
    service.answers = [
      { status: 200, body: { access_token: 'token_2', expires_in: 3600 } },
    ];
    const before = Date.now();
    const grant = await service.exchangeCode('code_1');

    expect(grant.ok).toBe(true);
    if (!grant.ok) return;
    expect(grant.value.secrets).toEqual({
      mode: 'oauth',
      accessToken: 'token_2',
    });
    expect(grant.value.expiresAt?.getTime()).toBeGreaterThanOrEqual(
      before + 3_600_000,
    );
    expect(service.calls[0].url).toBe('https://oauth.test/oauth/v2/token');
    expect(service.calls[0].headers.Authorization).toBe(
      `Basic ${Buffer.from('client:secret').toString('base64')}`,
    );
    expect(service.calls[0].body).toBe(
      'grant_type=authorization_code&code=code_1',
    );
  });

  it('refuses a token response without a lifetime', async () => {
    const service = new TestYooKassaService();
    service.answers = [{ status: 200, body: { access_token: 'token_2' } }];
    const grant = await service.exchangeCode('code_1');
    expect(grant.ok).toBe(false);
  });

  it('revokes an OAuth token but makes no call for an API key', async () => {
    const service = new TestYooKassaService();
    expect((await service.revokeAccess(apiKey)).ok).toBe(true);
    expect(service.calls).toHaveLength(0);

    await service.revokeAccess(oauth);
    expect(service.calls[0].url).toBe(
      'https://oauth.test/oauth/v2/revoke_token',
    );
    expect(service.calls[0].body).toBe('token=token_1');
  });

  it('creates one webhook per event with a key per event', async () => {
    const service = new TestYooKassaService();
    service.answers = [
      { status: 200, body: { id: 'wh_1' } },
      { status: 200, body: { id: 'wh_2' } },
    ];
    const created = await service.createWebhooks(oauth, {
      url: 'https://api.pikslots.test/webhooks/yookassa/p1',
      events: ['payment.succeeded', 'refund.succeeded'],
      idempotencePrefix: 'p1',
    });

    expect(created).toEqual({ ok: true, value: ['wh_1', 'wh_2'] });
    expect(
      service.calls.map((call) => call.headers['Idempotence-Key']),
    ).toEqual(['p1-payment.succeeded', 'p1-refund.succeeded']);
    expect(service.calls[0].headers.Authorization).toBe('Bearer token_1');
  });

  it('says whether this install has an OAuth app', () => {
    expect(new TestYooKassaService(true).oauthAvailable).toBe(true);
    expect(new TestYooKassaService(false).oauthAvailable).toBe(false);
  });
});
