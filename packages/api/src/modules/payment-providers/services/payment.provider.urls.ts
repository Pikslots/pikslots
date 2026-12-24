/** Where YooKassa sends a provider's notifications. */
export function webhookUrl(
  backendPublicUrl: string,
  providerId: string,
): string {
  return new URL(
    `/webhooks/yookassa/${encodeURIComponent(providerId)}`,
    backendPublicUrl,
  ).toString();
}
