import { ApiProperty } from '@nestjs/swagger';
import { GetAvailableDatesForBookingInput } from '@pikslots/shared';
import { IsInt, Min } from 'class-validator';
import { PikSlotsStringValidation } from '../../../shared/decorators/validations';

export class GetAvailableDatesDto implements GetAvailableDatesForBookingInput {
  @ApiProperty({
    description: 'business id',
    example: 'uuid-x123',
  })
  @PikSlotsStringValidation(1, 100)
  businessId: string;

  @ApiProperty({
    description: 'service Id ',
    example: 'uuid-x123',
  })
  @PikSlotsStringValidation(1, 100)
  serviceId: string;

  @ApiProperty({
    description: 'Duration of the appointment in minutes',
    example: 30,
  })
  @IsInt()
  @Min(1)
  durationInMins: number;

  @ApiProperty({
    description: 'Buffer time after the appointment in minutes',
    example: 10,
  })
  @IsInt()
  @Min(0)
  bufferTimeInMins: number;

  @ApiProperty({
    description: 'business time zones',
    example: 'America/newyork',
  })
  @PikSlotsStringValidation(1, 50)
  businessTimezone: string;
}
