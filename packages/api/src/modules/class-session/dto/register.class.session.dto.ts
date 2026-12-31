import { ApiProperty } from '@nestjs/swagger';
import type { RegisterClassSessionRequest } from '@pikslots/shared';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  PikSlotsIntValidation,
  PikSlotsUtcDateTimeValidation,
} from '../../../shared/decorators/validations';

export const MAX_CLASS_SESSION_SEATS = 1000;

export class RegisterClassSessionDto implements RegisterClassSessionRequest {
  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b' })
  @IsUUID('7')
  businessId: string;

  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7c' })
  @IsUUID()
  classId: string;

  @ApiProperty({
    example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7d',
    description: 'Team member running the session',
  })
  @IsUUID()
  userId: string;

  @ApiProperty({
    example: '2026-12-16T15:00:00.000Z',
    description: 'Start time as ISO 8601 UTC datetime string',
  })
  @PikSlotsUtcDateTimeValidation()
  startTime: string;

  @ApiProperty({
    example: '2026-12-16T16:00:00.000Z',
    description: 'End time as ISO 8601 UTC datetime string',
  })
  @PikSlotsUtcDateTimeValidation()
  endTime: string;

  @ApiProperty({
    example: 1500,
    description: 'Cost for this session in smallest currency unit',
  })
  @PikSlotsIntValidation(0)
  cost: number;

  @ApiProperty({ example: 60, description: 'Duration for this session' })
  @PikSlotsIntValidation(1)
  durationInMins: number;

  @ApiProperty({ example: 10, description: 'Seats for this session' })
  @IsInt()
  @Min(1)
  @Max(MAX_CLASS_SESSION_SEATS)
  seats: number;

  @ApiProperty({
    type: [String],
    example: ['01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7e'],
    description: 'Guests (customer ids). May be empty; must not exceed seats.',
  })
  @IsArray()
  @ArrayMaxSize(MAX_CLASS_SESSION_SEATS)
  @IsUUID('all', { each: true })
  customerIds: string[];

  @ApiProperty({ example: 'Confirmed', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  label?: string;

  @ApiProperty({ example: 'Bring a mat', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiProperty({ example: 'https://meet.example.com/yoga', required: false })
  @IsOptional()
  @IsUrl()
  @MaxLength(2000)
  videoLink?: string;
}
