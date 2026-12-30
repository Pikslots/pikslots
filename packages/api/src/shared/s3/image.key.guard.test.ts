import { acceptImageKey, acceptImageKeys } from './image.key.guard';
import { buildImageUploadKey } from './image.upload.key';
import type { ImageUploadGrant } from './image.upload.key';

const grant: ImageUploadGrant = {
  businessId: 'business-1',
  purpose: 'gallery_photo',
  uploaderId: 'user-1',
};

// Stands in for PikslotS3Service.extractKeyFromUrl with path-style URLs.
const keyFromUrl = (value: string): string =>
  /^https?:\/\//.test(value)
    ? decodeURIComponent(new URL(value).pathname).replace(/^\/bucket\//, '')
    : value;

const signedUrlOf = (key: string): string =>
  `https://storage.example.com/bucket/${key}?X-Amz-Signature=abc`;

const issued = (): string => buildImageUploadKey(grant, 'image/png');

describe('acceptImageKey', () => {
  it('accepts a key issued to the caller for this business and purpose', () => {
    const key = issued();

    expect(acceptImageKey(key, null, grant, keyFromUrl)).toEqual({
      ok: true,
      value: key,
    });
  });

  it('accepts the signed URL of an issued key and stores the bare key', () => {
    const key = issued();

    expect(acceptImageKey(signedUrlOf(key), null, grant, keyFromUrl)).toEqual({
      ok: true,
      value: key,
    });
  });

  it('accepts the stored key sent back unchanged, even in the old client-built format', () => {
    const stored = 'acme/customer/123/profile_image/me.png';

    expect(acceptImageKey(stored, stored, grant, keyFromUrl)).toEqual({
      ok: true,
      value: stored,
    });
    expect(
      acceptImageKey(signedUrlOf(stored), stored, grant, keyFromUrl),
    ).toEqual({ ok: true, value: stored });
  });

  it('passes an empty value through', () => {
    expect(acceptImageKey('', 'stored.png', grant, keyFromUrl)).toEqual({
      ok: true,
      value: '',
    });
  });

  it.each([
    ['an arbitrary key', 'businesses/x/evil.png'],
    [
      'a key of another business',
      buildImageUploadKey({ ...grant, businessId: 'business-2' }, 'image/png'),
    ],
    [
      'a key issued to someone else',
      buildImageUploadKey({ ...grant, uploaderId: 'user-2' }, 'image/png'),
    ],
    [
      'a key issued for another purpose',
      buildImageUploadKey({ ...grant, purpose: 'avatar' }, 'image/png'),
    ],
    ['an outside URL', 'https://evil.example.com/a.png'],
  ])('refuses %s', (_label, submitted) => {
    const result = acceptImageKey(submitted, 'stored.png', grant, keyFromUrl);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('validation');
  });
});

describe('acceptImageKeys', () => {
  it('keeps stored entries, adds issued ones and drops empty ones, in order', () => {
    const stored = ['acme/gallery/old-1.png', 'acme/gallery/old-2.png'];
    const added = issued();

    expect(
      acceptImageKeys(
        [signedUrlOf(stored[1]), '', added, stored[0]],
        stored,
        grant,
        keyFromUrl,
      ),
    ).toEqual({ ok: true, value: [stored[1], added, stored[0]] });
  });

  it('refuses the whole list when one entry is not allowed', () => {
    const result = acceptImageKeys(
      [issued(), 'businesses/x/evil.png'],
      [],
      grant,
      keyFromUrl,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('validation');
  });

  it('accepts an empty list', () => {
    expect(acceptImageKeys([], ['old.png'], grant, keyFromUrl)).toEqual({
      ok: true,
      value: [],
    });
  });
});
