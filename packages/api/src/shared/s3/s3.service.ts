import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from '../config/env';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NotFound,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const UPLOAD_URL_TTL_SECONDS = 15 * 60; // long enough for a slow upload, short enough that a leaked URL is soon useless

export const IPikslotS3Service = Symbol('IPikslotS3Service');

export interface PikslotS3Service {
  getPresignedUploadUrl(params: {
    key: string; // the full object key, always built by the server
    contentType: string;
    contentLength?: number; // when set, the URL only accepts a body of exactly this many bytes
  }): Promise<string>;
  getPresignedDownloadUrl(key: string): Promise<string>;
  deleteFile(key: string): Promise<void>;
  /** Size in bytes of the object, or null when there is no object at the key. */
  getObjectSize(key: string): Promise<number | null>;
  /** The object's body decoded as UTF-8. Invalid UTF-8 throws. */
  getObjectText(key: string): Promise<string>;
  extractKeyFromUrl(value: string): string;
}

@Injectable()
export class PikslotS3ServiceImplementation
  implements PikslotS3Service, OnModuleInit, OnModuleDestroy
{
  private s3: S3Client;
  private setupRetry?: NodeJS.Timeout; // the next bucket setup attempt, while storage can't be reached
  private readonly logger: Logger = new Logger(
    PikslotS3ServiceImplementation.name,
  );

  constructor(private readonly configService: ConfigService<Env, true>) {}

  async getPresignedUploadUrl({
    key,
    contentType,
    contentLength,
  }: {
    key: string;
    contentType: string;
    contentLength?: number;
  }): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.configService.get('S3_BUCKET_NAME', { infer: true }),
      Key: key,
      ContentType: contentType,
      ...(contentLength === undefined ? {} : { ContentLength: contentLength }),
    });

    // Both headers are part of the signature, so storage refuses an upload
    // with another content type or another size than the one signed for.
    return getSignedUrl(this.s3, command, {
      expiresIn: UPLOAD_URL_TTL_SECONDS,
      signableHeaders: new Set(['content-type', 'content-length']),
    });
  }

  async getPresignedDownloadUrl(key: string): Promise<string> {
    if (!key) return '';

    const command = new GetObjectCommand({
      Bucket: this.configService.get('S3_BUCKET_NAME', { infer: true }),
      Key: key,
    });

    return getSignedUrl(this.s3, command, { expiresIn: 3600 });
  }

  extractKeyFromUrl(value: string): string {
    if (!/^https?:\/\//i.test(value)) return value;

    const bucket = this.configService.get('S3_BUCKET_NAME', { infer: true });
    const forcePathStyle = this.configService.get('S3_FORCED_PATH_STYLE', {
      infer: true,
    });
    const path = decodeURIComponent(new URL(value).pathname);

    if (forcePathStyle && path.startsWith(`/${bucket}/`)) {
      return path.slice(`/${bucket}/`.length);
    }

    return path.replace(/^\//, '');
  }

  async getObjectSize(key: string): Promise<number | null> {
    try {
      const head = await this.s3.send(
        new HeadObjectCommand({
          Bucket: this.configService.get('S3_BUCKET_NAME', { infer: true }),
          Key: key,
        }),
      );
      return head.ContentLength ?? 0;
    } catch (error) {
      if (
        error instanceof NotFound ||
        (error as { name?: string })?.name === 'NotFound'
      )
        return null;
      throw error;
    }
  }

  async getObjectText(key: string): Promise<string> {
    const object = await this.s3.send(
      new GetObjectCommand({
        Bucket: this.configService.get('S3_BUCKET_NAME', { infer: true }),
        Key: key,
      }),
    );
    if (!object.Body) return '';
    const bytes = await object.Body.transformToByteArray();
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  async deleteFile(key: string): Promise<void> {
    await this.s3.send(
      new DeleteObjectCommand({
        Bucket: this.configService.get('S3_BUCKET_NAME', { infer: true }),
        Key: key,
      }),
    );
  }

  onModuleDestroy(): void {
    clearTimeout(this.setupRetry);
  }

  async onModuleInit(): Promise<void> {
    if (!this.configService.get<boolean>('S3_ENABLED')) return;

    this.s3 = new S3Client({
      endpoint: this.configService.get('S3_HOST', { infer: true }),
      region: this.configService.get('S3_REGION', { infer: true }), // RustFS ignores this, but required by AWS SDK
      credentials: {
        accessKeyId: this.configService.get('S3_ACCESS_KEY', { infer: true }),
        secretAccessKey: this.configService.get('S3_SECRET_KEY', {
          infer: true,
        }),
      },
      forcePathStyle: this.configService.get('S3_FORCED_PATH_STYLE', {
        infer: true,
      }), // Required for S3-compatible storage like RustFS
    });

    await this.setUpBucket(0);
  }

  /**
   * Creates the bucket and its CORS rule. Storage that can't be reached yet (still starting,
   * or its DNS record not there yet) doesn't stop the API: it tries again in the background,
   * waiting longer each time, up to a minute between tries.
   */
  private async setUpBucket(attempt: number): Promise<void> {
    try {
      await this.s3.send(
        new CreateBucketCommand({
          Bucket: this.configService.get('S3_BUCKET_NAME', { infer: true }),
        }),
      );

      await this.s3.send(
        new PutBucketCorsCommand({
          Bucket: this.configService.get('S3_BUCKET_NAME', { infer: true }),
          CORSConfiguration: {
            CORSRules: [
              {
                AllowedOrigins: ['*'],
                AllowedHeaders: ['*'],
                AllowedMethods: ['GET', 'PUT', 'DELETE', 'HEAD'],
              },
            ],
          },
        }),
      );

      this.logger.log('S3 connected successfully');
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === 'BucketAlreadyExists' ||
          error.name === 'BucketAlreadyOwnedByYou')
      ) {
        this.logger.log('S3 connected successfully');
        return;
      }
      const status = (error as { $metadata?: { httpStatusCode?: number } })
        ?.$metadata?.httpStatusCode; // a proxy's error page (502 while storage is down) only parses as "XML parse error"
      const reason = error instanceof Error ? error.message : String(error);
      const message = status ? `HTTP ${status}, ${reason}` : reason;
      const delayMs = Math.min(5_000 * 2 ** attempt, 60_000);
      this.logger.error(
        `S3 connection failed: ${message}. Uploads fail until it connects; trying again in ${delayMs / 1000}s`,
      );
      this.setupRetry = setTimeout(() => {
        void this.setUpBucket(attempt + 1);
      }, delayMs);
      this.setupRetry.unref();
    }
  }
}
