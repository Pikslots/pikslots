import { ApiPropertyOptional } from '@nestjs/swagger';
import { ApiProperty } from '@nestjs/swagger';
import type { RegisterPublicBookingRequest } from '@pikslots/shared';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  PikSlotsOptionalPhoneNumberValidation,
  PikSlotsUtcDateTimeValidation,
} from '../../../shared/decorators/validations';
import { Type } from 'class-transformer';

export class PublicBookingContactDto {
  @ApiProperty({ example: 'Jane', description: 'Guest first name' })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(255)
  firstName: string;

  @ApiProperty({ example: 'Doe', description: 'Guest last name' })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(255)
  lastName: string;

  @ApiProperty({ example: 'jane@example.com', nullable: true, required: false })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  @ApiProperty({ example: '+15551234567', nullable: true, required: false })
  @PikSlotsOptionalPhoneNumberValidation()
  phone?: string | null;

  @ApiProperty({ example: '123 Main St', nullable: true, required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string | null;

  @ApiProperty({
    example: { 'Preferred stylist': 'Any', 'I agree to the terms': 'true' },
    description:
      'Answers to enabled custom contact fields, keyed by label. Checkbox and switch answers are "true" or "false"; a select answer must be one of its options.',
    required: false,
  })
  @IsOptional()
  @IsObject()
  customFields?: Record<string, string>;
}

export class RegisterPublicBookingDto implements RegisterPublicBookingRequest {
  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b' })
  @IsUUID('7')
  businessId: string;

  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7c' })
  @IsUUID()
  serviceId: string;

  @ApiProperty({
    example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7d',
    description: 'Assigned team member',
  })
  @IsUUID()
  userId: string;

  @ApiProperty({
    example: '2026-06-16T09:00:00.000Z',
    description:
      'Booking start time as ISO 8601 UTC datetime string. Must be a slot the free slots endpoint offers for this team member and service.',
  })
  @PikSlotsUtcDateTimeValidation()
  bookingStartTime: string;

  @ApiProperty({
    example: '2026-06-16T10:00:00.000Z',
    description:
      "Ignored. The booking ends when the service's duration is over.",
    required: false,
    deprecated: true,
  })
  @IsOptional()
  bookingEndTime?: string;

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
