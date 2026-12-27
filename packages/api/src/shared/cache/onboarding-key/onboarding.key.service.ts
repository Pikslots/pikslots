import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Cacheable } from 'cacheable';
import { CACHE } from '../cache.tokens';

const KEY = 'onboarding:key';
const KEY_TTL = '30d'; // the cache has no "never expires"; every start while onboarding is open shows it again or makes a new one
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I, so it reads back from a log without mistakes
const GROUPS = 6;
const GROUP_LENGTH = 4; // 24 characters of a 32-letter alphabet: 120 bits

/**
 * The one-time key that opens onboarding on an empty install. The API prints it when it starts,
 * so only whoever can read the server's logs can create the platform owner. It lives in Redis,
 * so every API instance and every restart shows the same key until onboarding completes.
 */
@Injectable()
export class OnboardingKeyService {
  constructor(@Inject(CACHE) private readonly cache: Cacheable) {}

  /** The current key, made on the first call. Formatted for reading, e.g. ABCD-EFGH-…. */
  async getOrCreate(): Promise<string> {
    const existing = await this.cache.get<string>(KEY);
    if (existing) return format(existing);

    const key = generate();
    await this.cache.set(KEY, key, KEY_TTL);
    return format(key);
  }

  /** True when the input is the current key. Spaces, dashes and case are ignored. */
  async matches(input: string): Promise<boolean> {
    const stored = await this.cache.get<string>(KEY);
    if (!stored) return false;

    const given = Buffer.from(normalize(input));
    const expected = Buffer.from(stored);
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  async delete(): Promise<void> {
    await this.cache.delete(KEY);
  }
}

function generate(): string {
  const bytes = randomBytes(GROUPS * GROUP_LENGTH);
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join(''); // 256 is a multiple of 32, so every letter is equally likely
}

function normalize(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, '');
}

function format(key: string): string {
  return key.match(new RegExp(`.{1,${GROUP_LENGTH}}`, 'g'))?.join('-') ?? key;
}
