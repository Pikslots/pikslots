import { err, ok } from '@pikslots/domain';
import type { Result, ValidationError } from '@pikslots/domain';
import { isImageKeyGrantedTo } from './image.upload.key';
import type { ImageUploadGrant } from './image.upload.key';

const IMAGE_KEY_NOT_ALLOWED = (): ValidationError => ({
  kind: 'validation',
  message:
    'The image must be one you uploaded for this record through an upload URL',
  timestamp: new Date(),
});

type KeyFromUrl = (value: string) => string; // PikslotS3Service.extractKeyFromUrl

/**
 * Decides which image key a request may store on a record.
 * A key is accepted when it is the one already stored (the form sent it back
 * unchanged) or one this server issued to the caller for that business and
 * purpose. Anything else could point at a file the caller does not own, which
 * the read side would then sign and a later change would delete.
 */
export function acceptImageKey(
  submitted: string,
  stored: string | null,
  grant: ImageUploadGrant,
  keyFromUrl: KeyFromUrl,
): Result<string, ValidationError> {
  if (submitted === '') return ok('');

  const key = keyFromUrl(submitted);

  if (stored && (key === stored || key === keyFromUrl(stored)))
    return ok(stored);

  if (isImageKeyGrantedTo(key, grant)) return ok(key);

  return err(IMAGE_KEY_NOT_ALLOWED());
}

/** The same rule for a list, such as gallery photos. Empty entries are dropped. */
export function acceptImageKeys(
  submitted: string[],
  stored: string[],
  grant: ImageUploadGrant,
  keyFromUrl: KeyFromUrl,
): Result<string[], ValidationError> {
  const storedByKey = new Map(stored.map((key) => [keyFromUrl(key), key]));
  const accepted: string[] = [];

  for (const value of submitted) {
    if (value === '') continue;

    const key = keyFromUrl(value);
    const unchanged = storedByKey.get(key);

    if (unchanged !== undefined) accepted.push(unchanged);
    else if (isImageKeyGrantedTo(key, grant)) accepted.push(key);
    else return err(IMAGE_KEY_NOT_ALLOWED());
  }

  return ok(accepted);
}
