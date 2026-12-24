import { clientIp, IpAllowlist } from './ip.allowlist';

const YOOKASSA = [
  '185.71.76.0/27',
  '185.71.77.0/27',
  '77.75.153.0/25',
  '77.75.156.11',
  '77.75.156.35',
  '77.75.154.128/25',
  '2a02:5180::/32',
];

describe('IpAllowlist', () => {
  const allowlist = new IpAllowlist(YOOKASSA);

  it('accepts YooKassa addresses', () => {
    expect(allowlist.includes('185.71.76.31')).toBe(true);
    expect(allowlist.includes('77.75.156.11')).toBe(true);
    expect(allowlist.includes('77.75.154.200')).toBe(true);
    expect(allowlist.includes('2a02:5180:0:1::1')).toBe(true);
    expect(allowlist.includes('::ffff:185.71.77.5')).toBe(true);
  });

  it('refuses anything else', () => {
    expect(allowlist.includes('185.71.76.32')).toBe(false);
    expect(allowlist.includes('77.75.156.12')).toBe(false);
    expect(allowlist.includes('77.75.154.127')).toBe(false);
    expect(allowlist.includes('2a02:5181::1')).toBe(false);
    expect(allowlist.includes('not an ip')).toBe(false);
    expect(allowlist.includes(undefined)).toBe(false);
  });

  it('refuses a bad entry at startup', () => {
    expect(() => new IpAllowlist(['1.2.3.4/40'])).toThrow();
    expect(() => new IpAllowlist(['nope'])).toThrow();
  });
});

describe('clientIp', () => {
  const proxies = new IpAllowlist(['10.0.0.0/8']);

  it('ignores X-Forwarded-For from anyone but our proxies', () => {
    expect(clientIp('203.0.113.9', '185.71.76.1', proxies)).toBe('203.0.113.9');
  });

  it('takes the right-most untrusted hop behind our proxy', () => {
    expect(
      clientIp('10.0.0.2', '1.1.1.1, 185.71.76.1, 10.0.0.5', proxies),
    ).toBe('185.71.76.1');
  });
});
