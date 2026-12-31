import { ApiProperty } from '@nestjs/swagger';
import { RegisterClassInput } from '@pikslots/shared';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PikSlotsIntValidation } from '../../../shared/decorators/validations';

export class RegisterClassDto implements RegisterClassInput {
  @ApiProperty({
    example: 'Yoga Basics',
    description: 'Class title, unique per business',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  title: string;

  @ApiProperty({
    example: 'A beginner-friendly yoga class',
    required: false,
    description: 'Optional. Saved as an empty string when left out.',
  })
  @IsString()
  @IsOptional()
  description: string;

  @ApiProperty({
    type: [String],
    example: [],
    description:
      'Up to 5 image keys, each one returned by the upload URL endpoint with purpose class_image',
  })
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  imagesUrls: string[];

  @ApiProperty({ example: 60, description: 'Class duration in minutes' })
  @PikSlotsIntValidation(1)
  durationInMins: number;

  @ApiProperty({ example: 10, description: 'Number of seats available' })
  @PikSlotsIntValidation(1)
  seats: number;

  @ApiProperty({
    example: 1500,
    description: 'Cost in smallest currency unit (e.g. cents)',
  })
  @PikSlotsIntValidation(0)
  cost: number;

  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b' })
  @IsUUID('7')
  businessId: string;

  @ApiProperty({ example: false })
  @IsBoolean()
  isHiddenFromBookingPage: boolean;

  @ApiProperty({
    example: '#0d9488',
    description: 'Calendar colour (hex). Defaults to #0d9488 on create.',
    required: false,
  })
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/, {
    message: 'colorCode must be a hex colour, e.g. #0d9488',
  })
  colorCode?: string;

  @ApiProperty({
    type: [String],
    example: [],
    description: 'Class group IDs to associate this class with on creation',
  })
  @IsArray()
  @IsUUID('7', { each: true })
  associatedClassGroupIds: string[];
}
