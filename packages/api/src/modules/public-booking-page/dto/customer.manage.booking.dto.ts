import { ApiProperty } from '@nestjs/swagger';
import type {
  CustomerCancelBookingInput,
  CustomerManageBookingAction,
  CustomerRequestBookingCodeInput,
  CustomerRescheduleBookingInput,
} from '@pikslots/shared';
import { IsIn, IsISO8601, IsString, Length } from 'class-validator';

const ACTIONS: CustomerManageBookingAction[] = ['reschedule', 'cancel'];

export class CustomerRequestBookingCodeDto implements CustomerRequestBookingCodeInput {
  @ApiProperty({ enum: ACTIONS, example: 'cancel' })
  @IsIn(ACTIONS)
  action: CustomerManageBookingAction;
}

export class CustomerCancelBookingDto implements CustomerCancelBookingInput {
  @ApiProperty({
    example: '482913',
    description: 'The code emailed to the customer',
  })
  @IsString()
  @Length(1, 12)
  code: string;
}

export class CustomerRescheduleBookingDto implements CustomerRescheduleBookingInput {
  @ApiProperty({
    example: '482913',
    description: 'The code emailed to the customer',
  })
  @IsString()
  @Length(1, 12)
  code: string;

  @ApiProperty({
    example: '2026-12-29T10:00:00.000Z',
    description: 'New start, ISO 8601 UTC. The end follows from the duration.',
  })
  @IsISO8601({ strict: true })
  bookingStartTime: string;
}
