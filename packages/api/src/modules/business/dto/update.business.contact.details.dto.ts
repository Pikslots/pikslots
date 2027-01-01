import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsString, ValidateNested } from 'class-validator';
import type { UpdateBusinessContactDetailsInput } from '@pikslots/shared';
import {
  PikSlotsCallingCodeValidation,
  PikSlotsOptionalPhoneNumberValidation,
} from '../../../shared/decorators/validations';

class PhoneEntryDto {
  @ApiProperty({ example: '+92' })
  @PikSlotsCallingCodeValidation()
  countryCode: string;

  @ApiProperty({ example: '3001234567', description: 'Empty for no phone' })
  @IsString()
  @PikSlotsOptionalPhoneNumberValidation()
  number: string;
}

export class UpdateBusinessContactDetailsDto implements UpdateBusinessContactDetailsInput {
  @ApiProperty({ example: 'hello@example.com' })
  @IsString()
  primaryEmail: string;

  @ApiProperty({ type: PhoneEntryDto })
  @ValidateNested()
  @Type(() => PhoneEntryDto)
  primaryPhone: PhoneEntryDto;

  @ApiProperty({ type: [String], example: [] })
  @IsArray()
  @IsString({ each: true })
  additionalEmails: string[];

  @ApiProperty({ type: [PhoneEntryDto], example: [] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PhoneEntryDto)
  additionalPhones: PhoneEntryDto[];
}
