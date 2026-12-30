import { randomUUID } from 'node:crypto';
import { IMAGE_UPLOAD_CONTENT_TYPES } from '@pikslots/shared';
import type {
  ImageUploadContentType,
  ImageUploadPurpose,
} from '@pikslots/shared';

const EXTENSIONS = Object.values(IMAGE_UPLOAD_CONTENT_TYPES).join('|');
const FILE_NAME = new RegExp(
  `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(?:${EXTENSIONS})$`,
);

/** Who asked for an upload URL, for which business, and what the image is for. */
export interface ImageUploadGrant {
  businessId: string;
  purpose: ImageUploadPurpose;
  uploaderId: string;
}

const folderOf = (grant: ImageUploadGrant): string =>
  `businesses/${grant.businessId}/images/${grant.purpose}/${grant.uploaderId}/`;

/** `businesses/<businessId>/images/<purpose>/<uploaderId>/<random>.<ext>`. Nothing in it is free text from the client. */
export function buildImageUploadKey(
  grant: ImageUploadGrant,
  contentType: ImageUploadContentType,
): string {
  const extension = IMAGE_UPLOAD_CONTENT_TYPES[contentType];
  return `${folderOf(grant)}${randomUUID()}.${extension}`;
}

/** True only for a key this server built for exactly that business, purpose and uploader. */
export function isImageKeyGrantedTo(
  key: string,
  grant: ImageUploadGrant,
): boolean {
  const folder = folderOf(grant);

  // The rest must be a bare generated file name, so nothing like `../` can follow the folder.
  return key.startsWith(folder) && FILE_NAME.test(key.slice(folder.length));
}
