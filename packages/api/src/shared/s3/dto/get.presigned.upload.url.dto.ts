import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsUUID, Max, Min } from 'class-validator';
import {
  IMAGE_UPLOAD_CONTENT_TYPES,
  IMAGE_UPLOAD_MAX_BYTES,
  IMAGE_UPLOAD_PURPOSES,
} from '@pikslots/shared';
import type {
  GetPresignedUploadUrlInput,
  ImageUploadContentType,
  ImageUploadPurpose,
} from '@pikslots/shared';

const CONTENT_TYPES = Object.keys(IMAGE_UPLOAD_CONTENT_TYPES);

export class GetPresignedUploadUrlDto implements GetPresignedUploadUrlInput {
  @ApiProperty({
    example: '019f3a2c-8b1e-7d4f-9a3b-c5e7f2814d60',
    description:
      "The business the image belongs to. It must be the caller's own business, unless the caller is the Platform Owner.",
  })
  @IsUUID()
  businessId: string;

  @ApiProperty({
    enum: IMAGE_UPLOAD_PURPOSES,
    example: 'avatar',
    description: 'What the image is for. It decides the folder of the key.',
  })
  @IsIn([...IMAGE_UPLOAD_PURPOSES])
  purpose: ImageUploadPurpose;

  @ApiProperty({
    enum: CONTENT_TYPES,
    example: 'image/png',
    description: 'MIME type of the image. The upload must send the same one.',
  })
  @IsIn(CONTENT_TYPES)
  contentType: ImageUploadContentType;

  @ApiProperty({
    example: 204800,
    maximum: IMAGE_UPLOAD_MAX_BYTES,
    description:
      'Size of the file in bytes. The upload must be exactly this size.',
  })
  @IsInt()
  @Min(1)
  @Max(IMAGE_UPLOAD_MAX_BYTES)
  size: number;
}
