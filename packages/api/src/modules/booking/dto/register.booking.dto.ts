import { ApiProperty } from '@nestjs/swagger';
import {
  BOOKING_STATUSES,
  type BookingStatus,
  type RegisterBookingRequest,
} from '@pikslots/shared';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import {
  PikSlotsIntValidation,
  PikSlotsUtcDateTimeValidation,
} from '../../../shared/decorators/validations';

export class RegisterBookingDto implements RegisterBookingRequest {
  @ApiProperty({
    example: '2025-06-16T09:00:00.000Z',
    description: 'Booking start time as ISO 8601 UTC datetime string',
  })
  @PikSlotsUtcDateTimeValidation()
  bookingStartTime: string;

  @ApiProperty({
    example: '2025-06-16T10:00:00.000Z',
    description:
      "Booking end time as ISO 8601 UTC datetime string. It must be after the start, at most 24 hours later, and the start at most 2 years from now, or the booking is refused with 400. The booking's duration follows from the two times.",
  })
  @PikSlotsUtcDateTimeValidation()
  bookingEndTime: string;

  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b' })
  @IsUUID('7')
  businessId: string;

  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7c' })
  @IsUUID()
  serviceId: string;

  @ApiProperty({
    example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7d',
    description: 'User this booking is assigned to',
  })
  @IsUUID()
  userId: string;

  @ApiProperty({ example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7e' })
  @IsUUID()
  customerId: string;

  @ApiProperty({
    example: 2500,
    description:
      "Price for this booking in the smallest currency unit (e.g. cents). Left out, the service's price. The service's title and color are always used.",
    required: false,
  })
  @IsOptional()
  @PikSlotsIntValidation(0)
  cost?: number;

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
    example: 'confirmed',
    enum: BOOKING_STATUSES,
    description:
      'Where the booking stands. Defaults to `confirmed`. Only a `confirmed` booking is confirmed to the customer and gets reminders. `completed` and `no_show` are refused with 422 before the booking has started.',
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
}
