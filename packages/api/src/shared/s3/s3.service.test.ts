import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import {
  CreateBucketCommand,
  PutBucketCorsCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { Env } from '../config/env';
import { PikslotS3ServiceImplementation } from './s3.service';

const config = {
  get: (key: keyof Env) =>
    ({
      S3_ENABLED: true,
      S3_HOST: 'https://storage.example.com',
      S3_REGION: 'us-east-1',
      S3_ACCESS_KEY: 'key',
      S3_SECRET_KEY: 'secret',
      S3_BUCKET_NAME: 'pikslots',
      S3_FORCED_PATH_STYLE: true,
    })[key as string],
} as unknown as ConfigService<Env, true>;

function unreachable(): Error {
  return new Error('getaddrinfo ENOTFOUND storage.example.com');
}

describe('PikslotS3ServiceImplementation bucket setup', () => {
  let send: jest.SpyInstance;
  let service: PikslotS3ServiceImplementation;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    send = jest.spyOn(S3Client.prototype, 'send');
    service = new PikslotS3ServiceImplementation(config);
  });

  afterEach(() => {
    service.onModuleDestroy();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('creates the bucket and its CORS rule when storage is reachable', async () => {
    send.mockResolvedValue({});

    await service.onModuleInit();

    expect(send).toHaveBeenNthCalledWith(1, expect.any(CreateBucketCommand));
    expect(send).toHaveBeenNthCalledWith(2, expect.any(PutBucketCorsCommand));
    expect(jest.getTimerCount()).toBe(0);
  });

  it('keeps trying in the background while storage is unreachable, waiting longer each time', async () => {
    send
      .mockRejectedValueOnce(unreachable())
      .mockRejectedValueOnce(unreachable())
      .mockResolvedValue({});

    await service.onModuleInit(); // the first try fails, but startup isn't held up
    expect(send).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(4_999);
    expect(send).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1); // 5s after the first failure
    expect(send).toHaveBeenCalledTimes(2);

    await jest.advanceTimersByTimeAsync(10_000); // then 10s
    expect(send).toHaveBeenCalledTimes(4); // the bucket, then its CORS rule
    expect(jest.getTimerCount()).toBe(0);
  });

  it('waits at most a minute between tries', async () => {
    send.mockRejectedValue(unreachable());

    await service.onModuleInit();
    await jest.advanceTimersByTimeAsync(5_000 + 10_000 + 20_000 + 40_000); // four retries
    expect(send).toHaveBeenCalledTimes(5);

    await jest.advanceTimersByTimeAsync(60_000); // 80s would be next without the cap
    expect(send).toHaveBeenCalledTimes(6);
  });

  it('treats an existing bucket as connected and stops trying', async () => {
    send.mockRejectedValue(
      Object.assign(new Error('exists'), { name: 'BucketAlreadyOwnedByYou' }),
    );

    await service.onModuleInit();

    expect(send).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("names the HTTP status when storage answers with something that isn't S3", async () => {
    const errorLog = jest.spyOn(Logger.prototype, 'error');
    send.mockRejectedValue(
      Object.assign(new Error('XML parse error: unexpected content.'), {
        $metadata: { httpStatusCode: 502 },
      }),
    );

    await service.onModuleInit();

    expect(errorLog).toHaveBeenCalledWith(
      expect.stringContaining(
        'S3 connection failed: HTTP 502, XML parse error',
      ),
    );
  });

  it('stops trying when the app shuts down', async () => {
    send.mockRejectedValue(unreachable());

    await service.onModuleInit();
    service.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(120_000);

    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('PikslotS3ServiceImplementation upload URL', () => {
  const service = new PikslotS3ServiceImplementation(config);

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never);
    await service.onModuleInit();
    jest.restoreAllMocks(); // signing itself needs no network
  });

  afterAll(() => service.onModuleDestroy());

  it('signs the content type and the exact size, for the given key, for 15 minutes', async () => {
    const url = new URL(
      await service.getPresignedUploadUrl({
        key: 'businesses/b/images/avatar/u/file.png',
        contentType: 'image/png',
        contentLength: 2048,
      }),
    );

    expect(url.pathname).toBe(
      '/pikslots/businesses/b/images/avatar/u/file.png',
    );
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe(
      'content-length;content-type;host',
    );
    expect(url.searchParams.get('X-Amz-Expires')).toBe('900');
  });

  it('still signs the content type when no size is given', async () => {
    const url = new URL(
      await service.getPresignedUploadUrl({
        key: 'businesses/b/customer-imports/file.csv',
        contentType: 'text/csv',
      }),
    );

    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe(
      'content-type;host',
    );
  });
});
