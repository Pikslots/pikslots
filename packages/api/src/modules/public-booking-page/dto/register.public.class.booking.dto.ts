import { ApiPropertyOptional } from '@nestjs/swagger';
import { ApiProperty } from '@nestjs/swagger';
import type { RegisterPublicClassBookingRequest } from '@pikslots/shared';
import { IsBoolean, IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PublicBookingContactDto } from './register.public.booking.dto';

export class RegisterPublicClassBookingDto implements RegisterPublicClassBookingRequest {
  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b' })
  @IsUUID('7')
  businessId: string;

  @ApiProperty({
    example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7c',
    description: 'The class session to book a seat in',
  })
  @IsUUID()
  classSessionId: string;

  @ApiProperty({ type: PublicBookingContactDto })
  @ValidateNested()
  @Type(() => PublicBookingContactDto)
  contact: PublicBookingContactDto;

  @ApiProperty({
    required: false,
    example: true,
    description:
      'Must be true when the business requires terms and conditions acceptance.',
  })
  @IsOptional()
  @IsBoolean()
  termsAccepted?: boolean;

  @ApiPropertyOptional({
    description:
      'When the business makes online payment optional: pay now (true) or later. Ignored when payment is required or off.',
  })
  @IsOptional()
  @IsBoolean()
  payNow?: boolean;
}
