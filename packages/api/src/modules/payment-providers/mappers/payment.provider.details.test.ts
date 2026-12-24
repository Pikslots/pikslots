import {
  openProviderSecrets,
  readProviderConfig,
  readProviderSecrets,
  sealProviderSecrets,
} from './payment.provider.details';

// a stand-in cipher: the real one is covered by its own tests
const cipher = {
  encrypt: (plaintext: string) => `sealed:${plaintext}`,
  decrypt: (value: string) => value.replace(/^sealed:/, ''),
};

describe('payment provider details', () => {
  it('round-trips YooKassa secrets for each mode', () => {
    const apiKey = sealProviderSecrets(cipher, {
      mode: 'api_key',
      secretKey: 'test_abc',
    });
    expect(
      openProviderSecrets(cipher, {
        name: 'yookassa',
        mode: 'api_key',
        encryptedSecrets: apiKey,
      }),
    ).toEqual({ mode: 'api_key', secretKey: 'test_abc' });

    const oauth = sealProviderSecrets(cipher, {
      mode: 'oauth',
      accessToken: 'token',
    });
    expect(
      openProviderSecrets(cipher, {
        name: 'yookassa',
        mode: 'oauth',
        encryptedSecrets: oauth,
      }),
    ).toEqual({ mode: 'oauth', accessToken: 'token' });
  });

  it('refuses secrets that do not match the row', () => {
    const wrongMode = JSON.stringify({ mode: 'oauth', accessToken: 'token' });
    expect(() =>
      readProviderSecrets('yookassa', 'api_key', wrongMode),
    ).toThrow();
    expect(() =>
      readProviderSecrets('yookassa', 'api_key', '{"mode":"api_key"}'),
    ).toThrow();
    expect(() =>
      readProviderSecrets('yookassa', 'oauth', 'not json'),
    ).toThrow();
  });

  it('reads the YooKassa config and refuses a bad one', () => {
    expect(readProviderConfig('yookassa', { webhookIds: ['wh_1'] })).toEqual({
      webhookIds: ['wh_1'],
    });
    expect(() =>
      readProviderConfig('yookassa', { webhookIds: 'wh_1' }),
    ).toThrow();
    expect(() => readProviderConfig('yookassa', null)).toThrow();
  });
});
