// What an uploaded image is for. It becomes a folder in the object key.
export const IMAGE_UPLOAD_PURPOSES = [
  'avatar',
  'profile_image',
  'service_avatar',
  'brand_logo',
  'banner_image',
  'gallery_photo',
  'class_image',
] as const;

export type ImageUploadPurpose = (typeof IMAGE_UPLOAD_PURPOSES)[number];

// The only content types an upload URL is signed for, with the extension the stored object gets.
export const IMAGE_UPLOAD_CONTENT_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
} as const;

export type ImageUploadContentType = keyof typeof IMAGE_UPLOAD_CONTENT_TYPES;

export const IMAGE_UPLOAD_MAX_BYTES = 10 * 1024 * 1024; // 10 MB, the limit the dashboard already shows

// --- Requests ---
export interface GetPresignedUploadUrlInput {
  businessId: string; // the business the image belongs to
  purpose: ImageUploadPurpose;
  contentType: ImageUploadContentType;
  size: number; // bytes. The signed URL only accepts a body of exactly this size.
}

// --- Responses ---
export interface PresignedUrlResponse {
  url: string;
  key: string; // built by the server for this business, purpose and caller. Send it back to the endpoint that stores the image.
}
