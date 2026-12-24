import { describe, expect, it } from 'vitest';
import { isPaymentManager } from './payment.access';
import { PaymentProvider } from './payment.provider.entity';

describe('PaymentProvider', () => {
  const oauth = () =>
    PaymentProvider.connectWithOAuth({
      id: 'conn_1',
      businessId: 'biz_1',
      accountId: '123',
      encryptedSecrets: 'enc',
      credentialsExpireAt: new Date('2027-01-31T00:00:00.000Z'),
      testMode: false,
      createdBy: 'user_1',
    });

  it('lets only owners and admins of the business manage it', () => {
    expect(isPaymentManager('Business Owner', true)).toBe(true);
    expect(isPaymentManager('Admin', true)).toBe(true);
    expect(isPaymentManager('Admin', false)).toBe(false);
    expect(isPaymentManager('Enhanced', true)).toBe(false);
    expect(isPaymentManager('Platform Owner', false)).toBe(true);
  });

  it('sends the 30-day and then the 7-day expiry notice once each', () => {
    const provider = oauth();
    expect(provider.dueExpiryNotice(new Date('2026-12-01T00:00:00.000Z'))).toBeNull();
    const at30 = new Date('2027-01-02T00:00:00.000Z');
    expect(provider.dueExpiryNotice(at30)).toBe(30);
    const noticed = provider.recordExpiryNotice(30);
    expect(noticed.dueExpiryNotice(at30)).toBeNull();
    expect(noticed.dueExpiryNotice(new Date('2027-01-25T00:00:00.000Z'))).toBe(7);
  });

  it('drops its credentials when disconnected', () => {
    const gone = oauth().withWebhooks(['wh_1'], 'user_1').disconnect('user_1');
    expect(gone.status).toBe('disconnected');
    expect(gone.encryptedSecrets).toBeNull();
    expect(gone.webhookIds).toEqual([]);
    expect(gone.isUsable).toBe(false);
  });

  it('keeps the webhook ids in its config and forgets the secrets on disconnect', () => {
    const withHooks = oauth().withWebhooks(['wh_1', 'wh_2'], 'user_1');
    expect(withHooks.webhookIds).toEqual(['wh_1', 'wh_2']);
    expect(withHooks.config).toEqual({ webhookIds: ['wh_1', 'wh_2'] });

    const gone = withHooks.disconnect('user_1');
    expect(gone.encryptedSecrets).toBeNull();
    expect(gone.webhookIds).toEqual([]);
    expect(gone.status).toBe('disconnected');
    expect(gone.isUsable).toBe(false);
  });
});
