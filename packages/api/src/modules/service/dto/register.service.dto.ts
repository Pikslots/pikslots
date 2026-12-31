import { ApiProperty } from '@nestjs/swagger';
import { RegisterServiceInput } from '@pikslots/shared';
import {
  ArrayNotEmpty,
  IsArray,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  IsBoolean,
  IsOptional,
} from 'class-validator';
import {
  PikSlotsIntValidation,
  PikSlotsOptionalStringValidation,
  PikSlotsStringValidation,
} from '../../../shared/decorators/validations';

export class RegisterServiceDto implements RegisterServiceInput {
  @ApiProperty({
    example: 'Haircut',
    description: 'Service title, unique per business',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  title: string;

  @ApiProperty({
    example: 'A professional haircut service',
    required: false,
    description: 'Optional. Saved as an empty string when left out.',
  })
  @IsString()
  @IsOptional()
  description: string;

  @ApiProperty({
    type: String,
  })
  @PikSlotsOptionalStringValidation(500)
  serviceAvatar: string;

  @ApiProperty({ example: 30, description: 'Service duration in minutes' })
  @PikSlotsIntValidation(1)
  durationInMins: number;

  @ApiProperty({
    example: 10,
    description: 'Buffer time between bookings in minutes',
  })
  @PikSlotsIntValidation(0)
  bufferTimeInMins: number;

  @ApiProperty({
    example: 2500,
    description: 'Cost in smallest currency unit (e.g. cents)',
  })
  @PikSlotsIntValidation(0)
  cost: number;

  @ApiProperty({
    type: [String],
    example: ['019f3a2c-8b1e-7d4f-9a3b-c5e7f2814d60'],
    description:
      'User IDs of team members who will provide this service. At least one is required.',
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('all', { each: true })
  associatedUsers: string[];

  @ApiProperty({
    type: [String],
    example: ['019f3a2d-4c7f-7b8e-a2d5-e9f1c3057b84'],
    description: 'Service group IDs to assign this service to',
  })
  @IsArray()
  @IsUUID('all', { each: true })
  associatedServiceGroups: string[];

  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b' })
  @IsUUID('7')
  businessId: string;

  @ApiProperty({ example: false })
  @IsBoolean()
  isHiddenFromBookingPage: boolean;

  @ApiProperty({ example: '#F54927' })
  @PikSlotsStringValidation(1, 10)
  colorCode: string;
}
