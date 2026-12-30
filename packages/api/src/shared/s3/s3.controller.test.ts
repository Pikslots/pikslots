import { HttpStatus, ValidationPipe } from '@nestjs/common';
import type { Response } from 'express';
import { IMAGE_UPLOAD_MAX_BYTES } from '@pikslots/shared';
import type { PresignedUrlResponse } from '@pikslots/shared';
import type { SecurityContext } from 'src/shared/security/context/security.context';
import type { PikslotsBaseResponse } from 'src/shared/types/base.response';
import { GetPresignedUploadUrlDto } from './dto/get.presigned.upload.url.dto';
import { S3Controller } from './s3.controller';
import type { PikslotS3Service } from './s3.service';

const BUSINESS = '019f3a2c-8b1e-7d4f-9a3b-c5e7f2814d60';
const OTHER_BUSINESS = '019f3a2c-8b1e-7d4f-9a3b-c5e7f2814d61';
const USER = '019f3a2c-9c44-7a10-b6d2-0e5f8a7c1b23';

function body(
  overrides: Partial<GetPresignedUploadUrlDto> = {},
): GetPresignedUploadUrlDto {
  return {
    businessId: BUSINESS,
    purpose: 'avatar',
    contentType: 'image/png',
    size: 2048,
    ...overrides,
  };
}

describe('S3Controller presigned upload', () => {
  let getPresignedUploadUrl: jest.Mock;
  let securityContext: SecurityContext;
  let controller: S3Controller;
  let res: Response;
  let status: jest.Mock;

  beforeEach(() => {
    getPresignedUploadUrl = jest
      .fn()
      .mockResolvedValue('https://storage.example.com/put');
    securityContext = { userId: USER, role: 'Standard', businessId: BUSINESS };
    controller = new S3Controller(
      { getPresignedUploadUrl } as unknown as PikslotS3Service,
      securityContext,
    );
    status = jest.fn();
    res = { status } as unknown as Response;
  });

  it("signs a server-built key under the caller's business, the purpose and the caller's id", async () => {
    const result = (await controller.getPresignedUploadUrl(
      res,
      body(),
    )) as PikslotsBaseResponse<PresignedUrlResponse>;

    const key = result.data.key;
    expect(key).toMatch(
      new RegExp(
        `^businesses/${BUSINESS}/images/avatar/${USER}/[0-9a-f-]{36}\\.png$`,
      ),
    );
    expect(result.data.url).toBe('https://storage.example.com/put');
    expect(getPresignedUploadUrl).toHaveBeenCalledWith({
      key,
      contentType: 'image/png',
      contentLength: 2048,
    });
    expect(status).toHaveBeenCalledWith(HttpStatus.OK);
  });

  it('ignores a file name or path sent by the client', async () => {
    const result = (await controller.getPresignedUploadUrl(res, {
      ...body(),
      filename: '../../a.html',
      path: `businesses/${OTHER_BUSINESS}/avatars`,
    } as GetPresignedUploadUrlDto)) as PikslotsBaseResponse<PresignedUrlResponse>;

    expect(result.data.key).not.toContain('a.html');
    expect(result.data.key).not.toContain(OTHER_BUSINESS);
    expect(result.data.key.startsWith(`businesses/${BUSINESS}/images/`)).toBe(
      true,
    );
  });

  it('refuses another business and signs nothing', async () => {
    const result = await controller.getPresignedUploadUrl(
      res,
      body({ businessId: OTHER_BUSINESS }),
    );

    expect(result.statusCode).toBe(HttpStatus.UNAUTHORIZED);
    expect(status).toHaveBeenCalledWith(HttpStatus.UNAUTHORIZED);
    expect(getPresignedUploadUrl).not.toHaveBeenCalled();
  });

  it('refuses a caller with no business', async () => {
    securityContext.businessId = null;

    const result = await controller.getPresignedUploadUrl(res, body());

    expect(result.statusCode).toBe(HttpStatus.UNAUTHORIZED);
    expect(getPresignedUploadUrl).not.toHaveBeenCalled();
  });

  it('lets the Platform Owner upload for the business they are working on', async () => {
    Object.assign(securityContext, {
      role: 'Platform Owner',
      businessId: BUSINESS,
    });

    const result = (await controller.getPresignedUploadUrl(
      res,
      body({ businessId: OTHER_BUSINESS, purpose: 'brand_logo' }),
    )) as PikslotsBaseResponse<PresignedUrlResponse>;

    expect(
      result.data.key.startsWith(
        `businesses/${OTHER_BUSINESS}/images/brand_logo/${USER}/`,
      ),
    ).toBe(true);
  });
});

describe('GetPresignedUploadUrlDto', () => {
  const pipe = new ValidationPipe(); // the same options the app uses for what is checked here
  const validate = (value: unknown) =>
    pipe.transform(value, { type: 'body', metatype: GetPresignedUploadUrlDto });

  it('accepts a valid request', async () => {
    await expect(validate(body())).resolves.toBeDefined();
  });

  it.each([
    ['an HTML content type', { contentType: 'text/html' }],
    ['an SVG content type', { contentType: 'image/svg+xml' }],
    ['an unknown purpose', { purpose: '../../other' }],
    ['a business id that is not a uuid', { businessId: '../x' }],
    ['a size over the limit', { size: IMAGE_UPLOAD_MAX_BYTES + 1 }],
    ['an empty file', { size: 0 }],
    ['a fractional size', { size: 10.5 }],
  ])('rejects %s', async (_label, overrides) => {
    await expect(validate({ ...body(), ...overrides })).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
  });
});
