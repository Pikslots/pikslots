import { buildImageUploadKey, isImageKeyGrantedTo } from './image.upload.key';
import type { ImageUploadGrant } from './image.upload.key';

const grant: ImageUploadGrant = {
  businessId: '019f3a2c-8b1e-7d4f-9a3b-c5e7f2814d60',
  purpose: 'avatar',
  uploaderId: '019f3a2c-9c44-7a10-b6d2-0e5f8a7c1b23',
};

const FOLDER = `businesses/${grant.businessId}/images/avatar/${grant.uploaderId}/`;
const NAME = '7c1d1b0e-3f0a-4d59-9d1c-2f4a1f7f6a10';

describe('buildImageUploadKey', () => {
  it('puts the key under the business, the purpose and the uploader, with a generated name', () => {
    const key = buildImageUploadKey(grant, 'image/png');

    expect(key).toMatch(
      new RegExp(`^${FOLDER}[0-9a-f-]{36}\\.png$`), // nothing after the folder but a uuid and the extension
    );
  });

  it('takes the extension from the content type', () => {
    expect(buildImageUploadKey(grant, 'image/jpeg')).toMatch(/\.jpg$/);
    expect(buildImageUploadKey(grant, 'image/webp')).toMatch(/\.webp$/);
  });

  it('never gives the same key twice', () => {
    expect(buildImageUploadKey(grant, 'image/png')).not.toBe(
      buildImageUploadKey(grant, 'image/png'),
    );
  });

  it('builds a key that the same grant accepts', () => {
    expect(
      isImageKeyGrantedTo(buildImageUploadKey(grant, 'image/png'), grant),
    ).toBe(true);
  });
});

describe('isImageKeyGrantedTo', () => {
  it.each([
    ['another business', { ...grant, businessId: 'another-business' }],
    ['another purpose', { ...grant, purpose: 'brand_logo' as const }],
    ['another uploader', { ...grant, uploaderId: 'another-user' }],
  ])('refuses a key built for %s', (_label, other) => {
    expect(
      isImageKeyGrantedTo(buildImageUploadKey(other, 'image/png'), grant),
    ).toBe(false);
  });

  it.each([
    ['an arbitrary key', 'businesses/x/evil.png'],
    ['a legacy client-built key', 'acme/user/123/avatar/me.png'],
    ['the folder alone', FOLDER],
    ['a name that is not generated', `${FOLDER}me.png`],
    ['a path that climbs out of the folder', `${FOLDER}../${NAME}.png`],
    ['a deeper path', `${FOLDER}nested/${NAME}.png`],
    ['a type outside the allowed list', `${FOLDER}${NAME}.html`],
    ['a trailing suffix', `${FOLDER}${NAME}.png.html`],
    ['a query string', `${FOLDER}${NAME}.png?x=1`],
    ['a leading slash', `/${FOLDER}${NAME}.png`],
    [
      'an import file of the same business',
      `businesses/${grant.businessId}/customer-imports/${NAME}.csv`,
    ],
    ['an empty key', ''],
  ])('refuses %s', (_label, key) => {
    expect(isImageKeyGrantedTo(key, grant)).toBe(false);
  });

  it('accepts a well-formed key in the granted folder', () => {
    expect(isImageKeyGrantedTo(`${FOLDER}${NAME}.png`, grant)).toBe(true);
  });
});
