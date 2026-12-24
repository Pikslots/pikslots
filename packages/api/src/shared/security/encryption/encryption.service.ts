import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from 'src/shared/config/env';
import { decrypt, encrypt, parseEncryptionKey } from './encryption';

/**
 * The API's one way to encrypt data at rest: AES-256-GCM with ENCRYPTION_KEY.
 * Anything stored that must be readable again but kept secret (today the
 * payment providers' keys and tokens) goes through this service, so there is
 * one key to set, back up and rotate. Provided globally by
 * PikslotsSecurityModule.
 *
 * Without the key, `isConfigured` is false and encrypting throws; features
 * that need it check `isConfigured` first and turn themselves off.
 */
@Injectable()
export class EncryptionService {
  private readonly key: Buffer | null;

  constructor(config: ConfigService<Env, true>) {
    const raw = config.get('ENCRYPTION_KEY', { infer: true });
    this.key = raw ? parseEncryptionKey(raw) : null;
  }

  get isConfigured(): boolean {
    return this.key !== null;
  }

  encrypt(plaintext: string): string {
    return encrypt(plaintext, this.requireKey());
  }

  decrypt(value: string): string {
    return decrypt(value, this.requireKey());
  }

  private requireKey(): Buffer {
    if (!this.key) throw new Error('ENCRYPTION_KEY is not set');
    return this.key;
  }
}
