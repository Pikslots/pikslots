import { ApiProperty } from '@nestjs/swagger';
import type { ConnectYooKassaApiKeyInput } from '@pikslots/shared';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class ConnectYooKassaApiKeyDto implements ConnectYooKassaApiKeyInput {
  @ApiProperty({ example: '123456', description: 'The YooKassa shopId' })
  @IsString()
  @Matches(/^\d{1,20}$/, {
    message: 'shopId is a number from your YooKassa shop',
  })
  shopId: string;

  @ApiProperty({
    example: 'test_Fh8hUAVVBGUGbjmlzba6TB0iyUbos_lueTHE-axOwM0',
    description: 'Never returned by the API',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  secretKey: string;
}

export class OAuthCallbackDto {
  @IsOptional()
  @IsString()
  @MaxLength(512)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  error?: string;
}
