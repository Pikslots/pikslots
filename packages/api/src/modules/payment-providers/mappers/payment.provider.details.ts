import type {
  PaymentProviderConfig,
  PaymentProviderMode,
  PaymentProviderName,
  PaymentProviderSecrets,
} from '@pikslots/domain';

/**
 * Reads and checks what differs per provider: its config from the `details`
 * column, and its decrypted secrets. A row that doesn't match its provider's
 * shape throws, so it fails loudly in the repository instead of reaching a
 * call to the provider. Adding a provider adds a case to each function.
 */

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const nonEmpty = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

export function readProviderConfig(
  name: PaymentProviderName,
  raw: unknown,
): PaymentProviderConfig {
  switch (name) {
    case 'yookassa': {
      if (!isObject(raw) || !isStringArray(raw.webhookIds))
        throw new Error('Unexpected YooKassa provider config');
      return { webhookIds: raw.webhookIds };
    }
  }
}

export function readProviderSecrets(
  name: PaymentProviderName,
  mode: PaymentProviderMode,
  json: string,
): PaymentProviderSecrets {
  const raw: unknown = JSON.parse(json);
  switch (name) {
    case 'yookassa': {
      if (!isObject(raw) || raw.mode !== mode)
        throw new Error('Unexpected YooKassa secrets');
      if (raw.mode === 'api_key' && nonEmpty(raw.secretKey))
        return { mode: 'api_key', secretKey: raw.secretKey };
      if (raw.mode === 'oauth' && nonEmpty(raw.accessToken))
        return { mode: 'oauth', accessToken: raw.accessToken };
      throw new Error('Unexpected YooKassa secrets');
    }
  }
}

interface Cipher {
  encrypt(plaintext: string): string;
  decrypt(value: string): string;
}

/** Encrypts a provider's secrets as one string, for PaymentProvider.encryptedSecrets. */
export function sealProviderSecrets(
  cipher: Cipher,
  secrets: PaymentProviderSecrets,
): string {
  return cipher.encrypt(JSON.stringify(secrets));
}

/** Decrypts and checks a provider's secrets. Throws when they can't be read. */
export function openProviderSecrets(
  cipher: Cipher,
  provider: {
    name: PaymentProviderName;
    mode: PaymentProviderMode;
    encryptedSecrets: string;
  },
): PaymentProviderSecrets {
  return readProviderSecrets(
    provider.name,
    provider.mode,
    cipher.decrypt(provider.encryptedSecrets),
  );
}
