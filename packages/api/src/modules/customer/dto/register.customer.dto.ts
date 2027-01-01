import { ApiProperty } from '@nestjs/swagger';
import { SocialPlatforms } from '@pikslots/domain';
import { RegisterCustomerInput } from '@pikslots/shared';
import {
  IsString,
  IsUUID,
  IsOptional,
  IsEmail,
  MaxLength,
  MinLength,
  IsObject,
} from 'class-validator';
import {
  PikSlotsNameValidation,
  PikSlotsOptionalPhoneNumberValidation,
} from '../../../shared/decorators/validations';

export class RegisterCustomerDto implements RegisterCustomerInput {
  @ApiProperty({ example: 'John', description: 'Customer first name' })
  @PikSlotsNameValidation(255, 'firstName')
  firstName: string;

  @ApiProperty({ example: 'Doe', description: 'Customer last name' })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  lastName: string;

  @ApiProperty({
    example: 'https://cdn.example.com/avatar.jpg',
    description: 'Profile image URL',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  profileImageUrl: string | null;

  @ApiProperty({ example: 'john@example.com', nullable: true })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email: string | null;

  @ApiProperty({ example: 'john.work@example.com', nullable: true })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  additionalEmail: string | null;

  @ApiProperty({ example: '+15551234567', nullable: true })
  @PikSlotsOptionalPhoneNumberValidation()
  primaryPhone: string | null;

  @ApiProperty({ example: '+15557654321', nullable: true })
  @PikSlotsOptionalPhoneNumberValidation()
  additionalPhone: string | null;

  @ApiProperty({ example: 'Acme Corp', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  company: string | null;

  @ApiProperty({ example: 'United States', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  country: string | null;

  @ApiProperty({ example: '123 Main St', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address: string | null;

  @ApiProperty({ example: 'New York', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city: string | null;

  @ApiProperty({ example: 'NY', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  state: string | null;

  @ApiProperty({ example: '10001', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  zipCode: string | null;

  @ApiProperty({ example: 'Prefers morning appointments', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes: string | null;

  @ApiProperty({
    example: { Instagram: 'https://instagram.com/johndoe' },
    description: 'Social media links keyed by platform',
  })
  @IsObject()
  customerSocialLinks: Record<SocialPlatforms, string>;

  @ApiProperty({
    example: { 'Preferred stylist': 'Bob' },
    description: 'Public-booking custom-field answers keyed by field label',
    nullable: true,
    required: false,
  })
  @IsOptional()
  @IsObject()
  additionalFields?: Record<string, string> | null;

  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b' })
  @IsUUID('7')
  businessId: string;
}
