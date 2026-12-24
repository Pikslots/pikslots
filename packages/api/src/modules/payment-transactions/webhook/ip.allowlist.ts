import { isIP } from 'node:net';

/**
 * Matches an IP against a list of IPs and CIDR ranges, IPv4 and IPv6.
 * IPv4-mapped IPv6 addresses (::ffff:1.2.3.4) are compared as IPv4.
 */
export class IpAllowlist {
  private readonly ranges: { bytes: Buffer; prefix: number }[];

  constructor(entries: readonly string[]) {
    this.ranges = entries
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const [address, prefixText] = entry.split('/');
        const bytes = toBytes(address);
        if (!bytes) throw new Error(`Not an IP address or range: "${entry}"`);
        const prefix =
          prefixText === undefined ? bytes.length * 8 : Number(prefixText);
        if (
          !Number.isInteger(prefix) ||
          prefix < 0 ||
          prefix > bytes.length * 8
        )
          throw new Error(`Not an IP range: "${entry}"`);
        return { bytes, prefix };
      });
  }

  includes(ip: string | undefined | null): boolean {
    if (!ip) return false;
    const bytes = toBytes(ip);
    if (!bytes) return false;
    return this.ranges.some(
      (range) =>
        range.bytes.length === bytes.length &&
        samePrefix(range.bytes, bytes, range.prefix),
    );
  }
}

function toBytes(ip: string): Buffer | null {
  const address = ip.trim().replace(/^\[|\]$/g, '');
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return toBytes(mapped[1]);

  const version = isIP(address);
  if (version === 4) return Buffer.from(address.split('.').map(Number));
  if (version !== 6) return null;

  // expand "::" and read the eight 16-bit groups
  const [head, tail = ''] = address.split('::');
  const headParts = head ? head.split(':') : [];
  const tailParts = address.includes('::') && tail ? tail.split(':') : [];
  // an embedded IPv4 tail (e.g. ::1.2.3.4) is two groups
  const expand = (parts: string[]) =>
    parts.flatMap((part) => {
      if (!part.includes('.')) return [part];
      const [a, b, c, d] = part.split('.').map(Number);
      return [((a << 8) | b).toString(16), ((c << 8) | d).toString(16)];
    });
  const left = expand(headParts);
  const right = expand(tailParts);
  const missing = 8 - left.length - right.length;
  const groups = address.includes('::')
    ? [...left, ...Array<string>(missing).fill('0'), ...right]
    : left;
  if (groups.length !== 8) return null;
  const bytes = Buffer.alloc(16);
  groups.forEach((group, i) => bytes.writeUInt16BE(parseInt(group, 16), i * 2));
  return bytes;
}

function samePrefix(a: Buffer, b: Buffer, prefix: number): boolean {
  const fullBytes = Math.floor(prefix / 8);
  for (let i = 0; i < fullBytes; i++) if (a[i] !== b[i]) return false;
  const bits = prefix % 8;
  if (bits === 0) return true;
  const mask = (0xff << (8 - bits)) & 0xff;
  return (a[fullBytes] & mask) === (b[fullBytes] & mask);
}

/**
 * The address the request came from. X-Forwarded-For is only believed when
 * the direct peer is one of our own proxies; then the right-most address that
 * isn't one of them is the client.
 */
export function clientIp(
  remoteAddress: string | undefined,
  forwardedFor: string | string[] | undefined,
  trustedProxies: IpAllowlist,
): string | undefined {
  if (!remoteAddress || !trustedProxies.includes(remoteAddress))
    return remoteAddress;
  const header = Array.isArray(forwardedFor)
    ? forwardedFor.join(',')
    : (forwardedFor ?? '');
  const hops = header
    .split(',')
    .map((hop) => hop.trim())
    .filter(Boolean);
  for (let i = hops.length - 1; i >= 0; i--)
    if (!trustedProxies.includes(hops[i])) return hops[i];
  return remoteAddress;
}
