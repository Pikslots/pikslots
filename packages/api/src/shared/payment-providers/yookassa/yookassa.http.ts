import { err, ok } from '@pikslots/domain';
import type {
  InfrastructureError,
  PaymentProviderAuthError,
  PaymentProviderRejectedError,
  ProviderCredentials,
  ProviderError,
  Result,
} from '@pikslots/domain';
import type { YooKassaError } from './yookassa.types';

export type Fetch = typeof fetch;

const TIMEOUT_MS = 15_000;

export function authHeader(credentials: ProviderCredentials): string {
  return credentials.mode === 'api_key'
    ? `Basic ${Buffer.from(`${credentials.accountId}:${credentials.secretKey}`).toString('base64')}`
    : `Bearer ${credentials.accessToken}`;
}

export const authError = (message: string): PaymentProviderAuthError => ({
  kind: 'payment_provider_auth',
  message,
  timestamp: new Date(),
});

export const rejected = (
  code: string,
  message: string,
): PaymentProviderRejectedError => ({
  kind: 'payment_provider_rejected',
  code,
  message,
  timestamp: new Date(),
});

export const infrastructure = (
  message: string,
  cause: unknown,
): InfrastructureError => ({
  kind: 'infrastructure',
  message,
  timestamp: new Date(),
  cause,
});

export interface YooKassaRequest {
  method: 'GET' | 'POST' | 'DELETE';
  url: string;
  authorization: string;
  idempotenceKey?: string;
  body?: unknown;
  /** application/x-www-form-urlencoded instead of JSON (the OAuth endpoints). */
  form?: Record<string, string>;
}

/**
 * One call to YooKassa. 401 and 403 become payment_provider_auth, other 4xx
 * become payment_provider_rejected with YooKassa's code, and network errors,
 * timeouts and 5xx are infrastructure (worth retrying).
 */
export async function callYooKassa<T>(
  fetchFn: Fetch,
  request: YooKassaRequest,
): Promise<Result<T, ProviderError>> {
  const headers: Record<string, string> = {
    Authorization: request.authorization,
    Accept: 'application/json',
  };
  if (request.idempotenceKey)
    headers['Idempotence-Key'] = request.idempotenceKey;

  let body: string | undefined;
  if (request.form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(request.form).toString();
  } else if (request.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(request.body);
  }

  let response: Response;
  try {
    response = await fetchFn(request.url, {
      method: request.method,
      headers,
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (cause) {
    return err(infrastructure('YooKassa could not be reached', cause));
  }

  const text = await response.text().catch(() => '');
  const parsed: unknown = text ? safeJson(text) : null;

  if (response.ok) return ok(parsed as T);

  const error = (parsed ?? {}) as Partial<YooKassaError> & {
    error?: string;
    error_description?: string;
  };
  const code = error.code ?? error.error ?? `http_${response.status}`;
  const description =
    error.description ??
    error.error_description ??
    `YooKassa answered ${response.status}`;

  if (response.status === 401 || response.status === 403)
    return err(authError(description));
  if (response.status >= 400 && response.status < 500)
    return err(rejected(code, description));
  return err(
    infrastructure(`YooKassa answered ${response.status}`, {
      status: response.status,
      code,
      description,
    }),
  );
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
