import { ApiProperty } from '@nestjs/swagger';
import type { EditClassSessionRequest } from '@pikslots/shared';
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
import { MAX_CLASS_SESSION_SEATS } from './register.class.session.dto';

/** Same as register minus businessId and classId: the class can't change. */
export class EditClassSessionDto implements EditClassSessionRequest {
  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7d' })
  @IsUUID()
  userId: string;

  @ApiProperty({ example: '2026-12-16T15:00:00.000Z' })
  @PikSlotsUtcDateTimeValidation()
  startTime: string;

  @ApiProperty({ example: '2026-12-16T16:00:00.000Z' })
  @PikSlotsUtcDateTimeValidation()
  endTime: string;

  @ApiProperty({ example: 1500 })
  @PikSlotsIntValidation(0)
  cost: number;

  @ApiProperty({ example: 60 })
  @PikSlotsIntValidation(1)
  durationInMins: number;

  @ApiProperty({ example: 10 })
  @IsInt()
  @Min(1)
  @Max(MAX_CLASS_SESSION_SEATS)
  seats: number;

  @ApiProperty({ type: [String], example: [] })
  @IsArray()
  @ArrayMaxSize(MAX_CLASS_SESSION_SEATS)
  @IsUUID('all', { each: true })
  customerIds: string[];

  @ApiProperty({
    example: 'Confirmed',
    required: false,
    nullable: true,
    description: 'Omit to keep, null to clear',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  label?: string | null;

  @ApiProperty({ example: 'Bring a mat', required: false, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiProperty({
    example: 'https://meet.example.com/yoga',
    required: false,
    nullable: true,
  })
  @IsOptional()
  @IsUrl()
  @MaxLength(2000)
  videoLink?: string | null;
}
