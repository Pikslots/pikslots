import { ApiProperty } from '@nestjs/swagger';
import {
  BOOKING_STATUSES,
  type BookingStatus,
  type EditBookingRequest,
} from '@pikslots/shared';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { PikSlotsUtcDateTimeValidation } from '../../../shared/decorators/validations';

export class EditBookingDto implements EditBookingRequest {
  @ApiProperty({
    example: '2025-06-16T09:00:00.000Z',
    description: 'Booking start time as ISO 8601 UTC datetime string',
  })
  @PikSlotsUtcDateTimeValidation()
  bookingStartTime: string;

  @ApiProperty({
    example: '2025-06-16T10:00:00.000Z',
    description: 'Booking end time as ISO 8601 UTC datetime string',
  })
  @PikSlotsUtcDateTimeValidation()
  bookingEndTime: string;

  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7c' })
  @IsUUID()
  serviceId: string;

  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7e' })
  @IsUUID()
  customerId: string;

  @ApiProperty({
    example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7d',
    description: 'User this booking is assigned to',
  })
  @IsUUID()
  userId: string;

  @ApiProperty({
    example: 'confirmed',
    enum: BOOKING_STATUSES,
    description:
      "Where the booking stands. Left out, the status is kept. `cancelled` and `no_show` free the booking's time; `cancelled` also emails the customer that the booking is cancelled, and `confirmed` on a `pending` or `cancelled` booking emails them a confirmation, unless `notifyCustomer` is false. `completed` and `no_show` are refused with 422 before the booking has started.",
    required: false,
  })
  @IsOptional()
  @IsIn(BOOKING_STATUSES)
  status?: BookingStatus;

  @ApiProperty({
    example: 'Preferred morning slot',
    description: 'Optional notes for the booking',
    required: false,
  })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({
    example: false,
    description:
      'Email the customer about the changes. Defaults to true. The dashboard asks the user when the booking has already started.',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  notifyCustomer?: boolean;

  @ApiProperty({
    example: false,
    description:
      "Book the time even when it is outside the team member's working hours, or during their break or time off. Without it such a time is refused with 409 and `kind: 'team_member_unavailable'`; the dashboard then asks the user and sends the request again with `true`.",
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  ignoreAvailability?: boolean;

  @ApiProperty({
    example: 2500,
    description:
      "Price for this booking in the smallest currency unit (e.g. cents). Left out, the booking's current price is kept, or the new service's price when the service changes.",
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cost?: number;

  @ApiProperty({
    example: 45,
    description:
      "Duration for this booking in minutes. Left out, the booking's current duration is kept, or the new service's duration when the service changes.",
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  durationInMins?: number;
}
